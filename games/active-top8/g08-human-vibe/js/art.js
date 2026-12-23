/* Hybrid Pop-Comic Visual Renderer, 1:1 Device-Pixel Halftone Cache & Offline Share Poster Engine
 * for 《活人感大作战：今天也要装正常》 (04-human-vibe).
 * Combines 10 zero-text cover-matched PNG/JPG assets with refined cel-shaded pop-comic vector art.
 * Zero external URLs, zero per-frame pattern resampling, graceful vector fallbacks.
 * ES5/ES2017 compatible.
 */
(function (root) {
  'use strict';

  var LW = 420;
  var LH = 746;
  var INK = '#1D1D2C';

  /* Preload all 10 offline PNG/JPG assets with instant safe fallback checks */
  var ASSET_PATHS = {
    hero_title: 'assets/hero_title.png',
    hero_cheer: 'assets/hero_cheer.png',
    hero_dizzy: 'assets/hero_dizzy.png',
    prop_milktea: 'assets/prop_milktea.png',
    prop_hotpot: 'assets/prop_hotpot.png',
    dorm_truth: 'assets/dorm_truth.jpg',
    ending_01: 'assets/ending_01.jpg',
    ending_02: 'assets/ending_02.jpg',
    ending_03: 'assets/ending_03.jpg',
    ending_04: 'assets/ending_04.jpg'
  };

  var images = {};
  var assetReadyListeners = [];

  function preloadAssets() {
    if (typeof Image === 'undefined') return;
    for (var k in ASSET_PATHS) {
      if (!Object.prototype.hasOwnProperty.call(ASSET_PATHS, k)) continue;
      (function (key, src) {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () {
          for (var i = 0; i < assetReadyListeners.length; i++) {
            try { assetReadyListeners[i](key); } catch (err) {}
          }
        };
        img.src = src;
        images[key] = img;
      })(k, ASSET_PATHS[k]);
    }
  }

  function getImage(key) {
    var img = images[key];
    return (img && img.complete && img.naturalWidth > 0) ? img : null;
  }

  function onAssetLoaded(cb) {
    if (typeof cb === 'function') assetReadyListeners.push(cb);
  }

  preloadAssets();

  /* Hoisted module-level constants & caches (0 per-frame heap allocations!) */
  var TITLE_STICKERS = [
    { text: '爱你老己!', ox: -124, oy: -88, amp: 6, freq: 2.6, cos: false, rot: -0.15, bg: '#2ED8A3', light: false },
    { text: '早八滑铲!', ox: 124, oy: -80, amp: 7, freq: 2.3, cos: true, rot: 0.14, bg: '#FF5CA8', light: false },
    { text: '活人+100%', ox: -120, oy: 86, amp: 5.5, freq: 2.1, cos: true, rot: 0.11, bg: '#3A86FF', light: true },
    { text: '卡死 99.9%?!', ox: 118, oy: 82, amp: 5.5, freq: 2.8, cos: false, rot: -0.13, bg: '#FF9F1C', light: false }
  ];
  var ACT2_CARD_COLS = ['#FF5CA8', '#FFD93D', '#2ED8A3'];
  var ACT2_SIDE_X = [108, 314, 92, 328];
  var DASH_8_6 = [8, 6];
  var DASH_NONE = [];
  var ACT7_DESKTOP_FILES = [
    { x: 46, y: 174, name: '论文v1' },
    { x: 46, y: 230, name: '终稿v7' },
    { x: 374, y: 192, name: '真终稿' }
  ];
  var ACT7_DOT_COLS = ['#FF5A5F', '#FFD93D', '#2ED8A3'];
  var ACT8_STARS = [[356, 170, 2.2], [368, 184, 1.8], [348, 222, 2.0]];
  var MASCOT_OPTS_SCRATCH = { sx: 1, sy: 1, armWave: 0, legSwing: 0, showLegs: false };
  var measureWidthCache = {};
  var act8GradCtx = null;
  var act8GradCool = null;
  var act8GradWarm = null;
  var act8BubbleGrad = null;

  /* 1:1 Device-Pixel Integer Halftone Pattern Cache (restores locked 60fps at DPR2!) */
  var halftoneCache = {};
  var cachedTilePx = 0;

  function getCachedTextWidth(c, fontStr, text) {
    var key = fontStr + '|' + text;
    var cached = measureWidthCache[key];
    if (cached != null) return cached;
    c.font = fontStr;
    var w = c.measureText(text).width;
    measureWidthCache[key] = w;
    return w;
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var m = clamp(t, 0, 1) - 1;
    return 1 + c3 * m * m * m + c1 * m * m;
  }

  function roundRectPath(c, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function topRoundRectPath(c, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }

  function drawComicBoxOn(c, x, y, w, h, r, fill, stroke, shadowOffset, lineWidth) {
    var off = shadowOffset == null ? 4 : shadowOffset;
    var stCol = stroke || INK;
    if (off > 0) {
      roundRectPath(c, x + off, y + off, w, h, r);
      c.fillStyle = stCol;
      c.fill();
    }
    roundRectPath(c, x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = lineWidth == null ? 3 : lineWidth;
    c.strokeStyle = stCol;
    c.stroke();
  }

  function drawWrappedTextOn(c, text, cx, startY, maxWidth, lineHeight) {
    var str = String(text || '');
    var noStart = '。！？，、；：」》）】.!,?:;';
    var lines = [];
    var cur = '';
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      var next = cur + ch;
      if (c.measureText(next).width > maxWidth && cur.length > 0) {
        if (noStart.indexOf(ch) !== -1 && cur.length >= 2) {
          /* Keep punctuation attached to preceding char on next line if needed, or pull 1 char down */
          lines.push(cur.slice(0, -1));
          cur = cur.slice(-1) + ch;
        } else {
          lines.push(cur);
          cur = ch;
        }
      } else {
        cur = next;
      }
    }
    if (cur) {
      if (lines.length > 0 && cur.length <= 2 && /^[。！？，、」》）】.!?]+$/.test(cur)) {
        lines[lines.length - 1] += cur;
      } else {
        lines.push(cur);
      }
    }
    var topY = startY - ((lines.length - 1) * lineHeight) * 0.5;
    for (var j = 0; j < lines.length; j++) {
      c.fillText(lines[j], cx, topY + j * lineHeight);
    }
    return lines.length;
  }

  function getDeviceHalftonePattern(c, bgColor, dotColor, tilePx) {
    if (tilePx !== cachedTilePx) {
      halftoneCache = {};
      cachedTilePx = tilePx;
    }
    var key = bgColor + '|' + dotColor;
    if (halftoneCache[key]) return halftoneCache[key];
    var tile = document.createElement('canvas');
    tile.width = tilePx;
    tile.height = tilePx;
    var tc = tile.getContext('2d', { alpha: false }) || tile.getContext('2d');
    tc.fillStyle = bgColor;
    tc.fillRect(0, 0, tilePx, tilePx);
    tc.fillStyle = dotColor;
    var r = Math.max(1.25, tilePx * 0.052);
    var pts = [
      [tilePx * 0.18, tilePx * 0.18],
      [tilePx * 0.68, tilePx * 0.18],
      [tilePx * 0.43, tilePx * 0.68],
      [tilePx * 0.93, tilePx * 0.68]
    ];
    for (var i = 0; i < pts.length; i++) {
      tc.beginPath();
      tc.arc(pts[i][0], pts[i][1], r, 0, Math.PI * 2);
      tc.fill();
    }
    var pat = c.createPattern(tile, 'repeat');
    halftoneCache[key] = pat;
    return pat;
  }

  function drawHalftonePattern(c, bgColor, dotColor, view, juice) {
    var scale = view ? view.scale : 1;
    var dpr = view ? view.dpr : 1;
    var tilePx = Math.max(16, Math.round(44 * scale * dpr));
    var pat = getDeviceHalftonePattern(c, bgColor, dotColor, tilePx);
    var cw = c.canvas ? c.canvas.width : Math.round(LW * scale * dpr);
    var ch = c.canvas ? c.canvas.height : Math.round(LH * scale * dpr);
    var ox = Math.round(((view ? view.offsetX : 0) + (juice ? juice.shakeX : 0) * scale) * dpr);
    var oy = Math.round(((view ? view.offsetY : 0) + (juice ? juice.shakeY : 0) * scale) * dpr);

    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.translate(ox, oy);
    c.fillStyle = pat || bgColor;
    c.fillRect(-ox, -oy, cw, ch);
    c.restore();
  }

  function drawSpeedLines(c, cx, cy, count, color, phase, innerR) {
    c.save();
    c.fillStyle = color;
    var i, a0, a1, rIn, rOut = 920;
    for (i = 0; i < count; i++) {
      a0 = (i / count) * Math.PI * 2 + phase * 0.25;
      a1 = a0 + (Math.PI * 2) / (count * 2.45);
      rIn = (innerR || 110) + ((i * 19) % 45);
      c.beginPath();
      c.moveTo(cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn);
      c.lineTo(cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut);
      c.lineTo(cx + Math.cos(a1) * rOut, cy + Math.sin(a1) * rOut);
      c.closePath();
      c.fill();
    }
    c.restore();
  }

  function drawCloudPath(c, x, y, w, h) {
    c.beginPath();
    c.moveTo(x + h * 0.5, y + h);
    c.lineTo(x + w - h * 0.45, y + h);
    c.quadraticCurveTo(x + w + 2, y + h, x + w, y + h * 0.55);
    c.quadraticCurveTo(x + w, y + h * 0.12, x + w * 0.72, y + h * 0.2);
    c.quadraticCurveTo(x + w * 0.62, y - h * 0.38, x + w * 0.38, y + h * 0.08);
    c.quadraticCurveTo(x + w * 0.14, y - h * 0.12, x + h * 0.25, y + h * 0.46);
    c.quadraticCurveTo(x - 2, y + h * 0.55, x + h * 0.5, y + h);
    c.closePath();
  }

  /* Hoisted zero-alloc tree canopy path helper */
  function traceTreeCanopyPath(c, cx, cy, r) {
    c.beginPath();
    c.moveTo(cx - r * 0.85, cy + r * 0.42);
    c.bezierCurveTo(cx - r * 1.28, cy + r * 0.18, cx - r * 1.12, cy - r * 0.48, cx - r * 0.55, cy - r * 0.56);
    c.bezierCurveTo(cx - r * 0.42, cy - r * 1.16, cx + r * 0.44, cy - r * 1.16, cx + r * 0.58, cy - r * 0.54);
    c.bezierCurveTo(cx + r * 1.16, cy - r * 0.46, cx + r * 1.26, cy + r * 0.22, cx + r * 0.82, cy + r * 0.44);
    c.quadraticCurveTo(cx, cy + r * 0.62, cx - r * 0.85, cy + r * 0.42);
    c.closePath();
  }

  /* Unified single-silhouette tree canopy (ZERO internal intersecting circle strokes, 0 closures!) */
  function drawUnifiedTreeCanopy(c, cx, cy, r) {
    traceTreeCanopyPath(c, cx, cy, r);
    c.fillStyle = '#2ED8A3';
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = 'rgba(20, 138, 102, 0.32)';
    c.beginPath();
    c.arc(cx + r * 0.32, cy + r * 0.48, r * 0.95, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.25)';
    c.beginPath();
    c.arc(cx - r * 0.32, cy - r * 0.5, r * 0.34, 0, Math.PI * 2);
    c.fill();
    c.restore();
    traceTreeCanopyPath(c, cx, cy, r);
    c.lineWidth = 2.8;
    c.strokeStyle = INK;
    c.stroke();
  }

  function traceSpeechBubblePath(c, hw, hh, rad, tailH, ox, oy) {
    c.beginPath();
    c.moveTo(-hw + rad + ox, -hh + oy);
    c.lineTo(hw - rad + ox, -hh + oy);
    c.quadraticCurveTo(hw + ox, -hh + oy, hw + ox, -hh + rad + oy);
    c.lineTo(hw + ox, hh - rad + oy);
    c.quadraticCurveTo(hw + ox, hh + oy, hw - rad + ox, hh + oy);
    c.lineTo(10 + ox, hh + oy);
    c.lineTo(ox, hh + tailH + oy);
    c.lineTo(-10 + ox, hh + oy);
    c.lineTo(-hw + rad + ox, hh + oy);
    c.quadraticCurveTo(-hw + ox, hh + oy, -hw + ox, hh - rad + oy);
    c.lineTo(-hw + ox, -hh + rad + oy);
    c.quadraticCurveTo(-hw + ox, -hh + oy, -hw + rad + ox, -hh + oy);
    c.closePath();
  }

  /* Unified single-path speech bubble + integrated tail (ZERO seam line, 0 closures!) */
  function drawUnifiedSpeechBubble(c, w, h, r, tailH, fill, tintColor) {
    var hw = w * 0.5;
    var hh = h * 0.5;
    var rad = Math.min(r, hw, hh);
    traceSpeechBubblePath(c, hw, hh, rad, tailH, 4, 4);
    c.fillStyle = INK;
    c.fill();

    traceSpeechBubblePath(c, hw, hh, rad, tailH, 0, 0);
    c.fillStyle = fill || '#FFFFFF';
    c.fill();
    if (tintColor) {
      c.save();
      c.clip();
      roundRectPath(c, -hw + 5, -hh + 5, w - 10, h - 10, Math.max(6, rad - 4));
      c.fillStyle = tintColor;
      c.globalAlpha = 0.2;
      c.fill();
      c.restore();
    }
    traceSpeechBubblePath(c, hw, hh, rad, tailH, 0, 0);
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
  }

  /* Hoisted zero-alloc mascot limb helpers */
  function drawMascotLeg(c, lx, swing) {
    c.save();
    c.translate(lx, 44);
    c.rotate(swing * 0.048);
    roundRectPath(c, -8, -2, 16, 15, 6);
    c.fillStyle = '#3B7DD8';
    c.fill();
    c.stroke();
    c.translate(0, 11);
    c.rotate(swing > 0 ? -swing * 0.025 : Math.abs(swing) * 0.015);
    roundRectPath(c, -7, -2, 14, 13, 5);
    c.fillStyle = '#2E68BA';
    c.fill();
    c.stroke();
    roundRectPath(c, -10, 8, 26, 13, 6);
    c.fillStyle = '#E63946';
    c.fill();
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.fillRect(-8, 16, 22, 4);
    c.beginPath();
    c.arc(13, 14, 4.5, -Math.PI * 0.5, Math.PI * 0.5);
    c.fill();
    c.restore();
  }

  function drawMascotArm(c, side, armWave, hoodieCol) {
    c.save();
    c.translate(side * 23, 14);
    c.rotate(side * 0.44 - side * armWave);
    roundRectPath(c, side < 0 ? -21 : -3, -6.5, 24, 13.5, 6);
    c.fillStyle = hoodieCol;
    c.fill();
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(side * 15, -5); c.lineTo(side * 15, 5);
    c.stroke();
    c.lineWidth = 2.8;
    c.beginPath();
    c.arc(side * 22, 0, 6.5, 0, Math.PI * 2);
    c.fillStyle = '#FFE1BD';
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(side * 19, -5.5, 2.6, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }

  /* Upgraded Cover-Matched Pop-Comic Protagonist (curved bangs, translucent lenses, white T-collar, cel folds, 0 closures!) */
  function drawMascotOn(c, x, y, scale, expr, rot, accentHoodie, opts) {
    var sx = (scale || 1) * (opts && opts.sx != null ? opts.sx : 1);
    var sy = (scale || 1) * (opts && opts.sy != null ? opts.sy : 1);
    var armWave = (opts && opts.armWave) || 0;
    var legSwing = (opts && opts.legSwing) || 0;
    var showLegs = !!(opts && opts.showLegs);
    var hoodieCol = accentHoodie || '#FFD93D';

    c.save();
    c.translate(x, y);
    c.rotate(rot || 0);
    c.scale(sx, sy);

    if (showLegs) {
      c.lineWidth = 3;
      c.strokeStyle = INK;
      drawMascotLeg(c, -11, legSwing);
      drawMascotLeg(c, 11, -legSwing);
    }

    c.lineWidth = 3;
    c.strokeStyle = INK;
    drawMascotArm(c, -1, armWave, hoodieCol);
    drawMascotArm(c, 1, armWave, hoodieCol);

    roundRectPath(c, -25, 6, 50, 42, 15);
    c.fillStyle = hoodieCol;
    c.fill();
    c.lineWidth = 3;
    c.stroke();

    c.fillStyle = 'rgba(214, 122, 8, 0.28)';
    roundRectPath(c, -22, 36, 44, 10, 4);
    c.fill();
    c.fillStyle = 'rgba(214, 122, 8, 0.18)';
    c.beginPath();
    c.moveTo(8, 9); c.lineTo(23, 9); c.lineTo(23, 44); c.lineTo(4, 44);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(214, 122, 8, 0.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-18, 18); c.quadraticCurveTo(-11, 22, -16, 28);
    c.moveTo(18, 18); c.quadraticCurveTo(11, 22, 16, 28);
    c.stroke();
    c.strokeStyle = INK;
    roundRectPath(c, -14, 24, 28, 13, 5);
    c.fillStyle = 'rgba(255, 255, 255, 0.24)';
    c.fill();
    c.lineWidth = 2;
    c.stroke();

    c.lineWidth = 3;
    roundRectPath(c, -23, 2, 46, 12, 6);
    c.fillStyle = '#F7C927';
    c.fill();
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.moveTo(-7, 6); c.lineTo(7, 6); c.lineTo(0, 14); c.closePath();
    c.fill();
    c.lineWidth = 1.8;
    c.stroke();
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 3.5;
    c.beginPath();
    c.moveTo(-7, 12); c.lineTo(-9, 24);
    c.moveTo(7, 12); c.lineTo(9, 23);
    c.stroke();
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-7, 12); c.lineTo(-9, 24);
    c.moveTo(7, 12); c.lineTo(9, 23);
    c.stroke();

    c.fillStyle = '#FFE1BD';
    c.lineWidth = 2.8;
    c.beginPath();
    c.arc(-26, -15, 5.5, 0, Math.PI * 2);
    c.arc(26, -15, 5.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.beginPath();
    c.moveTo(-26, -20);
    c.bezierCurveTo(-26, -42, 26, -42, 26, -20);
    c.bezierCurveTo(26, -3, 13, 10, 0, 10);
    c.bezierCurveTo(-13, 10, -26, -3, -26, -20);
    c.closePath();
    c.fillStyle = '#FFE1BD';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();

    c.fillStyle = 'rgba(218, 148, 96, 0.24)';
    c.beginPath();
    c.ellipse(0, 6.5, 11, 3, 0, 0, Math.PI * 2);
    c.fill();

    c.beginPath();
    c.moveTo(-27, -16);
    c.quadraticCurveTo(-34, -26, -29, -32);
    c.quadraticCurveTo(-24, -34, -22, -44);
    c.quadraticCurveTo(-14, -41, -10, -40);
    c.quadraticCurveTo(-6, -52, -2, -53);
    c.quadraticCurveTo(4, -48, 8, -42);
    c.quadraticCurveTo(15, -49, 21, -47);
    c.quadraticCurveTo(20, -39, 19, -36);
    c.quadraticCurveTo(29, -36, 31, -31);
    c.quadraticCurveTo(30, -23, 26, -16);
    c.quadraticCurveTo(16, -30, 6, -22);
    c.quadraticCurveTo(0, -32, -9, -23);
    c.quadraticCurveTo(-18, -30, -27, -16);
    c.closePath();
    c.fillStyle = '#232030';
    c.fill();
    c.stroke();

    c.strokeStyle = 'rgba(130, 178, 255, 0.72)';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-16, -36); c.quadraticCurveTo(-6, -42, 4, -36);
    c.moveTo(8, -38); c.quadraticCurveTo(14, -41, 19, -36);
    c.stroke();

    c.fillStyle = expr === 'blush' ? 'rgba(255, 58, 90, 0.72)' : 'rgba(255, 118, 128, 0.44)';
    c.beginPath();
    c.arc(-17, -6, expr === 'blush' ? 8 : 5, 0, Math.PI * 2);
    c.arc(17, -6, expr === 'blush' ? 8 : 5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(168, 102, 68, 0.65)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -11); c.lineTo(1.5, -8.5);
    c.stroke();

    c.strokeStyle = INK;
    c.lineWidth = 2.2;
    c.beginPath();
    if (expr === 'panic' || expr === 'blush') {
      c.moveTo(-17, -26); c.lineTo(-7, -28);
      c.moveTo(17, -26); c.lineTo(7, -28);
    } else {
      c.moveTo(-16, -27); c.lineTo(-6, -26);
      c.moveTo(6, -26); c.lineTo(16, -27);
    }
    c.stroke();

    c.fillStyle = 'rgba(255, 255, 255, 0.4)';
    c.strokeStyle = INK;
    c.lineWidth = 2.8;
    c.beginPath();
    c.arc(-11, -15, 9.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(11, -15, 9.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-1.5, -15); c.lineTo(1.5, -15);
    c.stroke();

    /* Eyes & Mouth */
    c.fillStyle = INK;
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    if (expr === 'dizzy') {
      c.beginPath();
      c.moveTo(-14, -18); c.lineTo(-8, -12); c.moveTo(-8, -18); c.lineTo(-14, -12);
      c.moveTo(8, -18); c.lineTo(14, -12); c.moveTo(14, -18); c.lineTo(8, -12);
      c.stroke();
      c.beginPath();
      c.arc(0, -1, 4.5, 0, Math.PI * 2);
      c.stroke();
    } else if (expr === 'wink') {
      c.beginPath();
      c.arc(-11, -15, 3.6, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(7, -15); c.quadraticCurveTo(11, -20, 15, -15);
      c.stroke();
      c.beginPath();
      c.arc(0, -4, 7.5, 0.08 * Math.PI, 0.92 * Math.PI);
      c.fillStyle = '#FF5A5F';
      c.fill();
      c.stroke();
    } else if (expr === 'angel') {
      c.beginPath();
      c.moveTo(-15, -14); c.quadraticCurveTo(-11, -19, -7, -14);
      c.moveTo(7, -14); c.quadraticCurveTo(11, -19, 15, -14);
      c.stroke();
      c.beginPath();
      c.arc(0, -3, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
      c.strokeStyle = '#FFD93D';
      c.lineWidth = 3.8;
      c.beginPath();
      c.ellipse(0, -58, 17, 4.5, 0, 0, Math.PI * 2);
      c.stroke();
    } else if (expr === 'panic' || expr === 'blush') {
      c.beginPath();
      c.arc(-11, -15, 2.3, 0, Math.PI * 2);
      c.arc(11, -15, 2.3, 0, Math.PI * 2);
      c.fill();
      roundRectPath(c, -10, -4, 20, 9, 4);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.lineWidth = 2.2;
      c.stroke();
      c.beginPath();
      c.moveTo(-9, 0.5); c.lineTo(9, 0.5);
      c.stroke();
      c.fillStyle = '#48CAE4';
      c.beginPath();
      c.moveTo(28, -32);
      c.quadraticCurveTo(33, -24, 28, -21);
      c.quadraticCurveTo(23, -24, 28, -32);
      c.fill();
      c.lineWidth = 1.8;
      c.stroke();
    } else if (expr === 'happy') {
      c.beginPath();
      c.arc(-11, -15, 3.6, 0, Math.PI * 2);
      c.arc(11, -15, 3.6, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.arc(-12.2, -16.4, 1.3, 0, Math.PI * 2);
      c.arc(9.8, -16.4, 1.3, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(0, -4, 8, 0, Math.PI);
      c.fillStyle = '#FF5A5F';
      c.fill();
      c.stroke();
    } else {
      c.beginPath();
      c.arc(-11, -15, 3.4, 0, Math.PI * 2);
      c.arc(11, -15, 3.4, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(-6, -2); c.lineTo(6, -2);
      c.stroke();
    }

    /* Glasses lens diagonal glint */
    c.strokeStyle = 'rgba(255,255,255,0.88)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-16, -20); c.lineTo(-13, -17);
    c.moveTo(6, -20); c.lineTo(9, -17);
    c.stroke();

    c.restore();
  }

  /* Upgraded Canteen Auntie NPC with ruffled sanitary cap, rounded reading glasses, blush & pocket */
  function drawCanteenAuntie(c, x, y, isRage) {
    c.save();
    c.translate(x, y);
    if (isRage) {
      c.fillStyle = 'rgba(255, 61, 90, 0.28)';
      c.beginPath();
      c.arc(0, -4, 38, 0, Math.PI * 2);
      c.fill();
    }
    roundRectPath(c, -24, 6, 48, 34, 12);
    c.fillStyle = isRage ? '#FF5A5F' : '#2ED8A3';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    roundRectPath(c, -14, 10, 28, 28, 6);
    c.fillStyle = '#FFFFFF';
    c.fill();
    c.lineWidth = 2;
    c.stroke();
    roundRectPath(c, -8, 23, 16, 10, 3);
    c.fillStyle = 'rgba(29,29,44,0.06)';
    c.fill();
    c.stroke();
    roundRectPath(c, 16, 10, 14, 24, 6);
    c.fillStyle = isRage ? '#FF5A5F' : '#2ED8A3';
    c.fill();
    c.lineWidth = 2.5;
    c.stroke();

    c.fillStyle = '#3B3442';
    c.beginPath();
    c.arc(-18, -14, 6.5, 0, Math.PI * 2);
    c.arc(18, -14, 6.5, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 2.2;
    c.stroke();

    c.beginPath();
    c.arc(0, -10, 19, 0, Math.PI * 2);
    c.fillStyle = isRage ? '#FFB5A7' : '#FFE1BD';
    c.fill();
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = 'rgba(255, 118, 128, 0.42)';
    c.beginPath();
    c.arc(-12, -5, 4, 0, Math.PI * 2);
    c.arc(12, -5, 4, 0, Math.PI * 2);
    c.fill();

    c.beginPath();
    c.moveTo(-20, -21);
    c.bezierCurveTo(-22, -33, -10, -37, 0, -35);
    c.bezierCurveTo(10, -37, 22, -33, 20, -21);
    c.closePath();
    c.fillStyle = '#FFFFFF';
    c.fill();
    c.lineWidth = 2.8;
    c.stroke();

    c.fillStyle = 'rgba(255,255,255,0.68)';
    c.lineWidth = 2.2;
    roundRectPath(c, -13.5, -15, 11.5, 8.5, 3.5);
    c.fill(); c.stroke();
    roundRectPath(c, 2, -15, 11.5, 8.5, 3.5);
    c.fill(); c.stroke();
    c.beginPath();
    c.moveTo(-2, -11); c.lineTo(2, -11);
    c.stroke();
    c.fillStyle = isRage ? '#FF3D5A' : INK;
    c.beginPath();
    c.arc(-7.8, -10.8, 2.2, 0, Math.PI * 2);
    c.arc(7.8, -10.8, 2.2, 0, Math.PI * 2);
    c.fill();

    if (isRage) {
      c.strokeStyle = INK;
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-13, -19); c.lineTo(-3, -15);
      c.moveTo(13, -19); c.lineTo(3, -15);
      c.stroke();
      c.strokeStyle = '#FF3D5A';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(11, -24); c.lineTo(16, -19);
      c.moveTo(16, -24); c.lineTo(11, -19);
      c.stroke();
      c.strokeStyle = INK;
      c.beginPath();
      c.arc(0, -1, 5.5, 0, Math.PI * 2);
      c.fillStyle = '#FF3D5A';
      c.fill();
      c.stroke();
    } else {
      c.strokeStyle = INK;
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(0, -2, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
    c.restore();
  }

  /* ---------- Title Showcase Renderer (dynamically centered inside .title-spacer!) ---------- */

  function renderTitlePreview(c, t, view, juice) {
    drawHalftonePattern(c, '#FFF8E7', 'rgba(255, 90, 95, 0.12)', view, juice);

    var tb = (view && view.titleBox) ? view.titleBox : { cy: 386, h: 270 };
    var cy = clamp(tb.cy, 290, 445);
    var fit = clamp(tb.h / 268, 0.68, 1.05);

    drawSpeedLines(c, 210, cy, 16, 'rgba(255, 217, 61, 0.36)', t * 0.65, 76 * fit);

    var by = cy + Math.sin(t * 2.4) * 5 * fit;
    var br = (94 + Math.sin(t * 3.1) * 3) * fit;

    /* Spinning Pop-Comic Red Starburst */
    c.save();
    c.translate(210, by);
    c.rotate(t * 0.18);
    c.beginPath();
    for (var k = 0; k < 24; k++) {
      var ang = (k / 24) * Math.PI * 2;
      var rad = k % 2 === 0 ? br + 20 * fit : br - 4 * fit;
      if (k === 0) c.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    c.closePath();
    c.fillStyle = '#FF5A5F';
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();

    /* Yellow medallion backing */
    c.save();
    c.beginPath();
    c.arc(210, by, br, 0, Math.PI * 2);
    c.fillStyle = '#FFD93D';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.stroke();

    /* Orbiting die-cut Milk Tea & Hotpot mini props behind stickers */
    var teaImg = getImage('prop_milktea');
    var potImg = getImage('prop_hotpot');
    var propSize = 54 * fit;
    if (teaImg) {
      c.save();
      c.translate(210 - 104 * fit, by + Math.sin(t * 2.2) * 5);
      c.rotate(-0.18 + Math.sin(t * 2.0) * 0.06);
      c.drawImage(teaImg, -propSize * 0.5, -propSize * 0.5, propSize, propSize);
      c.restore();
    }
    if (potImg) {
      c.save();
      c.translate(210 + 106 * fit, by + Math.cos(t * 2.2) * 5);
      c.rotate(0.16 + Math.cos(t * 2.0) * 0.06);
      c.drawImage(potImg, -propSize * 0.5, -propSize * 0.5, propSize, propSize);
      c.restore();
    }

    /* Bespoke Pop-Comic PNG Hero (graceful vector mascot fallback!) */
    var heroImg = getImage('hero_title');
    if (heroImg) {
      var hSize = 216 * fit;
      c.save();
      c.translate(210, by + 4 * fit);
      c.rotate(Math.sin(t * 1.9) * 0.045);
      c.drawImage(heroImg, -hSize * 0.5, -hSize * 0.5, hSize, hSize);
      c.restore();
    } else {
      drawMascotOn(c, 210, by + 12 * fit, 1.38 * fit, Math.sin(t * 2.2) > 0.65 ? 'wink' : 'panic', Math.sin(t * 2.0) * 0.07, '#FFD93D', {
        armWave: Math.sin(t * 5.2) * 0.25,
        showLegs: false
      });
    }
    c.restore();

    /* Floating comic stickers strictly scaled inside .title-spacer (zero clash on short 375x667!) */
    var stScale = clamp(fit * 0.96, 0.72, 1.0);
    for (var i = 0; i < TITLE_STICKERS.length; i++) {
      var s = TITLE_STICKERS[i];
      var dy = (s.cos ? Math.cos(t * s.freq) : Math.sin(t * s.freq)) * s.amp * fit;
      var sx = clamp(210 + s.ox * (0.88 + 0.12 * fit), 64, LW - 64);
      var sy = cy + s.oy * fit + dy;
      c.save();
      c.translate(sx, sy);
      c.rotate(s.rot);
      c.scale(stScale, stScale);
      drawComicBoxOn(c, -56, -17, 112, 34, 10, s.bg, INK, 4);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = s.light ? '#FFFFFF' : INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(s.text, 0, 1);
      c.restore();
    }
  }

  /* ---------- Fuse Header ---------- */

  function renderFuseHeader(c, act, view, hudExtra) {
    var isFrozen = (act.openingFreezeTimer || 0) > 0;
    var isLocked = (act.inputLockTimer || 0) > 0;
    var rem = isFrozen ? 1 : clamp(1 - act.elapsed / act.duration, 0, 1);
    var remSec = Math.max(0, act.duration - act.elapsed);
    var hudClearCss = (view && view.cssH <= 460) ? 33 : 53;
    var fuseTopY = clamp((hudClearCss - view.offsetY) / view.scale, 14, 54);
    var bx = 20;
    var by = fuseTopY;
    var bw = 380;
    var bh = 18;

    /* Pop-Comic Fever Edge Aura (strictly inside logical frame, zero layout intrusion!) */
    if (hudExtra && hudExtra.feverTier >= 1) {
      var ft = hudExtra.feverTier;
      var tNow = hudExtra.time || act.elapsed || 0;
      var pulse = 0.55 + 0.45 * Math.sin(tNow * (ft >= 2 ? 12 : 7));
      c.save();
      c.strokeStyle = ft >= 2 ? ('rgba(255, 61, 90, ' + (0.34 + pulse * 0.34).toFixed(2) + ')') : ('rgba(255, 159, 28, ' + (0.24 + pulse * 0.24).toFixed(2) + ')');
      c.lineWidth = ft >= 2 ? 9 : 6;
      c.strokeRect(5, 5, LW - 10, LH - 10);
      if (ft >= 2) {
        c.strokeStyle = 'rgba(255, 217, 61, ' + (0.45 + pulse * 0.4).toFixed(2) + ')';
        c.lineWidth = 3;
        c.setLineDash(DASH_8_6);
        c.strokeRect(11, 11, LW - 22, LH - 22);
        c.setLineDash(DASH_NONE);
      }
      c.restore();
    }

    drawComicBoxOn(c, bx, by, bw, bh, 9, '#FFFFFF', INK, 3);
    roundRectPath(c, bx + 2, by + 2, Math.max(8, (bw - 4) * rem), bh - 4, 7);
    if (isFrozen) {
      c.fillStyle = isLocked ? '#FFD93D' : '#2ED8A3';
      c.fill();
      /* Crisp animated barber-pole ready stripes indicating timer freeze */
      c.save();
      c.clip();
      c.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      c.lineWidth = 6;
      var stripeShift = ((act.visualTime || 0) * 44) % 24;
      c.beginPath();
      for (var sx = bx - 24 + stripeShift; sx < bx + bw + 24; sx += 24) {
        c.moveTo(sx, by);
        c.lineTo(sx - 12, by + bh);
      }
      c.stroke();
      c.restore();
      c.font = '900 12px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = INK;
      c.fillText(isLocked ? '⏸ 切幕预备 · 倒计时暂停' : '▶ 准备就绪 · 操作立即开表！', bx + bw * 0.5, by + bh * 0.5 + 0.5, bw - 16);
    } else {
      c.fillStyle = rem < 0.28 ? '#FF3D5A' : act.meta.accent;
      c.fill();
      /* Crisp digital remaining countdown inside fuse bar */
      c.font = '900 12.5px system-ui, sans-serif';
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.save();
      c.lineJoin = 'round';
      c.lineWidth = 3.4;
      c.strokeStyle = INK;
      var secTxt = remSec.toFixed(1) + 's';
      c.strokeText(secTxt, bx + bw - 8, by + bh * 0.5 + 0.5);
      c.fillStyle = '#FFFFFF';
      c.fillText(secTxt, bx + bw - 8, by + bh * 0.5 + 0.5);
      c.restore();
    }

    var tag = act.meta.goalText;
    if (act.actIndex === 0) tag = '冲刺 ' + Math.round(act.dist) + '/100%';
    else if (act.actIndex === 1) tag = act.vibeMeter >= 60 ? ('刷梗 ' + Math.round(act.vibeMeter) + '% ✓') : ('刷梗 ' + Math.round(act.vibeMeter) + '/60%');
    else if (act.actIndex === 2) tag = '击破 ' + act.hits + '/' + act.goalHits;
    else if (act.actIndex === 3) tag = '大肉 ' + act.caughtMeat + '/' + act.goalMeat;
    else if (act.actIndex === 4) tag = '甩锅 ' + act.hits + '/' + act.goalHits;
    else if (act.actIndex === 5) tag = '撕下 ' + act.peeledCount + '/' + act.goalPeel;
    else if (act.actIndex === 6) tag = act.smashCount > 0 ? ('裂纹 ' + act.smashCount + '/' + act.smashGoal) : (act.progressPct >= 100 ? ('突破 ' + Math.round(act.progressPct) + '%') : (act.lockedSolution ? '补丁 99.9%' : '破局 99.9%'));
    else if (act.actIndex === 7) tag = '充气 ' + Math.round(act.inflation) + '/100%';

    var pillY = by + 21;
    drawComicBoxOn(c, 20, pillY, 128, 25, 9, '#FFFFFF', INK, 2, 2.5);
    c.font = '900 13px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(tag, 84, pillY + 13, 118);

    drawComicBoxOn(c, 152, pillY, 248, 25, 9, act.meta.accentSoft || '#FFECCF', INK, 2, 2.5);
    c.font = '900 12.5px system-ui, sans-serif';
    c.fillStyle = INK;
    var hintStr = (view && view.preferKeyHint && act.meta.keyHint) ? act.meta.keyHint : act.meta.shortHint;
    c.fillText(hintStr, 276, pillY + 13, 236);

    /* Row 3: Compact Fever Gauge + Live Synced Pass/Score Tally + Shield Status (clean gap above y=138!) */
    if (hudExtra) {
      var fv = clamp(Math.round(hudExtra.fever || 0), 0, 100);
      var fTier = hudExtra.feverTier || 0;
      var rowY = pillY + 28;
      var fw = 152;
      drawComicBoxOn(c, 20, rowY, fw, 22, 9, '#1D1D2C', INK, 2, 2.2);
      if (fv > 0) {
        roundRectPath(c, 22, rowY + 2, Math.max(10, (fw - 4) * (fv / 100)), 18, 7);
        c.fillStyle = fTier >= 2 ? '#FF3D5A' : (fTier === 1 ? '#FF9F1C' : '#FFD93D');
        c.fill();
      }
      c.font = '900 11.5px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      var feverLabel = fTier >= 2
        ? '★ MAX 狂热 ×3'
        : (fTier === 1 ? ('🔥 狂热×2 ' + fv + '%') : ('🔥 狂热 ' + fv + '%'));
      c.save();
      c.lineJoin = 'round';
      c.miterLimit = 2;
      c.lineWidth = 3.2;
      c.strokeStyle = INK;
      c.strokeText(feverLabel, 20 + fw * 0.5, rowY + 11.5, fw - 10);
      c.fillStyle = '#FFFFFF';
      c.fillText(feverLabel, 20 + fw * 0.5, rowY + 11.5, fw - 10);
      c.restore();

      /* Live Synced Pass Count + Total Score Pill (100% single source of truth!) */
      var winsVal = hudExtra.wins || 0;
      var scoreVal = hudExtra.score || 0;
      var tallyTxt = hudExtra.mode === 'endless'
        ? ('过' + winsVal + '幕 · ' + scoreVal + '分')
        : ('过' + winsVal + '/8 · ' + scoreVal + '分');
      drawComicBoxOn(c, 176, rowY, 118, 22, 9, '#FFF8E7', INK, 2, 2.2);
      c.font = '900 11.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.fillText(tallyTxt, 235, rowY + 11.5, 110);

      var shBg = hudExtra.shield ? '#2ED8A3' : '#FFFFFF';
      drawComicBoxOn(c, 298, rowY, 102, 22, 9, shBg, INK, 2, 2.2);
      c.font = '900 11.5px system-ui, sans-serif';
      c.fillStyle = INK;
      var rightTxt = hudExtra.shield
        ? '🛡 体面盾就位'
        : ((hudExtra.mutator && hudExtra.mutator.id !== 'standard') ? hudExtra.mutator.shortLabel + '×' + hudExtra.mutator.scoreMult : '满狂热赠🛡盾');
      c.fillText(rightTxt, 349, rowY + 11.5, 94);

      /* Flying pop-comic audience danmaku (strictly in safe corridor y=138..146) */
      var dmList = hudExtra.danmaku;
      if (dmList && dmList.length) {
        c.save();
        c.font = '900 12.5px system-ui, sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        for (var di = 0; di < dmList.length; di++) {
          var dm = dmList[di];
          var dW = getCachedTextWidth(c, c.font, dm.text) + 20;
          var dy = rowY + 28 + (di % 2) * 20;
          c.globalAlpha = clamp(dm.alpha == null ? 0.92 : dm.alpha, 0, 1);
          drawComicBoxOn(c, dm.x, dy, dW, 22, 11, dm.bg || '#FFFFFF', INK, 1.5, 2.2);
          c.fillStyle = dm.color || INK;
          c.fillText(dm.text, dm.x + 10, dy + 11.5);
        }
        c.restore();
      }
    }
  }

  /* ---------- All 8 Acts Renderers (Fixing Every Single Visual Micro-Defect!) ---------- */

  function renderAct1(c, act, view, juice, mascotSpring) {
    drawHalftonePattern(c, '#FFF4DE', 'rgba(255, 90, 95, 0.08)', view, juice);
    var bleed = view.bleed;

    /* Comic sun with warm rays */
    c.save();
    c.translate(348, 240);
    c.strokeStyle = 'rgba(255, 180, 40, 0.55)';
    c.lineWidth = 3;
    c.beginPath();
    for (var sr = 0; sr < 8; sr++) {
      var sa = (sr / 8) * Math.PI * 2 + act.elapsed * 0.4;
      c.moveTo(Math.cos(sa) * 35, Math.sin(sa) * 35);
      c.lineTo(Math.cos(sa) * 44, Math.sin(sa) * 44);
    }
    c.stroke();
    c.fillStyle = '#FFD93D';
    c.beginPath();
    c.arc(0, 0, 28, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();

    /* Fluffy unified parallax clouds */
    var cloudShift = (act.scrollX * 0.22) % 500;
    for (var ci = 0; ci < 3; ci++) {
      var cx = ((ci * 180 + 500 - cloudShift) % 500) - 50;
      var cy = 228 + (ci % 2) * 30;
      drawCloudPath(c, cx + 3, cy + 3, 86, 26);
      c.fillStyle = 'rgba(29, 29, 44, 0.16)';
      c.fill();
      drawCloudPath(c, cx, cy, 86, 26);
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = INK;
      c.stroke();
    }

    /* Sprint speedlines cleanly BEHIND distant campus buildings */
    if (act.speed > 32 && act.tumbleTimer <= 0) {
      drawSpeedLines(c, 120, 396, 10, 'rgba(255, 90, 95, 0.22)', act.elapsed * 4.5, 52);
    }

    /* Distant campus brick dorms, clocktower & unified-canopy trees */
    var bgShift = (act.scrollX * 0.35) % 480;
    for (var b = 0; b < 5; b++) {
      var bx = ((b * 108 + 480 - bgShift) % 480) - 44;
      var bh = 74 + (b % 3) * 26;
      if (b % 2 === 1) {
        c.fillStyle = '#8D5B4C';
        c.fillRect(bx + 27, 412 - 36, 14, 36);
        c.strokeStyle = INK;
        c.lineWidth = 2.5;
        c.strokeRect(bx + 27, 412 - 36, 14, 36);
        drawUnifiedTreeCanopy(c, bx + 34, 412 - 50, 26);
      } else {
        c.fillStyle = b === 2 ? '#FFE3CC' : '#FFD7BA';
        roundRectPath(c, bx, 412 - bh, 72, bh, 6);
        c.fill();
        c.lineWidth = 2.5;
        c.strokeStyle = INK;
        c.stroke();
        /* Roof eave + clock face on tallest tower */
        c.fillStyle = '#FF7B54';
        c.fillRect(bx - 4, 412 - bh - 7, 80, 11);
        c.strokeRect(bx - 4, 412 - bh - 7, 80, 11);
        if (b === 2) {
          c.fillStyle = '#FFFFFF';
          c.beginPath();
          c.arc(bx + 36, 412 - bh + 20, 11, 0, Math.PI * 2);
          c.fill(); c.stroke();
          c.beginPath();
          c.moveTo(bx + 36, 412 - bh + 20); c.lineTo(bx + 36, 412 - bh + 13);
          c.moveTo(bx + 36, 412 - bh + 20); c.lineTo(bx + 42, 412 - bh + 20);
          c.stroke();
        }
        c.fillStyle = '#D9F1FF';
        for (var wy = (b === 2 ? 38 : 14); wy < bh - 16; wy += 24) {
          c.fillRect(bx + 12, 412 - bh + wy, 16, 14);
          c.strokeRect(bx + 12, 412 - bh + wy, 16, 14);
          c.fillRect(bx + 44, 412 - bh + wy, 16, 14);
          c.strokeRect(bx + 44, 412 - bh + wy, 16, 14);
        }
      }
    }

    /* Mini campus route strip with explicit 100% finish threshold flag, puddle markers & step progress! */
    drawComicBoxOn(c, 24, 138, 372, 26, 12, '#FFFFFF', INK, 2);
    var rtX = 68;
    var rtW = 218;
    var rtRatio = clamp(act.dist / act.goalDist, 0, 1);
    roundRectPath(c, rtX, 145, rtW, 12, 6);
    c.fillStyle = '#EFE9D9';
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(29,29,44,0.35)';
    c.stroke();
    /* Upcoming puddle pips on route bar */
    for (var rpIdx = 0; rpIdx < act.puddles.length; rpIdx++) {
      var ppX = rtX + (act.puddles[rpIdx] / act.goalDist) * rtW;
      c.fillStyle = act.hitPuddles[rpIdx] ? '#9AA5B4' : '#3A86FF';
      c.beginPath();
      c.arc(ppX, 151, 3.2, 0, Math.PI * 2);
      c.fill();
    }
    if (rtRatio > 0.005) {
      c.fillStyle = rtRatio >= 0.85 ? '#FF5A5F' : '#2ED8A3';
      roundRectPath(c, rtX + 1.5, 146.5, Math.max(8, (rtW - 3) * rtRatio), 9, 4.5);
      c.fill();
    }
    /* Explicit 100% Pass Threshold Flag at right end of route bar */
    c.strokeStyle = '#FF3D5A';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(rtX + rtW, 142); c.lineTo(rtX + rtW, 160);
    c.stroke();
    c.fillStyle = '#FF3D5A';
    c.beginPath();
    c.moveTo(rtX + rtW, 142); c.lineTo(rtX + rtW + 9, 146); c.lineTo(rtX + rtW, 150);
    c.closePath();
    c.fill();

    /* Golden runner progress bead */
    c.fillStyle = '#FFD93D';
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(rtX + rtW * rtRatio, 151, 6.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.font = '900 10.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('宿舍', 34, 151);
    c.textAlign = 'right';
    c.fillStyle = rtRatio >= 0.9 ? '#169870' : '#D93B47';
    c.fillText(Math.round(act.dist) + '%/100%', 386, 151);

    /* Full-bleed campus running track */
    c.fillStyle = '#F2B880';
    c.fillRect(bleed.x, 412, bleed.w, 104);
    c.fillStyle = '#E08E62';
    c.fillRect(bleed.x, 462, bleed.w, 54);
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.beginPath();
    c.moveTo(bleed.x, 412); c.lineTo(bleed.x + bleed.w, 412);
    c.moveTo(bleed.x, 516); c.lineTo(bleed.x + bleed.w, 516);
    c.stroke();

    /* Batched distance ticks (single stroke!) */
    c.strokeStyle = 'rgba(29,29,44,0.24)';
    c.lineWidth = 3;
    c.beginPath();
    for (var tx = -(act.scrollX % 60); tx < LW + 80; tx += 60) {
      c.moveTo(tx, 468); c.lineTo(tx - 18, 492);
    }
    c.stroke();

    /* Shimmering puddles with dual ripple ring */
    for (var i = 0; i < act.puddles.length; i++) {
      var px = 112 + (act.puddles[i] - act.dist) * 14;
      if (px > -50 && px < LW + 50) {
        c.fillStyle = '#3A86FF';
        c.beginPath();
        c.ellipse(px, 476, 31, 11.5, 0, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = 2.6;
        c.strokeStyle = INK;
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.72)';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(px - 6, 474, 14, 4, -0.1, 0, Math.PI * 2);
        c.stroke();
      }
    }

    /* Teaching building gate + batched shutter ribs */
    var gateX = clamp(140 + (act.goalDist - act.dist) * 9, 248, 440);
    drawComicBoxOn(c, gateX, 224, 145, 242, 8, '#D9534F', INK, 4);
    drawComicBoxOn(c, gateX + 18, 240, 108, 30, 6, '#FFD93D', INK, 2);
    c.font = '900 14px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.fillText('早八教学楼', gateX + 72, 256);

    var shutterH = 26 + act.gateProgress * 150;
    roundRectPath(c, gateX + 18, 282, 108, shutterH, 4);
    c.fillStyle = '#9AA5B4';
    c.fill();
    c.stroke();
    c.strokeStyle = 'rgba(29,29,44,0.32)';
    c.lineWidth = 2;
    c.beginPath();
    for (var sy = 294; sy < 282 + shutterH - 12; sy += 14) {
      c.moveTo(gateX + 22, sy); c.lineTo(gateX + 122, sy);
    }
    c.stroke();
    c.fillStyle = '#FFD93D';
    c.fillRect(gateX + 20, 282 + shutterH - 11, 104, 9);

    /* Ground shadow under runner */
    c.fillStyle = 'rgba(29,29,44,0.22)';
    c.beginPath();
    c.ellipse(112, 488, clamp(28 - act.jumpY * 0.14, 12, 28), 6, 0, 0, Math.PI * 2);
    c.fill();

    var bob = act.tumbleTimer > 0 ? 0 : Math.abs(Math.sin(act.steps * 1.4)) * 10;
    var expr = act.tumbleTimer > 0 ? 'dizzy' : (act.speed > 38 ? 'happy' : 'panic');
    var legSwing = act.tumbleTimer > 0 ? 8 : Math.sin(act.steps * 1.8) * 14;
    var my = act.mascotY - act.jumpY - bob;
    MASCOT_OPTS_SCRATCH.sx = mascotSpring.sx;
    MASCOT_OPTS_SCRATCH.sy = mascotSpring.sy;
    MASCOT_OPTS_SCRATCH.armWave = Math.sin(act.steps * 1.8) * 0.55;
    MASCOT_OPTS_SCRATCH.legSwing = legSwing;
    MASCOT_OPTS_SCRATCH.showLegs = true;
    drawMascotOn(c, 112, my - 18, 0.88, expr, act.tumbleAngle, '#FFD93D', MASCOT_OPTS_SCRATCH);

    if (act.jumpY < 2) {
      var jumpHint = (view && view.preferKeyHint) ? '按空格跨水坑 ↑' : '点上方跨水坑 ↑';
      drawComicBoxOn(c, 24, 172, 128, 26, 9, '#2ED8A3', INK, 2);
      c.font = '900 11.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.fillText(jumpHint, 88, 185);
    }
    /* Live step counter & per-step gain feedback pill */
    var stepPillFill = (act.stepGainFlash || 0) > 0.15 ? '#FFD93D' : '#FFFFFF';
    drawComicBoxOn(c, 254, 172, 142, 26, 9, stepPillFill, INK, 2);
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('已迈 ' + act.steps + ' 步 · 过关 100%', 325, 185);

    var lp = act.leftPad;
    var rp = act.rightPad;
    var needLeft = act.steps === 0 || act.lastFoot === 'right';
    var needRight = act.lastFoot === 'left';
    drawComicBoxOn(c, lp.x - lp.w * 0.5, lp.y - lp.h * 0.5 + lp.pulse * 5, lp.w, lp.h, 18, needLeft ? '#FFD93D' : '#FFFFFF', INK, 5 - lp.pulse * 4);
    drawComicBoxOn(c, rp.x - rp.w * 0.5, rp.y - rp.h * 0.5 + rp.pulse * 5, rp.w, rp.h, 18, needRight ? '#2ED8A3' : '#FFFFFF', INK, 5 - rp.pulse * 4);

    c.font = '900 22px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('左脚 L', lp.x, lp.y - 7 + lp.pulse * 5);
    c.fillText('右脚 R', rp.x, rp.y - 7 + rp.pulse * 5);
    c.font = '800 11.5px system-ui, sans-serif';
    c.fillStyle = needLeft && act.steps === 0 ? '#D93B47' : '#5B5B76';
    c.fillText(act.steps === 0 ? '先踩左脚!' : '交替狂踩!', lp.x, lp.y + 19 + lp.pulse * 5);
    c.fillStyle = '#5B5B76';
    c.fillText('交替狂踩!', rp.x, rp.y + 19 + rp.pulse * 5);
  }

  function renderAct2(c, act, view, juice) {
    drawHalftonePattern(c, '#F4FBE8', 'rgba(46, 216, 163, 0.12)', view, juice);
    if (act.teacherState === 'look') {
      drawSpeedLines(c, 312, 222, 14, 'rgba(255, 61, 90, 0.14)', act.elapsed * 7, 56);
    }

    /* Wood-framed green chalkboard with chalk dust & eraser */
    drawComicBoxOn(c, 28, 140, 364, 152, 14, '#245C45', INK, 5);
    /* Subtle chalk dust smudge */
    c.fillStyle = 'rgba(255,255,255,0.06)';
    c.fillRect(42, 154, 210, 96);
    /* Wooden chalk tray + white chalk sticks + felt eraser */
    c.fillStyle = '#C98A4B';
    c.fillRect(34, 282, 352, 11);
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.strokeRect(34, 282, 352, 11);
    c.fillStyle = '#FFFFFF';
    c.fillRect(58, 277, 18, 5);
    c.strokeRect(58, 277, 18, 5);
    c.fillStyle = '#FF9F1C';
    c.fillRect(88, 273, 28, 9);
    c.strokeRect(88, 273, 28, 9);

    c.font = '700 14.5px system-ui, sans-serif';
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('高数: ∫ f(x)dx = C', 48, 174);
    c.fillText('考纲: 全书都会考', 48, 206);
    c.fillStyle = act.teacherState === 'look' ? '#FFD93D' : 'rgba(255,255,255,0.78)';
    c.fillText(act.teacherState === 'writing' ? '刷刷写板书中...' : (act.teacherState === 'warn' ? '好像有人在偷笑?!' : '抓到你玩手机了!'), 48, 250);

    /* Full-Arm 3-State Math Teacher + Crisp Green -> Yellow -> Red Suspicion/Alert Ring */
    var tx = 312;
    var ty = 264;
    var susp = clamp(act.suspicion || 0, 0, 1);
    var isRedAlert = act.teacherState === 'look' || (act.teacherState === 'warn' && susp >= 0.78);
    var isYellowAlert = !isRedAlert && (act.teacherState === 'warn' || susp >= 0.40);
    var ringColor = isRedAlert ? '#FF3D5A' : (isYellowAlert ? '#FFD93D' : '#2ED8A3');
    var tShake = act.teacherState === 'warn' ? Math.sin((act.visualTime || act.elapsed) * 65) * 4.5 : (isYellowAlert ? Math.sin((act.visualTime || act.elapsed) * 28) * 1.6 : 0);

    /* Subtle crimson screen-edge warning pulse during red-alert warn window */
    if (act.teacherState === 'warn' && susp >= 0.72) {
      c.save();
      c.strokeStyle = 'rgba(255, 61, 90, ' + (0.35 + 0.35 * Math.sin((act.visualTime || act.elapsed) * 24)).toFixed(2) + ')';
      c.lineWidth = 10;
      c.strokeRect(5, 5, LW - 10, LH - 10);
      c.restore();
    }

    c.save();
    c.translate(tx + tShake, ty);

    /* Green -> Yellow -> Red Circular Suspicion/Alert Ring around teacher's head */
    var ringY = -44;
    var ringR = 31;
    var arcFrac = act.teacherState === 'look'
      ? clamp(act.stateTimer / Math.max(0.1, act.lookDur || 1.0), 0, 1)
      : clamp(susp, 0.06, 1);
    c.save();
    c.beginPath();
    c.arc(0, ringY, ringR, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(29, 29, 44, 0.42)';
    c.lineWidth = 9;
    c.stroke();
    c.beginPath();
    c.arc(0, ringY, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * arcFrac);
    c.strokeStyle = INK;
    c.lineWidth = 9.5;
    c.lineCap = 'round';
    c.stroke();
    c.beginPath();
    c.arc(0, ringY, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * arcFrac);
    c.strokeStyle = ringColor;
    c.lineWidth = 5.5;
    c.lineCap = 'round';
    c.stroke();
    c.restore();

    if (act.teacherState === 'writing') {
      /* Connected raised dark suit arm holding chalk up to board! */
      var chalkY = -34 + Math.sin(act.chalkPhase) * 6;
      c.strokeStyle = INK;
      c.lineWidth = 15;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-24, -10); c.quadraticCurveTo(-40, -14, -36, chalkY);
      c.stroke();
      c.strokeStyle = '#3B4252';
      c.lineWidth = 9;
      c.stroke();
      c.fillStyle = '#FFE1BD';
      c.lineWidth = 2.5;
      c.strokeStyle = INK;
      c.beginPath();
      c.arc(-36, chalkY, 6.5, 0, Math.PI * 2);
      c.fill(); c.stroke();
      c.fillStyle = '#FFFFFF';
      c.fillRect(-46, chalkY - 3, 11, 5);
    }

    roundRectPath(c, -34, -22, 68, 42, 14);
    c.fillStyle = '#3B4252';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    /* Collar + red tie */
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.moveTo(-10, -22); c.lineTo(10, -22); c.lineTo(0, -4); c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = '#FF5A5F';
    c.beginPath();
    c.moveTo(-3, -15); c.lineTo(3, -15); c.lineTo(0, 6); c.closePath();
    c.fill();

    c.beginPath();
    c.arc(0, -44, 21, 0, Math.PI * 2);
    c.fillStyle = act.teacherState === 'look' ? '#FFB5A7' : '#FFE1BD';
    c.fill();
    c.stroke();

    if (act.teacherState === 'writing') {
      c.beginPath();
      c.arc(0, -45, 20, 0, Math.PI * 2);
      c.fillStyle = '#2B2B3A';
      c.fill();
      c.stroke();
      /* Crisp green/yellow status badge above teacher */
      drawComicBoxOn(c, -42, -106, 84, 24, 8, isYellowAlert ? '#FFD93D' : '#2ED8A3', INK, 2, 2);
      c.fillStyle = INK;
      c.font = '900 11px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(isYellowAlert ? '▲ 警惕准备' : '● 安心偷刷', 0, -94);
    } else if (act.teacherState === 'warn') {
      c.beginPath();
      c.arc(-6, -46, 17, Math.PI * 0.5, Math.PI * 1.9);
      c.fillStyle = '#2B2B3A';
      c.fill();
      /* Side eye peeking + escalating Yellow -> Red warning badge */
      c.fillStyle = INK;
      c.beginPath();
      c.arc(10, -44, 2.5, 0, Math.PI * 2);
      c.fill();
      drawComicBoxOn(c, -48, -110, 96, 30, 9, isRedAlert ? '#FF3D5A' : '#FF9F1C', INK, 3);
      c.fillStyle = isRedAlert ? '#FFFFFF' : INK;
      c.font = '900 13px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(isRedAlert ? '!! 快松手!' : '! 即将回头', 0, -95);
    } else {
      c.fillStyle = '#2B2B3A';
      c.beginPath();
      c.arc(0, -52, 20, Math.PI, Math.PI * 2);
      c.fill();
      /* Gleaming white anime glasses + crimson glare pupils */
      c.fillStyle = '#FFFFFF';
      c.fillRect(-15, -48, 12, 8);
      c.fillRect(3, -48, 12, 8);
      c.strokeRect(-15, -48, 12, 8);
      c.strokeRect(3, -48, 12, 8);
      c.fillStyle = '#FF3D5A';
      c.beginPath();
      c.arc(-9, -44, 2.6, 0, Math.PI * 2);
      c.arc(9, -44, 2.6, 0, Math.PI * 2);
      c.fill();
      drawComicBoxOn(c, -44, -108, 88, 28, 8, '#FF3D5A', INK, 2);
      c.fillStyle = '#FFFFFF';
      c.font = '900 12.5px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('盯着你!别碰', 0, -94);
    }
    c.restore();

    /* Vibe progress bar with explicit 60% pass line + 100% perfect star */
    var barX = 36;
    var barY = 314;
    var barW = 348;
    var passX = barX + 3 + 342 * 0.6;
    /* Red pass-line flag above bar */
    c.fillStyle = act.vibeMeter >= 60 ? '#2ED8A3' : '#FF3D5A';
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(passX, barY - 1);
    c.lineTo(passX - 6, barY - 11);
    c.lineTo(passX + 6, barY - 11);
    c.closePath();
    c.fill();
    c.stroke();

    drawComicBoxOn(c, barX, barY, barW, 24, 12, '#FFFFFF', INK, 3);
    roundRectPath(c, barX + 3, barY + 3, Math.max(10, 342 * (act.vibeMeter / 100)), 18, 9);
    c.fillStyle = act.vibeMeter >= 60 ? '#2ED8A3' : '#FFD93D';
    c.fill();
    /* Crisp dashed 60% pass threshold tick inside bar */
    c.save();
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.setLineDash([3, 3]);
    c.beginPath();
    c.moveTo(passX, barY + 2);
    c.lineTo(passX, barY + 22);
    c.stroke();
    c.setLineDash(DASH_NONE);
    c.restore();
    c.font = '900 11.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var act2BarTxt = act.vibeMeter >= 60
      ? ('✓ 已过关 ' + Math.round(act.vibeMeter) + '% (冲100%满分★)')
      : ('摸鱼进度 ' + Math.round(act.vibeMeter) + '% / 过关线 60%');
    c.fillText(act2BarTxt, 210, barY + 12.5);

    /* Protagonist behind desk */
    var mExpr = act.blushTimer > 0 ? 'blush' : (act.holding ? 'happy' : 'angel');
    MASCOT_OPTS_SCRATCH.sx = 1;
    MASCOT_OPTS_SCRATCH.sy = 1;
    MASCOT_OPTS_SCRATCH.armWave = act.holding ? -0.35 : 0.15;
    MASCOT_OPTS_SCRATCH.legSwing = 0;
    MASCOT_OPTS_SCRATCH.showLegs = false;
    drawMascotOn(c, 210, 444, 1.24, mExpr, 0, '#FFD93D', MASCOT_OPTS_SCRATCH);

    /* Wooden desk safely inside logicalY <= 614 */
    drawComicBoxOn(c, 26, 484, 368, 128, 16, '#E9B472', INK, 5);
    /* Spiral-bound math notebook + yellow pencil */
    drawComicBoxOn(c, 42, 504, 96, 74, 8, '#FFFFFF', INK, 3);
    c.fillStyle = INK;
    for (var sp = 0; sp < 5; sp++) {
      c.beginPath();
      c.arc(48, 514 + sp * 13, 2.6, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = '#3A86FF';
    c.font = '900 11px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText('高数笔记', 95, 524);
    c.fillStyle = '#9AA5B4';
    c.fillRect(60, 538, 66, 4);
    c.fillRect(60, 550, 52, 4);
    c.fillRect(60, 562, 60, 4);
    /* Pencil resting right of phone */
    c.save();
    c.translate(324, 546);
    c.rotate(-0.28);
    drawComicBoxOn(c, -34, -5, 68, 10, 3, '#FFD93D', INK, 2, 2);
    c.fillStyle = '#FF5CA8';
    c.fillRect(26, -4, 8, 8);
    c.restore();

    /* Smartphone with live scrolling colored mini meme cards */
    var py = 528 - act.phoneRaise * 94;
    drawComicBoxOn(c, 162, py, 96, 114, 14, '#1D1D2C', INK, 4);
    roundRectPath(c, 168, py + 8, 84, 98, 9);
    c.fillStyle = act.holding ? '#3A86FF' : '#2D2A4A';
    c.fill();
    c.fillStyle = act.holding ? '#FFD93D' : '#8A8FA8';
    c.font = '900 13px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(act.holding ? '狂刷热梗!' : '已藏好', 210, py + 32);
    c.font = '800 11px system-ui, sans-serif';
    c.fillStyle = '#FFFFFF';
    c.fillText(act.holding ? '松手秒装乖' : '按住偷看', 210, py + 52);
    if (act.holding) {
      var barOff = (act.feedScroll * 0.45) % 24;
      c.save();
      roundRectPath(c, 172, py + 62, 76, 40, 6);
      c.clip();
      for (var mc = 0; mc < 3; mc++) {
        var my = py + 64 + mc * 20 - barOff * 0.8;
        c.fillStyle = ACT2_CARD_COLS[mc];
        roundRectPath(c, 176, my, 68, 15, 4);
        c.fill();
      }
      c.restore();

      /* Floating 哈 / 梗 strictly on outer left/right sides (NEVER over hero's hair!) */
      for (var k = 0; k < 4; k++) {
        var hy = py - 8 - ((act.feedScroll + k * 28) % 74);
        c.font = '900 18px system-ui, sans-serif';
        c.lineWidth = 4;
        c.strokeStyle = INK;
        var ch = k % 2 === 0 ? '哈' : '梗';
        c.strokeText(ch, ACT2_SIDE_X[k], hy);
        c.fillStyle = k % 2 === 0 ? '#FF5CA8' : '#FFD93D';
        c.fillText(ch, ACT2_SIDE_X[k], hy);
      }
    }
  }

  function renderAct3(c, act, view, juice, Data) {
    drawHalftonePattern(c, '#F0F7FF', 'rgba(58, 134, 255, 0.11)', view, juice);

    /* Festive family reunion red tablecloth top border + 3 crisp unobstructed comic relatives */
    c.fillStyle = '#FFE5D9';
    c.fillRect(view.bleed.x, 114, view.bleed.w, 54);
    c.fillStyle = '#FF5A5F';
    c.beginPath();
    c.moveTo(view.bleed.x, 114);
    c.lineTo(view.bleed.x + view.bleed.w, 114);
    c.lineTo(view.bleed.x + view.bleed.w, 126);
    for (var wx = view.bleed.x + view.bleed.w; wx >= view.bleed.x - 24; wx -= 28) {
      c.quadraticCurveTo(wx - 7, 134, wx - 14, 126);
      c.quadraticCurveTo(wx - 21, 120, wx - 28, 126);
    }
    c.closePath();
    c.fill();
    c.lineWidth = 2.4;
    c.strokeStyle = INK;
    c.stroke();

    var relShocked = act.shards.length > 0;
    for (var ri = 0; ri < 3; ri++) {
      var rx = ri === 0 ? 62 : (ri === 1 ? 210 : 358);
      var rCol = ri === 0 ? '#FF5CA8' : (ri === 1 ? '#FF9F1C' : '#9B5DE5');
      var rLabel = ri === 0 ? '三姑' : (ri === 1 ? '二舅' : '大姨');
      c.save();
      c.translate(rx, 162);
      /* Shoulders */
      c.fillStyle = rCol;
      c.strokeStyle = INK;
      c.lineWidth = 2.2;
      c.beginPath();
      c.arc(0, 6, 22, Math.PI, Math.PI * 2);
      c.closePath();
      c.fill();
      c.stroke();
      /* Hair back */
      if (ri === 0) {
        c.fillStyle = '#4A3550';
        c.beginPath();
        c.arc(-12, -16, 7.5, 0, Math.PI * 2);
        c.arc(12, -16, 7.5, 0, Math.PI * 2);
        c.arc(0, -24, 9, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      } else if (ri === 2) {
        c.fillStyle = '#3B3046';
        c.beginPath();
        c.arc(0, -27, 7, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      /* Face */
      c.fillStyle = '#FFE2C2';
      c.beginPath();
      c.arc(0, -14, 12.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      /* Hair cap / bald shine */
      if (ri === 1) {
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.ellipse(-4, -22, 4, 2, -0.3, 0, Math.PI * 2);
        c.fill();
      } else if (ri === 2) {
        c.fillStyle = '#3B3046';
        c.beginPath();
        c.arc(0, -18, 12, Math.PI, Math.PI * 2);
        c.fill();
      }
      /* Eyes / glasses + shocked mouth when meme pops a bubble */
      c.fillStyle = INK;
      if (ri === 0) {
        c.strokeStyle = INK;
        c.lineWidth = 1.6;
        c.strokeRect(-9, -18, 7, 5);
        c.strokeRect(2, -18, 7, 5);
      } else {
        c.beginPath();
        c.arc(-4.5, -15, 1.8, 0, Math.PI * 2);
        c.arc(4.5, -15, 1.8, 0, Math.PI * 2);
        c.fill();
      }
      if (relShocked) {
        c.beginPath();
        c.arc(0, -7, 3.2, 0, Math.PI * 2);
        c.fill();
      } else {
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.beginPath();
        c.arc(0, -9, 3.2, 0.2, Math.PI - 0.2);
        c.stroke();
      }
      if (ri === 1) {
        /* Second Uncle holding a tiny teacup */
        c.fillStyle = '#FFFFFF';
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.fillRect(14, -6, 10, 9);
        c.strokeRect(14, -6, 10, 9);
      }
      c.font = '900 9.5px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(rLabel, 0, -1);
      c.restore();
    }

    /* Unified single-path speech bubbles (ZERO tail seam!) */
    for (var i = 0; i < act.bubbles.length; i++) {
      var b = act.bubbles[i];
      if (!b.alive) continue;
      c.save();
      c.translate(b.x, b.y);
      drawUnifiedSpeechBubble(c, 108, 48, 18, 11, '#FFFFFF', b.color);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(b.text, 0, 1);
      c.restore();
    }

    /* Shards */
    for (var s = 0; s < act.shards.length; s++) {
      var sh = act.shards[s];
      c.fillStyle = sh.color;
      c.beginPath();
      c.arc(sh.x, sh.y, 7 * (1 - sh.life / 0.55), 0, Math.PI * 2);
      c.fill();
    }

    /* Wood-grain Y Slingshot + Unmistakable Pull-Back Arrow + Dotted Aim Preview + Target Lock-On */
    var ax = act.anchorX;
    var ay = act.anchorY;
    var isDraggingSling = act.dragging && act.dragTarget === 'slingshot';
    var isKbAiming = !!act.kbCharging;
    var pullX = ax;
    var pullY = ay;
    if (isDraggingSling) {
      pullX = act.pullX;
      pullY = act.pullY;
    } else if (isKbAiming) {
      var kbPullDist = clamp(act.kbChargeTime / 0.38, 0.28, 1) * act.maxPull;
      pullX = ax - Math.cos(act.aimAngle) * kbPullDist;
      pullY = Math.max(ay - 10, ay - Math.sin(act.aimAngle) * kbPullDist);
    }
    var aimInfo = (root && root.VibeActs && root.VibeActs.computeAct3Aim) ? root.VibeActs.computeAct3Aim(act) : null;
    var pullLen = Math.hypot(ax - pullX, ay - pullY);
    var isChargingFull = aimInfo ? !!aimInfo.isCharged : ((isDraggingSling && pullLen >= act.maxPull * 0.84) || (isKbAiming && act.kbChargeTime >= 0.36));

    c.strokeStyle = INK;
    c.lineWidth = 15;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(ax, ay + 80); c.lineTo(ax, ay + 24);
    c.lineTo(ax - 52, ay - 22);
    c.moveTo(ax, ay + 24); c.lineTo(ax + 52, ay - 22);
    c.stroke();

    c.strokeStyle = '#C97B3A';
    c.lineWidth = 9;
    c.stroke();

    /* Subtle wood-grain highlight + athletic grip tape wraps */
    c.strokeStyle = '#E8A866';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(ax - 2, ay + 74); c.lineTo(ax - 2, ay + 28);
    c.stroke();
    c.strokeStyle = '#FF5A5F';
    c.lineWidth = 3;
    c.beginPath();
    for (var gy = 40; gy <= 66; gy += 9) {
      c.moveTo(ax - 6, ay + gy);
      c.lineTo(ax + 6, ay + gy + 3);
    }
    c.stroke();

    /* Elastic rubber bands + leather pouch */
    c.strokeStyle = isChargingFull ? '#FFD93D' : '#FF3D5A';
    c.lineWidth = isChargingFull ? 6.5 : 5;
    c.beginPath();
    c.moveTo(ax - 50, ay - 20); c.lineTo(pullX, pullY); c.lineTo(ax + 50, ay - 20);
    c.stroke();

    /* Unmistakable Pull-Back Arrow (idle) OR live tension/flick arrow (aiming)! */
    var tAnim = act.visualTime || act.elapsed || 0;
    if (!isDraggingSling && !isKbAiming) {
      var arrowBob = Math.sin(tAnim * 5.2) * 5;
      c.save();
      c.strokeStyle = INK;
      c.lineWidth = 6.5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(ax, ay + 24);
      c.lineTo(ax, ay + 54 + arrowBob);
      c.stroke();
      c.strokeStyle = '#FF5A5F';
      c.lineWidth = 3.5;
      c.stroke();
      /* Bold downward arrowhead */
      c.fillStyle = '#FF5A5F';
      c.strokeStyle = INK;
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(ax, ay + 66 + arrowBob);
      c.lineTo(ax - 11, ay + 49 + arrowBob);
      c.lineTo(ax + 11, ay + 49 + arrowBob);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    } else if (isDraggingSling && act.dragMode === 'pullback' && pullLen >= 10) {
      /* Bold pull-back tension vector arrow from anchor to pulled pouch */
      c.save();
      c.strokeStyle = isChargingFull ? '#FF3D5A' : '#FF9F1C';
      c.lineWidth = 4;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(pullX, pullY);
      c.stroke();
      c.setLineDash(DASH_NONE);
      var pAng = Math.atan2(pullY - ay, pullX - ax);
      c.translate(pullX, pullY);
      c.rotate(pAng);
      c.fillStyle = isChargingFull ? '#FF3D5A' : '#FF9F1C';
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(10, 0); c.lineTo(-4, -7); c.lineTo(-4, 7);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    } else if (isDraggingSling && act.dragMode === 'flick') {
      /* Upward flick direction arrow */
      c.save();
      c.strokeStyle = '#2ED8A3';
      c.lineWidth = 4;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(act.dragStartX, act.dragStartY);
      c.lineTo(act.pointerX, act.pointerY);
      c.stroke();
      c.setLineDash(DASH_NONE);
      c.restore();
    }

    /* High-contrast Dotted Trajectory Preview + Live Bubble Lock-On Reticle! */
    var showSlingControls = !act.projectile || isDraggingSling || isKbAiming;
    if (showSlingControls && aimInfo) {
      var aimVx = aimInfo.vx;
      var aimVy = aimInfo.vy;
      var showArc = aimInfo.active || (!isDraggingSling && !isKbAiming);
      if (showArc) {
        var lastPx = ax;
        var lastPy = ay;
        var lockedBubbles = [];
        var pierceBudget = isChargingFull ? 1 : 0;
        var dotCol = isChargingFull ? '#FF3D5A' : ((isDraggingSling || isKbAiming) ? '#3A86FF' : 'rgba(58, 134, 255, 0.72)');
        for (var step = 1; step <= 12; step++) {
          var tt = step * 0.048;
          var px = ax + aimVx * tt;
          var py = ay + aimVy * tt + 0.5 * 380 * tt * tt;
          if (py < 130 || px < 18 || px > LW - 18) break;
          var dotR = Math.max(2.6, (isChargingFull ? 6.2 : 5.2) - step * 0.24);
          c.fillStyle = '#FFFFFF';
          c.beginPath();
          c.arc(px, py, dotR + 2, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = dotCol;
          c.beginPath();
          c.arc(px, py, dotR, 0, Math.PI * 2);
          c.fill();
          lastPx = px;
          lastPy = py;

          /* Check predicted collision with alive bubbles for instant visual lock-on */
          var hitNow = false;
          for (var bi = 0; bi < act.bubbles.length; bi++) {
            var bb = act.bubbles[bi];
            if (!bb.alive || lockedBubbles.indexOf(bb) !== -1) continue;
            if (Math.hypot(px - bb.x, py - bb.y) <= bb.r + 22) {
              lockedBubbles.push(bb);
              if (pierceBudget > 0) {
                pierceBudget--;
              } else {
                hitNow = true;
                break;
              }
            }
          }
          if (hitNow) break;
        }
        var tipAngle = Math.atan2(aimVy + 380 * (12 * 0.048), aimVx);
        c.save();
        c.translate(lastPx, lastPy);
        c.rotate(tipAngle);
        c.fillStyle = dotCol;
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(10, 0); c.lineTo(-5, -6.5); c.lineTo(-5, 6.5);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();

        /* Draw pulsing lock-on reticle on predicted target bubble(s)! */
        for (var li = 0; li < lockedBubbles.length; li++) {
          var lb = lockedBubbles[li];
          c.save();
          c.translate(lb.x, lb.y);
          c.strokeStyle = isChargingFull ? '#FF3D5A' : '#FFD93D';
          c.lineWidth = 3.2;
          c.setLineDash([6, 4]);
          c.beginPath();
          c.arc(0, 0, 44 + Math.sin(tAnim * 14) * 3, 0, Math.PI * 2);
          c.stroke();
          c.setLineDash(DASH_NONE);
          c.restore();
        }
      }
    }

    /* Compact Left/Right Goal Threshold & Gesture Pills cleanly below bubbles (y=364, zero overlap with pulled pouch!) */
    drawComicBoxOn(c, 18, 364, 152, 26, 9, 'rgba(255,255,255,0.94)', INK, 2, 2);
    c.font = '900 10.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('过关目标', 27, 377);
    for (var gp = 0; gp < act.goalHits; gp++) {
      var pipX = 86 + gp * 17;
      c.fillStyle = gp < act.hits ? '#2ED8A3' : '#EFE9D9';
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(pipX, 377, 5.8, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }

    var rightPillBg = isChargingFull ? '#FF3D5A' : (isDraggingSling ? '#FFD93D' : 'rgba(255,255,255,0.94)');
    drawComicBoxOn(c, 250, 364, 152, 26, 9, rightPillBg, INK, 2, 2);
    c.font = '900 10.5px system-ui, sans-serif';
    c.fillStyle = isChargingFull ? '#FFFFFF' : INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var powerPct = aimInfo ? Math.round((aimInfo.powerRatio || 0) * 100) : 0;
    var slingStatus = isChargingFull
      ? '★ 满弓穿透双杀!'
      : (isDraggingSling ? (act.dragMode === 'flick' ? ('↑ 上划蓄力 ' + powerPct + '%') : ('↓ 拉弓蓄力 ' + powerPct + '%')) : '↓后拉 / ↑上划发射');
    c.fillText(slingStatus, 326, 377, 142);

    /* Full untruncated Meme Ammo Pill in pouch (visible during pre-aim even while previous shot flies!) */
    var ammoFont = '900 12.5px system-ui, sans-serif';
    if (showSlingControls) {
      var nextMeme = Data.MEME_AMMO[act.ammoIndex % Data.MEME_AMMO.length];
      var pw = Math.max(118, getCachedTextWidth(c, ammoFont, nextMeme) + 26);
      c.save();
      if (act.projectile) c.globalAlpha = 0.86;
      if (isChargingFull) {
        c.fillStyle = 'rgba(255, 90, 95, 0.35)';
        roundRectPath(c, pullX - pw * 0.5 - 6, pullY - 26, pw + 12, 52, 24);
        c.fill();
      }
      drawComicBoxOn(c, pullX - pw * 0.5, pullY - 20, pw, 40, 20, isChargingFull ? '#FF9F1C' : '#FFD93D', INK, 3);
      c.font = ammoFont;
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(nextMeme, pullX, pullY + 1);
      if (isChargingFull) {
        drawComicBoxOn(c, pullX - 42, pullY - 46, 84, 20, 8, '#FF3D5A', INK, 2, 2);
        c.font = '900 10.5px system-ui, sans-serif';
        c.fillStyle = '#FFFFFF';
        c.fillText('满弓穿透!', pullX, pullY - 36);
      } else if (act.projectile && !isDraggingSling) {
        drawComicBoxOn(c, pullX - 46, pullY - 44, 92, 18, 8, '#3A86FF', INK, 1.5, 1.8);
        c.font = '900 9.5px system-ui, sans-serif';
        c.fillStyle = '#FFFFFF';
        c.fillText('可提前预瞄!', pullX, pullY - 35);
      }
      c.restore();
    }
    if (act.projectile) {
      var pr = act.projectile;
      c.save();
      c.translate(pr.x, pr.y);
      c.rotate(pr.rot);
      var fw = Math.max(108, getCachedTextWidth(c, ammoFont, pr.shortLabel) + 22);
      if (pr.charged) {
        c.fillStyle = 'rgba(255, 90, 95, 0.38)';
        roundRectPath(c, -fw * 0.5 - 6, -25, fw + 12, 50, 22);
        c.fill();
      }
      drawComicBoxOn(c, -fw * 0.5, -19, fw, 38, 19, pr.charged ? '#FF9F1C' : '#FFD93D', INK, 3);
      c.font = ammoFont;
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(pr.shortLabel, 0, 1);
      c.restore();
    }
  }

  function renderAct4(c, act, view, juice) {
    drawHalftonePattern(c, '#FFF6E3', 'rgba(255, 159, 28, 0.12)', view, juice);
    if (act.rageTimer > 0) {
      drawSpeedLines(c, 210, 320, 14, 'rgba(255, 90, 95, 0.16)', act.elapsed * 6, 80);
    }

    /* Cafeteria menu board & stainless warming trays backdrop */
    c.fillStyle = '#FFFDF5';
    c.fillRect(0, 162, LW, 94);
    c.strokeStyle = 'rgba(29, 29, 44, 0.12)';
    c.lineWidth = 1.5;
    c.beginPath();
    for (var gx = 30; gx < LW; gx += 40) {
      c.moveTo(gx, 162); c.lineTo(gx, 256);
    }
    c.moveTo(0, 208); c.lineTo(LW, 208);
    c.stroke();
    /* Mini cafeteria menu sign + right-side auntie status sign */
    drawComicBoxOn(c, 16, 174, 92, 32, 6, '#245C45', INK, 2, 2);
    c.font = '800 10px system-ui, sans-serif';
    c.fillStyle = '#FFD93D';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('红烧肉 · 肘子', 62, 190);

    drawComicBoxOn(c, 316, 174, 88, 32, 6, act.rageTimer > 0 ? '#FF3D5A' : '#FFD93D', INK, 2, 2);
    c.fillStyle = act.rageTimer > 0 ? '#FFFFFF' : INK;
    c.font = '900 10.5px system-ui, sans-serif';
    c.fillText(act.rageTimer > 0 ? '手抖警报!' : '绝不手抖', 360, 190);

    /* Warming tray counter edge + glass sneeze guard sheen */
    c.fillStyle = '#CBD5E1';
    c.fillRect(0, 232, LW, 24);
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(0, 232); c.lineTo(LW, 232);
    c.moveTo(0, 256); c.lineTo(LW, 256);
    c.stroke();

    /* Scalloped red-white cafeteria awning stripes */
    for (var s = 0; s < 10; s++) {
      var ax0 = s * 42;
      c.fillStyle = s % 2 === 0 ? '#FF5A5F' : '#FFFFFF';
      c.beginPath();
      c.moveTo(ax0, 138);
      c.lineTo(ax0 + 42, 138);
      c.lineTo(ax0 + 42, 158);
      c.arc(ax0 + 21, 158, 21, 0, Math.PI, false);
      c.closePath();
      c.fill();
      c.lineWidth = 2.6;
      c.strokeStyle = INK;
      c.stroke();
    }

    /* Dedicated Canteen Auntie & trembling stainless ladle with specular sheen */
    var lx = act.ladleX + act.ladleJitter;
    drawCanteenAuntie(c, lx, 199, act.rageTimer > 0);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(lx + 18, 216); c.lineTo(lx, 238);
    c.stroke();
    c.beginPath();
    c.arc(lx, 243, 17, 0, Math.PI);
    c.fillStyle = '#C9D6DF';
    c.fill();
    c.lineWidth = 3;
    c.stroke();
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(lx, 243, 12, Math.PI * 0.18, Math.PI * 0.56);
    c.stroke();

    if (act.rageTimer > 0) {
      drawComicBoxOn(c, 112, 260, 196, 28, 11, '#FF5A5F', INK, 3);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('阿姨破防狂加勺！', 210, 274);
    }

    /* Falling food & bombs (all clean single silhouettes — zero intersecting arcs!) */
    for (var i = 0; i < act.items.length; i++) {
      var it = act.items[i];
      c.save();
      c.translate(it.x, it.y);
      c.rotate(it.rot);
      if (it.kind === 'knuckle') {
        c.beginPath();
        c.arc(0, 0, 29, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255, 217, 61, 0.48)';
        c.fill();
        drawComicBoxOn(c, -22, -16, 44, 32, 14, '#B93818', INK, 3);
        c.fillStyle = 'rgba(255,255,255,0.35)';
        roundRectPath(c, -15, -11, 22, 6, 3);
        c.fill();
        c.fillStyle = '#FFD93D';
        c.font = '900 12px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('肘子x2', 0, 2);
      } else if (it.kind === 'pork') {
        /* 3D caramelized braised pork cube with glossy skin + green onion specks */
        drawComicBoxOn(c, -18, -16, 36, 31, 8, '#A9321C', INK, 2.5);
        c.fillStyle = '#D95334';
        roundRectPath(c, -15, -13, 30, 8, 3);
        c.fill();
        c.fillStyle = '#FFE4C4';
        c.fillRect(-15, -4, 30, 7);
        c.fillStyle = '#8A2116';
        c.fillRect(-15, 4, 30, 8);
        c.fillStyle = 'rgba(255,255,255,0.58)';
        roundRectPath(c, -12, -12, 14, 3.5, 2);
        c.fill();
        c.fillStyle = '#2ED8A3';
        c.beginPath();
        c.arc(7, -8, 2.2, 0, Math.PI * 2);
        c.arc(-3, -6, 1.8, 0, Math.PI * 2);
        c.fill();
      } else if (it.kind === 'drumstick') {
        /* Curved pear-shaped glazed drumstick + double knuckle bone */
        c.fillStyle = '#FFFFFF';
        c.strokeStyle = INK;
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(-20, -4, 4.5, 0, Math.PI * 2);
        c.arc(-20, 4, 4.5, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.fillRect(-19, -4, 15, 8);
        c.strokeRect(-19, -4, 15, 8);
        c.beginPath();
        c.moveTo(-7, -5);
        c.bezierCurveTo(2, -17, 24, -15, 24, 0);
        c.bezierCurveTo(24, 15, 2, 17, -7, 5);
        c.closePath();
        c.fillStyle = '#E67E22';
        c.fill();
        c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.45)';
        c.beginPath();
        c.ellipse(6, -5, 8, 3, -0.25, 0, Math.PI * 2);
        c.fill();
      } else if (it.kind === 'pepper') {
        /* 3-lobe scalloped green pepper cross-section + white seeds */
        c.beginPath();
        for (var pk = 0; pk < 30; pk++) {
          var pa = (pk / 30) * Math.PI * 2;
          var pr = 17 + Math.sin(pa * 3) * 2.6;
          if (pk === 0) c.moveTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
          else c.lineTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
        }
        c.closePath();
        c.fillStyle = '#27AE60';
        c.fill();
        c.lineWidth = 3;
        c.strokeStyle = INK;
        c.stroke();
        c.beginPath();
        c.arc(0, 0, 9.5, 0, Math.PI * 2);
        c.fillStyle = '#D7FAEE';
        c.fill();
        c.stroke();
        c.fillStyle = '#FFEAA7';
        for (var sd = 0; sd < 3; sd++) {
          var sda = (sd / 3) * Math.PI * 2;
          c.beginPath();
          c.arc(Math.cos(sda) * 4.5, Math.sin(sda) * 4.5, 2, 0, Math.PI * 2);
          c.fill();
        }
      } else {
        /* Unified single-path leafy cilantro sprig (ZERO internal circle lines!) */
        c.strokeStyle = INK;
        c.lineWidth = 2.6;
        c.beginPath();
        c.moveTo(0, 2); c.lineTo(0, 18);
        c.stroke();
        c.beginPath();
        c.moveTo(0, 4);
        c.bezierCurveTo(-18, 4, -20, -10, -8, -11);
        c.bezierCurveTo(-10, -23, 10, -23, 8, -11);
        c.bezierCurveTo(20, -10, 18, 4, 0, 4);
        c.closePath();
        c.fillStyle = '#2ED8A3';
        c.fill();
        c.stroke();
      }
      c.restore();
    }

    /* 5-compartment Stainless Steel Tray with stacked caught meats */
    c.save();
    c.translate(act.trayX, act.trayY + act.trayDip);
    c.rotate(act.trayTilt);
    c.scale(act.trayScaleX || 1, act.trayScaleY || 1);
    for (var m = 0; m < act.stackedMeats.length; m++) {
      var sm = act.stackedMeats[m];
      c.fillStyle = sm.kind === 'pork' ? '#C84B31' : (sm.kind === 'knuckle' ? '#FFD93D' : '#E67E22');
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(sm.ox, sm.oy, 13, 8, 0, 0, Math.PI * 2);
      c.fill(); c.stroke();
    }
    drawComicBoxOn(c, -act.trayW * 0.5, -16, act.trayW, 34, 12, '#DDE6ED', INK, 4);
    c.fillStyle = '#FFFFFF';
    c.fillRect(-act.trayW * 0.38, -9, act.trayW * 0.76, 6);
    /* Compartment divider ticks */
    c.strokeStyle = 'rgba(29,29,44,0.32)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-act.trayW * 0.18, -12); c.lineTo(-act.trayW * 0.18, 13);
    c.moveTo(act.trayW * 0.18, -12); c.lineTo(act.trayW * 0.18, 13);
    c.stroke();
    c.restore();

    /* Crisp white pill legend with live meat progress fill & hazard limit */
    var meatPct = clamp(act.caughtMeat / Math.max(1, act.goalMeat), 0, 1);
    drawComicBoxOn(c, 36, 591, 348, 26, 12, '#FFFFFF', INK, 2, 2);
    if (meatPct > 0) {
      roundRectPath(c, 38, 593, Math.max(10, 344 * meatPct), 22, 10);
      c.fillStyle = meatPct >= 0.75 ? 'rgba(46, 216, 163, 0.45)' : 'rgba(255, 217, 61, 0.48)';
      c.fill();
    }
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('大肉 ' + act.caughtMeat + '/' + act.goalMeat + ' 过关   |   青椒/香菜 ✗ ' + act.caughtBomb + '/' + act.maxBomb, 210, 604);
  }

  function renderAct5(c, act, view, juice) {
    drawHalftonePattern(c, '#FFF1F7', 'rgba(255, 92, 168, 0.11)', view, juice);

    /* Warm oak conference table safely inside logicalY [146, 614] */
    roundRectPath(c, 26, 146, 368, 468, 36);
    c.fillStyle = '#FFF7EA';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.stroke();

    /* Subtle wood-grain rings + coffee ring + curled comic sticky note */
    c.strokeStyle = 'rgba(201, 138, 75, 0.14)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(210, 380, 152, 198, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(139, 90, 43, 0.18)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(348, 526, 17, 0.2, Math.PI * 1.85);
    c.stroke();

    c.save();
    c.translate(58, 526);
    c.rotate(-0.08);
    drawComicBoxOn(c, -15, -14, 30, 28, 3, '#FFF3B0', INK, 2, 1.8);
    c.fillStyle = 'rgba(29,29,44,0.28)';
    c.fillRect(-10, -5, 18, 2.2);
    c.fillRect(-10, 1, 14, 2.2);
    c.fillStyle = '#FFD93D';
    c.beginPath();
    c.moveTo(8, 14); c.lineTo(15, 7); c.lineTo(8, 7);
    c.closePath();
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.4;
    c.stroke();
    c.restore();

    c.strokeStyle = 'rgba(29,29,44,0.16)';
    c.lineWidth = 2;
    c.setLineDash(DASH_8_6);
    c.beginPath();
    c.moveTo(42, 380); c.lineTo(378, 380);
    c.stroke();
    c.setLineDash(DASH_NONE);

    /* Explicit Act 5 pass-threshold pips & miss limit pill cleanly in open table lane (y=248) */
    drawComicBoxOn(c, 74, 246, 272, 24, 11, 'rgba(255,255,255,0.92)', INK, 2, 2);
    c.font = '900 10.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('甩锅过关', 84, 258);
    for (var hp = 0; hp < act.goalHits; hp++) {
      c.fillStyle = hp < act.hits ? '#2ED8A3' : '#EFE9D9';
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(140 + hp * 16, 258, 5.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    c.textAlign = 'right';
    c.fillStyle = act.misses >= 2 ? '#FF3D5A' : '#5B5B76';
    c.fillText(act.hits + '/' + act.goalHits + ' · 漏接 ' + act.misses + '/' + act.maxMisses, 336, 258);

    /* Endless Tier >= 1 Moving Iced-Americano Table Bumper */
    if (act.coffeeBumper) {
      var cb = act.coffeeBumper;
      c.save();
      c.translate(cb.x, cb.y);
      if (cb.hitFlash > 0) {
        c.strokeStyle = '#FFD93D';
        c.lineWidth = 3.5;
        c.beginPath();
        c.arc(0, 0, cb.r + 5 + (1 - cb.hitFlash) * 14, 0, Math.PI * 2);
        c.stroke();
      }
      /* Cup shadow + iced americano top-down comic silhouette */
      c.fillStyle = 'rgba(29,29,44,0.22)';
      c.beginPath();
      c.arc(3, 3, cb.r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = cb.hitFlash > 0.35 ? '#FFD93D' : '#6F4E37';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, cb.r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      /* Clear lid rim + 2 ice cubes + green straw */
      c.strokeStyle = 'rgba(255,255,255,0.65)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, cb.r - 4, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = 'rgba(218, 245, 255, 0.85)';
      c.fillRect(-9, -7, 7, 7);
      c.fillRect(2, 1, 7, 7);
      c.fillStyle = '#2ED8A3';
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(5, -5, 4, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();
    }

    /* 3 Visually Distinct Non-Overlapping Slacker Teammates */
    for (var i = 0; i < act.teammates.length; i++) {
      var tm = act.teammates[i];
      var dizzy = tm.dizzyTimer > 0;
      drawComicBoxOn(c, tm.x - 42, tm.y - 31, 84, 62, 14, dizzy ? '#FFD93D' : tm.color, INK, 4);
      /* Distinct character icon per teammate */
      c.save();
      c.translate(tm.x, tm.y - 10);
      if (tm.id === 'ppt') {
        /* Big DJ headphones + floating note */
        c.strokeStyle = INK;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 0, 14, Math.PI, Math.PI * 2);
        c.stroke();
        c.fillStyle = '#1D1D2C';
        c.fillRect(-16, -4, 4, 9);
        c.fillRect(12, -4, 4, 9);
        if (!dizzy) {
          c.fillStyle = '#FFD93D';
          c.font = '900 10px system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('♪', 20, -10);
        }
      } else if (tm.id === 'code') {
        /* Dark coder hoodie arch */
        c.fillStyle = '#2B2D42';
        c.strokeStyle = INK;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, -1, 14, Math.PI * 0.9, Math.PI * 2.1);
        c.fill();
        c.stroke();
      } else if (tm.id === 'talk') {
        /* Slicked pompadour hair */
        c.fillStyle = '#232334';
        c.strokeStyle = INK;
        c.lineWidth = 1.8;
        c.beginPath();
        c.ellipse(0, -11, 12, 5.5, -0.15, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0, 11.5, 0, Math.PI * 2);
      c.fillStyle = '#FFE1BD';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      c.fillStyle = INK;
      if (dizzy) {
        c.font = '900 10px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('x_x', 0, 0);
        /* Orbiting dizzy star */
        c.fillStyle = '#FF3D5A';
        c.fillText('★', Math.cos(act.elapsed * 9 + i) * 18, -14);
      } else if (tm.id === 'talk') {
        /* Cool dark sunglasses with white glint */
        c.fillRect(-9, -4, 8, 5);
        c.fillRect(1, -4, 8, 5);
        c.fillStyle = '#FFFFFF';
        c.fillRect(-7, -3, 2.5, 1.5);
        c.fillRect(3, -3, 2.5, 1.5);
      } else if (tm.id === 'code') {
        /* Blue screen-glare coder glasses */
        c.fillStyle = 'rgba(58, 134, 255, 0.35)';
        c.fillRect(-8, -4, 6, 5);
        c.fillRect(2, -4, 6, 5);
        c.strokeStyle = INK;
        c.lineWidth = 1.6;
        c.strokeRect(-8, -4, 6, 5);
        c.strokeRect(2, -4, 6, 5);
      } else {
        c.beginPath();
        c.arc(-3.5, -1, 1.8, 0, Math.PI * 2);
        c.arc(3.5, -1, 1.8, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      c.font = '900 10.5px system-ui, sans-serif';
      c.fillStyle = dizzy ? INK : '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(dizzy ? '哎哟我做!' : tm.name, tm.x, tm.y + 13);
    }

    /* Flame / Purple Magnus-Spin Trail (zero string concat alloc via globalAlpha!) */
    var tLen = act.trail.length;
    c.save();
    for (var j = 0; j < tLen; j++) {
      var idx = (act.trailHead + j) % tLen;
      var tr = act.trail[idx];
      if (!tr.active) continue;
      c.fillStyle = tr.spin ? '#9B5DE5' : '#FF5A5F';
      c.globalAlpha = (j / tLen) * (tr.spin ? 0.52 : 0.45);
      c.beginPath();
      c.arc(tr.x, tr.y, 17 * (j / tLen), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    /* Rotating Cast-Iron Double-Handle Wok ("背锅") with curved D-handles */
    var hasSpin = Math.abs(act.ballSpin || 0) >= 0.35;
    c.save();
    c.translate(act.ballX, act.ballY);
    if (hasSpin) {
      c.strokeStyle = '#9B5DE5';
      c.lineWidth = 3.5;
      c.beginPath();
      c.arc(0, 0, act.ballR + 6, act.ballRot, act.ballRot + Math.PI * 1.3);
      c.stroke();
    }
    c.save();
    c.rotate(act.ballRot || 0);
    c.strokeStyle = INK;
    c.lineWidth = 3.8;
    c.beginPath();
    c.arc(-21, 0, 5.5, Math.PI * 0.5, Math.PI * 1.5);
    c.stroke();
    c.beginPath();
    c.arc(21, 0, 5.5, -Math.PI * 0.5, Math.PI * 0.5);
    c.stroke();
    c.restore();

    c.beginPath();
    c.arc(0, 0, act.ballR, 0, Math.PI * 2);
    c.fillStyle = '#2B2D42';
    c.fill();
    c.lineWidth = 3.2;
    c.strokeStyle = hasSpin ? '#FFD93D' : '#FF5A5F';
    c.stroke();
    /* Metallic wok highlight */
    c.strokeStyle = 'rgba(255,255,255,0.32)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, act.ballR - 5, -Math.PI * 0.85, -Math.PI * 0.35);
    c.stroke();
    c.font = '900 10px system-ui, sans-serif';
    c.fillStyle = '#FFD93D';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(act.ballTask, 0, 1);
    c.restore();

    /* Squashing Shield Paddle */
    c.save();
    c.translate(act.paddleX, act.paddleY + (act.paddleDip || 0));
    c.scale(act.paddleScaleX || 1, act.paddleScaleY || 1);
    drawComicBoxOn(c, -act.paddleW * 0.5, -14, act.paddleW, 28, 14, '#2ED8A3', INK, 4);
    c.font = '900 11.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('我先不接!', 0, 1);
    c.restore();
  }

  function drawAct6Sticker(c, st) {
    c.save();
    c.translate(st.homeX + st.dx, st.homeY + st.dy);
    c.rotate(st.rot + st.peelRatio * 0.24 * (st.cornerX || 1));
    c.scale(1 + st.peelRatio * 0.09, 1 - st.peelRatio * 0.12);

    /* White die-cut vinyl sticker halo */
    roundRectPath(c, -st.w * 0.5 - 3, -st.h * 0.5 - 3, st.w + 6, st.h + 6, 14);
    c.fillStyle = '#FFFFFF';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = INK;
    c.stroke();

    drawComicBoxOn(c, -st.w * 0.5, -st.h * 0.5, st.w, st.h, 11, st.color, INK, 4 + st.peelRatio * 4, 2.8);

    /* Curled corner strictly matching st.cornerX / st.cornerY outward direction! */
    var curl = 15 + st.peelRatio * 12;
    var cxEdge = (st.cornerX || 1) * st.w * 0.5;
    var cyEdge = (st.cornerY || -1) * st.h * 0.5;
    var ix = cxEdge - (st.cornerX || 1) * curl;
    var iy = cyEdge - (st.cornerY || -1) * curl;
    c.fillStyle = 'rgba(255,255,255,0.82)';
    c.beginPath();
    c.moveTo(ix, cyEdge);
    c.lineTo(cxEdge, iy);
    c.lineTo(ix, iy);
    c.closePath();
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = INK;
    c.stroke();

    /* Double-layer badge for Endless tier>=1 */
    if (st.layers > 1) {
      drawComicBoxOn(c, -st.w * 0.5 - 6, -st.h * 0.5 - 8, 30, 18, 6, '#FFD93D', INK, 1, 2);
      c.font = '900 10px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('×2', -st.w * 0.5 + 9, -st.h * 0.5 + 1);
    }

    c.font = '900 14.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(st.label, 0, -4);

    /* Dynamic true-direction cue (flashes crimson if dragging inward!) */
    var arrowLabel = st.arrow === '✦' ? '任意撕 ✦' : ('向外撕 ' + st.arrow);
    c.font = '900 10.5px system-ui, sans-serif';
    c.fillStyle = st.wrongDir ? '#FF3D5A' : 'rgba(29,29,44,0.82)';
    c.fillText(st.wrongDir ? ('反啦! ' + arrowLabel) : arrowLabel, 0, 16);
    c.restore();
  }

  function renderAct6(c, act, view, juice) {
    drawHalftonePattern(c, '#F9F2FF', 'rgba(155, 93, 229, 0.11)', view, juice);

    /* Social-feed card safely inside logicalY [142, 608] */
    drawComicBoxOn(c, 34, 142, 352, 464, 20, '#FFFFFF', INK, 5);
    c.save();
    c.beginPath();
    c.arc(68, 178, 18, 0, Math.PI * 2);
    c.fillStyle = '#FFD93D';
    c.fill();
    c.clip();
    drawMascotOn(c, 68, 190, 0.42, 'wink', 0, '#FFD93D');
    c.restore();
    c.beginPath();
    c.arc(68, 178, 18, 0, Math.PI * 2);
    c.lineWidth = 2.5;
    c.strokeStyle = INK;
    c.stroke();

    c.font = '900 14px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText('某自律高校人设君', 96, 172);
    c.font = '700 11px system-ui, sans-serif';
    c.fillStyle = '#6A6A82';
    c.fillText(act.tier >= 1 ? '刚刚 · 双层高P滤镜' : '刚刚 · 精致日常分享', 96, 190);

    /* High-craft Pop-Comic Dorm Truth Illustration underneath stickers! */
    var fx = 52;
    var fy = 212;
    var fw = 316;
    var fh = 316;
    var dormImg = getImage('dorm_truth');
    if (dormImg) {
      c.save();
      roundRectPath(c, fx, fy, fw, fh, 14);
      c.clip();
      c.drawImage(dormImg, fx, fy, fw, fh);
      /* Crisp Canvas status text aligned cleanly onto the dark-blue laptop screen below red triangle */
      c.save();
      c.translate(fx + fw * 0.832, fy + fh * 0.415);
      c.rotate(0.14);
      c.font = '900 9px system-ui, sans-serif';
      c.fillStyle = '#FFD93D';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('03:17 ERR', 0, 0);
      c.restore();
      c.restore();
      roundRectPath(c, fx, fy, fw, fh, 14);
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.stroke();
    } else {
      drawComicBoxOn(c, fx, fy, fw, fh, 14, '#EFE5DC', INK, 2);
      drawComicBoxOn(c, 84, 398, 78, 86, 10, '#FF5A5F', INK, 3);
      c.fillStyle = '#FFD93D';
      c.font = '900 12px system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('红烧桶面', 123, 442);
      drawComicBoxOn(c, 194, 276, 152, 106, 10, '#2B3A67', INK, 3);
      c.fillStyle = '#FF5A5F';
      c.font = '900 15px system-ui, sans-serif';
      c.fillText('03:17 ERR!', 270, 316);
      drawMascotOn(c, 123, 318, 0.72, 'dizzy', -0.08, '#FFD93D');
    }

    /* Caption, live dropping likes & explicit Act 6 peel threshold badge */
    c.textAlign = 'left';
    c.fillStyle = INK;
    c.font = '800 12px system-ui, sans-serif';
    c.fillText('“今天又是从从容容元气满满的一天”', 54, 554);
    c.fillStyle = act.likesCount < 100 ? '#5B5B76' : '#FF5A5F';
    c.font = '900 14px system-ui, sans-serif';
    c.fillText('♥ ' + (act.likesCount >= 999 ? '999+' : act.likesCount) + ' 赞', 54, 582);

    var peelPct = clamp(act.peeledCount / Math.max(1, act.goalPeel), 0, 1);
    drawComicBoxOn(c, 224, 569, 144, 25, 10, '#FFF8E7', INK, 2, 2);
    if (peelPct > 0) {
      roundRectPath(c, 226, 571, Math.max(8, 140 * peelPct), 21, 8);
      c.fillStyle = '#2ED8A3';
      c.fill();
    }
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('已撕 ' + act.peeledCount + '/' + act.goalPeel + ' 过关', 296, 582);

    /* Die-cut white-bordered stickers using hoisted zero-closure helper */
    for (var i = 0; i < act.stickers.length; i++) {
      if (!act.stickers[i].peeled && act.stickers[i] !== act.activeSticker) {
        drawAct6Sticker(c, act.stickers[i]);
      }
    }
    if (act.activeSticker && !act.activeSticker.peeled) {
      drawAct6Sticker(c, act.activeSticker);
    }

    for (var f = 0; f < act.flyingStickers.length; f++) {
      var fs = act.flyingStickers[f];
      c.save();
      c.globalAlpha = clamp(1 - fs.life, 0, 1);
      c.translate(fs.x, fs.y);
      c.rotate(fs.rot);
      drawComicBoxOn(c, -fs.w * 0.5, -fs.h * 0.5, fs.w, fs.h, 12, fs.color, INK, 2);
      c.font = '900 14px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.fillText(fs.label, 0, 1);
      c.restore();
    }
  }

  function renderAct7(c, act, view, juice) {
    drawHalftonePattern(c, '#FFF3F0', 'rgba(255, 61, 90, 0.1)', view, juice);

    /* Crisp corner-folded cyber desktop PDF icons behind dialog */
    for (var fi = 0; fi < ACT7_DESKTOP_FILES.length; fi++) {
      var fl = ACT7_DESKTOP_FILES[fi];
      c.save();
      c.globalAlpha = 0.72;
      c.translate(fl.x, fl.y);
      c.beginPath();
      c.moveTo(-14, -18);
      c.lineTo(6, -18);
      c.lineTo(14, -10);
      c.lineTo(14, 14);
      c.lineTo(-14, 14);
      c.closePath();
      c.fillStyle = '#FFFFFF';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      /* Red PDF header strip + dog-ear fold + 3 doc lines */
      c.fillStyle = '#FF5A5F';
      c.fillRect(-12, -16, 17, 6);
      c.fillStyle = '#E2E8F0';
      c.beginPath();
      c.moveTo(6, -18); c.lineTo(6, -10); c.lineTo(14, -10);
      c.closePath();
      c.fill();
      c.lineWidth = 1.4;
      c.stroke();
      c.fillStyle = '#94A3B8';
      c.fillRect(-9, -4, 18, 2.2);
      c.fillRect(-9, 1, 14, 2.2);
      c.fillRect(-9, 6, 16, 2.2);
      c.font = '800 9.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(fl.name, 0, 18);
      c.restore();
    }

    /* Countdown clock (loose slotted rivets OR Endless Hotfix steel clamp) */
    var clockLocked = act.lockedSolution === 'clock_hacker';
    var cBob = (act.dragTarget === 'clock' || act.clockRivetsBroken || clockLocked) ? 0 : Math.sin(act.hintPulse * 0.9) * 2.2;
    var clockLiftY = act.clockDragY + cBob;

    if (act.clockRivetsBroken) {
      /* Golden time-warp ripples during clock_hacker outro */
      c.strokeStyle = 'rgba(255, 217, 61, 0.65)';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(act.clockX, clockLiftY, 94 + Math.sin(act.elapsed * 18) * 6, 48, 0, 0, Math.PI * 2);
      c.stroke();
    }

    drawComicBoxOn(c, act.clockX - 72, clockLiftY - 38, 144, 76, 18, '#1D1D2C', act.clockRivetsBroken ? '#2ED8A3' : (clockLocked ? '#9AA5B4' : '#FF3D5A'), 4);

    if (clockLocked) {
      /* Endless Hotfix steel clamp over top corners */
      c.fillStyle = '#FF9F1C';
      c.strokeStyle = INK;
      c.lineWidth = 2.4;
      c.fillRect(act.clockX - 76, clockLiftY - 40, 26, 14);
      c.strokeRect(act.clockX - 76, clockLiftY - 40, 26, 14);
      c.fillRect(act.clockX + 50, clockLiftY - 40, 26, 14);
      c.strokeRect(act.clockX + 50, clockLiftY - 40, 26, 14);
    } else if (!act.clockRivetsBroken) {
      /* Slotted loose screws (scalar loop — 0 array alloc!) */
      for (var ri = -1; ri <= 1; ri += 2) {
        var rvxPos = act.clockX + ri * 58;
        c.fillStyle = '#CBD5E1';
        c.strokeStyle = INK;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(rvxPos, clockLiftY - 24, 4, 0, Math.PI * 2);
        c.fill(); c.stroke();
        c.beginPath();
        c.moveTo(rvxPos - 2.5, clockLiftY - 26); c.lineTo(rvxPos + 2.5, clockLiftY - 22);
        c.stroke();
      }
    }

    c.font = '900 36px system-ui, sans-serif';
    c.fillStyle = act.clockRivetsBroken ? '#2ED8A3' : '#FFD93D';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var clkStr = act.clockRivetsBroken ? '99:59' : ((act.clockSeconds < 10 ? '0' : '') + act.clockSeconds + 's');
    c.fillText(clkStr, act.clockX, clockLiftY + 2);

    /* Flying popped rivets during clock_hacker outro */
    for (var rv = 0; rv < act.poppedRivets.length; rv++) {
      var prv = act.poppedRivets[rv];
      c.save();
      c.translate(prv.x, prv.y);
      c.rotate(prv.rot);
      c.fillStyle = '#CBD5E1';
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 5.5, 0, Math.PI * 2);
      c.fill(); c.stroke();
      c.restore();
    }

    /* Retro OS Dialog Window with TOP-ROUNDED / BOTTOM-SQUARE blue titlebar (fixes rounded-bottom defect!) */
    drawComicBoxOn(c, 32, 276, 356, 334, 18, '#FFFFFF', INK, 6);
    topRoundRectPath(c, 32, 276, 356, 42, 18);
    c.fillStyle = '#3A86FF';
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.stroke();

    for (var di = 0; di < 3; di++) {
      c.fillStyle = ACT7_DOT_COLS[di];
      c.beginPath();
      c.arc(52 + di * 16, 297, 5, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 1.8;
      c.stroke();
    }
    c.font = '900 13px system-ui, sans-serif';
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'left';
    c.fillText(act.lockedSolution ? '论文终稿_防外挂补丁_v10.pdf' : '论文终稿_真最终版_v9.pdf', 100, 298);

    c.textAlign = 'center';
    c.fillStyle = act.progressPct >= 100 ? '#169870' : INK;
    c.font = '900 18px system-ui, sans-serif';
    c.fillText('上传进度：' + act.progressPct.toFixed(1) + '%', 210, 348);

    /* Physical glass progress tube */
    var gx = Math.sin(act.elapsed * 70) * act.glassShake * 6;
    var barW = (act.barRight - act.barLeft) + act.barStretch;
    var glassLocked = act.lockedSolution === 'glass_smasher';
    drawComicBoxOn(c, act.barLeft + gx, act.barY - act.barH * 0.5, Math.max(barW, 200), act.barH, 16, '#F0ECE1', INK, 4);
    roundRectPath(c, act.barLeft + 4 + gx, act.barY - act.barH * 0.5 + 4, Math.max(12, barW - 8), act.barH - 8, 12);
    c.fillStyle = act.progressPct >= 100 ? '#2ED8A3' : '#FF5A5F';
    c.fill();

    if (glassLocked) {
      /* Blue translucent blast-proof striped film */
      c.save();
      roundRectPath(c, act.barLeft + 4 + gx, act.barY - act.barH * 0.5 + 4, Math.max(12, barW - 8), act.barH - 8, 12);
      c.clip();
      c.strokeStyle = 'rgba(58, 134, 255, 0.55)';
      c.lineWidth = 6;
      c.beginPath();
      for (var sx = act.barLeft - 20; sx < act.barRight + 40; sx += 20) {
        c.moveTo(sx + gx, act.barY - 24);
        c.lineTo(sx - 18 + gx, act.barY + 24);
      }
      c.stroke();
      c.restore();
    }

    /* Specular glass shine */
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(act.barLeft + 18 + gx, act.barY - 12);
    c.lineTo(act.barLeft + 102 + gx, act.barY - 12);
    c.stroke();

    /* Dendritic glass cracks */
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 2.8;
    for (var i = 0; i < act.cracks.length; i++) {
      var cr = act.cracks[i];
      var ex = cr.x + gx + Math.cos(cr.ang) * cr.len;
      var ey = cr.y + Math.sin(cr.ang) * cr.len;
      c.beginPath();
      c.moveTo(cr.x + gx, cr.y);
      c.lineTo(ex, ey);
      c.lineTo(ex + Math.cos(cr.ang + 0.7) * (cr.len * 0.45), ey + Math.sin(cr.ang + 0.7) * (cr.len * 0.45));
      c.stroke();
    }

    /* Torn window border splinters (bar_breaker climax!) */
    for (var sp = 0; sp < act.frameSplinters.length; sp++) {
      var fsp = act.frameSplinters[sp];
      c.save();
      c.translate(fsp.x, fsp.y);
      c.rotate(fsp.rot);
      c.fillStyle = fsp.color;
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.fillRect(-fsp.w * 0.5, -fsp.h * 0.5, fsp.w, fsp.h);
      c.strokeRect(-fsp.w * 0.5, -fsp.h * 0.5, fsp.w, fsp.h);
      c.restore();
    }

    /* Emerald green bursting progress liquid drops (glass_smasher climax!) */
    for (var ld = 0; ld < act.liquidDrops.length; ld++) {
      var dr = act.liquidDrops[ld];
      c.fillStyle = '#2ED8A3';
      c.strokeStyle = INK;
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(dr.x, dr.y, dr.r, 0, Math.PI * 2);
      c.fill(); c.stroke();
    }

    /* Shattered flying glass shards */
    for (var si = 0; si < act.glassShards.length; si++) {
      var gs = act.glassShards[si];
      c.save();
      c.translate(gs.x, gs.y);
      c.rotate(gs.rot);
      c.fillStyle = 'rgba(220, 245, 255, 0.92)';
      c.strokeStyle = INK;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -gs.size); c.lineTo(gs.size * 0.8, gs.size * 0.7); c.lineTo(-gs.size * 0.7, gs.size * 0.5);
      c.closePath();
      c.fill(); c.stroke();
      c.restore();
    }

    /* Yellow grip knob (OR Endless Hotfix padlock!) */
    var barLocked = act.lockedSolution === 'bar_breaker';
    var twitch = (act.dragTarget === 'handle' || act.solution || barLocked) ? 0 : Math.sin(act.hintPulse * 2.4) * 3;
    var hx = (act.dragTarget === 'handle' || act.keyHandleProgress > 0 || act.solution === 'bar_breaker' ? act.handleDragX : act.handleX) + twitch + gx;
    drawComicBoxOn(c, hx - 20, act.handleY - 26, 40, 52, 12, barLocked ? '#9AA5B4' : '#FFD93D', INK, 3);
    c.strokeStyle = INK;
    c.lineWidth = 2.4;
    if (barLocked) {
      /* Mini padlock glyph */
      c.beginPath();
      c.arc(hx, act.handleY - 6, 7, Math.PI, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#FF9F1C';
      c.fillRect(hx - 9, act.handleY - 5, 18, 15);
      c.strokeRect(hx - 9, act.handleY - 5, 18, 15);
    } else {
      c.beginPath();
      c.moveTo(hx - 5, act.handleY - 10); c.lineTo(hx - 5, act.handleY + 10);
      c.moveTo(hx + 2, act.handleY - 10); c.lineTo(hx + 2, act.handleY + 10);
      c.moveTo(hx + 9, act.handleY - 10); c.lineTo(hx + 9, act.handleY + 10);
      c.stroke();
    }

    /* Live Act 7 breakthrough threshold readout cleanly between bar and submit button */
    var act7Status = '目标：用野路子突破 100% 过关！';
    if (act.solution && act.solution !== 'timeout') act7Status = '★ 破局成功！100%+ 达标！';
    else if (act.smashCount > 0) act7Status = '敲碎玻璃进度：' + act.smashCount + '/' + act.smashGoal + ' 拳破管！';
    else if (act.barStretch > 0) act7Status = '强拽进度：' + act.progressPct.toFixed(1) + '% → 104% 破窗！';
    else if (act.clockDragY < act.clockY - 4) act7Status = '向上撬表盘：改写截止时间！';
    drawComicBoxOn(c, 74, 444, 272, 24, 9, '#FFF8E7', INK, 1.5, 1.8);
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = act.solution ? '#169870' : '#4A4A62';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(act7Status, 210, 456, 258);

    /* Submit button — flips victorious emerald/gold during 0.85s break-out climax! */
    var sb = act.submitBtn;
    var sx = Math.sin(act.elapsed * 60) * sb.shake * 8;
    var solved = !!act.solution && act.solution !== 'timeout';
    var btnFill = solved ? (act.solution === 'clock_hacker' ? '#FFD93D' : '#2ED8A3') : '#D0D3DC';
    var btnText = '提交（已灰）';
    if (act.solution === 'bar_breaker') btnText = '已硬塞提交！';
    else if (act.solution === 'clock_hacker') btnText = 'DDL 已改写！';
    else if (act.solution === 'glass_smasher') btnText = '物理强行提交！';

    drawComicBoxOn(c, sb.x - sb.w * 0.5 + sx, sb.y - sb.h * 0.5, sb.w, sb.h, 15, btnFill, INK, 4);
    c.font = '900 17px system-ui, sans-serif';
    c.fillStyle = solved ? INK : '#6B7280';
    c.fillText(btnText, sb.x + sx, sb.y + 1);

    if (act.mockTimer > 0 && act.mockText) {
      var mockFont = '900 12.5px system-ui, sans-serif';
      var mw = clamp(getCachedTextWidth(c, mockFont, act.mockText) + 28, 176, 326);
      drawComicBoxOn(c, 210 - mw * 0.5, 562, mw, 34, 11, '#FF3D5A', INK, 3);
      c.font = mockFont;
      c.fillStyle = '#FFFFFF';
      c.fillText(act.mockText, 210, 579);
    }
  }

  function renderAct8(c, act, view, juice) {
    var warm = clamp(act.inflation / 100, 0, 1);
    var bleed = view.bleed;

    if (act.burstDone) {
      drawHalftonePattern(c, '#FFF5D6', 'rgba(255, 159, 28, 0.14)', view, juice);
      drawSpeedLines(c, 210, 396, 18, 'rgba(255, 217, 61, 0.55)', act.elapsed * 2, 72);

      /* Golden celebratory medallion glow behind bespoke die-cut Hero Cheer PNG! */
      var cheerBob = Math.sin(act.elapsed * 10) * 4;
      c.save();
      c.beginPath();
      c.arc(210, 404 + cheerBob, 82, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255, 217, 61, 0.34)';
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(255, 159, 28, 0.5)';
      c.stroke();
      c.restore();

      var cheerImg = getImage('hero_cheer');
      if (cheerImg) {
        c.save();
        c.translate(210, 404 + cheerBob);
        c.rotate(Math.sin(act.elapsed * 7) * 0.04);
        c.drawImage(cheerImg, -87, -87, 174, 174);
        c.restore();
      } else {
        MASCOT_OPTS_SCRATCH.sx = 1;
        MASCOT_OPTS_SCRATCH.sy = 1;
        MASCOT_OPTS_SCRATCH.armWave = Math.sin(act.elapsed * 12) * 0.45;
        MASCOT_OPTS_SCRATCH.legSwing = 0;
        MASCOT_OPTS_SCRATCH.showLegs = false;
        drawMascotOn(c, 210, 412, 1.38, 'happy', 0, '#FFD93D', MASCOT_OPTS_SCRATCH);
      }

      drawComicBoxOn(c, 54, 184, 312, 56, 18, '#FFD93D', INK, 5);
      c.font = '900 22px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('奶茶 + 小火锅 走起！', 210, 213);

      /* Bespoke Pop-Comic PNG Milk Tea & Hotpot Props with animated rising comic steam! */
      var teaImg = getImage('prop_milktea');
      var potImg = getImage('prop_hotpot');
      var bobL = Math.sin(act.elapsed * 8) * 5;
      var bobR = Math.cos(act.elapsed * 8) * 5;

      if (teaImg) {
        c.drawImage(teaImg, 66, 488 + bobL, 122, 122);
      } else {
        drawComicBoxOn(c, 94, 502, 86, 102, 16, '#FFF1D6', INK, 4);
      }
      if (potImg) {
        c.drawImage(potImg, 224, 486 + bobR, 128, 128);
      } else {
        drawComicBoxOn(c, 234, 512, 98, 88, 22, '#FF5A5F', INK, 4);
      }

      /* Animated rising white comic steam wisps above hotpot */
      c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      c.lineWidth = 3.5;
      c.lineCap = 'round';
      for (var st = 0; st < 3; st++) {
        var sx = 266 + st * 22;
        var sy = 492 - ((act.elapsed * 32 + st * 14) % 34);
        c.beginPath();
        c.moveTo(sx, sy + 14);
        c.quadraticCurveTo(sx - 6, sy + 7, sx, sy);
        c.quadraticCurveTo(sx + 6, sy - 7, sx, sy - 14);
        c.stroke();
      }
      return;
    }

    /* Cached midnight-to-sunrise radial gradients (ZERO per-frame createRadialGradient!) */
    if (act8GradCtx !== c) {
      act8GradCtx = c;
      act8GradCool = c.createRadialGradient(210, 420, 40, 210, 420, 480);
      act8GradCool.addColorStop(0, '#352F5B');
      act8GradCool.addColorStop(1, '#18162E');
      act8GradWarm = c.createRadialGradient(210, 420, 40, 210, 420, 480);
      act8GradWarm.addColorStop(0, '#6B4378');
      act8GradWarm.addColorStop(1, '#2D2448');
      act8BubbleGrad = c.createRadialGradient(0, 0, 12, 0, 0, 100);
      act8BubbleGrad.addColorStop(0, 'rgba(255, 240, 145, 0.48)');
      act8BubbleGrad.addColorStop(0.68, 'rgba(255, 217, 61, 0.76)');
      act8BubbleGrad.addColorStop(1, 'rgba(255, 198, 40, 0.9)');
    }
    c.fillStyle = warm > 0.55 ? act8GradWarm : act8GradCool;
    c.fillRect(bleed.x, bleed.y, bleed.w, bleed.h);

    /* Midnight dorm window + crescent moon & twinkling stars */
    c.save();
    c.globalAlpha = 0.42;
    drawComicBoxOn(c, 276, 152, 108, 92, 10, '#10142A', '#3B4268', 0, 2.5);
    c.strokeStyle = '#3B4268';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(330, 152); c.lineTo(330, 244);
    c.moveTo(276, 198); c.lineTo(384, 198);
    c.stroke();
    /* Crescent moon */
    c.fillStyle = '#FFD93D';
    c.beginPath();
    c.arc(304, 176, 11, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#10142A';
    c.beginPath();
    c.arc(309, 173, 9.5, 0, Math.PI * 2);
    c.fill();
    /* Twinkling stars (hoisted array, separate paths!) */
    c.fillStyle = '#FFF8E7';
    for (var stIdx = 0; stIdx < ACT8_STARS.length; stIdx++) {
      c.beginPath();
      c.arc(ACT8_STARS[stIdx][0], ACT8_STARS[stIdx][1], ACT8_STARS[stIdx][2], 0, Math.PI * 2);
      c.fill();
    }
    c.restore();

    if (act.biteFlash > 0.05) {
      c.save();
      c.fillStyle = '#FF3D5A';
      c.globalAlpha = act.biteFlash * 0.24;
      c.fillRect(bleed.x, bleed.y, bleed.w, bleed.h);
      c.restore();
    }

    drawMascotOn(c, 210, 436, 0.94, act.squeeze > 0.65 || act.biteFlash > 0.1 ? 'panic' : 'normal', 0, '#FFD93D');

    /* Jagged Dark-Smoke Shadow Demons + Endless Red-Eye Slap Target Reticle! */
    for (var i = 0; i < act.demons.length; i++) {
      var dm = act.demons[i];
      var isTarget = act.tier >= 1 && i === act.activeTargetIdx && !dm.blasted;
      c.save();
      c.translate(dm.x, dm.y);
      if (isTarget) {
        var pulseR = 54 + Math.sin(act.elapsed * 14) * 5;
        c.strokeStyle = '#FFD93D';
        c.lineWidth = 3.2;
        c.setLineDash(DASH_8_6);
        c.beginPath();
        c.arc(0, 0, pulseR, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash(DASH_NONE);
      }
      c.rotate(dm.rot + (dm.biting ? Math.sin(act.elapsed * 40) * 0.09 : 0));

      /* Jagged shadow silhouette */
      c.beginPath();
      for (var pk = 0; pk < 16; pk++) {
        var ang = (pk / 16) * Math.PI * 2;
        var rx = pk % 2 === 0 ? 58 : 44;
        var ry = pk % 2 === 0 ? 40 : 30;
        var px = Math.cos(ang) * rx;
        var py = Math.sin(ang) * ry;
        if (pk === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.closePath();
      c.fillStyle = dm.color;
      c.fill();
      c.lineWidth = isTarget ? 4 : 3;
      c.strokeStyle = isTarget ? '#FFD93D' : (dm.biting ? '#FFD93D' : '#FF5A5F');
      c.stroke();

      /* Little devil horns */
      c.fillStyle = '#FF5A5F';
      c.beginPath();
      c.moveTo(-26, -28); c.lineTo(-34, -44); c.lineTo(-14, -32); c.closePath();
      c.moveTo(26, -28); c.lineTo(34, -44); c.lineTo(14, -32); c.closePath();
      c.fill(); c.stroke();

      /* Glowing eyes + chomping mouth */
      c.fillStyle = (dm.biting || isTarget) ? '#FF3D5A' : '#FFD93D';
      c.beginPath();
      c.arc(-16, -12, isTarget ? 5.2 : 4, 0, Math.PI * 2);
      c.arc(16, -12, isTarget ? 5.2 : 4, 0, Math.PI * 2);
      c.fill();

      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(dm.label, 0, 2);

      if (dm.biting) {
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.moveTo(-16, 14); c.lineTo(-10, 22); c.lineTo(-4, 14);
        c.lineTo(2, 22); c.lineTo(8, 14); c.lineTo(14, 22); c.lineTo(18, 14);
        c.closePath();
        c.fill();
      }
      if (isTarget) {
        drawComicBoxOn(c, -26, -54, 52, 20, 8, '#FF3D5A', INK, 2, 1.8);
        c.font = '900 10.5px system-ui, sans-serif';
        c.fillStyle = '#FFFFFF';
        c.fillText('拍飞!', 0, -44);
      }
      c.restore();
    }

    /* Explicit 100% Target Burst Ring (exact burst radius r=156) + Radial Progress Arc! */
    var targetR = 156;
    var infFrac = clamp(act.inflation / Math.max(1, act.goalInflation), 0, 1);
    c.save();
    /* Dashed golden 100% burst threshold perimeter */
    c.strokeStyle = 'rgba(255, 217, 61, 0.72)';
    c.lineWidth = 3.2;
    c.setLineDash([10, 7]);
    c.beginPath();
    c.arc(act.bubbleX, act.bubbleY, targetR, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash(DASH_NONE);
    /* Sweeping radial progress fill along the 100% target ring */
    if (infFrac > 0.01) {
      c.strokeStyle = infFrac >= 0.8 ? '#2ED8A3' : '#FFD93D';
      c.lineWidth = 6;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(act.bubbleX, act.bubbleY, targetR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * infFrac);
      c.stroke();
    }
    c.restore();

    /* Translucent Radiant Golden Inflatable Bubble「爱你老己！」(hero remains visible through center!) */
    var r = 52 + (act.inflation / 100) * 104 + act.bubblePulse * 14;
    c.save();
    /* Soft outer golden aura */
    c.beginPath();
    c.arc(act.bubbleX, act.bubbleY, r + 8, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255, 217, 61, 0.24)';
    c.fill();

    c.save();
    c.translate(act.bubbleX, act.bubbleY);
    c.scale(r / 100, r / 100);
    c.beginPath();
    c.arc(0, 0, 100, 0, Math.PI * 2);
    c.fillStyle = act8BubbleGrad;
    c.fill();
    c.restore();

    c.beginPath();
    c.arc(act.bubbleX, act.bubbleY, r, 0, Math.PI * 2);
    c.lineWidth = 4;
    c.strokeStyle = INK;
    c.stroke();

    c.beginPath();
    c.arc(act.bubbleX - r * 0.34, act.bubbleY - r * 0.34, r * 0.16, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.72)';
    c.fill();

    c.font = '900 ' + Math.round(18 + (act.inflation / 100) * 15) + 'px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('爱你老己！', act.bubbleX, act.bubbleY - 6);
    c.font = '900 12px system-ui, sans-serif';
    c.fillText('狂点撑爆！' + Math.round(act.inflation) + '% / 100%', act.bubbleX, act.bubbleY + 20);
    c.restore();

    /* Bottom explicit 100% ring threshold pill cleanly above safe area (y=588) */
    drawComicBoxOn(c, 74, 588, 272, 26, 11, '#FFFFFF', INK, 2, 2.2);
    roundRectPath(c, 76, 590, Math.max(8, 268 * infFrac), 22, 9);
    c.fillStyle = infFrac >= 0.8 ? 'rgba(46, 216, 163, 0.5)' : 'rgba(255, 217, 61, 0.55)';
    c.fill();
    c.font = '900 11px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('撑满金色虚线环即过关 · 当前 ' + Math.round(act.inflation) + '/100%', 210, 601);
  }

  /* ---------- Art-Consistent Pop-Comic Gesture Ghost Hint (Active during Opening Freeze & Fade-Out) ---------- */

  function drawComicGhostHand(c, x, y, pressed, scale) {
    var sc = (scale || 1) * (pressed ? 0.9 : 1.0);
    c.save();
    c.translate(x, y);
    if (pressed) {
      c.strokeStyle = '#FFD93D';
      c.lineWidth = 3.2;
      c.beginPath();
      c.arc(0, -14, 18, 0, Math.PI * 2);
      c.stroke();
    }
    c.scale(sc, sc);
    /* Crisp cartoon white-gloved pointing hand */
    c.fillStyle = '#FFFFFF';
    c.strokeStyle = INK;
    c.lineWidth = 2.8;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-5, -18);
    c.quadraticCurveTo(-5, -26, 0, -26);
    c.quadraticCurveTo(5, -26, 5, -18);
    c.lineTo(5, -4);
    c.lineTo(13, -4);
    c.quadraticCurveTo(18, -4, 18, 2);
    c.lineTo(18, 12);
    c.quadraticCurveTo(18, 22, 6, 22);
    c.lineTo(-6, 22);
    c.quadraticCurveTo(-16, 22, -16, 11);
    c.lineTo(-16, 2);
    c.quadraticCurveTo(-16, -4, -10, -4);
    c.lineTo(-5, -4);
    c.closePath();
    c.fill();
    c.stroke();
    /* Cuff */
    drawComicBoxOn(c, -11, 20, 22, 8, 3, '#FFD93D', INK, 0, 2);
    c.restore();
  }

  function renderOpeningGuide(c, act, view) {
    if (!act || act.done || act.outroTimer > 0 || act.burstDone) return;
    var isFrozen = (act.openingFreezeTimer || 0) > 0;
    var gTimer = act.ghostHintTimer || 0;
    if (!isFrozen && gTimer <= 0.02) return;

    var alpha = isFrozen ? 0.96 : clamp(gTimer / 0.9, 0, 0.96);
    var t = act.visualTime || 0;
    var idx = act.actIndex;
    var label = (act.meta && act.meta.ghostLabel) || act.meta.shortHint || '';

    c.save();
    c.globalAlpha = alpha;

    if (idx === 0) {
      /* Act 1: Alternating Left/Right Foot Ghost Tap (offset slightly lower-right so L/R labels stay 100% readable) */
      var altLeft = Math.floor(t / 0.42) % 2 === 0;
      var tapX = (altLeft ? act.leftPad.x : act.rightPad.x) + 36;
      var tapY = act.leftPad.y + 22;
      var press = (t % 0.42) < 0.22;
      drawComicGhostHand(c, tapX, tapY, press, 0.92);
      drawComicBoxOn(c, 64, 488, 292, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, 210, 503.5, 274);
    } else if (idx === 1) {
      /* Act 2: Hold Phone -> Release on Yellow/Red Ring (positioned on lower phone half so status text stays unobstructed) */
      var holdCycle = (t % 1.4) < 0.85;
      drawComicGhostHand(c, 210, holdCycle ? 604 : 584, holdCycle, 0.94);
      drawComicBoxOn(c, 58, 464, 304, 30, 14, holdCycle ? '#2ED8A3' : '#FF5A5F', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = holdCycle ? INK : '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(holdCycle ? '👇 按住屏幕/空格 偷刷热梗' : '✋ 绿→黄→红警报 立刻松手!', 210, 479.5, 286);
    } else if (idx === 2) {
      /* Act 3: Animated Pull-Back Hand + Upward Flick Hint (auto-hides immediately when actively aiming!) */
      if (!act.dragging && !act.kbCharging && act.projectilesFired === 0) {
        var cyc = (t % 1.35) / 1.35;
        var pullOff = cyc < 0.7 ? (cyc / 0.7) * 54 : 54 * (1 - (cyc - 0.7) / 0.3);
        drawComicGhostHand(c, act.anchorX + 34, act.anchorY + 24 + pullOff, cyc < 0.72, 0.94);
        drawComicBoxOn(c, 58, 432, 304, 30, 14, '#FFD93D', INK, 3.5, 2.8);
        c.font = '900 13.5px system-ui, sans-serif';
        c.fillStyle = INK;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('↓ 向后拉弓松手  或  ↑ 向上快划发射', 210, 447.5, 286);
      }
    } else if (idx === 3) {
      /* Act 4: Left-Right Tray Drag Ghost */
      var swX = 210 + Math.sin(t * 4.4) * 66;
      c.strokeStyle = '#FF5A5F';
      c.lineWidth = 3.2;
      c.setLineDash([6, 5]);
      c.beginPath();
      c.moveTo(132, 556); c.lineTo(288, 556);
      c.stroke();
      c.setLineDash(DASH_NONE);
      drawComicGhostHand(c, swX, 566, true, 0.92);
      drawComicBoxOn(c, 58, 494, 304, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('← 左右拖餐盘接 8 块肉 · 避青椒 →', 210, 509.5, 286);
    } else if (idx === 4) {
      /* Act 5: Left-Right Paddle Slide Ghost */
      var padSwX = 210 + Math.sin(t * 4.6) * 66;
      c.strokeStyle = '#FF5CA8';
      c.lineWidth = 3.2;
      c.setLineDash([6, 5]);
      c.beginPath();
      c.moveTo(132, 576); c.lineTo(288, 576);
      c.stroke();
      c.setLineDash(DASH_NONE);
      drawComicGhostHand(c, padSwX, 586, true, 0.92);
      drawComicBoxOn(c, 62, 510, 296, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('← 左右滑挡板 · 把锅狠狠弹回去 →', 210, 525.5, 278);
    } else if (idx === 5) {
      /* Act 6: Outward Sticker Peel Ghost */
      var pProg = (t % 1.15) / 1.15;
      var sx0 = 274;
      var sy0 = 286;
      c.strokeStyle = '#FF3D5A';
      c.lineWidth = 3.2;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(sx0, sy0); c.lineTo(sx0 + 54, sy0 - 44);
      c.stroke();
      c.setLineDash(DASH_NONE);
      drawComicGhostHand(c, sx0 + pProg * 54, sy0 - pProg * 44, pProg < 0.8, 0.92);
      drawComicBoxOn(c, 64, 508, 292, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('↗ 按贴纸箭头向外拖撕 (或按空格)', 210, 523.5, 274);
    } else if (idx === 6) {
      /* Act 7: Non-spoiler playful nudge */
      drawComicBoxOn(c, 54, 472, 312, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(label, 210, 487.5, 294);
    } else if (idx === 7) {
      /* Act 8: Rapid Tap Pulse on Golden Bubble */
      var pulseBeat = (t % 0.34) < 0.17;
      drawComicGhostHand(c, act.bubbleX + 18, act.bubbleY + 46, pulseBeat, 0.98);
      drawComicBoxOn(c, 58, 534, 304, 30, 14, '#FFD93D', INK, 3.5, 2.8);
      c.font = '900 13.5px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('👆 狂点 / 连按空格 撑爆至 100%！', 210, 549.5, 286);
    }
    c.restore();
  }

  /* ---------- Interludes (Slam / SpeedUp / Verdict with Skill Bonus & Combo!) ---------- */

  function renderSlamIntro(c, act, phaseTimer, phaseDur, view, juice, hudExtra) {
    if (!act) return;
    var p = 1 - phaseTimer / Math.max(0.01, phaseDur);
    var pop = p > 0.88 ? (1 - (p - 0.88) * 2.5) : (0.42 + 0.58 * easeOutBack(clamp(p * 4.5, 0, 1)));
    drawHalftonePattern(c, act.meta.accent, 'rgba(255,255,255,0.18)', view, juice);
    drawSpeedLines(c, 210, 360, 16, 'rgba(29,29,44,0.2)', p * 5, 82);

    c.save();
    c.translate(210, 344);
    c.scale(Math.max(0.35, pop), Math.max(0.35, pop));
    c.rotate(-0.04);

    /* Double-offset golden comic backing card for pop-art depth */
    c.save();
    c.translate(7, 8);
    c.rotate(0.055);
    drawComicBoxOn(c, -174, -106, 348, 212, 24, '#FFD93D', INK, 0, 3.5);
    c.restore();

    drawComicBoxOn(c, -174, -106, 348, 212, 24, '#FFFFFF', INK, 8);
    drawComicBoxOn(c, -104, -128, 208, 38, 12, '#FFD93D', INK, 4);

    /* 4-point comic corner sparkles */
    c.fillStyle = '#FFD93D';
    c.strokeStyle = INK;
    c.lineWidth = 2;
    for (var sp = 0; sp < 2; sp++) {
      var sx = sp === 0 ? -162 : 162;
      var sy = sp === 0 ? -94 : 94;
      c.beginPath();
      c.moveTo(sx, sy - 11); c.lineTo(sx + 3.5, sy - 3.5);
      c.lineTo(sx + 11, sy); c.lineTo(sx + 3.5, sy + 3.5);
      c.lineTo(sx, sy + 11); c.lineTo(sx - 3.5, sy + 3.5);
      c.lineTo(sx - 11, sy); c.lineTo(sx - 3.5, sy - 3.5);
      c.closePath();
      c.fill();
      c.stroke();
    }

    c.font = '900 17px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(act.meta.badge + ' · ' + act.meta.timeLabel, 0, -109);

    c.font = '900 30px system-ui, sans-serif';
    c.fillStyle = INK;
    c.fillText(act.meta.title, 0, -40);

    drawComicBoxOn(c, -152, 2, 304, 66, 16, act.meta.accent, INK, 5);
    c.font = '900 31px system-ui, sans-serif';
    c.lineWidth = 4.2;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.strokeText(act.meta.slamCue, 0, 35);
    c.fillStyle = '#FFFFFF';
    c.fillText(act.meta.slamCue, 0, 35);

    var slamHint = (view && view.preferKeyHint && act.meta.keyHint) ? act.meta.keyHint : act.meta.shortHint;
    drawComicBoxOn(c, -156, 76, 312, 28, 10, '#FFF6CC', INK, 2, 2);
    c.font = '900 14px system-ui, sans-serif';
    c.fillStyle = INK;
    c.fillText(slamHint, 0, 90.5, 298);

    if (act.tier >= 1) {
      var tierBadge = null;
      if (act.actIndex === 3) tierBadge = '双勺齐抖升级!';
      else if (act.actIndex === 4) tierBadge = '桌障美式弹射!';
      else if (act.actIndex === 5) tierBadge = '双层滤镜强化!';
      else if (act.actIndex === 6) tierBadge = '系统热更防挂!';
      else if (act.actIndex === 7) tierBadge = '红眼焦虑拍飞!';
      if (tierBadge) {
        drawComicBoxOn(c, 50, -144, 128, 28, 9, '#FF3D5A', INK, 2.5, 2.2);
        c.font = '900 13px system-ui, sans-serif';
        c.fillStyle = '#FFFFFF';
        c.fillText(tierBadge, 114, -129.5);
      }
    }
    if (hudExtra && hudExtra.mutator && hudExtra.mutator.id !== 'standard') {
      drawComicBoxOn(c, -174, -162, 134, 27, 9, hudExtra.mutator.accent || '#FF9F1C', INK, 2.5, 2.2);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText('词条·' + hudExtra.mutator.shortLabel, -107, -148, 122);
    } else if (hudExtra && hudExtra.feverTier >= 2) {
      drawComicBoxOn(c, -174, -162, 144, 27, 9, '#FF3D5A', INK, 2.5, 2.2);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FFD93D';
      c.fillText('★ FEVER ×3 延续!', -102, -148, 132);
    }
    c.restore();
  }

  function renderSpeedUpInterlude(c, speedMult, wins, phaseTimer, phaseDur, view, juice, Data, hudExtra) {
    var p = 1 - phaseTimer / Math.max(0.01, phaseDur);
    var pop = easeOutBack(clamp(p * 3.6, 0, 1));
    drawHalftonePattern(c, '#FF3D5A', 'rgba(255, 217, 61, 0.25)', view, juice);
    drawSpeedLines(c, 210, 360, 20, 'rgba(255, 217, 61, 0.45)', p * 9, 76);

    var rank = Data && Data.resolveEndlessRank ? Data.resolveEndlessRank(wins) : null;
    c.save();
    c.translate(210, 348);
    c.scale(pop, pop);
    c.rotate(-0.06);
    drawComicBoxOn(c, -176, -88, 352, 178, 22, '#FFD93D', INK, 8);
    c.font = '900 40px system-ui, sans-serif';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.strokeText('SPEED UP!', 0, -28);
    c.fillStyle = '#FF3D5A';
    c.fillText('SPEED UP!', 0, -28);
    c.font = '900 21px system-ui, sans-serif';
    c.fillStyle = INK;
    c.fillText('狂飙提速 · ' + Math.round(speedMult * 100) + '%', 0, 20);
    if (rank) {
      drawComicBoxOn(c, -148, 44, 296, 30, 11, '#FFFFFF', INK, 2, 2.2);
      c.font = '900 12.5px system-ui, sans-serif';
      c.fillStyle = rank.accent;
      var rankMsg = rank.nextName
        ? ('当前 ' + rank.tier + '级 · 再赢 ' + rank.needForNext + ' 幕冲 ' + rank.nextName)
        : ('★ 已封顶 ' + rank.tier + ' · ' + rank.name + '!');
      c.fillText(rankMsg, 0, 59, 282);
    }
    if (hudExtra && hudExtra.mutator) {
      drawComicBoxOn(c, -144, -118, 288, 30, 11, hudExtra.mutator.accent || '#9B5DE5', INK, 3, 2.4);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText('本轮词条：' + hudExtra.mutator.label + '（得分×' + hudExtra.mutator.scoreMult + '）', 0, -103, 274);
    }
    c.restore();
  }

  function renderVerdictBanner(c, res, combo, phaseTimer, phaseDur, view, juice, mascotSpring, hudExtra) {
    if (!res) return;
    var ok = res.success;
    var p = 1 - phaseTimer / Math.max(0.01, phaseDur);
    var pop = easeOutBack(clamp(p * 3.8, 0, 1));
    drawHalftonePattern(c, ok ? '#E8FFF6' : '#FFEFEF', ok ? 'rgba(46,216,163,0.18)' : 'rgba(255,90,95,0.18)', view, juice);

    /* Cheerful radial rays on WIN, or manga vertical gloom lines on FAIL */
    if (ok) {
      drawSpeedLines(c, 210, 234, 14, 'rgba(46, 216, 163, 0.28)', p * 4, 68);
    } else {
      c.save();
      c.strokeStyle = 'rgba(59, 66, 104, 0.24)';
      c.lineWidth = 3;
      c.beginPath();
      for (var gl = 0; gl < 9; gl++) {
        var gx = 62 + gl * 37;
        c.moveTo(gx, 96);
        c.lineTo(gx, 162 + (gl % 3) * 26);
      }
      c.stroke();
      c.restore();
    }

    /* Bespoke Pop-Comic Die-Cut Win/Fail Hero PNG (with vector fallback!) */
    var verdictImg = getImage(ok ? 'hero_cheer' : 'hero_dizzy');
    if (verdictImg) {
      c.save();
      c.translate(210, 230);
      c.scale((mascotSpring.sx || 1) * pop, (mascotSpring.sy || 1) * pop);
      c.rotate(ok ? Math.sin(p * 10) * 0.04 : (0.08 + Math.sin(p * 14) * 0.03));
      c.drawImage(verdictImg, -96, -96, 192, 192);
      c.restore();
    } else {
      MASCOT_OPTS_SCRATCH.sx = mascotSpring.sx;
      MASCOT_OPTS_SCRATCH.sy = mascotSpring.sy;
      MASCOT_OPTS_SCRATCH.armWave = ok ? -0.45 : 0.35;
      MASCOT_OPTS_SCRATCH.legSwing = 0;
      MASCOT_OPTS_SCRATCH.showLegs = false;
      drawMascotOn(c, 210, 244, 1.34, ok ? 'happy' : 'dizzy', ok ? 0 : 0.14, '#FFD93D', MASCOT_OPTS_SCRATCH);
    }

    c.save();
    c.translate(210, 412);
    c.scale(pop, pop);
    var hasBonus = res.scoreBonus > 0;
    var hasSubBadge = hasBonus || (hudExtra && hudExtra.feverTier >= 1);
    drawComicBoxOn(c, -174, -76, 348, hasSubBadge ? 198 : 172, 22, '#FFFFFF', INK, 7);
    drawComicBoxOn(c, -96, -104, 192, 46, 14, ok ? '#2ED8A3' : '#FF5A5F', INK, 4);
    c.font = '900 24px system-ui, sans-serif';
    c.fillStyle = ok ? INK : '#FFFFFF';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ok ? '过关！' : '翻车啦！', 0, -80);

    /* Combo burst badge */
    if (ok && combo >= 2) {
      c.save();
      c.translate(124, -84);
      c.rotate(0.14);
      drawComicBoxOn(c, -48, -15, 96, 30, 10, '#FFD93D', INK, 3, 2.4);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FF3D5A';
      c.fillText('COMBO ×' + combo, 0, 1);
      c.restore();
    }

    c.font = '900 16.5px system-ui, sans-serif';
    c.fillStyle = INK;
    drawWrappedTextOn(c, res.remark, 0, -20, 308, 23);

    /* Crisp comic pill badges for Decency & Vibe deltas */
    var dDelta = res.decencyDelta || 0;
    var vDelta = res.vibeDelta || 0;
    var dStr = (dDelta >= 0 ? '▲+' : '▼') + dDelta;
    var vStr = (vDelta >= 0 ? '▲+' : '▼') + vDelta;
    drawComicBoxOn(c, -142, 20, 132, 28, 10, '#EAF3FF', INK, 2, 2.2);
    drawComicBoxOn(c, 10, 20, 132, 28, 10, '#FFF0F3', INK, 2, 2.2);
    c.font = '900 14px system-ui, sans-serif';
    c.fillStyle = '#2563EB';
    c.fillText('体面 ' + dStr, -76, 34.5);
    c.fillStyle = '#E11D48';
    c.fillText('活人 ' + vStr, 76, 34.5);

    /* Synced Live Act Score + Total Score + X/8 Pass Tally Strip */
    var earnedPts = res.actScoreEarned != null ? res.actScoreEarned : 0;
    var totalPts = res.totalScore != null ? res.totalScore : (hudExtra ? hudExtra.score : 0);
    var winsNow = res.winsSoFar != null ? res.winsSoFar : (hudExtra ? hudExtra.wins : 0);
    var isEndlessRes = (res.mode || (hudExtra && hudExtra.mode)) === 'endless';
    drawComicBoxOn(c, -154, 56, 202, 28, 10, '#FFF8E7', INK, 2, 2.2);
    drawComicBoxOn(c, 54, 56, 100, 28, 10, ok ? '#D7FAEE' : '#FFE0E4', INK, 2, 2.2);
    c.font = '900 13px system-ui, sans-serif';
    c.fillStyle = INK;
    c.fillText('本幕 +' + earnedPts + '分 · 总分 ' + totalPts, -53, 70.5, 192);
    c.fillStyle = ok ? '#117A58' : '#D92D46';
    c.fillText(isEndlessRes ? ('已过 ' + winsNow + ' 幕') : ('已过 ' + winsNow + '/8'), 104, 70.5, 92);

    if (hasBonus) {
      drawComicBoxOn(c, -142, 92, 284, 26, 11, '#FFD93D', INK, 2, 2.4);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = INK;
      var fTag = (hudExtra && hudExtra.feverTier >= 2) ? ' · FEVER×3' : ((hudExtra && hudExtra.feverTier === 1) ? ' · 狂热×2' : '');
      c.fillText('★ 骚操作 +' + res.scoreBonus + (res.skillTag ? (' · ' + res.skillTag) : '') + fTag, 0, 105.5, 270);
    } else if (hudExtra && hudExtra.feverTier >= 1) {
      drawComicBoxOn(c, -130, 92, 260, 26, 11, hudExtra.feverTier >= 2 ? '#FF3D5A' : '#FF9F1C', INK, 2, 2.2);
      c.font = '900 13px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText(hudExtra.feverTier >= 2 ? '★ MAX 影帝狂热 ×3 生效中！' : ('🔥 活人狂热 ×2 · ' + Math.round(hudExtra.fever || 0) + '%'), 0, 105.5, 246);
    }
    c.restore();

    /* Skippable Footer Pill + Visible Circular Countdown Ring (unlocks after 350ms anti-misclick lock!) */
    var verdictElapsed = Math.max(0, phaseDur - phaseTimer);
    var canSkip = verdictElapsed >= 0.35;
    var remFrac = clamp(phaseTimer / Math.max(0.01, phaseDur), 0, 1);
    var skipY = 556;
    drawComicBoxOn(c, 82, skipY, 256, 40, 20, canSkip ? '#FFD93D' : '#F0ECE1', INK, 4, 2.8);

    /* Visible circular countdown ring */
    var ringCx = 110;
    var ringCy = skipY + 20;
    var ringR = 13.5;
    c.save();
    c.beginPath();
    c.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    c.fillStyle = '#FFFFFF';
    c.fill();
    c.lineWidth = 3.2;
    c.strokeStyle = 'rgba(29, 29, 44, 0.22)';
    c.stroke();
    c.beginPath();
    c.arc(ringCx, ringCy, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * remFrac);
    c.strokeStyle = canSkip ? '#FF3D5A' : '#5B5B76';
    c.lineWidth = 3.5;
    c.lineCap = 'round';
    c.stroke();
    c.font = '900 9.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(Math.max(0, phaseTimer).toFixed(1), ringCx, ringCy + 0.5);
    c.restore();

    c.font = '900 14.5px system-ui, sans-serif';
    c.fillStyle = canSkip ? INK : '#6B6B80';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var skipText = canSkip
      ? ((view && view.preferKeyHint) ? '点击 / 空格 立即继续 ›' : '轻点屏幕 立即继续 ›')
      : '结算中 · 稍候可跳过';
    c.fillText(skipText, 224, skipY + 20.5, 202);
  }

  /* ---------- Certificate 2.0 Canvas Widgets + 100% Offline 750x1200 PNG Poster ---------- */

  function drawEndingPortraitOn(c, x, y, size, ending, isGrandMaster) {
    c.save();
    roundRectPath(c, x, y, size, size, size * 0.16);
    c.fillStyle = (ending && ending.bg) || '#FFF8E7';
    c.fill();
    c.save();
    c.clip();
    var imgKey = ending && ending.portraitAsset ? ending.portraitAsset : 'ending_01';
    var img = getImage(imgKey);
    if (img) {
      c.drawImage(img, x, y, size, size);
    } else {
      var exprMap = { relaxed_god: 'happy', meme_master: 'wink', npc_oscar: 'angel', hotpot_escape: 'panic' };
      drawMascotOn(c, x + size * 0.5, y + size * 0.62, size / 118, exprMap[ending && ending.id] || 'happy', 0, '#FFD93D');
    }
    c.restore();

    roundRectPath(c, x, y, size, size, size * 0.16);
    c.lineWidth = Math.max(2.6, size * 0.032);
    c.strokeStyle = INK;
    c.stroke();

    if (isGrandMaster) {
      /* 7/7 Full Collection Golden Crown Seal */
      var r = size * 0.18;
      var cx = x + size - r * 0.55;
      var cy = y + r * 0.55;
      c.fillStyle = '#FFD93D';
      c.strokeStyle = INK;
      c.lineWidth = Math.max(2, size * 0.02);
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill(); c.stroke();
      c.fillStyle = '#FF3D5A';
      c.font = '900 ' + Math.round(r * 1.1) + 'px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('★', cx, cy + 1);
    }
    c.restore();
  }

  /* 2D Decency x Vibe Quadrant Coordinate Chart with Anti-Collision Labels & Coordinate Micro-Pill! */
  function drawQuadrantChartOn(c, x, y, size, decency, vibe, accentColor) {
    c.save();
    c.translate(x, y);
    var pad = Math.round(size * 0.11);
    var gw = size - pad * 2;
    var gh = size - pad * 2;
    var gx = pad;
    var gy = pad;

    roundRectPath(c, 0, 0, size, size, Math.round(size * 0.1));
    c.fillStyle = '#FFFFFF';
    c.fill();
    c.lineWidth = Math.max(2.2, size * 0.018);
    c.strokeStyle = INK;
    c.stroke();

    var dVal = clamp(Math.round(Number(decency) || 0), 0, 100);
    var vVal = clamp(Math.round(Number(vibe) || 0), 0, 100);
    var tx = gx + gw * 0.6;
    var ty = gy + gh * (1 - 0.6);

    /* Brighten player's active quadrant fill (0.26) vs inactive quadrants (0.09) */
    var inTR = dVal >= 60 && vVal >= 60;
    var inTL = dVal < 60 && vVal >= 60;
    var inBR = dVal >= 60 && vVal < 60;
    var inBL = dVal < 60 && vVal < 60;
    c.fillStyle = inTR ? 'rgba(46, 216, 163, 0.27)' : 'rgba(46, 216, 163, 0.09)';
    c.fillRect(tx, gy, gx + gw - tx, ty - gy);
    c.fillStyle = inTL ? 'rgba(255, 90, 95, 0.25)' : 'rgba(255, 90, 95, 0.08)';
    c.fillRect(gx, gy, tx - gx, ty - gy);
    c.fillStyle = inBR ? 'rgba(58, 134, 255, 0.25)' : 'rgba(58, 134, 255, 0.08)';
    c.fillRect(tx, ty, gx + gw - tx, gy + gh - ty);
    c.fillStyle = inBL ? 'rgba(255, 217, 61, 0.32)' : 'rgba(255, 217, 61, 0.11)';
    c.fillRect(gx, ty, tx - gx, gy + gh - ty);

    c.strokeStyle = INK;
    c.lineWidth = Math.max(1.6, size * 0.012);
    c.strokeRect(gx, gy, gw, gh);

    /* Dashed (60, 60) axes */
    c.strokeStyle = 'rgba(29, 29, 44, 0.45)';
    c.lineWidth = Math.max(1.4, size * 0.011);
    c.setLineDash([Math.max(3, size * 0.03), Math.max(3, size * 0.025)]);
    c.beginPath();
    c.moveTo(tx, gy); c.lineTo(tx, gy + gh);
    c.moveTo(gx, ty); c.lineTo(gx + gw, ty);
    c.stroke();
    c.setLineDash(DASH_NONE);

    /* Player coordinate position */
    var dNorm = clamp(dVal / 100, 0.05, 0.95);
    var vNorm = clamp(vVal / 100, 0.05, 0.95);
    var px = gx + dNorm * gw;
    var py = gy + (1 - vNorm) * gh;

    /* Subtle projection guides from player dot to axes */
    c.strokeStyle = 'rgba(29, 29, 44, 0.24)';
    c.lineWidth = Math.max(1, size * 0.008);
    c.setLineDash([2, 3]);
    c.beginPath();
    c.moveTo(px, py); c.lineTo(px, gy + gh);
    c.moveTo(px, py); c.lineTo(gx, py);
    c.stroke();
    c.setLineDash(DASH_NONE);

    /* Corner-anchored quadrant labels with Euclidean anti-collision flip! */
    var qFont = Math.max(9.5, Math.round(size * 0.078));
    var ins = Math.max(4, size * 0.042);
    var safeR = Math.max(24, size * 0.22);
    var qDefs = [
      { label: '真神', col: '#148A66', ax: gx + gw - ins, align: 'right', yPrimary: gy + ins + qFont * 0.5, yAlt: ty - ins - qFont * 0.5 },
      { label: '嘴替', col: '#D93B47', ax: gx + ins, align: 'left', yPrimary: gy + ins + qFont * 0.5, yAlt: ty - ins - qFont * 0.5 },
      { label: '影帝', col: '#2563EB', ax: gx + gw - ins, align: 'right', yPrimary: gy + gh - ins - qFont * 0.5, yAlt: ty + ins + qFont * 0.5 },
      { label: '吃锅', col: '#B45309', ax: gx + ins, align: 'left', yPrimary: gy + gh - ins - qFont * 0.5, yAlt: ty + ins + qFont * 0.5 }
    ];
    c.font = '900 ' + qFont + 'px system-ui, sans-serif';
    c.textBaseline = 'middle';
    for (var qi = 0; qi < 4; qi++) {
      var qd = qDefs[qi];
      var estCx = qd.align === 'right' ? (qd.ax - qFont) : (qd.ax + qFont);
      var useAlt = Math.hypot(px - estCx, py - qd.yPrimary) < safeR;
      c.textAlign = qd.align;
      c.fillStyle = qd.col;
      c.fillText(qd.label, qd.ax, useAlt ? qd.yAlt : qd.yPrimary);
    }

    /* Axis captions + 60 threshold ticks on larger charts */
    var aFont = Math.max(9, Math.round(size * 0.068));
    c.font = '900 ' + aFont + 'px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    c.fillText('体面→', gx + gw, size - Math.max(5, pad * 0.44));
    c.textAlign = 'left';
    c.fillText('↑活人', gx, Math.max(6, pad * 0.5));
    if (size >= 160) {
      c.font = '800 ' + Math.max(10, Math.round(size * 0.052)) + 'px system-ui, sans-serif';
      c.fillStyle = '#5B5B76';
      c.textAlign = 'center';
      c.fillText('60', tx, size - Math.max(5, pad * 0.44));
      c.textAlign = 'right';
      c.fillText('60', gx - 4, ty);
    }

    /* Player coordinate star marker */
    var dotR = Math.max(5.5, size * 0.05);
    c.fillStyle = accentColor || '#FF5A5F';
    c.strokeStyle = INK;
    c.lineWidth = Math.max(2, size * 0.016);
    c.beginPath();
    c.arc(px, py, dotR, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.arc(px, py, Math.max(2.2, size * 0.02), 0, Math.PI * 2);
    c.fill();

    /* Auto-clamped (D,V) coordinate micro-pill beside player dot */
    var coordStr = '(' + dVal + ',' + vVal + ')';
    var pillFont = Math.max(9, Math.round(size * 0.06));
    c.font = '900 ' + pillFont + 'px system-ui, sans-serif';
    var pw = c.measureText(coordStr).width + Math.max(8, size * 0.06);
    var ph = Math.max(14, Math.round(size * 0.095));
    var pLeft = px > gx + gw * 0.55 ? (px - dotR - pw - 4) : (px + dotR + 4);
    var pTop = py < gy + gh * 0.32 ? (py + dotR + 3) : (py - ph * 0.5);
    pLeft = clamp(pLeft, gx + 3, gx + gw - pw - 3);
    pTop = clamp(pTop, gy + 3, gy + gh - ph - 3);
    roundRectPath(c, pLeft, pTop, pw, ph, ph * 0.5);
    c.fillStyle = INK;
    c.fill();
    c.fillStyle = '#FFD93D';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(coordStr, pLeft + pw * 0.5, pTop + ph * 0.5 + 0.5);

    c.restore();
  }

  /* Double-ring 2x2 Chinese red rubber stamp (ZERO orphan character wrap!) */
  function drawDoubleRingStampOn(c, cx, cy, r, lines, color) {
    var col = color || '#FF3D5A';
    c.save();
    c.translate(cx, cy);
    c.rotate(0.2);
    c.fillStyle = 'rgba(255, 61, 90, 0.09)';
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = col;
    c.lineWidth = Math.max(3, r * 0.09);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    c.lineWidth = Math.max(1.5, r * 0.04);
    c.stroke();

    var l0 = (lines && lines[0]) || '活人';
    var l1 = (lines && lines[1]) || '认证';
    c.fillStyle = col;
    c.font = '900 ' + Math.round(r * 0.42) + 'px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(l0, 0, -r * 0.22);
    c.fillText(l1, 0, r * 0.24);
    c.restore();
  }

  /* 100% Offline 750x1200 Magazine-Grade Shareable PNG Certificate Poster Generator */
  function renderSharePosterDataUrl(rec) {
    var pw = 750;
    var ph = 1200;
    var pCanvas = document.createElement('canvas');
    pCanvas.width = pw;
    pCanvas.height = ph;
    var c = pCanvas.getContext('2d', { alpha: false }) || pCanvas.getContext('2d');

    /* Warm cream paper + comic halftone dots */
    c.fillStyle = '#FFF7E0';
    c.fillRect(0, 0, pw, ph);
    c.fillStyle = 'rgba(255, 90, 95, 0.1)';
    for (var gy = 18; gy < ph; gy += 30) {
      for (var gx = (gy % 60 === 18 ? 16 : 31); gx < pw; gx += 30) {
        c.beginPath();
        c.arc(gx, gy, 2.8, 0, Math.PI * 2);
        c.fill();
      }
    }

    /* Outer comic zine border */
    drawComicBoxOn(c, 26, 26, pw - 52, ph - 52, 32, '#FFFDF5', INK, 10, 6);

    /* Top ribbon header */
    drawComicBoxOn(c, 58, 56, 326, 46, 12, INK, INK, 0, 0);
    c.font = '900 22px system-ui, sans-serif';
    c.fillStyle = '#FFD93D';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('赛博活人鉴定证书', 221, 79);

    drawComicBoxOn(c, 400, 56, 290, 46, 12, '#FFD93D', INK, 4, 3.5);
    c.font = '900 17.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.fillText((rec.posterBadge || rec.badge || '结局 01 / 04') + ' · ' + (rec.serial || 'NO.HV-0001'), 545, 79, 266);

    /* Compact Hero Portrait + Aligned Title + Subtitle Pill + Double-Ring Red Stamp */
    drawEndingPortraitOn(c, 58, 122, 168, rec.ending, !!rec.isGrandMaster);

    c.textAlign = 'left';
    c.fillStyle = INK;
    c.font = '900 28px system-ui, sans-serif';
    var titleText = rec.ending ? rec.ending.title : '《赛博活人认证》';
    var tLines = [];
    if (c.measureText(titleText).width <= 334) {
      tLines.push(titleText);
    } else if (titleText.indexOf(' · ') !== -1) {
      var parts = titleText.split(' · ');
      tLines.push(parts[0] + ' ·');
      tLines.push(parts[1]);
    } else {
      var cur = '';
      for (var ti = 0; ti < titleText.length; ti++) {
        var nxt = cur + titleText[ti];
        if (c.measureText(nxt).width > 334 && cur.length > 0) {
          tLines.push(cur);
          cur = titleText[ti];
        } else cur = nxt;
      }
      if (cur) tLines.push(cur);
    }
    for (var tl = 0; tl < tLines.length; tl++) {
      c.fillText(tLines[tl], 246, (tLines.length === 1 ? 174 : 156) + tl * 38);
    }

    /* Compact mode/score subtitle pill directly under title */
    var subStr = rec.posterSub || ('活人浓度 ' + Math.round(rec.vibe || 0) + '% · 体面值 ' + Math.round(rec.decency || 0));
    drawComicBoxOn(c, 246, 244, 336, 36, 12, '#FFF3B0', INK, 3, 2.5);
    c.font = '900 15.5px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(subStr, 414, 262, 318);

    /* Double-ring 2x2 stamp top-right */
    var stampCol = (rec.ending && rec.ending.id === 'hotpot_escape') ? '#D97706' : ((rec.ending && rec.ending.accent) || '#FF3D5A');
    drawDoubleRingStampOn(c, 642, 180, 48, rec.stampLines || (rec.ending && rec.ending.stampLines), stampCol);

    /* Full-width Centered SINGLE-ROW Highlight Tag Pills (ZERO 2+1 orphan wrap!) */
    var tags = (rec.tags || []).slice(0, 3);
    if (tags.length > 0) {
      var tagFontSize = 17;
      var tagWidths = [];
      var tagGap = 12;
      var totalTagW = 0;
      for (var pass = 0; pass < 3; pass++) {
        c.font = '900 ' + tagFontSize + 'px system-ui, sans-serif';
        tagWidths = [];
        totalTagW = 0;
        for (var tg = 0; tg < tags.length; tg++) {
          var twCalc = c.measureText(tags[tg].text).width + 28;
          tagWidths.push(twCalc);
          totalTagW += twCalc;
        }
        totalTagW += tagGap * (tags.length - 1);
        if (totalTagW <= 634) break;
        tagFontSize -= 1.8;
      }
      var txCursor = 375 - totalTagW * 0.5;
      var tyCursor = 304;
      c.font = '900 ' + tagFontSize + 'px system-ui, sans-serif';
      for (var tg2 = 0; tg2 < tags.length; tg2++) {
        var tObj = tags[tg2];
        var tw = tagWidths[tg2];
        drawComicBoxOn(c, txCursor, tyCursor, tw, 34, 17, tObj.secret ? '#FFD93D' : '#FFFFFF', INK, 3, 2.5);
        c.fillStyle = INK;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(tObj.text, txCursor + tw * 0.5, tyCursor + 17);
        txCursor += tw + tagGap;
      }
    }

    /* Middle Row: 2D Quadrant Chart + Meters & Description */
    drawQuadrantChartOn(c, 58, 358, 248, rec.decency, rec.vibe, (rec.ending && rec.ending.accent) || '#FF5A5F');

    /* Meters box */
    drawComicBoxOn(c, 326, 358, 366, 114, 18, '#FFFFFF', INK, 4, 3.5);
    var drawPosterBar = function (label, val, yPos, col) {
      c.font = '900 20px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(label, 346, yPos);
      roundRectPath(c, 422, yPos - 11, 200, 22, 11);
      c.fillStyle = '#F0ECE1';
      c.fill();
      c.lineWidth = 2.8;
      c.strokeStyle = INK;
      c.stroke();
      roundRectPath(c, 424, yPos - 9, Math.max(14, 196 * clamp(val / 100, 0, 1)), 18, 9);
      c.fillStyle = col;
      c.fill();
      c.textAlign = 'right';
      c.fillStyle = INK;
      c.fillText(String(Math.round(val)), 672, yPos);
    };
    drawPosterBar('体面值', rec.decency, 394, '#3A86FF');
    drawPosterBar('活人感', rec.vibe, 438, '#FF5A5F');

    /* Description card */
    drawComicBoxOn(c, 326, 490, 366, 116, 16, (rec.ending && rec.ending.bg) || '#FFF8DC', INK, 4, 3);
    c.font = '700 18px system-ui, sans-serif';
    c.fillStyle = '#2A2A40';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    drawWrappedTextOn(c, (rec.ending && rec.ending.desc) || '', 509, 548, 330, 26);

    /* 5-Cell Stat Grid (3 top + 2 bottom) */
    var statsTop = [
      { k: rec.stat1Label || '过关幕数', v: rec.stat1Val || '8/8' },
      { k: '本局得分', v: String(rec.score || 0) },
      { k: '最高连击', v: (rec.maxCombo || 0) + ' 连击' }
    ];
    for (var st = 0; st < 3; st++) {
      var sx = 58 + st * 218;
      drawComicBoxOn(c, sx, 634, 198, 94, 16, '#FFFFFF', INK, 4, 3.5);
      c.font = '800 16px system-ui, sans-serif';
      c.fillStyle = '#5B5B76';
      c.textAlign = 'center';
      c.fillText(statsTop[st].k, sx + 99, 662);
      c.font = '900 28px system-ui, sans-serif';
      c.fillStyle = INK;
      c.fillText(statsTop[st].v, sx + 99, 700);
    }

    var statsBot = [
      { k: rec.statBestLabel || '历史最高', v: String(rec.bestScore || 0) + (rec.endlessRankText ? (' · ' + rec.endlessRankText) : '') },
      { k: '第七幕破墙秘技', v: rec.secretSummary || '待发掘 (0/3)' }
    ];
    for (var sb = 0; sb < 2; sb++) {
      var sbx = 58 + sb * 326;
      drawComicBoxOn(c, sbx, 746, 308, 94, 16, sb === 1 ? '#FFF8DC' : '#FFFFFF', INK, 4, 3.5);
      c.font = '800 16px system-ui, sans-serif';
      c.fillStyle = '#5B5B76';
      c.textAlign = 'center';
      c.fillText(statsBot[sb].k, sbx + 154, 774);
      c.font = '900 23px system-ui, sans-serif';
      c.fillStyle = INK;
      c.fillText(statsBot[sb].v, sbx + 154, 812, 286);
    }

    /* Sharp Quip Speech Callout */
    drawComicBoxOn(c, 58, 864, 634, 118, 20, '#FFFFFF', INK, 5, 3.5);
    c.font = '900 20.5px system-ui, sans-serif';
    c.fillStyle = '#3A86FF';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    drawWrappedTextOn(c, '「' + (rec.quip || '今天也要努力装正常！') + '」', 375, 923, 598, 32);

    /* Social Challenge Strip OR 7/7 Grand Master Golden Seal */
    if (rec.isGrandMaster) {
      drawComicBoxOn(c, 58, 1004, 634, 60, 18, '#FFD93D', INK, 4, 3);
      c.font = '900 21px system-ui, sans-serif';
      c.fillStyle = '#FF3D5A';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('★ 7/7 满图鉴活人宗师金章认证 · 全员来战 ★', 375, 1034, 606);
    } else {
      c.save();
      roundRectPath(c, 58, 1004, 634, 60, 16);
      c.fillStyle = '#FFF3B0';
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = '#FF5A5F';
      c.setLineDash([10, 6]);
      c.stroke();
      c.setLineDash(DASH_NONE);
      drawComicBoxOn(c, 72, 1018, 92, 32, 10, '#FF5A5F', INK, 0, 2.2);
      c.font = '900 15px system-ui, sans-serif';
      c.fillStyle = '#FFFFFF';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('好友战书', 118, 1034);
      c.font = '900 17px system-ui, sans-serif';
      c.fillStyle = INK;
      c.textAlign = 'left';
      var chStr = rec.challengeText || '60 秒测测你的体面与发疯坐标，敢不敢来比一局？';
      c.fillText(chStr, 178, 1034, 498);
      c.restore();
    }

    c.font = '900 23px system-ui, sans-serif';
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('《活人感大作战：今天也要装正常》', 375, 1104);
    c.font = '800 16.5px system-ui, sans-serif';
    c.fillStyle = '#5B5B76';
    c.fillText('60 秒赛博活人浓度实测 · 截图发给搭子一决高下', 375, 1136);

    try {
      return pCanvas.toDataURL('image/png');
    } catch (err) {
      return '';
    }
  }

  var api = {
    getImage: getImage,
    onAssetLoaded: onAssetLoaded,
    roundRectPath: roundRectPath,
    drawComicBoxOn: drawComicBoxOn,
    drawWrappedTextOn: drawWrappedTextOn,
    drawHalftonePattern: drawHalftonePattern,
    drawSpeedLines: drawSpeedLines,
    drawMascotOn: drawMascotOn,
    renderTitlePreview: renderTitlePreview,
    renderFuseHeader: renderFuseHeader,
    renderOpeningGuide: renderOpeningGuide,
    renderAct1: renderAct1,
    renderAct2: renderAct2,
    renderAct3: renderAct3,
    renderAct4: renderAct4,
    renderAct5: renderAct5,
    renderAct6: renderAct6,
    renderAct7: renderAct7,
    renderAct8: renderAct8,
    renderSlamIntro: renderSlamIntro,
    renderSpeedUpInterlude: renderSpeedUpInterlude,
    renderVerdictBanner: renderVerdictBanner,
    drawEndingPortraitOn: drawEndingPortraitOn,
    drawQuadrantChartOn: drawQuadrantChartOn,
    renderSharePosterDataUrl: renderSharePosterDataUrl
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.VibeArt = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

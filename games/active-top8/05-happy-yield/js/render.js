(function (global) {
  'use strict';

  var NS = global.SereneStep = global.SereneStep || {};
  var DR = NS.DR;
  var DC = NS.DC;

  // Slab atlas variant indices
  var SLAB_ARROW_CALM = 0;
  var SLAB_ARROW_CHARGE = 1;
  var SLAB_ARROW_GOLD = 2;
  var SLAB_ARROW_BLAZE = 3;
  var SLAB_PAIR_CALM = 4;
  var SLAB_HAPPY_NORM = 5;
  var SLAB_HAPPY_SERENE = 6;
  var SLAB_REFLECTOR = 7;
  var SLAB_IRON_SOLID = 8;
  var SLAB_IRON_CRACK = 9;
  var SLAB_ARROW_ORANGE = 10;
  var SLAB_COUNT = 11;

  // Hoisted setLineDash arrays to guarantee zero hot-loop array allocation
  var DASH_EMPTY = [];
  var DASH_XFIRE = [7, 5];
  var DASH_RAY = [8, 6];
  var DASH_GHOST = [7, 7];
  var DASH_DOMINO = [5, 6];
  var DASH_TEA_RING = [9, 6];
  var DASH_BAIT = [5, 4];
  var DASH_CHARGE_TMP = [0, 0];

  var SLAB_SPECS = [
    { faceTop: '#EB7D60', face: '#E06B4F', faceBot: '#C95439', base: '#9B3A26', hi: 'rgba(255, 253, 245, 0.68)', rivets: false }, // 0 arrow calm
    { faceTop: '#E8533D', face: '#D63D28', faceBot: '#B82B19', base: '#841D11', hi: 'rgba(255, 248, 238, 0.70)', rivets: false }, // 1 arrow charging (RED)
    { faceTop: '#FFE46B', face: '#F7C628', faceBot: '#DFA310', base: '#9E6A08', hi: 'rgba(255, 255, 240, 0.88)', rivets: false }, // 2 arrow golden dodge window (GOLD)
    { faceTop: '#FFF088', face: '#F8BE24', faceBot: '#DC940C', base: '#A6630D', hi: 'rgba(255, 254, 242, 0.90)', rivets: false }, // 3 arrow blazing
    { faceTop: '#8F4165', face: '#7B3354', faceBot: '#652442', base: '#4B1A31', hi: 'rgba(255, 240, 246, 0.62)', rivets: false }, // 4 pair calm
    { faceTop: '#FCE076', face: '#F7D259', faceBot: '#E3B93B', base: '#C99A22', hi: 'rgba(255, 255, 240, 0.84)', rivets: false }, // 5 happy normal
    { faceTop: '#FFF099', face: '#FCE074', faceBot: '#E8BD38', base: '#C98A14', hi: 'rgba(255, 255, 244, 0.90)', rivets: false }, // 6 happy serene
    { faceTop: '#2E8B9B', face: '#237887', faceBot: '#1A6270', base: '#154C57', hi: 'rgba(220, 248, 252, 0.62)', rivets: false }, // 7 reflector
    { faceTop: '#636B76', face: '#535A64', faceBot: '#424852', base: '#2E333B', hi: 'rgba(225, 232, 240, 0.42)', rivets: true },  // 8 iron solid
    { faceTop: '#8E8176', face: '#7B6F65', faceBot: '#655A51', base: '#2E333B', hi: 'rgba(255, 242, 212, 0.50)', rivets: true },  // 9 iron cracking
    { faceTop: '#F79A3E', face: '#EA7B20', faceBot: '#CE6210', base: '#964209', hi: 'rgba(255, 250, 236, 0.78)', rivets: false }  // 10 arrow orange warning (ORANGE)
  ];

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d', { alpha: false });

    var view = {
      left: 0,
      top: 0,
      cssW: 390,
      cssH: 844,
      dpr: 1,
      boardX: 12,
      boardY: 160,
      boardSize: 366,
      gridPad: 6,
      cellPitch: 59,
      tileFace: 57,
      gridSize: 5,
      isDesktop: false,
      isMobileLand: false,
      isTabletPortrait: false,
      pillY: 560
    };

    // Offscreen baked textures (zero per-frame blur filters, zero per-frame allocations)
    var tilePattern = null;
    var tactileCanvas = null;
    var backdropCanvases = [null, null, null, null];
    var boardFrameCanvas = null;
    var slabAtlasCanvas = null;
    var slabSlotCss = 0;
    var slabSlotPx = 0;
    var slabPadCss = 0;
    var slabFaceRef = 0;
    var slabSkirtRef = 0;
    var bakedLightKey = '';
    var bakedBoardKey = '';
    var bakedSlabKey = '';

    // Cached text widths & wrapped lines (NEVER call ctx.measureText per frame!)
    var textWidthCache = {};
    var textWrapCache = {};
    function getCachedTextWidth(fontStr, text) {
      var k = fontStr + '|' + text;
      var cached = textWidthCache[k];
      if (cached !== undefined) return cached;
      ctx.font = fontStr;
      var w = ctx.measureText(text).width;
      textWidthCache[k] = w;
      return w;
    }

    function getWrappedLines(fontStr, text, maxW, maxLines) {
      var k = fontStr + '|' + Math.round(maxW) + '|' + maxLines + '|' + text;
      var cached = textWrapCache[k];
      if (cached !== undefined) return cached;
      var totalW = getCachedTextWidth(fontStr, text);
      if (totalW <= maxW || maxLines <= 1) {
        var single = [text];
        textWrapCache[k] = single;
        return single;
      }
      ctx.font = fontStr;
      var lines = [];
      var cur = '';
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        var test = cur + ch;
        if (ctx.measureText(test).width > maxW && cur.length > 0) {
          // Avoid stranding closing punctuation at start of line 2
          var noLeadPunct = '，。！？、）)】》·：；';
          if (noLeadPunct.indexOf(ch) !== -1 && cur.length > 1) {
            lines.push(cur.slice(0, -1));
            cur = cur.slice(-1) + ch;
          } else {
            lines.push(cur);
            cur = ch;
          }
          if (lines.length >= maxLines - 1) {
            cur += text.slice(i + 1);
            break;
          }
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      textWrapCache[k] = lines;
      return lines;
    }

    // 8 deterministic slow-drifting sunlight dust motes (zero per-frame GC)
    var dustMotes = [];
    (function initDust() {
      var rng = NS.mulberry32(199608);
      for (var i = 0; i < 8; i++) {
        dustMotes.push({
          xFrac: 0.08 + rng() * 0.84,
          yFrac: 0.08 + rng() * 0.68,
          rad: 1.4 + rng() * 1.5,
          spdX: 0.008 + rng() * 0.010,
          spdY: 0.005 + rng() * 0.009,
          phase: rng() * 6.28
        });
      }
    })();

    function bakeKilnTilePattern() {
      var off = document.createElement('canvas');
      var tileSz = 44;
      off.width = tileSz * 2;
      off.height = tileSz * 2;
      var c = off.getContext('2d');
      var rng = NS.mulberry32(901995);

      var palette = ['#F3EDE0', '#EFE8D9', '#F6F1E6', '#ECE5D5'];
      c.fillStyle = '#D6CEBC';
      c.fillRect(0, 0, off.width, off.height);

      for (var gy = 0; gy < 2; gy++) {
        for (var gx = 0; gx < 2; gx++) {
          var idx = gy * 2 + gx;
          var tx = gx * tileSz + 1;
          var ty = gy * tileSz + 1;
          var tw = tileSz - 2;
          var th = tileSz - 2;

          c.fillStyle = palette[idx];
          c.fillRect(tx, ty, tw, th);

          c.fillStyle = 'rgba(255, 253, 246, 0.45)';
          c.fillRect(tx, ty, tw, 2);
          c.fillRect(tx, ty, 2, th);

          c.fillStyle = 'rgba(182, 171, 150, 0.28)';
          c.fillRect(tx, ty + th - 1.5, tw, 1.5);

          for (var s = 0; s < 14; s++) {
            var sx = tx + 3 + rng() * (tw - 6);
            var sy = ty + 3 + rng() * (th - 6);
            c.fillStyle = rng() < 0.5 ? 'rgba(168, 155, 134, 0.24)' : 'rgba(255, 255, 255, 0.32)';
            c.fillRect(sx, sy, 1.5, 1.5);
          }
        }
      }
      tilePattern = ctx.createPattern(off, 'repeat');
    }

    function bakeTactilePaving() {
      var tileW = 66;
      var h = 88;
      var off = document.createElement('canvas');
      off.width = tileW;
      off.height = h;
      var c = off.getContext('2d');

      c.fillStyle = '#26221E';
      c.fillRect(0, 0, tileW, 4);
      c.fillStyle = '#F5D259';
      c.fillRect(0, 4, tileW, 5);
      c.fillStyle = '#26221E';
      c.fillRect(0, 9, tileW, 3);
      c.fillStyle = '#C9981B';
      c.fillRect(0, 12, tileW, 2);

      c.fillStyle = '#EAB82E';
      c.fillRect(0, 14, tileW, h - 14);

      c.fillStyle = '#BE8F1A';
      c.fillRect(tileW - 2, 14, 2, h - 14);
      c.fillStyle = '#F7D870';
      c.fillRect(0, 14, 1.5, h - 14);

      var padX = 8;
      var padY = 22;
      var stepX = (tileW - padX * 2) / 4;
      var stepY = (h - padY - 10) / 4;
      for (var row = 0; row < 5; row++) {
        for (var col = 0; col < 5; col++) {
          var dx = padX + col * stepX;
          var dy = padY + row * stepY;
          c.fillStyle = '#B88714';
          c.beginPath();
          c.arc(dx + 0.9, dy + 1.1, 3.2, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#F3CA4D';
          c.beginPath();
          c.arc(dx, dy, 3.0, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#FCE694';
          c.beginPath();
          c.arc(dx - 0.8, dy - 0.9, 1.3, 0, Math.PI * 2);
          c.fill();
        }
      }
      tactileCanvas = off;
    }

    // Bake all 10 high-DPR enamel slabs ONCE on init/resize -> single drawImage per tile!
    function bakeSlabAtlas() {
      var face = Math.max(24, view.tileFace);
      var dpr = view.dpr;
      var key = face.toFixed(1) + '_' + dpr;
      if (key === bakedSlabKey && slabAtlasCanvas) return;
      bakedSlabKey = key;

      var pad = Math.ceil(face * 0.16) + 2;
      var slotCss = Math.ceil(face + pad * 2);
      var slotPx = Math.ceil(slotCss * dpr);
      var rad = Math.max(6, face * 0.17);
      var skirt = Math.max(4, Math.round(face * 0.09));

      var off = document.createElement('canvas');
      off.width = slotPx * SLAB_COUNT;
      off.height = slotPx;
      var c = off.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (var idx = 0; idx < SLAB_COUNT; idx++) {
        var spec = SLAB_SPECS[idx];
        var ox = idx * slotCss;
        var x = ox + pad;
        var y = pad;
        var topH = face - skirt * 0.45;

        // Layer 1: 3-step concentric soft contact shadow (zero shadowBlur!)
        var sLayers = [
          { p: 5, r: rad + 4, a: 0.055 },
          { p: 2.5, r: rad + 2, a: 0.085 },
          { p: 0.5, r: rad, a: 0.135 }
        ];
        for (var sl = 0; sl < sLayers.length; sl++) {
          var L = sLayers[sl];
          c.fillStyle = 'rgba(36, 28, 20, ' + L.a + ')';
          roundRectPath(c, x - L.p, y + skirt * 0.5 + 3 - L.p * 0.35, face + L.p * 2, face - skirt * 0.25 + L.p * 1.4, L.r);
          c.fill();
        }

        // Layer 2: 5px solid beveled enamel base skirt
        c.fillStyle = spec.base;
        roundRectPath(c, x, y + skirt, face, face - skirt + 2, rad);
        c.fill();
        c.strokeStyle = '#26221E';
        c.lineWidth = 1.2;
        c.stroke();

        // Layer 3: Baked enamel top face with subtle vertical porcelain glaze gradient
        var glazeGrad = c.createLinearGradient(x, y, x, y + topH);
        glazeGrad.addColorStop(0, spec.faceTop);
        glazeGrad.addColorStop(0.52, spec.face);
        glazeGrad.addColorStop(1, spec.faceBot);
        c.fillStyle = glazeGrad;
        roundRectPath(c, x, y, face, topH, rad);
        c.fill();

        // Subtle porcelain glaze sheen across upper half
        c.fillStyle = 'rgba(255, 253, 245, 0.10)';
        roundRectPath(c, x + 2, y + 2, face - 4, topH * 0.44, Math.max(3, rad - 2));
        c.fill();

        // Continuous curved 2.5px top-left crescent porcelain enamel highlight following the corner radius
        var hiInset = 3.1;
        var hiRad = Math.max(3.5, rad - hiInset * 0.85);
        c.strokeStyle = spec.hi;
        c.lineWidth = 2.5;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(x + hiInset, y + face * 0.44);
        c.lineTo(x + hiInset, y + hiInset + hiRad);
        c.quadraticCurveTo(x + hiInset, y + hiInset, x + hiInset + hiRad, y + hiInset);
        c.lineTo(x + face * 0.62, y + hiInset);
        c.stroke();

        // Layer 4: Crisp 1.25px dark-steel rolled border
        c.strokeStyle = '#26221E';
        c.lineWidth = 1.25;
        roundRectPath(c, x, y, face, topH, rad);
        c.stroke();

        // Pre-bake corner rivets onto IRON slabs
        if (spec.rivets) {
          var rcx = x + face * 0.5;
          var rcy = y + topH * 0.5;
          var ro = face * 0.34;
          var rRad = Math.max(1.5, face * 0.032);
          c.fillStyle = '#2E333B';
          var pts = [[-ro, -ro * 0.85], [ro, -ro * 0.85], [-ro, ro * 0.72], [ro, ro * 0.72]];
          for (var rv = 0; rv < 4; rv++) {
            c.beginPath();
            c.arc(rcx + pts[rv][0], rcy + pts[rv][1], rRad, 0, Math.PI * 2);
            c.fill();
          }
        }
      }

      slabAtlasCanvas = off;
      slabSlotCss = slotCss;
      slabSlotPx = slotPx;
      slabPadCss = pad;
      slabFaceRef = face;
      slabSkirtRef = skirt;
    }

    var BACKDROP_CONFIGS = [
      { wash: 'rgba(255, 224, 152, 0.08)', beam: 'rgba(255, 232, 168, 0.22)', beam2: 'rgba(255, 244, 210, 0.14)', lamp: false },
      { wash: 'rgba(222, 240, 248, 0.07)', beam: 'rgba(255, 252, 238, 0.21)', beam2: 'rgba(235, 248, 255, 0.14)', lamp: false },
      { wash: 'rgba(242, 168, 92, 0.10)',  beam: 'rgba(252, 186, 102, 0.24)', beam2: 'rgba(255, 216, 148, 0.15)', lamp: false },
      { wash: 'rgba(72, 118, 146, 0.13)',  beam: 'rgba(255, 214, 138, 0.22)', beam2: 'rgba(130, 178, 204, 0.12)', lamp: true }
    ];

    // Lazy single-stage native DPR backdrop bake (1:1 pixel blit, bakes ONLY the requested stage!)
    function ensureBackdropStage(stageIdx) {
      var s = Math.max(0, Math.min(3, stageIdx | 0));
      var w = view.cssW;
      var h = view.cssH;
      var dpr = view.dpr;
      var key = w + 'x' + h + '@' + dpr;
      if (key !== bakedLightKey) {
        bakedLightKey = key;
        backdropCanvases[0] = null;
        backdropCanvases[1] = null;
        backdropCanvases[2] = null;
        backdropCanvases[3] = null;
      }
      if (backdropCanvases[s]) return backdropCanvases[s];

      var bufW = Math.max(1, Math.round(w * dpr));
      var bufH = Math.max(1, Math.round(h * dpr));
      var off = document.createElement('canvas');
      off.width = bufW;
      off.height = bufH;
      var c = off.getContext('2d', { alpha: false });
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cfg = BACKDROP_CONFIGS[s];

      if (tilePattern) {
        c.fillStyle = tilePattern;
        c.fillRect(0, 0, w, h);
      } else {
        c.fillStyle = '#EFE8D9';
        c.fillRect(0, 0, w, h);
      }

      // Upper vintage dark metro-green glazed tile dado/waistline band across platform wall
      var dadoY = Math.round(Math.min(h - 146, Math.max(114, h * 0.32)));
      c.fillStyle = 'rgba(30, 110, 84, 0.12)';
      c.fillRect(0, dadoY, w, 26);
      c.fillStyle = 'rgba(19, 74, 56, 0.26)';
      c.fillRect(0, dadoY, w, 3);
      c.fillRect(0, dadoY + 23, w, 3);
      c.fillStyle = 'rgba(250, 246, 236, 0.52)';
      c.fillRect(0, dadoY + 4, w, 1.5);
      c.fillRect(0, dadoY + 21, w, 1.5);

      // Recessed enamel station trim tiles along upper dado every 88px
      c.fillStyle = 'rgba(30, 110, 84, 0.14)';
      for (var dx = 22; dx < w; dx += 88) {
        c.fillRect(dx, dadoY + 8, 28, 10);
      }

      // Lower metro-green glazed tile baseboard/skirting band hugging above 88px yellow tactile paving
      var baseH = 22;
      var baseY = h - 88 - baseH;
      if (baseY > dadoY + 30) {
        c.fillStyle = 'rgba(30, 110, 84, 0.22)';
        c.fillRect(0, baseY, w, baseH);
        c.fillStyle = 'rgba(19, 74, 56, 0.36)';
        c.fillRect(0, baseY, w, 3);
        c.fillRect(0, baseY + baseH - 2, w, 2);
        c.fillStyle = 'rgba(255, 252, 242, 0.54)';
        c.fillRect(0, baseY + 3.5, w, 1.5);
        c.fillStyle = 'rgba(19, 74, 56, 0.16)';
        for (var bxTile = 44; bxTile < w; bxTile += 44) {
          c.fillRect(bxTile, baseY + 5, 1.5, baseH - 7);
        }
      }

      c.fillStyle = cfg.wash;
      c.fillRect(0, 0, w, h);

      if (!cfg.lamp) {
        var stripes = [
          { x: w * 0.08, width: w * 0.22, col: cfg.beam },
          { x: w * 0.36, width: w * 0.28, col: cfg.beam2 },
          { x: w * 0.70, width: w * 0.20, col: cfg.beam }
        ];
        for (var i = 0; i < stripes.length; i++) {
          var st = stripes[i];
          var grad = c.createLinearGradient(st.x, 0, st.x + w * 0.28, h * 0.85);
          grad.addColorStop(0, st.col);
          grad.addColorStop(0.75, 'rgba(255, 244, 218, 0.04)');
          grad.addColorStop(1, 'rgba(255, 244, 218, 0)');
          c.fillStyle = grad;
          c.beginPath();
          c.moveTo(st.x, 0);
          c.lineTo(st.x + st.width, 0);
          c.lineTo(st.x + st.width + w * 0.24, h);
          c.lineTo(st.x + w * 0.24, h);
          c.closePath();
          c.fill();
        }
      } else {
        var lamps = [
          { x: w * 0.25, y: h * 0.14, r: Math.max(w, h) * 0.42 },
          { x: w * 0.74, y: h * 0.18, r: Math.max(w, h) * 0.40 },
          { x: w * 0.50, y: h * 0.48, r: Math.max(w, h) * 0.36 }
        ];
        for (var l = 0; l < lamps.length; l++) {
          var lp = lamps[l];
          var rg = c.createRadialGradient(lp.x, lp.y, 10, lp.x, lp.y, lp.r);
          rg.addColorStop(0, cfg.beam);
          rg.addColorStop(0.6, 'rgba(255, 210, 130, 0.06)');
          rg.addColorStop(1, 'rgba(255, 210, 130, 0)');
          c.fillStyle = rg;
          c.fillRect(0, 0, w, h);
        }
      }

      if (tactileCanvas) {
        var ty = h - 88;
        var tw = tactileCanvas.width;
        for (var tx = 0; tx < w; tx += tw) {
          c.drawImage(tactileCanvas, tx, ty);
        }
      }
      backdropCanvases[s] = off;
      return off;
    }

    function bakeBoardFrame() {
      var key = view.boardSize + '_' + view.gridSize + '_' + view.gridPad + '_' + view.dpr;
      if (key === bakedBoardKey && boardFrameCanvas) return;
      bakedBoardKey = key;

      var pad = 4;
      var bs = view.boardSize;
      var off = document.createElement('canvas');
      off.width = Math.round((bs + pad * 2) * view.dpr);
      off.height = Math.round((bs + pad * 2 + 4) * view.dpr);
      var c = off.getContext('2d');
      c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      c.fillStyle = '#C9BEAA';
      roundRectPath(c, pad, pad + 4, bs, bs, 14);
      c.fill();

      c.fillStyle = '#E5DCC9';
      roundRectPath(c, pad, pad, bs, bs, 14);
      c.fill();
      c.strokeStyle = '#26221E';
      c.lineWidth = 2.2;
      c.stroke();

      // Inner porcelain bezel highlight along board tray rim
      c.strokeStyle = 'rgba(255, 253, 246, 0.72)';
      c.lineWidth = 1.6;
      roundRectPath(c, pad + 2.2, pad + 2.2, bs - 4.4, bs - 4.4, 12);
      c.stroke();

      var N = view.gridSize;
      var pitch = view.cellPitch;
      var gx0 = pad + view.gridPad;
      var gy0 = pad + view.gridPad;
      for (var r = 0; r < N; r++) {
        for (var col = 0; col < N; col++) {
          var cx0 = gx0 + col * pitch + 1.5;
          var cy0 = gy0 + r * pitch + 1.5;
          var cs = pitch - 3;
          c.fillStyle = ((r + col) & 1) === 0 ? '#F4EEE2' : '#ECE4D3';
          roundRectPath(c, cx0, cy0, cs, cs, 6);
          c.fill();
          c.strokeStyle = 'rgba(182, 170, 148, 0.55)';
          c.lineWidth = 1;
          c.stroke();
        }
      }
      boardFrameCanvas = off;
    }

    // Harmonized 6-viewport layout (zero HUD overlap, generous tablet board, out-of-board pill band)
    function computeLayout(gridSize, mode) {
      var w = view.cssW;
      var h = view.cssH;
      var bottomSafe = 88;
      var isDesktop = w >= 900;
      var isMobileLand = !isDesktop && (w > h * 1.15);
      var isTabletPortrait = !isDesktop && !isMobileLand && w >= 600;

      view.isDesktop = isDesktop;
      view.isMobileLand = isMobileLand;
      view.isTabletPortrait = isTabletPortrait;
      view.gridSize = gridSize || 5;

      var boardSize = 366;
      var boardX = 0;
      var boardY = 0;
      var gridPad = 6;
      var isShortDesktop = isDesktop && h <= 560;
      var isShortPortrait = !isDesktop && !isMobileLand && !isTabletPortrait && h <= 700;
      var pillBandH = isMobileLand ? 38 : (isShortDesktop ? 38 : (isShortPortrait ? 58 : 64));

      if (isDesktop) {
        // Desktop 1280x720 -> ~518px | Short Desktop 1280x500 -> ~346px (with clean coach plaque strip below!)
        var topMargin = h <= 560 ? 10 : 18;
        var availH = h - bottomSafe - topMargin - pillBandH - 8;
        var availW = w - 580;
        if (h <= 560) {
          boardSize = Math.min(354, Math.floor(availH), Math.floor(availW));
          gridPad = 7;
        } else {
          boardSize = Math.min(524, Math.floor(availH), Math.floor(availW));
          gridPad = 8;
        }
        boardSize = Math.max(210, boardSize);
        boardX = Math.round((w - boardSize) * 0.5);
        boardY = Math.round(topMargin + Math.max(0, (availH - boardSize) * 0.42));
      } else if (isMobileLand) {
        // Mobile Landscape 844x390 -> left HUD gutter 234px, right capsule/buttons gutter 128px, zero overlap
        var leftGutter = Math.min(238, Math.round(w * 0.285));
        var rightGutter = 128;
        var landTop = 10;
        var landPill = mode === 'TITLE_LIVE' ? 12 : 38;
        var availHL = h - bottomSafe - landTop - landPill - 6;
        var availWL = w - leftGutter - rightGutter - 18;
        boardSize = Math.max(196, Math.min(306, Math.floor(availHL), Math.floor(availWL)));
        gridPad = 5;
        boardX = Math.round(leftGutter + (w - leftGutter - rightGutter - boardSize) * 0.5);
        boardY = Math.round(landTop + Math.max(0, (availHL - boardSize) * 0.40));
      } else if (isTabletPortrait) {
        // Tablet Portrait 768x1024 -> spacious ~504px board matching centered HUD width
        var tabTop = mode === 'TITLE_LIVE' ? 186 : 136;
        var tabBot = mode === 'TITLE_LIVE' ? (h - 216) : (h - bottomSafe - pillBandH - 14);
        var tabAvail = Math.max(300, tabBot - tabTop);
        boardSize = Math.min(504, w - 120, Math.floor(tabAvail));
        gridPad = 8;
        boardX = Math.round((w - boardSize) * 0.5);
        boardY = Math.round(tabTop + (tabAvail - boardSize) * 0.42);
      } else {
        // Mobile Portrait: 390x844 -> 366x366 | 375x667 -> 354x354
        if (isShortPortrait) {
          boardSize = Math.min(354, w - 20);
          gridPad = 3;
        } else {
          boardSize = Math.min(366, w - 24);
          gridPad = 6;
        }

        var topBound = isShortPortrait ? (mode === 'TITLE_LIVE' ? 128 : 104) : (mode === 'TITLE_LIVE' ? 168 : 114);
        var botBound = mode === 'TITLE_LIVE'
          ? (isShortPortrait ? h - 184 : h - 204)
          : (h - bottomSafe - pillBandH - 8);

        var availBand = Math.max(220, botBound - topBound);
        if (boardSize > availBand) {
          boardSize = Math.floor(availBand);
        }
        boardX = Math.round((w - boardSize) * 0.5);
        boardY = Math.round(topBound + (availBand - boardSize) * 0.38);
      }

      var inner = boardSize - gridPad * 2;
      var pitch = inner / view.gridSize;
      var gap = (!isDesktop && !isTabletPortrait && h <= 700 && view.gridSize === 6) ? 4 : (isDesktop || isTabletPortrait ? 3.5 : 2.5);
      var tileFace = Math.max(24, pitch - gap);

      view.boardSize = boardSize;
      view.boardX = boardX;
      view.boardY = boardY;
      view.gridPad = gridPad;
      view.cellPitch = pitch;
      view.tileFace = tileFace;

      // Dedicated out-of-board coach plaque band strictly below board AND above bottom 88px paving!
      var bandTop = boardY + boardSize + 6;
      var bandBot = h - bottomSafe - 6;
      view.pillTopY = bandTop;
      view.pillBotY = bandBot;
      view.pillY = Math.round((bandTop + bandBot) * 0.5);

      bakeBoardFrame();
      bakeSlabAtlas();
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var cssW = Math.max(1, Math.round(rect.width));
      var cssH = Math.max(1, Math.round(rect.height));
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      var bufW = Math.round(cssW * dpr);
      var bufH = Math.round(cssH * dpr);

      if (canvas.width !== bufW || canvas.height !== bufH) {
        canvas.width = bufW;
        canvas.height = bufH;
      }
      view.left = rect.left;
      view.top = rect.top;
      view.cssW = cssW;
      view.cssH = cssH;
      view.dpr = dpr;

      if (!tilePattern) bakeKilnTilePattern();
      if (!tactileCanvas) bakeTactilePaving();
      // Lazy single-stage bake: only bake stage 0 on init/resize (stages 1-3 bake lazily before wave transition)
      ensureBackdropStage(0);
      computeLayout(view.gridSize, view.lastMode || 'TITLE_LIVE');
    }

    function clientToGrid(clientX, clientY) {
      var lx = clientX - view.left;
      var ly = clientY - view.top;
      var gx = (lx - (view.boardX + view.gridPad)) / view.cellPitch;
      var gy = (ly - (view.boardY + view.gridPad)) / view.cellPitch;
      var c = Math.floor(gx);
      var r = Math.floor(gy);
      return {
        x: lx,
        y: ly,
        r: r,
        c: c,
        inBoard: r >= 0 && r < view.gridSize && c >= 0 && c < view.gridSize
      };
    }

    // Fast single-drawImage enamel slab blit from pre-baked atlas!
    function drawBakedSlab(cx, cy, face, variantIdx) {
      var scale = slabFaceRef > 0 ? (face / slabFaceRef) : 1;
      var drawSize = slabSlotCss * scale;
      var halfFace = face * 0.5;
      var padScaled = slabPadCss * scale;
      var x = cx - halfFace;
      var y = cy - halfFace;
      if (slabAtlasCanvas) {
        ctx.drawImage(
          slabAtlasCanvas,
          variantIdx * slabSlotPx, 0, slabSlotPx, slabSlotPx,
          x - padScaled, y - padScaled, drawSize, drawSize
        );
      }
      return y + (face - slabSkirtRef * 0.45 * scale) * 0.5;
    }

    // Parametric rounded-rectangle perimeter countdown ring + pulsing gold halo (RED -> ORANGE -> GOLD)
    function drawChargeBorder(cx, cy, face, frac, chargePhase, goldFrac, pulsePhase) {
      var half = face * 0.5;
      var topH = face - slabSkirtRef * 0.45;
      var bx = cx - half;
      var by = cy - half;
      var rad = Math.max(6, face * 0.17);
      var perim = 2 * (face + topH);
      var isGolden = chargePhase === 'GOLD';
      var isOrange = chargePhase === 'ORANGE';
      var remain = Math.max(0, Math.min(1, isGolden ? goldFrac : frac));
      var pulse = Math.sin(pulsePhase * 15);
      var pad = isGolden ? (3.2 + pulse * 1.6) : (isOrange ? 2.2 + Math.sin(pulsePhase * 10) * 0.8 : 1.5);

      ctx.save();
      // High-contrast pulsing outer gold halo & radial countdown arc during GOLD dodge window!
      if (isGolden) {
        var ringR = face * (0.62 + 0.05 * pulse);
        ctx.strokeStyle = '#FFE266';
        ctx.globalAlpha = 0.48 + 0.25 * (0.5 + 0.5 * pulse);
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(cx, cy - face * 0.02, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 0.96;
        ctx.strokeStyle = '#C97A06';
        ctx.lineWidth = 5.0;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy - face * 0.02, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * remain);
        ctx.stroke();

        ctx.strokeStyle = '#FFF199';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy - face * 0.02, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * remain);
        ctx.stroke();
      }

      ctx.globalAlpha = 1.0;
      ctx.lineWidth = isGolden ? 3.8 : (isOrange ? 3.1 : 2.6);
      ctx.strokeStyle = isGolden ? '#F7C222' : (isOrange ? '#EA7B20' : '#D93B26');
      ctx.lineCap = 'round';
      DASH_CHARGE_TMP[0] = perim * remain;
      DASH_CHARGE_TMP[1] = perim;
      ctx.setLineDash(DASH_CHARGE_TMP);
      roundRectPath(ctx, bx - pad, by - pad, face + pad * 2, topH + pad * 2, rad + 2);
      ctx.stroke();
      ctx.setLineDash(DASH_EMPTY);
      ctx.restore();
    }

    // Archimedean spiral dizzy eye helper (inside plump white sclera)
    function drawSpiralEye(ex, ey, eyeR, clock, dirSign) {
      ctx.fillStyle = '#FFFBF2';
      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = Math.max(1.1, eyeR * 0.22);
      ctx.beginPath();
      var spin = clock * 16 * (dirSign || 1);
      for (var a = 0; a < 11; a++) {
        var th = a * 0.78 + spin;
        var rr = (a / 10) * (eyeR * 0.78);
        var px = ex + Math.cos(th) * rr;
        var py = ey + Math.sin(th) * rr;
        if (a === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Crisp 4-point golden dizzy star for spiral spin-off exits
    function drawFourPointStar(sx, sy, outerR, innerR) {
      ctx.beginPath();
      ctx.moveTo(sx, sy - outerR);
      ctx.lineTo(sx + innerR, sy - innerR);
      ctx.lineTo(sx + outerR, sy);
      ctx.lineTo(sx + innerR, sy + innerR);
      ctx.lineTo(sx, sy + outerR);
      ctx.lineTo(sx - innerR, sy + innerR);
      ctx.lineTo(sx - outerR, sy);
      ctx.lineTo(sx - innerR, sy - innerR);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Swiss-Metro arrow + expressive forehead angry eyes with specular catchlights
    function drawArrowPiece(cx, cy, face, dir, isPair, isCharging, chargePhase, isBlazing, isDizzy, chargeFrac, goldFrac, clock, steamPhase) {
      var isGolden = chargePhase === 'GOLD';
      var isOrange = chargePhase === 'ORANGE';
      var slabIdx = isPair ? SLAB_PAIR_CALM : SLAB_ARROW_CALM;
      if (isBlazing) slabIdx = SLAB_ARROW_BLAZE;
      else if (isGolden) slabIdx = SLAB_ARROW_GOLD;
      else if (isOrange) slabIdx = SLAB_ARROW_ORANGE;
      else if (isCharging) slabIdx = SLAB_ARROW_CHARGE;

      var midY = drawBakedSlab(cx, cy, face, slabIdx);
      var topY = cy - face * 0.5;

      // 1. Bold Swiss-Metro directional arrow (extra 0.05*face shift on dir===2 for spacious downward forehead!)
      ctx.save();
      var arrowShiftY = (dir === 0) ? (face * 0.04) : (dir === 2 ? (face * 0.145) : (face * 0.105));
      ctx.translate(cx, midY + arrowShiftY);
      var angle = (dir - 1) * (Math.PI * 0.5);
      ctx.rotate(angle);

      var s = face * 0.295;
      ctx.fillStyle = '#FFFBF2';
      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(s * 0.96, 0);
      ctx.lineTo(s * 0.08, -s * 0.76);
      ctx.lineTo(s * 0.08, -s * 0.30);
      ctx.lineTo(-s * 0.86, -s * 0.30);
      ctx.lineTo(-s * 0.86, s * 0.30);
      ctx.lineTo(s * 0.08, s * 0.30);
      ctx.lineTo(s * 0.08, s * 0.76);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 2. Expressive forehead eyes on the colored enamel outside the white arrow shaft
      var eyeSpread = (dir === 0) ? (face * 0.255) : (face * 0.178);
      var eyeY = (dir === 0) ? (topY + face * 0.24) : (topY + face * 0.22);
      var eyeR = Math.max(3.1, face * 0.088);

      if (isDizzy) {
        drawSpiralEye(cx - eyeSpread, eyeY, eyeR * 1.08, clock, 1);
        drawSpiralEye(cx + eyeSpread, eyeY, eyeR * 1.08, clock, -1);
      } else {
        // Plump cream-white sclera
        ctx.fillStyle = '#FFFBF2';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx - eyeSpread, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + eyeSpread, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Pupils looking in the arrow's direction + bright white specular catchlights
        var lookX = DC[dir] * eyeR * 0.36;
        var lookY = DR[dir] * eyeR * 0.34;
        var pupR = Math.max(1.6, eyeR * 0.48);
        ctx.fillStyle = '#26221E';
        ctx.beginPath();
        ctx.arc(cx - eyeSpread + lookX, eyeY + lookY, pupR, 0, Math.PI * 2);
        ctx.arc(cx + eyeSpread + lookX, eyeY + lookY, pupR, 0, Math.PI * 2);
        ctx.fill();

        var catchR = Math.max(0.85, pupR * 0.38);
        var catchOX = -pupR * 0.32;
        var catchOY = -pupR * 0.34;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx - eyeSpread + lookX + catchOX, eyeY + lookY + catchOY, catchR, 0, Math.PI * 2);
        ctx.arc(cx + eyeSpread + lookX + catchOX, eyeY + lookY + catchOY, catchR, 0, Math.PI * 2);
        ctx.fill();

        // Thick furrowed angry brows
        var browSlant = isCharging ? eyeR * 0.92 : eyeR * 0.56;
        var browLift = eyeR * 1.05;
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = Math.max(1.9, face * 0.044);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - eyeSpread - eyeR * 0.95, eyeY - browLift - browSlant * 0.35);
        ctx.lineTo(cx - eyeSpread + eyeR * 0.95, eyeY - browLift + browSlant * 0.65);
        ctx.moveTo(cx + eyeSpread + eyeR * 0.95, eyeY - browLift - browSlant * 0.35);
        ctx.lineTo(cx + eyeSpread - eyeR * 0.95, eyeY - browLift + browSlant * 0.65);
        ctx.stroke();

        // Tiny comic forehead anger cross-mark when charging red-hot
        if (isCharging && !isGolden) {
          var vx = cx + face * 0.34;
          var vy = topY + face * 0.14;
          var vs = Math.max(2.6, face * 0.055);
          ctx.strokeStyle = '#FFF5D6';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(vx - vs, vy - vs * 0.25);
          ctx.lineTo(vx - vs * 0.2, vy - vs * 0.25);
          ctx.lineTo(vx - vs * 0.2, vy - vs);
          ctx.moveTo(vx + vs, vy + vs * 0.25);
          ctx.lineTo(vx + vs * 0.2, vy + vs * 0.25);
          ctx.lineTo(vx + vs * 0.2, vy + vs);
          ctx.stroke();
        }
      }

      // Charging steam wisps + perimeter countdown ring (zero rgba string concat!)
      if (isCharging) {
        drawChargeBorder(cx, cy, face, chargeFrac, chargePhase, goldFrac, clock);
        var puff = (steamPhase % 3.14) / 3.14;
        var bx = cx - face * 0.5;
        var rSteam = face * (0.068 + puff * 0.042);
        var sy1 = topY - 2 - puff * 11;
        var sy2 = topY - 2 - ((puff + 0.45) % 1) * 11;
        var prevA = ctx.globalAlpha;
        ctx.fillStyle = isGolden ? '#FFF4C4' : '#FFFAF0';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 0.9;
        ctx.globalAlpha = prevA * Math.max(0.08, 0.84 - puff * 0.68);
        ctx.beginPath();
        ctx.arc(bx + face * 0.15, sy1, rSteam, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = prevA * Math.max(0.04, 0.28 - puff * 0.22);
        ctx.stroke();
        ctx.globalAlpha = prevA * Math.max(0.08, 0.84 - puff * 0.68);
        ctx.beginPath();
        ctx.arc(bx + face * 0.85, sy2, rSteam * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = prevA * Math.max(0.04, 0.28 - puff * 0.22);
        ctx.stroke();
        ctx.globalAlpha = prevA;
      }
    }

    // Pure-vector Happy Protagonist (H) with 110ms slide stretch, landSquash, golden tea liquor & gaiwan lid knob
    function drawHappyPiece(cx, cy, face, happy, isSerene, clock) {
      var breathe = 1 + Math.sin(happy.breathPhase) * 0.018;
      var sx = breathe;
      var sy = 2 - breathe;
      var horizMove = (happy.slideDir === 1 || happy.slideDir === 3);

      if (happy.slideT < 1) {
        var sEnv = Math.sin(happy.slideT * Math.PI);
        if (horizMove) {
          sx *= (1 + 0.11 * sEnv);
          sy *= (1 - 0.08 * sEnv);
        } else {
          sy *= (1 + 0.11 * sEnv);
          sx *= (1 - 0.08 * sEnv);
        }
      } else if (happy.landSquash > 0) {
        var ls = happy.landSquash;
        // True damped harmonic landing compression: positive compress on frame 1 (lt=0 -> 1)
        var lt = 1 - ls;
        var sq = Math.exp(-4.8 * lt) * Math.sin((lt * 1.65 + 0.18) * Math.PI) * ls * 0.11;
        if (horizMove) {
          sx *= (1 - sq);
          sy *= (1 + sq);
        } else {
          sy *= (1 - sq);
          sx *= (1 + sq);
        }
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);

      var midY = drawBakedSlab(0, 0, face, isSerene ? SLAB_HAPPY_SERENE : SLAB_HAPPY_NORM) - face * 0.02;

      // Soft warm blush cheeks
      ctx.fillStyle = 'rgba(229, 108, 78, 0.42)';
      ctx.beginPath();
      ctx.ellipse(-face * 0.21, midY + face * 0.04, face * 0.075, face * 0.045, 0, 0, Math.PI * 2);
      ctx.ellipse(face * 0.21, midY + face * 0.04, face * 0.075, face * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();

      // Happy crescent smiling eyes (or gentle blink)
      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = Math.max(1.8, face * 0.04);
      ctx.lineCap = 'round';
      if (happy.blinkDur > 0) {
        ctx.beginPath();
        ctx.moveTo(-face * 0.21, midY - face * 0.08);
        ctx.lineTo(-face * 0.09, midY - face * 0.08);
        ctx.moveTo(face * 0.09, midY - face * 0.08);
        ctx.lineTo(face * 0.21, midY - face * 0.08);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(-face * 0.15, midY - face * 0.05, face * 0.075, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(face * 0.15, midY - face * 0.05, face * 0.075, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }

      // Serene smile
      ctx.beginPath();
      ctx.arc(0, midY + face * 0.02, face * 0.085, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();

      // White porcelain lidded teacup (gaiwan)
      var cupX = face * 0.23;
      var cupY = midY + face * 0.19;
      var cupScale = 1.0;
      if (happy.teaTimer > 0) {
        var tLift = Math.sin(Math.min(1, happy.teaTimer / 0.45) * Math.PI);
        cupX = face * (0.14 - tLift * 0.06);
        cupY = midY + face * (0.15 - tLift * 0.16);
        cupScale = 1.18;
      } else if (happy.hitAnimTimer > 0) {
        var ht = happy.hitAnimTimer / 0.55;
        var arc = Math.sin(ht * Math.PI);
        cupY = midY + face * 0.16 - arc * face * 0.48;
      }

      ctx.save();
      ctx.translate(cupX, cupY);
      ctx.scale(cupScale, cupScale);
      var cw = face * 0.23;
      var ch = face * 0.16;
      ctx.fillStyle = '#E8DFCC';
      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, ch * 0.48, cw * 0.68, ch * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FAF6EC';
      ctx.beginPath();
      ctx.moveTo(-cw * 0.5, -ch * 0.25);
      ctx.lineTo(cw * 0.5, -ch * 0.25);
      ctx.quadraticCurveTo(cw * 0.42, ch * 0.48, 0, ch * 0.48);
      ctx.quadraticCurveTo(-cw * 0.42, ch * 0.48, -cw * 0.5, -ch * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#1E6E54';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-cw * 0.36, ch * 0.05);
      ctx.lineTo(cw * 0.36, ch * 0.05);
      ctx.stroke();

      // Golden amber tea liquor surface inside the gaiwan rim
      ctx.fillStyle = '#E2A428';
      ctx.beginPath();
      ctx.ellipse(0, -ch * 0.24, cw * 0.43, ch * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FCE288';
      ctx.beginPath();
      ctx.ellipse(-cw * 0.12, -ch * 0.26, cw * 0.18, ch * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      if (happy.teaTimer > 0) {
        // Tilted porcelain gaiwan lid + raised lid knob (盖钮)
        ctx.fillStyle = '#FAF6EC';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(-cw * 0.12, -ch * 0.46, cw * 0.42, ch * 0.18, -0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FAF6EC';
        ctx.beginPath();
        ctx.arc(-cw * 0.18, -ch * 0.68, Math.max(1.8, cw * 0.13), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1E6E54';
        ctx.beginPath();
        ctx.arc(-cw * 0.18, -ch * 0.68, Math.max(0.8, cw * 0.055), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cw * 0.62, ch * 0.08, cw * 0.18, -0.6, 1.5);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 253, 245, 0.85)';
        ctx.lineWidth = 1.4;
        var stShift = Math.sin(clock * 16) * 2;
        ctx.beginPath();
        ctx.moveTo(-cw * 0.1, -ch * 0.72);
        ctx.quadraticCurveTo(-cw * 0.1 + stShift, -ch * 1.22, 0, -ch * 1.62);
        ctx.moveTo(cw * 0.22, -ch * 0.55);
        ctx.quadraticCurveTo(cw * 0.22 - stShift, -ch * 1.05, cw * 0.18, -ch * 1.45);
        ctx.stroke();
      } else {
        // Resting porcelain lid knob peeking cleanly at top edge
        ctx.fillStyle = '#FAF6EC';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.arc(cw * 0.02, -ch * 0.37, Math.max(1.5, cw * 0.11), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    // Lake-Teal Double-Sided 45 deg Reflector with spring rebound & bouncePop elastic micro-pop
    function drawReflectorPiece(cx, cy, face, ent) {
      var pop = ent.bouncePop > 0 ? (1 + Math.sin(ent.bouncePop * Math.PI) * 0.12) : 1;
      ctx.save();
      ctx.translate(cx, cy);
      if (pop !== 1) ctx.scale(pop, pop);

      var midY = drawBakedSlab(0, 0, face, SLAB_REFLECTOR);
      var t = ent.flipAnim;
      var spring = t >= 1 ? 1 : (1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 2.1));
      var fromAng = ent.prevSlash === '/' ? -Math.PI * 0.25 : Math.PI * 0.25;
      var toAng = ent.slash === '/' ? -Math.PI * 0.25 : Math.PI * 0.25;
      var ang = fromAng + (toAng - fromAng) * spring;

      ctx.save();
      ctx.translate(0, midY);
      ctx.rotate(ang);

      var len = face * 0.38;
      var thick = Math.max(5.5, face * 0.125);

      ctx.strokeStyle = '#123D46';
      ctx.lineWidth = thick + 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();

      ctx.strokeStyle = '#FAF6EC';
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.lineTo(len, 0);
      ctx.stroke();

      ctx.fillStyle = '#FAF6EC';
      var tipOff = thick * 0.95;
      ctx.beginPath();
      ctx.moveTo(0, -tipOff - 4);
      ctx.lineTo(-4.5, -tipOff + 1);
      ctx.lineTo(4.5, -tipOff + 1);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, tipOff + 4);
      ctx.lineTo(-4.5, tipOff - 1);
      ctx.lineTo(4.5, tipOff - 1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#E6B954';
      ctx.strokeStyle = '#26221E';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.2, face * 0.068), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }

    // Cast-Iron Stubborn Block (rivets pre-baked into slab atlas!)
    function drawIronPiece(cx, cy, face, ent) {
      var cracking = ent.ironState === 'CRACKING';
      var midY = drawBakedSlab(cx, cy, face, cracking ? SLAB_IRON_CRACK : SLAB_IRON_SOLID);
      var bx = cx - face * 0.5;
      var by = cy - face * 0.5;

      if (cracking) {
        ctx.strokeStyle = '#FFF3C4';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(bx + face * 0.15, by + face * 0.12);
        ctx.lineTo(cx, midY);
        ctx.lineTo(bx + face * 0.84, by + face * 0.72);
        ctx.moveTo(bx + face * 0.78, by + face * 0.14);
        ctx.lineTo(cx - face * 0.08, midY + face * 0.05);
        ctx.lineTo(bx + face * 0.22, by + face * 0.76);
        ctx.stroke();

        ctx.fillStyle = '#FAF6EC';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx - face * 0.13, midY - face * 0.06, face * 0.07, 0, Math.PI * 2);
        ctx.arc(cx + face * 0.13, midY - face * 0.06, face * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#1C1E22';
        ctx.lineWidth = Math.max(2.0, face * 0.045);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - face * 0.23, midY - face * 0.16);
        ctx.lineTo(cx - face * 0.05, midY - face * 0.09);
        ctx.moveTo(cx + face * 0.23, midY - face * 0.16);
        ctx.lineTo(cx + face * 0.05, midY - face * 0.09);
        ctx.stroke();

        ctx.fillStyle = '#E6ECEF';
        ctx.beginPath();
        ctx.arc(cx - face * 0.13, midY - face * 0.04, Math.max(1.8, face * 0.036), 0, Math.PI * 2);
        ctx.arc(cx + face * 0.13, midY - face * 0.04, Math.max(1.8, face * 0.036), 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#D3DBE2';
        ctx.lineWidth = Math.max(2.2, face * 0.048);
        ctx.beginPath();
        ctx.moveTo(cx - face * 0.22, midY + face * 0.14);
        ctx.lineTo(cx + face * 0.22, midY + face * 0.14);
        ctx.moveTo(cx - face * 0.15, midY + face * 0.22);
        ctx.lineTo(cx + face * 0.15, midY + face * 0.22);
        ctx.stroke();
      }
    }

    // =========================================================================
    // LIVE REFRACTED TRAJECTORY & CROSSFIRE PREVIEW OVERLAY
    // =========================================================================
    function drawPreviews(simState) {
      var previews = simState.previews;
      var crossfires = simState.crossfires;
      var pitch = view.cellPitch;
      var bx0 = view.boardX + view.gridPad;
      var by0 = view.boardY + view.gridPad;
      var dashShift = (simState.clock * 46) % 18;

      // 1. Crossfire 3x3 pale gold blast halo & 4-way 2-cell cross ticks
      for (var cf = 0; cf < crossfires.length; cf++) {
        var xfire = crossfires[cf];
        var pulse = 0.5 + 0.5 * Math.sin(simState.clock * 8);
        var minR = Math.max(0, xfire.r - 1);
        var maxR = Math.min(simState.size - 1, xfire.r + 1);
        var minC = Math.max(0, xfire.c - 1);
        var maxC = Math.min(simState.size - 1, xfire.c + 1);

        var bx = bx0 + minC * pitch + 2;
        var by = by0 + minR * pitch + 2;
        var bw = (maxC - minC + 1) * pitch - 4;
        var bh = (maxR - minR + 1) * pitch - 4;

        ctx.save();
        ctx.fillStyle = '#F4C23E';
        ctx.globalAlpha = xfire.active ? (0.17 + pulse * 0.08) : 0.10;
        roundRectPath(ctx, bx, by, bw, bh, 10);
        ctx.fill();

        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = xfire.active ? 'rgba(214, 138, 22, 0.78)' : 'rgba(186, 136, 46, 0.42)';
        ctx.lineWidth = xfire.active ? 2.2 : 1.5;
        ctx.setLineDash(DASH_XFIRE);
        ctx.lineDashOffset = -dashShift;
        roundRectPath(ctx, bx, by, bw, bh, 10);
        ctx.stroke();
        ctx.setLineDash(DASH_EMPTY);

        ctx.fillStyle = '#F4C23E';
        ctx.globalAlpha = xfire.active ? 0.15 : 0.08;
        var exR = [xfire.r - 2, xfire.r + 2, xfire.r, xfire.r];
        var exC = [xfire.c, xfire.c, xfire.c - 2, xfire.c + 2];
        for (var ex = 0; ex < 4; ex++) {
          if (exR[ex] < 0 || exR[ex] >= simState.size || exC[ex] < 0 || exC[ex] >= simState.size) continue;
          roundRectPath(ctx, bx0 + exC[ex] * pitch + 4, by0 + exR[ex] * pitch + 4, pitch - 8, pitch - 8, 7);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Highlight honest safe orthogonal escape cells around H when H is under fire (zero rgba concat!)
      var halfS = pitch * 0.36;
      var brk = pitch * 0.14;
      var spulse = 0.55 + 0.35 * Math.sin(simState.clock * 7);
      var inGoldCoach = simState.coach && simState.coach.phase === 'GOLD';
      if (simState.safeNeighbors.length > 0) {
        ctx.save();
        ctx.fillStyle = inGoldCoach ? '#F5BD2E' : '#1E6E54';
        ctx.strokeStyle = inGoldCoach ? '#D98614' : '#1E6E54';
        ctx.lineWidth = inGoldCoach ? 2.8 : 2.2;
        ctx.lineCap = 'round';
        for (var sn = 0; sn < simState.safeNeighbors.length; sn++) {
          var safe = simState.safeNeighbors[sn];
          var scx = bx0 + (safe.c + 0.5) * pitch;
          var scy = by0 + (safe.r + 0.5) * pitch;

          ctx.globalAlpha = inGoldCoach ? (0.16 + 0.10 * spulse) : (0.09 + 0.05 * spulse);
          roundRectPath(ctx, scx - halfS, scy - halfS, halfS * 2, halfS * 2, 7);
          ctx.fill();

          ctx.globalAlpha = inGoldCoach ? (0.72 + 0.25 * spulse) : (0.45 + 0.35 * spulse);
          ctx.beginPath();
          ctx.moveTo(scx - halfS, scy - halfS + brk);
          ctx.lineTo(scx - halfS, scy - halfS);
          ctx.lineTo(scx - halfS + brk, scy - halfS);

          ctx.moveTo(scx + halfS - brk, scy - halfS);
          ctx.lineTo(scx + halfS, scy - halfS);
          ctx.lineTo(scx + halfS, scy - halfS + brk);

          ctx.moveTo(scx - halfS, scy + halfS - brk);
          ctx.lineTo(scx - halfS, scy + halfS);
          ctx.lineTo(scx - halfS + brk, scy + halfS);

          ctx.moveTo(scx + halfS - brk, scy + halfS);
          ctx.lineTo(scx + halfS, scy + halfS);
          ctx.lineTo(scx + halfS, scy + halfS - brk);
          ctx.stroke();

          // During GOLD window, draw a crisp outward directional chevron inside each safe escape cell!
          if (inGoldCoach) {
            var chx = scx;
            var chy = scy;
            var ddx = DC[safe.dir];
            var ddy = DR[safe.dir];
            var pxv = -ddy;
            var pyv = ddx;
            var cLen = pitch * 0.13;
            ctx.strokeStyle = '#1E6E54';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(chx - ddx * cLen * 0.5 + pxv * cLen, chy - ddy * cLen * 0.5 + pyv * cLen);
            ctx.lineTo(chx + ddx * cLen * 0.7, chy + ddy * cLen * 0.7);
            ctx.lineTo(chx - ddx * cLen * 0.5 - pxv * cLen, chy - ddy * cLen * 0.5 - pyv * cLen);
            ctx.stroke();
            ctx.strokeStyle = '#D98614';
            ctx.lineWidth = 2.8;
          }
        }
        ctx.restore();
      }

      // 2b. Subtle crimson warning mark on adjacent empty cells that are STILL in a charging/domino kill line
      if (simState.dangerNeighbors && simState.dangerNeighbors.length > 0 && simState.mode === 'PLAYING') {
        ctx.save();
        ctx.strokeStyle = '#C93824';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.34;
        var xSz = pitch * 0.11;
        for (var dn = 0; dn < simState.dangerNeighbors.length; dn++) {
          var dng = simState.dangerNeighbors[dn];
          var dcx = bx0 + (dng.c + 0.5) * pitch;
          var dcy = by0 + (dng.r + 0.5) * pitch;
          ctx.beginPath();
          ctx.moveTo(dcx - xSz, dcy - xSz);
          ctx.lineTo(dcx + xSz, dcy + xSz);
          ctx.moveTo(dcx + xSz, dcy - xSz);
          ctx.lineTo(dcx - xSz, dcy + xSz);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2c. Visible Tea-Bait Effect Radius Ring + Lured-Target Tethers
      if (simState.teaBait && simState.teaBait.active && simState.teaBait.timer > 0) {
        var tb = simState.teaBait;
        var tbFrac = Math.max(0, Math.min(1, tb.timer / Math.max(0.1, tb.maxTimer)));
        var tbx = bx0 + (tb.c + 0.5) * pitch;
        var tby = by0 + (tb.r + 0.5) * pitch;
        var tbPulse = 0.5 + 0.5 * Math.sin(simState.clock * 9);
        var radiusR = pitch * (1.58 + 0.08 * tbPulse);
        var hasMulti = tb.targetCount >= 2;

        ctx.save();
        // Translucent warm jade/gold aroma disc
        ctx.fillStyle = hasMulti ? '#F4C23E' : '#1E6E54';
        ctx.globalAlpha = (hasMulti ? 0.11 : 0.09) * Math.min(1, tbFrac * 2.2);
        ctx.beginPath();
        ctx.arc(tbx, tby, radiusR, 0, Math.PI * 2);
        ctx.fill();

        // Outer crisp rotating dashed effect radius ring
        ctx.strokeStyle = hasMulti ? '#D98614' : '#1E6E54';
        ctx.globalAlpha = 0.78 * Math.min(1, tbFrac * 1.8);
        ctx.lineWidth = 2.6;
        ctx.setLineDash(DASH_TEA_RING);
        ctx.lineDashOffset = -dashShift * 0.9;
        ctx.beginPath();
        ctx.arc(tbx, tby, radiusR, 0, Math.PI * 2);
        ctx.stroke();

        // Inner anchor tea-aroma ring
        ctx.setLineDash(DASH_EMPTY);
        ctx.strokeStyle = '#FAF6EC';
        ctx.globalAlpha = 0.65 * Math.min(1, tbFrac * 2.0);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tbx, tby, pitch * (0.56 + 0.06 * tbPulse), 0, Math.PI * 2);
        ctx.stroke();

        // Subtle pulse rings around every lured target arrow so player immediately sees who took the bait!
        if (tb.targetIds && tb.targetIds.length > 0) {
          ctx.strokeStyle = hasMulti ? '#E69F18' : '#1E6E54';
          ctx.lineWidth = 2.4;
          ctx.globalAlpha = 0.72 * Math.min(1, tbFrac * 2.0);
          for (var ti = 0; ti < simState.entities.length; ti++) {
            var te = simState.entities[ti];
            if (!te.alive) continue;
            if (tb.targetIds.indexOf(te.id) !== -1) {
              var tex = bx0 + (te.c + 0.5) * pitch;
              var tey = by0 + (te.r + 0.5) * pitch;
              ctx.beginPath();
              ctx.arc(tex, tey, pitch * (0.48 + 0.05 * tbPulse), 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      } else if (simState.mode === 'PLAYING' && simState.flying.length === 0 &&
                 (simState.teaReadyCount >= 2 || (simState.coach && simState.coach.showTeaReady))) {
        // Gentle tea-ready aroma ring around Happy when drinking tea here will lure 2+ arrows!
        var htx = bx0 + (simState.happy.c + 0.5) * pitch;
        var hty = by0 + (simState.happy.r + 0.5) * pitch;
        ctx.save();
        ctx.strokeStyle = '#1E6E54';
        ctx.lineWidth = 2.2;
        ctx.setLineDash(DASH_TEA_RING);
        ctx.lineDashOffset = -dashShift * 0.6;
        for (var rk = 0; rk < 2; rk++) {
          var rp = (simState.clock * 0.85 + rk * 0.5) % 1.0;
          ctx.globalAlpha = (1 - rp) * 0.62;
          ctx.beginPath();
          ctx.arc(htx, hty, pitch * (0.46 + rp * 0.65), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash(DASH_EMPTY);
        ctx.restore();
      }

      // 3. Refracted dotted trajectory rays (RED -> ORANGE -> GOLD) + alpha 0.42 ghost kill-line behind H
      for (var p = 0; p < previews.length; p++) {
        var pr = previews[p];
        if (!pr.ent || !pr.ent.alive || pr.cells.length === 0) continue;

        var startX = bx0 + (pr.ent.c + 0.5) * pitch;
        var startY = by0 + (pr.ent.r + 0.5) * pitch;
        var limitIdx = pr.truncateAtIndex >= 0 ? pr.truncateAtIndex : pr.cells.length - 1;
        var baseColor = pr.hypothetical
          ? 'rgba(35, 120, 135, 0.55)'
          : (pr.chargePhase === 'GOLD' ? '#F2B212' : (pr.chargePhase === 'ORANGE' ? '#E87416' : '#CC3B28'));

        // Find crossing index if ray passes through H
        var hCrossIdx = -1;
        for (var ci = 0; ci <= limitIdx; ci++) {
          if (pr.cells[ci].isHappyCell) {
            hCrossIdx = ci;
            break;
          }
        }
        var preEnd = hCrossIdx >= 0 ? hCrossIdx : limitIdx;

        ctx.save();
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = pr.chargePhase === 'GOLD' ? 4.6 : (pr.chargePhase === 'ORANGE' ? 3.8 : 3.2);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash(DASH_RAY);
        ctx.lineDashOffset = -dashShift;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        for (var a = 0; a <= preEnd; a++) {
          ctx.lineTo(bx0 + (pr.cells[a].c + 0.5) * pitch, by0 + (pr.cells[a].r + 0.5) * pitch);
        }
        ctx.stroke();

        // Ghost kill-line behind H at alpha 0.42
        if (hCrossIdx >= 0 && hCrossIdx < limitIdx && pr.truncateAtIndex < 0) {
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = pr.chargePhase === 'GOLD' ? '#F2B212' : (pr.chargePhase === 'ORANGE' ? '#E87416' : '#CC3B28');
          ctx.lineWidth = 3.2;
          ctx.setLineDash(DASH_GHOST);
          ctx.beginPath();
          ctx.moveTo(bx0 + (pr.cells[hCrossIdx].c + 0.5) * pitch, by0 + (pr.cells[hCrossIdx].r + 0.5) * pitch);
          for (var g = hCrossIdx + 1; g <= limitIdx; g++) {
            ctx.lineTo(bx0 + (pr.cells[g].c + 0.5) * pitch, by0 + (pr.cells[g].r + 0.5) * pitch);
          }
          ctx.stroke();

          var lastCell = pr.cells[limitIdx];
          ctx.setLineDash(DASH_EMPTY);
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(bx0 + (lastCell.c + 0.5) * pitch, by0 + (lastCell.r + 0.5) * pitch, pitch * 0.16, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Drill Step 1: Animated directional lane chevrons along arrow path so trajectory direction is unmistakable!
        if (simState.coach && simState.coach.showLaneChevrons && pr.cells.length > 0) {
          ctx.save();
          ctx.strokeStyle = '#CC3B28';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          var chevPhase = (simState.clock * 3.2) % 1.0;
          var cLen = pitch * 0.13;
          for (var lc = 0; lc <= limitIdx; lc++) {
            var lcell = pr.cells[lc];
            if (lcell.isHappyCell) continue;
            var lcx = bx0 + (lcell.c + 0.5) * pitch;
            var lcy = by0 + (lcell.r + 0.5) * pitch;
            var ddxL = DC[lcell.dir];
            var ddyL = DR[lcell.dir];
            var pxL = -ddyL;
            var pyL = ddxL;
            var waveA = 0.42 + 0.52 * (0.5 + 0.5 * Math.sin((chevPhase * 6.28) - lc * 1.1));
            ctx.globalAlpha = waveA;
            ctx.beginPath();
            ctx.moveTo(lcx - ddxL * cLen * 0.6 + pxL * cLen, lcy - ddyL * cLen * 0.6 + pyL * cLen);
            ctx.lineTo(lcx + ddxL * cLen * 0.7, lcy + ddyL * cLen * 0.7);
            ctx.lineTo(lcx - ddxL * cLen * 0.6 - pxL * cLen, lcy - ddyL * cLen * 0.6 - pyL * cLen);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Multi-hop domino cascade preview
        if (pr.dominoSegments && pr.dominoSegments.length > 0 && pr.truncateAtIndex < 0) {
          var boostA = simState.reflectorFlashTimer > 0 ? 1.45 : 1.0;
          for (var ds = 0; ds < pr.dominoSegments.length; ds++) {
            var seg = pr.dominoSegments[ds];
            if (seg.pts.length < 2) continue;
            ctx.save();
            ctx.globalAlpha = Math.min(0.68, (0.38 - seg.hop * 0.055) * boostA);
            ctx.strokeStyle = '#1E6E54';
            ctx.lineWidth = Math.max(1.8, 2.9 - seg.hop * 0.25);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.setLineDash(DASH_DOMINO);
            ctx.lineDashOffset = -dashShift * 0.85;
            ctx.beginPath();
            ctx.moveTo(bx0 + (seg.pts[0].c + 0.5) * pitch, by0 + (seg.pts[0].r + 0.5) * pitch);
            for (var spI = 1; spI < seg.pts.length; spI++) {
              ctx.lineTo(bx0 + (seg.pts[spI].c + 0.5) * pitch, by0 + (seg.pts[spI].r + 0.5) * pitch);
            }
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    function drawCrossfireBeacons(simState) {
      var crossfires = simState.crossfires;
      if (!crossfires || crossfires.length === 0) return;
      var pitch = view.cellPitch;
      var bx0 = view.boardX + view.gridPad;
      var by0 = view.boardY + view.gridPad;

      for (var cf2 = 0; cf2 < crossfires.length; cf2++) {
        var xf = crossfires[cf2];
        var xcx = bx0 + (xf.c + 0.5) * pitch;
        var xcy = by0 + (xf.r + 0.5) * pitch;
        var onHappy = (xf.r === simState.happy.r && xf.c === simState.happy.c);
        var rOut = pitch * (onHappy ? (xf.active ? 0.56 : 0.48) : (xf.active ? 0.38 : 0.30));
        var rot = simState.clock * (xf.active ? 2.4 : 1.1);

        ctx.save();
        ctx.translate(xcx, xcy);

        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = xf.active ? '#D1422C' : 'rgba(209, 66, 44, 0.72)';
        ctx.lineWidth = xf.active ? 3.0 : 2.0;
        ctx.strokeRect(-rOut * 0.72, -rOut * 0.72, rOut * 1.44, rOut * 1.44);
        ctx.restore();

        ctx.save();
        ctx.rotate(-rot + Math.PI * 0.25);
        ctx.strokeStyle = xf.active ? '#F0B63A' : 'rgba(240, 182, 58, 0.75)';
        ctx.lineWidth = xf.active ? 2.6 : 1.8;
        ctx.strokeRect(-rOut * 0.54, -rOut * 0.54, rOut * 1.08, rOut * 1.08);
        ctx.restore();

        if (!onHappy) {
          ctx.fillStyle = '#FFF9E8';
          ctx.beginPath();
          ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // =========================================================================
    // ENLARGED HIGH-CONTRAST OUT-OF-BOARD ENAMEL COACH PLAQUE (NEVER COVERS GRID)
    // Supports clean 2-line wrap on small mobile viewports with ZERO per-frame GC
    // =========================================================================
    var PILL_FONT_SM = '800 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    var BADGE_FONT_SM = '900 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    var PILL_FONT_MOB = '800 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    var BADGE_FONT_MOB = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    var PILL_FONT_LG = '800 16px "PingFang SC", "Microsoft YaHei", sans-serif';
    var BADGE_FONT_LG = '900 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';

    var COACH_TONES = {
      green:  { bg: '#185E47', badgeBg: '#FAF6EC', badgeTxt: '#124634', txt: '#FFFDF7', border: '#FAF6EC', shadow: '#113A2C' },
      teal:   { bg: '#195B68', badgeBg: '#FAF6EC', badgeTxt: '#12434D', txt: '#FFFDF7', border: '#FAF6EC', shadow: '#103B44' },
      red:    { bg: '#9C2618', badgeBg: '#FFF1ED', badgeTxt: '#992012', txt: '#FFFDF7', border: '#F8CFC4', shadow: '#63170E' },
      orange: { bg: '#BE580C', badgeBg: '#FFF5E0', badgeTxt: '#9A4306', txt: '#FFFDF7', border: '#FFE2A8', shadow: '#7D3807' },
      gold:   { bg: '#C97B06', badgeBg: '#26221E', badgeTxt: '#FFE678', txt: '#FFFDF5', border: '#FFF2A8', shadow: '#7D4B04' },
      purple: { bg: '#682645', badgeBg: '#FAF6EC', badgeTxt: '#541B36', txt: '#FFFDF7', border: '#F4D4E4', shadow: '#42162B' },
      ink:    { bg: '#26221E', badgeBg: '#F4C23E', badgeTxt: '#26221E', txt: '#FFFDF7', border: '#FAF6EC', shadow: '#14110E' }
    };

    function drawUnifiedCoachBanner(coach, clock) {
      if (!coach || !coach.text) return;
      var style = COACH_TONES[coach.tone] || COACH_TONES.green;
      var badge = coach.badge || '';
      var text = coach.text;
      var isCompact = view.isMobileLand || (view.isDesktop && view.cssH <= 560);
      var isLarge = (view.isDesktop && view.cssH > 560) || view.isTabletPortrait;
      var textFont = isCompact ? PILL_FONT_SM : (isLarge ? PILL_FONT_LG : PILL_FONT_MOB);
      var badgeFont = isCompact ? BADGE_FONT_SM : (isLarge ? BADGE_FONT_LG : BADGE_FONT_MOB);

      var padX = isCompact ? 10 : 12;
      var bw = badge ? (getCachedTextWidth(badgeFont, badge) + (isCompact ? 12 : 16)) : 0;
      var gap = badge ? (isCompact ? 7 : 9) : 0;
      var maxAllowedW = isLarge
        ? Math.min(view.cssW - 36, Math.max(view.boardSize + 140, 560))
        : Math.max(220, view.cssW - 14);
      var maxTextW = Math.max(90, maxAllowedW - padX * 2 - bw - gap);
      var availBandH = Math.max(30, (view.pillBotY || (view.cssH - 94)) - (view.pillTopY || (view.boardY + view.boardSize + 6)));
      var allowTwoLines = !isCompact && availBandH >= 48;
      var lines = getWrappedLines(textFont, text, maxTextW, allowTwoLines ? 2 : 1);
      var maxLineW = 0;
      for (var li = 0; li < lines.length; li++) {
        var lw = getCachedTextWidth(textFont, lines[li]);
        if (lw > maxLineW) maxLineW = lw;
      }

      var pw = Math.min(maxAllowedW, Math.max(padX * 2 + bw + gap + maxLineW + 2, isCompact ? 200 : 260));
      var lineH = isLarge ? 21 : 19;
      var ph = lines.length >= 2
        ? Math.min(availBandH, (isLarge ? 56 : 52))
        : Math.min(availBandH, isCompact ? 34 : (isLarge ? 44 : 42));
      var boardCX = view.boardX + view.boardSize * 0.5;
      var px = Math.max(7, Math.min(view.cssW - pw - 7, boardCX - pw * 0.5));
      var minPy = (view.pillTopY || (view.boardY + view.boardSize + 5));
      var maxPy = (view.cssH - 88 - ph - 5);
      var py = Math.max(minPy, Math.min(maxPy, (view.pillY || (minPy + ph * 0.5)) - ph * 0.5));

      ctx.save();
      if (coach.tone === 'gold') {
        var gp = 0.5 + 0.5 * Math.sin(clock * 14);
        ctx.fillStyle = '#FFE36E';
        ctx.globalAlpha = 0.38 + gp * 0.26;
        roundRectPath(ctx, px - 3.5, py - 3.5, pw + 7, ph + 7, 15);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }

      // Tactile enamel drop base shadow
      ctx.fillStyle = style.shadow || '#1c1814';
      roundRectPath(ctx, px, py + 2.5, pw, ph, 13);
      ctx.fill();

      ctx.fillStyle = style.bg;
      roundRectPath(ctx, px, py, pw, ph, 13);
      ctx.fill();
      ctx.strokeStyle = style.border;
      ctx.lineWidth = coach.tone === 'gold' ? 2.2 : 1.7;
      ctx.stroke();

      var curX = px + padX;
      var midY = py + ph * 0.5 + 0.5;
      if (badge) {
        var bh = isCompact ? 21 : (lines.length >= 2 ? 25 : 24);
        ctx.fillStyle = style.badgeBg;
        roundRectPath(ctx, curX - 2, py + (ph - bh) * 0.5, bw, bh, 9);
        ctx.fill();
        ctx.font = badgeFont;
        ctx.fillStyle = style.badgeTxt;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, curX - 2 + bw * 0.5, py + ph * 0.5 + 0.5);
        curX += bw + gap - 2;
      }

      ctx.font = textFont;
      ctx.fillStyle = style.txt;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var availTextW = Math.max(60, px + pw - padX - curX);
      if (lines.length >= 2) {
        var topLineY = midY - lineH * 0.5;
        ctx.fillText(lines[0], curX, topLineY, availTextW);
        ctx.fillText(lines[1], curX, topLineY + lineH, availTextW);
      } else {
        ctx.fillText(lines[0], curX, midY, availTextW);
      }
      ctx.restore();
    }

    function drawBaitFootprint(cx, cy, pitch, clock) {
      var pulse = 0.5 + 0.5 * Math.sin(clock * 8.5);
      var half = pitch * 0.40;
      ctx.save();
      ctx.fillStyle = '#F5BD2E';
      ctx.globalAlpha = 0.16 + 0.12 * pulse;
      roundRectPath(ctx, cx - half, cy - half, half * 2, half * 2, 8);
      ctx.fill();

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#C97A06';
      ctx.lineWidth = 2.4;
      ctx.setLineDash(DASH_BAIT);
      ctx.lineDashOffset = -(clock * 26) % 18;
      roundRectPath(ctx, cx - half, cy - half, half * 2, half * 2, 8);
      ctx.stroke();
      ctx.setLineDash(DASH_EMPTY);

      // Twin crisp footprint soles inside the bait tile
      var fW = pitch * 0.105;
      var fH = pitch * 0.175;
      ctx.fillStyle = '#26221E';
      ctx.globalAlpha = 0.72 + 0.22 * pulse;
      ctx.beginPath();
      ctx.ellipse(cx - pitch * 0.12, cy - pitch * 0.04, fW, fH, -0.14, 0, Math.PI * 2);
      ctx.ellipse(cx + pitch * 0.12, cy + pitch * 0.06, fW, fH, 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawOnboardingCues(simState) {
      var t = simState.clock;
      var pitch = view.cellPitch;
      var bx0 = view.boardX + view.gridPad;
      var by0 = view.boardY + view.gridPad;
      var coach = simState.coach;
      if (!coach) return;

      // 1. Wave 1: Animated translucent swipe arc inviting upward sidestep (shown on live title & playing until 1st move)
      if (coach.showSwipeArc && simState.flying.length === 0) {
        var hcx = bx0 + (simState.happy.c + 0.5) * pitch;
        var hcy = by0 + (simState.happy.r + 0.5) * pitch;
        var upY = by0 + (Math.max(0, simState.happy.r - 1) + 0.5) * pitch;
        var prog = (t * 1.15) % 1.0;
        var alpha = prog < 0.7 ? Math.sin((prog / 0.7) * Math.PI) : 0;

        ctx.save();
        ctx.strokeStyle = '#1E6E54';
        ctx.globalAlpha = 0.28 + alpha * 0.52;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hcx, hcy - pitch * 0.12);
        ctx.quadraticCurveTo(hcx + pitch * 0.24, (hcy + upY) * 0.5, hcx, upY + pitch * 0.05);
        ctx.stroke();

        var u = Math.min(1, prog / 0.72);
        var inv = 1 - u;
        var beadX = inv * inv * hcx + 2 * inv * u * (hcx + pitch * 0.24) + u * u * hcx;
        var beadY = inv * inv * (hcy - pitch * 0.12) + 2 * inv * u * ((hcy + upY) * 0.5) + u * u * (upY + pitch * 0.05);
        ctx.fillStyle = '#FAF6EC';
        ctx.globalAlpha = alpha * 0.94;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(beadX, beadY, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (simState.mode !== 'PLAYING') return;

      // 2. Highlighted target reflector (W2 or W5 ONLY when that reflector still needs flipping!)
      if (coach.highlightCell && simState.flying.length === 0) {
        var rcx = bx0 + (coach.highlightCell.c + 0.5) * pitch;
        var rcy = by0 + (coach.highlightCell.r + 0.5) * pitch;
        var bob = Math.sin(t * 7.5) * 4;
        var rPulse = 0.5 + 0.5 * Math.sin(t * 6);
        ctx.save();
        ctx.strokeStyle = '#E6A825';
        ctx.globalAlpha = 0.50 + rPulse * 0.45;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(rcx, rcy, pitch * (0.46 + rPulse * 0.08), 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 1.0;
        ctx.fillStyle = '#E6A825';
        ctx.strokeStyle = '#26221E';
        ctx.lineWidth = 1.4;
        var ay = rcy - pitch * 0.58 + bob;
        ctx.beginPath();
        ctx.moveTo(rcx, ay + 10);
        ctx.lineTo(rcx - 8, ay);
        ctx.lineTo(rcx + 8, ay);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2b. Drill Step 5a: Bouncing jade pointer over Happy inviting tea sip!
      if (coach.highlightHappy && simState.flying.length === 0) {
        var hhx = bx0 + (simState.happy.c + 0.5) * pitch;
        var hhy = by0 + (simState.happy.r + 0.5) * pitch;
        var hbob = Math.sin(t * 7.5) * 4;
        ctx.save();
        ctx.fillStyle = '#1E6E54';
        ctx.strokeStyle = '#FAF6EC';
        ctx.lineWidth = 1.8;
        var hay = hhy - pitch * 0.62 + hbob;
        ctx.beginPath();
        ctx.moveTo(hhx, hay + 11);
        ctx.lineTo(hhx - 9, hay);
        ctx.lineTo(hhx + 9, hay);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 2c. Final Remaining Target Locator Brackets (especially helpful on Wave 5 6x6 board when <= 3 targets remain!)
      var showFinalMarkers = !simState.drill.active && simState.flying.length === 0 &&
        simState.remainingTargets > 0 && (simState.remainingTargets <= 3 || (simState.wave === 5 && simState.remainingTargets <= 4));
      if (showFinalMarkers) {
        var mPulse = 0.5 + 0.5 * Math.sin(t * 7.5);
        var mHalf = pitch * 0.48;
        var mLen = pitch * 0.16;
        ctx.save();
        ctx.strokeStyle = '#E6A825';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.58 + 0.38 * mPulse;
        for (var fi2 = 0; fi2 < simState.entities.length; fi2++) {
          var fe2 = simState.entities[fi2];
          if (!fe2.alive || fe2.type === 'REFLECTOR') continue;
          var ftx = bx0 + (fe2.c + 0.5) * pitch;
          var fty = by0 + (fe2.r + 0.5) * pitch;
          ctx.beginPath();
          ctx.moveTo(ftx - mHalf, fty - mHalf + mLen);
          ctx.lineTo(ftx - mHalf, fty - mHalf);
          ctx.lineTo(ftx - mHalf + mLen, fty - mHalf);
          ctx.moveTo(ftx + mHalf - mLen, fty - mHalf);
          ctx.lineTo(ftx + mHalf, fty - mHalf);
          ctx.lineTo(ftx + mHalf, fty - mHalf + mLen);
          ctx.moveTo(ftx - mHalf, fty + mHalf - mLen);
          ctx.lineTo(ftx - mHalf, fty + mHalf);
          ctx.lineTo(ftx - mHalf + mLen, fty + mHalf);
          ctx.moveTo(ftx + mHalf - mLen, fty + mHalf);
          ctx.lineTo(ftx + mHalf, fty + mHalf);
          ctx.lineTo(ftx + mHalf, fty + mHalf - mLen);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Wave 3 / Drill Step 2 Bait Tile Footprint when Happy is outside the charger's line
      if (coach.baitCell && simState.flying.length === 0) {
        var bcx = bx0 + (coach.baitCell.c + 0.5) * pitch;
        var bcy = by0 + (coach.baitCell.r + 0.5) * pitch;
        drawBaitFootprint(bcx, bcy, pitch, t);
      }

      // 4. High-contrast pulsing Gold Dodge Ring right around Happy whenever an aimed charger is in GOLD!
      if (coach.phase === 'GOLD' && simState.flying.length === 0) {
        var minGoldFrac = 1.0;
        var foundGold = false;
        var gw = simState.GOLDEN_WINDOW || 1.25;
        for (var gi = 0; gi < simState.previews.length; gi++) {
          var gp = simState.previews[gi];
          if (gp.isCharging && gp.hitsHappy && gp.chargePhase === 'GOLD' && gp.ent) {
            var gf = Math.max(0, Math.min(1, gp.ent.chargeTime / gw));
            if (gf < minGoldFrac) minGoldFrac = gf;
            foundGold = true;
          }
        }
        if (foundGold) {
          var hx = bx0 + (simState.happy.vx + 0.5) * pitch;
          var hy = by0 + (simState.happy.vy + 0.5) * pitch;
          var gPulse = 0.5 + 0.5 * Math.sin(t * 16);
          var gRad = pitch * (0.56 + 0.05 * gPulse);
          ctx.save();
          ctx.strokeStyle = '#FFE36E';
          ctx.globalAlpha = 0.42 + 0.30 * gPulse;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.arc(hx, hy, gRad, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = 0.96;
          ctx.strokeStyle = '#C97A06';
          ctx.lineWidth = 4.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(hx, hy, gRad, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * minGoldFrac);
          ctx.stroke();

          ctx.strokeStyle = '#FFF7B8';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(hx, hy, gRad, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * minGoldFrac);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Single Unified Enamel Coach Banner strictly BELOW board
      drawUnifiedCoachBanner(coach, t);
    }

    // =========================================================================
    // MAIN FRAME RENDER (60FPS LOCKED, ZERO SHADOWBLUR, ZERO HOT ALLOCATIONS)
    // =========================================================================
    var CALLOUT_FONT = '900 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    var HERO_FONT = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';

    function render(simState) {
      if (view.gridSize !== simState.size || view.lastMode !== simState.mode) {
        view.lastMode = simState.mode;
        computeLayout(simState.size, simState.mode);
      }

      var w = view.cssW;
      var h = view.cssH;

      // 1-3. Lazy single-stage 1:1 native pixel blit for pre-baked backdrop
      var curBg = ensureBackdropStage(simState.stageIdx);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (simState.stageFade < 1.0) {
        var prevBg = ensureBackdropStage(simState.prevStageIdx);
        if (prevBg) ctx.drawImage(prevBg, 0, 0);
        if (curBg) {
          ctx.save();
          ctx.globalAlpha = simState.stageFade;
          ctx.drawImage(curBg, 0, 0);
          ctx.restore();
        }
      } else if (curBg) {
        ctx.drawImage(curBg, 0, 0);
      } else {
        ctx.fillStyle = '#EFE8D9';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Restore exact 1:1 logical DPR transform (aspect distortion === 1.000)
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      // 3b. 8 slow-drifting sunlit platform dust motes (single fillStyle + globalAlpha, zero rgba concat!)
      var clk = simState.clock;
      ctx.fillStyle = simState.stageIdx === 3 ? '#FFE4A8' : '#FFFCE8';
      ctx.globalAlpha = simState.stageIdx === 3 ? 0.34 : 0.42;
      ctx.beginPath();
      for (var dm = 0; dm < dustMotes.length; dm++) {
        var m = dustMotes[dm];
        var mx = ((m.xFrac + clk * m.spdX) % 1.0) * w;
        var my = ((m.yFrac + Math.sin(clk * 0.7 + m.phase) * 0.025 + clk * m.spdY) % 0.82) * h;
        var mr = m.rad * (0.75 + 0.35 * Math.sin(clk * 1.9 + m.phase));
        ctx.moveTo(mx + mr, my);
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1.0;

      // 4. Camera Elastic Micro-Zoom, Directional Punch Recoil & Micro-Shake scoped around board center
      var boardCX = view.boardX + view.boardSize * 0.5;
      var boardCY = view.boardY + view.boardSize * 0.5;
      var shakeX = 0;
      var shakeY = 0;
      if (simState.shakeTimer > 0) {
        var mag = simState.shakeMag * (simState.shakeTimer / 0.22);
        shakeX = (Math.random() * 2 - 1) * mag;
        shakeY = (Math.random() * 2 - 1) * mag;
      }

      ctx.save();
      ctx.translate(boardCX + shakeX + (simState.punchX || 0), boardCY + shakeY + (simState.punchY || 0));
      ctx.scale(simState.camZoom, simState.camZoom);
      ctx.translate(-boardCX, -boardCY);

      // 5. Recessed Ceramic Station Platform Board Frame
      var bx = view.boardX;
      var by = view.boardY;
      var bs = view.boardSize;

      if (simState.sereneTimer > 0) {
        var glowP = 0.5 + 0.5 * Math.sin(clk * 8);
        ctx.fillStyle = '#F5C040';
        ctx.globalAlpha = 0.24 + glowP * 0.14;
        roundRectPath(ctx, bx - 7, by - 7, bs + 14, bs + 14, 18);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }

      if (boardFrameCanvas) {
        ctx.drawImage(boardFrameCanvas, bx - 4, by - 4, bs + 8, bs + 12);
      }

      var pitch = view.cellPitch;
      var bx0 = bx + view.gridPad;
      var by0 = by + view.gridPad;

      // 6. Golden Speed Pads (Serene Mode FIFO max 4)
      for (var sp = 0; sp < simState.speedPads.length; sp++) {
        var pad = simState.speedPads[sp];
        var pcx = bx0 + (pad.c + 0.5) * pitch;
        var pcy = by0 + (pad.r + 0.5) * pitch;
        var fade = Math.min(1, pad.life / 0.8);
        var pHalf = pitch * 0.42;
        var pulseP = 0.5 + 0.5 * Math.sin(clk * 10 + sp);
        ctx.save();
        ctx.globalAlpha = (0.78 + 0.16 * pulseP) * fade;
        ctx.fillStyle = '#F7CA4D';
        roundRectPath(ctx, pcx - pHalf, pcy - pHalf, pHalf * 2, pHalf * 2, 7);
        ctx.fill();
        ctx.strokeStyle = '#B87410';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.strokeStyle = '#FFF9E2';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(pcx - pHalf * 0.35, pcy - pHalf * 0.25);
        ctx.lineTo(pcx, pcy - pHalf * 0.48);
        ctx.lineTo(pcx + pHalf * 0.35, pcy - pHalf * 0.25);
        ctx.moveTo(pcx - pHalf * 0.35, pcy + pHalf * 0.15);
        ctx.lineTo(pcx, pcy - pHalf * 0.08);
        ctx.lineTo(pcx + pHalf * 0.35, pcy + pHalf * 0.15);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Live Refracted Trajectory & Crossfire Preview Layer
      drawPreviews(simState);

      // 8. Brass Clasp Bridges connecting adjacent PAIR halves (zero allocation: draw once when pe.id < pe.partnerId!)
      for (var bp = 0; bp < simState.entities.length; bp++) {
        var pe = simState.entities[bp];
        if (!pe.alive || pe.type !== 'PAIR' || !pe.partnerId || pe.id > pe.partnerId) continue;
        var partner = null;
        for (var b2 = 0; b2 < simState.entities.length; b2++) {
          if (simState.entities[b2].id === pe.partnerId) { partner = simState.entities[b2]; break; }
        }
        if (partner && partner.alive) {
          var p1x = bx0 + (pe.c + 0.5) * pitch;
          var p1y = by0 + (pe.r + 0.5) * pitch;
          var p2x = bx0 + (partner.c + 0.5) * pitch;
          var p2y = by0 + (partner.r + 0.5) * pitch;
          var mxB = (p1x + p2x) * 0.5;
          var myB = (p1y + p2y) * 0.5;
          var horiz = Math.abs(p1x - p2x) > Math.abs(p1y - p2y);
          ctx.fillStyle = '#E5BC63';
          ctx.strokeStyle = '#26221E';
          ctx.lineWidth = 1.5;
          if (horiz) {
            roundRectPath(ctx, mxB - 11, myB - 5, 22, 10, 4);
          } else {
            roundRectPath(ctx, mxB - 5, myB - 11, 10, 22, 4);
          }
          ctx.fill();
          ctx.stroke();
        }
      }

      // 9. Draw Stationary Board Pieces
      var face = view.tileFace;
      for (var ei = 0; ei < simState.entities.length; ei++) {
        var ent = simState.entities[ei];
        if (!ent.alive) continue;

        var drawC = ent.c;
        var drawR = ent.r;
        if (ent.bounceVisTimer > 0) {
          var bt = ent.bounceVisTimer / 0.22;
          drawC = ent.c + (ent.bounceFromC - ent.c) * bt * 0.55;
          drawR = ent.r + (ent.bounceFromR - ent.r) * bt * 0.55;
        }
        var ptx = bx0 + (drawC + 0.5) * pitch;
        var pty = by0 + (drawR + 0.5) * pitch;
        var jx = 0;
        var jy = 0;
        if (ent.wiggleTimer > 0) {
          jx = Math.sin(clk * 60) * 3.5 * (ent.wiggleTimer / 0.26);
        } else if (ent.chargeState === 'CHARGING') {
          var urg = 1 - Math.max(0, ent.chargeTime / Math.max(0.1, ent.chargeMax));
          jx = Math.sin(clk * 48 + ent.id) * (0.9 + urg * 1.9);
          jy = Math.cos(clk * 42 + ent.id) * (0.6 + urg * 1.2);
        }

        if (ent.type === 'REFLECTOR') {
          drawReflectorPiece(ptx + jx, pty + jy, face, ent);
        } else if (ent.type === 'IRON') {
          drawIronPiece(ptx + jx, pty + jy, face, ent);
        } else {
          var isCh = ent.chargeState === 'CHARGING';
          var cPh = isCh ? (ent.chargePhase || 'RED') : 'NONE';
          var frac = isCh ? (ent.chargeTime / Math.max(0.1, ent.chargeMax)) : 1;
          var gWin = simState.GOLDEN_WINDOW || 1.25;
          var gFrac = isCh ? Math.max(0, Math.min(1, ent.chargeTime / gWin)) : 1;
          drawArrowPiece(
            ptx + jx, pty + jy, face, ent.dir,
            ent.type === 'PAIR', isCh, cPh, false, false, frac, gFrac, clk, ent.steamPhase
          );
        }
      }

      // 10. Draw Happy Protagonist (H) + Grace / Invuln / Hit Rings
      var hpx = bx0 + (simState.happy.vx + 0.5) * pitch;
      var hpy = by0 + (simState.happy.vy + 0.5) * pitch;
      var blinkAlpha = (simState.happy.invulnTimer > 0 && simState.graceTimer <= 0 && Math.floor(clk * 14) % 2 === 0) ? 0.58 : 1.0;
      if (blinkAlpha < 1.0) {
        ctx.save();
        ctx.globalAlpha = blinkAlpha;
        drawHappyPiece(hpx, hpy, face, simState.happy, simState.sereneTimer > 0, clk);
        ctx.restore();
      } else {
        drawHappyPiece(hpx, hpy, face, simState.happy, simState.sereneTimer > 0, clk);
      }

      // Wave-start & resume 1.2s grace shield halo around Happy
      if (simState.mode === 'PLAYING' && (simState.graceTimer > 0 || simState.resumeFreezeTimer > 0)) {
        var grMax = 1.2;
        var grCur = Math.max(simState.graceTimer, simState.resumeFreezeTimer);
        var grFrac = Math.max(0, Math.min(1, grCur / grMax));
        ctx.save();
        ctx.strokeStyle = '#1E6E54';
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(hpx, hpy, face * 0.56, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#2EA37B';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(hpx, hpy, face * 0.56, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * grFrac);
        ctx.stroke();
        ctx.restore();
      }

      // Clear hit-flash vermilion ring when Happy takes damage
      if (simState.happy.hitAnimTimer > 0) {
        var hf = simState.happy.hitAnimTimer / 0.55;
        ctx.save();
        ctx.strokeStyle = '#CC3D28';
        ctx.globalAlpha = hf * 0.92;
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(hpx, hpy, face * (0.50 + (1 - hf) * 0.24), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 10b. Rotating Dual-Color Crossfire Interchange Diamond Beacon
      drawCrossfireBeacons(simState);

      // 11. Draw Flying Projectiles with Tapered Comic Velocity Wedges, Twin Speed Lines & Velocity Stretch
      for (var fi = 0; fi < simState.flying.length; fi++) {
        var fp = simState.flying[fi];
        if (fp.done) continue;

        var fpx = bx0 + (fp.c + DC[fp.dir] * fp.progress + 0.5) * pitch;
        var fpy = by0 + (fp.r + DR[fp.dir] * fp.progress + 0.5) * pitch;
        var vxDir = DC[fp.dir];
        var vyDir = DR[fp.dir];
        var perpX = -vyDir;
        var perpY = vxDir;

        // Tapered comic velocity smear wedge + twin bright-white inner speed lines
        var smearLen = pitch * (fp.isBlazing ? 1.85 : 1.35);
        if (fp.trailCount >= 2) {
          var t0x = bx0 + (fp.trailX[0] + 0.5) * pitch;
          var t0y = by0 + (fp.trailY[0] + 0.5) * pitch;
          var distTrail = Math.abs(fpx - t0x) + Math.abs(fpy - t0y);
          if (distTrail < smearLen) smearLen = Math.max(pitch * 0.55, distTrail);
        }
        var headX = fpx - vxDir * face * 0.16;
        var headY = fpy - vyDir * face * 0.16;
        var tailX = fpx - vxDir * smearLen;
        var tailY = fpy - vyDir * smearLen;
        var wHalf = face * (fp.isBlazing ? 0.34 : 0.25);

        ctx.save();
        ctx.fillStyle = fp.isBlazing ? '#F5B731' : '#E06B4F';
        ctx.globalAlpha = fp.isBlazing ? 0.56 : 0.40;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX + perpX * wHalf, headY + perpY * wHalf);
        ctx.lineTo(headX - perpX * wHalf, headY - perpY * wHalf);
        ctx.closePath();
        ctx.fill();

        // Twin crisp bright-white comic speed lines inside the wedge
        var lineOff = wHalf * 0.44;
        var sTailX = fpx - vxDir * (smearLen * 0.84);
        var sTailY = fpy - vyDir * (smearLen * 0.84);
        ctx.strokeStyle = '#FFFDF6';
        ctx.globalAlpha = fp.isBlazing ? 0.86 : 0.68;
        ctx.lineWidth = fp.isBlazing ? 2.1 : 1.55;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sTailX + perpX * (lineOff * 0.35), sTailY + perpY * (lineOff * 0.35));
        ctx.lineTo(headX + perpX * lineOff, headY + perpY * lineOff);
        ctx.moveTo(sTailX - perpX * (lineOff * 0.35), sTailY - perpY * (lineOff * 0.35));
        ctx.lineTo(headX - perpX * lineOff, headY - perpY * lineOff);
        ctx.stroke();
        ctx.restore();

        // Velocity-stretched flying arrow (1.07 along travel axis / 0.94 across)
        ctx.save();
        ctx.translate(fpx, fpy);
        var fHoriz = (fp.dir === 1 || fp.dir === 3);
        ctx.scale(fHoriz ? 1.07 : 0.94, fHoriz ? 0.94 : 1.07);
        drawArrowPiece(
          0, 0, face * (fp.isBlazing ? 1.04 : 0.96), fp.dir,
          fp.entityType === 'PAIR', false, fp.isBlazing ? 'GOLD' : 'NONE', fp.isBlazing, true, 1, 1, clk, 0
        );
        ctx.restore();
      }

      // 11b. Tumbling Off-Board Comedic Spin-Offs with Spiral Dizzy Eyes & Two Orbiting Golden Stars
      var spinPool = simState.spinoffs;
      if (spinPool) {
        for (var so = 0; so < spinPool.length; so++) {
          var spObj = spinPool[so];
          if (!spObj.active) continue;
          var spFrac = Math.max(0, spObj.life / spObj.maxLife);
          var spScale = spFrac < 0.35 ? (spFrac / 0.35) * 0.92 : 0.92;
          var spx = bx0 + (spObj.x + 0.5) * pitch;
          var spy = by0 + (spObj.y + 0.5) * pitch;
          var spAlpha = Math.min(1, spFrac * 2.2);

          ctx.save();
          ctx.globalAlpha = spAlpha;
          ctx.translate(spx, spy);
          ctx.rotate(spObj.rot);
          ctx.scale(spScale, spScale);
          drawArrowPiece(
            0, 0, face, spObj.dir,
            spObj.entityType === 'PAIR', false, spObj.isBlazing ? 'GOLD' : 'NONE', spObj.isBlazing, true, 1, 1, clk, 0
          );
          ctx.restore();

          // Two orbiting 4-point golden dizzy stars circling above/around the spinning tile
          ctx.save();
          ctx.globalAlpha = spAlpha;
          ctx.fillStyle = '#FFD94A';
          ctx.strokeStyle = '#26221E';
          ctx.lineWidth = 1.05;
          var orbitRx = face * 0.54 * spScale;
          var orbitRy = face * 0.24 * spScale;
          var starOut = Math.max(4.2, face * 0.125 * spScale);
          var starIn = starOut * 0.38;
          var baseAng = clk * 10.5 + so * 1.9;
          for (var dsIdx = 0; dsIdx < 2; dsIdx++) {
            var sAng = baseAng + dsIdx * Math.PI;
            var starX = spx + Math.cos(sAng) * orbitRx;
            var starY = spy - face * 0.34 * spScale + Math.sin(sAng) * orbitRy;
            drawFourPointStar(starX, starY, starOut, starIn);
          }
          ctx.restore();
        }
      }

      // 12. Draw Pooled Particles (<= 80, zero allocations!)
      var parts = simState.particles;
      for (var pi = 0; pi < parts.length; pi++) {
        var ptc = parts[pi];
        if (!ptc.active) continue;
        var px2 = bx0 + (ptc.x + 0.5) * pitch;
        var py2 = by0 + (ptc.y + 0.5) * pitch;
        var lifeFrac = Math.max(0, ptc.life / ptc.maxLife);

        ctx.save();
        ctx.globalAlpha = lifeFrac;
        if (ptc.kind === 'ring') {
          var rad = pitch * ptc.size * (1.15 - lifeFrac * 0.75);
          ctx.strokeStyle = ptc.color;
          ctx.lineWidth = 3.2 * lifeFrac + 1;
          ctx.beginPath();
          ctx.arc(px2, py2, Math.max(2, rad), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ptc.kind === 'teaLeaf') {
          // Veined pointed golden willow-leaf swirl
          var ls = pitch * ptc.size;
          ctx.translate(px2, py2);
          ctx.rotate(ptc.rot);
          ctx.fillStyle = ptc.color;
          ctx.beginPath();
          ctx.moveTo(-ls, 0);
          ctx.quadraticCurveTo(0, -ls * 0.56, ls, 0);
          ctx.quadraticCurveTo(0, ls * 0.56, -ls, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = ptc.color2;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(-ls * 0.78, 0);
          ctx.lineTo(ls * 0.78, 0);
          ctx.stroke();
        } else if (ptc.kind === 'shard') {
          var ss = pitch * ptc.size;
          ctx.translate(px2, py2);
          ctx.rotate(ptc.rot);
          ctx.fillStyle = ptc.color;
          ctx.fillRect(-ss * 0.5, -ss * 0.35, ss, ss * 0.7);
          ctx.strokeStyle = '#26221E';
          ctx.lineWidth = 0.9;
          ctx.strokeRect(-ss * 0.5, -ss * 0.35, ss, ss * 0.7);
        } else {
          ctx.fillStyle = ptc.color;
          ctx.beginPath();
          ctx.arc(px2, py2, Math.max(2, pitch * ptc.size * lifeFrac), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 13. Diegetic Onboarding Cues (on-board arcs/rings + out-of-board pills!)
      drawOnboardingCues(simState);

      // 14. Floating Chinese Ink Stamps & Signature Vermilion Hero Seals (cached measureText!)
      var calls = simState.callouts;
      for (var ci2 = 0; ci2 < calls.length; ci2++) {
        var cal = calls[ci2];
        if (!cal.active) continue;
        var cx2 = bx0 + (cal.x + 0.5) * pitch;
        var cy2 = by0 + (cal.y + 0.5) * pitch;
        var lifeR = cal.life / cal.maxLife;
        var cfAlpha = Math.min(1, lifeR * 2.4);
        var isHero = cal.style === 'hero';
        var isRecord = cal.style === 'record';
        var isGrand = isHero || isRecord;
        var scaleIn = isGrand
          ? (lifeR > 0.84 ? (1.0 + (lifeR - 0.84) * 2.4) : 1.0)
          : (1 + Math.max(0, lifeR - 0.78) * 1.1);

        var fontUse = isGrand ? HERO_FONT : CALLOUT_FONT;
        var tw = getCachedTextWidth(fontUse, cal.text);
        var padX = isGrand ? 16 : 13;
        var boxW = tw + padX * 2;
        var boxH = isGrand ? 42 : 32;

        // Clamp horizontally inside viewport so wide stamps never clip off-screen!
        var minCX = boxW * 0.5 + 8;
        var maxCX = w - boxW * 0.5 - 8;
        if (cx2 < minCX) cx2 = minCX;
        if (cx2 > maxCX) cx2 = maxCX;

        ctx.save();
        ctx.globalAlpha = cfAlpha;
        ctx.translate(cx2, cy2);
        if (isHero) ctx.rotate(-0.045);
        else if (isRecord) ctx.rotate(-0.032);
        ctx.scale(scaleIn, scaleIn);

        if (isRecord) {
          // Golden station record-break chop ("刷破站台纪录！")
          ctx.fillStyle = '#FFF3C2';
          ctx.strokeStyle = '#C98212';
          ctx.lineWidth = 3.0;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 7);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(184, 48, 34, 0.58)';
          ctx.lineWidth = 1.1;
          roundRectPath(ctx, -boxW * 0.5 + 3.5, -boxH * 0.5 + 3.5, boxW - 7, boxH - 7, 4);
          ctx.stroke();

          ctx.fillStyle = '#9E2514';
        } else if (isHero) {
          // Authentic double-bordered vermilion rubber seal ("一退清全场！" / "火气互抵！")
          ctx.fillStyle = '#FFF5D6';
          ctx.strokeStyle = '#B83022';
          ctx.lineWidth = 3.0;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 7);
          ctx.fill();
          ctx.stroke();

          ctx.strokeStyle = 'rgba(184, 48, 34, 0.55)';
          ctx.lineWidth = 1.1;
          roundRectPath(ctx, -boxW * 0.5 + 3.5, -boxH * 0.5 + 3.5, boxW - 7, boxH - 7, 4);
          ctx.stroke();

          ctx.fillStyle = '#B83022';
        } else if (cal.style === 'gold') {
          ctx.fillStyle = '#FFF6D6';
          ctx.strokeStyle = '#B83022';
          ctx.lineWidth = 2;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#B83022';
        } else if (cal.style === 'warn') {
          ctx.fillStyle = '#FCE6DF';
          ctx.strokeStyle = '#B83022';
          ctx.lineWidth = 2;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#B83022';
        } else if (cal.style === 'tea') {
          ctx.fillStyle = '#EAF7EF';
          ctx.strokeStyle = '#1E6E54';
          ctx.lineWidth = 2;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1E6E54';
        } else {
          ctx.fillStyle = '#FAF6EC';
          ctx.strokeStyle = '#26221E';
          ctx.lineWidth = 2;
          roundRectPath(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#26221E';
        }

        ctx.font = fontUse;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cal.text, 0, 0.5);
        ctx.restore();
      }

      ctx.restore(); // end camera transform
    }

    resize();
    global.addEventListener('resize', resize);
    global.addEventListener('orientationchange', resize);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', resize);
    }
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas);
    }

    return {
      view: view,
      resize: resize,
      render: render,
      clientToGrid: clientToGrid
    };
  }

  NS.createRenderer = createRenderer;
})(window);

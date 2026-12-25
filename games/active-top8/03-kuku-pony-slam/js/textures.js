(function (global) {
  'use strict';

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createRng(seed) {
    var s = seed | 0;
    return function () {
      s = (s * 1664525 + 1013904223) | 0;
      return ((s >>> 8) & 0xffffff) / 16777216;
    };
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

  function bakeCuttingMatTile() {
    var size = 160;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    var rand = createRng(4207);

    ctx.fillStyle = '#263E34';
    ctx.fillRect(0, 0, size, size);

    for (var i = 0; i < 650; i++) {
      var x = rand() * size;
      var y = rand() * size;
      var light = rand() > 0.5;
      ctx.fillStyle = light ? 'rgba(235, 244, 232, 0.035)' : 'rgba(12, 24, 19, 0.06)';
      ctx.fillRect(x, y, 1.5, 1.5);
    }

    ctx.strokeStyle = 'rgba(218, 236, 222, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var g = 20; g < size; g += 20) {
      ctx.moveTo(g + 0.5, 0);
      ctx.lineTo(g + 0.5, size);
      ctx.moveTo(0, g + 0.5);
      ctx.lineTo(size, g + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(225, 242, 228, 0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var m = 0; m < size; m += 80) {
      ctx.moveTo(m + 0.5, 0);
      ctx.lineTo(m + 0.5, size);
      ctx.moveTo(0, m + 0.5);
      ctx.lineTo(size, m + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(242, 232, 200, 0.18)';
    for (var cx = 0; cx < size; cx += 80) {
      for (var cy = 0; cy < size; cy += 80) {
        ctx.beginPath();
        ctx.moveTo(cx - 4, cy + 0.5);
        ctx.lineTo(cx + 5, cy + 0.5);
        ctx.moveTo(cx + 0.5, cy - 4);
        ctx.lineTo(cx + 0.5, cy + 5);
        ctx.stroke();
      }
    }

    ctx.strokeStyle = 'rgba(225, 242, 228, 0.10)';
    ctx.beginPath();
    for (var t = 10; t < size; t += 10) {
      var len = (t % 40 === 0) ? 5 : 2.5;
      ctx.moveTo(0, t + 0.5);
      ctx.lineTo(len, t + 0.5);
      ctx.moveTo(t + 0.5, 0);
      ctx.lineTo(t + 0.5, len);
    }
    ctx.stroke();

    return c;
  }

  function bakeWalnutTile() {
    var w = 48;
    var h = 160;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var rand = createRng(9911);

    var grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#3C2316');
    grad.addColorStop(0.35, '#5C3824');
    grad.addColorStop(0.7, '#4B2D1C');
    grad.addColorStop(1, '#331D12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (var i = 0; i < 42; i++) {
      var gx = rand() * w;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(25, 12, 6, 0.22)' : 'rgba(165, 112, 72, 0.12)';
      ctx.lineWidth = 0.8 + rand() * 1.4;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.bezierCurveTo(
        gx + (rand() - 0.5) * 6, h * 0.33,
        gx + (rand() - 0.5) * 6, h * 0.66,
        gx, h
      );
      ctx.stroke();
    }

    return c;
  }

  function bakeWorkshopWingTile() {
    var w = 220;
    var h = 220;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var rand = createRng(7331);

    ctx.fillStyle = '#1E2E27';
    ctx.fillRect(0, 0, w, h);

    for (var x = 0; x < w; x += 55) {
      ctx.fillStyle = (x % 110 === 0) ? 'rgba(255, 240, 210, 0.025)' : 'rgba(10, 18, 14, 0.08)';
      ctx.fillRect(x, 0, 55, h);
      ctx.strokeStyle = 'rgba(12, 20, 16, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(12, 22, 18, 0.34)';
    for (var px = 27; px < w; px += 55) {
      for (var py = 27; py < h; py += 55) {
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (var i = 0; i < 240; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(240, 225, 195, 0.028)' : 'rgba(8, 14, 11, 0.06)';
      ctx.fillRect(rand() * w, rand() * h, 1.5, 1.5);
    }

    return c;
  }

  function bakeLinenTile() {
    var size = 96;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    var rand = createRng(5123);

    ctx.fillStyle = '#F5EBD6';
    ctx.fillRect(0, 0, size, size);

    ctx.lineWidth = 1;
    for (var i = 0; i < size; i += 4) {
      ctx.strokeStyle = (i % 8 === 0) ? 'rgba(176, 152, 114, 0.14)' : 'rgba(255, 252, 244, 0.25)';
      ctx.beginPath();
      ctx.moveTo(0, i + 0.5);
      ctx.lineTo(size, i + 0.5);
      ctx.moveTo(i + 0.5, 0);
      ctx.lineTo(i + 0.5, size);
      ctx.stroke();
    }

    for (var k = 0; k < 180; k++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(140, 112, 78, 0.08)' : 'rgba(255, 250, 240, 0.12)';
      ctx.fillRect(rand() * size, rand() * size, 2, 1);
    }

    return c;
  }

  function bakeGlowSprite(innerColor, midColor, outerColor) {
    var size = 96;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, innerColor);
    g.addColorStop(0.45, midColor);
    g.addColorStop(1, outerColor);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  // Cached 16x114 silky top HUD anti-glare vignette (soft smooth fade preventing platforms from hard-colliding into 2-row mobile HUD!)
  function bakeTopVignette() {
    var c = makeCanvas(16, 114);
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 114);
    g.addColorStop(0, 'rgba(18, 32, 26, 0.66)');
    g.addColorStop(0.45, 'rgba(20, 35, 29, 0.42)');
    g.addColorStop(0.76, 'rgba(22, 38, 31, 0.16)');
    g.addColorStop(1, 'rgba(22, 38, 31, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 114);
    return c;
  }

  // Pre-baked warm tungsten atelier desk-lamp radial glow (zero per-frame gradient allocation!)
  function bakeDeskLampGlow() {
    var size = 256;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(size * 0.5, size * 0.36, 12, size * 0.5, size * 0.48, size * 0.52);
    g.addColorStop(0, 'rgba(255, 228, 168, 0.16)');
    g.addColorStop(0.52, 'rgba(255, 214, 138, 0.055)');
    g.addColorStop(1, 'rgba(10, 18, 14, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  // Pre-baked soft diagonal atelier window light beams (zero per-frame gradient allocation!)
  function bakeWindowBeamSprite() {
    var size = 256;
    var c = makeCanvas(size, size);
    var ctx = c.getContext('2d');
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.rotate(-0.46);

    var beams = [
      { x: -64, w: 62, a: 0.42 },
      { x: 26, w: 46, a: 0.30 }
    ];
    for (var i = 0; i < beams.length; i++) {
      var b = beams[i];
      var g = ctx.createLinearGradient(b.x, -size * 0.7, b.x + b.w, -size * 0.7);
      g.addColorStop(0, 'rgba(255, 246, 214, 0)');
      g.addColorStop(0.5, 'rgba(255, 246, 214, ' + b.a + ')');
      g.addColorStop(1, 'rgba(255, 246, 214, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x, -size * 0.75, b.w, size * 1.5);
    }
    ctx.restore();
    return c;
  }

  // Exact right-shelf 6-swatch layout constants (shared by baker & desktop pointer hit-test!)
  var RIGHT_SWATCH_GRID = { x0: 24, y0: 40, dx: 84, dy: 64, w: 74, h: 54 };

  // Exact left-shelf bottom craft tray interactive hit-zones ("笑!" stamp, lacquer inkpad & "划粉" tailor chalk!)
  var LEFT_TRAY_ZONES = {
    inkpad: { x: 42, y: 458, w: 68, h: 68, cx: 76, cy: 492 },
    stamp:  { x: 130, y: 464, w: 62, h: 52, cx: 161, cy: 490 },
    chalk:  { x: 206, y: 458, w: 58, h: 56, cx: 236, cy: 492 }
  };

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

  function bakeShaftStrip(cuttingMat, walnut, goldTrim) {
    var w = 420;
    var h = 160;
    var wallPad = 14;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');

    for (var tx = 0; tx < w; tx += cuttingMat.width) {
      ctx.drawImage(cuttingMat, tx, 0);
    }

    // Recessed inner walnut shaft shadows (gives tangible sunken cutting-mat depth!)
    var lSh = ctx.createLinearGradient(wallPad, 0, wallPad + 16, 0);
    lSh.addColorStop(0, 'rgba(8, 16, 12, 0.38)');
    lSh.addColorStop(0.45, 'rgba(8, 16, 12, 0.12)');
    lSh.addColorStop(1, 'rgba(8, 16, 12, 0)');
    ctx.fillStyle = lSh;
    ctx.fillRect(wallPad, 0, 16, h);

    var rSh = ctx.createLinearGradient(w - wallPad, 0, w - wallPad - 16, 0);
    rSh.addColorStop(0, 'rgba(8, 16, 12, 0.38)');
    rSh.addColorStop(0.45, 'rgba(8, 16, 12, 0.12)');
    rSh.addColorStop(1, 'rgba(8, 16, 12, 0)');
    ctx.fillStyle = rSh;
    ctx.fillRect(w - wallPad - 16, 0, 16, h);

    // Left & right rich walnut framing walls
    ctx.drawImage(walnut, 0, 0, wallPad, h, 0, 0, wallPad, h);
    ctx.drawImage(walnut, 0, 0, wallPad, h, w - wallPad, 0, wallPad, h);

    // Subtle warm walnut bevel highlight
    ctx.fillStyle = 'rgba(218, 168, 118, 0.14)';
    ctx.fillRect(1, 0, 1.5, h);
    ctx.fillRect(w - 2.5, 0, 1.5, h);

    // Brass (or luminous gold_edge) inner guide strips + crisp specular edge
    ctx.fillStyle = goldTrim ? '#FFD166' : '#C99A42';
    ctx.fillRect(wallPad - 3, 0, 3, h);
    ctx.fillRect(w - wallPad, 0, 3, h);

    ctx.fillStyle = goldTrim ? 'rgba(255, 250, 224, 0.58)' : 'rgba(255, 240, 194, 0.35)';
    ctx.fillRect(wallPad - 2, 0, 1, h);
    ctx.fillRect(w - wallPad + 1, 0, 1, h);

    // 3D Gleaming Brass Wall Rivets along both walnut rails
    for (var ry = 40; ry < h; ry += 80) {
      var rxs = [5.5, w - 5.5];
      for (var ri = 0; ri < 2; ri++) {
        var rx = rxs[ri];
        ctx.fillStyle = 'rgba(14, 8, 5, 0.45)';
        ctx.beginPath();
        ctx.arc(rx + 0.7, ry + 1.0, 2.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = goldTrim ? '#FFE58F' : '#DDA83B';
        ctx.beginPath();
        ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Tiny brass dome specular glint
        ctx.fillStyle = '#FFF9DF';
        ctx.beginPath();
        ctx.arc(rx - 0.9, ry - 0.9, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pre-baked ivory measurement ticks extending cleanly inward onto the cutting mat
    ctx.strokeStyle = 'rgba(250, 240, 220, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (var ty = 0; ty < h; ty += 20) {
      var longT = (ty % 80 === 0);
      var tl = longT ? 7 : 4;
      ctx.moveTo(wallPad, ty + 0.5);
      ctx.lineTo(wallPad + tl, ty + 0.5);
      ctx.moveTo(w - wallPad, ty + 0.5);
      ctx.lineTo(w - wallPad - tl, ty + 0.5);
    }
    ctx.stroke();

    return c;
  }

  // Helper: walnut wooden plaque frame for desktop 1280x720 side panels
  function drawWalnutPlaque(ctx, x, y, w, h, title) {
    ctx.save();
    // Soft deep drop shadow
    ctx.fillStyle = 'rgba(8, 15, 12, 0.46)';
    drawRoundedRect(ctx, x + 4, y + 5, w, h, 8);
    ctx.fill();

    // Rich walnut board with subtle horizontal grain
    var grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#533320');
    grad.addColorStop(0.5, '#402518');
    grad.addColorStop(1, '#2F1B11');
    ctx.fillStyle = grad;
    drawRoundedRect(ctx, x, y, w, h, 8);
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 7);
    ctx.clip();
    ctx.strokeStyle = 'rgba(182, 126, 82, 0.09)';
    ctx.lineWidth = 1;
    for (var gy = y + 12; gy < y + h - 8; gy += 16) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.quadraticCurveTo(x + w * 0.5, gy + ((gy % 32 === 0) ? 2.5 : -2.5), x + w, gy);
      ctx.stroke();
    }
    ctx.restore();

    // Inner routed brass hairline trim
    ctx.strokeStyle = 'rgba(226, 180, 78, 0.24)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x + 4, y + 4, w - 8, h - 8, 5);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#1E110B';
    drawRoundedRect(ctx, x, y, w, h, 8);
    ctx.stroke();

    // 3D specular brass corner rivets
    var rPts = [[x + 10, y + 10], [x + w - 10, y + 10], [x + 10, y + h - 10], [x + w - 10, y + h - 10]];
    for (var i = 0; i < rPts.length; i++) {
      var rx = rPts[i][0];
      var ry = rPts[i][1];
      ctx.fillStyle = '#E2B44E';
      ctx.beginPath();
      ctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1E110B';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFF8DC';
      ctx.beginPath();
      ctx.arc(rx - 0.8, ry - 0.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Header vintage brass nameplate
    if (title) {
      var plateGrad = ctx.createLinearGradient(x, y + 9, x, y + 31);
      plateGrad.addColorStop(0, '#F5E3B8');
      plateGrad.addColorStop(1, '#DFC388');
      ctx.fillStyle = plateGrad;
      drawRoundedRect(ctx, x + 22, y + 9, w - 44, 22, 4);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#241612';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, x + w * 0.5, y + 20.5);
    }
    ctx.restore();
  }

  // Pre-baked Left 1280x720 Workshop Shelf (8-Patch Walnut Board + Yarn Spools + Interactive Inkpad, "笑!" Stamp & Chalk)
  function bakeLeftShelfBoard(ownedPatches) {
    var w = 296;
    var h = 556;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var owned = ownedPatches || {};

    // 1. Top Plaque: Walnut 8-Patch Display Board (2 cols x 4 rows, high-contrast locked typography!)
    drawWalnutPlaque(ctx, 10, 6, 276, 256, '胡桃木八件改件陈列板');

    var patchMeta = [
      { id: 'gold_edge',     icon: '金', name: '金丝弹边', sub: '撞壁不泄速' },
      { id: 'anti_slip',     icon: '锚', name: '防滑回针', sub: '抗滑抗跷板' },
      { id: 'wide_bull',     icon: '心', name: '加宽红心', sub: '吸纳绣线团' },
      { id: 'thick_cushion', icon: '枕', name: '加厚棉垫', sub: '上限3枕+30%' },
      { id: 'magic_needle',  icon: '针', name: '回弹神针', sub: '慢镜420ms' },
      { id: 'golden_needle', icon: '穿', name: '金针引线', sub: '穿心爆分×2' },
      { id: 'fluff_bounce',  icon: '云', name: '云棉保底', sub: '擦边高弹+60' },
      { id: 'double_stitch', icon: '绣', name: '双线绣花', sub: '狂潮抛金线' }
    ];

    for (var i = 0; i < patchMeta.length; i++) {
      var pm = patchMeta[i];
      var col = i % 2;
      var row = Math.floor(i / 2);
      var bx = 22 + col * 128;
      var by = 40 + row * 52;
      var bw = 122;
      var bh = 45;
      var hasIt = !!owned[pm.id];

      ctx.fillStyle = hasIt ? '#FAF0DC' : 'rgba(42, 26, 17, 0.88)';
      drawRoundedRect(ctx, bx, by, bw, bh, 5);
      ctx.fill();
      ctx.lineWidth = hasIt ? 2 : 1.3;
      ctx.strokeStyle = hasIt ? '#FFD166' : 'rgba(235, 194, 102, 0.56)';
      ctx.stroke();

      // Badge circle
      ctx.fillStyle = hasIt ? '#D83A2E' : 'rgba(176, 126, 74, 0.65)';
      ctx.beginPath();
      ctx.arc(bx + 19, by + 22.5, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = hasIt ? '#FFF9EE' : '#FFF4DC';
      ctx.font = '900 11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pm.icon, bx + 19, by + 23);

      ctx.textAlign = 'left';
      ctx.fillStyle = hasIt ? '#241612' : '#F7E9CE';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(pm.name, bx + 36, by + 16.5);

      ctx.fillStyle = hasIt ? '#7A4A2E' : '#E8C67B';
      ctx.font = '700 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(hasIt ? '已缝装' : pm.sub, bx + 36, by + 31.5);
    }

    // 2. Middle Rack: Layered Colorful Embroidery Yarn Spools
    drawWalnutPlaque(ctx, 10, 270, 276, 132, '手工绕线轴陈列架');
    // Wooden horizontal dowel bar
    ctx.fillStyle = '#8B5936';
    ctx.fillRect(24, 360, 248, 8);
    ctx.strokeStyle = '#1E110B';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(24, 360, 248, 8);

    var spoolCols = [
      { body: '#D83A2E', hi: '#F48A7E' },
      { body: '#F2C55C', hi: '#FFF2B8' },
      { body: '#378E6C', hi: '#82D1AF' },
      { body: '#C4CCF8', hi: '#FFFFFF' },
      { body: '#E3662A', hi: '#FFB182' }
    ];
    for (var s = 0; s < spoolCols.length; s++) {
      var sx = 34 + s * 48;
      var sy = 310;
      // Top & bottom birch spool rims
      ctx.fillStyle = '#B88351';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.6;
      drawRoundedRect(ctx, sx, sy, 34, 7, 2);
      ctx.fill();
      ctx.stroke();
      drawRoundedRect(ctx, sx, sy + 43, 34, 7, 2);
      ctx.fill();
      ctx.stroke();

      // Wound yarn barrel
      ctx.fillStyle = spoolCols[s].body;
      ctx.fillRect(sx + 4, sy + 7, 26, 36);
      ctx.strokeRect(sx + 4, sy + 7, 26, 36);

      // Yarn winding grooves
      ctx.strokeStyle = spoolCols[s].hi;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var ly = sy + 12; ly <= sy + 39; ly += 6) {
        ctx.moveTo(sx + 6, ly);
        ctx.lineTo(sx + 28, ly - 1.5);
      }
      ctx.stroke();
    }

    // 3. Bottom Craft Tray: Interactive Vermilion Ink Pad + Clickable "笑!" Wooden Stamp + Clickable "划粉" Chalk!
    drawWalnutPlaque(ctx, 10, 410, 276, 140, '质检印泥与划粉 · 点点看');

    // Round lacquer ink box
    ctx.fillStyle = '#6E1813';
    ctx.beginPath();
    ctx.arc(76, 492, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    ctx.fillStyle = '#D83A2E';
    ctx.beginPath();
    ctx.arc(76, 492, 23.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 224, 198, 0.30)';
    ctx.beginPath();
    ctx.ellipse(68, 484, 8.5, 4.8, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Carved wooden "笑!" stamp block (clickable easter egg!)
    ctx.fillStyle = 'rgba(12, 8, 5, 0.38)';
    drawRoundedRect(ctx, 137, 471, 54, 44, 5);
    ctx.fill();
    ctx.fillStyle = '#B87E4B';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, 134, 468, 54, 44, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D83A2E';
    drawRoundedRect(ctx, 141, 475, 40, 30, 3);
    ctx.fill();
    ctx.fillStyle = '#FFF9EE';
    ctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('笑!', 161, 491);

    // Triangular cream "划粉" tailor chalk (clickable easter egg!)
    ctx.fillStyle = 'rgba(12, 8, 5, 0.34)';
    ctx.beginPath();
    ctx.moveTo(215, 513);
    ctx.lineTo(263, 513);
    ctx.lineTo(241, 463);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FAF0DC';
    ctx.beginPath();
    ctx.moveTo(212, 510);
    ctx.lineTo(260, 510);
    ctx.lineTo(238, 460);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#5C4438';
    ctx.font = '800 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('划粉', 236, 499);

    return c;
  }

  // Pre-baked Right 1280x720 Workshop Shelf (STRICTLY drawn at y >= 82px to clear top-right 116x56 capsule!)
  function bakeRightShelfBoard(skins, unlockedSkins, activeSkinId) {
    var w = 296;
    var h = 556;
    var c = makeCanvas(w, h);
    var ctx = c.getContext('2d');
    var list = skins || [];
    var unlocked = unlockedSkins || ['vermilion'];

    // 1. Top Plaque: 6-Color Felt Swatch Board (clickable on desktop!)
    drawWalnutPlaque(ctx, 10, 4, 276, 174, '六色毛毡样板 · 点击换装');

    for (var i = 0; i < Math.min(6, list.length); i++) {
      var sk = list[i];
      var col = i % 3;
      var row = Math.floor(i / 3);
      var sx = RIGHT_SWATCH_GRID.x0 + col * RIGHT_SWATCH_GRID.dx;
      var sy = RIGHT_SWATCH_GRID.y0 + row * RIGHT_SWATCH_GRID.dy;
      var isUnlocked = unlocked.indexOf(sk.id) !== -1;
      var isActive = sk.id === activeSkinId;
      drawRightSwatchCard(ctx, sk, sx, sy, isUnlocked, isActive);
    }

    // 2. Middle Plaque: Pincushion & Brass Thimble + Live Altitude Tape Frame
    drawWalnutPlaque(ctx, 10, 190, 276, 196, '针插顶针与高度尺');

    // Left side: Quilted tomato pincushion + pins + brass thimble
    var px = 86;
    var py = 278;
    ctx.fillStyle = '#D83A2E';
    ctx.beginPath();
    ctx.ellipse(px, py, 38, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    // Cushion quilted rib lines
    ctx.strokeStyle = 'rgba(92, 20, 14, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(px, py, 20, 27, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Pearl-headed pins poking out
    var pins = [
      { x0: px - 22, y0: py - 14, x1: px - 42, y1: py - 34, col: '#FFF6E0' },
      { x0: px + 4, y0: py - 22, x1: px + 10, y1: py - 46, col: '#FFD166' },
      { x0: px + 24, y0: py - 12, x1: px + 44, y1: py - 30, col: '#5BC0EB' }
    ];
    for (var pi = 0; pi < pins.length; pi++) {
      var pin = pins[pi];
      ctx.strokeStyle = '#DCE3E8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pin.x0, pin.y0);
      ctx.lineTo(pin.x1, pin.y1);
      ctx.stroke();
      ctx.fillStyle = pin.col;
      ctx.beginPath();
      ctx.arc(pin.x1, pin.y1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Dimpled Brass Thimble resting below pincushion
    var tx = 86;
    var ty = 342;
    ctx.fillStyle = '#E2B44E';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tx - 16, ty + 16);
    ctx.lineTo(tx - 12, ty - 14);
    ctx.quadraticCurveTo(tx, ty - 22, tx + 12, ty - 14);
    ctx.lineTo(tx + 16, ty + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9C6D1A';
    for (var dr = 0; dr < 3; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        ctx.beginPath();
        ctx.arc(tx + dc * 6, ty - 5 + dr * 7, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Right side: Vertical Tailor Cloth Measuring Tape Base (y = 228..370)
    var tapeX = 186;
    var tapeY = 228;
    var tapeW = 46;
    var tapeH = 142;
    ctx.fillStyle = '#F6DF96';
    ctx.fillRect(tapeX, tapeY, tapeW, tapeH);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#241612';
    ctx.strokeRect(tapeX, tapeY, tapeW, tapeH);

    // Tape tick graduations (0F -> 75F scale)
    ctx.strokeStyle = '#241612';
    ctx.fillStyle = '#241612';
    ctx.font = '800 9px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var marks = [0, 12, 24, 42, 60, 75];
    for (var mi = 0; mi < marks.length; mi++) {
      var mf = marks[mi];
      var my = tapeY + tapeH - 8 - (mf / 75) * (tapeH - 16);
      ctx.lineWidth = (mf % 12 === 0) ? 1.6 : 1.0;
      ctx.beginPath();
      ctx.moveTo(tapeX, my);
      ctx.lineTo(tapeX + 12, my);
      ctx.stroke();
      ctx.fillText(mf + 'F', tapeX + tapeW - 4, my);
    }

    // 3. Bottom Plaque: Minimalist Desktop Keyboard & Mouse Reference Card
    drawWalnutPlaque(ctx, 10, 398, 276, 150, '键鼠操作速览卡');
    ctx.fillStyle = '#FAF0DC';
    drawRoundedRect(ctx, 22, 434, 252, 102, 5);
    ctx.fill();
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    var tips = [
      { k: '鼠标反拉', v: '拖出粉笔抛物线，退回圆心取消' },
      { k: 'A/D + 空格', v: '调准方向按住蓄力，松手弹飞' },
      { k: '空中点/按', v: '点砸把嘴翻笑，按住触底慢镜选向' },
      { k: '松手轻落', v: '×3 轻落入账，缝补 +1 层软棉枕' }
    ];
    ctx.textBaseline = 'middle';
    for (var ti = 0; ti < tips.length; ti++) {
      var ty2 = 450 + ti * 23;
      ctx.fillStyle = '#D83A2E';
      drawRoundedRect(ctx, 30, ty2 - 8, 66, 16, 3);
      ctx.fill();
      ctx.fillStyle = '#FFF9EE';
      ctx.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tips[ti].k, 63, ty2 + 0.5);

      ctx.fillStyle = '#241612';
      ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(tips[ti].v, 102, ty2 + 0.5);
    }

    return c;
  }

  function KukuTextures() {
    this.cuttingMat = bakeCuttingMatTile();
    this.walnut = bakeWalnutTile();
    this.shaftStrip = bakeShaftStrip(this.cuttingMat, this.walnut, false);
    this.shaftStripGold = bakeShaftStrip(this.cuttingMat, this.walnut, true);
    this.workshopWing = bakeWorkshopWingTile();
    this.linen = bakeLinenTile();
    this.topVignette = bakeTopVignette();
    this.deskLampGlow = bakeDeskLampGlow();
    this.windowBeam = bakeWindowBeamSprite();

    // 1:1 physical-pixel pre-scaled shaft strip cache (zero per-frame bilinear rescale on DPR=2!)
    this._scaledStripCanvas = null;
    this._scaledStripGoldCanvas = null;
    this._scaledStripKey = '';

    // 1:1 physical-pixel desktop wing backdrop cache (eliminates 3x wing overdraw on 1280x720!)
    this._leftWingCache = null;
    this._rightWingCache = null;
    this._wingCacheKey = '';
    this._wingLayout = null;
    this._leftShelfVer = 1;
    this._rightShelfVer = 1;

    this.goldGlow = bakeGlowSprite(
      'rgba(255, 226, 128, 0.72)',
      'rgba(242, 184, 62, 0.26)',
      'rgba(242, 184, 62, 0)'
    );
    this.crimsonGlow = bakeGlowSprite(
      'rgba(255, 116, 94, 0.65)',
      'rgba(216, 58, 46, 0.22)',
      'rgba(216, 58, 46, 0)'
    );
    this.steamGlow = bakeGlowSprite(
      'rgba(255, 252, 245, 0.85)',
      'rgba(232, 242, 248, 0.35)',
      'rgba(232, 242, 248, 0)'
    );

    this.leftShelfBoard = bakeLeftShelfBoard({});
    this.rightShelfBoard = bakeRightShelfBoard(
      global.KukuStorage ? global.KukuStorage.FELT_SKINS : [],
      ['vermilion'],
      'vermilion'
    );

    this._matPattern = null;
    this._wingPattern = null;
    this._walnutPattern = null;
    this._linenPattern = null;
    this._patternCtx = null;
  }

  KukuTextures.prototype.getScaledShaftStrip = function (scale, dpr, isGold) {
    var pw = Math.max(1, Math.round(420 * scale * dpr));
    var ph = Math.max(1, Math.round(160 * scale * dpr));
    var key = pw + 'x' + ph;
    if (this._scaledStripKey !== key || !this._scaledStripCanvas) {
      this._scaledStripKey = key;
      this._scaledStripCanvas = makeCanvas(pw, ph);
      var c1 = this._scaledStripCanvas.getContext('2d');
      c1.drawImage(this.shaftStrip, 0, 0, pw, ph);

      this._scaledStripGoldCanvas = makeCanvas(pw, ph);
      var c2 = this._scaledStripGoldCanvas.getContext('2d');
      c2.drawImage(this.shaftStripGold, 0, 0, pw, ph);
    }
    return isGold ? this._scaledStripGoldCanvas : this._scaledStripCanvas;
  };

  KukuTextures.prototype.refreshLeftShelf = function (ownedPatches) {
    this.leftShelfBoard = bakeLeftShelfBoard(ownedPatches);
    this._leftShelfVer += 1;
  };

  KukuTextures.prototype.refreshRightShelf = function (skins, unlockedSkins, activeSkinId) {
    this.rightShelfBoard = bakeRightShelfBoard(skins, unlockedSkins, activeSkinId);
    this._rightShelfVer += 1;
  };

  // Pre-baked 1:1 physical-pixel side wing backdrop + shelves for 1280x720 desktop & 768x1024 tablet!
  KukuTextures.prototype.getDesktopWingCaches = function (cssW, cssH, offsetX, dpr) {
    var leftEnd = Math.ceil(offsetX) + 2;
    var rightStart = Math.max(0, Math.floor(cssW - offsetX) - 2);
    var rightW = Math.max(1, Math.ceil(cssW - rightStart));
    var key = leftEnd + '|' + rightStart + '|' + Math.round(cssH) + '|' + dpr + '|' + this._leftShelfVer + '|' + this._rightShelfVer;

    if (this._wingCacheKey === key && this._leftWingCache && this._rightWingCache) {
      return this._wingLayout;
    }

    this._wingCacheKey = key;
    var physLW = Math.max(1, Math.round(leftEnd * dpr));
    var physRW = Math.max(1, Math.round(rightW * dpr));
    var physH = Math.max(1, Math.round(cssH * dpr));

    this._leftWingCache = makeCanvas(physLW, physH);
    this._rightWingCache = makeCanvas(physRW, physH);

    var lCtx = this._leftWingCache.getContext('2d');
    var rCtx = this._rightWingCache.getContext('2d');
    lCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var wingImg = this.workshopWing;
    var ww = wingImg.width;
    var wh = wingImg.height;
    for (var wy = 0; wy < cssH; wy += wh) {
      for (var lx = 0; lx < leftEnd; lx += ww) {
        lCtx.drawImage(wingImg, lx, wy);
      }
      for (var rx = 0; rx < rightW; rx += ww) {
        rCtx.drawImage(wingImg, rx, wy);
      }
    }

    // Warm atelier desk-lamp radial cone (baked ONCE, zero per-frame alpha overdraw!)
    if (this.deskLampGlow) {
      var lampW = Math.max(leftEnd * 1.15, 280);
      var lampH = Math.max(cssH * 0.72, 360);
      lCtx.drawImage(this.deskLampGlow, leftEnd * 0.5 - lampW * 0.5, -20, lampW, lampH);
      rCtx.drawImage(this.deskLampGlow, rightW * 0.5 - lampW * 0.5, -20, lampW, lampH);
    }

    // Recessed outer walnut shaft framing shadows
    lCtx.fillStyle = 'rgba(8, 15, 12, 0.44)';
    lCtx.fillRect(Math.max(0, leftEnd - 5), 0, 5, cssH);
    rCtx.fillStyle = 'rgba(8, 15, 12, 0.44)';
    rCtx.fillRect(0, 0, 5, cssH);

    var showDesktopShelves = offsetX >= 180 && cssH >= 460;
    var leftShelfRect = { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 };
    var rightShelfRect = { visible: false, x: 0, y: 0, w: 0, h: 0, scale: 1 };

    if (showDesktopShelves) {
      var boardW = this.leftShelfBoard.width;
      var boardH = this.leftShelfBoard.height;
      var availW = offsetX - 24;
      var availH = cssH - 102; // Strictly clears top >= 82px (capsule!) & bottom safe area
      var fitScale = Math.min(1, availW / boardW, availH / boardH);
      var drawW = Math.round(boardW * fitScale);
      var drawH = Math.round(boardH * fitScale);

      var leftBoardX = Math.round((offsetX - drawW) * 0.5);
      var leftBoardY = Math.round(Math.max(82, 82 + (availH - drawH) * 0.5));
      lCtx.drawImage(this.leftShelfBoard, leftBoardX, leftBoardY, drawW, drawH);

      leftShelfRect = {
        visible: true,
        x: leftBoardX,
        y: leftBoardY,
        w: drawW,
        h: drawH,
        scale: fitScale
      };

      var rightBoardGlobalX = Math.round((cssW - offsetX) + (offsetX - drawW) * 0.5);
      var rightBoardLocalX = rightBoardGlobalX - rightStart;
      var rightBoardY = Math.round(Math.max(82, 82 + (availH - drawH) * 0.5));
      rCtx.drawImage(this.rightShelfBoard, rightBoardLocalX, rightBoardY, drawW, drawH);

      rightShelfRect = {
        visible: true,
        x: rightBoardGlobalX,
        y: rightBoardY,
        w: drawW,
        h: drawH,
        scale: fitScale
      };
    }

    this._wingLayout = {
      leftCanvas: this._leftWingCache,
      rightCanvas: this._rightWingCache,
      rightStartPhys: Math.round(rightStart * dpr),
      showDesktopShelves: showDesktopShelves,
      leftShelf: leftShelfRect,
      rightShelf: rightShelfRect
    };
    return this._wingLayout;
  };

  KukuTextures.RIGHT_SWATCH_GRID = RIGHT_SWATCH_GRID;
  KukuTextures.LEFT_TRAY_ZONES = LEFT_TRAY_ZONES;
  KukuTextures.drawRightSwatchCard = drawRightSwatchCard;

  KukuTextures.prototype.ensurePatterns = function (ctx) {
    if (this._patternCtx === ctx && this._matPattern) return;
    this._patternCtx = ctx;
    this._matPattern = ctx.createPattern(this.cuttingMat, 'repeat');
    this._wingPattern = ctx.createPattern(this.workshopWing, 'repeat');
    this._walnutPattern = ctx.createPattern(this.walnut, 'repeat');
    this._linenPattern = ctx.createPattern(this.linen, 'repeat');
  };

  global.KukuTextures = KukuTextures;
})(window);

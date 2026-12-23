(function (global) {
  'use strict';

  function createOffscreen(w, h, opaque) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    if (opaque) c._opaque = true;
    return c;
  }

  // 确定性伪随机（保证每次 resize 烘焙肌理连贯、不闪烁）
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function AssetBaker() {
    this.dpr = 1;
    this.bgCanvas = null;
    this.grillBaseCanvas = null;
    this.grillWireCanvas = null;
    this.grillSize = 0;

    this.dishSprites = {};
    this.fanSprite = null;
    this.bellSprite = null;
    this.bakeStamps = [];

    this.emberGlow = null;
    this.crimsonGlow = null;
    this.lanternGlow = null;
    this.sunBeamSprite = null;
    this.steamPuff = null;
    this.sparkleSprite = null;
    this.shadowOval = null;
    this.emberRimBounce = null;
    this.mochiVolumeShade = null;
    this.resultPlateCanvas = null;

    this._staticBaked = false;
  }

  AssetBaker.prototype.ensureStaticSprites = function () {
    if (this._staticBaked) return;
    this._staticBaked = true;
    this._bakeCaramelStamps();
    this._bakeGlowSprites();
    this._bakeDishSprites();
    this._bakeFanSprite();
    this._bakeBellSprite();
    this._bakeResultPlate();
  };

  AssetBaker.prototype.bakeForViewport = function (cssW, cssH, devW, devH, dpr, grillX, grillY, grillRadius) {
    this.ensureStaticSprites();
    this.dpr = Math.min(dpr || 1, 2);
    var targetGrillSize = Math.round(grillRadius * 2.55);
    if (!this.grillBaseCanvas || Math.abs(targetGrillSize - this.grillSize) > 6) {
      this.grillSize = targetGrillSize;
      this._bakeShichirinGrill(targetGrillSize, this.dpr);
    }
    this._bakeHinokiBg(cssW, cssH, devW, devH, grillX, grillY, grillRadius);
  };

  // 1. 温润桧木年轮 + 宣纸纤维 + 午后斜阳光束 + 静态粗陶七轮炉座一次性离线合入不透明 bgCanvas（1:1 设备像素直拷）
  AssetBaker.prototype._bakeHinokiBg = function (w, h, devW, devH, grillX, grillY, grillRadius) {
    var c = createOffscreen(devW, devH, true);
    var ctx = c.getContext('2d', { alpha: false });
    var sx = devW / Math.max(1, w);
    var sy = devH / Math.max(1, h);
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    var rnd = mulberry32(20260518);

    // 桧木底色渐变
    var grad = ctx.createLinearGradient(0, 0, w * 0.25, h);
    grad.addColorStop(0, '#E8CFA7');
    grad.addColorStop(0.45, '#DFC194');
    grad.addColorStop(1, '#CCA674');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 木板拼缝（横向或竖向微缝）
    var plankH = Math.max(95, Math.round(h / 6));
    for (var py = plankH; py < h; py += plankH) {
      ctx.fillStyle = 'rgba(116, 78, 42, 0.14)';
      ctx.fillRect(0, py, w, 1.5);
      ctx.fillStyle = 'rgba(255, 245, 224, 0.22)';
      ctx.fillRect(0, py + 1.5, w, 1);
    }

    // 桧木柔波年轮纹理
    ctx.lineCap = 'round';
    for (var i = 0; i < 64; i++) {
      var baseY = (i / 64) * h + (rnd() - 0.5) * 14;
      var amp = 3 + rnd() * 7;
      var freq = 0.004 + rnd() * 0.005;
      var phase = rnd() * Math.PI * 2;
      ctx.beginPath();
      for (var x = 0; x <= w; x += 28) {
        var wy = baseY + Math.sin(x * freq + phase) * amp;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = rnd() > 0.35
        ? 'rgba(145, 98, 52, ' + (0.04 + rnd() * 0.055).toFixed(3) + ')'
        : 'rgba(255, 244, 218, ' + (0.05 + rnd() * 0.04).toFixed(3) + ')';
      ctx.lineWidth = 0.9 + rnd() * 1.4;
      ctx.stroke();
    }

    // 2 个微淡木节疤
    for (var k = 0; k < 2; k++) {
      var kx = (k === 0 ? 0.16 : 0.84) * w + (rnd() - 0.5) * 30;
      var ky = (k === 0 ? 0.22 : 0.72) * h + (rnd() - 0.5) * 30;
      for (var ring = 1; ring <= 4; ring++) {
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 10, ring * 4.2, 0.12, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(128, 84, 42, ' + (0.09 - ring * 0.015).toFixed(3) + ')';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    // 宣纸微纤维短划（2-5px，去塑料感）
    var fiberCount = Math.min(340, Math.round((w * h) / 1400));
    for (var f = 0; f < fiberCount; f++) {
      var fx = rnd() * w;
      var fy = rnd() * h;
      var flen = 2 + rnd() * 4.5;
      var fang = rnd() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(fang) * flen, fy + Math.sin(fang) * flen);
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255, 250, 238, 0.18)' : 'rgba(130, 88, 48, 0.08)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // 四角温润木桌晕边（绝不暗黑，暖褐烘托中心炭炉）
    var vig = ctx.createRadialGradient(w * 0.5, h * 0.45, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(255, 248, 232, 0.08)');
    vig.addColorStop(0.65, 'rgba(130, 84, 42, 0.05)');
    vig.addColorStop(1, 'rgba(84, 50, 24, 0.24)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 顶部细和纸窗框木檐装饰（极细不挡 HUD）
    ctx.fillStyle = 'rgba(104, 68, 38, 0.14)';
    ctx.fillRect(0, 0, w, 4);

    // 午后和纸格窗斜阳光束直接合入离线底图（横跨全画幅，彻底消除 1280x720 接缝与移动端每帧大面积叠绘开销）
    var span = Math.max(w, h) * 1.25;
    var sunG = ctx.createLinearGradient(0, 0, w * 0.92, h * 0.88);
    sunG.addColorStop(0, 'rgba(255, 248, 220, 0.22)');
    sunG.addColorStop(0.52, 'rgba(255, 242, 202, 0.10)');
    sunG.addColorStop(1, 'rgba(255, 238, 192, 0)');
    ctx.fillStyle = sunG;

    var band1 = w * 0.24;
    var band2 = w * 0.18;
    ctx.beginPath();
    ctx.moveTo(-w * 0.04, 0);
    ctx.lineTo(w * 0.24, 0);
    ctx.lineTo(w * 0.24 + span * 0.72, span * 0.72);
    ctx.lineTo(-w * 0.04 + span * 0.72, span * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.34, 0);
    ctx.lineTo(w * 0.34 + band1, 0);
    ctx.lineTo(w * 0.34 + band1 + span * 0.72, span * 0.72);
    ctx.lineTo(w * 0.34 + span * 0.72, span * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.68, 0);
    ctx.lineTo(w * 0.68 + band2, 0);
    ctx.lineTo(w * 0.68 + band2 + span * 0.72, span * 0.72);
    ctx.lineTo(w * 0.68 + span * 0.72, span * 0.72);
    ctx.closePath();
    ctx.fill();

    // 将静态粗陶七轮炭炉底座直接合入离线 bgCanvas，省去主循环每帧 34 万像素叠绘！
    if (this.grillBaseCanvas && grillRadius > 0) {
      var gSize = grillRadius * 2.55;
      ctx.drawImage(this.grillBaseCanvas, grillX - gSize * 0.5, grillY - gSize * 0.5, gSize, gSize);
    }

    this.bgCanvas = c;
  };

  // 2. 手绘感粗陶七轮炭炉 + 独立双层铁丝烤网
  AssetBaker.prototype._bakeShichirinGrill = function (size, dpr) {
    var half = size * 0.5;
    var outerR = size * 0.445;
    var innerR = size * 0.365;
    var rnd = mulberry32(99017);

    // A. 粗陶炉体与炭膛底座
    var base = createOffscreen(size * dpr, size * dpr);
    var ctx = base.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 桌面接地暖柔投影
    var sh = ctx.createRadialGradient(half + 4, half + 10, outerR * 0.65, half + 4, half + 10, outerR * 1.12);
    sh.addColorStop(0, 'rgba(58, 36, 20, 0.44)');
    sh.addColorStop(0.75, 'rgba(58, 36, 20, 0.18)');
    sh.addColorStop(1, 'rgba(58, 36, 20, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(half + 4, half + 10, outerR * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // 左右陶耳提手
    ctx.save();
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(half + side * (outerR - 6) - (side < 0 ? 14 : 0), half - 18, 14, 36, 6)
        : ctx.rect(half + side * (outerR - 6) - (side < 0 ? 14 : 0), half - 18, 14, 36);
      ctx.fillStyle = '#B89B7A';
      ctx.fill();
      ctx.strokeStyle = '#533B28';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    // 粗陶七轮外壁（带手工拉坯暖陶色梯度）
    var bodyGrad = ctx.createRadialGradient(half - outerR * 0.25, half - outerR * 0.28, outerR * 0.15, half, half, outerR);
    bodyGrad.addColorStop(0, '#E3D1B8');
    bodyGrad.addColorStop(0.68, '#C8B091');
    bodyGrad.addColorStop(0.92, '#9E8264');
    bodyGrad.addColorStop(1, '#755A41');
    ctx.beginPath();
    ctx.arc(half, half, outerR, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#4A3525';
    ctx.stroke();

    // 粗陶拉坯同心微纹 + 窑变矿石麻点
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, outerR - 2, 0, Math.PI * 2);
    ctx.clip();
    for (var rr = innerR + 6; rr < outerR - 3; rr += 5) {
      ctx.beginPath();
      ctx.arc(half, half, rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(92, 66, 44, 0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    for (var sp = 0; sp < 140; sp++) {
      var ang = rnd() * Math.PI * 2;
      var rad = innerR + 3 + rnd() * (outerR - innerR - 6);
      ctx.fillStyle = rnd() > 0.45 ? 'rgba(72, 48, 30, 0.24)' : 'rgba(255, 248, 234, 0.28)';
      ctx.fillRect(half + Math.cos(ang) * rad, half + Math.sin(ang) * rad, 1.8, 1.8);
    }
    ctx.restore();

    // 内口铸铁包边环
    ctx.beginPath();
    ctx.arc(half, half, innerR + 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#4B3E36';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, innerR + 6.5, Math.PI * 1.05, Math.PI * 1.82);
    ctx.strokeStyle = 'rgba(255, 240, 215, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 深邃备长炭灰膛底
    var pitGrad = ctx.createRadialGradient(half, half, innerR * 0.1, half, half, innerR);
    pitGrad.addColorStop(0, '#44261D');
    pitGrad.addColorStop(0.62, '#2F1D18');
    pitGrad.addColorStop(1, '#1E1412');
    ctx.beginPath();
    ctx.arc(half, half, innerR, 0, Math.PI * 2);
    ctx.fillStyle = pitGrad;
    ctx.fill();

    // 膛内静止备长炭块剪影（增加层次立体感）
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, innerR - 2, 0, Math.PI * 2);
    ctx.clip();
    for (var ch = 0; ch < 14; ch++) {
      var ca = (ch / 14) * Math.PI * 2 + rnd() * 0.35;
      var cr = innerR * (0.18 + rnd() * 0.58);
      var cx = half + Math.cos(ca) * cr;
      var cy = half + Math.sin(ca) * cr;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rnd() * Math.PI);
      ctx.fillStyle = ch % 3 === 0 ? '#3E2720' : '#261A17';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14 + rnd() * 10, 7 + rnd() * 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(218, 92, 42, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    this.grillBaseCanvas = base;

    // B. 双层铁丝烤网（紧致外框单独烘焙，面积缩小 36%，叠加在动态游移炭火之上）
    var gridR = innerR + 9;
    var wireBox = Math.ceil((gridR + 5) * 2);
    var wHalf = wireBox * 0.5;
    var wire = createOffscreen(wireBox * dpr, wireBox * dpr);
    var wctx = wire.getContext('2d');
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    wctx.save();
    wctx.beginPath();
    wctx.arc(wHalf, wHalf, gridR, 0, Math.PI * 2);
    wctx.clip();

    var spacing = Math.max(15, Math.round(gridR / 6.2));
    for (var gx = wHalf - gridR; gx <= wHalf + gridR; gx += spacing) {
      wctx.beginPath();
      wctx.moveTo(gx, wHalf - gridR);
      wctx.lineTo(gx, wHalf + gridR);
      wctx.strokeStyle = 'rgba(34, 28, 26, 0.78)';
      wctx.lineWidth = 3.2;
      wctx.stroke();

      wctx.beginPath();
      wctx.moveTo(gx - 0.6, wHalf - gridR);
      wctx.lineTo(gx - 0.6, wHalf + gridR);
      wctx.strokeStyle = 'rgba(205, 194, 180, 0.34)';
      wctx.lineWidth = 1.0;
      wctx.stroke();
    }
    for (var gy = wHalf - gridR; gy <= wHalf + gridR; gy += spacing) {
      wctx.beginPath();
      wctx.moveTo(wHalf - gridR, gy);
      wctx.lineTo(wHalf + gridR, gy);
      wctx.strokeStyle = 'rgba(46, 39, 36, 0.86)';
      wctx.lineWidth = 2.4;
      wctx.stroke();

      wctx.beginPath();
      wctx.moveTo(wHalf - gridR, gy - 0.7);
      wctx.lineTo(wHalf + gridR, gy - 0.7);
      wctx.strokeStyle = 'rgba(235, 224, 206, 0.42)';
      wctx.lineWidth = 0.9;
      wctx.stroke();
    }
    wctx.restore();

    wctx.beginPath();
    wctx.arc(wHalf, wHalf, gridR, 0, Math.PI * 2);
    wctx.strokeStyle = '#3A312D';
    wctx.lineWidth = 3.4;
    wctx.stroke();
    wctx.beginPath();
    wctx.arc(wHalf, wHalf, gridR - 0.8, Math.PI * 1.1, Math.PI * 1.85);
    wctx.strokeStyle = 'rgba(244, 232, 212, 0.48)';
    wctx.lineWidth = 1.2;
    wctx.stroke();

    this.grillWireCanvas = wire;
    this.grillWireCssSize = wireBox;
  };

  // 3. 32x32 五阶焦糖笔刷图章（主循环零 shadowBlur 零渐变，直接盖章）
  AssetBaker.prototype._bakeCaramelStamps = function () {
    var stops = global.MochiData.BAKE_STOPS;
    this.bakeStamps = [];
    for (var i = 0; i < stops.length; i++) {
      var st = stops[i];
      var c = createOffscreen(32, 32);
      var ctx = c.getContext('2d');
      var rnd = mulberry32(4100 + i * 73);
      var g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
      g.addColorStop(0, 'rgba(' + st.r + ',' + st.g + ',' + st.b + ',0.95)');
      g.addColorStop(0.55, 'rgba(' + st.r + ',' + st.g + ',' + st.b + ',0.55)');
      g.addColorStop(1, 'rgba(' + st.r + ',' + st.g + ',' + st.b + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);

      // 手作脆壳微孔颗粒肌理
      for (var d = 0; d < 18; d++) {
        var ang = rnd() * Math.PI * 2;
        var rad = rnd() * 10;
        ctx.fillStyle = 'rgba(' + Math.max(0, st.r - 32) + ',' + Math.max(0, st.g - 26) + ',' + Math.max(0, st.b - 18) + ',0.32)';
        ctx.beginPath();
        ctx.arc(16 + Math.cos(ang) * rad, 16 + Math.sin(ang) * rad, 0.9 + rnd() * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      this.bakeStamps.push(c);
    }
  };

  // 4. 预烘焙柔光贴图（炭火、红烬、提灯、午后窗光、蒸汽、星芒、接地阴影）
  AssetBaker.prototype._bakeGlowSprites = function () {
    function makeRadial(size, stops) {
      var c = createOffscreen(size, size);
      var ctx = c.getContext('2d');
      var half = size * 0.5;
      var g = ctx.createRadialGradient(half, half, 0, half, half, half);
      for (var i = 0; i < stops.length; i++) {
        g.addColorStop(stops[i][0], stops[i][1]);
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return c;
    }

    this.emberGlow = makeRadial(128, [
      [0.0, 'rgba(255, 224, 146, 0.96)'],
      [0.28, 'rgba(255, 142, 56, 0.78)'],
      [0.62, 'rgba(224, 82, 34, 0.34)'],
      [1.0, 'rgba(224, 82, 34, 0)']
    ]);

    this.crimsonGlow = makeRadial(160, [
      [0.0, 'rgba(255, 168, 92, 0.65)'],
      [0.45, 'rgba(224, 90, 43, 0.42)'],
      [1.0, 'rgba(224, 90, 43, 0)']
    ]);

    this.lanternGlow = makeRadial(256, [
      [0.0, 'rgba(255, 218, 138, 0.46)'],
      [0.45, 'rgba(255, 190, 96, 0.22)'],
      [1.0, 'rgba(255, 180, 82, 0)']
    ]);

    this.steamPuff = makeRadial(64, [
      [0.0, 'rgba(255, 252, 245, 0.88)'],
      [0.52, 'rgba(248, 240, 228, 0.44)'],
      [1.0, 'rgba(248, 240, 228, 0)']
    ]);

    this.shadowOval = makeRadial(128, [
      [0.0, 'rgba(42, 24, 14, 0.42)'],
      [0.65, 'rgba(42, 24, 14, 0.16)'],
      [1.0, 'rgba(42, 24, 14, 0)']
    ]);

    // 暖金四角星芒
    var sp = createOffscreen(32, 32);
    var spc = sp.getContext('2d');
    spc.fillStyle = '#FFE47A';
    spc.beginPath();
    spc.moveTo(16, 2); spc.quadraticCurveTo(17, 15, 30, 16);
    spc.quadraticCurveTo(17, 17, 16, 30);
    spc.quadraticCurveTo(15, 17, 2, 16);
    spc.quadraticCurveTo(15, 15, 16, 2);
    spc.fill();
    spc.fillStyle = '#FFFDF0';
    spc.beginPath();
    spc.arc(16, 16, 3.2, 0, Math.PI * 2);
    spc.fill();
    this.sparkleSprite = sp;

    // 底部橘红炭火暖反光贴图（局内糯叽受热立体光效，零每帧渐变）
    var rim = createOffscreen(128, 128);
    var rctx = rim.getContext('2d');
    var rg = rctx.createRadialGradient(64, 114, 10, 64, 104, 72);
    rg.addColorStop(0.0, 'rgba(255, 134, 46, 0.92)');
    rg.addColorStop(0.42, 'rgba(244, 88, 30, 0.48)');
    rg.addColorStop(0.78, 'rgba(220, 68, 22, 0.14)');
    rg.addColorStop(1.0, 'rgba(220, 68, 22, 0)');
    rctx.fillStyle = rg;
    rctx.fillRect(0, 0, 128, 128);
    this.emberRimBounce = rim;

    // 糯叽球体柔润 3D 体积光影贴图（初烤纯白也有手捏立体感）
    var vol = createOffscreen(128, 128);
    var vctx = vol.getContext('2d');
    var vg = vctx.createRadialGradient(46, 38, 16, 64, 66, 66);
    vg.addColorStop(0.0, 'rgba(255, 255, 250, 0.28)');
    vg.addColorStop(0.54, 'rgba(248, 236, 214, 0.0)');
    vg.addColorStop(0.84, 'rgba(182, 132, 78, 0.17)');
    vg.addColorStop(1.0, 'rgba(136, 86, 44, 0.30)');
    vctx.fillStyle = vg;
    vctx.fillRect(0, 0, 128, 128);
    this.mochiVolumeShade = vol;
  };

  // 5. 5 只手绘粗陶配料碟
  AssetBaker.prototype._bakeDishSprites = function () {
    var list = global.MochiData.INGREDIENTS;
    this.dishSprites = {};
    for (var i = 0; i < list.length; i++) {
      var ing = list[i];
      var c = createOffscreen(96, 96);
      var ctx = c.getContext('2d');
      var cx = 48, cy = 48, r = 40;

      // 接地阴影
      ctx.fillStyle = 'rgba(60, 38, 22, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx + 2, cy + 5, r, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();

      // 粗陶外釉
      var rimG = ctx.createRadialGradient(cx - 10, cy - 12, 6, cx, cy, r);
      rimG.addColorStop(0, '#F5ECE0');
      rimG.addColorStop(0.76, '#DDD0BC');
      rimG.addColorStop(1, '#9A8368');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = rimG;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#533B2A';
      ctx.stroke();

      // 内碟凹槽
      var wellG = ctx.createRadialGradient(cx + 4, cy + 4, 4, cx, cy, r * 0.72);
      wellG.addColorStop(0, '#E8DCC9');
      wellG.addColorStop(1, '#C5B39A');
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
      ctx.fillStyle = wellG;
      ctx.fill();

      // 每种配料专属手作造型
      if (ing.id === 'butter') {
        // 方形嫩黄切块黄油 + 高光
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.18);
        ctx.fillStyle = '#F7CF58';
        ctx.strokeStyle = '#B87E1E';
        ctx.lineWidth = 2;
        ctx.fillRect(-16, -13, 32, 26);
        ctx.strokeRect(-16, -13, 32, 26);
        ctx.fillStyle = '#FFF1AE';
        ctx.fillRect(-13, -10, 26, 7);
        ctx.restore();
      } else if (ing.id === 'cheese') {
        // 乳金厚切拉丝芝士角
        ctx.fillStyle = '#FCE17E';
        ctx.strokeStyle = '#C99028';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 18, cy + 12);
        ctx.lineTo(cx + 18, cy + 10);
        ctx.lineTo(cx + 6, cy - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E6AD3A';
        ctx.beginPath(); ctx.arc(cx - 3, cy + 3, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 7, cy + 2, 3, 0, Math.PI * 2); ctx.fill();
      } else if (ing.id === 'matcha') {
        // 绒感宇治抹茶粉小山
        var mg = ctx.createRadialGradient(cx - 4, cy - 5, 3, cx, cy, 22);
        mg.addColorStop(0, '#7BB95E');
        mg.addColorStop(1, '#3E6E2F');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(cx, cy + 2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(225, 250, 198, 0.35)';
        ctx.beginPath();
        ctx.arc(cx - 5, cy - 4, 7, 0, Math.PI * 2);
        ctx.fill();
      } else if (ing.id === 'azuki') {
        // 蜜润黑糖红豆颗粒堆
        var offsets = [[-9, -4], [4, -8], [10, 3], [-5, 8], [2, 2], [-11, 5], [7, -2]];
        for (var a = 0; a < offsets.length; a++) {
          ctx.fillStyle = a % 2 === 0 ? '#7E2E2B' : '#5D1E1C';
          ctx.beginPath();
          ctx.ellipse(cx + offsets[a][0], cy + offsets[a][1], 7.5, 5.5, a * 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 220, 190, 0.38)';
          ctx.beginPath();
          ctx.arc(cx + offsets[a][0] - 2, cy + offsets[a][1] - 1.5, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ing.id === 'wasabi') {
        // 鲜磨青芥末尖团
        ctx.fillStyle = '#88C43C';
        ctx.strokeStyle = '#4B7719';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 18);
        ctx.quadraticCurveTo(cx + 20, cy + 4, cx + 14, cy + 14);
        ctx.quadraticCurveTo(cx, cy + 20, cx - 14, cy + 14);
        ctx.quadraticCurveTo(cx - 20, cy + 4, cx, cy - 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(235, 255, 190, 0.45)';
        ctx.beginPath();
        ctx.arc(cx - 4, cy - 2, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      this.dishSprites[ing.id] = c;
    }
  };

  // 6. 竹骨和纸小团扇
  AssetBaker.prototype._bakeFanSprite = function () {
    var c = createOffscreen(120, 120);
    var ctx = c.getContext('2d');
    var cx = 60, cy = 50;

    // 竹柄
    ctx.fillStyle = '#B8894B';
    ctx.strokeStyle = '#533A22';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.rect(cx - 5, cy + 28, 10, 34);
    ctx.fill();
    ctx.stroke();

    // 和纸扇面
    var fg = ctx.createRadialGradient(cx - 10, cy - 10, 6, cx, cy, 42);
    fg.addColorStop(0, '#FDF8EC');
    fg.addColorStop(0.68, '#F4E5C8');
    fg.addColorStop(1, '#DFC498');
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42, 35, 0, 0, Math.PI * 2);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = '#5B4028';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 朱红日出微染
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, 39, 32, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(202, 74, 52, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy + 10, 22, 0, Math.PI * 2);
    ctx.fill();

    // 7 根放射竹骨
    ctx.strokeStyle = 'rgba(138, 96, 52, 0.45)';
    ctx.lineWidth = 1.4;
    for (var r = -3; r <= 3; r++) {
      var a = -Math.PI * 0.5 + r * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 32);
      ctx.lineTo(cx + Math.cos(a) * 66, cy + 32 + Math.sin(a) * 66);
      ctx.stroke();
    }
    ctx.restore();

    this.fanSprite = c;
  };

  // 7. 拉丝黄铜出炉铃
  AssetBaker.prototype._bakeBellSprite = function () {
    var c = createOffscreen(120, 120);
    var ctx = c.getContext('2d');
    var cx = 60, cy = 62;

    // 接地阴影
    ctx.fillStyle = 'rgba(54, 34, 18, 0.30)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy + 28, 42, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 深胡桃木底座
    ctx.fillStyle = '#4B3222';
    ctx.strokeStyle = '#2B1B12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 22, 40, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 拉丝黄铜铃罩
    var bg = ctx.createLinearGradient(cx - 34, cy - 22, cx + 34, cy + 16);
    bg.addColorStop(0.0, '#A57528');
    bg.addColorStop(0.28, '#F6DA86');
    bg.addColorStop(0.52, '#D8A344');
    bg.addColorStop(0.78, '#FFF0B4');
    bg.addColorStop(1.0, '#8A5D1B');
    ctx.beginPath();
    ctx.moveTo(cx - 35, cy + 19);
    ctx.quadraticCurveTo(cx - 34, cy - 22, cx, cy - 24);
    ctx.quadraticCurveTo(cx + 34, cy - 22, cx + 35, cy + 19);
    ctx.closePath();
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = '#4D3314';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 拉丝弧形高光
    ctx.strokeStyle = 'rgba(255, 252, 232, 0.65)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx - 6, cy + 4, 22, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();

    // 顶部拍击按钮
    ctx.fillStyle = '#E5B452';
    ctx.strokeStyle = '#4D3314';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.rect(cx - 5, cy - 33, 10, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy - 33, 13, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#F7DC88';
    ctx.fill();
    ctx.stroke();

    this.bellSprite = c;
  };

  // 8. 博物馆级 3D 窑变粗陶结算瓷盘（温润木托微晕 + 窑变同心釉环 + 矿石麻点 + 凹槽立体光影）
  AssetBaker.prototype._bakeResultPlate = function () {
    var size = 180;
    var c = createOffscreen(size, size);
    var ctx = c.getContext('2d');
    var cx = size * 0.5;
    var cy = size * 0.52;
    var outerR = size * 0.445;
    var wellR = size * 0.345;
    var rnd = mulberry32(20260824);

    // 1. 温润桧木托底微晕背景
    var bgGrad = ctx.createRadialGradient(cx, cy - 4, outerR * 0.45, cx, cy, size * 0.62);
    bgGrad.addColorStop(0.0, '#E8CFA6');
    bgGrad.addColorStop(0.65, '#D7B787');
    bgGrad.addColorStop(1.0, '#BA9160');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // 细微桧木横纹
    ctx.strokeStyle = 'rgba(116, 76, 38, 0.10)';
    ctx.lineWidth = 1;
    for (var wy = 14; wy < size; wy += 16) {
      ctx.beginPath();
      ctx.moveTo(0, wy);
      ctx.quadraticCurveTo(cx, wy + (rnd() - 0.5) * 6, size, wy);
      ctx.stroke();
    }

    // 2. 瓷盘底托暖柔立体投影
    var shGrad = ctx.createRadialGradient(cx + 3, cy + 7, outerR * 0.58, cx + 3, cy + 7, outerR * 1.10);
    shGrad.addColorStop(0.0, 'rgba(62, 36, 18, 0.46)');
    shGrad.addColorStop(0.76, 'rgba(62, 36, 18, 0.22)');
    shGrad.addColorStop(1.0, 'rgba(62, 36, 18, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 7, outerR * 1.10, 0, Math.PI * 2);
    ctx.fill();

    // 3. 粗陶瓷盘外壁立体陶胎渐变
    var bodyGrad = ctx.createRadialGradient(cx - outerR * 0.28, cy - outerR * 0.30, outerR * 0.14, cx, cy, outerR);
    bodyGrad.addColorStop(0.0, '#F5ECE0');
    bodyGrad.addColorStop(0.58, '#DFCFB8');
    bodyGrad.addColorStop(0.84, '#B99E7D');
    bodyGrad.addColorStop(0.95, '#8F7152');
    bodyGrad.addColorStop(1.0, '#6E533A');
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 4. 窑变同心釉环与手工拉坯微纹（裁剪在盘体内部）
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 1, 0, Math.PI * 2);
    ctx.clip();

    // 外圈窑变焦褐铁锈釉边
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 3.2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(134, 92, 52, 0.52)';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    // 青灰窑变细釉环
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 8.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(146, 142, 124, 0.38)';
    ctx.lineWidth = 3.0;
    ctx.stroke();

    // 暖米高光釉带
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 13.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 249, 236, 0.48)';
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 细密手工拉坯同心圈
    for (var rr = wellR + 3; rr < outerR - 3; rr += 3.6) {
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(98, 70, 44, 0.085)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // 5. 内盘凹槽（带柔和窑变光泽与左上唇边阴影）
    var wellGrad = ctx.createRadialGradient(cx + 8, cy + 9, wellR * 0.12, cx, cy, wellR);
    wellGrad.addColorStop(0.0, '#F9F3E7');
    wellGrad.addColorStop(0.68, '#EAE0CF');
    wellGrad.addColorStop(0.92, '#CFC0A7');
    wellGrad.addColorStop(1.0, '#B29B7E');
    ctx.beginPath();
    ctx.arc(cx, cy, wellR, 0, Math.PI * 2);
    ctx.fillStyle = wellGrad;
    ctx.fill();

    // 内盘一圈精致青铜茶釉装饰细线
    ctx.beginPath();
    ctx.arc(cx, cy, wellR - 2.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(138, 102, 62, 0.34)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 内槽左上弧立体凹陷微影 + 右下反光弧
    ctx.beginPath();
    ctx.arc(cx, cy, wellR - 0.5, Math.PI * 0.92, Math.PI * 1.72);
    ctx.strokeStyle = 'rgba(96, 68, 42, 0.26)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, wellR - 0.5, Math.PI * 0.05, Math.PI * 0.65);
    ctx.strokeStyle = 'rgba(255, 252, 242, 0.52)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 窑变天然铁矿石麻点（手工粗陶灵魂质感）
    for (var sp = 0; sp < 96; sp++) {
      var ang = rnd() * Math.PI * 2;
      var rad = (sp % 3 === 0 ? (wellR * 0.35 + rnd() * wellR * 0.62) : (wellR + 2 + rnd() * (outerR - wellR - 5)));
      var dotSz = 0.8 + rnd() * 1.3;
      ctx.fillStyle = rnd() > 0.32 ? 'rgba(84, 56, 34, 0.24)' : 'rgba(255, 250, 238, 0.34)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, dotSz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. 盘口左上釉面弧形亮光 + 暖褐外轮廓
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 1.5, Math.PI * 1.06, Math.PI * 1.56);
    ctx.strokeStyle = 'rgba(255, 252, 244, 0.62)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = '#533B28';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    this.resultPlateCanvas = c;
  };

  global.MochiBaker = new AssetBaker();
})(window);

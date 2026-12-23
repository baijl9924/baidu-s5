(function (global) {
  'use strict';

  var SW = (global.SW = global.SW || {});

  var DESIGN_W = 375;
  var DESIGN_H = 667;
  var DESK_Y = 494;

  var COL = {
    paper: '#F4EFE4',
    paperWarm: '#E9E0CC',
    white: '#FFFDF7',
    grid: '#D4E1EC',
    cobalt: '#1652B8',
    water: '#5CAEE8',
    vermilion: '#D83A2A',
    ink: '#1E2329',
    inkSoft: '#5A626D',
    gold: '#E5A414',
    cheese: '#F6E4AE',
    taro: '#8E6BA8',
    coffee: '#6B442A',
    skin: '#FBF0E2'
  };

  var FONT_FAM = '"PingFang SC", "Microsoft YaHei", sans-serif';
  var FONT_900_13 = '900 13px ' + FONT_FAM;
  var FONT_900_11 = '900 11px ' + FONT_FAM;
  var FONT_900_105 = '900 10.5px ' + FONT_FAM;
  var FONT_900_10 = '900 10px ' + FONT_FAM;
  var FONT_900_95 = '900 9.5px ' + FONT_FAM;
  var FONT_900_9 = '900 9px ' + FONT_FAM;
  var FONT_900_85 = '900 8.5px ' + FONT_FAM;
  var FONT_900_8 = '900 8px ' + FONT_FAM;
  var FONT_800_11 = '800 11px ' + FONT_FAM;
  var FONT_800_10 = '800 10px ' + FONT_FAM;
  var FONT_800_9 = '800 9px ' + FONT_FAM;

  // 3/4 阶透明巨桶冷凝水珠固定相对坐标（零每帧随机分配）
  var CONDENSE_DROPS = [
    { fx: -0.36, fy: 0.24, r: 2.6, slide: false },
    { fx: -0.26, fy: 0.62, r: 2.1, slide: false },
    { fx: -0.14, fy: 0.32, r: 2.8, slide: true },
    { fx: 0.16, fy: 0.28, r: 2.2, slide: false },
    { fx: 0.30, fy: 0.44, r: 2.9, slide: true },
    { fx: 0.36, fy: 0.70, r: 2.3, slide: false },
    { fx: 0.22, fy: 0.74, r: 1.9, slide: false }
  ];

  function createPaperPattern(ctx) {
    var c = document.createElement('canvas');
    c.width = 240;
    c.height = 240;
    var g = c.getContext('2d');
    g.fillStyle = COL.paper;
    g.fillRect(0, 0, 240, 240);

    var seed = 1337;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var i = 0; i < 60; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(214, 202, 178, 0.14)' : 'rgba(255, 252, 245, 0.22)';
      g.beginPath();
      g.arc(rand() * 240, rand() * 240, 6 + rand() * 16, 0, Math.PI * 2);
      g.fill();
    }
    g.lineWidth = 0.85;
    for (var f = 0; f < 140; f++) {
      var x = rand() * 240;
      var y = rand() * 240;
      var len = 2 + rand() * 4.5;
      var a = rand() * Math.PI * 2;
      g.strokeStyle = f % 3 === 0 ? 'rgba(176, 162, 136, 0.30)' : 'rgba(255, 253, 247, 0.44)';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    }
    for (var d = 0; d < 36; d++) {
      g.fillStyle = d % 4 === 0 ? 'rgba(22, 82, 184, 0.08)' : 'rgba(30, 35, 41, 0.07)';
      g.fillRect(rand() * 240, rand() * 240, 1.2, 1.2);
    }
    return ctx.createPattern(c, 'repeat');
  }

  function createHalftonePattern(ctx, color, radius) {
    var c = document.createElement('canvas');
    var sz = 13;
    c.width = sz;
    c.height = sz;
    var g = c.getContext('2d');
    g.fillStyle = color;
    g.beginPath();
    g.arc(3.25, 3.25, radius, 0, Math.PI * 2);
    g.arc(9.75, 9.75, radius, 0, Math.PI * 2);
    g.fill();
    return ctx.createPattern(c, 'repeat');
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d', { alpha: false });
    var paperPattern = createPaperPattern(ctx);
    var htCobalt = createHalftonePattern(ctx, COL.cobalt, 1.5);
    var htVermilion = createHalftonePattern(ctx, COL.vermilion, 1.85);

    var bestSnapCanvas = document.createElement('canvas');
    bestSnapCanvas.width = 160;
    bestSnapCanvas.height = 160;
    var bestSnapCtx = bestSnapCanvas.getContext('2d');

    // 离屏预烘焙全幅底图（纸纹 + 8mm 钴蓝方格 + 课桌）与首屏合体底板（含 12 瓣放射纹 + 半调圆徽章），彻底消除高 DPR 每帧重复绘制与旋转贴图开销！
    var bgCanvas = document.createElement('canvas');
    bgCanvas.width = DESIGN_W;
    bgCanvas.height = DESIGN_H;
    var bgCtx = bgCanvas.getContext('2d', { alpha: false });

    var titleBgCanvas = document.createElement('canvas');
    titleBgCanvas.width = DESIGN_W;
    titleBgCanvas.height = DESIGN_H;
    var titleBgCtx = titleBgCanvas.getContext('2d', { alpha: false });
    var fullBgCleanMode = '';

    // 预烘焙首屏挑衅波波杯双态精灵（挑衅态「来一口? ¥32」+ 吓退态「溜了溜了!!」），彻底消除首屏每帧 CJK strokeText 软栅格开销！
    function bakeTitleTeaseSprite(isScared) {
      var c = document.createElement('canvas');
      var w = 136;
      var h = 112;
      c.width = w * 2;
      c.height = h * 2;
      var g = c.getContext('2d');
      g.scale(2, 2);
      // 精灵锚点放在 (78, 76)，使左伸气泡与杯体均留足安全边距
      g.translate(78, 76);

      g.save();
      g.rotate(isScared ? 0.20 : -0.11);
      // 吸管
      g.strokeStyle = COL.ink;
      g.lineWidth = 5.2;
      g.beginPath();
      g.moveTo(0, -15);
      g.lineTo(-16, -32);
      g.stroke();
      g.strokeStyle = COL.vermilion;
      g.lineWidth = 2.6;
      g.stroke();

      // 芋泥波波杯身
      g.fillStyle = '#E7D6F0';
      g.strokeStyle = COL.ink;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-16, -15);
      g.lineTo(16, -15);
      g.lineTo(12, 20);
      g.lineTo(-12, 20);
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = COL.taro;
      g.beginPath();
      g.moveTo(-13.5, 4);
      g.lineTo(13.5, 4);
      g.lineTo(12, 19);
      g.lineTo(-12, 19);
      g.closePath();
      g.fill();

      g.fillStyle = COL.ink;
      for (var p = 0; p < 5; p++) {
        g.beginPath();
        g.arc(-7.5 + p * 3.8, 14.5 - (p % 2) * 3, 2.2, 0, Math.PI * 2);
        g.fill();
      }

      // 价签 ¥32波波
      g.fillStyle = COL.paper;
      g.strokeStyle = COL.vermilion;
      g.lineWidth = 1.6;
      g.fillRect(-19, -4, 38, 13);
      g.strokeRect(-19, -4, 38, 13);
      g.fillStyle = COL.vermilion;
      g.font = FONT_900_9;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('¥32波波', 0, 2.5);
      g.restore();

      if (isScared) {
        g.fillStyle = COL.water;
        g.strokeStyle = COL.ink;
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(20, -14, 3.2, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        g.font = '900 13.5px ' + FONT_FAM;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 4;
        g.strokeStyle = COL.paper;
        g.strokeText('溜了溜了!!', -10, -40);
        g.fillStyle = COL.vermilion;
        g.fillText('溜了溜了!!', -10, -40);
      } else {
        g.fillStyle = COL.paper;
        g.strokeStyle = COL.ink;
        g.lineWidth = 1.8;
        drawRoundRectPath(g, -46, -50, 74, 18, 4);
        g.fill();
        g.stroke();
        g.fillStyle = COL.vermilion;
        g.font = FONT_900_95;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('来一口? ¥32', -9, -41);
      }
      return c;
    }

    var teaseTauntSprite = null;
    var teaseScaredSprite = null;

    // 脏标记缓存瓶身标签（避免每帧在旋转矩阵下重复软栅格化 CJK 文字！）
    var bottleLabelCanvas = document.createElement('canvas');
    bottleLabelCanvas.width = 2;
    bottleLabelCanvas.height = 2;
    var bottleLabelCtx = bottleLabelCanvas.getContext('2d');
    var labelCacheTier = -1;
    var labelCachePct = -1;
    var labelCacheW = 0;
    var labelCacheH = 0;

    // 预构建各阶瓶腔 Path2D（大幅削减每帧路径重构开销；老内核自动降级回手动 trace）
    var hasPath2D = typeof global.Path2D === 'function';
    var tierBottlePaths = null;
    function buildBottlePath2D(spec) {
      var p = new global.Path2D();
      var hw = spec.bodyW * 0.5;
      var bh = spec.bodyH;
      var nw = spec.neckW * 0.5;
      var nh = spec.neckH;
      p.moveTo(-hw + 5, 0);
      p.lineTo(hw - 5, 0);
      p.quadraticCurveTo(hw, 0, hw, -7);
      p.lineTo(hw, -bh * 0.82);
      p.quadraticCurveTo(hw, -bh * 0.96, nw, -bh);
      p.lineTo(nw, -(bh + nh));
      p.lineTo(-nw, -(bh + nh));
      p.lineTo(-nw, -bh);
      p.quadraticCurveTo(-hw, -bh * 0.96, -hw, -bh * 0.82);
      p.lineTo(-hw, -7);
      p.quadraticCurveTo(-hw, 0, -hw + 5, 0);
      p.closePath();
      return p;
    }
    if (hasPath2D && SW.TIERS) {
      tierBottlePaths = new Array(SW.TIERS.length);
      for (var tp = 0; tp < SW.TIERS.length; tp++) {
        tierBottlePaths[tp] = buildBottlePath2D(SW.TIERS[tp]);
      }
    }

    // 桌面双翼离屏缓存（零每帧数组/字符串分配，仅当数据变更或 resize 时重绘！）
    var wingsCanvas = document.createElement('canvas');
    wingsCanvas.width = 1;
    wingsCanvas.height = 1;
    var wingsCtx = wingsCanvas.getContext('2d');
    var wDirty = true;
    var wPrevW = 0, wPrevH = 0, wPrevDpr = 0;
    var wPrevMode = '', wPrevTier = -1, wPrevCleared = -1;
    var wPrevSaved = -1, wPrevLiters10 = -1, wPrevBat = -1, wPrevFever = -1, wPrevOT = false;
    var wPrevBoba = -1, wPrevCoffee = -1, wPrevCheese = -1, wPrevLogLen = -1;

    var gripOut = { frontX: 0, frontY: 0, backX: 0, backY: 0 };

    var view = {
      left: 0,
      top: 0,
      cssW: DESIGN_W,
      cssH: DESIGN_H,
      dpr: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      isDesktopWide: false
    };

    function bakeStaticBackground() {
      var bw = canvas.width;
      var bh = canvas.height;
      if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
        bgCanvas.width = bw;
        bgCanvas.height = bh;
      }
      bgCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      bgCtx.fillStyle = paperPattern || COL.paper;
      bgCtx.fillRect(0, 0, view.cssW, view.cssH);

      bgCtx.strokeStyle = COL.grid;
      bgCtx.lineWidth = 1;
      bgCtx.beginPath();
      var step = 24;
      var gxStart = (view.offsetX % step + step) % step;
      for (var gx = gxStart; gx < view.cssW; gx += step) {
        var px = Math.round(gx) + 0.5;
        bgCtx.moveTo(px, 0);
        bgCtx.lineTo(px, view.cssH);
      }
      var gyStart = (view.offsetY % step + step) % step;
      for (var gy = gyStart; gy < view.cssH; gy += step) {
        var py = Math.round(gy) + 0.5;
        bgCtx.moveTo(0, py);
        bgCtx.lineTo(view.cssW, py);
      }
      bgCtx.stroke();

      var deskScreenY = view.offsetY + DESK_Y * view.scale;
      if (deskScreenY < view.cssH) {
        var deskH = view.cssH - deskScreenY;
        bgCtx.fillStyle = COL.paperWarm;
        bgCtx.fillRect(0, deskScreenY, view.cssW, deskH);

        // 孔版印刷书桌台面纹理：柔和半调暗边 + 桌沿厚板线 + 浅木纹横线，杜绝“画布硬裁切”错觉
        if (htCobalt) {
          bgCtx.save();
          bgCtx.globalAlpha = 0.08;
          bgCtx.fillStyle = htCobalt;
          bgCtx.fillRect(0, deskScreenY + 7 * view.scale, view.cssW, Math.min(26 * view.scale, deskH));
          bgCtx.restore();
        }
        bgCtx.strokeStyle = 'rgba(138, 124, 98, 0.22)';
        bgCtx.lineWidth = 1;
        bgCtx.beginPath();
        var grainGap = Math.max(18, Math.round(22 * view.scale));
        for (var wy = deskScreenY + grainGap * 1.4; wy < view.cssH; wy += grainGap) {
          var pyw = Math.round(wy) + 0.5;
          bgCtx.moveTo(0, pyw);
          bgCtx.lineTo(view.cssW, pyw);
        }
        bgCtx.stroke();

        // 桌面中央孔版垫板框（为「吨！」圆戳提供自然落位区）
        var matW = Math.min(view.cssW - 36, Math.round(256 * view.scale));
        var matH = Math.min(Math.max(48, Math.round(88 * view.scale)), Math.max(36, deskH - 20));
        var matX = Math.round((view.cssW - matW) * 0.5);
        var matY = Math.round(deskScreenY + Math.max(10, 12 * view.scale));
        if (matY + 24 < view.cssH) {
          bgCtx.fillStyle = 'rgba(244, 239, 228, 0.42)';
          bgCtx.fillRect(matX, matY, matW, matH);
          bgCtx.strokeStyle = 'rgba(22, 82, 184, 0.22)';
          bgCtx.lineWidth = 1.5;
          bgCtx.setLineDash([5, 4]);
          bgCtx.strokeRect(matX + 0.5, matY + 0.5, matW, matH);
          bgCtx.setLineDash([]);
        }

        // 桌面双翼角落文具简笔装饰（桌面宽屏增强“教室书桌”代入感）
        if (view.cssW >= 920) {
          var pencilY = deskScreenY + Math.min(44 * view.scale, deskH * 0.32);
          if (pencilY + 14 < view.cssH) {
            bgCtx.save();
            bgCtx.strokeStyle = 'rgba(30, 35, 41, 0.35)';
            bgCtx.fillStyle = 'rgba(229, 164, 20, 0.32)';
            bgCtx.lineWidth = 1.5;
            // 左侧铅笔
            bgCtx.fillRect(34, pencilY, 96, 7);
            bgCtx.strokeRect(34, pencilY, 96, 7);
            bgCtx.beginPath();
            bgCtx.moveTo(130, pencilY);
            bgCtx.lineTo(142, pencilY + 3.5);
            bgCtx.lineTo(130, pencilY + 7);
            bgCtx.closePath();
            bgCtx.fillStyle = 'rgba(244, 239, 228, 0.7)';
            bgCtx.fill();
            bgCtx.stroke();
            // 右侧橡皮擦与作文本边角
            bgCtx.fillStyle = 'rgba(92, 174, 232, 0.24)';
            bgCtx.fillRect(view.cssW - 146, pencilY - 6, 112, 22);
            bgCtx.strokeRect(view.cssW - 146, pencilY - 6, 112, 22);
            bgCtx.restore();
          }
        }

        // 书桌前缘粗墨线 + 钴蓝套印副线
        bgCtx.strokeStyle = COL.ink;
        bgCtx.lineWidth = Math.max(2, 2.6 * view.scale);
        bgCtx.beginPath();
        bgCtx.moveTo(0, deskScreenY);
        bgCtx.lineTo(view.cssW, deskScreenY);
        bgCtx.stroke();
        bgCtx.strokeStyle = 'rgba(22, 82, 184, 0.28)';
        bgCtx.lineWidth = Math.max(1.5, 1.8 * view.scale);
        bgCtx.beginPath();
        bgCtx.moveTo(0, deskScreenY + 7 * view.scale);
        bgCtx.lineTo(view.cssW, deskScreenY + 7 * view.scale);
        bgCtx.stroke();
      }

      // 同步一次性烘焙首屏底板（纸纹 + 8mm 网格 + 12 瓣放射纹 + 半调圆徽章 + 课桌，首屏每帧仅 1 次不透明 blit！）
      if (titleBgCanvas.width !== bw || titleBgCanvas.height !== bh) {
        titleBgCanvas.width = bw;
        titleBgCanvas.height = bh;
      }
      titleBgCtx.setTransform(1, 0, 0, 1, 0, 0);
      titleBgCtx.drawImage(bgCanvas, 0, 0);

      var s = view.scale * view.dpr;
      titleBgCtx.save();
      titleBgCtx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);

      // 12 瓣孔版放射纹（烘焙于课桌之后，不侵占课桌下方）
      titleBgCtx.save();
      titleBgCtx.beginPath();
      titleBgCtx.rect(-200, 0, DESIGN_W + 400, DESK_Y);
      titleBgCtx.clip();

      titleBgCtx.save();
      titleBgCtx.translate(188, 352);
      titleBgCtx.rotate(0.18);
      titleBgCtx.fillStyle = 'rgba(92, 174, 232, 0.14)';
      titleBgCtx.beginPath();
      for (var ri = 0; ri < 12; ri++) {
        var a0 = (ri / 12) * Math.PI * 2;
        var a1 = a0 + Math.PI / 18;
        titleBgCtx.moveTo(0, 0);
        titleBgCtx.arc(0, 0, 200, a0, a1);
        titleBgCtx.closePath();
      }
      titleBgCtx.fill();
      titleBgCtx.restore();

      // 半调网点圆徽章 + 虚线圆环
      titleBgCtx.save();
      titleBgCtx.beginPath();
      titleBgCtx.arc(188, 352, 122, 0, Math.PI * 2);
      titleBgCtx.clip();
      titleBgCtx.globalAlpha = 0.13;
      titleBgCtx.fillStyle = htCobalt || COL.cobalt;
      titleBgCtx.fillRect(188 - 124, 352 - 124, 248, 248);
      titleBgCtx.restore();

      titleBgCtx.strokeStyle = COL.cobalt;
      titleBgCtx.lineWidth = 2;
      titleBgCtx.setLineDash([6, 5]);
      titleBgCtx.beginPath();
      titleBgCtx.arc(188, 352, 124, 0, Math.PI * 2);
      titleBgCtx.stroke();
      titleBgCtx.setLineDash([]);

      titleBgCtx.restore();
      titleBgCtx.restore();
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

      // 全视口等比缩放：宽屏按高度自然放大，彻底告别 1920x959 底部大空带与孤悬按钮！
      var scale = Math.min(cssW / DESIGN_W, cssH / DESIGN_H);

      view.left = rect.left;
      view.top = rect.top;
      view.cssW = cssW;
      view.cssH = cssH;
      view.dpr = dpr;
      view.scale = scale;
      view.offsetX = (cssW - DESIGN_W * scale) * 0.5;
      view.offsetY = (cssH - DESIGN_H * scale) * 0.5;
      view.isDesktopWide = cssW >= 960 && view.offsetX >= 210;

      // 动态把「吨！」圆戳锚定到课桌表面紧贴角色下方，同时严格守住底部 >= 92px (>86px) 安全区
      var stageNode = canvas.parentElement;
      var gulpDockNode = document.getElementById('gulp-dock');
      if (stageNode && stageNode.style) {
        var isMobileLand = cssH <= 480 && cssW <= 919 && cssW > cssH;
        if (!isMobileLand) {
          var deskYScr = view.offsetY + DESK_Y * scale;
          var btnSz = cssW >= 960
            ? Math.round(Math.max(66, Math.min(82, 58 * scale)))
            : (cssH <= 680 ? 60 : 66);
          var maxTop = Math.max(80, cssH - 92 - btnSz);
          var desiredTop = Math.round(deskYScr + Math.max(10, 16 * scale));
          var gulpTop = Math.min(maxTop, desiredTop);
          stageNode.style.setProperty('--gulp-top', gulpTop + 'px');
          stageNode.style.setProperty('--gulp-size', btnSz + 'px');
          if (gulpDockNode) gulpDockNode.classList.add('has-anchor');
        } else {
          stageNode.style.removeProperty('--gulp-top');
          stageNode.style.removeProperty('--gulp-size');
          if (gulpDockNode) gulpDockNode.classList.remove('has-anchor');
        }
      }

      wDirty = true;
      fullBgCleanMode = '';
      bakeStaticBackground();
    }

    teaseTauntSprite = bakeTitleTeaseSprite(false);
    teaseScaredSprite = bakeTitleTeaseSprite(true);

    resize();
    global.addEventListener('resize', resize);
    global.addEventListener('orientationchange', resize);
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', resize);
    }
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas);
    }

    function clientToLogical(clientX, clientY) {
      return {
        x: (clientX - view.left - view.offsetX) / view.scale,
        y: (clientY - view.top - view.offsetY) / view.scale
      };
    }

    function drawRoundRectPath(g, x, y, w, h, r) {
      var rr = Math.min(r, w * 0.5, h * 0.5);
      g.beginPath();
      g.moveTo(x + rr, y);
      g.lineTo(x + w - rr, y);
      g.quadraticCurveTo(x + w, y, x + w, y + rr);
      g.lineTo(x + w, y + h - rr);
      g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      g.lineTo(x + rr, y + h);
      g.quadraticCurveTo(x, y + h, x, y + h - rr);
      g.lineTo(x, y + rr);
      g.quadraticCurveTo(x, y, x + rr, y);
      g.closePath();
    }

    function drawFourPointStar(g, x, y, r, fill, stroke) {
      g.save();
      g.translate(x, y);
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, -r);
      g.quadraticCurveTo(r * 0.17, -r * 0.17, r, 0);
      g.quadraticCurveTo(r * 0.17, r * 0.17, 0, r);
      g.quadraticCurveTo(-r * 0.17, r * 0.17, -r, 0);
      g.quadraticCurveTo(-r * 0.17, -r * 0.17, 0, -r);
      g.closePath();
      g.fill();
      if (stroke) {
        g.strokeStyle = stroke;
        g.lineWidth = 1.4;
        g.stroke();
      }
      g.restore();
    }

    // ==================== 全幅再生纸 + 8mm 方格 + 课桌 + 桌面双翼 ====================

    function drawFullBleedBackground(state) {
      var isTitle = state.mode === 'TITLE';
      var srcBg = isTitle ? titleBgCanvas : bgCanvas;
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // 首屏稳态仅局部脏矩形回填舞台活跃区（y∈[152,562]），高 DPR 移动端削减 >50% 全幅像素搬运！
      if (isTitle && !view.isDesktopWide && fullBgCleanMode === 'TITLE' && state.screenShake <= 0.2) {
        var sy = Math.max(0, Math.floor((view.offsetY + 152 * view.scale) * view.dpr));
        var ey = Math.min(canvas.height, Math.ceil((view.offsetY + 562 * view.scale) * view.dpr));
        var sh = ey - sy;
        if (sh > 0) {
          ctx.drawImage(srcBg, 0, sy, canvas.width, sh, 0, sy, canvas.width, sh);
        }
      } else {
        ctx.drawImage(srcBg, 0, 0);
        fullBgCleanMode = isTitle ? 'TITLE' : 'PLAY';
      }

      if (view.isDesktopWide) {
        var lit10 = Math.round(state.totalLiters * 10);
        var bk = state.battedByKind;
        var changed = wDirty ||
          wPrevW !== view.cssW || wPrevH !== view.cssH || wPrevDpr !== view.dpr ||
          wPrevMode !== state.mode || wPrevTier !== state.tierIndex || wPrevCleared !== state.tiersCleared ||
          wPrevSaved !== state.savedMoney || wPrevLiters10 !== lit10 ||
          wPrevBat !== state.batStreak || wPrevFever !== state.fever || wPrevOT !== state.isOvertime ||
          wPrevBoba !== bk.boba || wPrevCoffee !== bk.coffee || wPrevCheese !== bk.cheese ||
          wPrevLogLen !== state.savedLog.length;

        if (changed) {
          wDirty = false;
          wPrevW = view.cssW; wPrevH = view.cssH; wPrevDpr = view.dpr;
          wPrevMode = state.mode; wPrevTier = state.tierIndex; wPrevCleared = state.tiersCleared;
          wPrevSaved = state.savedMoney; wPrevLiters10 = lit10;
          wPrevBat = state.batStreak; wPrevFever = state.fever; wPrevOT = state.isOvertime;
          wPrevBoba = bk.boba; wPrevCoffee = bk.coffee; wPrevCheese = bk.cheese;
          wPrevLogLen = state.savedLog.length;

          if (wingsCanvas.width !== canvas.width || wingsCanvas.height !== canvas.height) {
            wingsCanvas.width = canvas.width;
            wingsCanvas.height = canvas.height;
          }
          wingsCtx.setTransform(1, 0, 0, 1, 0, 0);
          wingsCtx.clearRect(0, 0, wingsCanvas.width, wingsCanvas.height);
          wingsCtx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
          drawDesktopWings(wingsCtx, state);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(wingsCanvas, 0, 0);
      }
    }

    // 右翼热敏小票手绘迷你甜饮图标（波波 / 冰美式 / 厚奶盖）
    function drawMiniDrinkGlyph(g, kind, cx, cy) {
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = COL.ink;
      g.lineWidth = 1.3;

      // 斜吸管
      g.beginPath();
      g.moveTo(0, -6);
      g.lineTo(-4, -10);
      g.stroke();

      // 梯形杯体
      g.fillStyle = kind === 'coffee' ? '#7E5436' : (kind === 'cheese' ? '#DDA45E' : '#E5D3EE');
      g.beginPath();
      g.moveTo(-6, -6);
      g.lineTo(6, -6);
      g.lineTo(4.5, 7);
      g.lineTo(-4.5, 7);
      g.closePath();
      g.fill();
      g.stroke();

      if (kind === 'boba') {
        g.fillStyle = COL.taro;
        g.fillRect(-4.6, 1, 9.2, 5.5);
        g.fillStyle = COL.ink;
        g.beginPath();
        g.arc(-2.5, 4.8, 1.1, 0, Math.PI * 2);
        g.arc(0, 3.8, 1.1, 0, Math.PI * 2);
        g.arc(2.5, 4.8, 1.1, 0, Math.PI * 2);
        g.fill();
      } else if (kind === 'coffee') {
        g.fillStyle = COL.white;
        g.fillRect(-3.4, -3.5, 2.8, 2.8);
        g.fillRect(0.6, -2.5, 2.8, 2.8);
      } else {
        // 厚芝士奶盖云朵顶
        g.fillStyle = COL.cheese;
        g.beginPath();
        g.moveTo(-7.2, -5.5);
        g.quadraticCurveTo(-7, -10.5, 0, -10.5);
        g.quadraticCurveTo(7, -10.5, 7.2, -5.5);
        g.closePath();
        g.fill();
        g.stroke();
      }
      g.restore();
    }

    // 左翼迷你四阶具象油印线稿（水瓶 / 提手桶 / 蓝桶 / 红蓝开关饮水机）
    function drawMiniTierGlyph(g, idx, cx, cy, isCur) {
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = COL.ink;
      g.fillStyle = isCur ? 'rgba(92, 174, 232, 0.62)' : 'rgba(92, 174, 232, 0.34)';
      g.lineWidth = 1.5;

      if (idx === 0) {
        // 收肩 PET 水瓶线稿 + 瓶盖 + 加强筋
        g.beginPath();
        g.moveTo(-5, 11);
        g.lineTo(5, 11);
        g.lineTo(5, -5);
        g.quadraticCurveTo(5, -9, 2.5, -10);
        g.lineTo(2.5, -14);
        g.lineTo(-2.5, -14);
        g.lineTo(-2.5, -10);
        g.quadraticCurveTo(-5, -9, -5, -5);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = COL.cobalt;
        g.fillRect(-3.2, -15.5, 6.4, 2.6);
        g.beginPath();
        g.moveTo(-4, -1); g.lineTo(4, -1);
        g.moveTo(-4, 4); g.lineTo(4, 4);
        g.stroke();
      } else if (idx === 1) {
        // 4.5L 侧提手家庭桶线稿
        g.beginPath();
        g.moveTo(-8, 11);
        g.lineTo(7, 11);
        g.lineTo(7, -6);
        g.quadraticCurveTo(7, -10, 3, -11);
        g.lineTo(3, -14);
        g.lineTo(-4, -14);
        g.lineTo(-4, -11);
        g.quadraticCurveTo(-8, -10, -8, -6);
        g.closePath();
        g.fill();
        g.stroke();
        // 侧提手弧
        g.beginPath();
        g.moveTo(7, -4);
        g.quadraticCurveTo(13, 2, 7, 7);
        g.stroke();
        g.fillStyle = COL.cobalt;
        g.fillRect(-4.5, -15.5, 8, 2.5);
      } else if (idx === 2) {
        // 18.9L 加强筋饮水机蓝桶线稿
        drawRoundRectPath(g, -10, -9, 20, 21, 3);
        g.fill();
        g.stroke();
        g.strokeRect(-4, -14, 8, 5);
        g.strokeStyle = COL.cobalt;
        g.beginPath();
        g.moveTo(-9, -3); g.lineTo(9, -3);
        g.moveTo(-9, 3); g.lineTo(9, 3);
        g.stroke();
      } else {
        // 38.8L 立式饮水机（顶置蓝桶 + 底座柜体 + 红蓝双开关！）
        drawRoundRectPath(g, -8.5, -16, 17, 14, 2.5);
        g.fill();
        g.stroke();
        g.fillStyle = COL.white;
        g.fillRect(-9.5, -2, 19, 15);
        g.strokeRect(-9.5, -2, 19, 15);
        // 红蓝双开关
        g.fillStyle = COL.vermilion;
        g.fillRect(-6, 2, 4.5, 4.5);
        g.fillStyle = COL.cobalt;
        g.fillRect(1.5, 2, 4.5, 4.5);
        // 底部小脚垫
        g.fillStyle = COL.ink;
        g.fillRect(-8, 13, 4, 2);
        g.fillRect(4, 13, 4, 2);
      }
      g.restore();
    }

    function drawDesktopWings(g, state) {
      // 确保在 1280x500 / 1280x720 / 1920x959 下左右双翼都与主舞台比例和谐且绝不压盖弹层卡片
      var centerHalf = Math.max(DESIGN_W * view.scale * 0.5, 198);
      var availW = view.cssW * 0.5 - centerHalf - 34;
      var maxWingW = Math.round(316 * Math.min(1.20, Math.max(1, view.scale * 0.88)));
      var wingW = Math.min(maxWingW, availW);
      if (wingW < 180) return;

      var leftX = Math.max(20, view.cssW * 0.5 - centerHalf - wingW - 22);
      var rightX = view.cssW * 0.5 + centerHalf + 22;
      var topY = Math.max(66, Math.round(view.offsetY + 24 * view.scale));
      var deskLimitY = Math.round(view.offsetY + DESK_Y * view.scale) - 10;
      var maxPanelH = Math.min(Math.round(480 * Math.min(1.30, Math.max(1, view.scale * 0.94))), view.cssH - topY - 96);
      var panelH = Math.max(220, Math.min(maxPanelH, Math.max(260, deskLimitY - topY)));
      if (panelH < 220) return;

      g.save();
      // 柔和套印裁切虚线
      g.strokeStyle = 'rgba(22, 82, 184, 0.32)';
      g.lineWidth = 1.4;
      g.setLineDash([6, 6]);
      var stL = view.cssW * 0.5 - centerHalf - 6;
      var stR = view.cssW * 0.5 + centerHalf + 6;
      g.beginPath();
      g.moveTo(stL, topY);
      g.lineTo(stL, topY + panelH);
      g.moveTo(stR, topY);
      g.lineTo(stR, topY + panelH);
      g.stroke();
      g.setLineDash([]);

      // LEFT WING: 四阶巨物进阶图鉴
      g.fillStyle = 'rgba(244, 239, 228, 0.90)';
      g.strokeStyle = COL.ink;
      g.lineWidth = 2;
      g.fillRect(leftX, topY, wingW, panelH);
      g.strokeRect(leftX, topY, wingW, panelH);
      g.fillStyle = COL.cobalt;
      g.fillRect(leftX + 4, topY + panelH, wingW, 4);
      g.fillRect(leftX + wingW, topY + 4, 4, panelH);

      g.fillStyle = COL.cobalt;
      g.fillRect(leftX, topY, wingW, 28);
      g.fillStyle = COL.paper;
      g.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText('四阶巨物进阶图鉴', leftX + 12, topY + 14);

      var tiers = SW.TIERS;
      var showFoot = panelH >= 350;
      var bodyAvail = panelH - (showFoot ? 92 : 40);
      var rowH = Math.min(72, bodyAvail / 4);
      for (var i = 0; i < 4; i++) {
        var t = tiers[i];
        var ry = topY + 36 + i * rowH;
        // 首屏默认 1 阶高亮为「正在扛」，开局即有叙事代入感！
        var isCur = state.mode === 'TITLE'
          ? (i === 0)
          : (state.tierIndex === i || (i === 3 && state.isOvertime));
        var isDone = state.tiersCleared > i;
        var cardH = rowH - 6;

        g.fillStyle = isCur ? 'rgba(92, 174, 232, 0.22)' : (isDone ? 'rgba(229, 164, 20, 0.13)' : 'rgba(235, 227, 208, 0.48)');
        g.fillRect(leftX + 10, ry, wingW - 20, cardH);
        g.strokeStyle = isCur ? COL.cobalt : 'rgba(30, 35, 41, 0.32)';
        g.lineWidth = isCur ? 2 : 1;
        g.strokeRect(leftX + 10, ry, wingW - 20, cardH);

        drawMiniTierGlyph(g, i, leftX + 28, ry + cardH * 0.5, isCur);

        g.fillStyle = COL.ink;
        g.font = '900 ' + (cardH < 48 ? 11 : 12.5) + 'px ' + FONT_FAM;
        g.fillText(t.badge + ' · ' + t.name, leftX + 48, ry + cardH * 0.34);

        g.fillStyle = COL.inkSoft;
        g.font = '700 ' + (cardH < 48 ? 9.5 : 10.5) + 'px ' + FONT_FAM;
        var note = i === 0 ? '约7口 · 入门控浪' : (i === 1 ? '约9口 · 双杯冰美式' : (i === 2 ? '约12口 · 浮冰+厚奶盖' : '约14口 · 烫水键+一击破盾'));
        g.fillText(note, leftX + 48, ry + cardH * 0.72);

        g.textAlign = 'right';
        g.font = FONT_900_105;
        g.fillStyle = isDone ? COL.vermilion : (isCur ? COL.cobalt : '#8A8375');
        g.fillText(isDone ? '已喝穿' : (isCur ? '正在扛' : '待解锁'), leftX + wingW - 16, ry + cardH * 0.34);
        g.textAlign = 'left';
      }

      if (showFoot) {
        var footY = topY + panelH - 52;
        g.strokeStyle = COL.ink;
        g.lineWidth = 1;
        g.setLineDash([4, 4]);
        g.beginPath();
        g.moveTo(leftX + 10, footY);
        g.lineTo(leftX + wingW - 10, footY);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = COL.ink;
        g.font = FONT_800_11;
        g.fillText('操作：按住左键 /「吨！」/ 空格 灌水', leftX + 12, footY + 17);
        g.fillText('亮金区松手咽下 · A / D 或横滑拍飞', leftX + 12, footY + 35);
      }

      // RIGHT WING: 热敏小票风 · 今日消费清醒账单（预印 3 行带手绘小图标的甜饮黑名单！）
      g.fillStyle = '#F9F5EB';
      g.strokeStyle = COL.ink;
      g.lineWidth = 2;
      g.fillRect(rightX, topY, wingW, panelH);
      g.strokeRect(rightX, topY, wingW, panelH);
      g.fillStyle = COL.vermilion;
      g.fillRect(rightX + 4, topY + panelH, wingW, 4);
      g.fillRect(rightX + wingW, topY + 4, 4, panelH);

      g.fillStyle = COL.vermilion;
      g.fillRect(rightX, topY, wingW, 28);
      g.fillStyle = COL.paper;
      g.font = FONT_900_13;
      g.fillText('今日消费清醒账单', rightX + 12, topY + 14);
      g.textAlign = 'right';
      g.font = FONT_800_9;
      g.fillText('热敏小票 NO.090', rightX + wingW - 10, topY + 14);
      g.textAlign = 'left';

      g.fillStyle = COL.inkSoft;
      g.font = '700 11px ' + FONT_FAM;
      g.fillText('靠喝白开水已拒绝甜饮消费：', rightX + 14, topY + 45);

      g.fillStyle = COL.vermilion;
      g.font = '900 29px ' + FONT_FAM;
      g.fillText('立省 ¥' + state.savedMoney, rightX + 14, topY + 75);

      g.fillStyle = COL.cobalt;
      g.font = '800 11px ' + FONT_FAM;
      g.fillText('累计豪饮 ' + state.totalLiters.toFixed(1) + 'L  |  连抽 ' + state.batStreak + ' 杯', rightX + 14, topY + 101);

      // 热敏小票锯齿虚线分隔
      g.strokeStyle = 'rgba(30, 35, 41, 0.45)';
      g.lineWidth = 1.2;
      g.setLineDash([4, 3]);
      g.beginPath();
      g.moveTo(rightX + 12, topY + 116);
      g.lineTo(rightX + wingW - 12, topY + 116);
      g.stroke();
      g.setLineDash([]);

      g.fillStyle = COL.inkSoft;
      g.font = FONT_800_10;
      g.fillText('甜饮黑名单 · 拒买小票', rightX + 14, topY + 131);
      g.textAlign = 'right';
      g.fillText('已抽飞', rightX + wingW - 14, topY + 131);
      g.textAlign = 'left';

      var blacklist = [
        { kind: 'boba', name: '全糖芋泥波波 ¥32', count: state.battedByKind.boba, price: 32 },
        { kind: 'coffee', name: '买1送1冰美式 ¥27', count: state.battedByKind.coffee, price: 27 },
        { kind: 'cheese', name: '芝士厚奶盖 ¥40', count: state.battedByKind.cheese, price: 40 }
      ];
      var compactReceipt = panelH < 360;
      var itemGap = compactReceipt ? 31 : 36;
      var listStartY = topY + 146;

      for (var bi = 0; bi < blacklist.length; bi++) {
        var row = blacklist[bi];
        var by = listStartY + bi * itemGap;
        var rh = itemGap - 5;
        g.fillStyle = row.count > 0 ? 'rgba(216, 58, 42, 0.08)' : 'rgba(235, 227, 208, 0.48)';
        g.fillRect(rightX + 12, by, wingW - 24, rh);
        g.strokeStyle = row.count > 0 ? 'rgba(216, 58, 42, 0.35)' : 'rgba(30, 35, 41, 0.16)';
        g.lineWidth = 1;
        g.strokeRect(rightX + 12, by, wingW - 24, rh);

        drawMiniDrinkGlyph(g, row.kind, rightX + 26, by + rh * 0.52);

        g.fillStyle = row.count > 0 ? COL.ink : COL.inkSoft;
        g.font = '800 ' + (compactReceipt ? 10.5 : 11.5) + 'px ' + FONT_FAM;
        g.fillText('× ' + row.name, rightX + 41, by + rh * 0.5);

        g.textAlign = 'right';
        g.font = FONT_900_11;
        g.fillStyle = row.count > 0 ? COL.vermilion : '#8D8679';
        g.fillText('×' + row.count, rightX + wingW - 18, by + rh * 0.5);
        g.textAlign = 'left';
      }

      // 下方虚线 + 实时击飞明细或小票注脚
      var div2Y = listStartY + blacklist.length * itemGap + 4;
      if (div2Y < topY + panelH - 42) {
        g.strokeStyle = 'rgba(30, 35, 41, 0.38)';
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.moveTo(rightX + 12, div2Y);
        g.lineTo(rightX + wingW - 12, div2Y);
        g.stroke();
        g.setLineDash([]);

        if (state.savedLog.length === 0) {
          g.fillStyle = COL.inkSoft;
          g.font = '700 10.5px ' + FONT_FAM;
          g.fillText('横甩或 80% 黄金哈气波可震碎甜饮', rightX + 14, div2Y + 18);
          if (div2Y + 38 < topY + panelH - 36) {
            g.fillText('连抽 6 杯触发「店员投降·补水包」!', rightX + 14, div2Y + 36);
          }
        } else {
          g.font = '700 10.5px ' + FONT_FAM;
          for (var li = 0; li < state.savedLog.length && li < 4; li++) {
            var item = state.savedLog[li];
            var iy = div2Y + 16 + li * 20;
            if (iy > topY + panelH - 38) break;
            g.fillStyle = COL.ink;
            g.textAlign = 'left';
            g.fillText('• 已拒 ' + item.name, rightX + 14, iy);
            g.fillStyle = COL.vermilion;
            g.textAlign = 'right';
            g.fillText('+¥' + item.price, rightX + wingW - 14, iy);
          }
          g.textAlign = 'left';
        }
      }

      // 底部热敏纸锯齿纹装饰线
      var zigY = topY + panelH - 29;
      g.strokeStyle = 'rgba(216, 58, 42, 0.30)';
      g.lineWidth = 1;
      g.beginPath();
      for (var zx = rightX + 12; zx < rightX + wingW - 12; zx += 8) {
        g.moveTo(zx, zigY);
        g.lineTo(zx + 4, zigY + 3);
        g.lineTo(zx + 8, zigY);
      }
      g.stroke();

      g.fillStyle = COL.inkSoft;
      g.font = FONT_800_10;
      var wingGoldMin = SW.physics.getGoldMin(state);
      var motto = state.fever >= 3 ? '气场全开：店员已开始怀疑人生' : (state.isOvertime ? '飞升加时：1.5× 功力冲榜中！' : ('秘诀：按住灌水 → ' + wingGoldMin + '%-96% 亮金区松手咽下'));
      g.fillText(motto, rightX + 14, topY + panelH - 13);

      g.restore();
    }

    function drawClassroomBackdrop(state) {
      if (state.mode === 'TITLE') return;
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 82, 184, 0.18)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(26, 82);
      ctx.lineTo(350, 82);
      ctx.stroke();

      ctx.fillStyle = 'rgba(22, 82, 184, 0.28)';
      ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('课间补水档案 NO.090', 356, 98);
      ctx.restore();
    }

    function drawTitleBackdrop() {
      // 12 瓣放射纹与半调圆徽章已在 resize 时预烘焙进 titleBgCanvas，此处零每帧开销！
    }

    // ==================== 蓝白校服 + 永不消失粗黑框眼镜 + 喉结吞咽主角 ====================

    function drawProtagonist(state) {
      var mx = state.mouthX;
      var my = state.mouthY;
      var headX = mx - 26;
      var headY = my - 22;
      var cheekFrac = Math.min(1.06, state.mouth / 100);
      var coughOff = state.coughTimer > 0 ? Math.sin(state.coughTimer * 52) * 3 : 0;

      var tiltHead = state.pouring
        ? (-0.11 - Math.min(0.12, cheekFrac * 0.12))
        : (state.charState === 'GOLDEN' || state.charState === 'GODLIKE' ? -0.18 : (state.charState === 'SMASHED' ? 0.16 : -0.02));

      // 1. 躯干与立领（后由课桌前景盖板在 DESK_Y=494 处零开销自然裁切，绝不压「吨！」圆戳！）
      ctx.save();
      ctx.translate(headX + coughOff, headY + 64);

      // 孔版错印钴蓝底影
      ctx.fillStyle = 'rgba(22, 82, 184, 0.18)';
      drawRoundRectPath(ctx, -56, -4, 116, 124, 24);
      ctx.fill();

      // 蓝白校服运动外套主躯干
      ctx.fillStyle = COL.white;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.8;
      drawRoundRectPath(ctx, -58, -6, 114, 124, 24);
      ctx.fill();
      ctx.stroke();

      // 校服双肩钴蓝运动条 + 中缝拉链
      ctx.fillStyle = COL.cobalt;
      ctx.fillRect(-56, 8, 17, 104);
      ctx.fillRect(37, 8, 17, 104);
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, 112);
      ctx.stroke();

      // 胸前朱砂「强者」校园胸章
      ctx.fillStyle = COL.vermilion;
      ctx.fillRect(-35, 22, 26, 15);
      ctx.strokeRect(-35, 22, 26, 15);
      ctx.fillStyle = COL.white;
      ctx.font = '900 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('强者', -22, 29.5);

      // 脖子 + 可见喉结上下滑移（吞咽时明显下沉回弹！）
      var throatDrop = state.throatAnim > 0 ? Math.sin(state.throatAnim * Math.PI) * 8.5 : 0;
      ctx.fillStyle = '#F7E5D0';
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.4;
      drawRoundRectPath(ctx, -13, -24, 26, 32, 7);
      ctx.fill();
      ctx.stroke();
      // 喉结轮廓线 + 阴影点
      ctx.fillStyle = 'rgba(22, 82, 184, 0.22)';
      ctx.beginPath();
      ctx.arc(3, -9 + throatDrop, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-3, -12 + throatDrop);
      ctx.quadraticCurveTo(5, -8 + throatDrop, 8, -12 + throatDrop);
      ctx.stroke();

      // 校服钴蓝立领双翻角
      ctx.fillStyle = COL.cobalt;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-25, -4);
      ctx.lineTo(-10, 11);
      ctx.lineTo(-14, -15);
      ctx.closePath();
      ctx.moveTo(25, -4);
      ctx.lineTo(10, 11);
      ctx.lineTo(14, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // 2. 头部 + 鼓腮 + 7+ 态表情 + 永不消失粗黑框眼镜
      ctx.save();
      ctx.translate(headX + coughOff, headY);
      ctx.rotate(tiltHead);

      var puff = Math.max(0, cheekFrac * 14 + state.cheekSquash * 16);
      if (state.charState === 'CHOKE') puff = 5;

      // 孔版蓝错印头影
      ctx.fillStyle = 'rgba(22, 82, 184, 0.16)';
      ctx.beginPath();
      ctx.ellipse(3, 3, 38 + puff * 0.45, 42, 0, 0, Math.PI * 2);
      ctx.fill();

      // 脸型轮廓（含实时充气鼓腮）
      ctx.fillStyle = state.heat > 72 ? '#F7D2BA' : COL.skin;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-36, -14);
      ctx.bezierCurveTo(-38, -46, 38, -46, 36, -14);
      ctx.bezierCurveTo(40 + puff, 7, 34 + puff * 0.9, 41, 0, 41);
      ctx.bezierCurveTo(-34 - puff * 0.9, 41, -40 - puff, 7, -36, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 鼓腮透水可视化
      if (cheekFrac > 0.14) {
        var cheekCol = cheekFrac >= 0.97 ? 'rgba(216, 58, 42, 0.36)'
          : (cheekFrac >= 0.80 ? 'rgba(229, 164, 20, 0.38)' : 'rgba(92, 174, 232, 0.38)');
        ctx.fillStyle = cheekCol;
        ctx.beginPath();
        ctx.ellipse(-22 - puff * 0.32, 18, 10 + puff * 0.45, 9 + puff * 0.32, -0.15, 0, Math.PI * 2);
        ctx.ellipse(22 + puff * 0.35, 18, 11 + puff * 0.48, 9 + puff * 0.35, 0.15, 0, Math.PI * 2);
        ctx.fill();
        if (cheekFrac > 0.82) {
          ctx.strokeStyle = COL.vermilion;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-26, -24); ctx.lineTo(-20, -22); ctx.lineTo(-22, -16);
          ctx.moveTo(-16, -26); ctx.lineTo(-18, -20); ctx.lineTo(-12, -18);
          ctx.stroke();
        }
      }

      // 红温额头红晕（heat > 60%）
      if (state.heat > 60 && state.mode === 'PLAYING') {
        var flushA = Math.min(0.42, ((state.heat - 60) / 40) * 0.42);
        ctx.fillStyle = 'rgba(216, 58, 42,' + flushA.toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(0, -18, 30, 13, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 理工学霸碎发（由弹性 hairBlow 驱动黄金/神级「哈——!」向后吹飞刘海！）
      var hairBlow = -Math.max(state.hairBlow, (state.charState === 'GOLDEN' || state.charState === 'GODLIKE') ? 0.85 : 0) * 10;
      ctx.fillStyle = COL.ink;
      ctx.beginPath();
      ctx.moveTo(-38, -10);
      ctx.quadraticCurveTo(-42, -44, -12, -50);
      ctx.lineTo(-4 + hairBlow, -60);
      ctx.lineTo(4, -48);
      ctx.lineTo(14 + hairBlow * 0.85, -58);
      ctx.lineTo(20, -45);
      ctx.quadraticCurveTo(42, -42, 38, -10);
      ctx.lineTo(29, -23);
      ctx.lineTo(18 + hairBlow * 0.3, -12);
      ctx.lineTo(10, -25);
      ctx.lineTo(-1 + hairBlow * 0.3, -11);
      ctx.lineTo(-14, -24);
      ctx.lineTo(-24 + hairBlow * 0.2, -13);
      ctx.lineTo(-32, -21);
      ctx.closePath();
      ctx.fill();

      // 左耳
      ctx.fillStyle = COL.skin;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-37, 0, 6.5, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
      ctx.stroke();

      // 3. 7+ 态眼神 + 永不消失的招牌粗黑框眼镜（Item 2 硬保证！）
      drawEyesAndPersistentGlasses(ctx, state);

      // 4. 嘴巴 + 双孔花洒
      drawMouthExpression(ctx, state, puff);

      // 砸脸红肿包 + 眩晕星
      if (state.charState === 'SMASHED') {
        ctx.fillStyle = COL.vermilion;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(10, -42, 10, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        for (var st = 0; st < 3; st++) {
          var sa = state.elapsed * 7 + st * 2.1;
          drawFourPointStar(ctx, Math.cos(sa) * 30, -54 + Math.sin(sa) * 8, 5.2, COL.gold, COL.ink);
        }
      }

      // 红温冒烟太阳穴蒸汽
      if (state.heat > 65 && state.mode === 'PLAYING') {
        ctx.strokeStyle = COL.vermilion;
        ctx.lineWidth = 2;
        for (var sm = 0; sm < 2; sm++) {
          var sx = -32 + sm * 64;
          var sy = -30 - ((state.elapsed * 32 + sm * 14) % 22);
          ctx.beginPath();
          ctx.moveTo(sx, sy + 10);
          ctx.quadraticCurveTo(sx - 5, sy + 5, sx, sy);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    function drawEyesAndPersistentGlasses(g, state) {
      var st = state.charState;
      var glassesTilt = Math.abs(state.glassesTilt) > 0.004
        ? state.glassesTilt
        : (st === 'CHOKE' ? 0.16 : (st === 'SMASHED' ? -0.22 : 0));
      var glassesDropY = (st === 'CHOKE' || st === 'SMASHED') ? 3.5 : 0;

      g.save();
      g.translate(0, glassesDropY);
      g.rotate(glassesTilt);

      // 1) 镜片半透明底色（全状态始终存在！）
      g.fillStyle = st === 'GODLIKE' ? 'rgba(22, 82, 184, 0.24)' : 'rgba(255, 253, 247, 0.80)';
      drawRoundRectPath(g, -29, -13, 24, 19, 4);
      g.fill();
      drawRoundRectPath(g, 5, -13, 24, 19, 4);
      g.fill();

      // 2) 各状态专属喜剧眼神（全部绘制在镜框内部/边缘！）
      g.strokeStyle = COL.ink;
      g.fillStyle = COL.ink;
      if (st === 'CHOKE') {
        // 呛水螺旋蚊香眼 @_@
        var spX = [-17, 17];
        for (var s = 0; s < 2; s++) {
          g.lineWidth = 1.9;
          g.beginPath();
          for (var a = 0; a < 16; a++) {
            var rad = a * 0.45;
            var r = a * 0.42;
            var px = spX[s] + Math.cos(rad) * r;
            var py = -3.5 + Math.sin(rad) * r;
            if (a === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.stroke();
        }
      } else if (st === 'SMASHED') {
        // 砸脸 > < 挤眼
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(-23, -8); g.lineTo(-13, -3.5); g.lineTo(-23, 1);
        g.moveTo(23, -8); g.lineTo(13, -3.5); g.lineTo(23, 1);
        g.stroke();
      } else if (st === 'WEAK_SIP') {
        // 弱者抿水：心虚斜眼看框外 + 腮红斜杠！
        g.fillStyle = COL.ink;
        g.beginPath();
        g.arc(-24, -2, 3.0, 0, Math.PI * 2);
        g.arc(10, -2, 3.0, 0, Math.PI * 2);
        g.fill();
        // 娇羞微弯上眼睑
        g.lineWidth = 2.0;
        g.beginPath();
        g.moveTo(-27, -7); g.quadraticCurveTo(-17, -10, -7, -6);
        g.moveTo(7, -7); g.quadraticCurveTo(17, -10, 27, -6);
        g.stroke();
        // 害羞红晕斜线
        g.strokeStyle = COL.vermilion;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(-25, 10); g.lineTo(-21, 14);
        g.moveTo(-19, 10); g.lineTo(-15, 14);
        g.moveTo(15, 10); g.lineTo(19, 14);
        g.moveTo(21, 10); g.lineTo(25, 14);
        g.stroke();
      } else if (st === 'GODLIKE') {
        // 神级贴边：镜片上半冷峻暗影 + 犀利白眸
        g.fillStyle = 'rgba(30, 35, 41, 0.56)';
        g.fillRect(-28, -12, 22, 8.5);
        g.fillRect(6, -12, 22, 8.5);
        g.fillStyle = COL.white;
        g.beginPath();
        g.arc(-14, -2, 2.4, 0, Math.PI * 2);
        g.arc(20, -2, 2.4, 0, Math.PI * 2);
        g.fill();
      } else if (st === 'GOLDEN') {
        // 黄金大口：通透爽朗大眼
        g.beginPath();
        g.arc(-15, -3, 3.6, 0, Math.PI * 2);
        g.arc(19, -3, 3.6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = COL.white;
        g.beginPath();
        g.arc(-16.2, -4.4, 1.3, 0, Math.PI * 2);
        g.arc(17.8, -4.4, 1.3, 0, Math.PI * 2);
        g.fill();
      } else {
        // 冷面死鱼眼（IDLE）-> 首屏右上斜睨波波 -> 倾倒睁大（POURING）-> 狠厉挥桶（SWING_FIERCE）
        var openAmt = st === 'POURING' ? Math.min(1, state.mouth / 88) : (st === 'SWING_FIERCE' ? 0.65 : 0);
        var lidY = -6.5 - openAmt * 4.5;
        var titleSideEye = state.mode === 'TITLE' && state.titleTease.active && state.titleTease.alpha > 0.25;
        var lookX = titleSideEye ? 4.6 : (state.pouring ? 1.5 : 0);
        var lookY = titleSideEye ? -3.8 : (state.pouring ? -3.5 : -2.2);
        g.fillStyle = COL.ink;
        g.beginPath();
        g.arc(-15 + lookX, lookY, st === 'HOT_STRESS' ? 2.6 : (3.0 + openAmt * 0.8), 0, Math.PI * 2);
        g.arc(19 + lookX, lookY, st === 'HOT_STRESS' ? 2.6 : (3.0 + openAmt * 0.8), 0, Math.PI * 2);
        g.fill();
        // 死鱼眼水平上眼皮
        g.fillStyle = COL.skin;
        g.fillRect(-27, -12, 20, Math.max(2, lidY + 12));
        g.fillRect(7, -12, 20, Math.max(2, lidY + 12));
        g.strokeStyle = COL.ink;
        g.lineWidth = 2.3;
        g.beginPath();
        g.moveTo(-27, lidY); g.lineTo(-7, lidY);
        g.moveTo(7, lidY); g.lineTo(27, lidY);
        g.stroke();
      }

      // 3) 镜片斜反光细条
      g.strokeStyle = 'rgba(92, 174, 232, 0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-25, -9); g.lineTo(-19, -3);
      g.moveTo(9, -9); g.lineTo(15, -3);
      g.stroke();

      // 4) 招牌粗黑框眼镜（3.4px 墨线，7 态永不消失！）
      g.strokeStyle = COL.ink;
      g.lineWidth = 3.4;
      drawRoundRectPath(g, -29, -13, 24, 19, 4);
      g.stroke();
      drawRoundRectPath(g, 5, -13, 24, 19, 4);
      g.stroke();
      g.beginPath();
      g.moveTo(-5, -5); g.lineTo(5, -5);
      g.moveTo(-29, -5); g.lineTo(-37, -3);
      g.moveTo(29, -5); g.lineTo(35, -3);
      g.stroke();

      // 5) 粗眉（贴在镜框上方显神气）
      if (st !== 'WEAK_SIP') {
        g.lineWidth = 2.6;
        g.beginPath();
        var browInY = (st === 'HOT_STRESS' || st === 'SWING_FIERCE') ? -15 : -17;
        g.moveTo(-28, -19); g.lineTo(-6, browInY);
        g.moveTo(28, -19); g.lineTo(6, browInY);
        g.stroke();
      }

      // 6) 黄金/神级爆白十字芒 + 首屏小剧场吓退奶茶反光芒！
      if (st === 'GODLIKE' || state.glintTimer > 0) {
        var gp = state.glintTimer > 0 ? Math.min(1, state.glintTimer / 0.35) : 1;
        drawFourPointStar(g, -21, -8, 19 * gp, COL.white, COL.gold);
        drawFourPointStar(g, 23, -7, 23 * gp, COL.white, COL.cobalt);
      } else if (st === 'GOLDEN') {
        drawFourPointStar(g, 22, -8, 14, COL.white, COL.cobalt);
      } else if (state.mode === 'TITLE' && state.titleTease.glint > 0.05) {
        var tg = state.titleTease.glint;
        drawFourPointStar(g, 24, -7, 24 * tg, COL.white, COL.cobalt);
        drawFourPointStar(g, -20, -8, 14 * tg, COL.white, COL.water);
      }

      // 紧张冷汗滴
      if ((st === 'POURING' && state.mouth > 86) || (state.heat > 72 && state.mode === 'PLAYING')) {
        g.fillStyle = COL.water;
        g.strokeStyle = COL.ink;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(-33, -22);
        g.quadraticCurveTo(-38, -12, -33, -10);
        g.quadraticCurveTo(-28, -12, -33, -22);
        g.fill();
        g.stroke();
      }

      g.restore();
    }

    function drawMouthExpression(g, state, puff) {
      var st = state.charState;
      g.save();
      g.strokeStyle = COL.ink;
      g.lineWidth = 2.5;

      if (st === 'CHOKE') {
        g.fillStyle = COL.vermilion;
        g.beginPath();
        g.ellipse(8, 22, 10, 12, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();

        // 双孔高压花洒喷水弧
        g.strokeStyle = COL.cobalt;
        g.lineWidth = 4.8;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(2, 8);
        g.quadraticCurveTo(-32, -16, -58, 22);
        g.moveTo(12, 8);
        g.quadraticCurveTo(44, -16, 70, 22);
        g.stroke();
        g.strokeStyle = COL.white;
        g.lineWidth = 1.8;
        g.setLineDash([5, 5]);
        g.stroke();
        g.setLineDash([]);
      } else if (st === 'GOLDEN' || st === 'GODLIKE') {
        g.fillStyle = st === 'GODLIKE' ? COL.gold : COL.vermilion;
        g.beginPath();
        g.ellipse(12, 20, 12.5, 9.5, -0.08, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = COL.white;
        g.fillRect(3, 13, 18, 3.8);
      } else if (st === 'WEAK_SIP') {
        g.fillStyle = COL.vermilion;
        g.beginPath();
        g.arc(10, 22, 4.0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      } else if (state.pouring) {
        // 接水张口（与水柱精准对接）
        g.fillStyle = COL.vermilion;
        g.beginPath();
        g.ellipse(18, 20, 8.5, 7.5, -0.15, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = COL.water;
        g.beginPath();
        g.arc(18, 22, 5.5, 0, Math.PI);
        g.fill();
      } else if (state.mouth > 8) {
        g.beginPath();
        g.moveTo(1, 22);
        g.quadraticCurveTo(11, 19 - puff * 0.16, 21, 22);
        g.stroke();
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(-1, 22, 3.5, -0.9, 0.9);
        g.stroke();
        g.beginPath();
        g.arc(23, 22, 3.5, Math.PI - 0.9, Math.PI + 0.9);
        g.stroke();
      } else {
        // 强者冷面微勾嘴
        g.beginPath();
        g.moveTo(0, 22);
        g.quadraticCurveTo(12, 24, 22, 20);
        g.stroke();
      }
      g.restore();
    }

    // ==================== 真实弯曲双臂托桶（远侧托臂 + 近侧主臂 / 兰花指） ====================

    function getGripWorldPoints(state, spec) {
      var pv = SW.physics.getContainerPivot(state);
      var cs = Math.cos(pv.rotRad);
      var sn = Math.sin(pv.rotRad);

      // 近侧左手扶托点（容器左下侧底托位，让左臂自然弯在胸腹下方，绝不横切脖颈！）
      var fLx = -spec.bodyW * 0.42;
      var fLy = pv.baseY - spec.bodyH * 0.14;
      // 远侧右手托举点（容器右侧壁 / 提手 / 饮水机机身侧）
      var bLx = spec.bodyW * 0.48;
      var bLy = pv.baseY + (spec.isDispenser ? 20 : -spec.bodyH * 0.34);

      gripOut.frontX = pv.x + fLx * cs - fLy * sn;
      gripOut.frontY = pv.y + fLx * sn + fLy * cs;
      gripOut.backX = pv.x + bLx * cs - bLy * sn;
      gripOut.backY = pv.y + bLx * sn + bLy * cs;
      return gripOut;
    }

    function drawUniformSleeveArm(g, sx, sy, cx, cy, hx, hy) {
      g.save();
      g.lineCap = 'round';
      g.lineJoin = 'round';
      // 外粗墨线
      g.strokeStyle = COL.ink;
      g.lineWidth = 17;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx, cy, hx, hy);
      g.stroke();
      // 校服白色衣袖
      g.strokeStyle = COL.white;
      g.lineWidth = 11.8;
      g.stroke();
      // 钴蓝运动袖杠
      g.strokeStyle = COL.cobalt;
      g.lineWidth = 3.0;
      g.beginPath();
      g.moveTo(sx, sy - 2.5);
      g.quadraticCurveTo(cx, cy - 2.5, hx, hy - 2.5);
      g.stroke();

      // 真实紧握拳头
      g.fillStyle = COL.skin;
      g.strokeStyle = COL.ink;
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(hx, hy, 9.2, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      // 指节纹
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(hx - 2, hy, 4.0, -0.7, 1.3);
      g.stroke();
      g.restore();
    }

    function drawBackArm(state, spec, deskLocalY) {
      // 仅在 4.5L/18.9L/38.8L 巨物阶段伸出远侧托底副臂，1.5L 瓶单臂利落稳托绝无孤立手指露出！
      if (spec.index < 1) return;
      var headX = state.mouthX - 26;
      var headY = state.mouthY - 22;
      var grips = getGripWorldPoints(state, spec);
      var shX = headX + 42;
      var shY = headY + 78;
      var elbowX = (shX + grips.backX) * 0.5 + 18;
      var elbowY = Math.min(deskLocalY - 8, Math.max(shY + 26, grips.backY + 32));
      drawUniformSleeveArm(ctx, shX, shY, elbowX, elbowY, grips.backX, grips.backY);
    }

    function drawFrontArmOrPinky(state, spec, deskLocalY) {
      var headX = state.mouthX - 26;
      var headY = state.mouthY - 22;

      // 1) 右肩主力弯曲托桶臂（自然连接右肩与瓶身，绝不遮挡胸口「强者」徽章与立领）
      var grips = getGripWorldPoints(state, spec);
      var rShX = headX + 36;
      var rShY = headY + 74;
      var rElbowX = (rShX + grips.frontX) * 0.5 + 8;
      var rElbowY = Math.min(deskLocalY - 12, Math.max(rShY + 20, grips.frontY + 26));
      drawUniformSleeveArm(ctx, rShX, rShY, rElbowX, rElbowY, grips.frontX, grips.frontY);

      // 2) 左肩手臂：WEAK_SIP 翘起左下兰花指；正常时自然垂曲撑桌
      var lShX = headX - 44;
      var lShY = headY + 78;
      if (state.pinkyTimer > 0) {
        // 兰花指小手置于主角左下胸口空位（距嘴侧量杯留足 >=16px 纯白空域，绝不蹭量杯！）
        var px = headX - 26;
        var py = headY + 88;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(lShX + 2, lShY + 12);
        ctx.quadraticCurveTo(lShX - 4, py + 12, px, py);
        ctx.stroke();
        ctx.strokeStyle = COL.white;
        ctx.lineWidth = 9.5;
        ctx.stroke();

        ctx.translate(px, py);
        ctx.rotate(-0.12);
        ctx.fillStyle = COL.skin;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 2.2;
        drawRoundRectPath(ctx, -8, -6, 16, 14, 5);
        ctx.fill();
        ctx.stroke();
        // 精致翘起的小拇指（高度严控在 py - 18，远离上方量杯！）
        ctx.beginPath();
        ctx.moveTo(-6, -2);
        ctx.bezierCurveTo(-15, -7, -15, -17, -8, -19);
        ctx.bezierCurveTo(-4, -20, -3, -14, -6, -9);
        ctx.stroke();
        drawFourPointStar(ctx, -15, -17, 4.8, COL.vermilion);
        ctx.restore();
      } else {
        drawUniformSleeveArm(ctx, lShX, lShY, lShX - 14, Math.min(deskLocalY - 12, lShY + 26), lShX - 2, Math.min(deskLocalY - 4, lShY + 42));
      }
    }

    // ==================== 收肩螺纹盖 PET 瓶 / 提手桶 / 蓝桶 / 4 阶立式饮水机 ====================

    function traceBottleInnerPath(g, spec) {
      var hw = spec.bodyW * 0.5;
      var bh = spec.bodyH;
      var nw = spec.neckW * 0.5;
      var nh = spec.neckH;

      g.beginPath();
      g.moveTo(-hw + 5, 0);
      g.lineTo(hw - 5, 0);
      g.quadraticCurveTo(hw, 0, hw, -7);
      g.lineTo(hw, -bh * 0.82);
      g.quadraticCurveTo(hw, -bh * 0.96, nw, -bh);
      g.lineTo(nw, -(bh + nh));
      g.lineTo(-nw, -(bh + nh));
      g.lineTo(-nw, -bh);
      g.quadraticCurveTo(-hw, -bh * 0.96, -hw, -bh * 0.82);
      g.lineTo(-hw, -7);
      g.quadraticCurveTo(-hw, 0, -hw + 5, 0);
      g.closePath();
    }

    function drawDispenserCabinet(g, state, spec) {
      var cw = spec.bodyW + 14;
      var ch = spec.cabH;
      var x0 = -cw * 0.5;
      var y0 = -2;

      // 孔版错印底影
      g.fillStyle = 'rgba(22, 82, 184, 0.16)';
      drawRoundRectPath(g, x0 + 5, y0 + 4, cw, ch, 8);
      g.fill();

      // 烤漆铁皮机身
      g.fillStyle = '#F7F3EA';
      g.strokeStyle = COL.ink;
      g.lineWidth = 3;
      drawRoundRectPath(g, x0, y0, cw, ch, 8);
      g.fill();
      g.stroke();

      // 顶部聪明座托环
      g.fillStyle = COL.cobalt;
      drawRoundRectPath(g, -spec.bodyW * 0.45, y0 - 6, spec.bodyW * 0.90, 12, 4);
      g.fill();
      g.stroke();

      // 接水凹槽
      g.fillStyle = '#E2DDD1';
      drawRoundRectPath(g, x0 + 12, y0 + 14, 58, 48, 5);
      g.fill();
      g.stroke();

      // 红蓝双开关（红键烫水预警闪烁，蓝键冷水）
      var hotBlink = state.hotState === 'WARN' && Math.floor(state.elapsed * 18) % 2 === 0;
      g.fillStyle = state.hotState === 'BLUE' ? COL.vermilion : (hotBlink ? '#FFEB3B' : '#FF2414');
      drawRoundRectPath(g, x0 + 18, y0 + 19, 20, 23, 3);
      g.fill();
      g.stroke();
      g.fillStyle = hotBlink ? COL.ink : COL.white;
      g.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('热', x0 + 28, y0 + 31);

      g.fillStyle = COL.cobalt;
      drawRoundRectPath(g, x0 + 44, y0 + 19, 20, 23, 3);
      g.fill();
      g.stroke();
      g.fillStyle = COL.white;
      g.fillText('冷', x0 + 54, y0 + 31);

      // 顶部指示灯
      g.fillStyle = state.hotState === 'BLUE' ? COL.vermilion : (hotBlink ? COL.gold : '#FF1A00');
      g.beginPath();
      g.arc(x0 + 28, y0 + 10, 3.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = COL.water;
      g.beginPath();
      g.arc(x0 + 54, y0 + 10, 3.6, 0, Math.PI * 2);
      g.fill();

      // 沥水格栅
      g.fillStyle = COL.ink;
      g.fillRect(x0 + 15, y0 + 53, 52, 5);

      // 鲜红公物双框印戳「公物禁搬」
      g.save();
      g.translate(x0 + cw - 40, y0 + 46);
      g.rotate(-0.14);
      g.fillStyle = 'rgba(244, 239, 228, 0.94)';
      g.strokeStyle = COL.vermilion;
      g.lineWidth = 2.2;
      g.fillRect(-26, -23, 52, 46);
      g.strokeRect(-26, -23, 52, 46);
      g.lineWidth = 1;
      g.strokeRect(-22, -19, 44, 38);
      g.fillStyle = COL.vermilion;
      g.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      g.fillText('公物', 0, -8);
      g.fillText('禁搬', 0, 9);
      g.restore();

      if (state.isOvertime) {
        g.fillStyle = COL.gold;
        g.strokeStyle = COL.ink;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x0 + 28, y0 + ch - 14, 11, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = COL.ink;
        g.font = '900 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        g.fillText('超压', x0 + 28, y0 + ch - 14);
      }

      // 底部防滑脚垫
      g.fillStyle = COL.ink;
      g.fillRect(x0 + 10, y0 + ch - 2, 18, 6);
      g.fillRect(x0 + cw - 28, y0 + ch - 2, 18, 6);
    }

    function drawVerletPowerCord(state) {
      var n = state.cordCount;
      ctx.save();
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(state.cordX[0], state.cordY[0]);
      for (var i = 1; i < n; i++) {
        ctx.lineTo(state.cordX[i], state.cordY[i]);
      }
      ctx.stroke();

      var ex = state.cordX[n - 1];
      var ey = state.cordY[n - 1];
      var px = state.cordX[n - 2];
      var py = state.cordY[n - 2];
      var ang = Math.atan2(ey - py, ex - px);

      ctx.translate(ex, ey);
      ctx.rotate(ang);
      ctx.fillStyle = COL.ink;
      drawRoundRectPath(ctx, -2, -7, 13, 14, 3);
      ctx.fill();
      ctx.strokeStyle = '#C8D0D8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(11, -4); ctx.lineTo(19, -5);
      ctx.moveTo(11, 0); ctx.lineTo(21, 0);
      ctx.moveTo(11, 4); ctx.lineTo(19, 5);
      ctx.stroke();
      ctx.restore();
    }

    function drawContainer(state, spec) {
      var pv = SW.physics.getContainerPivot(state);
      var hw = spec.bodyW * 0.5;
      var bh = spec.bodyH;
      var nw = spec.neckW * 0.5;
      var nh = spec.neckH;

      var popScale = state.crushTimer > 0 ? (1 + Math.sin((state.crushTimer / 0.68) * Math.PI) * 0.14) : 1;
      // 面积守恒弹簧 squash & stretch；下方进入世界重力液面坐标系前立即逆缩放，保证水平液面 0 剪切歪斜！
      var sq = state.containerSquash || 0;
      var sqX = Math.abs(sq) > 0.002 ? (1 + sq * 0.22) : 1;
      var sqY = sqX !== 1 ? (1 / sqX) : 1;

      ctx.save();
      ctx.translate(pv.x, pv.y);
      if (popScale !== 1) ctx.scale(popScale, popScale);

      // 挥桶速度弧残影
      if (pv.swingProg > 0.1) {
        ctx.save();
        ctx.strokeStyle = COL.cobalt;
        ctx.globalAlpha = pv.swingProg * 0.45;
        ctx.lineWidth = 3.8;
        for (var sm = 0; sm < 3; sm++) {
          ctx.beginPath();
          ctx.arc(0, -34, 86 + sm * 20, state.swingDir > 0 ? -0.9 : 2.3, state.swingDir > 0 ? 0.5 : 3.8);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.rotate(pv.rotRad);
      ctx.translate(0, pv.baseY);
      if (sqX !== 1) ctx.scale(sqX, sqY);

      if (spec.isDispenser) {
        drawDispenserCabinet(ctx, state, spec);
      }

      var bottlePath = tierBottlePaths ? tierBottlePaths[spec.index] : null;

      // 孔版错印容器背影
      ctx.save();
      ctx.translate(4, 3);
      ctx.fillStyle = 'rgba(22, 82, 184, 0.14)';
      if (bottlePath) {
        ctx.fill(bottlePath);
      } else {
        traceBottleInnerPath(ctx, spec);
        ctx.fill();
      }
      ctx.restore();

      // 容器透亮背底
      ctx.fillStyle = spec.index >= 2 ? 'rgba(206, 234, 252, 0.56)' : 'rgba(255, 253, 247, 0.76)';
      if (bottlePath) {
        ctx.fill(bottlePath);
      } else {
        traceBottleInnerPath(ctx, spec);
        ctx.fill();
      }

      // ====== 真双向世界重力自由液面（clip 锁住压扁瓶腔 -> 立即逆缩放消除非等比剪切 -> rotate(-rotRad) 保持严格世界水平！） ======
      if (state.containerFill > 0.004) {
        ctx.save();
        if (bottlePath) {
          ctx.clip(bottlePath);
        } else {
          traceBottleInnerPath(ctx, spec);
          ctx.clip();
        }

        // 撤销瓶身非等比压扁，绝不对世界水平液面产生任何剪切歪斜！
        if (sqX !== 1) ctx.scale(1 / sqX, 1 / sqY);
        // 旋回世界重力水平坐标系（+x 右，+y 向下）
        ctx.rotate(-pv.rotRad);

        var surfY = state.lutSample.surfaceY;
        var span = Math.hypot(spec.bodyW, spec.bodyH + spec.neckH) * 0.72 + 40;
        var xL = Math.min(-span * 0.45, state.lutSample.xL - 10);
        var xR = Math.max(span * 0.45, state.lutSample.xR + 10);

        // 主液体轮廓：waveH[i] > 0 表示水面物理向上抬升 -> 画在 surfY - waveH[i]！
        ctx.beginPath();
        ctx.moveTo(-span, surfY - state.waveH[0]);
        for (var wi = 0; wi < 16; wi++) {
          var u = wi / 15;
          var wx = xL + u * (xR - xL);
          var wy = surfY - state.waveH[wi];
          ctx.lineTo(wx, wy);
        }
        ctx.lineTo(span, surfY - state.waveH[15]);
        ctx.lineTo(span, span + 60);
        ctx.lineTo(-span, span + 60);
        ctx.closePath();

        // 孔版双色分带液体
        ctx.fillStyle = 'rgba(92, 174, 232, 0.90)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(-span, surfY + 18 - state.waveH[0] * 0.7);
        for (var wd = 0; wd < 16; wd++) {
          var wxd = xL + (wd / 15) * (xR - xL);
          var wyd = surfY + 18 - state.waveH[wd] * 0.7;
          ctx.lineTo(wxd, wyd);
        }
        ctx.lineTo(span, surfY + 18 - state.waveH[15] * 0.7);
        ctx.lineTo(span, span + 60);
        ctx.lineTo(-span, span + 60);
        ctx.closePath();
        ctx.fillStyle = 'rgba(22, 82, 184, 0.72)';
        ctx.fill();

        // 3/4 阶透明巨桶 / 饮水机水胆：孔版半调水花层（真实印刷网点水纹质感！）
        if (spec.index >= 2 && htCobalt) {
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = htCobalt;
          ctx.fillRect(-span, surfY + 2, span * 2, 34);
          ctx.restore();
        }

        // 折射斜光带
        ctx.fillStyle = 'rgba(255, 253, 247, 0.20)';
        ctx.beginPath();
        ctx.moveTo(-span * 0.42, surfY + 8);
        ctx.lineTo(-span * 0.14, surfY + 8);
        ctx.lineTo(-span * 0.34, surfY + spec.bodyH);
        ctx.lineTo(-span * 0.62, surfY + spec.bodyH);
        ctx.closePath();
        ctx.fill();

        // 弯月面白色浪峰高光线（严格使用 surfY - waveH[i]！）
        ctx.strokeStyle = COL.white;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-span, surfY - state.waveH[0]);
        for (var w2 = 0; w2 < 16; w2++) {
          var wx2 = xL + (w2 / 15) * (xR - xL);
          var wy2 = surfY - state.waveH[w2];
          ctx.lineTo(wx2, wy2);
        }
        ctx.lineTo(span, surfY - state.waveH[15]);
        ctx.stroke();

        // 负压咕嘟上浮大气泡
        if (state.glugTimer > 0) {
          var bubY = Math.min(span * 0.42, surfY + 42 - state.glugBubbleY * 0.35);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.strokeStyle = COL.cobalt;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(-8, bubY, 10 + Math.sin(state.elapsed * 22) * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // 第 3/4 阶浮冰与 0.45s 轨迹虚线预告
        if (spec.iceCount > 0) {
          var lipLocalY = -(bh + nh);
          var lipWX = -lipLocalY * Math.sin(-pv.rotRad);
          var lipWY = lipLocalY * Math.cos(-pv.rotRad);
          for (var ic = 0; ic < 2; ic++) {
            var cube = state.iceCubes[ic];
            if (!cube.active) continue;
            var ix = cube.x;
            var wIdx = Math.max(0, Math.min(15, Math.floor(((ix - xL) / Math.max(1, xR - xL)) * 15)));
            var iy = surfY - state.waveH[wIdx] + 8;
            if (cube.state === 'TELEGRAPH' || cube.state === 'CLOG') {
              if (cube.state === 'TELEGRAPH') {
                ctx.strokeStyle = COL.vermilion;
                ctx.lineWidth = 2.2;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(ix, iy);
                ctx.lineTo(lipWX, lipWY);
                ctx.stroke();
                ctx.setLineDash([]);
              }
              ix = ix + (lipWX - ix) * cube.progress;
              iy = iy + (lipWY - iy) * cube.progress;
            }
            ctx.save();
            ctx.translate(ix, iy);
            ctx.rotate(cube.rot + Math.sin(state.elapsed * 3 + ic) * 0.12);
            ctx.fillStyle = cube.state === 'CLOG' ? '#FFE5E0' : 'rgba(235, 250, 255, 0.90)';
            ctx.strokeStyle = cube.state === 'FLOAT' ? COL.cobalt : COL.vermilion;
            ctx.lineWidth = 2.2;
            drawRoundRectPath(ctx, -9.5, -9.5, 19, 19, 3);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // 4.5L 家庭桶侧提手
      if (spec.index === 1) {
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(hw - 2, -bh * 0.72);
        ctx.quadraticCurveTo(hw + 22, -bh * 0.54, hw - 2, -bh * 0.30);
        ctx.stroke();
        ctx.strokeStyle = COL.water;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // 外壳粗黑墨线
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 3.0;
      if (bottlePath) {
        ctx.stroke(bottlePath);
      } else {
        traceBottleInnerPath(ctx, spec);
        ctx.stroke();
      }

      // PET 横向加强筋
      ctx.strokeStyle = 'rgba(30, 35, 41, 0.34)';
      ctx.lineWidth = 1.6;
      var ribCount = spec.index === 0 ? 4 : 3;
      for (var rb = 1; rb <= ribCount; rb++) {
        var ry = -bh * (0.16 + rb * 0.16);
        ctx.beginPath();
        ctx.moveTo(-hw + 4, ry);
        ctx.lineTo(hw - 4, ry);
        ctx.stroke();
      }

      // 透亮 PET 高光反射条
      ctx.fillStyle = 'rgba(255, 253, 247, 0.54)';
      drawRoundRectPath(ctx, -hw + 7, -bh * 0.78, Math.max(5, spec.bodyW * 0.10), bh * 0.62, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 253, 247, 0.25)';
      drawRoundRectPath(ctx, hw - 11, -bh * 0.72, 4, bh * 0.50, 2);
      ctx.fill();

      // 3/4 阶透明巨桶 / 饮水机水胆：冰凉瓶壁冷凝水珠（含 2 颗缓慢滑落水珠）
      if (spec.index >= 2) {
        for (var cd = 0; cd < CONDENSE_DROPS.length; cd++) {
          var dp = CONDENSE_DROPS[cd];
          var dpx = dp.fx * spec.bodyW;
          var dpy = -bh * dp.fy;
          if (dp.slide) {
            var glide = (state.elapsed * 7.5 + cd * 29) % (bh * 0.46);
            dpy = -bh * 0.74 + glide;
          }
          ctx.fillStyle = 'rgba(255, 253, 247, 0.78)';
          ctx.strokeStyle = 'rgba(22, 82, 184, 0.48)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(dpx, dpy, dp.r * 0.85, dp.r * 1.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // 瓶身孔版标签纸带 + 剩余液量%（脏标记离屏烘焙，彻底消除每帧旋转 CJK 文本栅格化开销！）
      var labelY = -bh * 0.54;
      var labelW = spec.bodyW - 6;
      var labelH = spec.index >= 2 ? 32 : 26;
      var fillPct = Math.ceil(state.containerFill * 100);
      if (labelCacheTier !== spec.index || labelCachePct !== fillPct) {
        labelCacheTier = spec.index;
        labelCachePct = fillPct;
        labelCacheW = labelW;
        labelCacheH = labelH;
        var lw = Math.ceil((labelW + 4) * 2);
        var lh = Math.ceil((labelH + 4) * 2);
        if (bottleLabelCanvas.width !== lw || bottleLabelCanvas.height !== lh) {
          bottleLabelCanvas.width = lw;
          bottleLabelCanvas.height = lh;
        }
        bottleLabelCtx.setTransform(2, 0, 0, 2, 0, 0);
        bottleLabelCtx.clearRect(0, 0, labelW + 4, labelH + 4);
        bottleLabelCtx.fillStyle = 'rgba(244, 239, 228, 0.92)';
        bottleLabelCtx.strokeStyle = COL.ink;
        bottleLabelCtx.lineWidth = 1.8;
        bottleLabelCtx.fillRect(2, 2, labelW, labelH);
        bottleLabelCtx.strokeRect(2, 2, labelW, labelH);
        bottleLabelCtx.fillStyle = COL.cobalt;
        bottleLabelCtx.font = spec.index >= 2 ? FONT_900_13 : FONT_900_11;
        bottleLabelCtx.textAlign = 'center';
        bottleLabelCtx.textBaseline = 'middle';
        bottleLabelCtx.fillText(spec.liters + 'L', 2 + labelW * 0.5, 2 + labelH * 0.36);
        bottleLabelCtx.fillStyle = fillPct < 20 ? COL.vermilion : COL.inkSoft;
        bottleLabelCtx.font = FONT_800_9;
        bottleLabelCtx.fillText('余' + fillPct + '%', 2 + labelW * 0.5, 2 + labelH * 0.76);
      }
      ctx.drawImage(bottleLabelCanvas, -hw + 1, labelY - 2, labelCacheW + 4, labelCacheH + 4);

      // 瓶口螺纹盖圈
      ctx.fillStyle = COL.cobalt;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.2;
      drawRoundRectPath(ctx, -nw - 3, -(bh + nh) - 2, spec.neckW + 6, 8, 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = COL.white;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-nw - 1, -(bh + nh) + 2);
      ctx.lineTo(nw + 1, -(bh + nh) + 2);
      ctx.stroke();

      // >55° 险角红框闪烁警示
      if (state.theta > 55 && state.mode === 'PLAYING') {
        var flash = 0.48 + 0.45 * Math.sin(state.elapsed * 26);
        ctx.strokeStyle = 'rgba(216, 58, 42,' + flash.toFixed(2) + ')';
        ctx.lineWidth = 4;
        if (bottlePath) {
          ctx.stroke(bottlePath);
        } else {
          traceBottleInnerPath(ctx, spec);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    // 倾倒水柱：从瓶口弧线优美落入口中，绝不斜切主角右眼镜片！
    function drawWaterStream(state, spec) {
      if (state.streamVisual <= 0.03 || state.mode !== 'PLAYING') return;
      var pv = SW.physics.getContainerPivot(state);
      var lipLocalX = -spec.neckW * 0.42;
      var lipLocalY = pv.baseY - (spec.bodyH + spec.neckH);
      var cs = Math.cos(pv.rotRad);
      var sn = Math.sin(pv.rotRad);
      var sx = pv.x + lipLocalX * cs - lipLocalY * sn;
      var sy = pv.y + lipLocalX * sn + lipLocalY * cs;

      // 目标落点：主角张开的右前嘴角；控制点外弓向右下避开右镜片外沿！
      var mx = state.mouthX - 2;
      var my = state.mouthY + 1;
      var glassClearX = state.mouthX + 22;
      var ctrlX = Math.max((sx + mx) * 0.5 + 16, glassClearX);
      var ctrlY = Math.min(my - 3, Math.max(sy + 12, (sy + my) * 0.5 + 12));

      var thick = 4.2 + state.streamVisual * 10.5 * (state.glugSurge ? 1.42 : 1.0);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = thick + 4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, mx, my);
      ctx.stroke();

      ctx.strokeStyle = state.hotState === 'SCALD' ? COL.vermilion : COL.water;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, mx, my);
      ctx.stroke();

      ctx.strokeStyle = COL.white;
      ctx.lineWidth = Math.max(1.6, thick * 0.26);
      ctx.setLineDash([8, 9]);
      ctx.lineDashOffset = -state.elapsed * 220;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ctrlX, ctrlY, mx, my);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // ==================== 首屏第 0 帧满构图活体小剧场（离屏预烘焙双态精灵，0 CJK 重绘开销！） ====================

    function drawTitleTeaseDrink(state) {
      if (state.mode !== 'TITLE' || !state.titleTease.active || state.titleTease.alpha <= 0.01) return;
      var tt = state.titleTease;
      var sprite = tt.scared ? teaseScaredSprite : teaseTauntSprite;
      if (!sprite) return;
      ctx.save();
      ctx.globalAlpha = tt.alpha;
      ctx.translate(tt.x, tt.y);
      if (tt.scale !== 1) ctx.scale(tt.scale, tt.scale);
      ctx.drawImage(sprite, -78, -76, 136, 112);
      ctx.restore();
    }

    // ==================== 错版红金「哈——!」大字漫符（首 40ms ±4px 朱红/钴蓝瞬时错版抖动！） ====================

    function drawHaBurst(state) {
      if (!state.haBurst.active) return;
      var hb = state.haBurst;
      var age = hb.maxTimer - hb.timer;
      var p = age / hb.maxTimer;
      var popScale = p < 0.22 ? (0.45 + (p / 0.22) * 0.85) : (1.30 - (p - 0.22) * 0.25);
      var alpha = p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1;
      var bx = Math.min(308, state.mouthX + 54 + p * 18);
      var by = Math.max(118, state.mouthY - 46 - p * 16);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(bx, by);
      ctx.rotate(-0.14);
      ctx.scale(popScale, popScale);

      // 放射漫画速度线
      ctx.strokeStyle = hb.isGodlike ? COL.gold : COL.cobalt;
      ctx.lineWidth = 2.4;
      for (var i = 0; i < 6; i++) {
        var ang = -0.6 + i * 0.24;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 26, Math.sin(ang) * 16);
        ctx.lineTo(Math.cos(ang) * 52, Math.sin(ang) * 28);
        ctx.stroke();
      }

      var fontSize = hb.isGodlike ? 34 : 28;
      ctx.font = '900 ' + fontSize + 'px ' + FONT_FAM;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 首 40ms 加入 ±4px 朱红/钴蓝瞬时错版抖动，增强切片漫画张力！
      if (age < 0.040) {
        var jAmp = (1 - (age / 0.040) * 0.35) * 4.0;
        var jSign = (Math.floor(age * 150) % 2 === 0) ? 1 : -1;
        var jx = jSign * jAmp;
        var jy = -jSign * jAmp * 0.65;
        ctx.fillStyle = 'rgba(22, 82, 184, 0.85)';
        ctx.fillText(hb.text, -jx, -jy);
        ctx.fillStyle = COL.vermilion;
        ctx.fillText(hb.text, 3 + jx, 3 + jy);
      } else {
        // 孔版红金错印底层（+3px, +3px 偏移）
        ctx.fillStyle = hb.isGodlike ? COL.vermilion : 'rgba(216, 58, 42, 0.78)';
        ctx.fillText(hb.text, 3, 3);
      }
      // 纸白护边
      ctx.lineWidth = 5;
      ctx.strokeStyle = COL.paper;
      ctx.strokeText(hb.text, 0, 0);
      // 主色油印层
      ctx.fillStyle = hb.isGodlike ? COL.gold : COL.cobalt;
      ctx.fillText(hb.text, 0, 0);
      // 墨线外描
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = COL.ink;
      ctx.strokeText(hb.text, 0, 0);

      ctx.restore();
    }

    // ==================== 三类诱惑饮品 + 6 连店员投降补水包（左侧硬排斥量杯 + 2px 虚线箭头 + 右侧避瓶盖） ====================

    function drawDrinks(state) {
      var gy = state.mouthY - 62;
      var gx = Math.max(42, state.mouthX - 102);

      // 计算实时瓶盖在舞台逻辑坐标中的位置，供右侧红签智能避让
      var spec = SW.physics.getTier(state);
      var pv = SW.physics.getContainerPivot(state);
      var anchorX = state.mouthX;
      var anchorY = state.mouthY + 26;
      var cs = state.camScale;
      var capLocalY = pv.baseY - (spec.bodyH + spec.neckH);
      var capStageX = pv.x - capLocalY * Math.sin(pv.rotRad);
      var capStageY = pv.y + capLocalY * Math.cos(pv.rotRad);
      var capScreenX = anchorX + (capStageX - anchorX) * cs;
      var capScreenY = anchorY + (capStageY - anchorY) * cs;

      for (var i = 0; i < state.drinks.length; i++) {
        var d = state.drinks[i];
        if (!d.alive) continue;

        if (d.phase === 'TELEGRAPH') {
          var isLeft = d.side < 0;
          var tx = isLeft ? 34 : 363;
          var tagW = d.kind === 'refill' ? 114 : 104;
          var tagH = 36;
          var boxX = isLeft ? 0 : -tagW;

          var ty;
          if (isLeft) {
            // 左侧红签强制硬排斥在嘴侧量杯上方纯白空域，彻底封死撞字！
            ty = Math.min(gy - 52, Math.max(114, d.y));
          } else {
            ty = Math.max(114, Math.min(392, d.y));
            // 右侧红签自动避开瓶盖区域
            if (capScreenX > 230 && Math.abs(ty - capScreenY) < 44) {
              ty = Math.max(114, Math.min(capScreenY - 46, 206));
            }
          }

          var lineCol = d.kind === 'refill' ? COL.cobalt : COL.vermilion;
          // 从底角引一条 2px 朱红虚线箭头指向真实飞行高度 d.y！
          if (Math.abs(d.y - ty) > 20) {
            ctx.save();
            ctx.strokeStyle = lineCol;
            ctx.fillStyle = lineCol;
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 3]);
            var startY = ty + tagH * 0.5 + 3;
            var targetY = Math.max(startY + 12, Math.min(DESK_Y - 14, d.y));
            if (isLeft) {
              // 严守体温管(x=26)与嘴侧量杯(gx)之间的纯白通道
              var lx = Math.max(29, Math.min(tx + 8, gx - 13));
              ctx.beginPath();
              ctx.moveTo(lx, startY);
              ctx.lineTo(lx, targetY);
              ctx.lineTo(lx + 11, targetY);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(lx + 15, targetY);
              ctx.lineTo(lx + 9, targetY - 4);
              ctx.lineTo(lx + 9, targetY + 4);
              ctx.closePath();
              ctx.fill();
            } else {
              var rx = tx - 8;
              ctx.beginPath();
              ctx.moveTo(rx, startY);
              ctx.lineTo(rx, targetY);
              ctx.lineTo(rx - 11, targetY);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(rx - 15, targetY);
              ctx.lineTo(rx - 9, targetY - 4);
              ctx.lineTo(rx - 9, targetY + 4);
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }

          var pulse = 1 + Math.sin(state.elapsed * 20) * 0.05;
          ctx.save();
          ctx.translate(tx, ty);
          ctx.scale(pulse, pulse);

          ctx.fillStyle = COL.paper;
          ctx.fillRect(boxX - 3, -tagH * 0.5 - 3, tagW + 6, tagH + 6);

          ctx.fillStyle = lineCol;
          ctx.strokeStyle = COL.ink;
          ctx.lineWidth = 2.2;
          ctx.fillRect(boxX, -tagH * 0.5, tagW, tagH);
          ctx.strokeRect(boxX, -tagH * 0.5, tagW, tagH);

          var prog = Math.max(0, d.telegraphTimer / (d.telegraphMax || 1.25));
          ctx.fillStyle = COL.gold;
          ctx.fillRect(boxX + 2, tagH * 0.5 - 5, (tagW - 4) * prog, 3.5);

          ctx.fillStyle = COL.paper;
          ctx.font = FONT_900_105;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(d.shortTag, boxX + tagW * 0.5, -5);
          ctx.font = FONT_800_9;
          ctx.fillText(d.kind === 'refill' ? '免费补水 -18%红温' : (isLeft ? '← A/横滑 拍飞!' : '拍飞! D/横滑 →'), boxX + tagW * 0.5, 8);
          ctx.restore();
          continue;
        }

        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);

        // 可拍飞击退窗口期：鲜明朱红虚线脉冲靶圈，让防御判定窗口一眼可读
        if (!d.batted && d.kind !== 'refill' && (d.phase === 'SLIDE' || d.phase === 'WINDUP' || d.phase === 'LUNGE')) {
          var haloR = 31 + Math.sin(state.elapsed * 20) * 3;
          ctx.save();
          ctx.strokeStyle = d.phase === 'LUNGE' ? COL.vermilion : 'rgba(216, 58, 42, 0.78)';
          ctx.lineWidth = d.phase === 'LUNGE' ? 2.6 : 2.0;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(0, 2, haloR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }

        if (d.kind === 'refill') {
          ctx.fillStyle = COL.water;
          ctx.strokeStyle = COL.ink;
          ctx.lineWidth = 2.4;
          drawRoundRectPath(ctx, -24, -24, 48, 48, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = COL.white;
          ctx.fillRect(-10, -10, 20, 5);
          ctx.fillRect(-2.5, -17.5, 5, 20);
          ctx.fillStyle = COL.cobalt;
          ctx.fillRect(-34, 18, 68, 15);
          ctx.strokeRect(-34, 18, 68, 15);
          ctx.fillStyle = COL.white;
          ctx.font = '900 8.5px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('店员投降·补水包', 0, 25.5);
          ctx.restore();
          continue;
        }

        var strawDir = d.side < 0 ? 1 : -1;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(strawDir * 22, -38);
        ctx.stroke();
        ctx.strokeStyle = d.kind === 'coffee' ? COL.gold : COL.vermilion;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = d.hitFlash > 0 ? '#FFFFFF' : (d.kind === 'coffee' ? COL.coffee : (d.kind === 'cheese' ? '#D69A56' : '#E7D6F0'));
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-19, -18);
        ctx.lineTo(19, -18);
        ctx.lineTo(14, 24);
        ctx.lineTo(-14, 24);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (d.kind === 'boba') {
          ctx.fillStyle = COL.taro;
          ctx.beginPath();
          ctx.moveTo(-16, 4);
          ctx.lineTo(16, 4);
          ctx.lineTo(14, 23);
          ctx.lineTo(-14, 23);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = COL.ink;
          for (var pb = 0; pb < 5; pb++) {
            ctx.beginPath();
            ctx.arc(-9 + pb * 4.5, 18 - (pb % 2) * 3, 2.7, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (d.kind === 'coffee') {
          ctx.fillStyle = 'rgba(244, 239, 228, 0.85)';
          ctx.fillRect(-10, -13, 8, 8);
          ctx.fillRect(2, -10, 8, 8);
          ctx.fillStyle = COL.vermilion;
          ctx.fillRect(-16, 0, 32, 13);
          ctx.fillStyle = COL.paper;
          ctx.font = '900 8px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('买1送1', 0, 6.5);
        }

        // 2-HP Q 弹厚芝士奶盖护盾
        if (d.kind === 'cheese' && d.hp > 1) {
          var jiggle = Math.sin(state.elapsed * 14) * 1.6;
          ctx.fillStyle = COL.cheese;
          ctx.strokeStyle = COL.ink;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-24, -14);
          ctx.quadraticCurveTo(-24, -34 + jiggle, -8, -32 + jiggle);
          ctx.quadraticCurveTo(0, -40 + jiggle, 10, -32 + jiggle);
          ctx.quadraticCurveTo(24, -34 + jiggle, 24, -14);
          ctx.quadraticCurveTo(12, -8, 0, -12);
          ctx.quadraticCurveTo(-12, -8, -24, -14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = COL.gold;
          ctx.fillRect(-20, -28 + jiggle, 40, 12);
          ctx.strokeRect(-20, -28 + jiggle, 40, 12);
          ctx.fillStyle = COL.ink;
          ctx.font = '900 8px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('奶盖×2', 0, -22 + jiggle);
        } else if (d.kind === 'cheese' && d.hp === 1) {
          ctx.fillStyle = COL.paper;
          ctx.strokeStyle = COL.vermilion;
          ctx.lineWidth = 1.6;
          ctx.fillRect(-14, -10, 28, 12);
          ctx.strokeRect(-14, -10, 28, 12);
          ctx.fillStyle = COL.vermilion;
          ctx.font = '900 8px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('已破盾', 0, -4);
        }

        ctx.fillStyle = COL.paper;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 1.6;
        ctx.fillRect(-18, 26, 36, 14);
        ctx.strokeRect(-18, 26, 36, 14);
        ctx.fillStyle = COL.vermilion;
        ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('¥' + d.price, 0, 33);

        ctx.restore();
      }
    }

    // 零 GC 抛物线 Q 弹飞片厚奶盖渲染
    function drawFlyingCaps(state) {
      var caps = state.flyingCaps;
      for (var i = 0; i < caps.length; i++) {
        var cap = caps[i];
        if (!cap.active) continue;
        var a = Math.min(1, (cap.life / cap.maxLife) * 2.2);
        var sqX = cap.squash;
        var sqY = 1 / Math.max(0.6, sqX);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(cap.x, cap.y);
        ctx.rotate(cap.rot);
        ctx.scale(sqX, sqY);

        ctx.fillStyle = COL.cheese;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-22, 4);
        ctx.quadraticCurveTo(-22, -14, -7, -12);
        ctx.quadraticCurveTo(0, -19, 9, -12);
        ctx.quadraticCurveTo(22, -14, 22, 4);
        ctx.quadraticCurveTo(10, 10, 0, 6);
        ctx.quadraticCurveTo(-10, 10, -22, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 奶油高光弧
        ctx.strokeStyle = COL.white;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-12, -6);
        ctx.quadraticCurveTo(0, -12, 11, -5);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3/6/9 连抽哭丧脸店员（绘制于课桌前景遮挡带之前，零 ctx.clip 自然桌沿裁切！）
    function drawCryingWaiter(state) {
      if (!state.waiter.active || state.waiter.pop < 0.02) return;
      var pop = state.waiter.pop;
      var wx = 74;
      var wy = DESK_Y - pop * 30;

      ctx.save();
      ctx.translate(wx, wy);

      // 小脸 + 店员帽 + 瀑布泪
      ctx.fillStyle = COL.skin;
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-20, 4, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = COL.vermilion;
      ctx.beginPath();
      ctx.arc(-20, -1, 14, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = COL.water;
      ctx.fillRect(-27, 4, 4, 15 + Math.sin(state.elapsed * 22) * 3);
      ctx.fillRect(-16, 4, 4, 15 + Math.cos(state.elapsed * 22) * 3);

      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-27, 3); ctx.lineTo(-22, 5);
      ctx.moveTo(-13, 3); ctx.lineTo(-18, 5);
      ctx.arc(-20, 12, 4, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // 可被甩桶/哈气吹歪的纸壳牌
      ctx.save();
      ctx.translate(18, 4);
      ctx.rotate(state.waiter.signAngle);
      ctx.fillStyle = '#DFC79E';
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2.2;
      ctx.fillRect(-32, -28, 64, 38);
      ctx.strokeRect(-32, -28, 64, 38);
      ctx.fillStyle = COL.ink;
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.waiter.text, 0, -15);
      ctx.fillStyle = COL.vermilion;
      ctx.font = '900 9px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(state.waiter.sub, 0, -1);
      ctx.restore();

      ctx.restore();
    }

    function drawShockwavesAndParticles(state) {
      for (var ri = 0; ri < state.rings.length; ri++) {
        var rg = state.rings[ri];
        if (!rg.active) continue;
        var a = Math.max(0, rg.life / rg.maxLife);
        ctx.save();
        ctx.globalAlpha = a * 0.8;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.thick * a + 1;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (var pi = 0; pi < state.particles.length; pi++) {
        var p = state.particles[pi];
        if (!p.active) continue;
        var pa = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = pa;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 1.4;
        if (p.kind === 'shard') {
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.lineTo(0, -p.size * 0.8);
          ctx.lineTo(p.size, 0);
          ctx.lineTo(0, p.size * 0.8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'star') {
          drawFourPointStar(ctx, 0, 0, p.size * (0.7 + pa * 0.4), p.color, COL.ink);
        } else if (p.kind === 'cheeseCap') {
          // 飞出画外的整坨 Q 弹厚奶盖！
          ctx.fillStyle = COL.cheese;
          ctx.strokeStyle = COL.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'cheese') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'steam') {
          ctx.globalAlpha = pa * 0.65;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (1.4 - pa * 0.4), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * (0.5 + pa * 0.5), 0, Math.PI * 2);
          ctx.fill();
          if (p.kind === 'pearl') ctx.stroke();
        }
        ctx.restore();
      }
    }

    // ==================== 飘字 / 量杯(含四分拍脉冲) / 体温管 / 引导 / 抓拍闪光（均在抓拍之后！） ====================

    function drawPopups(state) {
      for (var ui = 0; ui < state.popups.length; ui++) {
        var pop = state.popups[ui];
        if (!pop.active) continue;
        var ua = Math.min(1, (pop.life / pop.maxLife) * 1.6);
        ctx.save();
        ctx.globalAlpha = ua;
        ctx.font = '900 ' + Math.round(13.5 * pop.scale) + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = COL.paper;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }
    }

    function drawThermometerAndMouthGauge(state) {
      if (state.mode === 'TITLE') return;
      var beat = SW.audio ? SW.audio.getBeatState() : { pulse: 0 };

      // 1. 左侧 x=14px 医务室体温管（2.5px 纸白护边）
      var tx = 14;
      var tyTop = 94;
      var th = 196;
      var tw = 10;
      var heatFrac = Math.max(0, Math.min(1, state.heat / 100));

      ctx.save();
      ctx.strokeStyle = COL.paper;
      ctx.fillStyle = COL.paper;
      ctx.lineWidth = 6;
      drawRoundRectPath(ctx, tx - tw * 0.5, tyTop, tw, th, 5);
      ctx.stroke();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tx, tyTop + th + 6, 11.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#EFE9DB';
      ctx.strokeStyle = COL.ink;
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, tx - tw * 0.5, tyTop, tw, th, 5);
      ctx.fill();
      ctx.stroke();

      var fillH = Math.max(4, th * heatFrac);
      ctx.fillStyle = state.heat > 65 ? COL.vermilion : '#E0624C';
      drawRoundRectPath(ctx, tx - tw * 0.5 + 1.5, tyTop + th - fillH, tw - 3, fillH + 4, 3);
      ctx.fill();

      ctx.fillStyle = COL.vermilion;
      ctx.beginPath();
      ctx.arc(tx, tyTop + th + 6, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      var y65 = tyTop + th * 0.35;
      ctx.strokeStyle = COL.vermilion;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx + 5, y65);
      ctx.lineTo(tx + 12, y65);
      ctx.stroke();

      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = COL.paper;
      ctx.strokeText('红温', tx + 3, tyTop - 11);
      ctx.fillStyle = state.heat > 65 ? COL.vermilion : COL.ink;
      ctx.fillText('红温', tx + 3, tyTop - 11);

      ctx.strokeText(Math.round(state.heat) + '%', tx + 4, tyTop + th + 24);
      ctx.fillStyle = state.heat > 65 ? COL.vermilion : COL.ink;
      ctx.fillText(Math.round(state.heat) + '%', tx + 4, tyTop + th + 24);
      if (!state.onboard.didGulp && state.elapsed < 18.0 && state.mode === 'PLAYING') {
        ctx.font = FONT_900_85;
        ctx.strokeText('缓温', tx + 4, tyTop + th + 37);
        ctx.fillStyle = COL.cobalt;
        ctx.fillText('缓温', tx + 4, tyTop + th + 37);
      }
      ctx.restore();

      // 2. 嘴侧量杯（3px 纸白护圈 + 四分拍同步脉冲外环 + 动态亮金区口径！）
      var gx = Math.max(42, state.mouthX - 102);
      var gy = state.mouthY - 62;
      var gw = 20;
      var gh = 92;
      var mClamped = Math.max(0, Math.min(100, state.mouth));
      var mPct = SW.physics.getMouthPct(state.mouth);
      var goldMin = SW.physics.getGoldMin(state);

      ctx.save();
      // 四分拍同步律动外环脉冲！
      if (beat.pulse > 0.08 && state.mode === 'PLAYING') {
        var exp = 2 + beat.pulse * 3.5;
        ctx.strokeStyle = mPct >= goldMin ? 'rgba(229, 164, 20,' + (beat.pulse * 0.90).toFixed(2) + ')' : 'rgba(22, 82, 184,' + (beat.pulse * 0.45).toFixed(2) + ')';
        ctx.lineWidth = 2.2;
        drawRoundRectPath(ctx, gx - exp, gy - exp, gw + exp * 2, gh + exp * 2, 7);
        ctx.stroke();
      }

      // 3px 纸白护圈
      ctx.strokeStyle = COL.paper;
      ctx.lineWidth = 7;
      drawRoundRectPath(ctx, gx, gy, gw, gh, 5);
      ctx.stroke();

      ctx.fillStyle = COL.paper;
      drawRoundRectPath(ctx, gx, gy, gw, gh, 5);
      ctx.fill();

      var godFrac = 0.04;
      var goldBottomFrac = (100 - goldMin) / 100;
      var hGod = gh * godFrac;
      var hGold = gh * Math.max(0.05, goldBottomFrac - godFrac);
      ctx.fillStyle = 'rgba(229, 164, 20, 0.82)';
      ctx.fillRect(gx + 1, gy + 1, gw - 2, hGod);
      ctx.fillStyle = 'rgba(229, 164, 20, 0.34)';
      ctx.fillRect(gx + 1, gy + hGod, gw - 2, hGold);

      var mfH = gh * (mClamped / 100);
      var mfCol = mPct >= 97 ? COL.gold : (mPct >= goldMin ? COL.cobalt : (mPct >= 35 ? COL.water : '#9AA4B0'));
      ctx.fillStyle = mfCol;
      ctx.fillRect(gx + 2, gy + gh - mfH, gw - 4, mfH);

      ctx.strokeStyle = mPct >= goldMin ? COL.gold : COL.ink;
      ctx.lineWidth = mPct >= goldMin ? 2.8 : 2.2;
      drawRoundRectPath(ctx, gx, gy, gw, gh, 5);
      ctx.stroke();

      // 亮金区底线刻度（一阶 75%，二阶 78%，三阶起 80%）
      var yGold = gy + gh * goldBottomFrac;
      ctx.strokeStyle = COL.vermilion;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gx - 4, yGold);
      ctx.lineTo(gx + gw + 4, yGold);
      ctx.stroke();

      ctx.font = FONT_900_11;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = COL.paper;
      var mLabel = mPct + '%';
      ctx.strokeText(mLabel, gx + gw * 0.5, gy - 11);
      ctx.fillStyle = mPct >= 97 ? COL.vermilion : (mPct >= goldMin ? COL.cobalt : COL.ink);
      ctx.fillText(mLabel, gx + gw * 0.5, gy - 11);

      if (mPct >= goldMin) {
        var tagTxt = mPct >= 97 ? '贴边松手!' : '亮金松手!';
        ctx.strokeText(tagTxt, gx + gw * 0.5, gy + gh + 13);
        ctx.fillStyle = mPct >= 97 ? COL.vermilion : COL.cobalt;
        ctx.fillText(tagTxt, gx + gw * 0.5, gy + gh + 13);
      } else if (state.fever > 0) {
        ctx.strokeText('气场×' + state.fever, gx + gw * 0.5, gy + gh + 13);
        ctx.fillStyle = COL.cobalt;
        ctx.fillText('气场×' + state.fever, gx + gw * 0.5, gy + gh + 13);
      }
      ctx.restore();
    }

    // 孔版油印动态开局引导：首口呼吸期亮金区箭头指引 + 首杯甜饮拍飞预警 + 恢复缓冲标签
    function drawIntuitiveOnboarding(state) {
      if (state.mode !== 'PLAYING') return;
      var ob = state.onboard;
      var goldMin = SW.physics.getGoldMin(state);
      var mPct = SW.physics.getMouthPct(state.mouth);

      ctx.save();

      // 恢复缓冲提示（切后台/暂停归来 0.8s 保护期）
      if (state.resumeGraceTimer > 0) {
        ctx.fillStyle = 'rgba(244, 239, 228, 0.94)';
        ctx.strokeStyle = COL.cobalt;
        ctx.lineWidth = 2;
        drawRoundRectPath(ctx, 128, 86, 120, 24, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = COL.cobalt;
        ctx.font = FONT_900_11;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('恢复缓冲中…', 188, 98);
      }

      // 判断当前是否存在未击飞的敌人甜饮
      var activeEnemyDrink = null;
      for (var di = 0; di < state.drinks.length; di++) {
        var dd = state.drinks[di];
        if (dd.alive && !dd.batted && dd.kind !== 'refill') {
          activeEnemyDrink = dd;
          break;
        }
      }

      // 阶段二：首杯甜饮到来时给醒目「← A / D → 拍飞诱惑!」预警横幅 + 横扫动效
      if (ob.sawDrink && !ob.didSwing && activeEnemyDrink) {
        var swOff = Math.sin(state.elapsed * 8.5) * 38;
        var pulseS = 1 + Math.sin(state.elapsed * 14) * 0.03;

        ctx.save();
        ctx.translate(188, 126);
        ctx.scale(pulseS, pulseS);
        ctx.fillStyle = COL.ink;
        ctx.fillRect(-108 + 3, -18 + 3, 216, 36);
        ctx.fillStyle = COL.vermilion;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 2.2;
        ctx.fillRect(-108, -18, 216, 36);
        ctx.strokeRect(-108, -18, 216, 36);

        ctx.fillStyle = COL.paper;
        ctx.font = FONT_900_13;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('← A / D → 拍飞诱惑!', 0, -4);
        ctx.font = FONT_800_9;
        ctx.fillStyle = '#FFE8B0';
        ctx.fillText('按 A / D 键 或 左右横滑拍飞甜饮', 0, 10);
        ctx.restore();

        // 横扫弧线动效
        ctx.strokeStyle = COL.vermilion;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(116, 164);
        ctx.quadraticCurveTo(188, 148, 260, 164);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = COL.vermilion;
        ctx.beginPath();
        ctx.arc(188 + swOff, 156, 6, 0, Math.PI * 2);
        ctx.fill();
      } else if (!ob.didGulp) {
        // 阶段一：首口完成前全程常驻，展示亮金区高亮框 + 动态箭头 + 「按住灌水 → 亮金区松手咽下」
        var inGold = mPct >= goldMin;
        var bounce = Math.sin(state.elapsed * 9.5) * 4.5;
        var gx = Math.max(42, state.mouthX - 102);
        var gy = state.mouthY - 62;
        var gw = 20;
        var gh = 92;
        var goldH = gh * ((100 - goldMin) / 100);

        // 亮金区外围呼吸脉冲高亮框
        ctx.save();
        ctx.strokeStyle = inGold ? COL.vermilion : COL.gold;
        ctx.lineWidth = inGold ? 3.2 : 2.5;
        var pad = 3 + Math.sin(state.elapsed * 12) * 1.5;
        drawRoundRectPath(ctx, gx - pad, gy - pad, gw + pad * 2, goldH + pad * 2, 5);
        ctx.stroke();

        // 左侧「亮金」小标牌（处于体温管 x=24 与量杯 gx=86 之间纯白空域，零重叠！）
        var badgeX = Math.max(34, gx - 30);
        var badgeY = gy + goldH * 0.5;
        ctx.fillStyle = inGold ? COL.vermilion : COL.gold;
        ctx.strokeStyle = COL.ink;
        ctx.lineWidth = 1.6;
        ctx.fillRect(badgeX - 16, badgeY - 9, 32, 18);
        ctx.strokeRect(badgeX - 16, badgeY - 9, 32, 18);
        ctx.fillStyle = inGold ? COL.paper : COL.ink;
        ctx.font = FONT_900_9;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('亮金', badgeX, badgeY);

        // 动态虚线弯箭头：从顶部横幅指向嘴侧量杯亮金区！
        var tipX = gx + gw * 0.5;
        var tipY = gy - 23 + bounce;
        ctx.strokeStyle = inGold ? COL.vermilion : COL.cobalt;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(148, 146);
        ctx.quadraticCurveTo(96, 188, tipX, tipY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = inGold ? COL.vermilion : COL.cobalt;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY + 6);
        ctx.lineTo(tipX - 6, tipY - 5);
        ctx.lineTo(tipX + 6, tipY - 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 顶部油印引导签（下移至 y=126，彻底避开上方「课间补水档案 NO.090」水印！）
        var bannerW = 232;
        var bannerH = 38;
        ctx.save();
        ctx.translate(188, 126);
        ctx.fillStyle = inGold ? COL.vermilion : COL.cobalt;
        ctx.fillRect(-bannerW * 0.5 + 3, -bannerH * 0.5 + 3, bannerW, bannerH);
        ctx.fillStyle = inGold ? '#FFF4D4' : COL.paper;
        ctx.strokeStyle = inGold ? COL.vermilion : COL.ink;
        ctx.lineWidth = 2.2;
        ctx.fillRect(-bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH);
        ctx.strokeRect(-bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = FONT_900_13;
        ctx.fillStyle = inGold ? COL.vermilion : COL.cobalt;
        ctx.fillText(inGold ? '亮金区！现在松手咽下！' : '按住灌水 → 亮金区松手咽下', 0, -5);
        ctx.font = FONT_800_9;
        ctx.fillStyle = COL.inkSoft;
        ctx.fillText(inGold ? '松开手指 / 空格 立即触发黄金大口' : '长按「吨！」/ 画面 / 空格（教学期已缓温）', 0, 10);
        ctx.restore();
      }
      ctx.restore();
    }

    // 刷新峰值抓拍时 0.15s 四角取景框轻闪（Item 15 期待感演出！）
    function drawShutterFlash(state) {
      if (state.snapFlashTimer <= 0 || state.mode !== 'PLAYING') return;
      var p = Math.min(1, state.snapFlashTimer / 0.15);
      ctx.save();
      // 柔和白闪
      ctx.fillStyle = 'rgba(255, 253, 247,' + (p * 0.26).toFixed(3) + ')';
      ctx.fillRect(0, 0, DESIGN_W, DESIGN_H);

      // 四角取景框 L 括号
      var padX = 28;
      var padTop = 76;
      var padBot = 508;
      var len = 24;
      ctx.globalAlpha = p * 0.92;
      ctx.strokeStyle = COL.cobalt;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      // 左上
      ctx.moveTo(padX, padTop + len); ctx.lineTo(padX, padTop); ctx.lineTo(padX + len, padTop);
      // 右上
      ctx.moveTo(DESIGN_W - padX - len, padTop); ctx.lineTo(DESIGN_W - padX, padTop); ctx.lineTo(DESIGN_W - padX, padTop + len);
      // 左下
      ctx.moveTo(padX, padBot - len); ctx.lineTo(padX, padBot); ctx.lineTo(padX + len, padBot);
      // 右下
      ctx.moveTo(DESIGN_W - padX - len, padBot); ctx.lineTo(DESIGN_W - padX, padBot); ctx.lineTo(DESIGN_W - padX, padBot - len);
      ctx.stroke();

      // 相机快门小角标
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COL.vermilion;
      ctx.fillText('● 已抓拍：' + (state.snapFlashCaption || '名场面'), DESIGN_W * 0.5, padTop + 14);
      ctx.restore();
    }

    function drawEdgeHeatHalftone(state) {
      if (state.mode !== 'PLAYING' || state.heat <= 50) return;
      var norm = Math.min(1, (state.heat - 50) / 50);
      var alpha = norm * 0.24;
      var band = 22;

      ctx.save();
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = htVermilion || COL.vermilion;
      ctx.fillRect(0, 0, view.cssW, band);
      ctx.fillRect(0, view.cssH - band, view.cssW, band);
      ctx.fillRect(0, band, band, view.cssH - band * 2);
      ctx.fillRect(view.cssW - band, band, band, view.cssH - band * 2);
      ctx.restore();
    }

    // 杂志级洁净 160x160 峰值抓拍（在飘字与嘴侧量杯绘制之前执行！支持致死帧强制锁定图文一致）
    function capturePeakSnapshot(state) {
      if (!state.snapRequest) return;
      var req = state.snapRequest;
      state.snapRequest = null;
      if (!req.force && req.priority < state.bestSnapPriority) return;

      state.bestSnapPriority = req.priority;
      state.bestSnapCaption = req.caption;
      state.bestSnapCause = req.causeKey || '';
      if (state.mode === 'PLAYING') {
        state.snapFlashTimer = 0.15;
        state.snapFlashCaption = req.caption;
      }

      var cropCenterX = (view.offsetX + (state.mouthX - 4) * view.scale) * view.dpr;
      var cropCenterY = (view.offsetY + (state.mouthY - 22) * view.scale) * view.dpr;
      var cropSide = Math.round(224 * view.scale * view.dpr);
      var sx = Math.max(0, Math.min(canvas.width - cropSide, Math.round(cropCenterX - cropSide * 0.5)));
      var sy = Math.max(0, Math.min(canvas.height - cropSide, Math.round(cropCenterY - cropSide * 0.5)));
      var sw = Math.min(cropSide, canvas.width - sx);
      var sh = Math.min(cropSide, canvas.height - sy);

      if (sw > 10 && sh > 10) {
        bestSnapCtx.fillStyle = COL.paper;
        bestSnapCtx.fillRect(0, 0, 160, 160);
        bestSnapCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, 160, 160);
      }
    }

    function renderSnapshotToResultCanvas(targetCanvas) {
      if (!targetCanvas) return;
      var g = targetCanvas.getContext('2d');
      g.clearRect(0, 0, 160, 160);
      g.fillStyle = COL.paper;
      g.fillRect(0, 0, 160, 160);
      g.drawImage(bestSnapCanvas, 0, 0, 160, 160);

      // 仅叠加顶部与底部淡半调胶片边，保持人物面部 100% 洁净（圆戳由 .clinic-seal 叠在外沿！）
      g.save();
      g.globalAlpha = 0.14;
      g.fillStyle = htCobalt || COL.cobalt;
      g.fillRect(0, 0, 160, 14);
      g.fillRect(0, 146, 160, 14);
      g.restore();
    }

    function render(state) {
      drawFullBleedBackground(state);

      var s = view.scale * view.dpr;
      var shakeX = state.screenShake > 0.2 ? (Math.random() - 0.5) * state.screenShake : 0;
      var shakeY = state.screenShake > 0.2 ? (Math.random() - 0.5) * state.screenShake : 0;
      ctx.setTransform(s, 0, 0, s, (view.offsetX + shakeX) * view.dpr, (view.offsetY + shakeY) * view.dpr);

      drawClassroomBackdrop(state);
      drawTitleBackdrop(state);

      // ====== 舞台实景层（受 camScale 均匀缩放） ======
      var spec = SW.physics.getTier(state);
      var anchorX = state.mouthX;
      var anchorY = state.mouthY + 26;
      var cs = state.camScale;
      var deskLocalY = anchorY + (DESK_Y - anchorY) / Math.max(0.4, cs);

      ctx.save();
      ctx.translate(anchorX, anchorY);
      ctx.scale(cs, cs);
      ctx.translate(-anchorX, -anchorY);

      drawProtagonist(state);
      drawBackArm(state, spec, deskLocalY);
      if (spec.isDispenser) {
        drawVerletPowerCord(state);
      }
      drawContainer(state, spec);
      drawWaterStream(state, spec);
      drawFrontArmOrPinky(state, spec, deskLocalY);
      ctx.restore();

      // 哭丧脸店员绘于课桌遮挡带之前，零 ctx.clip 自然桌沿裁切！
      drawCryingWaiter(state);

      // 课桌前景遮挡带：直接无缝回贴预烘焙书桌中央列，100% 像素对齐木纹/垫板/桌沿，绝不覆盖双翼且零接缝！
      var deskPxY = Math.max(0, Math.floor((view.offsetY + DESK_Y * view.scale - 2) * view.dpr));
      var deskPxX = Math.max(0, Math.floor(view.offsetX * view.dpr));
      var deskPxW = Math.min(canvas.width - deskPxX, Math.ceil(DESIGN_W * view.scale * view.dpr));
      var deskPxH = canvas.height - deskPxY;
      if (deskPxW > 0 && deskPxH > 0) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(bgCanvas, deskPxX, deskPxY, deskPxW, deskPxH, deskPxX, deskPxY, deskPxW, deskPxH);
        ctx.restore();
      }

      drawTitleTeaseDrink(state);
      drawDrinks(state);
      drawFlyingCaps(state);
      drawShockwavesAndParticles(state);
      drawHaBurst(state);

      // 关键：峰值帧抓拍严格在飘字层与嘴侧量杯之前执行，确保证照 100% 洁净无杂字！
      if (state.snapRequest) {
        capturePeakSnapshot(state);
      }

      // ====== 信息 UI 覆层（绝不污染抓拍照片！） ======
      drawPopups(state);
      drawThermometerAndMouthGauge(state);
      drawIntuitiveOnboarding(state);
      drawShutterFlash(state);

      drawEdgeHeatHalftone(state);
    }

    return {
      view: view,
      resize: resize,
      clientToLogical: clientToLogical,
      render: render,
      renderSnapshotToResultCanvas: renderSnapshotToResultCanvas
    };
  }

  SW.createRenderer = createRenderer;
})(window);

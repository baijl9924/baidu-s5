/* 《这束光不走直线》电影级午后暖光程序化材质与复古博物版画 Canvas2D 渲染引擎
 * - 全部离屏烘焙使用标准 document.createElement('canvas')，老内核 100% 兼容
 * - 主循环严格零阴影模糊、零每帧渐变分配（光带/光晕/水球/焦斑/黄铜环全部预烘焙离屏图集高速 drawImage 合成）
 * - 48 颗零 GC Float32Array 丁达尔浮尘微粒，仅在实时光线多边形内柔亮点亮
 * - 玩家可见 Canvas 文本 100% 零英文字母
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightBendsRenderer = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STAGE_W = 360;
  var STAGE_H = 450;
  var DEG = Math.PI / 180;
  var DUST_COUNT = 48;

  // 午后暖光物理色板（提亮午后老阁楼暖石灰壁通透感）
  var PAL = {
    wallDark: '#322922',
    wallMid: '#554638',
    wallWarm: '#7a634b',
    woodTop: '#9c734e',
    woodFace: '#6e4e36',
    woodDark: '#3f2b1d',
    brassHi: '#f0cf84',
    brassMid: '#cc9e4b',
    brassDark: '#6e4f22',
    glassEdge: '#9ad2c2',
    glassFill: 'rgba(182, 224, 214, 0.18)',
    waterFill: 'rgba(128, 198, 204, 0.28)',
    waterEdge: '#a2dedc',
    inkBase: '#271e17',
    inkHatch: '#3d2f23',
    rimGold: '#fae096',
    paper: '#f3e9d4',
    cinnabar: '#d85742'
  };

  // 天然矿石颜料光谱配色
  var BAND_CORE_RGB = [
    [255, 250, 228], // 白光暖芯
    [248, 118, 94],  // 朱砂红
    [112, 208, 132], // 松叶绿
    [102, 168, 248]  // 钴海蓝
  ];
  var BAND_HALO_RGB = [
    [246, 194, 102],
    [234, 90, 68],
    [88, 184, 110],
    [78, 144, 236]
  ];

  function rgbaStr(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
  }

  function createRenderer(optics) {
    var bgCache = document.createElement('canvas');
    var bgCtx = bgCache.getContext('2d');
    var bgKey = '';

    var spriteAtlas = document.createElement('canvas');
    spriteAtlas.width = 256;
    spriteAtlas.height = 192;

    // 预烘焙 4 光谱体积光带纹理 (4 列 x 32x64)：每段光线单次 drawImage 完成外晕+中焦+暖芯，零每帧多趟 stroke 开销
    var beamAtlas = document.createElement('canvas');
    beamAtlas.width = 128;
    beamAtlas.height = 64;

    // 预烘焙满水球(0,0,128,128)与空球(128,0,128,128)玻璃球贴图，零每帧径向渐变
    var ballAtlas = document.createElement('canvas');
    ballAtlas.width = 256;
    ballAtlas.height = 128;

    var brassDial = document.createElement('canvas');
    brassDial.width = 280;
    brassDial.height = 280;

    // 48 颗零 GC 丁达尔浮尘: x, y, vx, vy, phase, size
    var dust = new Float32Array(DUST_COUNT * 6);
    for (var d = 0; d < DUST_COUNT; d++) {
      var di = d * 6;
      dust[di] = Math.random() * STAGE_W;
      dust[di + 1] = Math.random() * STAGE_H;
      dust[di + 2] = (Math.random() - 0.5) * 4.5;
      dust[di + 3] = -2.2 - Math.random() * 3.8;
      dust[di + 4] = Math.random() * Math.PI * 2;
      dust[di + 5] = 0.8 + Math.random() * 1.45;
    }

    // 预分配零 GC 叠光队列（每项 6 float: sx, sy, cx, cy, drawSize, alpha），全帧严格 <=2 次 lighter 切换
    var MAX_GLOWS = 32;
    var glowQueue = new Float32Array(MAX_GLOWS * 6);
    var glowCount = 0;

    // 缓存法线胶囊文本宽度（避免每帧重复 measureText 开销）
    var textWidthCache = {};
    var textWidthCacheSize = 0;

    function queueGlow(sx, sy, cx, cy, drawSize, alpha) {
      if (alpha <= 0.01 || glowCount >= MAX_GLOWS) return;
      var i = glowCount * 6;
      glowQueue[i] = sx;
      glowQueue[i + 1] = sy;
      glowQueue[i + 2] = cx;
      glowQueue[i + 3] = cy;
      glowQueue[i + 4] = drawSize;
      glowQueue[i + 5] = alpha;
      glowCount++;
    }

    function measureCachedText(ctx, txt) {
      var key = ctx.font + '|' + txt;
      var w = textWidthCache[key];
      if (w !== undefined) return w;
      w = Math.ceil(ctx.measureText(txt).width);
      if (textWidthCacheSize > 160) {
        textWidthCache = {};
        textWidthCacheSize = 0;
      }
      textWidthCache[key] = w;
      textWidthCacheSize++;
      return w;
    }

    var triBuf = new Float32Array(6);

    function bakeBeamAtlas() {
      var c = beamAtlas.getContext('2d');
      c.clearRect(0, 0, 128, 64);
      for (var b = 0; b < 4; b++) {
        var ox = b * 32;
        var g = c.createLinearGradient(0, 0, 0, 64);
        var halo = BAND_HALO_RGB[b];
        var core = BAND_CORE_RGB[b];
        g.addColorStop(0.00, rgbaStr(halo, 0));
        g.addColorStop(0.18, rgbaStr(halo, 0.13));
        g.addColorStop(0.36, rgbaStr(halo, 0.34));
        g.addColorStop(0.455, rgbaStr(core, 0.86));
        g.addColorStop(0.50, rgbaStr(core, 0.96));
        g.addColorStop(0.545, rgbaStr(core, 0.86));
        g.addColorStop(0.64, rgbaStr(halo, 0.34));
        g.addColorStop(0.82, rgbaStr(halo, 0.13));
        g.addColorStop(1.00, rgbaStr(halo, 0));
        c.fillStyle = g;
        c.fillRect(ox, 0, 32, 64);
      }
    }

    function bakeBallAtlas() {
      var c = ballAtlas.getContext('2d');
      c.clearRect(0, 0, 256, 128);
      var r = 56;
      // 左: 满水球
      var gf = c.createRadialGradient(64 - r * 0.3, 64 - r * 0.32, r * 0.08, 64, 64, r);
      gf.addColorStop(0, 'rgba(236, 250, 248, 0.48)');
      gf.addColorStop(0.55, 'rgba(136, 202, 206, 0.28)');
      gf.addColorStop(0.90, 'rgba(92, 162, 168, 0.38)');
      gf.addColorStop(1, 'rgba(192, 236, 230, 0.56)');
      c.fillStyle = gf;
      c.beginPath();
      c.arc(64, 64, r, 0, Math.PI * 2);
      c.fill();
      // 右: 空玻璃球
      var ge = c.createRadialGradient(192 - r * 0.3, 64 - r * 0.32, r * 0.08, 192, 64, r);
      ge.addColorStop(0, 'rgba(240, 246, 244, 0.16)');
      ge.addColorStop(0.84, 'rgba(164, 196, 192, 0.09)');
      ge.addColorStop(1, 'rgba(188, 220, 214, 0.38)');
      c.fillStyle = ge;
      c.beginPath();
      c.arc(192, 64, r, 0, Math.PI * 2);
      c.fill();
    }

    // 一次性预烘焙精灵图集 (256x192, 无运行时模糊阴影开销)
    // (0,0) 64x64 暖金柔光晕 | (64,0) 64x64 暗房红光晕 | (128,0) 64x64 蓝光柔晕 | (192,0) 64x64 热浪焦斑环
    // (0,64) 64x64 水波焦散帧A | (64,64) 64x64 水波焦散帧B | (128,64) 32x32 丁达尔星芒 | (192,64) 64x64 报纸焦黄晕
    function bakeSpriteAtlas() {
      var c = spriteAtlas.getContext('2d');
      c.clearRect(0, 0, 256, 192);

      function drawRadialBloom(ox, oy, r, innerCol, midCol) {
        var g = c.createRadialGradient(ox + r, oy + r, 0, ox + r, oy + r, r);
        g.addColorStop(0, innerCol);
        g.addColorStop(0.35, midCol);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.fillRect(ox, oy, r * 2, r * 2);
      }

      drawRadialBloom(0, 0, 32, 'rgba(255, 246, 214, 0.92)', 'rgba(244, 188, 96, 0.34)');
      drawRadialBloom(64, 0, 32, 'rgba(255, 134, 110, 0.85)', 'rgba(226, 76, 56, 0.30)');
      drawRadialBloom(128, 0, 32, 'rgba(148, 202, 255, 0.85)', 'rgba(72, 138, 232, 0.30)');
      drawRadialBloom(192, 0, 32, 'rgba(255, 252, 232, 0.96)', 'rgba(248, 198, 102, 0.44)');

      // 水波焦散帧 A & B
      function drawCaustic(ox, oy, seed) {
        c.save();
        c.translate(ox + 32, oy + 32);
        var g = c.createRadialGradient(0, 0, 2, 0, 0, 30);
        g.addColorStop(0, 'rgba(255, 242, 196, 0.55)');
        g.addColorStop(0.6, 'rgba(247, 214, 132, 0.20)');
        g.addColorStop(1, 'rgba(247, 214, 132, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, 30, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(255, 244, 202, 0.42)';
        c.lineWidth = 1.4;
        for (var k = 0; k < 5; k++) {
          var a = seed + k * 1.25;
          c.beginPath();
          c.ellipse(Math.cos(a) * 6, Math.sin(a) * 4, 15 - k * 1.4, 7 + k * 1.2, a, 0, Math.PI * 2);
          c.stroke();
        }
        c.restore();
      }
      drawCaustic(0, 64, 0.2);
      drawCaustic(64, 64, 1.3);

      // 丁达尔微尘光点 (128, 64, 32x32)
      drawRadialBloom(128, 64, 16, 'rgba(255, 248, 220, 0.95)', 'rgba(245, 206, 128, 0.35)');

      // 旧报纸焦黄晕贴图 (192, 64, 64x64)
      var sg = c.createRadialGradient(224, 96, 2, 224, 96, 30);
      sg.addColorStop(0, 'rgba(58, 30, 14, 0.82)');
      sg.addColorStop(0.55, 'rgba(138, 84, 34, 0.56)');
      sg.addColorStop(1, 'rgba(138, 84, 34, 0)');
      c.fillStyle = sg;
      c.fillRect(192, 64, 64, 64);
    }

    // 一次性预烘焙 54px 拉丝黄铜刻度环 (280x280 @2x)
    function bakeBrassDial() {
      var c = brassDial.getContext('2d');
      var cx = 140, cy = 140;
      var rOuter = 114, rInner = 96;
      c.clearRect(0, 0, 280, 280);

      var sh = c.createRadialGradient(cx, cy, rOuter - 6, cx, cy, rOuter + 14);
      sh.addColorStop(0, 'rgba(18, 12, 8, 0.42)');
      sh.addColorStop(1, 'rgba(18, 12, 8, 0)');
      c.fillStyle = sh;
      c.beginPath();
      c.arc(cx, cy, rOuter + 14, 0, Math.PI * 2);
      c.fill();

      var ringGrad = c.createLinearGradient(cx - rOuter, cy - rOuter, cx + rOuter, cy + rOuter);
      ringGrad.addColorStop(0, '#f4d58e');
      ringGrad.addColorStop(0.25, '#bc8b3d');
      ringGrad.addColorStop(0.5, '#f7de9d');
      ringGrad.addColorStop(0.75, '#916629');
      ringGrad.addColorStop(1, '#e8c376');

      c.beginPath();
      c.arc(cx, cy, rOuter, 0, Math.PI * 2);
      c.arc(cx, cy, rInner, 0, Math.PI * 2, true);
      c.fillStyle = ringGrad;
      c.fill();

      c.strokeStyle = 'rgba(255, 242, 200, 0.20)';
      c.lineWidth = 1;
      for (var rr = rInner + 2; rr < rOuter; rr += 3) {
        c.beginPath();
        c.arc(cx, cy, rr, 0, Math.PI * 2);
        c.stroke();
      }

      c.strokeStyle = 'rgba(54, 36, 16, 0.72)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, rOuter, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, rInner, 0, Math.PI * 2);
      c.stroke();

      for (var i = 0; i < 72; i++) {
        var a = i * 5 * DEG;
        var isMajor = (i % 6 === 0);
        var r1 = isMajor ? rInner + 2 : rInner + 7;
        var r2 = rOuter - 2;
        c.strokeStyle = isMajor ? '#382410' : 'rgba(66, 44, 18, 0.65)';
        c.lineWidth = isMajor ? 2.2 : 1.1;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        c.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
        c.stroke();
      }

      for (var q = 0; q < 4; q++) {
        var qa = q * 90 * DEG;
        var rm = (rInner + rOuter) * 0.5;
        c.fillStyle = q === 0 ? PAL.cinnabar : '#4b3114';
        c.beginPath();
        c.arc(cx + Math.cos(qa) * rm, cy + Math.sin(qa) * rm, q === 0 ? 4.2 : 2.6, 0, Math.PI * 2);
        c.fill();
      }
    }

    bakeBeamAtlas();
    bakeBallAtlas();
    bakeSpriteAtlas();
    bakeBrassDial();

    function drawStaticRailSlot(c, x1, y1, x2, y2) {
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(222, 184, 126, 0.22)';
      c.lineWidth = 7.2;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();

      c.strokeStyle = 'rgba(26, 16, 10, 0.78)';
      c.lineWidth = 5.0;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();

      // 槽内黄铜微标尺刻度与两端黄铜止挡钉
      var dx = x2 - x1, dy = y2 - y1;
      var dist = Math.hypot(dx, dy) || 1;
      var ux = dx / dist, uy = dy / dist;
      var px = -uy, py = ux;
      c.strokeStyle = 'rgba(232, 194, 118, 0.42)';
      c.lineWidth = 0.9;
      for (var d = 8; d < dist - 6; d += 8) {
        var mx = x1 + ux * d, my = y1 + uy * d;
        c.beginPath();
        c.moveTo(mx - px * 2, my - py * 2);
        c.lineTo(mx + px * 2, my + py * 2);
        c.stroke();
      }
      c.fillStyle = PAL.brassMid;
      c.beginPath();
      c.arc(x1, y1, 2.6, 0, Math.PI * 2);
      c.arc(x2, y2, 2.6, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 按当前视口尺寸与关卡动态离屏烘焙：午后暖石灰壁 + 斜阳百叶漫射光斑 + 齐平木柱与桌裙 + 搁板 + 静态滑槽
    function ensureBgBaked(view, level) {
      var key = view.cssW + 'x' + view.cssH + '@' + view.dpr + '_' + view.offsetX.toFixed(1) + '_' + view.offsetY.toFixed(1) + '_L' + level.id;
      if (key === bgKey) return;
      bgKey = key;

      var bw = Math.max(1, Math.round(view.cssW * view.dpr));
      var bh = Math.max(1, Math.round(view.cssH * view.dpr));
      bgCache.width = bw;
      bgCache.height = bh;

      var c = bgCtx;
      c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      // 1. 提亮午后暖石灰壁（通透暖灰棕，保留足够对比让金色光路耀眼夺目）
      var wallGrad = c.createRadialGradient(
        view.offsetX + 42 * view.scale,
        view.offsetY + 66 * view.scale,
        14,
        view.offsetX + 188 * view.scale,
        view.offsetY + 230 * view.scale,
        Math.max(view.cssW, view.cssH) * 0.96
      );
      wallGrad.addColorStop(0, level.id === 8 ? '#8a6042' : '#7b644c');
      wallGrad.addColorStop(0.42, level.id === 8 ? '#5d4433' : '#554638');
      wallGrad.addColorStop(1, '#302720');
      c.fillStyle = wallGrad;
      c.fillRect(0, 0, view.cssW, view.cssH);

      // 2. 程序化石灰壁暖石膏微肌理（确定性伪随机，重绘不闪烁）
      var seed = 137 + level.id * 29;
      function rand() {
        seed = (seed * 1664525 + 1013904223) & 0x7fffffff;
        return seed / 0x7fffffff;
      }
      var i;
      for (i = 0; i < 420; i++) {
        var gx = rand() * view.cssW;
        var gy = rand() * view.cssH;
        var gr = 1 + rand() * 3.5;
        c.fillStyle = rand() > 0.45 ? 'rgba(248, 224, 186, 0.036)' : 'rgba(22, 15, 10, 0.042)';
        c.fillRect(gx, gy, gr, gr * 0.8);
      }

      // 竖向极淡老墙护墙板暗线（仅在桌沿上方）
      var deskTopY = view.offsetY + (STAGE_H - 12) * view.scale;
      c.strokeStyle = 'rgba(24, 16, 11, 0.11)';
      c.lineWidth = 1;
      for (var wx = view.offsetX % 44; wx < view.cssW; wx += 44) {
        c.beginPath();
        c.moveTo(wx, 0);
        c.lineTo(wx, Math.min(view.cssH, deskTopY));
        c.stroke();
      }

      // 3. 切换至逻辑核心舞台坐标系绘制斜阳百叶漫射光斑、胡桃木立柱、百叶高窗与搁板
      var s = view.scale * view.dpr;
      c.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);

      // 3a. 左上百叶斜阳在暖石灰壁上的三道柔和漫射斜光柱（离线烘焙，每帧零重绘开销）
      var winTop = 28;
      var winH = level.id === 8 ? 268 : 104;
      var sunAng = (level.sources && level.sources[0] ? level.sources[0].dirDeg : 28) * DEG;
      var sdx = Math.cos(sunAng), sdy = Math.sin(sunAng);
      var spx = -sdy, spy = sdx;
      c.save();
      for (var slat = 0; slat < 3; slat++) {
        var sy0 = winTop + 14 + slat * (winH * 0.28);
        var bandLen = 228 + slat * 18;
        var sg = c.createLinearGradient(8, sy0, 8 + sdx * bandLen, sy0 + sdy * bandLen);
        sg.addColorStop(0, level.id === 8 ? 'rgba(255, 204, 134, 0.14)' : 'rgba(255, 236, 186, 0.13)');
        sg.addColorStop(0.5, 'rgba(255, 224, 162, 0.055)');
        sg.addColorStop(1, 'rgba(255, 214, 148, 0)');
        c.fillStyle = sg;
        c.beginPath();
        c.moveTo(8 + spx * 7, sy0 + spy * 7);
        c.lineTo(8 + sdx * bandLen + spx * 22, sy0 + sdy * bandLen + spy * 22);
        c.lineTo(8 + sdx * bandLen - spx * 22, sy0 + sdy * bandLen - spy * 22);
        c.lineTo(8 - spx * 7, sy0 - spy * 7);
        c.closePath();
        c.fill();
      }
      // 窗格光源散射斜光柱（同样烘焙进 bgCache，省去每帧渐变创建）
      for (i = 0; i < (level.sources || []).length; i++) {
        var src = level.sources[i];
        var ang = src.dirDeg * DEG;
        var dx = Math.cos(ang), dy = Math.sin(ang);
        var px = -dy, py = dx;
        var len = 122;
        var wStart = src.rayCount > 1 ? 28 : 14;
        var wEnd = src.rayCount > 1 ? 36 : 26;
        var wg = c.createLinearGradient(src.x, src.y, src.x + dx * len, src.y + dy * len);
        wg.addColorStop(0, level.id === 8 ? 'rgba(255, 198, 118, 0.25)' : 'rgba(255, 232, 168, 0.23)');
        wg.addColorStop(1, 'rgba(255, 218, 142, 0)');
        c.fillStyle = wg;
        c.beginPath();
        c.moveTo(src.x + px * wStart, src.y + py * wStart);
        c.lineTo(src.x + dx * len + px * wEnd, src.y + dy * len + py * wEnd);
        c.lineTo(src.x + dx * len - px * wEnd, src.y + dy * len - py * wEnd);
        c.lineTo(src.x - px * wStart, src.y - py * wStart);
        c.closePath();
        c.fill();
      }
      c.restore();

      // 3b. 两侧纵向老阁楼胡桃木立柱：上通画布顶，下端严格齐平落在桌沿 STAGE_H - 12，彻底消除桌面端底端悬空错位
      var topLogicY = Math.min(-24, -view.offsetY / view.scale - 4);
      var pillarH = (STAGE_H - 12) - topLogicY;
      drawWoodPlank(c, -18, topLogicY, 26, pillarH, true);
      drawWoodPlank(c, STAGE_W - 8, topLogicY, 26, pillarH, true);
      // 立柱底座木线脚与黄铜包角（严丝合缝贴齐桌沿）
      drawWoodPlank(c, -21, STAGE_H - 22, 32, 10, false);
      drawWoodPlank(c, STAGE_W - 11, STAGE_H - 22, 32, 10, false);
      // 顶部横梁椽木
      drawWoodPlank(c, -20, -14, STAGE_W + 40, 22, false);

      // 3c. 左上高窗采光口径向柔光晕（无任何生硬矩形边界）与斜切木百叶
      var wGlowR = Math.max(76, winH * 0.58);
      var wGlowCy = winTop + winH * 0.46;
      var wGlow = c.createRadialGradient(8, wGlowCy, 4, 12, wGlowCy, wGlowR);
      wGlow.addColorStop(0, level.id === 8 ? 'rgba(255, 212, 142, 0.44)' : 'rgba(255, 242, 196, 0.38)');
      wGlow.addColorStop(0.45, level.id === 8 ? 'rgba(255, 206, 134, 0.14)' : 'rgba(255, 232, 174, 0.13)');
      wGlow.addColorStop(1, 'rgba(255, 226, 162, 0)');
      c.fillStyle = wGlow;
      c.beginPath();
      c.arc(12, wGlowCy, wGlowR, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#382518';
      c.fillRect(0, winTop - 3, 14, 4);
      c.fillRect(0, winTop + winH, 14, 4);
      for (var ly = winTop + 6; ly < winTop + winH; ly += 14) {
        c.fillStyle = '#523826';
        c.beginPath();
        c.moveTo(2, ly);
        c.lineTo(14, ly + 4);
        c.lineTo(14, ly + 8);
        c.lineTo(2, ly + 4);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(255, 236, 184, 0.42)';
        c.fillRect(3, ly + 1, 10, 1.3);
      }

      // 3d. 关卡多层错落胡桃木搁板与黄铜角码
      var shelves = level.shelves || [];
      for (i = 0; i < shelves.length; i++) {
        var sh = shelves[i];
        var sw = sh.x2 - sh.x1;
        var shGrad = c.createLinearGradient(0, sh.y + 9, 0, sh.y + 24);
        shGrad.addColorStop(0, 'rgba(18, 11, 7, 0.38)');
        shGrad.addColorStop(1, 'rgba(18, 11, 7, 0)');
        c.fillStyle = shGrad;
        c.fillRect(sh.x1 + 2, sh.y + 9, sw - 4, 15);
        drawWoodPlank(c, sh.x1, sh.y, sw, 10, false);
        drawBrassBracket(c, sh.x1 + 10, sh.y + 10);
        if (sw > 64) drawBrassBracket(c, sh.x2 - 18, sh.y + 10);
      }

      // 3e. 静态交互滑轨槽烘焙进底图（每帧零 setLineDash）
      var items = level.items || [];
      for (i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.railType === 'line') {
          drawStaticRailSlot(c, it.x0, it.y0, it.x1, it.y1);
        } else if (it.railType === 'horiz') {
          drawStaticRailSlot(c, it.minX, it.y + 38, it.maxX, it.y + 38);
        } else if (it.railType === 'vert') {
          drawStaticRailSlot(c, it.x, it.minY, it.x, it.maxY);
        }
      }

      // 4. 底部胡桃木老桌裙与墙裙踢脚线（在立柱之后贯通绘制，确保桌面与手机底线笔直齐平！）
      c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      if (deskTopY < view.cssH) {
        var dGrad = c.createLinearGradient(0, deskTopY, 0, view.cssH);
        dGrad.addColorStop(0, '#6a4b35');
        dGrad.addColorStop(0.06, '#503726');
        dGrad.addColorStop(1, '#2f2017');
        c.fillStyle = dGrad;
        c.fillRect(0, deskTopY, view.cssW, view.cssH - deskTopY);
        // 桌沿受光暖木高光与暗槽双线
        c.fillStyle = 'rgba(242, 198, 134, 0.34)';
        c.fillRect(0, deskTopY, view.cssW, 2);
        c.fillStyle = 'rgba(26, 16, 10, 0.55)';
        c.fillRect(0, deskTopY + 2, view.cssW, 1.5);
      }

      // 5. 柔和四角暖暗角（通透不压抑）
      var vig = c.createRadialGradient(
        view.cssW * 0.48, view.cssH * 0.45, Math.min(view.cssW, view.cssH) * 0.38,
        view.cssW * 0.5, view.cssH * 0.5, Math.max(view.cssW, view.cssH) * 0.84
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(18, 12, 8, 0.24)');
      c.fillStyle = vig;
      c.fillRect(0, 0, view.cssW, view.cssH);
    }

    function drawWoodPlank(c, x, y, w, h, vertical) {
      var g = vertical
        ? c.createLinearGradient(x, y, x + w, y)
        : c.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, PAL.woodTop);
      g.addColorStop(0.24, PAL.woodFace);
      g.addColorStop(0.85, '#523827');
      g.addColorStop(1, PAL.woodDark);
      c.fillStyle = g;
      c.fillRect(x, y, w, h);

      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.strokeStyle = 'rgba(34, 21, 12, 0.26)';
      c.lineWidth = 0.9;
      if (!vertical) {
        for (var gy = y + 2.5; gy < y + h - 1; gy += 2.6) {
          c.beginPath();
          for (var gx = x; gx <= x + w; gx += 16) {
            var dy = Math.sin(gx * 0.055 + gy * 0.7) * 1.1;
            if (gx === x) c.moveTo(gx, gy + dy);
            else c.lineTo(gx, gy + dy);
          }
          c.stroke();
        }
        c.fillStyle = 'rgba(252, 216, 158, 0.28)';
        c.fillRect(x, y, w, 1.4);
      } else {
        for (var vx = x + 3; vx < x + w - 2; vx += 4) {
          c.beginPath();
          for (var vy = y; vy <= y + h; vy += 24) {
            var dx = Math.sin(vy * 0.04 + vx) * 1.2;
            if (vy === y) c.moveTo(vx + dx, vy);
            else c.lineTo(vx + dx, vy);
          }
          c.stroke();
        }
      }
      c.restore();

      c.strokeStyle = 'rgba(28, 17, 10, 0.52)';
      c.lineWidth = 0.8;
      c.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
    }

    // 卷草铆钉黄铜 L 形角码（带弧形斜撑与双高光铜钉）
    function drawBrassBracket(c, x, y) {
      c.save();
      c.fillStyle = PAL.brassDark;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 11, y);
      c.lineTo(x + 11, y + 2.8);
      c.quadraticCurveTo(x + 4.5, y + 4.2, x + 2.8, y + 11);
      c.lineTo(x, y + 11);
      c.closePath();
      c.fill();
      c.strokeStyle = '#382410';
      c.lineWidth = 0.7;
      c.stroke();
      c.strokeStyle = PAL.brassHi;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(x + 1.2, y + 1.2);
      c.lineTo(x + 9.5, y + 1.2);
      c.stroke();
      c.fillStyle = PAL.brassHi;
      c.beginPath();
      c.arc(x + 7.5, y + 1.6, 1.1, 0, Math.PI * 2);
      c.arc(x + 1.6, y + 7.5, 1.1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // 批量精灵贴图辅助（供外部零 save/restore 批量 lighter 绘制）
    function stampSpriteFast(ctx, sx, sy, sw, sh, cx, cy, drawSize, alpha) {
      if (alpha <= 0.01) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(spriteAtlas, sx, sy, sw, sh, cx - drawSize * 0.5, cy - drawSize * 0.5, drawSize, drawSize);
    }

    // Layer 2: 预烘焙高频光带贴图极速合成（每段光线单次 drawImage，无三角函数/无每帧字符串拼接/无多趟 stroke）
    function drawLightBeams(ctx, view, level, trace, time) {
      var segs = trace.segData;
      var n = trace.segCount;
      var i, b, x1, y1, x2, y2, band, inten;

      var isMulti = level.sources[0] && (level.sources[0].rayCount || 1) > 1;
      var beamHalfW = isMulti ? 4.6 : 11.5;
      var multiScale = isMulti ? 0.55 : 1.0;

      var s = view.scale * view.dpr;
      var ox = view.offsetX * view.dpr;
      var oy = view.offsetY * view.dpr;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (i = 0; i < n; i++) {
        b = i * 10;
        x1 = segs[b]; y1 = segs[b + 1]; x2 = segs[b + 2]; y2 = segs[b + 3];
        band = segs[b + 4] | 0;
        inten = segs[b + 5];
        if (inten < 0.015) continue;
        if (inten > 1) inten = 1;

        var dx = x2 - x1;
        var dy = y2 - y1;
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.5) continue;
        var ux = dx / len;
        var uy = dy / len;

        ctx.globalAlpha = inten * multiScale;
        ctx.setTransform(s * ux, s * uy, -s * uy, s * ux, ox + x1 * s, oy + y1 * s);
        ctx.drawImage(beamAtlas, band * 32 + 4, 0, 24, 64, -1, -beamHalfW, len + 2, beamHalfW * 2);
      }

      // 恢复标准逻辑坐标系，并在同一 lighter 批内绘制交点柔光晕
      ctx.setTransform(s, 0, 0, s, ox, oy);
      var hits = trace.hitData;
      var hCount = trace.hitCount;
      var stepH = isMulti ? 2 : 1;
      for (i = 0; i < hCount; i += stepH) {
        var hb = i * 8;
        var hx = hits[hb], hy = hits[hb + 1];
        var hKind = hits[hb + 6] | 0;
        var hBand = hits[hb + 7] | 0;
        var sx = hBand === 1 ? 64 : (hBand === 3 ? 128 : 0);
        if (hKind === 4) {
          stampSpriteFast(ctx, 192, 0, 64, 64, hx, hy, 34 + Math.sin(time * 12) * 4, 0.85);
        } else if (hKind === 3 || hKind === 1) {
          stampSpriteFast(ctx, sx, 0, 64, 64, hx, hy, isMulti ? 12 : 20, isMulti ? 0.26 : 0.46);
        }
      }
      ctx.restore();
    }

    // Layer 3: 玻璃器皿、水体、抛物水流、固定件与光学器件
    function drawOpticalDevices(ctx, level, state, trace, selectedIdx, time) {
      var i, item, pos;

      var statics = level.statics || [];
      for (i = 0; i < statics.length; i++) {
        var st = statics[i];
        if (st.kind === 'fishTank') {
          drawFishTank(ctx, st, state, trace, time);
        } else if (st.kind === 'waterTray') {
          drawWaterTray(ctx, st, time);
        } else if (st.kind === 'mirror') {
          drawMirrorShape(ctx, st.x, st.y, st.halfLen || 50, st.ang, false, true);
        } else if (st.kind === 'beamSplitter') {
          drawBeamSplitter(ctx, st.x, st.y, st.halfLen || 26, st.ang);
        } else if (st.kind === 'fixedPolarizer') {
          drawPolarizerShape(ctx, st.x, st.y, st.length || 52, st.segAngleDeg || 126.87, st.axisDeg || 0, false, true);
        }
      }

      for (i = 0; i < level.items.length; i++) {
        item = level.items[i];
        pos = optics.getItemPos(item, state);
        var isSel = (i === selectedIdx);

        if (item.kind === 'mirror') {
          var mAng = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
          drawMirrorShape(ctx, pos.x, pos.y, item.halfLen || 32, mAng, isSel, false);
        } else if (item.kind === 'waterBall') {
          var filled = state[item.fillKey] !== false;
          drawWaterBall(ctx, pos.x, pos.y, item.radius || 38, filled, isSel, trace, time);
        } else if (item.kind === 'glassTank') {
          var tFill = !!state[item.fillKey];
          drawGlassPrismTank(ctx, pos.x, pos.y, item, tFill, isSel, time);
        } else if (item.kind === 'bottle') {
          drawBottleAndStream(ctx, item, state, trace, isSel, time);
        } else if (item.kind === 'valve') {
          drawTankValve(ctx, pos.x, pos.y, state[item.fillKey] !== false, isSel);
        } else if (item.kind === 'prism') {
          var pRot = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
          drawFlintPrism(ctx, pos.x, pos.y, item.side || 64, pRot, isSel);
        } else if (item.kind === 'card') {
          drawBlackCard(ctx, pos.x, pos.y, item.height || 14, isSel);
        } else if (item.kind === 'polarizer') {
          var polAng = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
          drawPolarizerShape(ctx, pos.x, pos.y, item.length || 60, item.segAngleDeg || 90, polAng, isSel, false);
        }
      }
    }

    function drawMirrorShape(ctx, cx, cy, halfLen, angDeg, isSel, isFixed) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angDeg * DEG);

      // 胡桃木镜背托座
      ctx.fillStyle = isFixed ? '#4b3526' : '#734e34';
      ctx.fillRect(-halfLen, 1, halfLen * 2, 6);
      ctx.strokeStyle = isSel ? PAL.brassHi : '#2d1c12';
      ctx.lineWidth = isSel ? 1.5 : 1;
      ctx.strokeRect(-halfLen, 1, halfLen * 2, 6);

      // 银镜反光面（双层镜面光泽，零每帧渐变）
      ctx.fillStyle = '#b4cfc9';
      ctx.fillRect(-halfLen, -2.6, halfLen * 2, 3.8);
      ctx.fillStyle = '#f4fbf9';
      ctx.fillRect(-halfLen * 0.72, -2.2, halfLen * 1.44, 1.8);

      // 两端黄铜包边与中心枢轴
      ctx.fillStyle = isSel ? PAL.brassHi : PAL.brassMid;
      ctx.fillRect(-halfLen - 2, -3, 3.5, 10.5);
      ctx.fillRect(halfLen - 1.5, -3, 3.5, 10.5);

      if (!isFixed) {
        ctx.fillStyle = isSel ? PAL.cinnabar : PAL.brassHi;
        ctx.beginPath();
        ctx.arc(0, 4, isSel ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c1c0f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBeamSplitter(ctx, cx, cy, halfLen, angDeg) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angDeg * DEG);
      ctx.fillStyle = 'rgba(176, 224, 218, 0.36)';
      ctx.fillRect(-halfLen, -2.5, halfLen * 2, 5);
      ctx.strokeStyle = '#c2e8e0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var sx = -halfLen + 2; sx < halfLen - 2; sx += 8) {
        ctx.moveTo(sx, 0);
        ctx.lineTo(Math.min(halfLen - 2, sx + 5), 0);
      }
      ctx.stroke();
      ctx.fillStyle = PAL.brassMid;
      ctx.fillRect(-halfLen - 2, -3.5, 3, 7);
      ctx.fillRect(halfLen - 1, -3.5, 3, 7);
      ctx.restore();
    }

    function drawWaterBall(ctx, cx, cy, r, filled, isSel, trace, time) {
      ctx.save();
      // 胡桃木托架底座 + 黄铜托环
      ctx.fillStyle = '#533926';
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy + r + 1);
      ctx.lineTo(cx + 22, cy + r + 1);
      ctx.lineTo(cx + 16, cy + r - 8);
      ctx.lineTo(cx - 16, cy + r - 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = isSel ? PAL.brassHi : '#291a10';
      ctx.lineWidth = isSel ? 1.6 : 1;
      ctx.stroke();

      // 预烘焙玻璃水球贴图（零每帧径向渐变）
      var drawD = (r / 56) * 128;
      ctx.drawImage(ballAtlas, filled ? 0 : 128, 0, 128, 128, cx - drawD * 0.5, cy - drawD * 0.5, drawD, drawD);

      if (filled) {
        ctx.strokeStyle = 'rgba(250, 228, 162, 0.25)';
        ctx.lineWidth = 1.2;
        var waveY = cy + Math.sin(time * 1.6) * 4;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.85, waveY);
        ctx.quadraticCurveTo(cx, waveY + Math.cos(time * 2.1) * 5, cx + r * 0.85, waveY);
        ctx.stroke();
      }

      // 玻璃外缘青玉高光
      ctx.strokeStyle = isSel ? PAL.brassHi : PAL.glassEdge;
      ctx.lineWidth = isSel ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // 左上月牙镜面反光
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.62)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, Math.PI * 1.12, Math.PI * 1.42);
      ctx.stroke();

      if (filled && (trace.ballFocusHits >= 6 || trace.newspaperHits >= 4)) {
        var cFrame = Math.floor(time * 3) % 2 === 0 ? 0 : 64;
        var fx = trace.ballFocusHits >= 6 ? 138 : 202;
        var fy = trace.ballFocusHits >= 6 ? 292 : 312;
        queueGlow(cFrame, 64, fx, fy, 40 + Math.sin(time * 5) * 4, 0.65);
        queueGlow(192, 0, fx, fy, 26, 0.72);
      }
      ctx.restore();
    }

    function drawGlassPrismTank(ctx, cx, cy, item, filled, isSel, time) {
      var leg = item.leg || 56;
      var half = leg * 0.5;
      var pad = 8;
      var xL = cx - half, xR = cx + half, yT = cy - half, yB = cy + half;
      var boxL = xL - pad;
      var boxR = item.rightWallX ? item.rightWallX : (xR + pad);
      var boxT = yT - pad;
      var boxB = item.bottomY ? item.bottomY : (yB + pad);

      ctx.save();
      ctx.fillStyle = 'rgba(186, 222, 214, 0.09)';
      ctx.fillRect(boxL, boxT, boxR - boxL, boxB - boxT);

      if (filled) {
        var waterTop = boxT + 6;
        ctx.fillStyle = 'rgba(72, 184, 208, 0.44)';
        ctx.beginPath();
        ctx.moveTo(boxL + 1, boxB - 1);
        ctx.lineTo(boxL + 1, waterTop);
        for (var wx = boxL + 1; wx <= boxR - 1; wx += 8) {
          ctx.lineTo(wx, waterTop + Math.sin(wx * 0.16 + time * 3.2) * 1.6);
        }
        ctx.lineTo(boxR - 1, boxB - 1);
        ctx.closePath();
        ctx.fill();

        // 下半水体深色层次（零每帧渐变分配）
        ctx.fillStyle = 'rgba(34, 120, 148, 0.22)';
        ctx.fillRect(boxL + 1, cy, boxR - boxL - 2, boxB - cy - 1);

        // 明亮水体弯月面波纹线
        ctx.strokeStyle = 'rgba(220, 252, 255, 0.88)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(boxL + 2, waterTop + Math.sin((boxL + 2) * 0.16 + time * 3.2) * 1.4);
        for (var wx2 = boxL + 8; wx2 <= boxR - 2; wx2 += 8) {
          ctx.lineTo(wx2, waterTop + Math.sin(wx2 * 0.16 + time * 3.2) * 1.6);
        }
        ctx.stroke();

        // 水中微泡（强化已注水可读性）
        ctx.fillStyle = 'rgba(226, 252, 255, 0.62)';
        for (var bi = 0; bi < 3; bi++) {
          var bFrac = (time * 0.35 + bi * 0.33) % 1;
          var bbx = boxL + 12 + ((bi * 21 + 7) % Math.max(18, Math.round(boxR - boxL - 22)));
          var bby = boxB - 6 - bFrac * (boxB - waterTop - 12);
          ctx.beginPath();
          ctx.arc(bbx, bby, 1.6 + (bi % 2) * 0.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 内部 45° 无镀银冕牌玻璃直角砖
      ctx.beginPath();
      if (item.orient === 'down') {
        ctx.moveTo(xL, yT);
        ctx.lineTo(xL, yB);
        ctx.lineTo(xR, yB);
      } else {
        ctx.moveTo(xL, yT);
        ctx.lineTo(xR, yT);
        ctx.lineTo(xL, yB);
      }
      ctx.closePath();
      ctx.fillStyle = filled ? 'rgba(184, 232, 230, 0.20)' : 'rgba(204, 238, 230, 0.34)';
      ctx.fill();
      ctx.strokeStyle = filled ? 'rgba(156, 224, 222, 0.68)' : '#a2dacb';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 干槽时斜边银亮全内反射光泽，注水后立变透明
      ctx.beginPath();
      if (item.orient === 'down') {
        ctx.moveTo(xL, yT);
        ctx.lineTo(xR, yB);
      } else {
        ctx.moveTo(xL, yB);
        ctx.lineTo(xR, yT);
      }
      if (filled) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(186, 238, 240, 0.46)';
        ctx.lineWidth = 1.3;
      } else {
        ctx.strokeStyle = 'rgba(255, 250, 226, 0.96)';
        ctx.lineWidth = 2.8;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = isSel ? PAL.brassHi : (filled ? '#86dce8' : PAL.glassEdge);
      ctx.lineWidth = isSel ? 2.6 : 1.6;
      ctx.strokeRect(boxL, boxT, boxR - boxL, boxB - boxT);

      // 侧边注放水铜栓
      var vx = boxR + 5;
      var vy = cy;
      ctx.fillStyle = filled ? '#50b8cc' : PAL.brassMid;
      ctx.beginPath();
      ctx.arc(vx, vy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 画布清晰水态状态牌（空腔 vs 已注水），零遮挡光线
      var tagTxt = filled ? '已注水' : '空腔';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var tagW = measureCachedText(ctx, tagTxt) + 12;
      var tagH = 18;
      var tagX = item.rightWallX ? ((boxL + boxR) * 0.5 - tagW * 0.5) : (boxR + 12);
      var tagY = item.rightWallX ? (boxT - tagH - 4) : (boxT + 2);
      tagX = Math.max(4, Math.min(STAGE_W - tagW - 4, tagX));
      tagY = Math.max(4, Math.min(STAGE_H - tagH - 4, tagY));

      ctx.fillStyle = filled ? 'rgba(20, 86, 108, 0.94)' : 'rgba(42, 28, 18, 0.92)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(tagX, tagY, tagW, tagH, 4);
      } else {
        ctx.rect(tagX, tagY, tagW, tagH);
      }
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe28a' : (filled ? '#8ce4f2' : '#cfa85e');
      ctx.lineWidth = isSel ? 1.6 : 1.1;
      ctx.stroke();

      ctx.fillStyle = filled ? '#eefcff' : '#fff0cb';
      ctx.fillText(tagTxt, tagX + tagW * 0.5, tagY + tagH * 0.5 + 0.5);
      ctx.restore();
    }

    function drawBottleAndStream(ctx, item, state, trace, isSel, time) {
      var bx = item.x, by = item.y;
      ctx.save();

      // 1. 抛物线弯曲水柱（纯解析连续性包络，零每帧渐变与 setLineDash）
      var pts = trace.streamPoints;
      if (pts > 1) {
        var env = trace.streamEnv;
        ctx.beginPath();
        ctx.moveTo(env[0], env[1]);
        var k;
        for (k = 1; k < pts; k += 2) {
          ctx.lineTo(env[k * 4], env[k * 4 + 1]);
        }
        ctx.lineTo(env[(pts - 1) * 4], env[(pts - 1) * 4 + 1]);
        for (k = pts - 1; k >= 0; k -= 2) {
          ctx.lineTo(env[k * 4 + 2], env[k * 4 + 3]);
        }
        ctx.lineTo(env[2], env[3]);
        ctx.closePath();

        ctx.fillStyle = 'rgba(146, 214, 224, 0.42)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(222, 248, 248, 0.56)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 水柱内流动亮珠（替代每帧 setLineDash，更灵动且极低开销）
        ctx.fillStyle = 'rgba(255, 252, 236, 0.48)';
        for (var p = 0; p < 5; p++) {
          var frac = ((time * 1.15 + p * 0.2) % 1);
          var idx = Math.min(pts - 1, Math.floor(frac * (pts - 1))) * 4;
          var mx = 0.5 * (env[idx] + env[idx + 2]);
          var my = 0.5 * (env[idx + 1] + env[idx + 3]);
          ctx.beginPath();
          ctx.arc(mx, my, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. 老式矿泉水玻璃瓶本体
      ctx.fillStyle = 'rgba(156, 212, 214, 0.28)';
      ctx.strokeStyle = isSel ? PAL.brassHi : PAL.glassEdge;
      ctx.lineWidth = isSel ? 2.2 : 1.4;
      ctx.fillRect(bx - 13, by - 26, 24, 52);
      ctx.strokeRect(bx - 13, by - 26, 24, 52);

      // 瓶内水位（随水压高低升降）
      var v0 = state[item.v0Key] !== undefined ? state[item.v0Key] : item.v0Default;
      var normV = (v0 - item.v0Min) / Math.max(1, item.v0Max - item.v0Min);
      var waterH = 16 + normV * 32;
      ctx.fillStyle = 'rgba(116, 192, 202, 0.44)';
      ctx.fillRect(bx - 11.5, by + 24 - waterH, 21, waterH);
      // 瓶身玻璃竖向高光条
      ctx.fillStyle = 'rgba(255, 250, 234, 0.28)';
      ctx.fillRect(bx - 9, by - 22, 2.5, 42);

      // 进光圆窗 & 黄铜喷嘴 & 木塞
      ctx.fillStyle = 'rgba(255, 244, 204, 0.48)';
      ctx.fillRect(item.winX - 2, item.winYMin, 4, item.winYMax - item.winYMin);
      ctx.fillStyle = PAL.brassMid;
      ctx.fillRect(bx + 10, by - 5, 8, 10);
      ctx.fillStyle = '#4c321d';
      ctx.fillRect(bx - 6, by - 32, 10, 6);
      ctx.restore();
    }

    function drawFishTank(ctx, st, state, trace, time) {
      var filled = state[st.fillKey] !== false;
      ctx.save();
      ctx.fillStyle = 'rgba(162, 208, 202, 0.09)';
      ctx.fillRect(st.xMin, st.surfaceY - 14, st.xMax - st.xMin, st.bottomY - st.surfaceY + 14);

      if (filled) {
        var midY = (st.surfaceY + st.bottomY) * 0.5;
        ctx.fillStyle = 'rgba(118, 190, 196, 0.30)';
        ctx.beginPath();
        ctx.moveTo(st.xMin, st.bottomY);
        ctx.lineTo(st.xMin, st.surfaceY);
        for (var wx = st.xMin; wx <= st.xMax; wx += 14) {
          ctx.lineTo(wx, st.surfaceY + Math.sin(wx * 0.09 + time * 2.6) * 1.4);
        }
        ctx.lineTo(st.xMax, st.bottomY);
        ctx.closePath();
        ctx.fill();

        // 深水微影层（零每帧渐变）
        ctx.fillStyle = 'rgba(54, 114, 126, 0.16)';
        ctx.fillRect(st.xMin + 1, midY, st.xMax - st.xMin - 2, st.bottomY - midY - 1);

        ctx.strokeStyle = 'rgba(224, 248, 246, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(st.xMin, st.surfaceY);
        ctx.lineTo(st.xMax, st.surfaceY);
        ctx.stroke();

        // 缸底细碎卵石层
        ctx.fillStyle = 'rgba(128, 114, 96, 0.44)';
        for (var px = st.xMin + 8; px < st.xMax - 8; px += 14) {
          ctx.beginPath();
          ctx.ellipse(px, st.bottomY - 2, 5, 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        var cf = Math.floor(time * 2.5) % 2 === 0 ? 0 : 64;
        queueGlow(cf, 64, (st.xMin + st.xMax) * 0.55, st.bottomY - 6, 62, 0.30);
      }

      ctx.strokeStyle = PAL.glassEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(st.xMin, st.surfaceY - 14);
      ctx.lineTo(st.xMin, st.bottomY);
      ctx.lineTo(st.xMax, st.bottomY);
      ctx.lineTo(st.xMax, st.surfaceY - 14);
      ctx.stroke();
      ctx.restore();
    }

    function drawTankValve(ctx, cx, cy, filled, isSel) {
      ctx.save();
      ctx.fillStyle = filled ? '#5ba4b4' : PAL.brassMid;
      ctx.beginPath();
      ctx.arc(cx, cy, isSel ? 9.5 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isSel ? PAL.brassHi : '#2b1b10';
      ctx.lineWidth = isSel ? 2.2 : 1.3;
      ctx.stroke();
      ctx.strokeStyle = '#24170c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 4.5, cy);
      ctx.lineTo(cx + 4.5, cy);
      ctx.moveTo(cx, cy - 4.5);
      ctx.lineTo(cx, cy + 4.5);
      ctx.stroke();
      ctx.restore();
    }

    function drawWaterTray(ctx, st, time) {
      ctx.save();
      ctx.fillStyle = 'rgba(130, 198, 204, 0.36)';
      ctx.fillRect(st.xMin, st.surfaceY, st.xMax - st.xMin, st.bottomY - st.surfaceY);
      ctx.strokeStyle = 'rgba(236, 252, 250, 0.74)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var wx = st.xMin; wx <= st.xMax; wx += 12) {
        var wy = st.surfaceY + Math.sin(wx * 0.1 + time * 2.2) * 0.85;
        if (wx === st.xMin) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = PAL.glassEdge;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(st.xMin, st.surfaceY, st.xMax - st.xMin, st.bottomY - st.surfaceY);
      ctx.restore();
    }

    function drawFlintPrism(ctx, cx, cy, side, rotDeg, isSel) {
      optics.getPrismVertices(cx, cy, side, rotDeg, triBuf);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(triBuf[0], triBuf[1]);
      ctx.lineTo(triBuf[2], triBuf[3]);
      ctx.lineTo(triBuf[4], triBuf[5]);
      ctx.closePath();

      ctx.fillStyle = 'rgba(188, 226, 232, 0.30)';
      ctx.fill();

      // 棱面单侧晶莹反光三角（零每帧渐变）
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(triBuf[0], triBuf[1]);
      ctx.lineTo(triBuf[2], triBuf[3]);
      ctx.closePath();
      ctx.fillStyle = 'rgba(236, 248, 250, 0.14)';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(triBuf[0], triBuf[1]);
      ctx.lineTo(triBuf[2], triBuf[3]);
      ctx.lineTo(triBuf[4], triBuf[5]);
      ctx.closePath();
      ctx.strokeStyle = isSel ? PAL.brassHi : '#b0e0d6';
      ctx.lineWidth = isSel ? 2.2 : 1.6;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 250, 236, 0.30)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy); ctx.lineTo(triBuf[0], triBuf[1]);
      ctx.moveTo(cx, cy); ctx.lineTo(triBuf[2], triBuf[3]);
      ctx.moveTo(cx, cy); ctx.lineTo(triBuf[4], triBuf[5]);
      ctx.stroke();

      ctx.fillStyle = isSel ? PAL.cinnabar : PAL.brassMid;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBlackCard(ctx, cx, cy, height, isSel) {
      ctx.save();
      ctx.fillStyle = '#1e1916';
      ctx.fillRect(cx - 4.5, cy - height * 0.5, 9, height);
      ctx.strokeStyle = isSel ? PAL.brassHi : '#866b4a';
      ctx.lineWidth = isSel ? 2 : 1.2;
      ctx.strokeRect(cx - 4.5, cy - height * 0.5, 9, height);
      ctx.fillStyle = isSel ? PAL.cinnabar : PAL.brassMid;
      ctx.beginPath();
      ctx.arc(cx - 8, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawPolarizerShape(ctx, cx, cy, len, segAngleDeg, axisDeg, isSel, isFixed) {
      var half = len * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(segAngleDeg * DEG);

      ctx.fillStyle = isFixed ? 'rgba(66, 76, 86, 0.58)' : 'rgba(54, 72, 84, 0.64)';
      ctx.fillRect(-half, -4, len, 8);
      ctx.strokeStyle = isSel ? PAL.brassHi : (isFixed ? '#8a7352' : PAL.brassMid);
      ctx.lineWidth = isSel ? 2.0 : 1.3;
      ctx.strokeRect(-half, -4, len, 8);

      ctx.strokeStyle = 'rgba(232, 214, 172, 0.34)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (var gx = -half + 6; gx < half - 4; gx += 6) {
        ctx.moveTo(gx, -3);
        ctx.lineTo(gx, 3);
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = isFixed ? '#3b2b1e' : (isSel ? '#4d351e' : '#352518');
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isSel ? PAL.brassHi : PAL.brassMid;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.rotate(axisDeg * DEG);
      ctx.strokeStyle = isFixed ? '#d4b47c' : '#fae09e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6.5, 0); ctx.lineTo(6.5, 0);
      ctx.moveTo(-4, -3); ctx.lineTo(4, -3);
      ctx.moveTo(-4, 3); ctx.lineTo(4, 3);
      ctx.stroke();
      ctx.restore();
    }

    // Layer 4: 复古博物版画细笔触摆件 + 动态受光金边 + 丰富生活小剧场
    function drawTargetsAndHazards(ctx, level, state, trace, anim, time) {
      var i, t, h;

      if (level.chime) {
        drawWindChime(ctx, level.chime.x, level.chime.y, trace.chimeHit, time);
      }

      for (i = 0; i < (level.targets || []).length; i++) {
        t = level.targets[i];
        if (t.kind === 'pothos') {
          drawPothos(ctx, t.x, t.y, trace.mainTargetHit, anim.charge, time);
        } else if (t.kind === 'windmill') {
          drawSolarWindmill(ctx, t.x, t.y, trace.mainTargetHit, Math.min(1, trace.ballFocusHits / 13), anim.charge, time);
        } else if (t.kind === 'musicbox') {
          drawMusicBox(ctx, t.x, t.y, trace.mainTargetHit, anim.charge, time);
        } else if (t.kind === 'moss') {
          drawMossBasin(ctx, t, trace.mainTargetHit || (level.id === 8 && trace.streamBounces >= 1 && !trace.streamLeaked && state.tank_filled && trace.streamEndX >= t.xMin && trace.streamEndX <= t.xMax), anim.charge, time);
        } else if (t.kind === 'key') {
          drawSunkenKey(ctx, t, state.tank_filled !== false, trace.mainTargetHit, anim.charge, time);
        } else if (t.kind === 'darkbox') {
          drawDarkroomBox(ctx, t, trace.redBoxHit, trace.badBoxHit, anim.charge, time);
        } else if (t.kind === 'algae') {
          drawAlgaeJar(ctx, t, trace.algaeBlueHit, time);
        } else if (t.kind === 'painting') {
          drawScrollPainting(ctx, t.x, t.y, trace.glareHitPainting ? trace.glareResidual : 0.85, trace.glareHitPainting && trace.glareResidual <= 0.03, time);
        } else if (t.kind === 'orchid') {
          var oOk = trace.orchidHit && trace.orchidIntensity >= 0.40 && trace.orchidIntensity <= 0.60;
          var oHot = trace.orchidHit && trace.orchidIntensity > 0.70;
          drawOrchid(ctx, t.x, t.y, oOk, oHot, anim.charge, time);
        }
      }

      for (i = 0; i < (level.hazards || []).length; i++) {
        h = level.hazards[i];
        if (h.kind === 'cat') {
          drawSleepingCat(ctx, h.x, h.y, trace.hazardType === 'cat', anim.hazardFlash, time);
        } else if (h.kind === 'newspaper') {
          drawOldNewspaper(ctx, h.x, h.y, anim.scorchProgress, time);
        } else if (h.kind === 'dove') {
          drawWindowDove(ctx, h.x, h.y, trace.hazardType === 'dove', time);
        } else if (h.kind === 'socket') {
          drawSplashSocket(ctx, h.x, h.y, trace.hazardType === 'overflow', time);
        } else if (h.kind === 'puffer') {
          drawPufferfish(ctx, h.x, h.y, trace.hazardType === 'puffer', time);
        }
      }

      // 达标蓄能 1.2s 环绕暖金进度弧
      if (anim.charge > 0.02 && level.targets && level.targets.length > 0) {
        var mt = level.targets[0];
        var mx = mt.x;
        var my = mt.y !== undefined ? mt.y : 0.5 * (mt.yMin + mt.yMax);
        ctx.save();
        ctx.strokeStyle = 'rgba(246, 208, 124, 0.25)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(mx, my, 27, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#fae090';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(mx, my, 27, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, anim.charge));
        ctx.stroke();
        ctx.restore();
      }

      // 自动救援扣零险星前的可见琥珀->朱砂预警倒计时环
      if (anim.hazardMeter > 0.15 && trace.hazardType) {
        var wx = 0, wy = 0, wr = 24, foundW = false;
        var hazType = trace.hazardType;
        if (hazType === 'leak' && trace.streamLeaked) {
          wx = trace.streamLeakX;
          wy = trace.streamLeakY;
          wr = 20;
          foundW = true;
        } else if (hazType === 'overexpose') {
          for (i = 0; i < (level.targets || []).length; i++) {
            if (level.targets[i].kind === 'darkbox') {
              wx = level.targets[i].x + 4;
              wy = 0.5 * (level.targets[i].yMin + level.targets[i].yMax);
              wr = 28;
              foundW = true;
              break;
            }
          }
        } else if (hazType === 'orchid_bright') {
          for (i = 0; i < (level.targets || []).length; i++) {
            if (level.targets[i].kind === 'orchid') {
              wx = level.targets[i].x;
              wy = level.targets[i].y;
              wr = 26;
              foundW = true;
              break;
            }
          }
        } else {
          var matchKind = hazType === 'overflow' ? 'socket' : hazType;
          for (i = 0; i < (level.hazards || []).length; i++) {
            if (level.hazards[i].kind === matchKind) {
              wx = level.hazards[i].x;
              wy = level.hazards[i].y;
              wr = (level.hazards[i].r || 20) + 7;
              foundW = true;
              break;
            }
          }
        }
        if (foundW) {
          var hm = Math.min(1, anim.hazardMeter);
          var pulseW = 0.65 + 0.35 * Math.sin(time * 12);
          ctx.save();
          ctx.strokeStyle = hm > 0.72
            ? ('rgba(216, 76, 56, ' + (0.45 * pulseW).toFixed(3) + ')')
            : ('rgba(232, 162, 46, ' + (0.38 * pulseW).toFixed(3) + ')');
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = hm > 0.72 ? '#e44d38' : '#f2aa36';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(wx, wy, wr, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * hm);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 铜风铃（细绳 + 铜环 + 钟罩反光 + 内部铃舌 + 飘动纸签）
    function drawWindChime(ctx, x, y, lit, time) {
      var sway = lit ? Math.sin(time * 7.5) * 0.18 : Math.sin(time * 1.4) * 0.035;
      ctx.save();
      ctx.translate(x, y - 15);
      ctx.rotate(sway);

      // 细麻绳与顶部小铜环
      ctx.strokeStyle = 'rgba(226, 196, 142, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(0, 4);
      ctx.stroke();
      ctx.strokeStyle = PAL.brassHi;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 4.5, 2.2, 0, Math.PI * 2);
      ctx.stroke();

      // 玻璃/铜檐钟罩
      ctx.fillStyle = lit ? 'rgba(252, 226, 152, 0.46)' : 'rgba(182, 218, 212, 0.24)';
      ctx.strokeStyle = lit ? PAL.rimGold : PAL.glassEdge;
      ctx.lineWidth = lit ? 1.8 : 1.1;
      ctx.beginPath();
      ctx.arc(0, 14, 9.5, Math.PI, 0);
      ctx.lineTo(10.5, 20);
      ctx.lineTo(-10.5, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 钟罩左侧高光反光弧
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.62)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(-1, 14, 6.5, Math.PI * 1.12, Math.PI * 1.44);
      ctx.stroke();

      // 钟内晃动黄铜铃舌与坠绳
      var clapperX = lit ? Math.sin(time * 11) * 3.2 : Math.sin(time * 2) * 0.6;
      ctx.strokeStyle = PAL.brassMid;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.lineTo(clapperX, 23);
      ctx.stroke();
      ctx.fillStyle = lit ? '#ffe69e' : PAL.brassHi;
      ctx.beginPath();
      ctx.arc(clapperX, 20.5, 2.1, 0, Math.PI * 2);
      ctx.fill();

      // 飘动朱砂金边风铃纸签
      ctx.save();
      ctx.translate(clapperX, 23);
      ctx.rotate(lit ? Math.sin(time * 8 + 1) * 0.22 : 0.04);
      ctx.fillStyle = lit ? '#e88b56' : '#85664b';
      ctx.fillRect(-2.4, 0, 4.8, 10.5);
      ctx.strokeStyle = lit ? PAL.rimGold : 'rgba(40, 26, 16, 0.5)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-2.4, 0, 4.8, 10.5);
      ctx.restore();

      ctx.restore();
      if (lit) queueGlow(0, 0, x, y, 38, 0.54);
    }

    // 复古博物版画绿萝（排线陶盆 + 双唇盆沿 + 7 叶双层心形脉络 + 单侧受光暖金叶缘）
    function drawPothos(ctx, x, y, lit, charge, time) {
      var lift = lit ? 0.14 + charge * 0.18 : 0;
      ctx.save();
      ctx.translate(x, y);

      // 陶土底碟
      ctx.fillStyle = '#5c3626';
      ctx.fillRect(-13, 22.5, 26, 3.0);
      // 陶土花盆主体 + 盆沿领口
      ctx.fillStyle = lit ? '#8e553b' : '#714531';
      ctx.beginPath();
      ctx.moveTo(-15, 7);
      ctx.lineTo(15, 7);
      ctx.lineTo(11, 22.5);
      ctx.lineTo(-11, 22.5);
      ctx.closePath();
      ctx.fill();
      // 盆体右侧博物版画排线阴影 + 左侧受光暖金边
      ctx.strokeStyle = 'rgba(38, 21, 13, 0.42)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(4, 10.5); ctx.lineTo(11.5, 10.5);
      ctx.moveTo(5, 14.5); ctx.lineTo(10.8, 14.5);
      ctx.moveTo(5.5, 18.5); ctx.lineTo(10.0, 18.5);
      ctx.stroke();
      ctx.strokeStyle = lit ? PAL.rimGold : 'rgba(240, 204, 152, 0.34)';
      ctx.lineWidth = lit ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.moveTo(-14.2, 9); ctx.lineTo(-10.8, 21.8);
      ctx.stroke();
      // 盆口厚唇
      ctx.fillStyle = lit ? '#a36446' : '#85533a';
      ctx.fillRect(-16.5, 4.2, 33, 4.2);
      ctx.strokeStyle = lit ? PAL.rimGold : '#2d1c13';
      ctx.lineWidth = 1.15;
      ctx.strokeRect(-16.5, 4.2, 33, 4.2);
      ctx.beginPath();
      ctx.moveTo(-14.8, 8.4); ctx.lineTo(-11, 22.5); ctx.lineTo(11, 22.5); ctx.lineTo(14.8, 8.4);
      ctx.stroke();

      // 7 片双层心形绿萝叶（2 片背衬深叶 + 5 片前景亮叶，含中脉、3 对侧脉与迎光暖金边）
      var leaves = [
        { a: -1.12 + lift, len: 19, s: 0.88, back: true },
        { a: 1.14 - lift, len: 18, s: 0.86, back: true },
        { a: -0.78 + lift * 0.9, len: 24, s: 1.02, back: false },
        { a: -0.34 + lift * 0.5, len: 28, s: 1.12, back: false },
        { a: 0.10, len: 26, s: 1.05, back: false },
        { a: 0.56 - lift * 0.5, len: 24, s: 0.96, back: false },
        { a: 0.94 - lift * 0.8, len: 20, s: 0.88, back: false }
      ];
      for (var i = 0; i < leaves.length; i++) {
        var lf = leaves[i];
        ctx.save();
        ctx.rotate(lf.a + Math.sin(time * 2.1 + i) * (lit ? 0.045 : 0.012));
        ctx.fillStyle = lit
          ? (lf.back ? '#3f6a3c' : '#588a4f')
          : (lf.back ? '#263226' : '#324231');
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.bezierCurveTo(-10.5 * lf.s, -6, -9.5 * lf.s, -lf.len, 0, -lf.len - 4.5);
        ctx.bezierCurveTo(9.5 * lf.s, -lf.len, 10.5 * lf.s, -6, 0, 4);
        ctx.fill();
        ctx.strokeStyle = PAL.inkBase;
        ctx.lineWidth = 1.0;
        ctx.stroke();
        // 单侧迎光暖金叶缘
        ctx.strokeStyle = lit ? PAL.rimGold : 'rgba(182, 196, 152, 0.30)';
        ctx.lineWidth = lit ? 1.55 : 0.85;
        ctx.beginPath();
        ctx.moveTo(-1, 2);
        ctx.bezierCurveTo(-9.5 * lf.s, -6, -8.5 * lf.s, -lf.len + 1, 0, -lf.len - 3.6);
        ctx.stroke();
        // 中脉 + 3 对羽状侧脉
        ctx.strokeStyle = lit ? 'rgba(250, 224, 156, 0.62)' : 'rgba(24, 30, 22, 0.52)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(0, -lf.len + 1);
        for (var v = 1; v <= 3; v++) {
          var vy = -lf.len * (v * 0.24);
          var vw = 4.6 * lf.s * (1 - v * 0.16);
          ctx.moveTo(0, vy); ctx.lineTo(-vw, vy - 2.6);
          ctx.moveTo(0, vy); ctx.lineTo(vw, vy - 2.6);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      if (lit) queueGlow(0, 0, x, y - 4, 54, 0.36 + charge * 0.25);
    }

    // 午睡橘猫（柔和呼吸/卷尾/虎斑/严密贴合椭圆躯干的 ctx.ellipse 迎光背脊/惊醒拍帘小剧场）
    function drawSleepingCat(ctx, x, y, dazzled, flash, time) {
      var breath = dazzled ? 0 : Math.sin(time * 2.0) * 0.6;
      var bodyCy = 6 - breath * 0.5;
      var bodyRy = 12 + breath * 0.4;
      ctx.save();
      ctx.translate(x, y);

      // 卷曲虎斑猫尾（睡时慢摇，惊醒时炸毛竖起）
      ctx.strokeStyle = dazzled ? '#e09248' : '#8f603d';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (dazzled) {
        var flick = Math.sin(time * 18) * 3;
        ctx.moveTo(16, 4);
        ctx.quadraticCurveTo(25 + flick, -8, 19 + flick * 0.5, -18);
      } else {
        var swayT = Math.sin(time * 1.4) * 2;
        ctx.moveTo(16, 8);
        ctx.quadraticCurveTo(25, 12 + swayT, 16, 16);
        ctx.quadraticCurveTo(6, 18, 2, 15);
      }
      ctx.stroke();
      ctx.strokeStyle = '#2a1d14';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 蜷缩猫身 + 暖橘虎斑背纹
      ctx.fillStyle = dazzled ? '#dd8f47' : '#96643f';
      ctx.beginPath();
      ctx.ellipse(0, bodyCy, 20, bodyRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dazzled ? PAL.rimGold : '#2a1d14';
      ctx.lineWidth = 1.35;
      ctx.stroke();

      // 严密贴合椭圆躯干的单侧迎光暖金背脊轮廓边（严格使用同参数 ctx.ellipse，绝不悬空错位！）
      ctx.strokeStyle = dazzled ? PAL.rimGold : 'rgba(252, 222, 162, 0.44)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.ellipse(0, bodyCy, 19.4, bodyRy - 0.5, 0, Math.PI * 1.18, Math.PI * 1.78);
      ctx.stroke();

      // 虎斑条纹
      ctx.strokeStyle = 'rgba(64, 34, 16, 0.48)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-1, bodyCy - 9.5); ctx.quadraticCurveTo(2, bodyCy - 4.5, 0, bodyCy + 0.5);
      ctx.moveTo(5, bodyCy - 8.5); ctx.quadraticCurveTo(8, bodyCy - 3.5, 6, bodyCy + 1.5);
      ctx.moveTo(11, bodyCy - 6.5); ctx.quadraticCurveTo(13, bodyCy - 2.5, 11, bodyCy + 1.5);
      ctx.stroke();

      // 猫头与带内耳绒毛的双耳
      ctx.fillStyle = dazzled ? '#e4974f' : '#a46f47';
      ctx.beginPath();
      ctx.arc(-11, -3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dazzled ? PAL.rimGold : '#2a1d14';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-18, -10); ctx.lineTo(-15, -18.5); ctx.lineTo(-10, -12);
      ctx.moveTo(-9, -12); ctx.lineTo(-4, -18.5); ctx.lineTo(-2, -9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d89c78';
      ctx.beginPath();
      ctx.moveTo(-16.5, -11); ctx.lineTo(-15, -16); ctx.lineTo(-11.5, -12);
      ctx.moveTo(-8, -12); ctx.lineTo(-5, -16); ctx.lineTo(-3.5, -10.5);
      ctx.fill();

      // 粉鼻与三根精细胡须
      ctx.fillStyle = '#d88276';
      ctx.beginPath();
      ctx.arc(-11, 0.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dazzled ? '#fff2cf' : 'rgba(242, 224, 194, 0.68)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-17, -1.5); ctx.lineTo(-25, -3.5);
      ctx.moveTo(-17, 0.5); ctx.lineTo(-25, 1.2);
      ctx.moveTo(-16.5, 2.2); ctx.lineTo(-23.5, 4.0);
      ctx.moveTo(-5, -1.5); ctx.lineTo(2.5, -3.0);
      ctx.moveTo(-5, 0.5); ctx.lineTo(2.5, 1.5);
      ctx.stroke();

      // 睡眼 / 炸毛惊醒眼 + 拍帘猫爪 + 实体百叶小布帘
      ctx.strokeStyle = '#25170e';
      ctx.lineWidth = 1.3;
      if (dazzled || flash > 0.1) {
        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(-14, -4, 2.5, 0, Math.PI * 2);
        ctx.arc(-8, -4, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#20130b';
        ctx.beginPath();
        ctx.arc(-14, -4, 1.1, 0, Math.PI * 2);
        ctx.arc(-8, -4, 1.1, 0, Math.PI * 2);
        ctx.fill();

        // 抬起的拍帘橘爪
        var pawLift = Math.sin(time * 16) * 2.2;
        ctx.fillStyle = '#ebb06a';
        ctx.beginPath();
        ctx.ellipse(-2, -13 + pawLift, 4.5, 3.2, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c1c12';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 拉下的木片百叶小布帘与黄铜拉绳坠
        ctx.fillStyle = '#d4c09b';
        ctx.fillRect(-23, -30, 46, 15);
        ctx.strokeStyle = '#5c422c';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-23, -30, 46, 15);
        ctx.strokeStyle = 'rgba(92, 66, 44, 0.55)';
        ctx.beginPath();
        ctx.moveTo(-22, -25); ctx.lineTo(22, -25);
        ctx.moveTo(-22, -20); ctx.lineTo(22, -20);
        ctx.stroke();
        ctx.strokeStyle = '#9c7842';
        ctx.beginPath();
        ctx.moveTo(18, -15); ctx.lineTo(18, -7);
        ctx.stroke();
        ctx.fillStyle = PAL.brassHi;
        ctx.beginPath();
        ctx.arc(18, -6, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-16, -3); ctx.quadraticCurveTo(-14, -0.8, -12, -3);
        ctx.moveTo(-10, -3); ctx.quadraticCurveTo(-8, -0.8, -6, -3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 第 2 关太阳能铜翅风车（铆钉底座 + 铜集热盘 + 旋转风叶与高速光弧）
    function drawSolarWindmill(ctx, x, y, lit, heatRatio, charge, time) {
      ctx.save();
      ctx.translate(x, y);
      // 阶梯黄铜底座与铆钉立柱
      ctx.fillStyle = '#5f4326';
      ctx.fillRect(-14, 15, 28, 4.5);
      ctx.fillRect(-10, 12, 20, 3.5);
      ctx.fillRect(-2.2, -2, 4.4, 14);
      ctx.strokeStyle = lit ? PAL.rimGold : '#2a1c10';
      ctx.lineWidth = 1;
      ctx.strokeRect(-14, 15, 28, 4.5);
      // 集热铜盘
      ctx.fillStyle = lit ? '#e8ab54' : '#523b27';
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lit ? PAL.rimGold : PAL.brassDark;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // 高速旋转动态残影金环
      if (lit) {
        ctx.strokeStyle = 'rgba(255, 232, 168, 0.34)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 17, time * 7, time * 7 + Math.PI * 0.7);
        ctx.stroke();
      }

      // 4 片铆接铜翅风叶
      var spin = lit ? time * (8.0 + charge * 6.5) : time * (0.45 + heatRatio * 1.8);
      ctx.rotate(spin);
      for (var k = 0; k < 4; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.fillStyle = lit ? '#e5b25f' : '#6c5033';
        ctx.beginPath();
        ctx.moveTo(4, -2.2);
        ctx.lineTo(19, -5.5);
        ctx.lineTo(17.5, 4.2);
        ctx.lineTo(4, 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = lit ? '#fff2c8' : '#2d1e12';
        ctx.lineWidth = 1;
        ctx.stroke();
        // 叶面加强筋与铆钉
        ctx.strokeStyle = lit ? 'rgba(255, 248, 224, 0.55)' : 'rgba(40, 26, 14, 0.45)';
        ctx.beginPath();
        ctx.moveTo(5, 0); ctx.lineTo(16, -0.5);
        ctx.stroke();
      }
      // 中心铜轴帽
      ctx.fillStyle = lit ? '#fff0bd' : PAL.brassHi;
      ctx.beginPath();
      ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (lit) queueGlow(192, 0, x, y, 44, 0.54);
    }

    // 第 2 关旧报纸（焦黄卷角 + 背面折角 + 双栏报头排线 + 预烘焙焦晕 + 淡青烟）
    function drawOldNewspaper(ctx, x, y, scorch, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.14);

      var curl = scorch * 5.5;
      ctx.fillStyle = scorch > 0.25 ? '#d4be96' : '#e5d7bc';
      ctx.beginPath();
      ctx.moveTo(-19, -11.5);
      ctx.lineTo(19 - curl, -11.5 + curl * 0.4);
      ctx.lineTo(19, 11.5);
      ctx.lineTo(-19, 11.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#6c563d';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 卷起的小角背面折角
      if (curl > 0.6) {
        ctx.fillStyle = '#b4956a';
        ctx.beginPath();
        ctx.moveTo(19 - curl, -11.5 + curl * 0.4);
        ctx.lineTo(19 - curl * 0.25, -11.5 + curl * 1.35);
        ctx.lineTo(19, -11.5 + curl * 1.0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#5a3a1e';
        ctx.stroke();
      }

      // 复古报头横栏与双栏木刻印刷排线
      ctx.fillStyle = 'rgba(64, 48, 34, 0.58)';
      ctx.fillRect(-15, -8.2, 26, 2.8);
      ctx.fillStyle = 'rgba(72, 56, 42, 0.42)';
      ctx.fillRect(-15, -3, 12, 1.5);
      ctx.fillRect(-15, 0.5, 13, 1.5);
      ctx.fillRect(-15, 4, 11, 1.5);
      ctx.fillRect(-15, 7.5, 13, 1.5);
      ctx.fillRect(1, -3, 13, 1.5);
      ctx.fillRect(1, 0.5, 12, 1.5);
      ctx.fillRect(1, 4, 13, 1.5);
      ctx.fillRect(1, 7.5, 10, 1.5);

      if (scorch > 0.04) {
        var sz = 14 + scorch * 22;
        ctx.globalAlpha = Math.min(1, scorch * 0.95);
        ctx.drawImage(spriteAtlas, 192, 64, 64, 64, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      if (scorch > 0.15) {
        ctx.save();
        for (var i = 0; i < 6; i++) {
          var phase = (time * 0.75 + i / 6) % 1;
          var sx = x + Math.sin(phase * 5 + i) * 7;
          var sy = y - 6 - phase * 38;
          ctx.fillStyle = 'rgba(206, 210, 216, ' + ((1 - phase) * 0.42 * scorch).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(sx, sy, 3 + phase * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 第 3 关水晶八音盒（胡桃木座 + 黄铜锁扣 + 水晶穹罩高光 + 双咬合发条齿轮）
    function drawMusicBox(ctx, x, y, lit, charge, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#63412b';
      ctx.fillRect(-20, 4, 40, 14);
      ctx.strokeStyle = lit ? PAL.rimGold : '#281910';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-20, 4, 40, 14);
      ctx.strokeStyle = 'rgba(232, 196, 118, 0.45)';
      ctx.strokeRect(-16, 7, 32, 8);
      ctx.fillStyle = PAL.brassHi;
      ctx.fillRect(-3.2, 8.5, 6.4, 4.2);

      // 水晶穹罩与左侧高光弧
      ctx.fillStyle = lit ? 'rgba(255, 242, 200, 0.38)' : 'rgba(180, 220, 214, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 4, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = lit ? PAL.rimGold : PAL.glassEdge;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.56)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 4, 14, Math.PI * 1.15, Math.PI * 1.48);
      ctx.stroke();

      // 双咬合黄铜发条齿轮
      ctx.save();
      ctx.translate(-3, -3);
      ctx.rotate(lit ? time * 4.2 : 0);
      ctx.strokeStyle = lit ? '#ffe6a6' : PAL.brassMid;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
      ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
      ctx.moveTo(0, -7); ctx.lineTo(0, 7);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(6.8, -1);
      ctx.rotate(lit ? -time * 6.4 : 0.4);
      ctx.strokeStyle = lit ? PAL.brassHi : '#9a7436';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.moveTo(-4.8, 0); ctx.lineTo(4.8, 0);
      ctx.moveTo(0, -4.8); ctx.lineTo(0, 4.8);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      if (lit) queueGlow(0, 0, x, y - 2, 54, 0.42 + charge * 0.25);
    }

    // 第 3 关窗沿白鸽（尾羽 + 版画叠羽线 + 惊飞扑翅小剧场）
    function drawWindowDove(ctx, x, y, startled, time) {
      ctx.save();
      ctx.translate(x, y + (startled ? -Math.abs(Math.sin(time * 12)) * 9 : 0));
      // 尾羽
      ctx.fillStyle = startled ? '#e6dcc8' : '#968b7c';
      ctx.beginPath();
      ctx.moveTo(-8, 4); ctx.lineTo(-20, 9); ctx.lineTo(-17, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#362d24';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 鸽身与头颈
      ctx.fillStyle = startled ? '#f6eee0' : '#b0a596';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13, 8, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8.5, -5.5, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 喙与眼
      ctx.fillStyle = '#d49a4c';
      ctx.beginPath();
      ctx.moveTo(13.5, -6.2); ctx.lineTo(18, -4.5); ctx.lineTo(13.5, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PAL.inkBase;
      ctx.beginPath();
      ctx.arc(10, -6.2, 1.1, 0, Math.PI * 2);
      ctx.fill();
      if (startled) {
        var flap = Math.sin(time * 24) * 5;
        ctx.fillStyle = '#fbf5e8';
        ctx.beginPath();
        ctx.moveTo(-2, -1);
        ctx.quadraticCurveTo(-14, -18 + flap, -20, -10 + flap * 0.5);
        ctx.lineTo(-6, 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = PAL.rimGold;
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#5c5246';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(-1, 2, 7.5, -0.3, 1.4);
        ctx.arc(-3, 2, 4.5, -0.2, 1.3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 第 4 / 8 关桌底暗格接水盆与夜光苔藓瓶（水光陶盆 + 软木塞圆瓶 + 绒苔蕨芽）
    function drawMossBasin(ctx, t, lit, charge, time) {
      var cx = (t.xMin + t.xMax) * 0.5;
      var y = t.y;
      ctx.save();
      ctx.fillStyle = '#533d2f';
      ctx.beginPath();
      ctx.moveTo(t.xMin, y);
      ctx.lineTo(t.xMax, y);
      ctx.lineTo(t.xMax - 5, y + 16);
      ctx.lineTo(t.xMin + 5, y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = lit ? PAL.rimGold : '#281c14';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 212, 220, 0.40)';
      ctx.fillRect(t.xMin + 3, y + 1, (t.xMax - t.xMin) - 6, 2.8);

      ctx.fillStyle = lit ? 'rgba(142, 232, 158, 0.44)' : 'rgba(68, 102, 74, 0.36)';
      ctx.beginPath();
      ctx.arc(cx, y - 6.5, 12.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lit ? '#ccf8b0' : PAL.glassEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(cx - 4, y - 22.5, 8, 4.2);
      ctx.fillStyle = lit ? '#84e888' : '#3d6b42';
      ctx.beginPath();
      ctx.arc(cx - 3.5, y - 2, 5.2, Math.PI, 0);
      ctx.arc(cx + 3.5, y - 2, 5.8, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = lit ? '#e4ffb8' : '#587c52';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, y - 5); ctx.quadraticCurveTo(cx - 3, y - 12, cx - 5, y - 13);
      ctx.moveTo(cx + 2, y - 5); ctx.quadraticCurveTo(cx + 5, y - 12, cx + 6, y - 13);
      ctx.stroke();
      ctx.restore();
      if (lit) queueGlow(0, 0, cx, y - 4, 48, 0.46 + charge * 0.25);
    }

    function drawSplashSocket(ctx, x, y, wet, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = wet ? '#c0533e' : '#5e4f42';
      ctx.fillRect(-9, -12, 18, 24);
      ctx.strokeStyle = wet ? '#ffd8a8' : '#2a2018';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-9, -12, 18, 24);
      ctx.fillStyle = '#241a13';
      ctx.fillRect(-4, -5, 2.5, 5);
      ctx.fillRect(1.5, -5, 2.5, 5);
      if (wet) {
        ctx.strokeStyle = '#a4e0f8';
        ctx.beginPath();
        ctx.arc(0, -14, 5 + (time * 12) % 6, Math.PI, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 第 5 关缸底真·黄铜钥匙 + 浅水半透明虚像
    function drawSunkenKey(ctx, t, filled, lit, charge, time) {
      if (filled) {
        ctx.save();
        ctx.translate(t.virtualX, t.virtualY);
        ctx.globalAlpha = 0.44;
        ctx.strokeStyle = '#d4e8dc';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(-8, 0, 6, 0, Math.PI * 2);
        ctx.moveTo(-2, 0); ctx.lineTo(14, 0);
        ctx.moveTo(9, 0); ctx.lineTo(9, 5);
        ctx.moveTo(13, 0); ctx.lineTo(13, 5);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(234, 248, 238, 0.92)';
        ctx.font = 'bold 11.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('浅水虚像', 2, -10);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(t.x, t.y - 6);
      ctx.strokeStyle = lit ? '#ffeba6' : PAL.brassMid;
      ctx.fillStyle = lit ? '#f4cc72' : '#967238';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(-10, 0, 6.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3, 0); ctx.lineTo(15, 0);
      ctx.moveTo(10, 0); ctx.lineTo(10, 6);
      ctx.moveTo(14, 0); ctx.lineTo(14, 5);
      ctx.stroke();
      ctx.restore();
      if (lit) queueGlow(0, 0, t.x, t.y - 6, 48, 0.48 + charge * 0.25);
    }

    // 第 5 关午睡鼓腮河豚（14 根辐射尖刺 + 鼓腮嘟嘴 + 三连上浮气泡）
    function drawPufferfish(ctx, x, y, puffed, time) {
      var r = puffed ? 16.5 + Math.sin(time * 16) * 1.4 : 11.2;
      ctx.save();
      ctx.translate(x, y - 14);

      // 惊醒鼓腮时的 14 根周身辐射版画尖刺
      if (puffed) {
        ctx.strokeStyle = '#f8dea0';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (var sp = 0; sp < 14; sp++) {
          var sa = (sp / 14) * Math.PI * 2;
          ctx.moveTo(Math.cos(sa) * (r - 1), Math.sin(sa) * (r * 0.92 - 1));
          ctx.lineTo(Math.cos(sa) * (r + 4.4), Math.sin(sa) * (r * 0.92 + 4.4));
        }
        ctx.stroke();
      }

      // 尾鳍
      var finWag = Math.sin(time * (puffed ? 18 : 3.5)) * 2;
      ctx.fillStyle = puffed ? '#c69354' : '#586d66';
      ctx.beginPath();
      ctx.moveTo(r - 2, 0);
      ctx.lineTo(r + 7, -5 + finWag * 0.5);
      ctx.lineTo(r + 7, 5 + finWag * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PAL.inkBase;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 鱼身与浅色圆肚
      ctx.fillStyle = puffed ? '#d6a05a' : '#647972';
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * (puffed ? 0.92 : 0.72), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = puffed ? 'rgba(250, 236, 198, 0.55)' : 'rgba(218, 226, 214, 0.32)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.28, r * 0.78, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = puffed ? PAL.rimGold : '#242e2a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * (puffed ? 0.92 : 0.72), 0, 0, Math.PI * 2);
      ctx.stroke();

      // 惊醒眼眸 + 鼓腮嘟嘴 + 三连上浮气泡
      if (puffed) {
        ctx.fillStyle = '#fff6df';
        ctx.beginPath();
        ctx.arc(-5.5, -3, 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1f1610';
        ctx.beginPath();
        ctx.arc(-6.0, -3, 1.4, 0, Math.PI * 2);
        ctx.fill();
        // 鼓腮小圆嘟嘴
        ctx.strokeStyle = '#5a361a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(-r + 3.2, 2, 2.2, 0, Math.PI * 2);
        ctx.stroke();
        // 三连上浮气泡
        ctx.strokeStyle = 'rgba(224, 248, 252, 0.88)';
        ctx.lineWidth = 1.1;
        for (var i = 0; i < 3; i++) {
          var by = -16 - ((time * 28 + i * 11) % 28);
          ctx.beginPath();
          ctx.arc(-8 + i * 5.5, by, 2.4 - i * 0.3, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = '#201812';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-7.5, -2); ctx.quadraticCurveTo(-5, 0, -2.5, -2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 第 6 / 8 关实体胡桃木暗箱（四角黄铜包角 + 红灯指示珠 + 弯月阁楼显影 / 过曝卷边）
    function drawDarkroomBox(ctx, t, redOk, badExpose, charge, time) {
      var x = t.x - 16;
      var y = t.yMin - 4;
      var w = 44;
      var h = (t.yMax - t.yMin) + 8;
      ctx.save();

      ctx.fillStyle = '#241914';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#845d3f';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, w, h);

      // 四角黄铜包角 + 左侧遮光木唇
      ctx.fillStyle = PAL.brassMid;
      ctx.fillRect(x - 1, y - 1, 5, 5);
      ctx.fillRect(x + w - 4, y - 1, 5, 5);
      ctx.fillRect(x - 1, y + h - 4, 5, 5);
      ctx.fillRect(x + w - 4, y + h - 4, 5, 5);
      ctx.fillStyle = '#4c3423';
      ctx.fillRect(x - 4, y + 3, 6, 5);
      ctx.fillRect(x - 4, y + h - 8, 6, 5);

      // 暗箱顶部安全红灯指示珠
      ctx.fillStyle = badExpose ? '#ffffff' : (redOk ? '#ff644e' : '#582822');
      ctx.beginPath();
      ctx.arc(x + w * 0.55, y - 3, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // 内部蓝敏黑白相纸
      var px = x + 11, py = y + 8, pw = 25, ph = h - 16;
      if (badExpose) {
        ctx.fillStyle = '#faf8f2';
        ctx.beginPath();
        ctx.moveTo(px + 1, py + 1);
        ctx.lineTo(px + pw - 6, py + 2);
        ctx.lineTo(px + pw, py + 8);
        ctx.lineTo(px + pw - 1, py + ph - 1);
        ctx.lineTo(px + 2, py + ph - 3);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#c8c0b0';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ddd6c6';
        ctx.beginPath();
        ctx.moveTo(px + pw - 6, py + 2);
        ctx.lineTo(px + pw - 6, py + 8);
        ctx.lineTo(px + pw, py + 8);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = redOk ? '#54231c' : '#302420';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = redOk ? '#f07c66' : '#644d42';
        ctx.lineWidth = 1.05;
        ctx.strokeRect(px, py, pw, ph);
        // 红光安全显影：浮现复古阁楼屋檐与精致弯月
        if (redOk) {
          var devAlpha = (0.44 + charge * 0.52).toFixed(2);
          ctx.fillStyle = 'rgba(248, 166, 146, ' + devAlpha + ')';
          ctx.beginPath();
          ctx.moveTo(px + 3, py + ph - 4);
          ctx.lineTo(px + 12, py + 8);
          ctx.lineTo(px + 21, py + ph - 4);
          ctx.closePath();
          ctx.fill();
          // 弯月显影（主月圆 + 深红底圆切出月牙）
          ctx.beginPath();
          ctx.arc(px + 18, py + 7, 3.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#54231c';
          ctx.beginPath();
          ctx.arc(px + 19.4, py + 6.2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      if (redOk && !badExpose) {
        queueGlow(64, 0, t.x + 6, 0.5 * (t.yMin + t.yMax), 46, 0.55);
      }
    }

    // 第 6 / 8 关水藻标本玻璃瓶（软木塞 + 玻璃高光 + 蓝光上升氧泡）
    function drawAlgaeJar(ctx, t, blueLit, time) {
      var cx = t.x + 2;
      var cy = 0.5 * (t.yMin + t.yMax);
      var h = t.yMax - t.yMin - 6;
      ctx.save();
      ctx.fillStyle = blueLit ? 'rgba(92, 178, 204, 0.38)' : 'rgba(124, 160, 152, 0.22)';
      ctx.fillRect(cx - 12, cy - h * 0.5, 24, h);
      ctx.strokeStyle = blueLit ? '#92ceff' : PAL.glassEdge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 12, cy - h * 0.5, 24, h);
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(cx - 6, cy - h * 0.5 - 4.2, 12, 4.2);
      ctx.fillStyle = 'rgba(240, 252, 255, 0.32)';
      ctx.fillRect(cx - 9, cy - h * 0.44, 2.2, h * 0.84);

      ctx.strokeStyle = blueLit ? '#6cd090' : '#3e5a47';
      ctx.lineWidth = 2.1;
      for (var k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * 5, cy + h * 0.45);
        ctx.quadraticCurveTo(cx + k * 5 + Math.sin(time * 2.5 + k) * 3, cy, cx + k * 4, cy - h * 0.26);
        ctx.stroke();
      }
      if (blueLit) {
        ctx.fillStyle = 'rgba(196, 236, 255, 0.90)';
        for (var b = 0; b < 5; b++) {
          var prog = (time * 0.92 + b * 0.20) % 1;
          ctx.beginPath();
          ctx.arc(cx - 6 + b * 3, cy + h * 0.36 - prog * (h * 0.72), 1.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      if (blueLit) queueGlow(128, 0, cx, cy, 42, 0.48);
    }

    // 第 7 关古画卷轴（红木玉轴 + 远近双山 + 孤舟 + 朱砂印 + 真实眩光白雾）
    function drawScrollPainting(ctx, x, y, glareRatio, clearOk, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#5e3c24';
      ctx.fillRect(-21, -24.5, 42, 4.2);
      ctx.fillRect(-21, 20.3, 42, 4.2);
      // 玉轴端
      ctx.fillStyle = '#c8d6c4';
      ctx.fillRect(-23.2, -24.2, 2.4, 3.6);
      ctx.fillRect(20.8, -24.2, 2.4, 3.6);
      ctx.fillRect(-23.2, 20.6, 2.4, 3.6);
      ctx.fillRect(20.8, 20.6, 2.4, 3.6);

      ctx.fillStyle = '#ece0c6';
      ctx.fillRect(-17.5, -20, 35, 40);
      // 淡墨远山
      ctx.fillStyle = 'rgba(84, 78, 70, 0.48)';
      ctx.beginPath();
      ctx.moveTo(-16, 4); ctx.lineTo(-7, -11); ctx.lineTo(3, -1); ctx.lineTo(12, -9); ctx.lineTo(16.5, 4);
      ctx.closePath();
      ctx.fill();
      // 浓墨近山
      ctx.fillStyle = '#383029';
      ctx.beginPath();
      ctx.moveTo(-16, 12); ctx.lineTo(-5, -3); ctx.lineTo(5, 6); ctx.lineTo(14, -2); ctx.lineTo(16.5, 12);
      ctx.closePath();
      ctx.fill();
      // 孤舟一叶
      ctx.strokeStyle = '#3b322a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-9, 15); ctx.quadraticCurveTo(-4, 17.5, 2, 15);
      ctx.moveTo(-4, 15); ctx.lineTo(-4, 11.5);
      ctx.stroke();
      // 朱砂落款印章
      ctx.fillStyle = PAL.cinnabar;
      ctx.fillRect(9, -15, 4.5, 4.5);

      var fog = Math.max(0, Math.min(0.92, glareRatio * 2.2));
      if (fog > 0.02) {
        ctx.fillStyle = 'rgba(255, 252, 240, ' + fog.toFixed(3) + ')';
        ctx.fillRect(-18, -20.5, 36, 41);
      }
      ctx.strokeStyle = clearOk ? PAL.rimGold : '#4a3624';
      ctx.lineWidth = clearOk ? 2 : 1.2;
      ctx.strokeRect(-17.5, -20, 35, 40);
      ctx.restore();
      if (clearOk) queueGlow(0, 0, x, y, 48, 0.38);
    }

    // 第 7 / 8 关喜阴幽兰（青瓷花盆 + 五瓣素心兰舒展绽放 / 过强蜷缩下垂）
    function drawOrchid(ctx, x, y, ok, tooBright, charge, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#53706b';
      ctx.beginPath();
      ctx.moveTo(-13.5, 6);
      ctx.lineTo(13.5, 6);
      ctx.lineTo(9.5, 22);
      ctx.lineTo(-9.5, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#688a84';
      ctx.fillRect(-14.5, 4, 29, 3.2);
      ctx.strokeStyle = ok ? PAL.rimGold : '#24302e';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(218, 242, 234, 0.40)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-11, 8); ctx.lineTo(-8, 20.2);
      ctx.stroke();

      var droop = tooBright ? 0.58 : (ok ? -0.18 : 0.10);
      ctx.strokeStyle = ok ? '#7cc084' : (tooBright ? '#968256' : '#446049');
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (var k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(k * 2, 5);
        ctx.quadraticCurveTo(k * 8, -9 + droop * 14, k * 14.5, -14 + droop * 23);
        ctx.stroke();
      }
      var fy = -14.5 + droop * 15;
      ctx.strokeStyle = ok ? '#86c48c' : '#586c58';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(2, -5, 0, fy);
      ctx.stroke();

      ctx.save();
      ctx.translate(0, fy);
      var petalLen = ok ? 7.6 + Math.sin(time * 2.5) * 0.35 : (tooBright ? 4.2 : 5.2);
      var petalW = ok ? 2.7 : 2.0;
      ctx.fillStyle = ok ? '#fbf2dc' : (tooBright ? '#bda886' : '#8a8478');
      for (var p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * 72 - 90) * DEG + (tooBright ? 0.3 : 0));
        ctx.beginPath();
        ctx.ellipse(0, -petalLen * 0.54, petalW, petalLen * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
        if (ok) {
          ctx.strokeStyle = PAL.rimGold;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = ok ? PAL.cinnabar : '#7a684a';
      ctx.beginPath();
      ctx.arc(0, 0, ok ? 2.4 : 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      if (ok) queueGlow(0, 0, x, y - 6, 50, 0.44 + charge * 0.22);
    }

    // Layer 5: 统一第二批 lighter 合批（刷新所有受光柔光晕/焦散 + 48 颗 AABB 快筛丁达尔浮尘，全帧 lighter <= 2 次！）
    function updateAndDrawDust(ctx, trace, dt, time) {
      var segs = trace.segData;
      var nSegs = trace.segCount;
      var stepS = nSegs > 20 ? 2 : 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 先批量绘出本帧所有目标/水球/鱼缸的柔光与水波焦散
      for (var gi = 0; gi < glowCount; gi++) {
        var gb = gi * 6;
        stampSpriteFast(ctx, glowQueue[gb], glowQueue[gb + 1], 64, 64, glowQueue[gb + 2], glowQueue[gb + 3], glowQueue[gb + 4], glowQueue[gb + 5]);
      }

      for (var d = 0; d < DUST_COUNT; d++) {
        var di = d * 6;
        dust[di] += dust[di + 2] * dt + Math.sin(time * 0.7 + dust[di + 4]) * 2.4 * dt;
        dust[di + 1] += dust[di + 3] * dt;
        if (dust[di + 1] < 8) {
          dust[di + 1] = STAGE_H - 12;
          dust[di] = (dust[di] + 73) % STAGE_W;
        }
        if (dust[di] < 4) dust[di] = STAGE_W - 6;
        else if (dust[di] > STAGE_W - 4) dust[di] = 6;

        var px = dust[di], py = dust[di + 1];
        var lit = 0.04;
        for (var s = 0; s < nSegs; s += stepS) {
          var b = s * 10;
          var inten = segs[b + 5];
          if (inten < 0.05) continue;
          var x1 = segs[b], y1 = segs[b + 1], x2 = segs[b + 2], y2 = segs[b + 3];
          if (px < (x1 < x2 ? x1 : x2) - 14 || px > (x1 > x2 ? x1 : x2) + 14) continue;
          if (py < (y1 < y2 ? y1 : y2) - 14 || py > (y1 > y2 ? y1 : y2) + 14) continue;
          var dSq = optics.pointToSegDistSq(px, py, x1, y1, x2, y2);
          if (dSq < 196) {
            var gain = (1 - dSq / 196) * inten * 0.85;
            if (gain > lit) lit = gain;
          }
        }
        if (lit > 0.06) {
          var sz = dust[di + 5] * (4.2 + lit * 4.5);
          ctx.globalAlpha = lit * (0.65 + 0.35 * Math.sin(time * 3 + dust[di + 4]));
          ctx.drawImage(spriteAtlas, 128, 64, 32, 32, px - sz * 0.5, py - sz * 0.5, sz, sz);
        }
      }
      ctx.restore();
    }

    // Layer 6: 交互辅助层铁律（先画全部去重虚法线 -> 再画黄铜刻度环与临门一脚暖金光晕 -> 最后画全部空间+文本去重且大半径外推的角度胶囊 -> 触控准星）
    function drawInteractiveOverlay(ctx, level, state, trace, anim, ui, time) {
      var hits = trace.hitData;
      var hCount = ui.showNormal ? Math.min(trace.hitCount, 18) : 0;
      var i, hb, hx, hy, nx, ny, incD, refD, kind, isBrewster;
      var validHits = [];

      // 预筛选法线空间去重列表（避免多束平行光堆叠重复法线）
      if (hCount > 0) {
        for (i = 0; i < hCount; i++) {
          hb = i * 8;
          hx = hits[hb]; hy = hits[hb + 1]; nx = hits[hb + 2]; ny = hits[hb + 3];
          incD = hits[hb + 4]; refD = hits[hb + 5]; kind = hits[hb + 6] | 0;
          if (kind === 5 || kind === 6 || incD < 1) continue;
          isBrewster = (kind === 7 && Math.abs(incD - 53.13) <= 1.5 && Math.abs(incD + refD - 90) <= 2.5);
          var dupPt = false;
          for (var vi = 0; vi < validHits.length; vi++) {
            var vh = validHits[vi];
            if (Math.hypot(vh.hx - hx, vh.hy - hy) < 20) {
              if (isBrewster && !vh.isBrewster) {
                validHits[vi] = { hx: hx, hy: hy, nx: nx, ny: ny, incD: incD, refD: refD, kind: kind, isBrewster: true };
              }
              dupPt = true;
              break;
            }
          }
          if (dupPt) continue;
          validHits.push({ hx: hx, hy: hy, nx: nx, ny: ny, incD: incD, refD: refD, kind: kind, isBrewster: isBrewster });
        }
      }

      // 1. 先绘制全部虚法线（零虚线穿字铁律第一步）
      if (validHits.length > 0) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        for (i = 0; i < validHits.length; i++) {
          var hItem = validHits[i];
          ctx.lineWidth = hItem.isBrewster ? 1.5 : 1.1;
          ctx.strokeStyle = hItem.isBrewster ? 'rgba(255, 226, 128, 0.94)' : 'rgba(248, 220, 152, 0.76)';
          ctx.beginPath();
          ctx.moveTo(hItem.hx - hItem.nx * 28, hItem.hy - hItem.ny * 28);
          ctx.lineTo(hItem.hx + hItem.nx * 28, hItem.hy + hItem.ny * 28);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. 绘制当前唯一选中器件的 54px 预烘焙拉丝黄铜刻度环（蓄能期叠加暖金呼吸光晕）
      var selItem = level.items[ui.selectedIdx];
      var selPos = null;
      var selHasDial = false;
      if (selItem) {
        selPos = optics.getItemPos(selItem, state);
        if (selItem.rotatable) {
          selHasDial = true;
          var ang = state[selItem.angKey] !== undefined ? state[selItem.angKey] : selItem.angDefault;
          ctx.save();
          ctx.translate(selPos.x, selPos.y);
          // 临门一脚蓄能暖金呼吸外环（纯透明度脉动，零模糊阴影开销）
          if (anim.charge > 0.02) {
            var pulse = 0.55 + 0.45 * Math.sin(time * 7.5);
            ctx.strokeStyle = 'rgba(255, 224, 132, ' + ((0.24 + anim.charge * 0.36) * pulse).toFixed(3) + ')';
            ctx.lineWidth = 4.2;
            ctx.beginPath();
            ctx.arc(0, 0, 60.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.rotate(ang * DEG);
          ctx.drawImage(brassDial, -70, -70, 140, 140);
          if (anim.charge > 0.02) {
            ctx.fillStyle = 'rgba(255, 232, 150, ' + (0.40 + anim.charge * 0.45).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(62, 0, 7.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = PAL.cinnabar;
          ctx.beginPath();
          ctx.moveTo(57, 0);
          ctx.lineTo(66, -4.5);
          ctx.lineTo(66, 4.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (selItem.kind === 'glassTank') {
          var sLeg = selItem.leg || 56;
          var sHalf = sLeg * 0.5;
          var sPad = 12;
          var sbL = selPos.x - sHalf - sPad;
          var sbR = (selItem.rightWallX ? selItem.rightWallX : (selPos.x + sHalf + 8)) + 4;
          var sbT = selPos.y - sHalf - sPad;
          var sbB = (selItem.bottomY ? selItem.bottomY : (selPos.y + sHalf + 8)) + 4;
          ctx.save();
          ctx.strokeStyle = anim.charge > 0.02 ? 'rgba(255, 232, 148, 0.96)' : 'rgba(248, 214, 132, 0.92)';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(sbL, sbT, sbR - sbL, sbB - sbT);
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = anim.charge > 0.02 ? 'rgba(255, 228, 140, 0.94)' : 'rgba(242, 206, 126, 0.82)';
          ctx.lineWidth = anim.charge > 0.02 ? 2.2 : 1.6;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(selPos.x, selPos.y, selItem.kind === 'waterBall' ? 45 : 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. 最后绘制全部空间+文本去重的大半径外推角度胶囊（真实折射角 refD + 布鲁斯特角实时高亮）
      if (validHits.length > 0) {
        ctx.save();
        ctx.font = 'bold 11.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        var placedLabels = [];

        for (i = 0; i < validHits.length; i++) {
          var h2 = validHits[i];
          var txt;
          if (h2.isBrewster) {
            txt = '布鲁斯特角 ' + h2.incD.toFixed(1) + '°';
          } else if (h2.kind === 3) {
            txt = '全反 ' + h2.incD.toFixed(1) + '°';
          } else if (h2.kind === 4) {
            txt = '漏光 ' + h2.incD.toFixed(1) + '°';
          } else if (h2.kind === 2 || h2.kind === 7) {
            txt = '折射 ' + h2.refD.toFixed(1) + '°';
          } else {
            txt = '反射 ' + h2.incD.toFixed(1) + '°';
          }

          var tw = measureCachedText(ctx, txt);
          var boxW = tw + 14;
          var boxH = 20;

          var cxL = h2.hx + h2.nx * 26;
          var cyL = h2.hy + h2.ny * 26;

          // 大半径外推避让当前选中黄铜刻度环（连边角也绝不压环）
          if (selHasDial && selPos) {
            var halfDiag = Math.sqrt(boxW * boxW + boxH * boxH) * 0.5;
            var minSafeR = 62 + halfDiag * 0.68;
            var rdx = cxL - selPos.x;
            var rdy = cyL - selPos.y;
            var dist = Math.sqrt(rdx * rdx + rdy * rdy);
            if (dist < minSafeR) {
              var ux = dist > 1 ? rdx / dist : (h2.nx || 0.7);
              var uy = dist > 1 ? rdy / dist : (h2.ny || -0.7);
              cxL = selPos.x + ux * (minSafeR + 4);
              cyL = selPos.y + uy * (minSafeR + 4);
            }
          }

          var bx = Math.max(6, Math.min(STAGE_W - boxW - 6, cxL - boxW * 0.5));
          var by = Math.max(14, Math.min(STAGE_H - boxH - 14, cyL - boxH * 0.5));

          // 空间 + 文本双重去重，确保 100% 零重复、零叠框
          var skipLbl = false;
          for (var p = 0; p < placedLabels.length; p++) {
            var pl = placedLabels[p];
            if (pl.txt === txt && Math.hypot(pl.x - bx, pl.y - by) < 88) {
              skipLbl = true;
              break;
            }
            if (bx < pl.x + pl.w + 4 && bx + boxW + 4 > pl.x && by < pl.y + boxH + 4 && by + boxH + 4 > pl.y) {
              var altY = (pl.y + boxH + 5 + boxH < STAGE_H - 14) ? (pl.y + boxH + 5) : (pl.y - boxH - 5);
              if (altY >= 14 && altY + boxH <= STAGE_H - 14) {
                by = altY;
              } else {
                skipLbl = true;
                break;
              }
            }
          }
          if (skipLbl) continue;
          // 再复检一次避免移位后与更早标签或黄铜环冲突
          for (var p2 = 0; p2 < placedLabels.length; p2++) {
            var pl2 = placedLabels[p2];
            if (bx < pl2.x + pl2.w + 3 && bx + boxW + 3 > pl2.x && by < pl2.y + boxH + 3 && by + boxH + 3 > pl2.y) {
              skipLbl = true;
              break;
            }
          }
          if (skipLbl) continue;
          placedLabels.push({ x: bx, y: by, w: boxW, txt: txt });

          var midX = bx + boxW * 0.5;
          var midY = by + boxH * 0.5;
          if (Math.hypot(midX - h2.hx, midY - h2.hy) > 16) {
            ctx.strokeStyle = h2.isBrewster ? 'rgba(255, 224, 134, 0.88)' : 'rgba(240, 206, 136, 0.55)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(h2.hx, h2.hy);
            ctx.lineTo(midX, midY);
            ctx.stroke();
          }

          ctx.fillStyle = h2.isBrewster ? 'rgba(92, 54, 14, 0.96)' : 'rgba(22, 14, 9, 0.94)';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(bx, by, boxW, boxH, 4);
          } else {
            ctx.rect(bx, by, boxW, boxH);
          }
          ctx.fill();
          ctx.strokeStyle = h2.isBrewster ? '#ffe28a' : '#e2b85f';
          ctx.lineWidth = h2.isBrewster ? 1.5 : 1.1;
          ctx.stroke();

          ctx.fillStyle = h2.isBrewster ? '#fff8d4' : '#fff4d0';
          ctx.fillText(txt, bx + 7, by + boxH * 0.5 + 0.5);
        }
        ctx.restore();
      }

      // 4. 触屏拖动时在手指正上方 64px 淡出防遮挡光学定位准星
      if (ui.touchCrosshair && ui.touchCrosshair.active) {
        var cx = ui.touchCrosshair.x;
        var cy = Math.max(20, ui.touchCrosshair.y - 64);
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 218, 144, 0.88)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, 14, 0, Math.PI * 2);
        ctx.moveTo(cx - 20, cy); ctx.lineTo(cx - 7, cy);
        ctx.moveTo(cx + 7, cy); ctx.lineTo(cx + 20, cy);
        ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy - 7);
        ctx.moveTo(cx, cy + 7); ctx.lineTo(cx, cy + 20);
        ctx.stroke();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(248, 218, 144, 0.45)';
        ctx.beginPath();
        ctx.moveTo(cx, cy + 14);
        ctx.lineTo(ui.touchCrosshair.targetX, ui.touchCrosshair.targetY);
        ctx.stroke();
        ctx.restore();
      }
    }

    function render(ctx, view, level, state, trace, anim, ui, dt, time) {
      ensureBgBaked(view, level);
      glowCount = 0;

      // Layer 1: 单次全画布贴图（午后暖石灰壁外延背景，零黑边）
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(bgCache, 0, 0);

      // Layer 2: 预烘焙暖金体积光带与矿石光谱（第 1 次 lighter 合批）
      drawLightBeams(ctx, view, level, trace, time);

      // 切换至严格等比逻辑舞台坐标 (形变比 === 1.000)
      var s = view.scale * view.dpr;
      ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);

      // Layer 3: 玻璃器皿、水体、水流与光学器件
      drawOpticalDevices(ctx, level, state, trace, ui.selectedIdx, time);
      // Layer 4: 复古博物版画摆件与动态受光金边
      drawTargetsAndHazards(ctx, level, state, trace, anim, time);
      // Layer 5: 统一柔光晕/水波焦散 + 48 颗零 GC 丁达尔浮尘（第 2 次 lighter 合批，全帧 <= 2 次）
      updateAndDrawDust(ctx, trace, dt, time);
      // Layer 6: 法线虚线 -> 黄铜刻度环(+蓄能光晕) -> 零压字去重角度胶囊 -> 防遮挡准星
      drawInteractiveOverlay(ctx, level, state, trace, anim, ui, time);
    }

    function invalidateBg() {
      bgKey = '';
    }

    return {
      render: render,
      invalidateBg: invalidateBg
    };
  }

  return {
    createRenderer: createRenderer
  };
}));

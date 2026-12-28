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

    // 预分配零 GC 通关光影绽放金色星尘粒子池 (36 颗 * 6 float: x, y, vx, vy, life, size)
    var BURST_COUNT = 36;
    var burstPool = new Float32Array(BURST_COUNT * 6);
    var burstActive = false;

    function triggerClearBurst(level) {
      var centers = [];
      var targets = (level && level.targets) || [];
      for (var ti = 0; ti < targets.length; ti++) {
        var t = targets[ti];
        centers.push({
          x: t.x,
          y: t.y !== undefined ? t.y : 0.5 * (t.yMin + t.yMax)
        });
      }
      if (level && level.chime) {
        centers.push({ x: level.chime.x, y: level.chime.y });
      }
      if (!centers.length) centers.push({ x: STAGE_W * 0.5, y: STAGE_H * 0.5 });

      for (var bi = 0; bi < BURST_COUNT; bi++) {
        var c = centers[bi % centers.length];
        var ang = (bi / BURST_COUNT) * Math.PI * 2 + (bi % 5) * 0.42;
        var spd = 32 + (bi % 7) * 14;
        var idx = bi * 6;
        burstPool[idx] = c.x + Math.cos(ang) * 4;
        burstPool[idx + 1] = c.y + Math.sin(ang) * 4;
        burstPool[idx + 2] = Math.cos(ang) * spd;
        burstPool[idx + 3] = Math.sin(ang) * spd - 14;
        burstPool[idx + 4] = 0.65 + (bi % 4) * 0.14;
        burstPool[idx + 5] = 4.5 + (bi % 3) * 2.2;
      }
      burstActive = true;
    }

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

    // 四时段老阁楼天光色板（L1-L3 晨光微熹 / L4-L6 正午明窗 / L7-L9 午后蜜阳 / L10-L12 暮色鎏金）
    var TIME_THEMES = {
      dawn: {
        wall0: '#726a5c', wall1: '#4d483f', wall2: '#282624',
        slat0: 'rgba(255, 248, 218, 0.16)', slat1: 'rgba(232, 240, 224, 0.055)', slat2: 'rgba(220, 232, 220, 0)',
        src0: 'rgba(255, 246, 206, 0.24)', src1: 'rgba(246, 238, 204, 0)',
        glow0: 'rgba(255, 248, 218, 0.42)', glow1: 'rgba(248, 238, 198, 0.14)', glow2: 'rgba(240, 232, 196, 0)',
        slatRim: 'rgba(255, 248, 224, 0.48)',
        vig: 'rgba(18, 20, 25, 0.22)'
      },
      noon: {
        wall0: '#817460', wall1: '#5a5144', wall2: '#2f2a24',
        slat0: 'rgba(255, 252, 236, 0.17)', slat1: 'rgba(255, 244, 212, 0.06)', slat2: 'rgba(255, 240, 200, 0)',
        src0: 'rgba(255, 250, 224, 0.25)', src1: 'rgba(255, 244, 206, 0)',
        glow0: 'rgba(255, 252, 232, 0.44)', glow1: 'rgba(255, 244, 204, 0.14)', glow2: 'rgba(255, 238, 196, 0)',
        slatRim: 'rgba(255, 250, 230, 0.50)',
        vig: 'rgba(18, 15, 11, 0.20)'
      },
      afternoon: {
        wall0: '#86694a', wall1: '#5c4734', wall2: '#31251b',
        slat0: 'rgba(255, 228, 156, 0.17)', slat1: 'rgba(255, 214, 138, 0.065)', slat2: 'rgba(255, 204, 128, 0)',
        src0: 'rgba(255, 226, 156, 0.25)', src1: 'rgba(255, 214, 136, 0)',
        glow0: 'rgba(255, 236, 178, 0.44)', glow1: 'rgba(255, 222, 152, 0.15)', glow2: 'rgba(255, 214, 144, 0)',
        slatRim: 'rgba(255, 232, 174, 0.45)',
        vig: 'rgba(20, 13, 8, 0.24)'
      },
      dusk: {
        wall0: '#925a3c', wall1: '#5c3b2f', wall2: '#251a1d',
        slat0: 'rgba(255, 192, 116, 0.19)', slat1: 'rgba(246, 156, 98, 0.065)', slat2: 'rgba(232, 134, 86, 0)',
        src0: 'rgba(255, 192, 112, 0.27)', src1: 'rgba(244, 162, 98, 0)',
        glow0: 'rgba(255, 200, 126, 0.48)', glow1: 'rgba(252, 176, 112, 0.16)', glow2: 'rgba(244, 158, 98, 0)',
        slatRim: 'rgba(255, 208, 142, 0.48)',
        vig: 'rgba(24, 12, 17, 0.30)'
      }
    };

    // 按当前视口尺寸、时段天光与关卡动态离屏烘焙：四时段暖石灰壁 + 斜阳百叶漫射光斑 + 齐平木柱与桌裙 + 搁板 + 静态滑槽
    function ensureBgBaked(view, level) {
      var tod = level.timeOfDay || (level.id === 12 ? 'dusk' : 'afternoon');
      var srcRays = (level.sources && level.sources[0] && level.sources[0].rayCount) || 1;
      var srcDir = level.isSandbox ? 22 : ((level.sources && level.sources[0] && level.sources[0].dirDeg) || 22);
      var key = view.cssW + 'x' + view.cssH + '@' + view.dpr + '_' + view.offsetX.toFixed(1) + '_' + view.offsetY.toFixed(1) + '_L' + level.id + '_' + tod + '_R' + srcRays + '_D' + srcDir.toFixed(0);
      if (key === bgKey) return;
      bgKey = key;

      var theme = TIME_THEMES[tod] || TIME_THEMES.afternoon;
      var bw = Math.max(1, Math.round(view.cssW * view.dpr));
      var bh = Math.max(1, Math.round(view.cssH * view.dpr));
      bgCache.width = bw;
      bgCache.height = bh;

      var c = bgCtx;
      c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

      // 1. 四时段老阁楼暖石灰壁（晨光微熹 -> 正午明窗 -> 午后蜜阳 -> 暮色鎏金）
      var wallGrad = c.createRadialGradient(
        view.offsetX + 42 * view.scale,
        view.offsetY + 66 * view.scale,
        14,
        view.offsetX + 188 * view.scale,
        view.offsetY + 230 * view.scale,
        Math.max(view.cssW, view.cssH) * 0.96
      );
      var isDualWin = (level.id === 12);
      wallGrad.addColorStop(0, theme.wall0);
      wallGrad.addColorStop(0.42, theme.wall1);
      wallGrad.addColorStop(1, theme.wall2);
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
      var winH = isDualWin ? 268 : 104;
      var sunAng = (level.sources && level.sources[0] ? level.sources[0].dirDeg : 28) * DEG;
      var sdx = Math.cos(sunAng), sdy = Math.sin(sunAng);
      var spx = -sdy, spy = sdx;
      c.save();
      for (var slat = 0; slat < 3; slat++) {
        var sy0 = winTop + 14 + slat * (winH * 0.28);
        var bandLen = 228 + slat * 18;
        var sg = c.createLinearGradient(8, sy0, 8 + sdx * bandLen, sy0 + sdy * bandLen);
        sg.addColorStop(0, theme.slat0);
        sg.addColorStop(0.5, theme.slat1);
        sg.addColorStop(1, theme.slat2);
        c.fillStyle = sg;
        c.beginPath();
        c.moveTo(8 + spx * 7, sy0 + spy * 7);
        c.lineTo(8 + sdx * bandLen + spx * 22, sy0 + sdy * bandLen + spy * 22);
        c.lineTo(8 + sdx * bandLen - spx * 22, sy0 + sdy * bandLen - spy * 22);
        c.lineTo(8 - spx * 7, sy0 - spy * 7);
        c.closePath();
        c.fill();
      }
      // 窗格光源散射斜光柱（非沙盒直接烘焙进 bgCache；沙盒光源可实时调角移高，由叠加层轻绘）
      if (!level.isSandbox) {
        for (i = 0; i < (level.sources || []).length; i++) {
          var src = level.sources[i];
          var ang = src.dirDeg * DEG;
          var dx = Math.cos(ang), dy = Math.sin(ang);
          var px = -dy, py = dx;
          var len = 122;
          var wStart = src.rayCount > 1 ? 28 : 14;
          var wEnd = src.rayCount > 1 ? 36 : 26;
          var wg = c.createLinearGradient(src.x, src.y, src.x + dx * len, src.y + dy * len);
          wg.addColorStop(0, theme.src0);
          wg.addColorStop(1, theme.src1);
          c.fillStyle = wg;
          c.beginPath();
          c.moveTo(src.x + px * wStart, src.y + py * wStart);
          c.lineTo(src.x + dx * len + px * wEnd, src.y + dy * len + py * wEnd);
          c.lineTo(src.x + dx * len - px * wEnd, src.y + dy * len - py * wEnd);
          c.lineTo(src.x - px * wStart, src.y - py * wStart);
          c.closePath();
          c.fill();
        }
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
      wGlow.addColorStop(0, theme.glow0);
      wGlow.addColorStop(0.45, theme.glow1);
      wGlow.addColorStop(1, theme.glow2);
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
        c.fillStyle = theme.slatRim;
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
          drawStaticRailSlot(c, it.minX, it.y + (it.radius || 38), it.maxX, it.y + (it.radius || 38));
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

      // 5. 柔和四角时段暗角（通透不压抑）
      var vig = c.createRadialGradient(
        view.cssW * 0.48, view.cssH * 0.45, Math.min(view.cssW, view.cssH) * 0.38,
        view.cssW * 0.5, view.cssH * 0.5, Math.max(view.cssW, view.cssH) * 0.84
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, theme.vig);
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
    function drawLightBeams(ctx, view, level, trace, anim, time) {
      var segs = trace.segData;
      var n = trace.segCount;
      var i, b, x1, y1, x2, y2, band, inten;

      var bloomBoost = (anim && anim.clearBloom > 0) ? (1 + 0.30 * Math.sin(anim.clearBloom * Math.PI)) : 1.0;
      var isMulti = level.sources[0] && (level.sources[0].rayCount || 1) > 1;
      var beamHalfW = (isMulti ? 4.6 : 11.5) * (bloomBoost > 1 ? (1 + (bloomBoost - 1) * 0.65) : 1);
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

        ctx.globalAlpha = Math.min(1, inten * multiScale * bloomBoost);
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
    function drawOpticalDevices(ctx, level, state, trace, selectedIdx, time, ui) {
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
        } else if (item.kind === 'beamSplitter') {
          var bsAng = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
          drawBeamSplitter(ctx, pos.x, pos.y, item.halfLen || 34, bsAng, isSel);
        } else if (item.kind === 'waterBall') {
          var filled = state[item.fillKey] !== false;
          drawWaterBall(ctx, level, pos.x, pos.y, item.radius || 38, filled, isSel, trace, time);
        } else if (item.kind === 'glassTank') {
          var tFill = !!state[item.fillKey];
          var wFrac = item.levelKey
            ? (state[item.levelKey] || 0)
            : (ui && ui.tankLevels && ui.tankLevels[item.fillKey] !== undefined ? ui.tankLevels[item.fillKey] : (tFill ? 1 : 0));
          drawGlassPrismTank(ctx, pos.x, pos.y, item, tFill, isSel, time, wFrac);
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
        } else if (item.kind === 'chimeTarget') {
          var chimeLit = !!((trace.sandboxChimeMask || 0) & (1 << i));
          drawWindChime(ctx, pos.x, pos.y, chimeLit, time);
        }
      }
    }

    // 开场玻璃水壶：搁板静置 -> 移到槽口倾倒 -> 放回
    function drawIntroPitcher(ctx, level, state, ui, time) {
      var p = level.pitcher;
      var k = ui.introPour || 0;
      var e = k * k * (3 - 2 * k);
      var tank = level.items[0];
      var x = p.x + (tank.x + 66 - p.x) * e;
      var y = p.y - 26 + (tank.y - 122 - (p.y - 26)) * e;
      var ang = -1.12 * Math.max(0, (e - 0.35) / 0.65);
      var left = ui.introWater;

      if (ui.introStream > 0.02) {
        var lipX = x - 19 * Math.cos(ang) - (-21) * Math.sin(ang);
        var lipY = y - 19 * Math.sin(ang) + (-21) * Math.cos(ang);
        var half = tank.leg * 0.5 + 8;
        var topY = tank.y + half - 2 - (half * 2 - 8) * (state.in_level || 0);
        var sw = 5.2 * ui.introStream;
        var endX = lipX - 9;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(122, 210, 228, 0.78)';
        ctx.lineWidth = sw + Math.sin(time * 26) * 0.5;
        ctx.beginPath();
        ctx.moveTo(lipX, lipY);
        ctx.quadraticCurveTo(endX, lipY + 3, endX, lipY + 20);
        ctx.lineTo(endX + Math.sin(time * 19) * 0.6, topY);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(236, 253, 255, 0.72)';
        ctx.lineWidth = sw * 0.3;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(226, 252, 255, 0.7)';
        ctx.lineWidth = 1.2;
        for (var r = 0; r < 2; r++) {
          var rp = (time * 2.4 + r * 0.5) % 1;
          ctx.beginPath();
          ctx.ellipse(endX, topY, 4 + rp * 15, 1.4 + rp * 2.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      // 把手
      ctx.strokeStyle = 'rgba(196, 232, 226, 0.82)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(17, 1, 11, -1.25, 1.35);
      ctx.stroke();
      // 壶身
      function body() {
        ctx.beginPath();
        ctx.moveTo(-20, -23);
        ctx.quadraticCurveTo(-12, -14, -17, 3);
        ctx.quadraticCurveTo(-20, 20, -13, 26);
        ctx.lineTo(13, 26);
        ctx.quadraticCurveTo(20, 20, 17, 3);
        ctx.quadraticCurveTo(13, -12, 15, -23);
        ctx.closePath();
      }
      body();
      ctx.fillStyle = 'rgba(206, 236, 230, 0.20)';
      ctx.fill();
      // 壶内水面始终保持物理水平
      if (left > 0.02) {
        ctx.save();
        body();
        ctx.clip();
        ctx.rotate(-ang);
        ctx.fillStyle = 'rgba(82, 190, 214, 0.62)';
        var wy = 26 - 38 * left - 8 * e;
        ctx.fillRect(-44, wy, 88, 90);
        ctx.fillStyle = 'rgba(228, 252, 255, 0.85)';
        ctx.fillRect(-44, wy, 88, 1.6);
        ctx.restore();
      }
      body();
      ctx.strokeStyle = 'rgba(214, 242, 236, 0.92)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.quadraticCurveTo(-14, 10, -10, 18);
      ctx.stroke();
      ctx.restore();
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

    function drawBeamSplitter(ctx, cx, cy, halfLen, angDeg, isSel) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angDeg * DEG);
      ctx.fillStyle = isSel ? 'rgba(194, 240, 234, 0.44)' : 'rgba(176, 224, 218, 0.36)';
      ctx.fillRect(-halfLen, -2.8, halfLen * 2, 5.6);
      ctx.strokeStyle = isSel ? PAL.brassHi : '#c2e8e0';
      ctx.lineWidth = isSel ? 1.6 : 1.2;
      ctx.strokeRect(-halfLen, -2.8, halfLen * 2, 5.6);
      ctx.strokeStyle = '#e8fbf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var sx = -halfLen + 2; sx < halfLen - 2; sx += 8) {
        ctx.moveTo(sx, 0);
        ctx.lineTo(Math.min(halfLen - 2, sx + 5), 0);
      }
      ctx.stroke();
      ctx.fillStyle = isSel ? PAL.brassHi : PAL.brassMid;
      ctx.fillRect(-halfLen - 2.5, -4, 3.5, 8);
      ctx.fillRect(halfLen - 1, -4, 3.5, 8);
      if (isSel !== undefined) {
        ctx.fillStyle = isSel ? PAL.cinnabar : PAL.brassHi;
        ctx.beginPath();
        ctx.arc(0, 0, isSel ? 4.0 : 3.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c1c0f';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWaterBall(ctx, level, cx, cy, r, filled, isSel, trace, time) {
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

      // 一键注放水注水标牌（位于球顶上方，点击直接注水/放水）
      var bTagTxt = filled ? '满水' : '空球';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var bTagW = measureCachedText(ctx, bTagTxt) + 14;
      var bTagH = 18;
      var bTagX = Math.max(4, Math.min(STAGE_W - bTagW - 4, cx - bTagW * 0.5));
      var bTagY = Math.max(6, cy - r - bTagH - 5);
      ctx.fillStyle = filled ? 'rgba(20, 86, 108, 0.94)' : 'rgba(46, 30, 18, 0.92)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(bTagX, bTagY, bTagW, bTagH, 9);
      } else {
        ctx.rect(bTagX, bTagY, bTagW, bTagH);
      }
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe28a' : (filled ? '#8ce4f2' : '#cfa85e');
      ctx.lineWidth = isSel ? 1.5 : 1.1;
      ctx.stroke();
      ctx.fillStyle = filled ? '#eefcff' : '#fff0cb';
      ctx.fillText(bTagTxt, bTagX + bTagW * 0.5, bTagY + bTagH * 0.5 + 0.5);

      if (filled && (trace.ballFocusHits >= 6 || trace.newspaperHits >= 4)) {
        var cFrame = Math.floor(time * 3) % 2 === 0 ? 0 : 64;
        var fx = cx, fy = cy + r + 24;
        var focusObj = null;
        if (trace.ballFocusHits >= 6 && level.targets) {
          for (var ti = 0; ti < level.targets.length; ti++) {
            if (level.targets[ti].kind === 'windmill') { focusObj = level.targets[ti]; break; }
          }
        } else if (level.hazards) {
          for (var hi = 0; hi < level.hazards.length; hi++) {
            if (level.hazards[hi].kind === 'newspaper') { focusObj = level.hazards[hi]; break; }
          }
        }
        if (focusObj) { fx = focusObj.x; fy = focusObj.y; }
        queueGlow(cFrame, 64, fx, fy, 40 + Math.sin(time * 5) * 4, 0.65);
        queueGlow(192, 0, fx, fy, 26, 0.72);
      }
      ctx.restore();
    }

    function drawGlassPrismTank(ctx, cx, cy, item, filled, isSel, time, waterFrac) {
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

      if (waterFrac > 0.01) {
        var waterTop = boxB - 2 - (boxB - boxT - 8) * waterFrac;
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
        var deepTop = Math.max(cy, waterTop + 3);
        if (deepTop < boxB - 1) ctx.fillRect(boxL + 1, deepTop, boxR - boxL - 2, boxB - deepTop - 1);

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
          var bby = boxB - 6 - bFrac * Math.max(0, boxB - waterTop - 12);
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
        ctx.lineWidth = item.bare ? 5.4 : 2.8;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = isSel ? PAL.brassHi : (filled ? '#86dce8' : PAL.glassEdge);
      ctx.lineWidth = isSel ? 2.6 : 1.6;
      ctx.strokeRect(boxL, boxT, boxR - boxL, boxB - boxT);

      if (item.bare) { // 开场只留玻璃与水，不画铜栓和状态牌
        ctx.restore();
        return;
      }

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
      ctx.arc(cx, cy, isSel ? 10 : 8.5, 0, Math.PI * 2);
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

      // 一键注放水标牌（清晰提示可点）
      var vTxt = filled ? '满水' : '空缸';
      ctx.font = 'bold 10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var vW = measureCachedText(ctx, vTxt) + 12;
      var vH = 17;
      var vX = Math.max(4, Math.min(STAGE_W - vW - 4, cx - vW * 0.5));
      var vY = Math.max(6, cy - 28);
      ctx.fillStyle = filled ? 'rgba(20, 86, 108, 0.94)' : 'rgba(46, 30, 18, 0.92)';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(vX, vY, vW, vH, 8);
      } else {
        ctx.rect(vX, vY, vW, vH);
      }
      ctx.fill();
      ctx.strokeStyle = isSel ? '#ffe28a' : (filled ? '#8ce4f2' : '#cfa85e');
      ctx.lineWidth = isSel ? 1.5 : 1.1;
      ctx.stroke();
      ctx.fillStyle = filled ? '#eefcff' : '#fff0cb';
      ctx.fillText(vTxt, vX + vW * 0.5, vY + vH * 0.5 + 0.5);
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
    function drawTargetsAndHazards(ctx, level, state, trace, anim, ui, time) {
      var i, t, h;

      if (level.chime) {
        drawWindChime(ctx, level.chime.x, level.chime.y, trace.chimeHit, time);
      }

      for (i = 0; i < (level.targets || []).length; i++) {
        t = level.targets[i];
        var warmth = (trace.targetWarmth && i < 8) ? trace.targetWarmth[i] : 0;
        if (t.kind === 'pothos') {
          var pothosLit = level.evalMode === 'l10_split' ? trace.pothosHit : trace.mainTargetHit;
          drawPothos(ctx, t.x, t.y, pothosLit, anim.charge, time, warmth);
        } else if (t.kind === 'windmill') {
          var wmLit = level.evalMode === 'l10_split' ? trace.windmillHit : trace.mainTargetHit;
          var rayDenom = (level.sources[0] && level.sources[0].rayCount) ? level.sources[0].rayCount : 13;
          drawSolarWindmill(ctx, t.x, t.y, wmLit, Math.min(1, trace.ballFocusHits / rayDenom), anim.charge, time, warmth);
        } else if (t.kind === 'musicbox') {
          drawMusicBox(ctx, t.x, t.y, trace.mainTargetHit, anim.charge, time, warmth);
        } else if (t.kind === 'moss') {
          drawMossBasin(ctx, t, trace.mainTargetHit || (level.id === 12 && trace.streamBounces >= 1 && !trace.streamLeaked && state.tank_filled && trace.streamEndX >= t.xMin && trace.streamEndX <= t.xMax), anim.charge, time, warmth);
        } else if (t.kind === 'key') {
          drawSunkenKey(ctx, t, state.tank_filled !== false, trace.mainTargetHit, anim.charge, time, warmth);
        } else if (t.kind === 'darkbox') {
          drawDarkroomBox(ctx, t, trace.redBoxHit, trace.badBoxHit, anim.charge, time);
        } else if (t.kind === 'algae') {
          drawAlgaeJar(ctx, t, trace.algaeBlueHit, time, warmth);
        } else if (t.kind === 'painting') {
          drawScrollPainting(ctx, t.x, t.y, trace.glareHitPainting ? trace.glareResidual : 0.85, trace.glareHitPainting && trace.glareResidual <= 0.03, time);
        } else if (t.kind === 'orchid') {
          var oOk = trace.orchidHit && trace.orchidIntensity >= 0.40 && trace.orchidIntensity <= 0.60;
          var oHot = trace.orchidHit && trace.orchidIntensity > 0.70;
          drawOrchid(ctx, t.x, t.y, oOk, oHot, anim.charge, time, warmth);
        }
      }

      for (i = 0; i < (level.hazards || []).length; i++) {
        h = level.hazards[i];
        if (h.kind === 'cat') {
          var catCurtainDown = !!state._catCurtain || anim.hazardFlash > 0.1;
          var catAlertAmt = (!catCurtainDown && anim.catAlertTime > 0.01) ? Math.min(1, anim.catAlertTime / 0.35) : 0;
          drawSleepingCat(ctx, h.x, h.y, catCurtainDown, catAlertAmt, anim.hazardFlash, time);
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

      // 通关 0.55s 光影绽放脉冲环（柔和暖金波纹自各目标点散开）
      if (anim.clearBloom > 0 && level.targets && level.targets.length > 0) {
        var bProg = Math.min(1, anim.clearBloom);
        var bEase = 1 - Math.pow(1 - bProg, 3);
        var bAlpha = (1 - bProg) * 0.88;
        ctx.save();
        for (i = 0; i < level.targets.length; i++) {
          var bt = level.targets[i];
          var btx = bt.x;
          var bty = bt.y !== undefined ? bt.y : 0.5 * (bt.yMin + bt.yMax);
          ctx.strokeStyle = 'rgba(255, 234, 162, ' + bAlpha.toFixed(3) + ')';
          ctx.lineWidth = 3.2 * (1 - bProg * 0.55);
          ctx.beginPath();
          ctx.arc(btx, bty, 22 + bEase * 44, 0, Math.PI * 2);
          ctx.stroke();
          queueGlow(0, 0, btx, bty, 64 + bEase * 36, 0.52 * (1 - bProg * 0.4));
        }
        ctx.restore();
      }

      // 达标蓄能 1.2s 环绕暖金进度弧（赏光明信片态下隐去，保持画面纯净）
      if (anim.charge > 0.02 && !ui.peekingClear && level.targets && level.targets.length > 0) {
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

    // 复古博物版画绿萝（排线陶盆 + 双唇盆沿 + 7 叶双层心形脉络 + 35px 预热嫩绿轻颤 + 单侧受光暖金叶缘）
    function drawPothos(ctx, x, y, lit, charge, time, warmth) {
      var w = (!lit && warmth > 0.04) ? warmth : 0;
      var lift = lit ? (0.14 + charge * 0.18) : (w * 0.08);
      ctx.save();
      ctx.translate(x, y);

      // 陶土底碟
      ctx.fillStyle = '#5c3626';
      ctx.fillRect(-13, 22.5, 26, 3.0);
      // 陶土花盆主体 + 盆沿领口
      ctx.fillStyle = lit ? '#8e553b' : (w > 0 ? '#7e4c36' : '#714531');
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

      // 7 片双层心形绿萝叶（2 片背衬深叶 + 5 片前景亮叶，含中脉、3 对侧脉与 35px 预热嫩绿微光）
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
        var flutter = lit
          ? Math.sin(time * 2.1 + i) * 0.045
          : (w > 0 ? Math.sin(time * 8.5 + i * 1.3) * (0.045 * w) : Math.sin(time * 2.1 + i) * 0.012);
        ctx.rotate(lf.a + flutter);
        ctx.fillStyle = lit
          ? (lf.back ? '#3f6a3c' : '#588a4f')
          : (w > 0.25 ? (lf.back ? '#345233' : '#487444') : (lf.back ? '#263226' : '#324231'));
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.bezierCurveTo(-10.5 * lf.s, -6, -9.5 * lf.s, -lf.len, 0, -lf.len - 4.5);
        ctx.bezierCurveTo(9.5 * lf.s, -lf.len, 10.5 * lf.s, -6, 0, 4);
        ctx.fill();
        ctx.strokeStyle = PAL.inkBase;
        ctx.lineWidth = 1.0;
        ctx.stroke();
        // 单侧迎光暖金/嫩绿预热叶缘
        ctx.strokeStyle = lit
          ? PAL.rimGold
          : (w > 0 ? ('rgba(186, 240, 152, ' + (0.35 + w * 0.52).toFixed(2) + ')') : 'rgba(182, 196, 152, 0.30)');
        ctx.lineWidth = lit ? 1.55 : (w > 0 ? 1.3 : 0.85);
        ctx.beginPath();
        ctx.moveTo(-1, 2);
        ctx.bezierCurveTo(-9.5 * lf.s, -6, -8.5 * lf.s, -lf.len + 1, 0, -lf.len - 3.6);
        ctx.stroke();
        // 中脉 + 3 对羽状侧脉
        ctx.strokeStyle = lit ? 'rgba(250, 224, 156, 0.62)' : (w > 0.2 ? 'rgba(184, 232, 152, 0.42)' : 'rgba(24, 30, 22, 0.52)');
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
      else if (w > 0.1) queueGlow(0, 0, x, y - 6, 36, 0.22 * w);
    }

    // 午睡橘猫（柔和呼吸/卷尾/虎斑/两段式反应：前 0.35s 警觉抖耳睁眯眼 -> 持续受光拍下百叶帘遮光）
    function drawSleepingCat(ctx, x, y, curtainDown, alertAmt, flash, time) {
      var alerted = !curtainDown && alertAmt > 0.02;
      var breath = (curtainDown || alerted) ? 0 : Math.sin(time * 2.0) * 0.6;
      var bodyCy = 6 - breath * 0.5;
      var bodyRy = 12 + breath * 0.4;
      var earTwitch = alerted ? Math.sin(time * 38) * 2.4 * alertAmt : 0;
      ctx.save();
      ctx.translate(x, y);

      // 卷曲虎斑猫尾（睡时慢摇，第一段警觉竖尾微抖，拍帘时炸毛竖起）
      ctx.strokeStyle = (curtainDown || alerted) ? '#e09248' : '#8f603d';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (curtainDown) {
        var flick = Math.sin(time * 18) * 3;
        ctx.moveTo(16, 4);
        ctx.quadraticCurveTo(25 + flick, -8, 19 + flick * 0.5, -18);
      } else if (alerted) {
        var aflick = Math.sin(time * 24) * 2.2 * alertAmt;
        ctx.moveTo(16, 6);
        ctx.quadraticCurveTo(24 + aflick, 0 - alertAmt * 6, 20 + aflick, -8 * alertAmt);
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
      ctx.fillStyle = curtainDown ? '#dd8f47' : (alerted ? '#c68148' : '#96643f');
      ctx.beginPath();
      ctx.ellipse(0, bodyCy, 20, bodyRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (curtainDown || alerted) ? PAL.rimGold : '#2a1d14';
      ctx.lineWidth = 1.35;
      ctx.stroke();

      // 严密贴合椭圆躯干的单侧迎光暖金背脊轮廓边
      ctx.strokeStyle = (curtainDown || alerted) ? PAL.rimGold : 'rgba(252, 222, 162, 0.44)';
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

      // 猫头与带内耳绒毛的双耳（阶段一警觉抖耳！）
      ctx.fillStyle = curtainDown ? '#e4974f' : (alerted ? '#d48b4d' : '#a46f47');
      ctx.beginPath();
      ctx.arc(-11, -3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (curtainDown || alerted) ? PAL.rimGold : '#2a1d14';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-18, -10); ctx.lineTo(-15 + earTwitch, -18.5 - Math.abs(earTwitch) * 0.4); ctx.lineTo(-10, -12);
      ctx.moveTo(-9, -12); ctx.lineTo(-4 - earTwitch * 0.8, -18.5 - Math.abs(earTwitch) * 0.3); ctx.lineTo(-2, -9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d89c78';
      ctx.beginPath();
      ctx.moveTo(-16.5, -11); ctx.lineTo(-15 + earTwitch * 0.7, -16); ctx.lineTo(-11.5, -12);
      ctx.moveTo(-8, -12); ctx.lineTo(-5 - earTwitch * 0.6, -16); ctx.lineTo(-3.5, -10.5);
      ctx.fill();

      // 阶段一头顶抖耳警觉短光纹（零文字）
      if (alerted) {
        ctx.strokeStyle = 'rgba(255, 224, 134, ' + (0.55 + alertAmt * 0.45).toFixed(2) + ')';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(-18, -22); ctx.lineTo(-21, -26);
        ctx.moveTo(-13, -24); ctx.lineTo(-13, -28);
        ctx.moveTo(-8, -22); ctx.lineTo(-5, -26);
        ctx.stroke();
      }

      // 粉鼻与三根精细胡须
      ctx.fillStyle = '#d88276';
      ctx.beginPath();
      ctx.arc(-11, 0.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (curtainDown || alerted) ? '#fff2cf' : 'rgba(242, 224, 194, 0.68)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-17, -1.5); ctx.lineTo(-25, -3.5);
      ctx.moveTo(-17, 0.5); ctx.lineTo(-25, 1.2);
      ctx.moveTo(-16.5, 2.2); ctx.lineTo(-23.5, 4.0);
      ctx.moveTo(-5, -1.5); ctx.lineTo(2.5, -3.0);
      ctx.moveTo(-5, 0.5); ctx.lineTo(2.5, 1.5);
      ctx.stroke();

      // 睡眼 / 阶段一警觉半睁金眼 / 阶段二拍帘遮光
      ctx.strokeStyle = '#25170e';
      ctx.lineWidth = 1.3;
      if (curtainDown || flash > 0.1) {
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

        // 拉下的实体木片百叶遮光帘（完整护住猫身，L1 与 L10 物理一致零穿模）
        ctx.fillStyle = '#c8b28a';
        ctx.fillRect(-24, -29, 48, 46);
        ctx.strokeStyle = '#5c422c';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(-24, -29, 48, 46);
        ctx.fillStyle = '#6c4d32';
        ctx.fillRect(-25, -30, 50, 4);
        ctx.fillRect(-25, 14, 50, 4);
        ctx.strokeStyle = 'rgba(74, 50, 30, 0.55)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (var slatY = -22; slatY <= 10; slatY += 6) {
          ctx.moveTo(-23, slatY);
          ctx.lineTo(23, slatY);
        }
        ctx.stroke();
        ctx.strokeStyle = '#b48a46';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(19, -26);
        ctx.lineTo(19, 17);
        ctx.stroke();
        ctx.fillStyle = PAL.brassHi;
        ctx.beginPath();
        ctx.arc(19, 18.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        var pawLift = Math.sin(time * 14) * 1.4;
        ctx.fillStyle = '#ebb06a';
        ctx.beginPath();
        ctx.ellipse(-6, 17 + pawLift * 0.4, 4.6, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c1c12';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else if (alerted) {
        // 阶段一警觉睁开琥珀猫眼
        ctx.fillStyle = '#ffe89a';
        ctx.beginPath();
        ctx.ellipse(-14, -3.8, 2.6, 1.9, 0, 0, Math.PI * 2);
        ctx.ellipse(-8, -3.8, 2.6, 1.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#20130b';
        ctx.beginPath();
        ctx.ellipse(-14, -3.8, 0.85, 1.5, 0, 0, Math.PI * 2);
        ctx.ellipse(-8, -3.8, 0.85, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-16, -3); ctx.quadraticCurveTo(-14, -0.8, -12, -3);
        ctx.moveTo(-10, -3); ctx.quadraticCurveTo(-8, -0.8, -6, -3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 第 2 / 10 关太阳能铜翅风车（铆钉底座 + 铜集热盘 + 35px 预热缓转 + 旋转风叶与高速光弧）
    function drawSolarWindmill(ctx, x, y, lit, heatRatio, charge, time, warmth) {
      var w = (!lit && warmth > 0.04) ? warmth : 0;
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
      ctx.fillStyle = lit ? '#e8ab54' : (w > 0.2 ? '#8f6736' : '#523b27');
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = (lit || w > 0.3) ? PAL.rimGold : PAL.brassDark;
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

      // 4 片铆接铜翅风叶（近靶 35px 预热时柔和加速预转）
      var spin = lit ? time * (8.0 + charge * 6.5) : time * (0.45 + heatRatio * 1.8 + w * 3.1);
      ctx.rotate(spin);
      for (var k = 0; k < 4; k++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.fillStyle = lit ? '#e5b25f' : (w > 0.2 ? '#987241' : '#6c5033');
        ctx.beginPath();
        ctx.moveTo(4, -2.2);
        ctx.lineTo(19, -5.5);
        ctx.lineTo(17.5, 4.2);
        ctx.lineTo(4, 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = lit ? '#fff2c8' : (w > 0.25 ? '#e8c47a' : '#2d1e12');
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
      else if (w > 0.15) queueGlow(0, 0, x, y, 30, 0.22 * w);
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

    // 第 3 / 11 关水晶八音盒（胡桃木座 + 黄铜锁扣 + 水晶穹罩 + 双咬合发条齿轮 + 35px 预热星点）
    function drawMusicBox(ctx, x, y, lit, charge, time, warmth) {
      var w = (!lit && warmth > 0.04) ? warmth : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#63412b';
      ctx.fillRect(-20, 4, 40, 14);
      ctx.strokeStyle = (lit || w > 0.3) ? PAL.rimGold : '#281910';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-20, 4, 40, 14);
      ctx.strokeStyle = 'rgba(232, 196, 118, 0.45)';
      ctx.strokeRect(-16, 7, 32, 8);
      ctx.fillStyle = PAL.brassHi;
      ctx.fillRect(-3.2, 8.5, 6.4, 4.2);

      // 水晶穹罩与左侧高光弧
      ctx.fillStyle = lit ? 'rgba(255, 242, 200, 0.38)' : (w > 0.1 ? 'rgba(232, 238, 214, 0.30)' : 'rgba(180, 220, 214, 0.24)');
      ctx.beginPath();
      ctx.arc(0, 4, 17, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = (lit || w > 0.25) ? PAL.rimGold : PAL.glassEdge;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.56)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 4, 14, Math.PI * 1.15, Math.PI * 1.48);
      ctx.stroke();

      // 双咬合黄铜发条齿轮（近靶 35px 预热时缓转预览）
      ctx.save();
      ctx.translate(-3, -3);
      ctx.rotate(lit ? time * 4.2 : (w > 0 ? time * 1.4 * w : 0));
      ctx.strokeStyle = (lit || w > 0.25) ? '#ffe6a6' : PAL.brassMid;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
      ctx.moveTo(-7, 0); ctx.lineTo(7, 0);
      ctx.moveTo(0, -7); ctx.lineTo(0, 7);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(6.8, -1);
      ctx.rotate(lit ? -time * 6.4 : (w > 0 ? 0.4 - time * 2.1 * w : 0.4));
      ctx.strokeStyle = lit ? PAL.brassHi : '#9a7436';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
      ctx.moveTo(-4.8, 0); ctx.lineTo(4.8, 0);
      ctx.moveTo(0, -4.8); ctx.lineTo(0, 4.8);
      ctx.stroke();
      ctx.restore();

      // 35px 预热或点亮时散出轻灵星点音符光尘
      if (w > 0.1 || lit) {
        var noteAlpha = lit ? 0.85 : (0.72 * w);
        ctx.fillStyle = 'rgba(255, 238, 174, ' + noteAlpha.toFixed(2) + ')';
        for (var si = 0; si < 3; si++) {
          var sp = (time * 0.85 + si * 0.33) % 1;
          var sx = -9 + si * 9 + Math.sin(sp * 5 + si) * 3;
          var sy = -14 - sp * 20;
          var sr = (1 - sp * 0.5) * 2.1;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sr * 1.5);
          ctx.lineTo(sx + sr, sy);
          ctx.lineTo(sx, sy + sr * 1.5);
          ctx.lineTo(sx - sr, sy);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
      if (lit) queueGlow(0, 0, x, y - 2, 54, 0.42 + charge * 0.25);
      else if (w > 0.12) queueGlow(0, 0, x, y - 4, 34, 0.24 * w);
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

    // 第 4 / 12 关桌底暗格接水盆与夜光苔藓瓶（水光陶盆 + 软木塞圆瓶 + 绒苔蕨芽）
    function drawMossBasin(ctx, t, lit, charge, time, warmth) {
      var w = (!lit && warmth > 0.04) ? warmth : 0;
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
      ctx.strokeStyle = (lit || w > 0.3) ? PAL.rimGold : '#281c14';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 212, 220, 0.40)';
      ctx.fillRect(t.xMin + 3, y + 1, (t.xMax - t.xMin) - 6, 2.8);

      ctx.fillStyle = lit ? 'rgba(142, 232, 158, 0.44)' : (w > 0.15 ? 'rgba(98, 158, 108, 0.40)' : 'rgba(68, 102, 74, 0.36)');
      ctx.beginPath();
      ctx.arc(cx, y - 6.5, 12.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = lit ? '#ccf8b0' : PAL.glassEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(cx - 4, y - 22.5, 8, 4.2);
      ctx.fillStyle = lit ? '#84e888' : (w > 0.2 ? '#5a9e5f' : '#3d6b42');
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
      else if (w > 0.15) queueGlow(0, 0, cx, y - 5, 32, 0.22 * w);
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
    function drawSunkenKey(ctx, t, filled, lit, charge, time, warmth) {
      var w = (!lit && warmth > 0.04) ? warmth : 0;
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
      ctx.strokeStyle = lit ? '#ffeba6' : (w > 0.2 ? '#f0cf80' : PAL.brassMid);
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
      else if (w > 0.15) queueGlow(0, 0, t.x, t.y - 6, 30, 0.24 * w);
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

    // 第 6 / 9 / 12 关水藻标本玻璃瓶（软木塞 + 玻璃高光 + 35px 预热微泡 + 蓝光上升氧泡）
    function drawAlgaeJar(ctx, t, blueLit, time, warmth) {
      var w = (!blueLit && warmth > 0.04) ? warmth : 0;
      var cx = t.x + 2;
      var cy = 0.5 * (t.yMin + t.yMax);
      var h = t.yMax - t.yMin - 6;
      ctx.save();
      ctx.fillStyle = blueLit ? 'rgba(92, 178, 204, 0.38)' : (w > 0.15 ? 'rgba(104, 170, 182, 0.30)' : 'rgba(124, 160, 152, 0.22)');
      ctx.fillRect(cx - 12, cy - h * 0.5, 24, h);
      ctx.strokeStyle = blueLit ? '#92ceff' : (w > 0.2 ? '#a2dcf4' : PAL.glassEdge);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 12, cy - h * 0.5, 24, h);
      ctx.fillStyle = '#8b633c';
      ctx.fillRect(cx - 6, cy - h * 0.5 - 4.2, 12, 4.2);
      ctx.fillStyle = 'rgba(240, 252, 255, 0.32)';
      ctx.fillRect(cx - 9, cy - h * 0.44, 2.2, h * 0.84);

      ctx.strokeStyle = blueLit ? '#6cd090' : (w > 0.2 ? '#54966a' : '#3e5a47');
      ctx.lineWidth = 2.1;
      for (var k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * 5, cy + h * 0.45);
        ctx.quadraticCurveTo(cx + k * 5 + Math.sin(time * (2.5 + w * 3.5) + k) * (3 + w * 1.4), cy, cx + k * 4, cy - h * 0.26);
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
      } else if (w > 0.15) {
        ctx.fillStyle = 'rgba(196, 236, 255, ' + (0.65 * w).toFixed(2) + ')';
        for (var bp = 0; bp < 2; bp++) {
          var progP = (time * 0.6 + bp * 0.48) % 1;
          ctx.beginPath();
          ctx.arc(cx - 3 + bp * 6, cy + h * 0.32 - progP * (h * 0.64), 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      if (blueLit) queueGlow(128, 0, cx, cy, 42, 0.48);
      else if (w > 0.15) queueGlow(128, 0, cx, cy, 30, 0.24 * w);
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

    // 第 7 / 12 关喜阴幽兰（青瓷花盆 + 35px 预热花苞微展 + 五瓣素心兰舒展绽放 / 过强蜷缩下垂）
    function drawOrchid(ctx, x, y, ok, tooBright, charge, time, warmth) {
      var w = (!ok && !tooBright && warmth > 0.04) ? warmth : 0;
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

      var droop = tooBright ? 0.58 : (ok ? -0.18 : (0.10 - w * 0.14));
      ctx.strokeStyle = ok ? '#7cc084' : (tooBright ? '#968256' : (w > 0.2 ? '#5e8864' : '#446049'));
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
      var petalLen = ok ? (7.6 + Math.sin(time * 2.5) * 0.35) : (tooBright ? 4.2 : (5.2 + w * 1.45));
      var petalW = ok ? 2.7 : (2.0 + w * 0.35);
      ctx.fillStyle = ok ? '#fbf2dc' : (tooBright ? '#bda886' : (w > 0.2 ? '#c9c0ad' : '#8a8478'));
      for (var p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * 72 - 90) * DEG + (tooBright ? 0.3 : 0));
        ctx.beginPath();
        ctx.ellipse(0, -petalLen * 0.54, petalW, petalLen * 0.54, 0, 0, Math.PI * 2);
        ctx.fill();
        if (ok || w > 0.25) {
          ctx.strokeStyle = ok ? PAL.rimGold : ('rgba(250, 224, 150, ' + (0.45 * w).toFixed(2) + ')');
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
      else if (w > 0.15) queueGlow(0, 0, x, y - 8, 30, 0.22 * w);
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
      // 通关星尘粒子零 GC 渲染（合批在同一次 lighter 中，零额外合成切换）
      if (burstActive) {
        var anyAlive = false;
        for (var bi = 0; bi < BURST_COUNT; bi++) {
          var bIdx = bi * 6;
          var life = burstPool[bIdx + 4];
          if (life <= 0) continue;
          anyAlive = true;
          burstPool[bIdx] += burstPool[bIdx + 2] * dt;
          burstPool[bIdx + 1] += burstPool[bIdx + 3] * dt;
          burstPool[bIdx + 2] *= (1 - dt * 1.9);
          burstPool[bIdx + 3] = burstPool[bIdx + 3] * (1 - dt * 1.9) + 18 * dt;
          life -= dt;
          burstPool[bIdx + 4] = life;
          if (life > 0) {
            var bSz = burstPool[bIdx + 5] * (0.65 + life * 0.7);
            ctx.globalAlpha = Math.min(1, life * 1.45);
            ctx.drawImage(spriteAtlas, 128, 64, 32, 32, burstPool[bIdx] - bSz * 0.5, burstPool[bIdx + 1] - bSz * 0.5, bSz, bSz);
          }
        }
        if (!anyAlive) burstActive = false;
      }
      ctx.restore();
    }

    // Layer 6: 交互辅助层铁律（法线仅高亮当前选中器件及主界面，自适应刻度环防遮挡风铃/幽兰，外圈黄铜旋钮+防遮挡读数气泡）
    function drawInteractiveOverlay(ctx, level, state, trace, anim, ui, time) {
      var hits = trace.hitData;
      var hitItems = trace.hitItemIdx;
      var hCount = ui.showNormal ? Math.min(trace.hitCount, 48) : 0;
      var i, hb, hx, hy, nx, ny, incD, refD, kind, isBrewster, itemIdx;
      var selHits = [];
      var primaryHits = [];

      // 仅收集：1) 当前选中器件的交点  2) 关卡主物理界面交点（布鲁斯特角/全反射/漏光/水面折射），彻底消除多器件关卡角度胶囊扎堆
      if (hCount > 0) {
        for (i = 0; i < hCount; i++) {
          hb = i * 8;
          hx = hits[hb]; hy = hits[hb + 1]; nx = hits[hb + 2]; ny = hits[hb + 3];
          incD = hits[hb + 4]; refD = hits[hb + 5]; kind = hits[hb + 6] | 0;
          itemIdx = hitItems ? hitItems[i] : -1;
          if (kind === 5 || kind === 6 || incD < 1) continue;
          isBrewster = (kind === 7 && Math.abs(incD - 53.13) <= 1.5 && Math.abs(incD + refD - 90) <= 2.5);
          var rec = { hx: hx, hy: hy, nx: nx, ny: ny, incD: incD, refD: refD, kind: kind, isBrewster: isBrewster, itemIdx: itemIdx };
          if (itemIdx === ui.selectedIdx) {
            var dupS = false;
            for (var si = 0; si < selHits.length; si++) {
              if (Math.hypot(selHits[si].hx - hx, selHits[si].hy - hy) < 28) { dupS = true; break; }
            }
            if (!dupS) selHits.push(rec);
          } else if (isBrewster || kind === 7 || kind === 4 || kind === 3 || (kind === 2 && itemIdx < 0)) {
            var dupP = false;
            for (var pi = 0; pi < primaryHits.length; pi++) {
              if (Math.hypot(primaryHits[pi].hx - hx, primaryHits[pi].hy - hy) < 28) {
                if (isBrewster && !primaryHits[pi].isBrewster) primaryHits[pi] = rec;
                dupP = true;
                break;
              }
            }
            if (!dupP) primaryHits.push(rec);
          }
        }
      }

      // 优先保留：布鲁斯特角/漏光 -> 选中件主交点(1个) -> 主物理界面(1个)，同屏严格 <= 2 枚角度牌
      var validHits = [];
      for (i = 0; i < primaryHits.length; i++) {
        if (primaryHits[i].isBrewster || primaryHits[i].kind === 4) {
          validHits.push(primaryHits[i]);
          break;
        }
      }
      if (selHits.length > 0 && validHits.length < 2) {
        validHits.push(selHits[0]);
      }
      for (i = 0; i < primaryHits.length && validHits.length < 2; i++) {
        var ph = primaryHits[i];
        var exists = false;
        for (var vi = 0; vi < validHits.length; vi++) {
          if (Math.hypot(validHits[vi].hx - ph.hx, validHits[vi].hy - ph.hy) < 26) { exists = true; break; }
        }
        if (!exists) validHits.push(ph);
      }

      // 0. L1-L12 第三层线索：柔和虚线光锥指引（淡入淡出，绝不直报精确度数）
      if (anim.hintTimer > 0 && ui.hintShowCones && level.hint && level.hint.cones && !ui.peekingClear) {
        var hAlpha = Math.min(1, anim.hintTimer / 0.55) * (0.76 + 0.24 * Math.sin(time * 4.5));
        ctx.save();
        for (i = 0; i < level.hint.cones.length; i++) {
          var cn = level.hint.cones[i];
          var cdx = cn.x2 - cn.x1;
          var cdy = cn.y2 - cn.y1;
          var cLen = Math.hypot(cdx, cdy) || 1;
          var baseA = Math.atan2(cdy, cdx);
          var spRad = (cn.spreadDeg || 10) * DEG;
          var lx = cn.x1 + Math.cos(baseA - spRad) * cLen;
          var ly = cn.y1 + Math.sin(baseA - spRad) * cLen;
          var rx = cn.x1 + Math.cos(baseA + spRad) * cLen;
          var ry = cn.y1 + Math.sin(baseA + spRad) * cLen;

          ctx.fillStyle = 'rgba(255, 224, 134, ' + (0.11 * hAlpha).toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(cn.x1, cn.y1);
          ctx.lineTo(lx, ly);
          ctx.lineTo(rx, ry);
          ctx.closePath();
          ctx.fill();

          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = 'rgba(255, 228, 146, ' + (0.62 * hAlpha).toFixed(3) + ')';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(cn.x1, cn.y1); ctx.lineTo(lx, ly);
          ctx.moveTo(cn.x1, cn.y1); ctx.lineTo(rx, ry);
          ctx.stroke();

          ctx.setLineDash([3, 6]);
          ctx.strokeStyle = 'rgba(255, 240, 184, ' + (0.45 * hAlpha).toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(cn.x1, cn.y1); ctx.lineTo(cn.x2, cn.y2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 0A. 二阶线索：轻闪本关最优先调节的光学器件外环（零度数剧透）
      if (anim.hintFocusTimer > 0 && ui.hintFocusIdx >= 0 && ui.hintFocusIdx < level.items.length && !ui.peekingClear) {
        var fItem = level.items[ui.hintFocusIdx];
        var fPos = optics.getItemPos(fItem, state);
        var fFade = Math.min(1, anim.hintFocusTimer / 0.6);
        var fWave = 0.55 + 0.45 * Math.sin(time * 7.2);
        var fBaseR = fItem.rotatable ? 61 : (fItem.kind === 'waterBall' ? 44 : (fItem.kind === 'glassTank' ? 42 : 32));
        ctx.save();
        ctx.translate(fPos.x, fPos.y);
        ctx.strokeStyle = 'rgba(255, 226, 128, ' + (0.86 * fFade * fWave).toFixed(3) + ')';
        ctx.lineWidth = 2.6;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, fBaseR + 2 + fWave * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 242, 184, ' + (0.58 * fFade * (1 - fWave * 0.4)).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, fBaseR + 9 + (1 - fWave) * 4, 0, Math.PI * 2);
        ctx.stroke();
        // 四方微黄铜指示箭标
        ctx.fillStyle = 'rgba(255, 232, 150, ' + (0.90 * fFade).toFixed(3) + ')';
        for (var fa = 0; fa < 4; fa++) {
          ctx.save();
          ctx.rotate(fa * Math.PI * 0.5);
          ctx.beginPath();
          ctx.moveTo(fBaseR + 12, 0);
          ctx.lineTo(fBaseR + 17, -3.2);
          ctx.lineTo(fBaseR + 17, 3.2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 0C. 自由光影窗台专属：左侧窗棂可调入射阳光滑轨与角度刻度弧
      if (level.isSandbox && !level.isIntro && level.sources && level.sources[0] && !ui.peekingClear) {
        var sbSrc = level.sources[0];
        var sbAngRad = sbSrc.dirDeg * DEG;
        var srcSel = !!ui.sourceSelected;
        ctx.save();
        // 左侧窗棂竖向黄铜滑槽 (x=12, y=44..340)
        ctx.strokeStyle = srcSel ? 'rgba(246, 212, 128, 0.55)' : 'rgba(210, 174, 108, 0.28)';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(12, 44);
        ctx.lineTo(12, 340);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(28, 18, 10, 0.72)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(12, 44);
        ctx.lineTo(12, 340);
        ctx.stroke();
        // 滑槽微小黄铜刻度与止挡钉
        ctx.strokeStyle = srcSel ? 'rgba(255, 230, 152, 0.62)' : 'rgba(226, 192, 124, 0.34)';
        ctx.lineWidth = 0.9;
        for (var syTick = 60; syTick <= 324; syTick += 24) {
          ctx.beginPath();
          ctx.moveTo(9, syTick);
          ctx.lineTo(15, syTick);
          ctx.stroke();
        }
        ctx.fillStyle = PAL.brassMid;
        ctx.beginPath();
        ctx.arc(12, 44, 2.4, 0, Math.PI * 2);
        ctx.arc(12, 340, 2.4, 0, Math.PI * 2);
        ctx.fill();

        // 轻量动态窗光柔和漫射锥（免重建 bgCache）
        var sdxB = Math.cos(sbAngRad), sdyB = Math.sin(sbAngRad);
        var spxB = -sdyB, spyB = sdxB;
        var coneLen = 84;
        var w0 = (sbSrc.rayCount || 1) > 1 ? 22 : 11;
        var w1 = (sbSrc.rayCount || 1) > 1 ? 30 : 20;
        ctx.fillStyle = 'rgba(255, 230, 158, 0.13)';
        ctx.beginPath();
        ctx.moveTo(sbSrc.x + spxB * w0, sbSrc.y + spyB * w0);
        ctx.lineTo(sbSrc.x + sdxB * coneLen + spxB * w1, sbSrc.y + sdyB * coneLen + spyB * w1);
        ctx.lineTo(sbSrc.x + sdxB * coneLen - spxB * w1, sbSrc.y + sdyB * coneLen - spyB * w1);
        ctx.lineTo(sbSrc.x - spxB * w0, sbSrc.y - spyB * w0);
        ctx.closePath();
        ctx.fill();

        // 窗棂光源枢轴与黄铜角度刻度弧 (-15°..+55°)
        ctx.translate(sbSrc.x, sbSrc.y);
        if (srcSel) {
          var arcR = 46;
          ctx.strokeStyle = 'rgba(244, 210, 128, 0.78)';
          ctx.lineWidth = 4.2;
          ctx.beginPath();
          ctx.arc(0, 0, arcR, -15 * DEG, 55 * DEG);
          ctx.stroke();
          ctx.strokeStyle = '#4c3214';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(0, 0, arcR + 2.2, -15 * DEG, 55 * DEG);
          ctx.arc(0, 0, arcR - 2.2, -15 * DEG, 55 * DEG);
          ctx.stroke();
          // 15° 刻度线
          ctx.strokeStyle = 'rgba(255, 240, 192, 0.72)';
          ctx.lineWidth = 1.1;
          for (var da = -15; da <= 55; da += 15) {
            var dr = da * DEG;
            ctx.beginPath();
            ctx.moveTo(Math.cos(dr) * (arcR - 4), Math.sin(dr) * (arcR - 4));
            ctx.lineTo(Math.cos(dr) * (arcR + 4), Math.sin(dr) * (arcR + 4));
            ctx.stroke();
          }
          // 指向臂与外圈可拖黄铜旋钮
          var kx = Math.cos(sbAngRad) * arcR;
          var ky = Math.sin(sbAngRad) * arcR;
          ctx.strokeStyle = 'rgba(255, 232, 162, 0.65)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(kx, ky);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = ui.dragMode === 'source_rotate' ? '#fae096' : '#e6be6c';
          ctx.beginPath();
          ctx.arc(kx, ky, 7.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3c2510';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = PAL.cinnabar;
          ctx.beginPath();
          ctx.arc(kx, ky, 2.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 未选中时的简洁黄铜指向短柄
          ctx.strokeStyle = 'rgba(246, 212, 134, 0.72)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(sbAngRad) * 22, Math.sin(sbAngRad) * 22);
          ctx.stroke();
          ctx.fillStyle = PAL.brassHi;
          ctx.beginPath();
          ctx.arc(Math.cos(sbAngRad) * 22, Math.sin(sbAngRad) * 22, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // 光源中心黄铜日光枢轴 + 上下拖移微箭标
        ctx.fillStyle = srcSel ? '#ffe28e' : '#dca952';
        ctx.beginPath();
        ctx.arc(0, 0, srcSel ? 9.5 : 8.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a2410';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fff9df';
        ctx.beginPath();
        ctx.arc(0, 0, 4.0, 0, Math.PI * 2);
        ctx.fill();
        // 上下滑动提示小三角
        ctx.fillStyle = srcSel ? '#fff0b8' : 'rgba(246, 218, 146, 0.78)';
        ctx.beginPath();
        ctx.moveTo(-4, -15); ctx.lineTo(-7, -11.5); ctx.lineTo(-1, -11.5); ctx.closePath();
        ctx.moveTo(-4, 15); ctx.lineTo(-7, 11.5); ctx.lineTo(-1, 11.5); ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 0B. 光学临界奇观 60ms 暖金卡榫高光闪烁（布鲁斯特消光 / 水球焦散点燃 / 注水破全反射）
      if (anim.miracleFlash > 0.01) {
        var mf = anim.miracleFlash;
        var mEase = 1 - mf;
        var mxF = anim.miracleX || (STAGE_W * 0.5);
        var myF = anim.miracleY || (STAGE_H * 0.5);
        ctx.save();
        ctx.translate(mxF, myF);
        // 60ms 核心强高光星芒（mf > 0.55 时最耀眼）
        var snapPeak = mf > 0.52 ? 1.0 : (mf / 0.52);
        ctx.strokeStyle = 'rgba(255, 244, 192, ' + (0.94 * snapPeak).toFixed(3) + ')';
        ctx.lineWidth = 2.6 * mf + 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, 10 + mEase * 32, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 232, 146, ' + (0.88 * snapPeak).toFixed(3) + ')';
        ctx.lineWidth = 1.9;
        var rayR = 14 + mEase * 18;
        ctx.beginPath();
        ctx.moveTo(-rayR, 0); ctx.lineTo(rayR, 0);
        ctx.moveTo(0, -rayR); ctx.lineTo(0, rayR);
        ctx.moveTo(-rayR * 0.62, -rayR * 0.62); ctx.lineTo(rayR * 0.62, rayR * 0.62);
        ctx.moveTo(rayR * 0.62, -rayR * 0.62); ctx.lineTo(-rayR * 0.62, rayR * 0.62);
        ctx.stroke();
        ctx.restore();
      }

      // 1. 先绘制去重虚法线（零虚线穿字铁律第一步）
      if (validHits.length > 0) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        for (i = 0; i < validHits.length; i++) {
          var hItem = validHits[i];
          ctx.lineWidth = hItem.isBrewster ? 1.5 : 1.15;
          ctx.strokeStyle = hItem.isBrewster ? 'rgba(255, 226, 128, 0.94)' : 'rgba(248, 220, 152, 0.80)';
          ctx.beginPath();
          ctx.moveTo(hItem.hx - hItem.nx * 28, hItem.hy - hItem.ny * 28);
          ctx.lineTo(hItem.hx + hItem.nx * 28, hItem.hy + hItem.ny * 28);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. 绘制当前唯一选中器件的自适应拉丝黄铜刻度环 + 外圈高辨识度黄铜旋钮把手 + 中心拖动热区提示
      var selItem = (!ui.peekingClear && !(anim.clearBloom > 0)) ? level.items[ui.selectedIdx] : null;
      var selPos = null;
      var selHasDial = false;
      var dialVisualR = 57;
      if (selItem) {
        selPos = optics.getItemPos(selItem, state);
        if (selItem.rotatable) {
          selHasDial = true;
          // 邻近风铃/目标（如幽兰）时自动微缩刻度环半径，杜绝遮挡
          var minNear = 999;
          if (level.chime) {
            minNear = Math.min(minNear, Math.hypot(selPos.x - level.chime.x, selPos.y - level.chime.y));
          }
          var tList = level.targets || [];
          for (i = 0; i < tList.length; i++) {
            var ty = tList[i].y !== undefined ? tList[i].y : 0.5 * (tList[i].yMin + tList[i].yMax);
            minNear = Math.min(minNear, Math.hypot(selPos.x - tList[i].x, selPos.y - ty));
          }
          var dialScale = minNear < 86 ? optics.clamp((minNear - 20) / 62, 0.68, 1.0) : 1.0;
          var drawD = 140 * dialScale;
          dialVisualR = 57 * dialScale;

          var ang = state[selItem.angKey] !== undefined ? state[selItem.angKey] : selItem.angDefault;
          ctx.save();
          ctx.translate(selPos.x, selPos.y);

          // 临门一脚蓄能暖金呼吸外环
          if (anim.charge > 0.02) {
            var pulse = 0.55 + 0.45 * Math.sin(time * 7.5);
            ctx.strokeStyle = 'rgba(255, 224, 132, ' + ((0.24 + anim.charge * 0.36) * pulse).toFixed(3) + ')';
            ctx.lineWidth = 4.0;
            ctx.beginPath();
            ctx.arc(0, 0, dialVisualR + 3.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          // 物理特征角卡榫微闪反馈环
          if (ui.detentFlash > 0.01) {
            ctx.strokeStyle = 'rgba(255, 236, 168, ' + (ui.detentFlash * 0.85).toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(0, 0, dialVisualR + 1.5, 0, Math.PI * 2);
            ctx.stroke();
          }

          // 若器件同时支持滑槽移位，绘制中心拖动热区圆环与沿槽双箭头提示
          if (selItem.movable) {
            ctx.strokeStyle = 'rgba(248, 220, 148, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(0, 0, 22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            if (selItem.railType === 'line') {
              var railAng = Math.atan2(selItem.y1 - selItem.y0, selItem.x1 - selItem.x0);
              ctx.save();
              ctx.rotate(railAng);
              ctx.fillStyle = 'rgba(255, 232, 168, 0.88)';
              ctx.beginPath();
              ctx.moveTo(-26, 0); ctx.lineTo(-20, -3.5); ctx.lineTo(-20, 3.5); ctx.closePath();
              ctx.moveTo(26, 0); ctx.lineTo(20, -3.5); ctx.lineTo(20, 3.5); ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            // 第 1 关零字呼吸金光脉冲：沿槽游动金色光珠 + 镜心拖移环脉冲，在玩家真正完成沿槽挪镜前始终柔和保留
            if (ui.l1SlotPulse > 0.02) {
              var lp = ui.l1SlotPulse;
              var cyc1 = (time * 0.90) % 1;
              var cyc2 = (time * 0.90 + 0.5) % 1;
              ctx.strokeStyle = 'rgba(255, 232, 148, ' + ((1 - cyc1) * 0.84 * lp).toFixed(3) + ')';
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.arc(0, 0, 16 + cyc1 * 15, 0, Math.PI * 2);
              ctx.stroke();
              ctx.strokeStyle = 'rgba(255, 240, 180, ' + ((1 - cyc2) * 0.62 * lp).toFixed(3) + ')';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(0, 0, 16 + cyc2 * 15, 0, Math.PI * 2);
              ctx.stroke();
              if (selItem.railType === 'line') {
                var glideT = (time * 0.62) % 1;
                var segStart = 0.14;
                var segSpan = 0.68;
                var beadAlpha = Math.sin(glideT * Math.PI) * lp;
                // 3 颗递减柔光尾迹 + 主金色光珠，零文字直观引导沿木槽滑移
                for (var tr = 2; tr >= 0; tr--) {
                  var tTrail = Math.max(0, glideT - tr * 0.055);
                  var gxL = (selItem.x0 + (selItem.x1 - selItem.x0) * (segStart + tTrail * segSpan)) - selPos.x;
                  var gyL = (selItem.y0 + (selItem.y1 - selItem.y0) * (segStart + tTrail * segSpan)) - selPos.y;
                  ctx.fillStyle = 'rgba(255, 240, 174, ' + (beadAlpha * (tr === 0 ? 0.96 : (0.48 - tr * 0.15))).toFixed(3) + ')';
                  ctx.beginPath();
                  ctx.arc(gxL, gyL, tr === 0 ? 4.5 : (3.4 - tr * 0.7), 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
          }

          ctx.rotate(ang * DEG);
          ctx.drawImage(brassDial, -drawD * 0.5, -drawD * 0.5, drawD, drawD);

          // 高辨识度外圈黄铜旋钮把手（拉丝铜柄 + 朱砂指针 + 暗槽高光）
          var knobR = 60 * dialScale;
          var isRotating = ui.dragMode === 'rotate';
          if (ui.l1KnobPulse > 0.02) {
            var kp = ui.l1KnobPulse;
            var kCyc = (time * 0.95 + 0.25) % 1;
            ctx.strokeStyle = 'rgba(255, 232, 148, ' + ((1 - kCyc) * 0.88 * kp).toFixed(3) + ')';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(knobR, 0, 8.5 + kCyc * 13, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 238, 168, ' + (0.58 * kp).toFixed(3) + ')';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, knobR, -0.34, 0.34);
            ctx.stroke();
          }
          if (anim.charge > 0.02 || isRotating) {
            ctx.fillStyle = 'rgba(255, 232, 150, ' + (isRotating ? 0.50 : (0.38 + anim.charge * 0.42)).toFixed(3) + ')';
            ctx.beginPath();
            ctx.arc(knobR, 0, 11.5, 0, Math.PI * 2);
            ctx.fill();
          }
          // 旋钮铜帽本体
          ctx.fillStyle = isRotating ? '#fae096' : '#e6be6c';
          ctx.beginPath();
          ctx.arc(knobR, 0, 7.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3c2510';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // 内圈滚花高光环与朱砂中心钉
          ctx.strokeStyle = 'rgba(255, 248, 222, 0.72)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(knobR, 0, 4.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = PAL.cinnabar;
          ctx.beginPath();
          ctx.arc(knobR, 0, 2.5, 0, Math.PI * 2);
          ctx.fill();
          // 指向刻度环内侧的朱砂三角指针
          ctx.fillStyle = PAL.cinnabar;
          ctx.beginPath();
          ctx.moveTo(knobR - 9.5, 0);
          ctx.lineTo(knobR - 4.2, -3.6);
          ctx.lineTo(knobR - 4.2, 3.6);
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
          ctx.arc(selPos.x, selPos.y, selItem.kind === 'waterBall' ? 42 : 30, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. 最后绘制空间+文本去重的大半径外推角度胶囊（<=2 枚；大师盲测模式下彻底隐藏角度牌）
      if (validHits.length > 0 && !ui.masterBlind) {
        ctx.save();
        ctx.font = 'bold 11.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        var placedLabels = [];
        var minTopY = ui.openingCueVisible ? 44 : 14;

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

          if (selHasDial && selPos) {
            var halfDiag = Math.sqrt(boxW * boxW + boxH * boxH) * 0.5;
            var minSafeR = dialVisualR + 8 + halfDiag * 0.68;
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
          var by = Math.max(minTopY, Math.min(STAGE_H - boxH - 14, cyL - boxH * 0.5));

          var skipLbl = false;
          for (var p = 0; p < placedLabels.length; p++) {
            var pl = placedLabels[p];
            if (pl.txt === txt && Math.hypot(pl.x - bx, pl.y - by) < 88) {
              skipLbl = true;
              break;
            }
            if (bx < pl.x + pl.w + 4 && bx + boxW + 4 > pl.x && by < pl.y + boxH + 4 && by + boxH + 4 > pl.y) {
              var altY = (pl.y + boxH + 5 + boxH < STAGE_H - 14) ? (pl.y + boxH + 5) : (pl.y - boxH - 5);
              if (altY >= minTopY && altY + boxH <= STAGE_H - 14) {
                by = altY;
              } else {
                skipLbl = true;
                break;
              }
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

      // 4. 拖动/旋转时在指尖上方偏移显示防遮挡微型角度/位置读数气泡（大师盲测模式下隐藏数值气泡）
      if (ui.dragBubble && ui.dragBubble.active && ui.dragBubble.text && !ui.masterBlind) {
        ctx.save();
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var dbTxt = ui.dragBubble.text;
        var dbW = measureCachedText(ctx, dbTxt) + 16;
        var dbH = 22;
        var dbOffY = ui.dragBubble.isTouch ? 54 : 34;
        var dbCx = Math.max(dbW * 0.5 + 8, Math.min(STAGE_W - dbW * 0.5 - 8, ui.dragBubble.x));
        var dbCy = Math.max(20, Math.min(STAGE_H - 26, ui.dragBubble.y - dbOffY));
        var dbX = dbCx - dbW * 0.5;
        var dbY = dbCy - dbH * 0.5;

        // 细金引线连接至摆件中心
        ctx.strokeStyle = 'rgba(248, 218, 144, 0.45)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(dbCx, dbY + dbH);
        ctx.lineTo(ui.dragBubble.targetX, ui.dragBubble.targetY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = ui.dragBubble.isDetent ? 'rgba(98, 56, 14, 0.96)' : 'rgba(28, 18, 11, 0.94)';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(dbX, dbY, dbW, dbH, 11);
        } else {
          ctx.rect(dbX, dbY, dbW, dbH);
        }
        ctx.fill();
        ctx.strokeStyle = ui.dragBubble.isDetent ? '#ffe694' : '#e6be6a';
        ctx.lineWidth = ui.dragBubble.isDetent ? 1.6 : 1.2;
        ctx.stroke();
        ctx.fillStyle = '#fff8de';
        ctx.fillText(dbTxt, dbCx, dbCy + 0.5);
        ctx.restore();
      }

      // 5. 「博物光影」收藏级光学明信片留影边框（全 12 关 + 自由窗台通用：双线黄铜画框 + 折反/介质微标 + 朱红印 + 鎏金大师印）
      if (ui.peekingClear) {
        ctx.save();
        // 纤细暖象牙明信片外沿留白框（极克制 5px 宽，不挡画面光路）
        ctx.strokeStyle = 'rgba(244, 234, 212, 0.76)';
        ctx.lineWidth = 5;
        ctx.strokeRect(2.5, 2.5, STAGE_W - 5, STAGE_H - 5);

        // 内圈双线拉丝黄铜博物画框
        ctx.strokeStyle = 'rgba(218, 178, 102, 0.74)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(7.5, 7.5, STAGE_W - 15, STAGE_H - 15);
        ctx.strokeStyle = 'rgba(244, 224, 174, 0.34)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(10.5, 10.5, STAGE_W - 21, STAGE_H - 21);

        // 四角博物折角铜线
        ctx.strokeStyle = 'rgba(244, 212, 138, 0.88)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(11, 23); ctx.lineTo(11, 11); ctx.lineTo(23, 11);
        ctx.moveTo(STAGE_W - 23, 11); ctx.lineTo(STAGE_W - 11, 11); ctx.lineTo(STAGE_W - 11, 23);
        ctx.moveTo(11, STAGE_H - 23); ctx.lineTo(11, STAGE_H - 11); ctx.lineTo(23, STAGE_H - 11);
        ctx.moveTo(STAGE_W - 23, STAGE_H - 11); ctx.lineTo(STAGE_W - 11, STAGE_H - 11); ctx.lineTo(STAGE_W - 11, STAGE_H - 23);
        ctx.stroke();

        // 左下雅致明信片题签卡（半透宣纸底 + 关名 + 折反/介质战绩微标 + 实测光角，留足与右下朱印间距）
        var cardX = 14, cardY = STAGE_H - 50, cardW = 282, cardH = 36;
        ctx.fillStyle = 'rgba(246, 236, 214, 0.88)';
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(cardX, cardY, cardW, cardH, 3);
        } else {
          ctx.rect(cardX, cardY, cardW, cardH);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(166, 128, 66, 0.78)';
        ctx.lineWidth = 1;
        ctx.stroke();

        var statsTxt = ui.postcardStats || '';
        var statsPillW = 0;
        if (statsTxt) {
          ctx.font = 'bold 9.5px sans-serif';
          statsPillW = measureCachedText(ctx, statsTxt) + 10;
          var spX = cardX + cardW - statsPillW - 6;
          var spY = cardY + 5;
          var spH = 15;
          ctx.fillStyle = 'rgba(236, 214, 162, 0.76)';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(spX, spY, statsPillW, spH, 3);
          } else {
            ctx.rect(spX, spY, statsPillW, spH);
          }
          ctx.fill();
          ctx.strokeStyle = 'rgba(162, 118, 46, 0.72)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#5c3609';
          ctx.fillText(statsTxt, spX + statsPillW * 0.5, spY + spH * 0.5 + 0.5);
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#362110';
        ctx.font = 'bold 10.5px sans-serif';
        var pcTitle = level.isSandbox
          ? (level.title + (level.timeLabel ? (' · ' + level.timeLabel) : ''))
          : (level.shortTitle + ' · ' + level.title);
        var titleMaxW = Math.max(96, cardW - 16 - (statsPillW ? (statsPillW + 8) : 0));
        ctx.fillText(pcTitle, cardX + 8, cardY + 12.5, titleMaxW);

        ctx.fillStyle = '#6c4214';
        ctx.font = 'bold 9.8px sans-serif';
        ctx.fillText(ui.postcardCaption || '老阁楼实测光学留影', cardX + 8, cardY + 27, cardW - 16);

        // 右下角落淡雅手账朱红小印（博物光影）
        ctx.save();
        ctx.translate(STAGE_W - 32, STAGE_H - 32);
        ctx.rotate(-0.08);
        ctx.fillStyle = 'rgba(248, 238, 224, 0.88)';
        ctx.fillRect(-15, -15, 30, 30);
        ctx.strokeStyle = 'rgba(196, 62, 46, 0.86)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-14, -14, 28, 28);
        ctx.lineWidth = 0.7;
        ctx.strokeRect(-11.5, -11.5, 23, 23);
        ctx.fillStyle = 'rgba(192, 54, 40, 0.90)';
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('博物', 0, -5);
        ctx.fillText('光影', 0, 5.5);
        ctx.restore();

        // 若本关已烙下「鎏金大师印」，在明信片右上角点缀复古鎏金方印
        if (ui.postcardMaster && !level.isSandbox) {
          ctx.save();
          ctx.translate(STAGE_W - 32, 32);
          ctx.rotate(0.06);
          ctx.fillStyle = 'rgba(255, 245, 206, 0.92)';
          ctx.fillRect(-15, -15, 30, 30);
          ctx.strokeStyle = 'rgba(196, 138, 28, 0.94)';
          ctx.lineWidth = 1.8;
          ctx.strokeRect(-14, -14, 28, 28);
          ctx.strokeStyle = 'rgba(232, 186, 72, 0.85)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(-11.5, -11.5, 23, 23);
          ctx.fillStyle = '#704406';
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('大师', 0, -5);
          ctx.fillText('金印', 0, 5.5);
          ctx.restore();
        }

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
      drawLightBeams(ctx, view, level, trace, anim, time);

      // 切换至严格等比逻辑舞台坐标 (形变比 === 1.000)
      var s = view.scale * view.dpr;
      ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);

      // Layer 3: 玻璃器皿、水体、水流与光学器件
      drawOpticalDevices(ctx, level, state, trace, ui.selectedIdx, time, ui);
      // Layer 4: 复古博物版画摆件与动态受光金边
      drawTargetsAndHazards(ctx, level, state, trace, anim, ui, time);
      if (level.pitcher) drawIntroPitcher(ctx, level, state, ui, time);
      // Layer 5: 统一柔光晕/水波焦散 + 48 颗零 GC 丁达尔浮尘 + 通关星尘（第 2 次 lighter 合批，全帧 <= 2 次）
      updateAndDrawDust(ctx, trace, dt, time);
      // Layer 6: 法线虚线 -> 自适应黄铜刻度环与旋钮 -> 精简去重角度胶囊 -> 防遮挡读数气泡
      drawInteractiveOverlay(ctx, level, state, trace, anim, ui, time);
    }

    function invalidateBg() {
      bgKey = '';
    }

    return {
      render: render,
      invalidateBg: invalidateBg,
      triggerClearBurst: triggerClearBurst
    };
  }

  return {
    createRenderer: createRenderer
  };
}));

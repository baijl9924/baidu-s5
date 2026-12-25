/**
 * 《一指剑诀：青冥御剑》v6 AAA 厚涂原画 + 丝绸样条剑光 + 交互指引渲染引擎
 * - 100% 纯离线载入 8 张高精国风仙侠厚涂原画与透明角色精灵（青冥云海、紫霄天劫、四大妖魔、青金双仙剑）
 * - 视口级离屏预烘焙背景缓存（零每帧缩放与渐变重绘，满帧 60fps）、羽化月华光晕、二次样条平滑剑气飘带
 * - 画布内空间视觉指引（御剑光轨、破甲锁环、弹反警戒环、前摄手势定位虚影）
 */

export const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// 纯离线预加载本地厚涂 JPG/PNG 原画、透明角色精灵与仙侠特效贴图（零外链、解码前无缝降级零白屏）
export function loadXianxiaAssets() {
  const keys = {
    bgDay: './assets/bg_day.jpg',
    bgStorm: './assets/bg_storm.jpg',
    crow: './assets/enemy_crow.png',
    fox: './assets/enemy_fox.png',
    cauldron: './assets/enemy_cauldron.png',
    boss: './assets/boss_demon.png',
    swordJade: './assets/sword_jade.png',
    swordGold: './assets/sword_gold.png',
    vfxLotus: './assets/vfx_lotus.png',
    vfxLotusGold: './assets/vfx_lotus_gold.png',
    vfxBagua: './assets/vfx_bagua.png',
    vfxBaguaViolet: './assets/vfx_bagua_violet.png',
  };
  const imgs = {};
  for (const [k, src] of Object.entries(keys)) {
    const im = new Image();
    im.decoding = 'async';
    im.src = src;
    imgs[k] = im;
  }
  return imgs;
}

function isImgReady(im) {
  return !!(im && im.complete && im.naturalWidth > 0);
}

// 预烘焙软光晕贴图（零每帧 shadowBlur）
export function createGlowSprite(r, g, b) {
  const S = 128;
  const off = document.createElement('canvas');
  off.width = S;
  off.height = S;
  const c = off.getContext('2d');
  const grd = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let k = 0; k <= 12; k++) {
    const u = k / 12;
    const a = Math.exp(-u * u * 15) * 0.85 + Math.pow(1 - u, 3) * 0.25;
    grd.addColorStop(u, `rgba(${r},${g},${b},${a.toFixed(3)})`);
  }
  c.fillStyle = grd;
  c.fillRect(0, 0, S, S);
  return off;
}

// 视口级离屏预烘焙背景（单次 cover 缩放 + 柔羽化月华光晕 + HUD 压边，运行期 1:1 零缩放直贴）
const backdropCache = {
  w: 0,
  h: 0,
  dpr: 0,
  dayReady: false,
  stormReady: false,
  dayCanvas: null,
  stormCanvas: null,
};

function bakeSingleBackdrop(w, h, dpr, im, isStorm) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w * dpr));
  off.height = Math.max(1, Math.round(h * dpr));
  const c = off.getContext('2d', { alpha: false });
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 兜底仙侠渐变
  const fallback = c.createLinearGradient(0, 0, 0, h);
  if (isStorm) {
    fallback.addColorStop(0, '#100820');
    fallback.addColorStop(0.55, '#24123C');
    fallback.addColorStop(1, '#361B4A');
  } else {
    fallback.addColorStop(0, '#071420');
    fallback.addColorStop(0.55, '#123346');
    fallback.addColorStop(1, '#205564');
  }
  c.fillStyle = fallback;
  c.fillRect(0, 0, w, h);

  // 等比 cover 满铺厚涂原画（严守零拉伸形变 <= 1.005）
  if (isImgReady(im)) {
    const iw = im.naturalWidth;
    const ih = im.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    c.drawImage(im, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
  }

  // 柔羽化多光源场景预烘焙（皎月天光 + 山谷空气散射 + 两侧绝壁道观暖金灯晕 + 云海漫反射，运行期零帧率损耗！）
  c.save();
  c.globalCompositeOperation = 'lighter';
  const mx = w * 0.76;
  const my = h * 0.16;
  const moonHalo = c.createRadialGradient(mx, my, 8, mx, my, Math.max(w, h) * 0.48);
  if (isStorm) {
    moonHalo.addColorStop(0, 'rgba(222, 128, 255, 0.22)');
    moonHalo.addColorStop(0.42, 'rgba(168, 86, 224, 0.08)');
    moonHalo.addColorStop(1, 'rgba(168, 86, 224, 0)');
  } else {
    moonHalo.addColorStop(0, 'rgba(154, 248, 240, 0.20)');
    moonHalo.addColorStop(0.42, 'rgba(94, 218, 210, 0.075)');
    moonHalo.addColorStop(1, 'rgba(94, 218, 210, 0)');
  }
  c.fillStyle = moonHalo;
  c.fillRect(0, 0, w, h);

  // 绝壁亭台暖金灯火晕（冷暖双色电影级光影对比！）
  const warmSpots = [
    { x: w * 0.12, y: h * 0.63, r: Math.min(w, h) * 0.24, a: isStorm ? 0.12 : 0.18 },
    { x: w * 0.88, y: h * 0.49, r: Math.min(w, h) * 0.22, a: isStorm ? 0.12 : 0.18 },
    { x: w * 0.50, y: h * 0.76, r: Math.min(w, h) * 0.46, a: isStorm ? 0.08 : 0.14 },
  ];
  for (let i = 0; i < warmSpots.length; i++) {
    const ws = warmSpots[i];
    const wg = c.createRadialGradient(ws.x, ws.y, 4, ws.x, ws.y, ws.r);
    wg.addColorStop(0, `rgba(255, 226, 148, ${ws.a})`);
    wg.addColorStop(0.5, `rgba(230, 178, 82, ${(ws.a * 0.35).toFixed(3)})`);
    wg.addColorStop(1, 'rgba(230, 178, 82, 0)');
    c.fillStyle = wg;
    c.fillRect(ws.x - ws.r, ws.y - ws.r, ws.r * 2, ws.r * 2);
  }
  c.restore();

  // 顶部与底部柔暗压边（确保白色/金色 HUD 文字与底栏清晰可读）
  const topShade = c.createLinearGradient(0, 0, 0, 118);
  topShade.addColorStop(0, 'rgba(5, 14, 22, 0.54)');
  topShade.addColorStop(1, 'rgba(5, 14, 22, 0)');
  c.fillStyle = topShade;
  c.fillRect(0, 0, w, 118);

  const botShade = c.createLinearGradient(0, h - 186, 0, h);
  botShade.addColorStop(0, 'rgba(5, 14, 22, 0)');
  botShade.addColorStop(1, 'rgba(5, 14, 22, 0.62)');
  c.fillStyle = botShade;
  c.fillRect(0, h - 186, w, 186);

  return off;
}

// 绘制全屏厚涂仙侠背景 + 紫霄天劫无缝渐变 + 轻量流动仙雾
export function drawPaintedBackdrop(ctx, w, h, assets, stormBlend, elapsedTime, dpr = 1) {
  const dayReady = isImgReady(assets.bgDay);
  const stormReady = isImgReady(assets.bgStorm);
  const sizeChanged = backdropCache.w !== w || backdropCache.h !== h || backdropCache.dpr !== dpr;

  if (sizeChanged || backdropCache.dayReady !== dayReady || !backdropCache.dayCanvas) {
    backdropCache.dayCanvas = bakeSingleBackdrop(w, h, dpr, assets.bgDay, false);
    backdropCache.dayReady = dayReady;
  }
  if (sizeChanged || backdropCache.stormReady !== stormReady || !backdropCache.stormCanvas) {
    backdropCache.stormCanvas = bakeSingleBackdrop(w, h, dpr, assets.bgStorm, true);
    backdropCache.stormReady = stormReady;
  }
  backdropCache.w = w;
  backdropCache.h = h;
  backdropCache.dpr = dpr;

  // 1:1 零缩放直贴预烘焙原画（性能近零开销！）
  ctx.drawImage(backdropCache.dayCanvas, 0, 0, w, h);
  if (stormBlend > 0.01) {
    ctx.save();
    ctx.globalAlpha = stormBlend;
    ctx.drawImage(backdropCache.stormCanvas, 0, 0, w, h);
    ctx.restore();
  }

  // 单层轻纱流云缓慢涌动（零渐变对象分配，与原画云海自然融合）
  ctx.save();
  const cRgb = stormBlend > 0.5 ? '146, 92, 198' : '162, 234, 230';
  const y0 = h * 0.87;
  ctx.fillStyle = `rgba(${cRgb}, 0.11)`;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const shift = (elapsedTime * 15) % 260;
  for (let x = -260; x <= w + 260; x += 65) {
    const px = x + shift;
    const puff = Math.sin(x * 0.025) * 14 + Math.cos(x * 0.044) * 8;
    ctx.lineTo(px, y0 + puff);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 二次中点样条细分（把离散轨迹变成丝绸般顺滑的曲线，彻底告别拐弯折角！）
function smoothSplinePts(raw) {
  const n = raw ? raw.length : 0;
  if (n < 3) return raw || [];
  const out = [raw[0]];
  for (let i = 1; i < n - 1; i++) {
    const p0 = raw[i - 1];
    const p1 = raw[i];
    const p2 = raw[i + 1];
    const m0x = (p0.x + p1.x) * 0.5;
    const m0y = (p0.y + p1.y) * 0.5;
    const m1x = (p1.x + p2.x) * 0.5;
    const m1y = (p1.y + p2.y) * 0.5;
    for (let s = 1; s <= 3; s++) {
      const u = s / 3;
      const inv = 1 - u;
      out.push({
        x: inv * inv * m0x + 2 * inv * u * p1.x + u * u * m1x,
        y: inv * inv * m0y + 2 * inv * u * p1.y + u * u * m1y,
      });
    }
  }
  out.push(raw[n - 1]);
  return out;
}

// 丝绸级头尾渐变流光剑气飘带（样条平滑 + 头炽尾融透明度渐变，彻底告别塑料色块！）
export function drawTaperedRibbon(ctx, rawPts, maxWidth, outerColor, midColor, coreColor, alpha = 1) {
  const pts = smoothSplinePts(rawPts);
  const n = pts.length;
  if (n < 2 || alpha <= 0.01) return;

  const leftX = new Array(n);
  const leftY = new Array(n);
  const rightX = new Array(n);
  const rightY = new Array(n);

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy;
    const ny = dx;

    const u = i / (n - 1);
    const profile = Math.pow(u, 0.72) * Math.pow(Math.sin(Math.min(1, u * 0.92 + 0.08) * Math.PI), 0.55);
    const halfW = maxWidth * 0.5 * profile;
    leftX[i] = p.x + nx * halfW;
    leftY[i] = p.y + ny * halfW;
    rightX[i] = p.x - nx * halfW;
    rightY[i] = p.y - ny * halfW;
  }

  const buildPath = (scaleW) => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const cx = (leftX[i] + rightX[i]) * 0.5;
      const cy = (leftY[i] + rightY[i]) * 0.5;
      const lx = cx + (leftX[i] - cx) * scaleW;
      const ly = cy + (leftY[i] - cy) * scaleW;
      if (i === 0) ctx.moveTo(lx, ly);
      else ctx.lineTo(lx, ly);
    }
    for (let i = n - 1; i >= 0; i--) {
      const cx = (leftX[i] + rightX[i]) * 0.5;
      const cy = (leftY[i] + rightY[i]) * 0.5;
      const rx = cx + (rightX[i] - cx) * scaleW;
      const ry = cy + (rightY[i] - cy) * scaleW;
      ctx.lineTo(rx, ry);
    }
    ctx.closePath();
  };

  const p0 = pts[0];
  const pEnd = pts[n - 1];
  const makeTailGrad = (c1, c2) => {
    if (Math.hypot(pEnd.x - p0.x, pEnd.y - p0.y) < 4) return c2;
    const g = ctx.createLinearGradient(p0.x, p0.y, pEnd.x, pEnd.y);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.32, c1);
    g.addColorStop(1, c2);
    return g;
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.42;
  ctx.fillStyle = makeTailGrad(outerColor, outerColor);
  buildPath(1.78);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = makeTailGrad(outerColor, midColor);
  buildPath(0.90);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.96;
  ctx.fillStyle = makeTailGrad(midColor, coreColor);
  buildPath(0.32);
  ctx.fill();
  ctx.restore();
}

// 场景级动态光源光照（仅绘制实时移动光源与技能爆发漫反射；静态月华与道观暖灯已预烘焙至背景零损耗！）
export function drawSceneLighting(
  ctx,
  elapsedTime,
  stormBlend,
  aim,
  swordCount,
  lotusWaves,
  lotusShield,
  ultimateSeq,
  glowCyan,
  glowGold
) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. 本命飞剑群随行动态光源（剑光滑过云山泛起柔和青金光晕，轻量零掉帧）
  const isGold = aim.swordSealBonus || swordCount >= 5;
  const swordGlow = isGold ? glowGold : glowCyan;
  if (swordGlow) {
    const r = 74 + swordCount * 6;
    ctx.globalAlpha = 0.22 + Math.min(0.10, swordCount * 0.015);
    ctx.drawImage(swordGlow, aim.x - r, aim.y - r, r * 2, r * 2);
  }

  // 2. 法诀绽放与护体莲盾的局部环境漫反射
  if (lotusWaves && lotusWaves.length > 0) {
    for (let i = 0; i < lotusWaves.length; i++) {
      const lb = lotusWaves[i];
      const a = Math.max(0, lb.life / lb.maxLife);
      const sp = lb.golden ? glowGold : glowCyan;
      if (sp && a > 0.02) {
        const lr = (lb.maxR || 120) * 1.45;
        ctx.globalAlpha = a * 0.28;
        ctx.drawImage(sp, lb.x - lr, lb.y - lr, lr * 2, lr * 2);
      }
    }
  }
  if (lotusShield && lotusShield.timer > 0 && glowCyan) {
    const sa = Math.min(1, lotusShield.timer / 0.22);
    ctx.globalAlpha = sa * 0.26;
    ctx.drawImage(glowCyan, lotusShield.x - 120, lotusShield.y - 120, 240, 240);
  }

  // 3. 万剑归宗天门顶光与云海落剑漫反射
  if (ultimateSeq && ultimateSeq.active && glowGold) {
    const p = Math.min(1, ultimateSeq.t / ultimateSeq.dur);
    const env = p < 0.14 ? p / 0.14 : (p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1);
    ctx.globalAlpha = env * 0.36;
    ctx.drawImage(glowGold, 195 - 170, 150 - 110, 340, 220);
    if (ultimateSeq.t >= 1.15) {
      const imp = Math.max(0, 1 - (ultimateSeq.t - 1.15) / 0.5);
      ctx.globalAlpha = imp * 0.48;
      ctx.drawImage(glowGold, 195 - 180, 480 - 120, 360, 240);
    }
  }

  ctx.restore();
}

// 厚涂本命仙剑（优先绘制高精透明 WebP 仙剑，带流光星辉与剑尖闪芒）
export function drawSpiritSword(ctx, x, y, angle, scale = 1, golden = false, glowSprite = null, assets = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (glowSprite) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glowSprite, -38, -24, 92, 48);
    ctx.restore();
  }

  const im = assets ? (golden ? assets.swordGold : assets.swordJade) : null;
  if (isImgReady(im)) {
    const drawW = 86;
    const drawH = drawW * (im.naturalHeight / im.naturalWidth);
    ctx.drawImage(im, -drawW * 0.44, -drawH * 0.5, drawW, drawH);
    // 剑尖微星高光（大尺寸巨剑也不产生圆点感）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.82;
    const tipR = scale > 1.8 ? 1.1 : 2.0;
    ctx.beginPath();
    ctx.arc(drawW * 0.52, 0, tipR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  // 解码前轻量矢量兜底
  ctx.fillStyle = golden ? '#FFF1B8' : '#A8FFF4';
  ctx.beginPath();
  ctx.moveTo(40, 0); ctx.lineTo(-14, -5); ctx.lineTo(-18, 0); ctx.lineTo(-14, 5); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E6BE68';
  ctx.fillRect(-19, -9, 4, 18);
  ctx.restore();
}

// 妖邪 1：赤煞妖鸦（AAA 厚涂精绘 + 实时振翅缩放 + 受击白闪）
export function drawDemonCrow(ctx, x, y, scale, phase, hitFlash, glowCrimson, assets) {
  ctx.save();
  ctx.translate(x, y);
  const flap = Math.sin(phase * 2.8);
  const sx = scale * (1.0 + flap * 0.09);
  const sy = scale * (1.0 - flap * 0.06);
  ctx.rotate(Math.sin(phase * 1.4) * 0.08);
  ctx.scale(sx, sy);

  if (glowCrimson) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = hitFlash > 0 ? 0.9 : 0.44;
    ctx.drawImage(glowCrimson, -56, -56, 112, 112);
    ctx.restore();
  }

  const im = assets && assets.crow;
  if (isImgReady(im)) {
    const sz = 104;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
    if (hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.85, hitFlash * 5);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }
  ctx.restore();
}

// 妖邪 2：幽冥九尾（AAA 厚涂精绘 + 灵动摇曳 + 紫光狐火晕）
export function drawSpiritFox(ctx, x, y, scale, phase, hitFlash, glowViolet, assets) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 1.1) * 0.1);
  const breath = 1 + Math.sin(phase * 2.2) * 0.045;
  ctx.scale(scale * breath, scale * breath);

  if (glowViolet) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = hitFlash > 0 ? 0.95 : 0.52;
    ctx.drawImage(glowViolet, -58, -58, 116, 116);
    ctx.restore();
  }

  const im = assets && assets.fox;
  if (isImgReady(im)) {
    const sz = 102;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
    if (hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.85, hitFlash * 5);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }
  ctx.restore();
}

// 妖邪 3：玄铁鬼面鼎（AAA 厚涂精绘 + 旋转六棱金钟罩护甲 + 蓄力三连发预警）
export function drawDemonCauldron(ctx, x, y, scale, phase, armor, hitFlash, chargeRatio, glowViolet, glowCrimson, assets) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const sp = chargeRatio > 0.45 ? glowCrimson : glowViolet;
  if (sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.52 + chargeRatio * 0.42;
    ctx.drawImage(sp, -70, -70, 140, 140);
    ctx.restore();
  }

  const im = assets && assets.cauldron;
  if (isImgReady(im)) {
    const sz = 108;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
    if (hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.9, hitFlash * 5);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  // 玄铁金钟罩（琉璃晶透球形菲涅尔光罩 + 内旋太虚八卦符印 + 高光新月，彻底去塑料六边形！）
  if (armor > 0) {
    ctx.save();
    // 1. 内层缓慢旋转的淡金八卦镇印
    const bagua = assets && assets.vfxBagua;
    if (isImgReady(bagua)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.42 + Math.sin(phase * 2.2) * 0.08;
      ctx.rotate(phase * 0.45);
      ctx.drawImage(bagua, -66, -66, 132, 132);
      ctx.restore();
    }

    // 2. 琉璃金钟球形菲涅尔能量罩（中心通透、边缘凝光折射）
    ctx.globalCompositeOperation = 'lighter';
    const domeGrad = ctx.createRadialGradient(-14, -18, 6, 0, 0, 58);
    domeGrad.addColorStop(0, 'rgba(255, 250, 224, 0.08)');
    domeGrad.addColorStop(0.55, 'rgba(232, 176, 68, 0.14)');
    domeGrad.addColorStop(0.86, 'rgba(255, 214, 108, 0.44)');
    domeGrad.addColorStop(0.97, 'rgba(255, 246, 200, 0.72)');
    domeGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();

    // 3. 球顶镜面新月高光（立体琉璃质感！）
    ctx.strokeStyle = 'rgba(255, 252, 232, 0.72)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 50, -Math.PI * 0.82, -Math.PI * 0.34);
    ctx.stroke();

    // 4. 底部流金光带与外围三道旋转灵弧
    ctx.rotate(-phase * 0.75);
    ctx.strokeStyle = 'rgba(255, 220, 128, 0.65)';
    ctx.lineWidth = 1.8;
    for (let k = 0; k < 3; k++) {
      const a0 = k * ((Math.PI * 2) / 3) + 0.3;
      ctx.beginPath();
      ctx.arc(0, 0, 61, a0, a0 + 1.15);
      ctx.stroke();
    }
    ctx.restore();

    // 顶部暗金玉章「甲」印徽
    ctx.save();
    const badgeG = ctx.createRadialGradient(-3, -59, 1, 0, -56, 14);
    badgeG.addColorStop(0, '#5A3A12');
    badgeG.addColorStop(1, '#1A0E04');
    ctx.fillStyle = badgeG;
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -56, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF4C8';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('甲', 0, -55);
    ctx.restore();
  }

  if (chargeRatio > 0.28) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 86, 108, ${Math.min(1, chargeRatio * 1.05)})`;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 56 + (1 - chargeRatio) * 24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

// 仙灵奇物（九霄神雷符 / 玄冰剑境符 / 精绘青玉护道仙莲）
export function drawCelestialRune(ctx, x, y, scale, phase, kind, glowSprite, assets = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * 1.12, scale * 1.12);

  if (glowSprite) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.78;
    ctx.drawImage(glowSprite, -58, -58, 116, 116);
    ctx.restore();
  }

  if (kind === 'lotus') {
    const im = assets && assets.vfxLotus;
    ctx.rotate(phase * 0.42);
    if (isImgReady(im)) {
      ctx.drawImage(im, -34, -34, 68, 68);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.52 + Math.sin(phase * 3) * 0.16;
      ctx.drawImage(im, -38, -38, 76, 76);
      ctx.restore();
    } else {
      ctx.fillStyle = '#7BF7EC';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.rotate(Math.sin(phase * 1.2) * 0.08);
  const isThunder = kind === 'thunder';
  const fillG = ctx.createLinearGradient(0, -30, 0, 30);
  if (isThunder) {
    fillG.addColorStop(0, 'rgba(66, 26, 98, 0.92)');
    fillG.addColorStop(1, 'rgba(32, 12, 54, 0.92)');
  } else {
    fillG.addColorStop(0, 'rgba(14, 68, 86, 0.92)');
    fillG.addColorStop(1, 'rgba(8, 34, 48, 0.92)');
  }
  ctx.fillStyle = fillG;
  ctx.strokeStyle = isThunder ? '#FFE488' : '#7BF7EC';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(20, -14); ctx.lineTo(20, 14);
  ctx.lineTo(0, 30); ctx.lineTo(-20, 14); ctx.lineTo(-20, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isThunder ? '#FFF2BE' : '#CCFFF9';
  ctx.font = 'bold 21px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isThunder ? '雷' : '霜', 0, 1);
  ctx.restore();
}

// 第叁境大妖：「紫霄剑魔 · 太古魔尊」（AAA 厚涂魔尊原画 + 巨型太古魔阵法轮 + 三枚劫眼）
export function drawSwordDemonBoss(ctx, e, glowGold, glowViolet, glowCrimson, assets) {
  const scale = 0.56 + e.z * 0.68;
  ctx.save();
  ctx.translate(e.x, e.y);

  // 背后巨型紫金太古魔轮（AAA 精绘紫金八卦魔阵 + 体积背光晕！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowViolet) {
    ctx.globalAlpha = e.phase2 ? 0.88 : 0.70;
    ctx.drawImage(glowViolet, -162 * scale, -162 * scale, 324 * scale, 324 * scale);
  }
  if (e.phase2 && glowCrimson) {
    ctx.globalAlpha = 0.42 + Math.sin(e.phase * 4) * 0.14;
    ctx.drawImage(glowCrimson, -148 * scale, -148 * scale, 296 * scale, 296 * scale);
  }
  const demonWheel = assets && assets.vfxBaguaViolet;
  if (isImgReady(demonWheel)) {
    ctx.save();
    ctx.rotate(e.phase * (e.phase2 ? 0.56 : 0.34));
    ctx.globalAlpha = 0.88;
    const ws = 228 * scale;
    ctx.drawImage(demonWheel, -ws * 0.5, -ws * 0.5, ws, ws);
    ctx.restore();
  }
  ctx.restore();

  // 厚涂太古魔尊原画精灵
  const im = assets && assets.boss;
  if (isImgReady(im)) {
    const sz = 178 * scale;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
    if (e.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.9, e.hitFlash * 4.5);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  // 魔尊「紫霄魔甲」球形琉璃光罩（内旋金八卦 + 球顶镜面新月高光！）
  if (e.armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bagua = assets && assets.vfxBagua;
    if (isImgReady(bagua)) {
      ctx.save();
      ctx.rotate(-e.phase * 0.45);
      ctx.globalAlpha = 0.45;
      const bs = 204 * scale;
      ctx.drawImage(bagua, -bs * 0.5, -bs * 0.5, bs, bs);
      ctx.restore();
    }
    const bGrad = ctx.createRadialGradient(-22 * scale, -28 * scale, 10 * scale, 0, 0, 98 * scale);
    bGrad.addColorStop(0, 'rgba(255, 250, 224, 0.08)');
    bGrad.addColorStop(0.58, 'rgba(240, 188, 86, 0.16)');
    bGrad.addColorStop(0.88, 'rgba(255, 224, 130, 0.52)');
    bGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 98 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 252, 232, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 86 * scale, -Math.PI * 0.80, -Math.PI * 0.34);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 三枚环绕「劫」眼（弱点）
  const orbitR = 76 * scale;
  for (let i = 0; i < e.nodes.length; i++) {
    const node = e.nodes[i];
    if (!node.alive) continue;
    const nx = e.x + Math.cos(node.ang) * orbitR;
    const ny = e.y + Math.sin(node.ang) * orbitR;
    ctx.save();
    ctx.translate(nx, ny);
    if (glowCrimson) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.78;
      ctx.drawImage(glowCrimson, -38 * scale, -38 * scale, 76 * scale, 76 * scale);
      ctx.restore();
    }
    const eg = ctx.createRadialGradient(0, 0, 2, 0, 0, node.r * scale);
    eg.addColorStop(0, '#FF6E88');
    eg.addColorStop(0.65, '#A81C36');
    eg.addColorStop(1, '#3A0A1A');
    ctx.fillStyle = eg;
    ctx.strokeStyle = '#FFF0B8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, node.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7E2';
    ctx.font = `bold ${Math.round(14 * scale)}px "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('劫', 0, 1);
    ctx.restore();
  }

  // Boss 玉金血条
  const bw = 144;
  const bx = e.x - bw * 0.5;
  const by = e.y - 96 * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 30, 0.85)';
  ctx.strokeStyle = '#E6BE68';
  ctx.lineWidth = 1.4;
  ctx.fillRect(bx, by, bw, 8);
  ctx.strokeRect(bx, by, bw, 8);
  const hpGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  hpGrad.addColorStop(0, '#FF5C6C');
  hpGrad.addColorStop(1, '#D882FF');
  ctx.fillStyle = hpGrad;
  ctx.fillRect(bx + 1.5, by + 1.5, (bw - 3) * (e.hp / e.maxHp), 5);
  ctx.restore();
}

// 魔煞火球 / 狐火灵矢 / 弹反青莲陨星（彗尾流焰 + 立体高光核 + 完美弹反黄金折射环！）
export function drawCelestialOrb(ctx, fb, glowCyan, glowCrimson, glowGold = null, glowViolet = null) {
  const s = 0.52 + Math.max(0.2, fb.z) * 1.04;
  ctx.save();
  ctx.translate(fb.x, fb.y);
  ctx.scale(s, s);
  const pulse = 1 + Math.sin(fb.phase) * 0.14;
  const isFox = fb.kind === 'fox';
  const isSuper = fb.reflected && fb.super;
  const perfectWindow = !fb.reflected && fb.z >= 0.56;

  // 1. 彗尾流焰拖影（反向沿飞行方向拉出丝状焰尾！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tailDir = fb.reflected ? 1 : -1;
  const tailLen = isSuper ? 44 : 30;
  const tg = ctx.createLinearGradient(0, 0, 0, tailDir * tailLen);
  if (isSuper) {
    tg.addColorStop(0, 'rgba(255, 246, 198, 0.85)');
    tg.addColorStop(0.5, 'rgba(246, 186, 68, 0.35)');
    tg.addColorStop(1, 'rgba(246, 186, 68, 0)');
  } else if (fb.reflected) {
    tg.addColorStop(0, 'rgba(182, 255, 246, 0.80)');
    tg.addColorStop(0.5, 'rgba(64, 224, 208, 0.32)');
    tg.addColorStop(1, 'rgba(64, 224, 208, 0)');
  } else if (isFox) {
    tg.addColorStop(0, 'rgba(232, 162, 255, 0.78)');
    tg.addColorStop(0.5, 'rgba(164, 72, 232, 0.30)');
    tg.addColorStop(1, 'rgba(164, 72, 232, 0)');
  } else {
    tg.addColorStop(0, 'rgba(255, 138, 152, 0.82)');
    tg.addColorStop(0.5, 'rgba(220, 46, 86, 0.34)');
    tg.addColorStop(1, 'rgba(220, 46, 86, 0)');
  }
  ctx.fillStyle = tg;
  const sway = Math.sin(fb.phase * 1.4) * 4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.quadraticCurveTo(-5 + sway * 0.4, tailDir * tailLen * 0.55, sway, tailDir * tailLen);
  ctx.quadraticCurveTo(5 + sway * 0.4, tailDir * tailLen * 0.55, 12, 0);
  ctx.closePath();
  ctx.fill();

  const sp = isSuper ? (glowGold || glowCyan) : (fb.reflected ? glowCyan : (isFox ? (glowViolet || glowCrimson) : glowCrimson));
  if (sp) {
    ctx.globalAlpha = isSuper ? 1.0 : 0.90;
    const gSz = isSuper ? 132 : 102;
    ctx.drawImage(sp, -gSz * 0.5 * pulse, -gSz * 0.5 * pulse, gSz * pulse, gSz * pulse);
  }

  // 环绕火星微粒（2 颗旋转星尘）
  for (let k = 0; k < 2; k++) {
    const a = fb.phase * 0.9 + k * Math.PI;
    ctx.fillStyle = isSuper || perfectWindow ? '#FFF5CC' : (fb.reflected ? '#A8FFF4' : '#FFB8C8');
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 20, Math.sin(a) * 20, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 临近未弹反魔弹：z >= 0.56 进入完美弹反黄金折射环！
  if (!fb.reflected && fb.z > 0.40) {
    const warnR = 25 + (1 - ((fb.phase * 0.22) % 1)) * 20;
    ctx.strokeStyle = perfectWindow ? 'rgba(255, 240, 168, 0.96)' : 'rgba(255, 130, 152, 0.78)';
    ctx.lineWidth = perfectWindow ? 2.8 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, warnR, 0, Math.PI * 2);
    ctx.stroke();
    if (perfectWindow) {
      ctx.strokeStyle = 'rgba(94, 240, 218, 0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  if (fb.reflected) {
    const cg = ctx.createRadialGradient(-4, -4, 2, 0, 0, isSuper ? 20 : 16);
    if (isSuper) {
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.5, '#FFF0A8');
      cg.addColorStop(1, '#D9921A');
    } else {
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.55, '#7BF7EC');
      cg.addColorStop(1, '#1A7D76');
    }
    ctx.fillStyle = cg;
    ctx.strokeStyle = isSuper ? '#FFFFFF' : '#FFF5D0';
    ctx.lineWidth = isSuper ? 2.6 : 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, isSuper ? 18 : 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isSuper ? '#3E1C04' : '#093436';
    ctx.font = `bold ${isSuper ? 14 : 13}px "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isSuper ? '逆' : '反', 0, 1);
  } else if (isFox) {
    const fg = ctx.createRadialGradient(-2, -2, 2, 0, 0, 17);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.45, '#CF7CFF');
    fg.addColorStop(1, '#310C4E');
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#F6D2FF';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('妖', 0, 1);
  } else {
    const og = ctx.createRadialGradient(-4, -4, 2, 0, 0, 18);
    og.addColorStop(0, '#FFF0F2');
    og.addColorStop(0.38, '#FF5C7C');
    og.addColorStop(0.75, '#B2183E');
    og.addColorStop(1, '#2D0A26');
    ctx.fillStyle = og;
    ctx.strokeStyle = perfectWindow ? '#FFF0B8' : '#FFA6B8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7F9';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('煞', 0, 1);
  }
  ctx.restore();
}

// 法诀二特效：「青莲破云 / 破甲震爆」AAA 厚涂精绘光莲绽放 + 逆旋太虚金印 + 柔光体积冲击波！
export function drawLotusBurstWave(ctx, lb, glowCyan, glowGold, assets = null) {
  const prog = 1 - lb.life / lb.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.35));
  if (alpha <= 0.01) return;

  const r = 24 + ease * (lb.maxR || 125);
  ctx.save();
  ctx.translate(lb.x, lb.y);

  // 1. 体积光底晕
  const sp = lb.golden ? glowGold : glowCyan;
  if (sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.92;
    ctx.drawImage(sp, -r * 1.55, -r * 1.55, r * 3.1, r * 3.1);
    ctx.restore();
  }

  // 2. 内旋精绘八卦符印闪现
  const bagua = assets && assets.vfxBagua;
  if (isImgReady(bagua)) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.68;
    ctx.rotate(-prog * 1.4);
    const bs = r * 2.05;
    ctx.drawImage(bagua, -bs * 0.5, -bs * 0.5, bs, bs);
    ctx.restore();
  }

  // 3. 精绘次表面散射青玉/鎏金仙莲（实层玉质 + 叠加流光双层绽放！）
  const lotusIm = assets && (lb.golden ? assets.vfxLotusGold : assets.vfxLotus);
  if (isImgReady(lotusIm)) {
    const ls = r * 2.25;
    ctx.save();
    ctx.rotate(prog * 0.65);
    ctx.globalAlpha = alpha * 0.92;
    ctx.drawImage(lotusIm, -ls * 0.5, -ls * 0.5, ls, ls);
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(-prog * 0.45 + 0.35);
    ctx.globalAlpha = alpha * 0.56;
    const ls2 = ls * 0.78;
    ctx.drawImage(lotusIm, -ls2 * 0.5, -ls2 * 0.5, ls2, ls2);
    ctx.restore();
  }

  // 4. 柔羽化折射气浪光环（告别单薄细线圆！）+ 瞬态炽白星芒十字
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const ringGrad = ctx.createRadialGradient(0, 0, Math.max(1, r * 0.74), 0, 0, r * 1.06);
  if (lb.golden) {
    ringGrad.addColorStop(0, 'rgba(255, 240, 184, 0)');
    ringGrad.addColorStop(0.65, `rgba(255, 224, 130, ${(alpha * 0.58).toFixed(2)})`);
    ringGrad.addColorStop(0.88, `rgba(255, 252, 232, ${(alpha * 0.85).toFixed(2)})`);
    ringGrad.addColorStop(1, 'rgba(255, 224, 130, 0)');
  } else {
    ringGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
    ringGrad.addColorStop(0.65, `rgba(94, 240, 218, ${(alpha * 0.54).toFixed(2)})`);
    ringGrad.addColorStop(0.88, `rgba(220, 255, 250, ${(alpha * 0.82).toFixed(2)})`);
    ringGrad.addColorStop(1, 'rgba(94, 240, 218, 0)');
  }
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
  ctx.fill();

  if (prog < 0.52) {
    const fa = 1 - prog / 0.52;
    const len = r * 1.38;
    const thin = 5.5 * fa;
    ctx.globalAlpha = fa * 0.92;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -thin, len, 0); ctx.quadraticCurveTo(0, thin, -len, 0);
    ctx.moveTo(0, -len); ctx.quadraticCurveTo(thin, 0, 0, len); ctx.quadraticCurveTo(-thin, 0, 0, -len);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

// 法诀三特效：「青莲剑盾」AAA 雕玉青莲 + 逆旋太虚八卦法阵 + 球面菲涅尔折射护罩！
export function drawLotusShield(ctx, shield, elapsedTime, glowCyan, glowGold, assets = null, isPerfectAura = false) {
  if (!shield || shield.timer <= 0) return;
  const alpha = Math.min(1, shield.timer / 0.18) * 0.96;
  const r = 84 + Math.sin(elapsedTime * 11) * 3.5;
  ctx.save();
  ctx.translate(shield.x, shield.y);

  // 1. 柔和青金双重体积辉光（克制叠加强度，保留花瓣雕纹高对比度！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.36;
    ctx.drawImage(glowCyan, -r * 1.55, -r * 1.55, r * 3.1, r * 3.1);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * (isPerfectAura ? 0.38 : 0.24);
    ctx.drawImage(glowGold, -r * 1.1, -r * 1.1, r * 2.2, r * 2.2);
  }
  ctx.restore();

  // 2. 后层逆旋「太虚八卦剑阵」（实绘精雕法轮！）
  const bagua = assets && assets.vfxBagua;
  if (isImgReady(bagua)) {
    ctx.save();
    ctx.rotate(-elapsedTime * 1.15);
    ctx.globalAlpha = alpha * 0.72;
    const bs = r * 2.30;
    ctx.drawImage(bagua, -bs * 0.5, -bs * 0.5, bs, bs);
    ctx.restore();
  }

  // 3. 主体厚涂青玉/鎏金仙莲（source-over 保真雕刻花脉层次，绝不过曝发白！）
  const lotusIm = assets && (isPerfectAura ? assets.vfxLotusGold : assets.vfxLotus);
  if (isImgReady(lotusIm)) {
    const ls = r * 1.96;
    ctx.save();
    ctx.rotate(elapsedTime * 0.75);
    ctx.globalAlpha = alpha * 0.94;
    ctx.drawImage(lotusIm, -ls * 0.5, -ls * 0.5, ls, ls);
    ctx.restore();
  }

  // 4. 外围琉璃菲涅尔能量光环（无生硬细框！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rimGrad = ctx.createRadialGradient(0, 0, r * 0.74, 0, 0, r * 1.08);
  rimGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
  rimGrad.addColorStop(0.7, `rgba(94, 240, 218, ${(alpha * 0.34).toFixed(2)})`);
  rimGrad.addColorStop(0.9, `rgba(255, 244, 198, ${(alpha * 0.62).toFixed(2)})`);
  rimGrad.addColorStop(1, 'rgba(94, 240, 218, 0)');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// 飞剑斩杀瞬间：多层次斩击剑弧 + 体积光闪 + 羽化冲击波
export function drawImpactStar(ctx, sw, glowCyan, glowGold, glowCrimson) {
  const prog = 1 - sw.life / sw.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.3));
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.translate(sw.x, sw.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = sw.kind === 'gold' ? glowGold : (sw.kind === 'crimson' ? glowCrimson : glowCyan);
  if (sp) {
    ctx.globalAlpha = alpha * 0.86;
    const gs = (74 + ease * 72) * (sw.scale || 1);
    ctx.drawImage(sp, -gs * 0.5, -gs * 0.5, gs, gs);
  }

  // 羽化渐变冲击波环（替代扁平实线圆）
  const r = (14 + ease * (sw.maxR || 58)) * (sw.scale || 1);
  const rg = ctx.createRadialGradient(0, 0, Math.max(1, r * 0.72), 0, 0, r * 1.08);
  const rgb = sw.kind === 'gold' ? '255, 232, 152' : (sw.kind === 'crimson' ? '255, 110, 138' : '110, 248, 232');
  rg.addColorStop(0, `rgba(${rgb}, 0)`);
  rg.addColorStop(0.72, `rgba(${rgb}, ${(alpha * 0.52).toFixed(2)})`);
  rg.addColorStop(0.92, `rgba(255, 255, 255, ${(alpha * 0.76).toFixed(2)})`);
  rg.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
  ctx.fill();

  // 书法感流光弯月斩痕 + 炽白中心星芒
  if (prog < 0.72) {
    const fa = 1 - prog / 0.72;
    const len = (54 + ease * 44) * (sw.scale || 1);
    const thin = (5.2 * fa + 1.0) * (sw.scale || 1);
    ctx.save();
    ctx.rotate(sw.angle || 0);
    ctx.globalAlpha = fa * 0.92;
    const sg = ctx.createLinearGradient(-len, 0, len, 0);
    sg.addColorStop(0, `rgba(${rgb}, 0)`);
    sg.addColorStop(0.35, `rgba(${rgb}, 0.95)`);
    sg.addColorStop(0.5, '#FFFFFF');
    sg.addColorStop(0.65, `rgba(${rgb}, 0.95)`);
    sg.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -thin * 1.25, len, 0); ctx.quadraticCurveTo(0, thin * 1.25, -len, 0);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-len * 0.72, 0); ctx.quadraticCurveTo(0, -thin * 0.48, len * 0.72, 0); ctx.quadraticCurveTo(0, thin * 0.48, -len * 0.72, 0);
    ctx.moveTo(0, -len * 0.36); ctx.quadraticCurveTo(thin * 0.55, 0, 0, len * 0.36); ctx.quadraticCurveTo(-thin * 0.55, 0, 0, -len * 0.36);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// 九霄紫金天雷分叉电弧
export function drawForkedLightning(ctx, la, glowGold, glowViolet) {
  const alpha = Math.max(0, la.life / la.maxLife);
  if (alpha <= 0.01 || !la.pts || la.pts.length < 2) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokeChain = (pts, w, col, a) => {
    ctx.globalAlpha = a;
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  };

  strokeChain(la.pts, 12 * alpha, '#B46BFF', alpha * 0.55);
  strokeChain(la.pts, 5.5 * alpha, '#FFE694', alpha * 0.92);
  strokeChain(la.pts, 2.0 * alpha, '#FFFFFF', alpha);

  if (la.branches) {
    for (let b = 0; b < la.branches.length; b++) {
      strokeChain(la.branches[b], 4.5 * alpha, '#C77DFF', alpha * 0.55);
      strokeChain(la.branches[b], 1.5 * alpha, '#FFFFFF', alpha * 0.95);
    }
  }
  const end = la.pts[la.pts.length - 1];
  if (glowViolet) {
    ctx.globalAlpha = alpha * 0.65;
    ctx.drawImage(glowViolet, end.x - 46, end.y - 46, 92, 92);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * 0.55;
    ctx.drawImage(glowGold, end.x - 32, end.y - 32, 64, 64);
  }
  ctx.restore();
}

// 玄冰剑境：六瓣流光冰晶法阵
export function drawFrostMandala(ctx, fm, glowCyan) {
  const prog = 1 - fm.life / fm.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.3));
  if (alpha <= 0.01) return;

  const r = 24 + ease * 160;
  ctx.save();
  ctx.translate(fm.x, fm.y);
  ctx.globalCompositeOperation = 'lighter';
  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.52;
    ctx.drawImage(glowCyan, -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
  }
  ctx.rotate(prog * 0.9);
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = '#9BF9F0';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    const bx = Math.cos(a) * r * 0.68;
    const by = Math.sin(a) * r * 0.68;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.55) * r * 0.22, by + Math.sin(a + 0.55) * r * 0.22);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.55) * r * 0.22, by + Math.sin(a - 0.55) * r * 0.22);
    ctx.stroke();
  }
  ctx.restore();
}

// 仙侠云霓剑诀破空字
export function drawCutInCalligraphy(ctx, banner, designW, designH, glowCyan, glowGold) {
  if (!banner || !banner.active) return;
  const prog = 1 - banner.timer / banner.maxTimer;
  const enter = Math.min(1, prog / 0.14);
  const fade = prog > 0.72 ? Math.max(0, (1 - prog) / 0.28) : 1;
  const cy = designH * 0.21;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(designW * 0.5, cy);

  const halfW = 128 + enter * 42;
  const grad = ctx.createLinearGradient(-halfW - 24, 0, halfW + 24, 0);
  grad.addColorStop(0, 'rgba(8, 28, 40, 0)');
  grad.addColorStop(0.2, 'rgba(8, 28, 42, 0.82)');
  grad.addColorStop(0.8, 'rgba(8, 28, 42, 0.82)');
  grad.addColorStop(1, 'rgba(8, 28, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-halfW - 24, -22, (halfW + 24) * 2, 44);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lineGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
  lineGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
  lineGrad.addColorStop(0.3, 'rgba(94, 240, 218, 0.85)');
  lineGrad.addColorStop(0.5, 'rgba(255, 244, 200, 1)');
  lineGrad.addColorStop(0.7, 'rgba(94, 240, 218, 0.85)');
  lineGrad.addColorStop(1, 'rgba(94, 240, 218, 0)');
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-halfW, -21); ctx.lineTo(halfW, -21);
  ctx.moveTo(-halfW, 21); ctx.lineTo(halfW, 21);
  ctx.stroke();

  const sp = banner.golden ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = fade * 0.45;
    ctx.drawImage(sp, -110, -44, 220, 88);
  }
  ctx.restore();

  const txtScale = 1.14 - enter * 0.14;
  ctx.save();
  ctx.scale(txtScale, txtScale);

  ctx.save();
  ctx.translate(-104, 0);
  ctx.rotate(Math.PI * 0.25);
  ctx.fillStyle = banner.color || '#3DC8B5';
  ctx.fillRect(-13, -13, 26, 26);
  ctx.strokeStyle = '#FFF2C2';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-13, -13, 26, 26);
  ctx.rotate(-Math.PI * 0.25);
  ctx.fillStyle = '#071B24';
  ctx.font = 'bold 11px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(banner.seal, 0, 1);
  ctx.restore();

  ctx.font = 'bold 24px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(6, 16, 24, 0.92)';
  ctx.strokeText(banner.text, -76, 1);
  ctx.fillStyle = banner.golden ? '#FFF2BE' : '#C6FFF6';
  ctx.fillText(banner.text, -76, 1);
  ctx.restore();
  ctx.restore();
}

// 画布内直觉空间指引（御剑光轨 / 青莲破甲靶环 / 魔弹弹反环 / 摄像头手影归位指引）
export function drawSpatialGuides(ctx, guideState, enemies, fireballs, camActive, handVisible, elapsedTime, glowCyan, glowGold) {
  ctx.save();

  // 1. 摄像头开启但尚未入镜：在画面中下部给出柔和星光手影轮廓指引
  if (camActive && !handVisible) {
    const cx = 195;
    const cy = 470;
    const pulse = 0.45 + Math.sin(elapsedTime * 3.4) * 0.18;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#5EF0DA';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#CCFFF9';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('请将手掌抬至镜头中央', cx, cy + 68);
    ctx.restore();
  }

  if (!guideState || guideState.done) {
    ctx.restore();
    return;
  }

  // 指引 1：动态无限字星光轨迹 + 滑动星环教玩家「御剑穿斩」
  if (guideState.step === 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pathPts = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pathPts.push({
        x: 195 + Math.sin(a) * 118,
        y: 328 + Math.sin(a * 2) * 42,
      });
    }
    ctx.strokeStyle = 'rgba(94, 240, 218, 0.48)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 7]);
    ctx.lineDashOffset = -elapsedTime * 38;
    ctx.beginPath();
    pathPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);

    // 沿光轨滑动的发光指引星指点
    const ga = (elapsedTime * 1.9) % (Math.PI * 2);
    const gx = 195 + Math.sin(ga) * 118;
    const gy = 328 + Math.sin(ga * 2) * 42;
    if (glowCyan) {
      ctx.globalAlpha = 0.72;
      ctx.drawImage(glowCyan, gx - 28, gy - 28, 56, 56);
    }
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#FFF0B8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 12 + Math.sin(elapsedTime * 6) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(gx, gy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 指引 2：在鬼鼎金钟罩上标出收缩鎏金靶环，引导「轻点/捏指发青莲破云破甲」
  if (guideState.step === 1) {
    const target = enemies.find((e) => e.armor > 0) || enemies.find((e) => e.type === 'cauldron') || enemies.find((e) => e.type === 'crow' || e.type === 'fox');
    if (target) {
      const r = 48 - ((elapsedTime * 34) % 24);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (glowGold) {
        ctx.globalAlpha = 0.62;
        ctx.drawImage(glowGold, target.x - 52, target.y - 52, 104, 104);
      }
      ctx.strokeStyle = '#FFF0B8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFF4C8';
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('金钟罩！捏指/点「青莲破云」碎甲！', target.x, target.y - 52);
      ctx.restore();
    }
  }

  // 指引 3：在飞来的魔煞火球上标出弹反光圈，引导「展掌 / 点莲盾弹反」
  if (guideState.step === 2) {
    const orb = fireballs.find((f) => !f.reflected);
    if (orb) {
      const r = 34 + Math.sin(elapsedTime * 10) * 6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#5EF0DA';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#BFFFEF';
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('展掌 / 点「莲盾」弹反！', orb.x, orb.y - 36);
      ctx.restore();
    }
  }

  ctx.restore();
}

// 主舞台「青冥星光灵手」
export function drawCelestialHand(ctx, pts, swordSeal, tension, glowCyan, glowGold) {
  if (!pts || pts.length !== 21) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.globalAlpha = 0.56;
  ctx.strokeStyle = swordSeal ? '#F0C860' : '#5EF0DA';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  for (let i = 0; i < HAND_BONES.length; i++) {
    const [a, b] = HAND_BONES[i];
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
  }
  ctx.stroke();

  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#F2FFFD';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  for (let i = 0; i < pts.length; i += 4) {
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (tension > 0.12) {
    ctx.globalAlpha = Math.min(0.95, tension);
    ctx.strokeStyle = tension > 0.62 ? '#FFF0B8' : '#5EF0DA';
    ctx.lineWidth = 2 + tension * 3;
    ctx.beginPath();
    ctx.moveTo(pts[4].x, pts[4].y);
    ctx.lineTo(pts[8].x, pts[8].y);
    ctx.stroke();
  }

  const tip = pts[8];
  const sp = swordSeal ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = 0.78;
    ctx.drawImage(sp, tip.x - 36, tip.y - 36, 72, 72);
  }
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(tip.x - 14, tip.y); ctx.quadraticCurveTo(tip.x, tip.y - 2, tip.x + 14, tip.y); ctx.quadraticCurveTo(tip.x, tip.y + 2, tip.x - 14, tip.y);
  ctx.moveTo(tip.x, tip.y - 14); ctx.quadraticCurveTo(tip.x + 2, tip.y, tip.x, tip.y + 14); ctx.quadraticCurveTo(tip.x - 2, tip.y, tip.x, tip.y - 14);
  ctx.fill();
  ctx.restore();
}

// 灵指针星引导印
export function drawGuideStar(ctx, aim, elapsedTime, glowCyan, glowGold) {
  ctx.save();
  ctx.translate(aim.x, aim.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = aim.swordSealBonus ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = 0.52;
    ctx.drawImage(sp, -34, -34, 68, 68);
  }

  ctx.save();
  ctx.rotate(elapsedTime * 1.8);
  ctx.globalAlpha = 0.86;
  ctx.strokeStyle = aim.swordSealBonus ? '#FFF0B8' : '#66F5E0';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI * 0.5) + 0.3;
    ctx.beginPath();
    ctx.arc(0, 0, 17, a0, a0 + 0.85);
    ctx.stroke();
  }
  ctx.restore();

  if (aim.tension > 0.1) {
    const tr = Math.max(4, 17 * (1 - aim.tension * 0.7));
    ctx.strokeStyle = aim.tension > 0.62 ? '#FFF2C2' : '#5EF0DA';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, tr, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 奥义电影级演武：「万剑归宗」AAA 精雕太虚八卦天门 + 垂天光幕 + 终结太虚巨剑镇霄与金莲落海！
export function drawUltimateHeavenGate(ctx, ultSeq, elapsedTime, glowCyan, glowGold, assets) {
  if (!ultSeq || !ultSeq.active) return;
  const p = Math.min(1, ultSeq.t / ultSeq.dur);
  const env = p < 0.14 ? p / 0.14 : (p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1);
  if (env <= 0.01) return;

  // 1. 天穹柔暗压景（突出漫天金剑与光幕体积层次！）
  ctx.save();
  ctx.fillStyle = `rgba(3, 9, 20, ${(env * 0.48).toFixed(3)})`;
  ctx.fillRect(-120, -40, 630, 960);

  // 2. 高空柔羽化椭圆形天光圣幕（四边全羽化消融，彻底无生硬斜线切边！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(195, 290);
  ctx.scale(1, 1.85);
  const veilG = ctx.createRadialGradient(0, -68, 12, 0, 0, 210);
  veilG.addColorStop(0, `rgba(255, 236, 168, ${(env * 0.28).toFixed(2)})`);
  veilG.addColorStop(0.45, `rgba(94, 240, 218, ${(env * 0.12).toFixed(2)})`);
  veilG.addColorStop(1, 'rgba(94, 240, 218, 0)');
  ctx.fillStyle = veilG;
  ctx.beginPath();
  ctx.arc(0, 0, 210, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. 高空 3D 透视旋转「万剑天门」AAA 精绘八卦剑阵！
  const gx = 195;
  const gy = 148;
  ctx.translate(gx, gy);
  ctx.globalCompositeOperation = 'lighter';
  if (glowGold) {
    ctx.globalAlpha = env * 0.82;
    ctx.drawImage(glowGold, -195, -108, 390, 216);
  }
  const bagua = assets && assets.vfxBagua;
  if (isImgReady(bagua)) {
    const portalSz = 316 * (0.70 + env * 0.30);
    ctx.save();
    ctx.scale(1, 0.44);
    ctx.rotate(elapsedTime * 1.45);
    ctx.globalAlpha = env * 0.96;
    ctx.drawImage(bagua, -portalSz * 0.5, -portalSz * 0.5, portalSz, portalSz);
    ctx.restore();
    // 内层逆旋微光叠影
    ctx.save();
    ctx.scale(1, 0.44);
    ctx.rotate(-elapsedTime * 0.85);
    ctx.globalAlpha = env * 0.42;
    const innerSz = portalSz * 0.62;
    ctx.drawImage(bagua, -innerSz * 0.5, -innerSz * 0.5, innerSz, innerSz);
    ctx.restore();
  }
  ctx.restore();

  // 4. 终结技：「太虚巨剑镇霄」（t = 0.98s ~ 1.65s 垂天巨剑贯落 + 云海绽放鎏金圣莲！）
  if (ultSeq.t >= 0.98) {
    const sp = Math.min(1, (ultSeq.t - 0.98) / 0.24);
    const fade = ultSeq.t > 1.34 ? Math.max(0, 1 - (ultSeq.t - 1.34) / 0.31) : 1;
    const easeDrop = 1 - Math.pow(1 - sp, 3);
    const swordY = -90 + easeDrop * 560;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 贯穿天地的青金体积圣光柱
    const beamW = (54 + (1 - sp) * 32) * fade;
    const beamGrad = ctx.createLinearGradient(195 - beamW, 0, 195 + beamW, 0);
    beamGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
    beamGrad.addColorStop(0.24, `rgba(94, 240, 218, ${(0.38 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.5, `rgba(255, 250, 224, ${(0.96 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.76, `rgba(246, 200, 94, ${(0.46 * fade).toFixed(2)})`);
    beamGrad.addColorStop(1, 'rgba(246, 200, 94, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(195 - beamW, 0, beamW * 2, swordY + 130);

    // 巨型实绘赤金天剑（4.35x 垂天而降！）
    ctx.globalAlpha = fade;
    drawSpiritSword(ctx, 195, swordY, Math.PI * 0.5, 4.35, true, glowGold, assets);

    // 贯海绽放鎏金圣莲 + 羽化双环冲击波！
    if (ultSeq.t >= 1.18) {
      const imp = Math.min(1, (ultSeq.t - 1.18) / 0.44);
      const easeImp = 1 - Math.pow(1 - imp, 3);
      const ir = 40 + easeImp * 225;
      const ia = Math.max(0, 1 - imp);

      const goldLotus = assets && assets.vfxLotusGold;
      if (isImgReady(goldLotus)) {
        ctx.save();
        ctx.translate(195, 488);
        ctx.scale(1, 0.46);
        ctx.rotate(imp * 0.9);
        ctx.globalAlpha = ia * 0.88;
        const ls = 120 + easeImp * 260;
        ctx.drawImage(goldLotus, -ls * 0.5, -ls * 0.5, ls, ls);
        ctx.restore();
      }

      ctx.save();
      ctx.translate(195, 488);
      ctx.scale(1, 0.44);
      const wg = ctx.createRadialGradient(0, 0, Math.max(1, ir * 0.72), 0, 0, ir);
      wg.addColorStop(0, 'rgba(255, 242, 184, 0)');
      wg.addColorStop(0.72, `rgba(255, 232, 152, ${(ia * 0.78).toFixed(2)})`);
      wg.addColorStop(0.92, `rgba(94, 240, 218, ${(ia * 0.70).toFixed(2)})`);
      wg.addColorStop(1, 'rgba(94, 240, 218, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, ir, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

// 首屏：AAA 精雕太虚八卦星盘 + 雕玉青莲内核 + 七柄厚涂仙剑环绕游弋！
export function drawTitleStarCompass(ctx, cx, cy, elapsedTime, glowCyan, glowGold, assets) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowCyan) {
    ctx.globalAlpha = 0.34;
    ctx.drawImage(glowCyan, -142, -142, 284, 284);
  }
  if (glowGold) {
    ctx.globalAlpha = 0.28;
    ctx.drawImage(glowGold, -88, -88, 176, 176);
  }
  ctx.restore();

  // 外层慢旋 AAA 太虚八卦剑阵（source-over 保真金青雕纹 + 柔和叠加辉光，绝不过曝泛白！）
  const bagua = assets && assets.vfxBagua;
  if (isImgReady(bagua)) {
    ctx.save();
    ctx.rotate(elapsedTime * 0.22);
    ctx.globalAlpha = 0.94;
    ctx.drawImage(bagua, -98, -98, 196, 196);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bagua, -100, -100, 200, 200);
    ctx.restore();
  }

  // 内核微脉动青玉光莲
  const lotus = assets && assets.vfxLotus;
  if (isImgReady(lotus)) {
    const ls = 78 + Math.sin(elapsedTime * 2.2) * 3.5;
    ctx.save();
    ctx.rotate(-elapsedTime * 0.30);
    ctx.globalAlpha = 0.78;
    ctx.drawImage(lotus, -ls * 0.5, -ls * 0.5, ls, ls);
    ctx.restore();
  }

  for (let i = 0; i < 7; i++) {
    const a = elapsedTime * 1.05 + (i * Math.PI * 2) / 7;
    const orbitR = 74 + Math.sin(elapsedTime * 2 + i) * 3.5;
    const wake = [];
    for (let k = 0; k <= 6; k++) {
      const wa = a - (1 - k / 6) * 0.56;
      wake.push({ x: Math.cos(wa) * orbitR, y: Math.sin(wa) * orbitR });
    }
    const isGold = i === 0 || i === 3;
    drawTaperedRibbon(ctx, wake, 7.2, isGold ? '#E89E1E' : '#1EBBA8', isGold ? '#FFE082' : '#7BF7EC', '#FFFFFF', 0.78);
    drawSpiritSword(ctx, Math.cos(a) * orbitR, Math.sin(a) * orbitR, a + Math.PI * 0.5, 0.68, isGold, isGold ? glowGold : glowCyan, assets);
  }

  // 中心玉金「剑」印
  ctx.fillStyle = 'rgba(6, 22, 34, 0.88)';
  ctx.strokeStyle = '#FFE488';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF4C8';
  ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('剑', 0, 1);

  ctx.restore();
}

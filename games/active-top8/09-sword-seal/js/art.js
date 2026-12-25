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

// 纯离线预加载本地厚涂 JPG/PNG 原画与透明角色精灵（零外链、解码前无缝降级零白屏）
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

  // 柔羽化月华灵气弥散光（径向柔光，彻底消除生硬直线边界！）
  c.save();
  c.globalCompositeOperation = 'lighter';
  const mx = w * 0.76;
  const my = h * 0.16;
  const moonHalo = c.createRadialGradient(mx, my, 8, mx, my, Math.max(w, h) * 0.44);
  if (isStorm) {
    moonHalo.addColorStop(0, 'rgba(218, 128, 255, 0.15)');
    moonHalo.addColorStop(0.45, 'rgba(168, 86, 224, 0.05)');
    moonHalo.addColorStop(1, 'rgba(168, 86, 224, 0)');
  } else {
    moonHalo.addColorStop(0, 'rgba(148, 246, 238, 0.14)');
    moonHalo.addColorStop(0.45, 'rgba(94, 218, 210, 0.045)');
    moonHalo.addColorStop(1, 'rgba(94, 218, 210, 0)');
  }
  c.fillStyle = moonHalo;
  c.fillRect(0, 0, w, h);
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

// 丝绸级渐变流光剑气飘带（样条平滑 + `lighter` 多层流光）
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
    const profile = Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.72);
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

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha * 0.38;
  ctx.fillStyle = outerColor;
  buildPath(1.62);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.84;
  ctx.fillStyle = midColor;
  buildPath(0.84);
  ctx.fill();

  ctx.globalAlpha = alpha;
  ctx.fillStyle = coreColor;
  buildPath(0.30);
  ctx.fill();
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

  // 玄铁金钟罩（有甲时覆盖明显六边形鎏金屏障 + 「甲」符印，明确告知需用「青莲破云」破甲！）
  if (armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shieldGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, 56);
    shieldGrad.addColorStop(0, 'rgba(255, 224, 130, 0.05)');
    shieldGrad.addColorStop(0.75, 'rgba(230, 182, 82, 0.24)');
    shieldGrad.addColorStop(1, 'rgba(255, 240, 176, 0.58)');
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = phase * 0.55 + (k * Math.PI) / 3;
      const hx = Math.cos(a) * 56;
      const hy = Math.sin(a) * 56;
      if (k === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // 逆旋三道护盾弧
    ctx.rotate(-phase * 0.9);
    ctx.strokeStyle = 'rgba(214, 136, 255, 0.9)';
    ctx.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      const a0 = k * ((Math.PI * 2) / 3) + 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, 62, a0, a0 + 1.32);
      ctx.stroke();
    }
    ctx.restore();

    // 顶部鎏金「甲」印徽
    ctx.save();
    ctx.fillStyle = 'rgba(24, 14, 6, 0.92)';
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -56, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF0B8';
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

// 仙灵奇物（九霄神雷符 / 玄冰剑境符 / 护道仙莲）
export function drawCelestialRune(ctx, x, y, scale, phase, kind, glowSprite) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * 1.12, scale * 1.12);

  if (glowSprite) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.72;
    ctx.drawImage(glowSprite, -52, -52, 104, 104);
    ctx.restore();
  }

  if (kind === 'lotus') {
    ctx.rotate(phase * 0.45);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      const pg = ctx.createRadialGradient(0, -14, 1, 0, -14, 14);
      pg.addColorStop(0, '#FFFFFF');
      pg.addColorStop(0.55, i % 2 === 0 ? '#7BF7EC' : '#FFF0B8');
      pg.addColorStop(1, 'rgba(94, 240, 218, 0.15)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.quadraticCurveTo(10, -15, 0, -27);
      ctx.quadraticCurveTo(-10, -15, 0, -3);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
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

  // 背后巨型紫金魔轮光晕与旋转法阵
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowViolet) {
    ctx.globalAlpha = 0.72;
    ctx.drawImage(glowViolet, -148 * scale, -148 * scale, 296 * scale, 296 * scale);
  }
  ctx.rotate(e.phase * 0.36);
  ctx.strokeStyle = 'rgba(218, 128, 255, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 86 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 206, 108, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 74 * scale, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 74 * scale, Math.sin(a) * 74 * scale);
    ctx.lineTo(Math.cos(a) * 92 * scale, Math.sin(a) * 92 * scale);
    ctx.stroke();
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

  // 魔尊「紫霄魔甲」护罩（须青莲破云瞬碎！）
  if (e.armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bGrad = ctx.createRadialGradient(0, 0, 30 * scale, 0, 0, 98 * scale);
    bGrad.addColorStop(0, 'rgba(255, 224, 130, 0.04)');
    bGrad.addColorStop(0.75, 'rgba(240, 188, 86, 0.24)');
    bGrad.addColorStop(1, 'rgba(255, 240, 176, 0.62)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = -e.phase * 0.45 + (k * Math.PI) / 3;
      const hx = Math.cos(a) * 96 * scale;
      const hy = Math.sin(a) * 96 * scale;
      if (k === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 3;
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

// 魔煞火球 / 狐火灵矢 / 弹反青莲仙珠（临近完美弹反窗亮起鎏金脉冲双环！）
export function drawCelestialOrb(ctx, fb, glowCyan, glowCrimson, glowGold = null, glowViolet = null) {
  const s = 0.52 + Math.max(0.2, fb.z) * 1.04;
  ctx.save();
  ctx.translate(fb.x, fb.y);
  ctx.scale(s, s);
  const pulse = 1 + Math.sin(fb.phase) * 0.14;
  const isFox = fb.kind === 'fox';
  const isSuper = fb.reflected && fb.super;
  const perfectWindow = !fb.reflected && fb.z >= 0.56;

  const sp = isSuper ? (glowGold || glowCyan) : (fb.reflected ? glowCyan : (isFox ? (glowViolet || glowCrimson) : glowCrimson));
  if (sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = isSuper ? 1.0 : 0.88;
    const gSz = isSuper ? 124 : 96;
    ctx.drawImage(sp, -gSz * 0.5 * pulse, -gSz * 0.5 * pulse, gSz * pulse, gSz * pulse);
    ctx.restore();
  }

  // 临近未弹反魔弹：z >= 0.56 进入完美弹反黄金窗口！
  if (!fb.reflected && fb.z > 0.40) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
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
    ctx.restore();
  }

  if (fb.reflected) {
    const cg = ctx.createRadialGradient(-3, -3, 2, 0, 0, isSuper ? 20 : 16);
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
    ctx.lineWidth = isSuper ? 2.8 : 2.2;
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
    // 幽冥九尾紫光狐火灵矢
    const fg = ctx.createRadialGradient(-2, -2, 2, 0, 0, 16);
    fg.addColorStop(0, '#FFE8FF');
    fg.addColorStop(0.5, '#C46BFF');
    fg.addColorStop(1, '#310C4E');
    ctx.fillStyle = fg;
    ctx.strokeStyle = '#F2C2FF';
    ctx.lineWidth = 2;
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
    const og = ctx.createRadialGradient(-3, -3, 2, 0, 0, 18);
    og.addColorStop(0, '#FFD4DC');
    og.addColorStop(0.45, '#E23B60');
    og.addColorStop(1, '#2D0A26');
    ctx.fillStyle = og;
    ctx.strokeStyle = perfectWindow ? '#FFF0B8' : '#FF94A8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF0F4';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('煞', 0, 1);
  }
  ctx.restore();
}

// 法诀二特效：「青莲破云」多层渐变珠光青金仙莲绽放（彻底告别单薄线框！）
export function drawLotusBurstWave(ctx, lb, glowCyan, glowGold) {
  const prog = 1 - lb.life / lb.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.3));
  if (alpha <= 0.01) return;

  const r = 20 + ease * (lb.maxR || 110);
  ctx.save();
  ctx.translate(lb.x, lb.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = lb.golden ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(sp, -r * 1.45, -r * 1.45, r * 2.9, r * 2.9);
  }

  // 外层 8 瓣青玉半透渐变花瓣
  ctx.save();
  ctx.rotate(prog * 0.65);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const pg = ctx.createLinearGradient(0, -r * 0.12, 0, -r);
    if (lb.golden) {
      pg.addColorStop(0, `rgba(255, 250, 224, ${(alpha * 0.72).toFixed(2)})`);
      pg.addColorStop(0.55, `rgba(246, 200, 94, ${(alpha * 0.42).toFixed(2)})`);
      pg.addColorStop(1, 'rgba(246, 200, 94, 0)');
    } else {
      pg.addColorStop(0, `rgba(232, 255, 252, ${(alpha * 0.72).toFixed(2)})`);
      pg.addColorStop(0.55, `rgba(94, 240, 218, ${(alpha * 0.42).toFixed(2)})`);
      pg.addColorStop(1, 'rgba(42, 168, 152, 0)');
    }
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.10);
    ctx.quadraticCurveTo(r * 0.30, -r * 0.56, 0, -r);
    ctx.quadraticCurveTo(-r * 0.30, -r * 0.56, 0, -r * 0.10);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 内层 8 瓣交错流金花心瓣
  ctx.save();
  ctx.rotate(-prog * 0.85 + Math.PI / 8);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const ig = ctx.createLinearGradient(0, -r * 0.08, 0, -r * 0.66);
    ig.addColorStop(0, `rgba(255, 255, 244, ${(alpha * 0.88).toFixed(2)})`);
    ig.addColorStop(0.6, `rgba(255, 232, 156, ${(alpha * 0.35).toFixed(2)})`);
    ig.addColorStop(1, 'rgba(255, 232, 156, 0)');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.08);
    ctx.quadraticCurveTo(r * 0.19, -r * 0.38, 0, -r * 0.66);
    ctx.quadraticCurveTo(-r * 0.19, -r * 0.38, 0, -r * 0.08);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 柔和双环冲击波 + 炽白十字剑芒
  ctx.globalAlpha = alpha * 0.72;
  ctx.strokeStyle = lb.golden ? '#FFF0B8' : '#8CF9E8';
  ctx.lineWidth = Math.max(1, 3.0 * alpha);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  ctx.stroke();

  if (prog < 0.62) {
    const fa = 1 - prog / 0.62;
    const len = r * 1.32;
    const thin = 6.5 * fa;
    ctx.globalAlpha = fa;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -thin, len, 0); ctx.quadraticCurveTo(0, thin, -len, 0);
    ctx.moveTo(0, -len); ctx.quadraticCurveTo(thin, 0, 0, len); ctx.quadraticCurveTo(-thin, 0, 0, -len);
    ctx.fill();
  }
  ctx.restore();
}

// 法诀三特效：「青莲剑盾」双层珠光渐变护体光莲（告别白线框万花筒！）
export function drawLotusShield(ctx, shield, elapsedTime, glowCyan, glowGold) {
  if (!shield || shield.timer <= 0) return;
  const alpha = Math.min(1, shield.timer / 0.18) * 0.94;
  const r = 78 + Math.sin(elapsedTime * 12) * 3.5;
  ctx.save();
  ctx.translate(shield.x, shield.y);
  ctx.globalCompositeOperation = 'lighter';

  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.62;
    ctx.drawImage(glowCyan, -r * 1.5, -r * 1.5, r * 3.0, r * 3.0);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * 0.42;
    ctx.drawImage(glowGold, -r * 0.95, -r * 0.95, r * 1.9, r * 1.9);
  }

  // 外层 12 瓣流光碧玉莲瓣（径向渐变填色 + 细柔金边）
  ctx.save();
  ctx.rotate(elapsedTime * 1.5);
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 6);
    const pg = ctx.createLinearGradient(0, -r * 0.22, 0, -r * 0.98);
    pg.addColorStop(0, `rgba(218, 255, 248, ${(alpha * 0.52).toFixed(2)})`);
    pg.addColorStop(0.65, `rgba(74, 232, 210, ${(alpha * 0.30).toFixed(2)})`);
    pg.addColorStop(1, `rgba(255, 242, 190, ${(alpha * 0.55).toFixed(2)})`);
    ctx.fillStyle = pg;
    ctx.strokeStyle = `rgba(182, 255, 245, ${(alpha * 0.45).toFixed(2)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.22);
    ctx.quadraticCurveTo(r * 0.22, -r * 0.64, 0, -r * 0.98);
    ctx.quadraticCurveTo(-r * 0.22, -r * 0.64, 0, -r * 0.22);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 内层 8 瓣逆旋鎏金莲心 + 八卦星环
  ctx.save();
  ctx.rotate(-elapsedTime * 2.1);
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    const ig = ctx.createLinearGradient(0, -r * 0.10, 0, -r * 0.58);
    ig.addColorStop(0, `rgba(255, 252, 234, ${(alpha * 0.78).toFixed(2)})`);
    ig.addColorStop(1, `rgba(230, 190, 104, ${(alpha * 0.14).toFixed(2)})`);
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.10);
    ctx.quadraticCurveTo(r * 0.15, -r * 0.35, 0, -r * 0.58);
    ctx.quadraticCurveTo(-r * 0.15, -r * 0.35, 0, -r * 0.10);
    ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = `rgba(255, 240, 184, ${(alpha * 0.75).toFixed(2)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

// 飞剑斩杀瞬间的青金星芒冲击波
export function drawImpactStar(ctx, sw, glowCyan, glowGold, glowCrimson) {
  const prog = 1 - sw.life / sw.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.25));
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.translate(sw.x, sw.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = sw.kind === 'gold' ? glowGold : (sw.kind === 'crimson' ? glowCrimson : glowCyan);
  if (sp) {
    ctx.globalAlpha = alpha * 0.74;
    const gs = (64 + ease * 62) * (sw.scale || 1);
    ctx.drawImage(sp, -gs * 0.5, -gs * 0.5, gs, gs);
  }

  const r = (12 + ease * (sw.maxR || 58)) * (sw.scale || 1);
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = sw.kind === 'gold' ? '#FFF0B8' : (sw.kind === 'crimson' ? '#FF758F' : '#66F5E0');
  ctx.lineWidth = Math.max(1, (3.4 - prog * 2.6) * (sw.scale || 1));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  if (prog < 0.68) {
    const fa = 1 - prog / 0.68;
    const len = (48 + ease * 38) * (sw.scale || 1);
    const thin = (4.6 * fa + 1.0) * (sw.scale || 1);
    ctx.rotate(sw.angle || 0);
    ctx.globalAlpha = fa;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -thin, len, 0); ctx.quadraticCurveTo(0, thin, -len, 0);
    ctx.moveTo(0, -len * 0.42); ctx.quadraticCurveTo(thin * 0.7, 0, 0, len * 0.42); ctx.quadraticCurveTo(-thin * 0.7, 0, 0, -len * 0.42);
    ctx.fill();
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

// 奥义电影级演武：「万剑归宗」太虚天门金阵 + 终结太虚巨剑镇霄
export function drawUltimateHeavenGate(ctx, ultSeq, elapsedTime, glowCyan, glowGold, assets) {
  if (!ultSeq || !ultSeq.active) return;
  const p = Math.min(1, ultSeq.t / ultSeq.dur);
  const env = p < 0.14 ? p / 0.14 : (p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1);
  if (env <= 0.01) return;

  // 1. 天穹压暗（让漫天金剑与太虚巨剑光效极度震撼！）
  ctx.save();
  ctx.fillStyle = `rgba(4, 10, 22, ${(env * 0.44).toFixed(3)})`;
  ctx.fillRect(-120, -40, 630, 960);

  // 2. 高空旋转「万剑天门」鎏金八卦剑阵
  const gx = 195;
  const gy = 148;
  ctx.translate(gx, gy);
  ctx.globalCompositeOperation = 'lighter';
  if (glowGold) {
    ctx.globalAlpha = env * 0.78;
    ctx.drawImage(glowGold, -175, -96, 350, 192);
  }
  ctx.save();
  ctx.scale(1, 0.42);
  ctx.rotate(elapsedTime * 2.2);
  const gr = 132 * (0.65 + env * 0.35);
  ctx.globalAlpha = env * 0.92;
  ctx.strokeStyle = '#FFE488';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, gr, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#7BF7EC';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, gr * 0.74, 0, Math.PI * 2);
  ctx.stroke();

  // 双重交错星芒六芒阵
  ctx.strokeStyle = 'rgba(255, 240, 184, 0.88)';
  ctx.lineWidth = 2.2;
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3 + t * Math.PI;
      const px = Math.cos(a) * gr * 0.92;
      const py = Math.sin(a) * gr * 0.92;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // 3. 终结技：「太虚巨剑镇霄」（t = 0.98s ~ 1.65s 从天门垂天贯落！）
  if (ultSeq.t >= 0.98) {
    const sp = Math.min(1, (ultSeq.t - 0.98) / 0.24);
    const fade = ultSeq.t > 1.34 ? Math.max(0, 1 - (ultSeq.t - 1.34) / 0.31) : 1;
    const easeDrop = 1 - Math.pow(1 - sp, 3);
    const swordY = -90 + easeDrop * 560;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 贯穿天地的青金光柱
    const beamW = (46 + (1 - sp) * 26) * fade;
    const beamGrad = ctx.createLinearGradient(195 - beamW, 0, 195 + beamW, 0);
    beamGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
    beamGrad.addColorStop(0.28, `rgba(94, 240, 218, ${(0.42 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.5, `rgba(255, 250, 224, ${(0.95 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.72, `rgba(246, 200, 94, ${(0.48 * fade).toFixed(2)})`);
    beamGrad.addColorStop(1, 'rgba(246, 200, 94, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(195 - beamW, 0, beamW * 2, swordY + 120);

    // 巨型实绘赤金天剑（4.35x 放大垂天而降！）
    ctx.globalAlpha = fade;
    drawSpiritSword(ctx, 195, swordY, Math.PI * 0.5, 4.35, true, glowGold, assets);

    // 贯地双环冲击波
    if (ultSeq.t >= 1.18) {
      const imp = Math.min(1, (ultSeq.t - 1.18) / 0.44);
      const ir = 28 + (1 - Math.pow(1 - imp, 3)) * 220;
      const ia = Math.max(0, 1 - imp);
      ctx.save();
      ctx.translate(195, 480);
      ctx.scale(1, 0.44);
      ctx.strokeStyle = `rgba(255, 242, 184, ${(ia * 0.96).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.5, 9 * ia);
      ctx.beginPath();
      ctx.arc(0, 0, ir, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(94, 240, 218, ${(ia * 0.85).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, 5 * ia);
      ctx.beginPath();
      ctx.arc(0, 0, ir * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

// 首屏：青玉周天星盘 + 七柄厚涂仙剑环绕游弋
export function drawTitleStarCompass(ctx, cx, cy, elapsedTime, glowCyan, glowGold, assets) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowCyan) {
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glowCyan, -124, -124, 248, 248);
  }
  if (glowGold) {
    ctx.globalAlpha = 0.36;
    ctx.drawImage(glowGold, -82, -82, 164, 164);
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(elapsedTime * 0.24);
  ctx.strokeStyle = 'rgba(94, 240, 218, 0.74)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFF0B8';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 74, Math.sin(a) * 74, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.rotate(-elapsedTime * 0.32);
  ctx.strokeStyle = 'rgba(230, 190, 104, 0.68)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + t * (Math.PI / 3);
      const px = Math.cos(a) * 50;
      const py = Math.sin(a) * 50;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  for (let i = 0; i < 7; i++) {
    const a = elapsedTime * 1.1 + (i * Math.PI * 2) / 7;
    const orbitR = 64 + Math.sin(elapsedTime * 2 + i) * 3.5;
    const wake = [];
    for (let k = 0; k <= 6; k++) {
      const wa = a - (1 - k / 6) * 0.56;
      wake.push({ x: Math.cos(wa) * orbitR, y: Math.sin(wa) * orbitR });
    }
    const isGold = i === 0 || i === 3;
    drawTaperedRibbon(ctx, wake, 6.5, isGold ? '#E89E1E' : '#1EBBA8', isGold ? '#FFE082' : '#7BF7EC', '#FFFFFF', 0.72);
    drawSpiritSword(ctx, Math.cos(a) * orbitR, Math.sin(a) * orbitR, a + Math.PI * 0.5, 0.66, isGold, isGold ? glowGold : glowCyan, assets);
  }

  ctx.fillStyle = 'rgba(8, 28, 42, 0.90)';
  ctx.strokeStyle = '#FFF0B8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF2C2';
  ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('剑', 0, 1);

  ctx.restore();
}

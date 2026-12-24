/**
 * 《一指剑诀：青冥御剑》v5 仙侠青冥视觉与流光渲染引擎
 * - 彻底告别武侠宣纸竹林：构建「九霄青冥云海 · 千里江山青绿悬空仙峰 · 北斗星轨 · 紫霄天劫」
 * - 深邃青黛夜霄背景全面释放 `lighter` 流光特效：青莲剑气、游龙剑尾、十二瓣青莲剑盾、九霄分叉紫雷
 * - 零每帧 shadowBlur，纯离屏预烘焙底图与软光晕贴图，双端稳跑 60fps
 */

export const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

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

// 离屏预烘焙：九霄青冥云海 · 青绿悬空仙峰 · 北斗星图 / 紫霄天劫雷云
export function bakeCelestialBackdrop(w, h, isStorm = false) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const c = off.getContext('2d');

  // 1. 深邃仙侠天穹大气渐变
  const sky = c.createLinearGradient(0, 0, 0, h);
  if (!isStorm) {
    sky.addColorStop(0, '#071420');
    sky.addColorStop(0.32, '#0E293B');
    sky.addColorStop(0.66, '#184455');
    sky.addColorStop(1, '#26616D');
  } else {
    sky.addColorStop(0, '#0E081C');
    sky.addColorStop(0.35, '#1E1138');
    sky.addColorStop(0.68, '#32174D');
    sky.addColorStop(1, '#1A102C');
  }
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // 2. 漫天星宿微光 + 北斗七星金线星图
  let seed = isStorm ? 9123 : 3047;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 88; i++) {
    const sx = rand() * w;
    const sy = rand() * h * 0.62;
    const sr = 0.6 + rand() * 1.4;
    const sa = 0.2 + rand() * 0.65;
    c.fillStyle = i % 5 === 0
      ? `rgba(255, 240, 184, ${sa.toFixed(2)})`
      : `rgba(165, 245, 236, ${(sa * 0.85).toFixed(2)})`;
    c.beginPath();
    c.arc(sx, sy, sr, 0, Math.PI * 2);
    c.fill();
  }

  // 北斗七星连线（高空天幕淡金星轨）
  const dipper = [
    [0.18, 0.16], [0.27, 0.19], [0.36, 0.23], [0.46, 0.25],
    [0.54, 0.30], [0.64, 0.28], [0.60, 0.20],
  ];
  c.save();
  c.strokeStyle = isStorm ? 'rgba(218, 152, 255, 0.22)' : 'rgba(230, 190, 104, 0.24)';
  c.lineWidth = 1;
  c.beginPath();
  dipper.forEach(([ux, uy], i) => {
    const px = ux * w;
    const py = uy * h;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  });
  c.stroke();
  dipper.forEach(([ux, uy]) => {
    const px = ux * w;
    const py = uy * h;
    const g = c.createRadialGradient(px, py, 0, px, py, 8);
    g.addColorStop(0, isStorm ? 'rgba(255, 224, 255, 0.9)' : 'rgba(255, 244, 200, 0.92)');
    g.addColorStop(1, 'rgba(94, 240, 218, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(px, py, 8, 0, Math.PI * 2);
    c.fill();
  });
  c.restore();

  // 3. 青冥寒月 / 紫霄劫月（带双层月华光晕）
  const moonX = w * 0.72;
  const moonY = h * 0.22;
  const moonR = Math.min(w, h) * 0.095;
  const moonHalo = c.createRadialGradient(moonX, moonY, moonR * 0.3, moonX, moonY, moonR * 3.1);
  if (!isStorm) {
    moonHalo.addColorStop(0, 'rgba(130, 246, 232, 0.34)');
    moonHalo.addColorStop(0.45, 'rgba(72, 192, 188, 0.12)');
    moonHalo.addColorStop(1, 'rgba(14, 41, 59, 0)');
  } else {
    moonHalo.addColorStop(0, 'rgba(218, 92, 255, 0.42)');
    moonHalo.addColorStop(0.45, 'rgba(154, 48, 198, 0.14)');
    moonHalo.addColorStop(1, 'rgba(20, 10, 38, 0)');
  }
  c.fillStyle = moonHalo;
  c.fillRect(0, 0, w, h);

  const moonDisc = c.createRadialGradient(moonX - moonR * 0.2, moonY - moonR * 0.2, 2, moonX, moonY, moonR);
  if (!isStorm) {
    moonDisc.addColorStop(0, 'rgba(248, 255, 250, 0.94)');
    moonDisc.addColorStop(0.76, 'rgba(176, 244, 236, 0.80)');
    moonDisc.addColorStop(1, 'rgba(94, 240, 218, 0)');
  } else {
    moonDisc.addColorStop(0, 'rgba(255, 235, 248, 0.95)');
    moonDisc.addColorStop(0.72, 'rgba(222, 104, 212, 0.82)');
    moonDisc.addColorStop(1, 'rgba(146, 40, 178, 0)');
  }
  c.fillStyle = moonDisc;
  c.beginPath();
  c.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  c.fill();

  // 4. 远景青绿层峦仙山（千里江山石青石绿配色 + 淡金峰脊）
  const drawMountainLayer = (baseY, amp, freq, phase, fillCol, ridgeCol) => {
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 14; x += 14) {
      const y = baseY - Math.abs(Math.sin(x * freq + phase)) * amp - Math.sin(x * freq * 2.4 + phase) * (amp * 0.28);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = fillCol;
    c.fill();
    c.strokeStyle = ridgeCol;
    c.lineWidth = 1.2;
    c.stroke();
  };

  drawMountainLayer(
    h * 0.68, 86, 0.0065, 0.8,
    isStorm ? 'rgba(26, 16, 48, 0.68)' : 'rgba(16, 56, 70, 0.56)',
    isStorm ? 'rgba(202, 132, 255, 0.28)' : 'rgba(128, 238, 224, 0.26)'
  );
  drawMountainLayer(
    h * 0.78, 62, 0.0095, 2.3,
    isStorm ? 'rgba(18, 11, 34, 0.82)' : 'rgba(12, 42, 54, 0.74)',
    isStorm ? 'rgba(230, 190, 104, 0.24)' : 'rgba(230, 190, 104, 0.26)'
  );

  // 5. 左右悬浮仙山奇峰 + 缠腰流云 + 仙亭飞瀑（有机奇峰剪影，告别几何菱形）
  const drawFloatingPeak = (fx, fy, fw, fh, withPavilion) => {
    c.save();
    c.translate(fx, fy);

    // 悬岩背峰（层次感深青远峰）
    c.fillStyle = isStorm ? 'rgba(34, 16, 56, 0.72)' : 'rgba(12, 46, 58, 0.72)';
    c.beginPath();
    c.moveTo(-fw * 0.62, 6);
    c.lineTo(-fw * 0.42, -fh * 0.34);
    c.lineTo(-fw * 0.24, -fh * 0.14);
    c.lineTo(-fw * 0.08, -fh * 0.48);
    c.lineTo(fw * 0.14, -fh * 0.22);
    c.lineTo(fw * 0.38, -fh * 0.42);
    c.lineTo(fw * 0.58, 4);
    c.lineTo(fw * 0.22, fh * 0.45);
    c.lineTo(-fw * 0.22, fh * 0.48);
    c.closePath();
    c.fill();

    // 主悬峰岩体（崎岖层叠青绿峭壁）
    const rockGrad = c.createLinearGradient(0, -fh * 0.42, 0, fh);
    if (!isStorm) {
      rockGrad.addColorStop(0, '#2A7A82');
      rockGrad.addColorStop(0.38, '#154454');
      rockGrad.addColorStop(0.76, '#0B2736');
      rockGrad.addColorStop(1, '#061520');
    } else {
      rockGrad.addColorStop(0, '#5A2C7C');
      rockGrad.addColorStop(0.42, '#2B1548');
      rockGrad.addColorStop(1, '#100820');
    }
    c.fillStyle = rockGrad;
    c.beginPath();
    c.moveTo(-fw * 0.54, 4);
    c.lineTo(-fw * 0.36, -fh * 0.20);
    c.lineTo(-fw * 0.18, -fh * 0.30);
    c.lineTo(0, -fh * 0.38);
    c.lineTo(fw * 0.20, -fh * 0.28);
    c.lineTo(fw * 0.46, -fh * 0.12);
    c.lineTo(fw * 0.52, 10);
    c.lineTo(fw * 0.34, fh * 0.32);
    c.lineTo(fw * 0.24, fh * 0.26);
    c.lineTo(fw * 0.12, fh * 0.72);
    c.lineTo(fw * 0.03, fh * 0.56);
    c.lineTo(-fw * 0.06, fh * 1.02);
    c.lineTo(-fw * 0.20, fh * 0.52);
    c.lineTo(-fw * 0.34, fh * 0.64);
    c.lineTo(-fw * 0.42, fh * 0.28);
    c.closePath();
    c.fill();

    // 山体石青金脊折面棱线
    c.strokeStyle = isStorm ? 'rgba(232, 168, 255, 0.42)' : 'rgba(130, 248, 232, 0.44)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(-fw * 0.54, 4);
    c.lineTo(-fw * 0.36, -fh * 0.20);
    c.lineTo(-fw * 0.18, -fh * 0.30);
    c.lineTo(0, -fh * 0.38);
    c.lineTo(fw * 0.20, -fh * 0.28);
    c.lineTo(fw * 0.46, -fh * 0.12);
    c.stroke();

    // 悬崖银白双束飞瀑
    const fallGrad = c.createLinearGradient(0, -fh * 0.12, 0, fh * 1.25);
    fallGrad.addColorStop(0, 'rgba(204, 255, 250, 0.78)');
    fallGrad.addColorStop(0.55, 'rgba(116, 236, 228, 0.30)');
    fallGrad.addColorStop(1, 'rgba(116, 236, 228, 0)');
    c.fillStyle = fallGrad;
    c.fillRect(fw * 0.04, -fh * 0.12, 3.2, fh * 1.32);
    c.fillRect(-fw * 0.12, 2, 1.8, fh * 0.95);

    // 缠绕悬峰山腰的轻纱仙云带
    const mistGrad = c.createRadialGradient(0, fh * 0.24, 6, 0, fh * 0.24, fw * 0.72);
    mistGrad.addColorStop(0, isStorm ? 'rgba(184, 118, 236, 0.24)' : 'rgba(148, 242, 236, 0.22)');
    mistGrad.addColorStop(1, 'rgba(12, 42, 54, 0)');
    c.fillStyle = mistGrad;
    c.fillRect(-fw * 0.8, fh * 0.04, fw * 1.6, fh * 0.46);

    // 峰顶飞檐仙亭 + 迎客青松剪影
    if (withPavilion) {
      const py = -fh * 0.38;
      c.fillStyle = isStorm ? '#140A24' : '#081D2A';
      c.strokeStyle = 'rgba(230, 190, 104, 0.72)';
      c.lineWidth = 1;
      // 亭柱与双层飞檐
      c.fillRect(-8, py - 11, 16, 11);
      c.beginPath();
      c.moveTo(-17, py - 9); c.quadraticCurveTo(0, py - 19, 17, py - 9); c.closePath();
      c.fill(); c.stroke();
      c.beginPath();
      c.moveTo(-12, py - 16); c.quadraticCurveTo(0, py - 26, 12, py - 16); c.closePath();
      c.fill(); c.stroke();
      // 亭中一点暖金长明灯
      c.fillStyle = '#FFF0A8';
      c.beginPath();
      c.arc(0, py - 5, 2.3, 0, Math.PI * 2);
      c.fill();
      // 亭畔迎客松小剪影
      c.strokeStyle = isStorm ? '#2E1A4A' : '#144450';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-18, py + 4); c.quadraticCurveTo(-24, py - 6, -15, py - 11);
      c.stroke();
      c.fillStyle = isStorm ? '#362058' : '#1C5B66';
      c.beginPath();
      c.ellipse(-18, py - 11, 8, 3, -0.2, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  };

  drawFloatingPeak(w * 0.14, h * 0.50, Math.min(96, w * 0.22), 78, true);
  drawFloatingPeak(w * 0.87, h * 0.57, Math.min(112, w * 0.25), 92, true);
  drawFloatingPeak(w * 0.81, h * 0.38, Math.min(54, w * 0.13), 42, false);

  // 6. 底部云海柔雾基调
  const cloudFog = c.createLinearGradient(0, h * 0.62, 0, h);
  if (!isStorm) {
    cloudFog.addColorStop(0, 'rgba(30, 88, 98, 0)');
    cloudFog.addColorStop(0.55, 'rgba(42, 118, 126, 0.28)');
    cloudFog.addColorStop(1, 'rgba(14, 42, 56, 0.72)');
  } else {
    cloudFog.addColorStop(0, 'rgba(72, 28, 106, 0)');
    cloudFog.addColorStop(0.55, 'rgba(92, 36, 134, 0.26)');
    cloudFog.addColorStop(1, 'rgba(16, 8, 30, 0.78)');
  }
  c.fillStyle = cloudFog;
  c.fillRect(0, h * 0.62, w, h * 0.38);

  return off;
}

// 实时流动的九霄云海层（轻量圆弧柔云，零卡顿）
export function drawDriftingClouds(ctx, w, h, elapsedTime, stormBlend = 0) {
  ctx.save();
  const baseCol = stormBlend > 0.5 ? '132, 76, 178' : '116, 214, 210';
  for (let layer = 0; layer < 2; layer++) {
    const speed = layer === 0 ? 11 : 20;
    const yBase = layer === 0 ? h * 0.79 : h * 0.89;
    const alpha = layer === 0 ? 0.13 : 0.17;
    ctx.fillStyle = `rgba(${baseCol}, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const span = w + 240;
    const shift = (elapsedTime * speed) % 240;
    for (let x = -240; x <= span; x += 60) {
      const px = x + shift;
      const puff = Math.sin((x + layer * 90) * 0.025) * 18 + Math.cos((x - layer * 50) * 0.045) * 10;
      ctx.lineTo(px, yBase + puff);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// 通用：渐变流光剑气飘带（在青冥深空下 `lighter` 绽放极致青金仙光！）
export function drawTaperedRibbon(ctx, pts, maxWidth, outerColor, midColor, coreColor, alpha = 1) {
  const n = pts ? pts.length : 0;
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
    const profile = Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.74);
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
  ctx.globalAlpha = alpha * 0.42;
  ctx.fillStyle = outerColor;
  buildPath(1.55);
  ctx.fill();

  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = midColor;
  buildPath(0.84);
  ctx.fill();

  ctx.globalAlpha = alpha;
  ctx.fillStyle = coreColor;
  buildPath(0.32);
  ctx.fill();
  ctx.restore();
}

// 精雕仙侠本命飞剑（青莲玉剑 / 鎏金剑意态）
export function drawSpiritSword(ctx, x, y, angle, scale = 1, golden = false, glowSprite = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (glowSprite) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.62;
    ctx.drawImage(glowSprite, -30, -24, 76, 48);
    ctx.restore();
  }

  // 飘逸仙气剑穗
  ctx.strokeStyle = golden ? 'rgba(255, 224, 130, 0.85)' : 'rgba(94, 240, 218, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.quadraticCurveTo(-42, 4, -52, -2);
  ctx.stroke();

  // 晶莹仙剑剑刃
  const bladeGrad = ctx.createLinearGradient(-18, 0, 40, 0);
  if (golden) {
    bladeGrad.addColorStop(0, '#E8AE38');
    bladeGrad.addColorStop(0.65, '#FFF1B8');
    bladeGrad.addColorStop(1, '#FFFFFF');
  } else {
    bladeGrad.addColorStop(0, '#22A89C');
    bladeGrad.addColorStop(0.65, '#A8FFF4');
    bladeGrad.addColorStop(1, '#FFFFFF');
  }
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = golden ? '#FFF7D6' : '#E0FFFB';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(-13, -5.6);
  ctx.lineTo(-19, 0);
  ctx.lineTo(-13, 5.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 中央炽白剑脊光
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(34, 0);
  ctx.stroke();

  // 莲瓣金护手与青玉剑柄
  ctx.fillStyle = '#E6BE68';
  ctx.beginPath();
  ctx.moveTo(-15, -10.5);
  ctx.lineTo(-20, -4);
  ctx.lineTo(-20, 4);
  ctx.lineTo(-15, 10.5);
  ctx.lineTo(-17, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#143844';
  ctx.fillRect(-31, -2.5, 11, 5);
  ctx.fillStyle = golden ? '#FFF0B8' : '#5EF0DA';
  ctx.beginPath();
  ctx.arc(-32, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 妖邪 1：赤煞妖鸦（玄黑羽翼 + 炽红灵焰尾 + 妖瞳）
export function drawDemonCrow(ctx, x, y, scale, phase, hitFlash, glowCrimson) {
  ctx.save();
  ctx.translate(x, y);
  const flap = Math.sin(phase * 2.8) * 0.36;
  ctx.scale(scale * 1.18, scale * 1.18);

  if (glowCrimson) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.42;
    ctx.drawImage(glowCrimson, -44, -44, 88, 88);
    ctx.restore();
  }

  // 炽红煞羽尾焰
  ctx.strokeStyle = 'rgba(244, 86, 98, 0.78)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-4, 16);
  ctx.quadraticCurveTo(-12, 28, -5 + Math.sin(phase * 3.5) * 6, 38);
  ctx.moveTo(4, 16);
  ctx.quadraticCurveTo(12, 28, 5 + Math.cos(phase * 3.5) * 6, 38);
  ctx.stroke();

  // 玄墨赤边双翼
  ctx.fillStyle = hitFlash > 0 ? '#FFFFFF' : '#1E1424';
  ctx.strokeStyle = '#FF5C6C';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-38, -22 - flap * 26);
  ctx.lineTo(-27, -2 - flap * 10);
  ctx.lineTo(-32, 9 - flap * 8);
  ctx.lineTo(-12, 14);
  ctx.lineTo(0, 22);
  ctx.lineTo(12, 14);
  ctx.lineTo(32, 9 - flap * 8);
  ctx.lineTo(27, -2 - flap * 10);
  ctx.lineTo(38, -22 - flap * 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 翼面煞纹光丝
  ctx.strokeStyle = 'rgba(255, 168, 122, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-26, -12 - flap * 16); ctx.lineTo(-9, 3);
  ctx.moveTo(26, -12 - flap * 16); ctx.lineTo(9, 3);
  ctx.stroke();

  // 妖鸦金瞳与冠尖
  ctx.fillStyle = '#FF5C6C';
  ctx.beginPath();
  ctx.moveTo(0, -24); ctx.lineTo(7, -4); ctx.lineTo(0, 8); ctx.lineTo(-7, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFF0B8';
  ctx.beginPath();
  ctx.arc(0, -4, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 妖邪 2：幽冥九尾（紫白灵光三尾妖狐，灵动穿梭云海）
export function drawSpiritFox(ctx, x, y, scale, phase, hitFlash, glowViolet) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase) * 0.11);
  ctx.scale(scale * 1.18, scale * 1.18);

  if (glowViolet) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glowViolet, -48, -48, 96, 96);
    ctx.restore();
  }

  // 三条流光幽紫狐尾
  for (let side = -1; side <= 1; side++) {
    const wag = Math.sin(phase * 2.6 + side * 1.1) * 8;
    ctx.fillStyle = side === 0 ? 'rgba(218, 152, 255, 0.75)' : 'rgba(162, 82, 232, 0.72)';
    ctx.strokeStyle = '#F2D6FF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(side * 8, 12);
    ctx.quadraticCurveTo(side * 34, 4 + wag, side * 36 + (side === 0 ? wag : 0), -20 + wag);
    ctx.quadraticCurveTo(side * 22, -4 + wag, side * 12, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 灵白狐面
  ctx.fillStyle = hitFlash > 0 ? '#FFFFFF' : '#F2ECFA';
  ctx.strokeStyle = '#C77DFF';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-10, -12);
  ctx.lineTo(-22, -30);
  ctx.lineTo(-25, 2);
  ctx.lineTo(0, 26);
  ctx.lineTo(25, 2);
  ctx.lineTo(22, -30);
  ctx.lineTo(10, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 额间紫金灵印与妖眼
  ctx.fillStyle = '#E6BE68';
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(5, -4); ctx.lineTo(0, 5); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill();

  ctx.strokeStyle = '#9D34E8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-17, 1); ctx.quadraticCurveTo(-10, -5, -4, 3);
  ctx.moveTo(17, 1); ctx.quadraticCurveTo(10, -5, 4, 3);
  ctx.stroke();
  ctx.restore();
}

// 妖邪 3：玄铁鬼面鼎（2HP 重甲仙侠妖器：外绕紫金护盾符环，青莲破云一击即碎！）
export function drawDemonCauldron(ctx, x, y, scale, phase, hp, hitFlash, chargeRatio, glowViolet, glowCrimson) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * 1.18, scale * 1.18);

  const sp = chargeRatio > 0.45 ? glowCrimson : glowViolet;
  if (sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.48 + chargeRatio * 0.35;
    ctx.drawImage(sp, -54, -54, 108, 108);
    ctx.restore();
  }

  // 重甲护盾外符环（满甲 hp >= 2 时清晰旋转，提示用「青莲破云」破甲！）
  if (hp >= 2) {
    ctx.save();
    ctx.rotate(phase * 0.9);
    ctx.strokeStyle = '#C77DFF';
    ctx.lineWidth = 2.4;
    for (let k = 0; k < 3; k++) {
      const a0 = k * ((Math.PI * 2) / 3) + 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, 36, a0, a0 + 1.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 蓄力发弹预警红环
  if (chargeRatio > 0.35) {
    ctx.strokeStyle = `rgba(255, 92, 108, ${chargeRatio * 0.9})`;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 38 + (1 - chargeRatio) * 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 青铜玄铁鼎身与双耳三足
  ctx.fillStyle = hitFlash > 0 ? '#FFFFFF' : '#1D2234';
  ctx.strokeStyle = hp >= 2 ? '#E6BE68' : '#FF5C6C';
  ctx.lineWidth = 2.2;
  // 双耳
  ctx.beginPath();
  ctx.arc(-22, -16, 7, 0, Math.PI * 2);
  ctx.arc(22, -16, 7, 0, Math.PI * 2);
  ctx.stroke();
  // 三足
  ctx.fillRect(-18, 22, 6, 11);
  ctx.fillRect(12, 22, 6, 11);
  ctx.fillRect(-3, 24, 6, 9);
  // 鼎腹
  ctx.beginPath();
  ctx.moveTo(-24, -18);
  ctx.lineTo(24, -18);
  ctx.quadraticCurveTo(29, 8, 18, 24);
  ctx.lineTo(-18, 24);
  ctx.quadraticCurveTo(-29, 8, -24, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 鬼面妖火核心
  ctx.fillStyle = hp === 1 || chargeRatio > 0.5 ? '#FF5C6C' : '#C77DFF';
  ctx.beginPath();
  ctx.arc(0, 3, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFF6D8';
  ctx.beginPath();
  ctx.arc(0, 3, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // 破甲裂纹
  if (hp === 1) {
    ctx.strokeStyle = '#FFE4A0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -10); ctx.lineTo(-3, 1); ctx.lineTo(14, -8);
    ctx.moveTo(-3, 1); ctx.lineTo(12, 16);
    ctx.stroke();
  }
  ctx.restore();
}

// 仙灵奇物（九霄神雷符 / 玄冰剑境符 / 护道仙莲）
export function drawCelestialRune(ctx, x, y, scale, phase, kind, glowSprite) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * 1.15, scale * 1.15);

  if (glowSprite) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.65;
    ctx.drawImage(glowSprite, -48, -48, 96, 96);
    ctx.restore();
  }

  if (kind === 'lotus') {
    // 护道仙莲（触碰即回灵心/升剑阵，纯正面仙缘！）
    ctx.rotate(phase * 0.45);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 255, 240, 0.88)' : 'rgba(255, 244, 200, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.quadraticCurveTo(9, -16, 0, -26);
      ctx.quadraticCurveTo(-9, -16, 0, -4);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.rotate(Math.sin(phase * 1.2) * 0.1);
  const isThunder = kind === 'thunder';
  ctx.fillStyle = isThunder ? 'rgba(42, 20, 62, 0.88)' : 'rgba(10, 44, 58, 0.88)';
  ctx.strokeStyle = isThunder ? '#FFE07A' : '#7BF7EC';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -30); ctx.lineTo(20, -14); ctx.lineTo(20, 14);
  ctx.lineTo(0, 30); ctx.lineTo(-20, 14); ctx.lineTo(-20, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isThunder ? '#FFF0B8' : '#BDFCF6';
  ctx.font = 'bold 21px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isThunder ? '雷' : '霜', 0, 1);
  ctx.restore();
}

// 第叁境大妖：「紫霄剑魔 · 太古魔尊」（天劫法轮 + 双悬魔剑 + 三枚劫眼 + 玉金血条）
export function drawSwordDemonBoss(ctx, e, glowGold, glowViolet, glowCrimson) {
  const scale = 0.52 + e.z * 0.72;
  ctx.save();
  ctx.translate(e.x, e.y);

  // 背后紫霄魔轮光晕
  if (glowViolet) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.68;
    ctx.drawImage(glowViolet, -130 * scale, -130 * scale, 260 * scale, 260 * scale);
    ctx.restore();
  }

  // 旋转太古魔阵外轮
  ctx.save();
  ctx.rotate(e.phase * 0.4);
  ctx.strokeStyle = 'rgba(218, 128, 255, 0.58)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 74 * scale, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 66 * scale, Math.sin(a) * 66 * scale);
    ctx.lineTo(Math.cos(a) * 82 * scale, Math.sin(a) * 82 * scale);
    ctx.stroke();
  }
  ctx.restore();

  // 左右悬浮暗红魔剑
  for (let side = -1; side <= 1; side += 2) {
    const sx = side * (66 + Math.sin(e.phase * 1.4 + side) * 7) * scale;
    const sy = (14 + Math.cos(e.phase * 1.8) * 9) * scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scale, scale);
    ctx.rotate(side * 0.25);
    ctx.fillStyle = '#2A1230';
    ctx.strokeStyle = '#FF5C6C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -34); ctx.lineTo(8, 16); ctx.lineTo(0, 26); ctx.lineTo(-8, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 魔尊玄冠与面甲
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#241438';
  ctx.strokeStyle = '#E6BE68';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.lineTo(-42, -20);
  ctx.lineTo(-34, 34);
  ctx.lineTo(0, 52);
  ctx.lineTo(34, 34);
  ctx.lineTo(42, -20);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 紫金冠角
  ctx.fillStyle = '#C77DFF';
  ctx.beginPath();
  ctx.moveTo(-26, -38); ctx.lineTo(-16, -70); ctx.lineTo(0, -52); ctx.lineTo(16, -70); ctx.lineTo(26, -38);
  ctx.closePath();
  ctx.fill();

  // 炽红双目与眉心劫纹
  ctx.fillStyle = '#FF5C6C';
  ctx.beginPath();
  ctx.arc(-16, -4, 6.5, 0, Math.PI * 2);
  ctx.arc(16, -4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFF5D0';
  ctx.beginPath();
  ctx.arc(-16, -4, 2.8, 0, Math.PI * 2);
  ctx.arc(16, -4, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 三枚环绕「劫」眼（用青莲破云或七星游龙穿击！）
  const orbitR = 68 * scale;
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
      ctx.globalAlpha = 0.72;
      ctx.drawImage(glowCrimson, -34 * scale, -34 * scale, 68 * scale, 68 * scale);
      ctx.restore();
    }
    ctx.fillStyle = '#A81C36';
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

  // 仙侠玉金 Boss 血条
  const bw = 132;
  const bx = e.x - bw * 0.5;
  const by = e.y - 84 * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 18, 30, 0.82)';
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

// 魔煞火球 / 弹反青莲仙珠
export function drawCelestialOrb(ctx, fb, glowCyan, glowCrimson) {
  const s = 0.52 + Math.max(0.2, fb.z) * 1.02;
  ctx.save();
  ctx.translate(fb.x, fb.y);
  ctx.scale(s, s);
  const pulse = 1 + Math.sin(fb.phase) * 0.12;

  const sp = fb.reflected ? glowCyan : glowCrimson;
  if (sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.85;
    ctx.drawImage(sp, -46 * pulse, -46 * pulse, 92 * pulse, 92 * pulse);
    ctx.restore();
  }

  if (fb.reflected) {
    ctx.fillStyle = '#E0FFF9';
    ctx.strokeStyle = '#5EF0DA';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0D4B4A';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('反', 0, 1);
  } else {
    ctx.fillStyle = '#2B0E24';
    ctx.strokeStyle = '#FF6278';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFD4DB';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('煞', 0, 1);
  }
  ctx.restore();
}

// 法诀二特效：「青莲破云」八瓣青金光莲绽放 + 穿云星芒
export function drawLotusBurstWave(ctx, lb, glowCyan, glowGold) {
  const prog = 1 - lb.life / lb.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.3));
  if (alpha <= 0.01) return;

  const r = 18 + ease * (lb.maxR || 105);
  ctx.save();
  ctx.translate(lb.x, lb.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = lb.golden ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = alpha * 0.82;
    ctx.drawImage(sp, -r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
  }

  // 8 瓣流光青莲绽放
  ctx.save();
  ctx.rotate(prog * 0.75);
  ctx.globalAlpha = alpha * 0.92;
  ctx.strokeStyle = lb.golden ? '#FFF0B8' : '#7BF7EC';
  ctx.fillStyle = lb.golden ? 'rgba(246, 200, 96, 0.24)' : 'rgba(94, 240, 218, 0.24)';
  ctx.lineWidth = 2.2 * alpha + 0.6;
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.16);
    ctx.quadraticCurveTo(r * 0.28, -r * 0.58, 0, -r);
    ctx.quadraticCurveTo(-r * 0.28, -r * 0.58, 0, -r * 0.16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 双环剑气冲击波
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1, 3.6 * alpha);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  ctx.stroke();

  // 十字穿云星芒
  if (prog < 0.65) {
    const fa = 1 - prog / 0.65;
    const len = r * 1.35;
    const thin = 7 * fa;
    ctx.globalAlpha = fa;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -thin, len, 0); ctx.quadraticCurveTo(0, thin, -len, 0);
    ctx.moveTo(0, -len); ctx.quadraticCurveTo(thin, 0, 0, len); ctx.quadraticCurveTo(-thin, 0, 0, -len);
    ctx.fill();
  }
  ctx.restore();
}

// 法诀三特效：「青莲剑盾」十二瓣旋转流光护体光莲（展掌弹反！）
export function drawLotusShield(ctx, shield, elapsedTime, glowCyan, glowGold) {
  if (!shield || shield.timer <= 0) return;
  const alpha = Math.min(1, shield.timer / 0.18) * 0.94;
  const r = 74 + Math.sin(elapsedTime * 14) * 4;
  ctx.save();
  ctx.translate(shield.x, shield.y);
  ctx.globalCompositeOperation = 'lighter';

  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.55;
    ctx.drawImage(glowCyan, -r * 1.45, -r * 1.45, r * 2.9, r * 2.9);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * 0.35;
    ctx.drawImage(glowGold, -r, -r, r * 2, r * 2);
  }

  // 外八卦青金盾环
  ctx.save();
  ctx.rotate(elapsedTime * 2.4);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#5EF0DA';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFF0B8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();

  // 12 瓣青莲护盾瓣
  ctx.fillStyle = 'rgba(94, 240, 218, 0.22)';
  for (let i = 0; i < 12; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 6);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.32);
    ctx.quadraticCurveTo(r * 0.18, -r * 0.66, 0, -r * 0.96);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.66, 0, -r * 0.32);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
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
    ctx.globalAlpha = alpha * 0.72;
    const gs = (64 + ease * 62) * (sw.scale || 1);
    ctx.drawImage(sp, -gs * 0.5, -gs * 0.5, gs, gs);
  }

  // 流光扩环
  const r = (12 + ease * (sw.maxR || 58)) * (sw.scale || 1);
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = sw.kind === 'gold' ? '#FFF0B8' : (sw.kind === 'crimson' ? '#FF758F' : '#66F5E0');
  ctx.lineWidth = Math.max(1, (3.6 - prog * 2.8) * (sw.scale || 1));
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // 锐利十字剑芒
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

// 仙侠云霓剑诀破空字（流光青玉云带 + 鎏金剑丝 + 仙书法大字）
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
  // 半透青玉霓带
  const grad = ctx.createLinearGradient(-halfW - 24, 0, halfW + 24, 0);
  grad.addColorStop(0, 'rgba(8, 28, 40, 0)');
  grad.addColorStop(0.2, 'rgba(10, 36, 48, 0.84)');
  grad.addColorStop(0.8, 'rgba(10, 36, 48, 0.84)');
  grad.addColorStop(1, 'rgba(8, 28, 40, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-halfW - 24, -22, (halfW + 24) * 2, 44);

  // 上下星光金青细线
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

  // 左侧青玉菱印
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

  // 流金大字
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

// 主舞台「青冥星光灵手」（摄像头模式直接融于云海施法）
export function drawCelestialHand(ctx, pts, swordSeal, tension, glowCyan, glowGold) {
  if (!pts || pts.length !== 21) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外层仙光骨脉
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

  // 内层细星光骨线
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = '#F2FFFD';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 关键关节星点
  for (let i = 0; i < pts.length; i += 4) {
    ctx.fillStyle = '#FFF6D8';
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 拇指-食指捏诀蓄力光弧
  if (tension > 0.12) {
    ctx.globalAlpha = Math.min(0.95, tension);
    ctx.strokeStyle = tension > 0.62 ? '#FFF0B8' : '#5EF0DA';
    ctx.lineWidth = 2 + tension * 3;
    ctx.beginPath();
    ctx.moveTo(pts[4].x, pts[4].y);
    ctx.lineTo(pts[8].x, pts[8].y);
    ctx.stroke();
  }

  // 剑指指尖十字星芒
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

// 灵指针星引导印（游龙飞剑随此星标实时穿巡）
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

// 首屏：青玉周天星盘 + 七星环绕灵剑（100% 仙侠视觉图腾，彻底告别黑墨圆环）
export function drawTitleStarCompass(ctx, cx, cy, elapsedTime, glowCyan, glowGold) {
  ctx.save();
  ctx.translate(cx, cy);

  // 背后青金月华柔光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowCyan) {
    ctx.globalAlpha = 0.52;
    ctx.drawImage(glowCyan, -118, -118, 236, 236);
  }
  if (glowGold) {
    ctx.globalAlpha = 0.36;
    ctx.drawImage(glowGold, -76, -76, 152, 152);
  }
  ctx.restore();

  // 外周天星轨环（顺旋）
  ctx.save();
  ctx.rotate(elapsedTime * 0.24);
  ctx.strokeStyle = 'rgba(94, 240, 218, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 72, 0, Math.PI * 2);
  ctx.stroke();
  // 八卦星刻点
  ctx.fillStyle = '#FFF0B8';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 72, Math.sin(a) * 72, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 内鎏金双六芒星盘（逆旋）
  ctx.save();
  ctx.rotate(-elapsedTime * 0.32);
  ctx.strokeStyle = 'rgba(230, 190, 104, 0.65)';
  ctx.lineWidth = 1.4;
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

  // 7 柄发光灵剑环绕星盘游弋（带渐变星尘彗尾！）
  for (let i = 0; i < 7; i++) {
    const a = elapsedTime * 1.15 + (i * Math.PI * 2) / 7;
    const orbitR = 62 + Math.sin(elapsedTime * 2 + i) * 4;
    const wake = [];
    for (let k = 0; k <= 5; k++) {
      const wa = a - (1 - k / 5) * 0.55;
      wake.push({ x: Math.cos(wa) * orbitR, y: Math.sin(wa) * orbitR });
    }
    const isGold = i === 0 || i === 3;
    drawTaperedRibbon(ctx, wake, 6.5, isGold ? '#E89E1E' : '#1EBBA8', isGold ? '#FFE082' : '#7BF7EC', '#FFFFFF', 0.72);
    drawSpiritSword(ctx, Math.cos(a) * orbitR, Math.sin(a) * orbitR, a + Math.PI * 0.5, 0.56, isGold, isGold ? glowGold : glowCyan);
  }

  // 盘心「剑」字青玉灵珠
  ctx.fillStyle = '#092230';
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

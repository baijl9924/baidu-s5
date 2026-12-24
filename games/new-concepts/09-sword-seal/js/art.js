/**
 * 《一指剑诀》v3 旗舰视觉渲染引擎（纯离屏烘焙与程序化国风剪纸/水墨矢量）
 * - 借鉴 G01《一刃回响》水墨竹林宝塔绯日纵深构图 + Show of Hands 软光晕贴图（零 shadowBlur 卡顿）
 * - 精细工笔折纸纸鹤、双尾傩面纸狐、雕花宫灯鬼、百面傩戏大妖、七星盘旋青锋剑阵、主画布水墨金丝灵手
 */

export const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const CN_NUM = ['壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌'];

// 预烘焙软光晕贴图（零每帧 shadowBlur，模拟真实自然柔光）
export function createGlowSprite(r, g, b) {
  const S = 128;
  const off = document.createElement('canvas');
  off.width = S;
  off.height = S;
  const c = off.getContext('2d');
  const grd = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let k = 0; k <= 12; k++) {
    const u = k / 12;
    const a = Math.exp(-u * u * 18) * 0.78 + Math.pow(1 - u, 3) * 0.24;
    grd.addColorStop(u, `rgba(${r},${g},${b},${a.toFixed(3)})`);
  }
  c.fillStyle = grd;
  c.fillRect(0, 0, S, S);
  return off;
}

// 离屏烘焙：古刹竹林 · 绯日/血月 · 远山宝塔 电影级全画布背景
export function bakeStageBackdrop(w, h, isNight = false) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const c = off.getContext('2d');

  // 1. 宣纸底色与大气透视
  const bg = c.createRadialGradient(w * 0.56, h * 0.28, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.88);
  if (!isNight) {
    bg.addColorStop(0, '#F7EFE0');
    bg.addColorStop(0.52, '#EADCC1');
    bg.addColorStop(1, '#D4BF98');
  } else {
    bg.addColorStop(0, '#442220');
    bg.addColorStop(0.48, '#261719');
    bg.addColorStop(1, '#130D0F');
  }
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // 2. 宣纸纤维与矿物细噪
  let seed = isNight ? 7711 : 2027;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  c.strokeStyle = isNight ? 'rgba(244, 214, 164, 0.04)' : 'rgba(116, 92, 60, 0.075)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 380; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const ang = rand() * Math.PI * 2;
    const len = 4 + rand() * 14;
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  }
  c.stroke();

  // 3. 绯红大日（日景）/ 子时血月（夜景）
  const sunX = w * 0.68;
  const sunY = h * 0.27;
  const sunR = Math.min(w, h) * 0.115;
  const sunHalo = c.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 2.4);
  if (!isNight) {
    sunHalo.addColorStop(0, 'rgba(208, 66, 48, 0.34)');
    sunHalo.addColorStop(0.5, 'rgba(208, 66, 48, 0.09)');
    sunHalo.addColorStop(1, 'rgba(208, 66, 48, 0)');
  } else {
    sunHalo.addColorStop(0, 'rgba(232, 74, 48, 0.45)');
    sunHalo.addColorStop(0.55, 'rgba(184, 43, 32, 0.14)');
    sunHalo.addColorStop(1, 'rgba(20, 10, 12, 0)');
  }
  c.fillStyle = sunHalo;
  c.fillRect(0, 0, w, h);

  const sunDisc = c.createRadialGradient(sunX - sunR * 0.15, sunY - sunR * 0.15, 2, sunX, sunY, sunR);
  if (!isNight) {
    sunDisc.addColorStop(0, 'rgba(226, 86, 60, 0.88)');
    sunDisc.addColorStop(0.85, 'rgba(196, 52, 38, 0.78)');
    sunDisc.addColorStop(1, 'rgba(196, 52, 38, 0)');
  } else {
    sunDisc.addColorStop(0, 'rgba(248, 206, 138, 0.92)');
    sunDisc.addColorStop(0.75, 'rgba(220, 82, 52, 0.85)');
    sunDisc.addColorStop(1, 'rgba(184, 43, 32, 0)');
  }
  c.fillStyle = sunDisc;
  c.beginPath();
  c.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  c.fill();

  // 4. 远山剪影 + 七层古刹宝塔（右侧远峰）
  const drawMountain = (baseY, amp, freq, phase, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) {
      const y = baseY - Math.sin(x * freq + phase) * amp - Math.cos(x * freq * 2.3 + phase) * (amp * 0.36);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  };

  drawMountain(h * 0.62, 42, 0.007, 1.2, isNight ? 'rgba(24, 15, 18, 0.52)' : 'rgba(92, 96, 88, 0.14)');

  // 七层古刹宝塔剪影
  const px = w * 0.77;
  const py = h * 0.56;
  c.save();
  c.fillStyle = isNight ? 'rgba(16, 10, 12, 0.72)' : 'rgba(68, 66, 58, 0.22)';
  c.beginPath();
  c.moveTo(px, py - 92);
  c.lineTo(px + 2, py - 74);
  c.lineTo(px - 2, py - 74);
  c.closePath();
  c.fill();
  for (let tier = 0; tier < 5; tier++) {
    const ty = py - 72 + tier * 15;
    const tw = 12 + tier * 4.5;
    // 飞檐
    c.beginPath();
    c.moveTo(px - tw - 6, ty + 3);
    c.quadraticCurveTo(px, ty - 5, px + tw + 6, ty + 3);
    c.lineTo(px + tw - 2, ty + 6);
    c.lineTo(px - tw + 2, ty + 6);
    c.closePath();
    c.fill();
    c.fillRect(px - tw * 0.62, ty + 6, tw * 1.24, 9);
  }
  c.restore();

  drawMountain(h * 0.72, 30, 0.011, 2.7, isNight ? 'rgba(16, 10, 12, 0.7)' : 'rgba(72, 74, 66, 0.16)');
  drawMountain(h * 0.82, 24, 0.015, 0.5, isNight ? 'rgba(11, 7, 9, 0.86)' : 'rgba(54, 48, 38, 0.16)');

  // 5. 纵深分层水墨翠竹林（左右两侧留白构图，中路留给剑诀与纸妖）
  const drawBambooStalk = (bx, bw, alpha, tilt) => {
    c.save();
    c.translate(bx, h);
    c.rotate(tilt);
    const col = isNight ? `rgba(14, 10, 11, ${alpha})` : `rgba(62, 68, 56, ${alpha})`;
    const jointCol = isNight ? `rgba(218, 152, 78, ${alpha * 0.35})` : `rgba(247, 239, 224, ${alpha * 0.6})`;
    c.fillStyle = col;
    c.fillRect(-bw * 0.5, -h * 1.08, bw, h * 1.08);
    // 竹节
    const segH = 68 + (bw * 6);
    for (let y = -segH; y > -h * 1.05; y -= segH) {
      c.fillStyle = col;
      c.fillRect(-bw * 0.68, y - 1.8, bw * 1.36, 3.6);
      c.fillStyle = jointCol;
      c.fillRect(-bw * 0.5, y + 1.8, bw, 1.2);
      // 稀疏水墨竹叶
      if (rand() > 0.36) {
        const dir = rand() > 0.5 ? 1 : -1;
        for (let k = 0; k < 3; k++) {
          const la = dir * (0.35 + k * 0.34);
          const ll = 22 + rand() * 26;
          c.save();
          c.translate(dir * bw * 0.4, y);
          c.rotate(la);
          c.fillStyle = col;
          c.beginPath();
          c.moveTo(0, 0);
          c.quadraticCurveTo(dir * ll * 0.5, -4, dir * ll, 2);
          c.quadraticCurveTo(dir * ll * 0.45, 5, 0, 0);
          c.fill();
          c.restore();
        }
      }
    }
    c.restore();
  };

  // 远景淡竹
  for (let i = 0; i < 9; i++) {
    const side = i % 2 === 0 ? rand() * 0.28 : 0.72 + rand() * 0.28;
    drawBambooStalk(w * side, 4 + rand() * 4, isNight ? 0.35 : 0.13, (rand() - 0.5) * 0.04);
  }
  // 中景竹影
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? rand() * 0.16 : 0.84 + rand() * 0.16;
    drawBambooStalk(w * side, 8 + rand() * 6, isNight ? 0.62 : 0.22, (rand() - 0.5) * 0.05);
  }

  // 6. 中段宣纸云雾呼吸带
  const mist = c.createLinearGradient(0, h * 0.42, 0, h * 0.76);
  if (!isNight) {
    mist.addColorStop(0, 'rgba(247, 239, 224, 0)');
    mist.addColorStop(0.5, 'rgba(247, 239, 224, 0.48)');
    mist.addColorStop(1, 'rgba(247, 239, 224, 0)');
  } else {
    mist.addColorStop(0, 'rgba(184, 43, 32, 0)');
    mist.addColorStop(0.5, 'rgba(168, 42, 30, 0.15)');
    mist.addColorStop(1, 'rgba(18, 12, 14, 0)');
  }
  c.fillStyle = mist;
  c.fillRect(0, h * 0.42, w, h * 0.34);

  // 7. 边缘古画暗晕
  const vig = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.36, w * 0.5, h * 0.5, Math.max(w, h) * 0.82);
  vig.addColorStop(0, 'rgba(30, 20, 12, 0)');
  vig.addColorStop(1, isNight ? 'rgba(6, 3, 4, 0.58)' : 'rgba(72, 52, 28, 0.24)');
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  return off;
}

// 精美工笔折纸朱砂纸鹤（增大体量 + 羽翼镂空 + 红纸飘带 + 折纸双面阴影）
export function drawPaperCrane(ctx, x, y, scale, phase, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  const flap = Math.sin(phase * 2.5) * 0.32;
  ctx.scale(scale * 1.25, scale * 1.25);

  // 纸艺投影
  ctx.save();
  ctx.translate(6, 10);
  ctx.fillStyle = 'rgba(30, 18, 10, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(38, -20 - flap * 26);
  ctx.lineTo(16, 14);
  ctx.lineTo(0, 26);
  ctx.lineTo(-16, 14);
  ctx.lineTo(-38, -20 - flap * 26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 曳尾双红绸纸带
  ctx.strokeStyle = 'rgba(198, 48, 34, 0.62)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-4, 18);
  ctx.quadraticCurveTo(-12, 30, -6 + Math.sin(phase * 3) * 7, 42);
  ctx.moveTo(4, 18);
  ctx.quadraticCurveTo(10, 30, 5 + Math.cos(phase * 3) * 7, 40);
  ctx.stroke();

  // 左翼（明亮朱砂面）
  ctx.fillStyle = hitFlash > 0 ? '#FFF7E0' : '#D93C2A';
  ctx.strokeStyle = '#6B130C';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(-38, -22 - flap * 26);
  ctx.lineTo(-28, -2 - flap * 10);
  ctx.lineTo(-34, 6 - flap * 8);
  ctx.lineTo(-14, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 右翼（暗红折面）
  ctx.fillStyle = hitFlash > 0 ? '#FFF7E0' : '#9E1E15';
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(38, -22 - flap * 26);
  ctx.lineTo(28, -2 - flap * 10);
  ctx.lineTo(34, 6 - flap * 8);
  ctx.lineTo(14, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 翼面剪纸镂空月牙花纹
  ctx.fillStyle = '#F7ECDA';
  ctx.beginPath();
  ctx.arc(-18, -6 - flap * 10, 3.2, 0, Math.PI * 2);
  ctx.arc(18, -6 - flap * 10, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 鹤身立体双折面
  ctx.fillStyle = hitFlash > 0 ? '#FFF7E0' : '#CA3021';
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(-11, 5);
  ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = hitFlash > 0 ? '#FFF7E0' : '#8C1710';
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(11, 5);
  ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 折纸金脊线 + 鹤目
  ctx.strokeStyle = 'rgba(250, 224, 152, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(0, 22);
  ctx.stroke();
  ctx.fillStyle = '#FFF5DF';
  ctx.beginPath();
  ctx.arc(0, -5, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1E1712';
  ctx.beginPath();
  ctx.arc(0, -5, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 傩戏妖面双尾纸狐（增大体量 + 象牙底面朱纹 + 摇曳双狐尾）
export function drawPaperFox(ctx, x, y, scale, phase, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase) * 0.1);
  ctx.scale(scale * 1.24, scale * 1.24);

  // 背后摇曳双纸尾
  for (let side = -1; side <= 1; side += 2) {
    const wag = Math.sin(phase * 2.4 + side) * 7;
    ctx.fillStyle = side < 0 ? '#C93524' : '#961C14';
    ctx.strokeStyle = '#58120B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 10, 14);
    ctx.quadraticCurveTo(side * 34, 8 + wag, side * 38, -14 + wag);
    ctx.quadraticCurveTo(side * 24, -4 + wag, side * 14, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 投影
  ctx.fillStyle = 'rgba(30, 18, 10, 0.24)';
  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.lineTo(28, -26);
  ctx.lineTo(31, 8);
  ctx.lineTo(5, 34);
  ctx.lineTo(-23, 8);
  ctx.closePath();
  ctx.fill();

  // 象牙白左/右双折狐面
  ctx.fillStyle = hitFlash > 0 ? '#FFFDF5' : '#FAF0DC';
  ctx.strokeStyle = '#4A1812';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(-9, -12);
  ctx.lineTo(-24, -32);
  ctx.lineTo(-28, 3);
  ctx.lineTo(0, 29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hitFlash > 0 ? '#FFFDF5' : '#E7D5B3';
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(9, -12);
  ctx.lineTo(24, -32);
  ctx.lineTo(28, 3);
  ctx.lineTo(0, 29);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 朱砂双耳尖与颊部戏妆红纹
  ctx.fillStyle = '#C83222';
  ctx.beginPath();
  ctx.moveTo(-22, -29); ctx.lineTo(-12, -16); ctx.lineTo(-22, -11); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, -29); ctx.lineTo(12, -16); ctx.lineTo(22, -11); ctx.closePath(); ctx.fill();

  // 额间火焰金印
  ctx.fillStyle = '#D99622';
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(6, -4); ctx.lineTo(0, 5); ctx.lineTo(-6, -4); ctx.closePath(); ctx.fill();

  // 朱砂妖眼
  ctx.strokeStyle = '#B82B20';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-19, 0); ctx.quadraticCurveTo(-11, -6, -5, 2);
  ctx.moveTo(19, 0); ctx.quadraticCurveTo(11, -6, 5, 2);
  ctx.stroke();

  // 嘴角戏谑红点
  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(0, 16, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 玄墨雕花六角宫灯鬼（含流苏、蓄力红光预警与裂壳态）
export function drawInkLantern(ctx, x, y, scale, phase, hp, hitFlash, chargeRatio = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 0.9) * 0.08);
  ctx.scale(scale * 1.22, scale * 1.22);

  // 底部朱砂流苏穗
  const sw = Math.sin(phase * 2.2) * 5;
  ctx.strokeStyle = '#B82B20';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 32); ctx.quadraticCurveTo(sw, 44, sw * 1.2, 54);
  ctx.moveTo(-4, 34); ctx.lineTo(-6 + sw, 49);
  ctx.moveTo(4, 34); ctx.lineTo(6 + sw, 49);
  ctx.stroke();

  // 投影
  ctx.fillStyle = 'rgba(20, 12, 8, 0.28)';
  ctx.beginPath();
  ctx.moveTo(6, -26); ctx.lineTo(31, -12); ctx.lineTo(31, 18); ctx.lineTo(6, 36); ctx.lineTo(-19, 18); ctx.lineTo(-19, -12);
  ctx.closePath();
  ctx.fill();

  // 蓄力吐弹红光外圈
  if (chargeRatio > 0.35) {
    ctx.strokeStyle = `rgba(235, 68, 40, ${chargeRatio * 0.85})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34 + (1 - chargeRatio) * 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 六角宫灯主体
  ctx.fillStyle = hitFlash > 0 ? '#FFF7E0' : '#241E1C';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(26, -16);
  ctx.lineTo(26, 16);
  ctx.lineTo(0, 32);
  ctx.lineTo(-26, 16);
  ctx.lineTo(-26, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 内雕花木骨
  ctx.strokeStyle = 'rgba(216, 163, 52, 0.45)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-11, -24); ctx.lineTo(-11, 24);
  ctx.moveTo(11, -24); ctx.lineTo(11, 24);
  ctx.stroke();

  // 铜顶铜底
  ctx.fillStyle = '#9C6D1E';
  ctx.fillRect(-14, -36, 28, 6);
  ctx.fillRect(-12, 30, 24, 5);

  // 幽焰妖瞳核心
  ctx.fillStyle = hp === 1 || chargeRatio > 0.6 ? '#FF5232' : '#F2C14B';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1E1712';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.2, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hp === 1) {
    ctx.strokeStyle = '#FAF0DC';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-18, -12); ctx.lineTo(-4, -2); ctx.lineTo(12, -11);
    ctx.moveTo(-4, -2); ctx.lineTo(16, 14);
    ctx.stroke();
  }
  ctx.restore();
}

// 道家灵符（福 / 雷 / 霜）
export function drawTalisman(ctx, x, y, scale, phase, kind, glowSprite) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 1.1) * 0.09);
  ctx.scale(scale * 1.18, scale * 1.18);

  const isBlessing = kind === 'blessing';
  const isThunder = kind === 'thunder';
  const fill = isBlessing ? '#FCF7E8' : (isThunder ? '#FCE29B' : '#DCF7F1');
  const stroke = isBlessing ? '#2B6E64' : (isThunder ? '#B82B20' : '#1E6E66');
  const char = isBlessing ? '福' : (isThunder ? '雷' : '霜');

  if (glowSprite) {
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glowSprite, -48, -48, 96, 96);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = 'rgba(28, 18, 10, 0.22)';
  ctx.fillRect(-15, -24, 38, 58);

  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.fillRect(-19, -29, 38, 58);
  ctx.strokeRect(-19, -29, 38, 58);

  // 道符头部三清折纹与底部敕纹
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-13, -23); ctx.lineTo(13, -23);
  ctx.moveTo(-10, -19); ctx.lineTo(10, -19);
  ctx.moveTo(-11, 22); ctx.lineTo(0, 16); ctx.lineTo(11, 22);
  ctx.stroke();

  ctx.fillStyle = stroke;
  ctx.font = 'bold 23px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 0, 0);
  ctx.restore();
}

// 古刹百面傩戏纸傀大妖（大面具 + 悬浮双折纸巨爪 + 三枚鎏金朱砂卦眼 + 血条）
export function drawBossPuppet(ctx, e, glowGold, glowRed) {
  const scale = 0.48 + e.z * 0.78;
  ctx.save();
  ctx.translate(e.x, e.y);

  // 背后绯红妖气光晕
  if (glowRed) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(glowRed, -120 * scale, -120 * scale, 240 * scale, 240 * scale);
    ctx.restore();
  }

  // 左右悬浮折纸巨爪
  for (let side = -1; side <= 1; side += 2) {
    const cx = side * (66 + Math.sin(e.phase * 1.4 + side) * 8) * scale;
    const cy = (24 + Math.cos(e.phase * 1.8) * 10) * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.rotate(side * (0.2 + Math.sin(e.phase * 1.6) * 0.14));
    ctx.fillStyle = '#2B201C';
    ctx.strokeStyle = '#D8A334';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(side * 22, -6);
    ctx.lineTo(side * 26, 22);
    ctx.lineTo(side * 12, 12);
    ctx.lineTo(side * 6, 28);
    ctx.lineTo(-side * 8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.scale(scale, scale);

  // 冠冕金钗折冠
  ctx.fillStyle = '#B82B20';
  ctx.strokeStyle = '#F0C24B';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-30, -42); ctx.lineTo(-18, -72); ctx.lineTo(0, -54); ctx.lineTo(18, -72); ctx.lineTo(30, -42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 双面立雕傩面
  ctx.fillStyle = e.hitFlash > 0 ? '#FFF7E0' : '#30231F';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -56); ctx.lineTo(-46, -22); ctx.lineTo(-38, 38); ctx.lineTo(0, 56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = e.hitFlash > 0 ? '#FFF7E0' : '#1B1312';
  ctx.beginPath();
  ctx.moveTo(0, -56); ctx.lineTo(46, -22); ctx.lineTo(38, 38); ctx.lineTo(0, 56);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 朱砂怒眉与金睛
  ctx.strokeStyle = '#D63826';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-28, -14); ctx.lineTo(-8, -3);
  ctx.moveTo(28, -14); ctx.lineTo(8, -3);
  ctx.moveTo(-16, 22); ctx.quadraticCurveTo(0, 32, 16, 22);
  ctx.stroke();

  ctx.fillStyle = '#FCE18D';
  ctx.beginPath();
  ctx.arc(-18, -3, 7, 0, Math.PI * 2);
  ctx.arc(18, -3, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(-18, -3, 3, 0, Math.PI * 2);
  ctx.arc(18, -3, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();

  // 环绕三枚朱砂符眼（弱点）
  const orbitR = 64 * scale;
  for (let i = 0; i < e.nodes.length; i++) {
    const node = e.nodes[i];
    if (!node.alive) continue;
    const nx = e.x + Math.cos(node.ang) * orbitR;
    const ny = e.y + Math.sin(node.ang) * orbitR;
    ctx.save();
    ctx.translate(nx, ny);
    if (glowGold) {
      ctx.globalAlpha = 0.65;
      ctx.drawImage(glowGold, -32 * scale, -32 * scale, 64 * scale, 64 * scale);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#B82B20';
    ctx.strokeStyle = '#FCE18D';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, node.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF5DF';
    ctx.font = `bold ${Math.round(14 * scale)}px "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('破', 0, 1);
    ctx.restore();
  }

  // Boss 顶部简洁血条卷
  const bw = 126;
  const bx = e.x - bw * 0.5;
  const by = e.y - 82 * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 14, 12, 0.78)';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 1.4;
  ctx.fillRect(bx, by, bw, 8);
  ctx.strokeRect(bx, by, bw, 8);
  ctx.fillStyle = '#D93B29';
  ctx.fillRect(bx + 1.5, by + 1.5, (bw - 3) * (e.hp / e.maxHp), 5);
  ctx.restore();
}

// 墨煞火球（可弹反红黑魔球 / 弹反后化作鎏金破煞神球）
export function drawFireball(ctx, fb, glowGold, glowRed) {
  const s = 0.5 + Math.max(0.2, fb.z) * 1.05;
  ctx.save();
  ctx.translate(fb.x, fb.y);
  ctx.scale(s, s);
  const pulse = 1 + Math.sin(fb.phase) * 0.1;

  const sp = fb.reflected ? glowGold : glowRed;
  if (sp) {
    ctx.globalAlpha = 0.78;
    ctx.drawImage(sp, -44 * pulse, -44 * pulse, 88 * pulse, 88 * pulse);
    ctx.globalAlpha = 1;
  }

  if (fb.reflected) {
    ctx.fillStyle = '#FFF6D8';
    ctx.strokeStyle = '#2B6E64';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2B6E64';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('反', 0, 1);
  } else {
    ctx.fillStyle = '#1E1515';
    ctx.strokeStyle = '#FF5E3A';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FF7348';
    ctx.font = 'bold 13px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('煞', 0, 1);
  }
  ctx.restore();
}

// 精雕古青锋飞剑（剑身流光 + 金脊 + 剑穗）
export function drawFlyingSword(ctx, x, y, angle, scale = 1, golden = false, glowSprite = null) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (glowSprite) {
    ctx.globalAlpha = 0.45;
    ctx.drawImage(glowSprite, -30, -24, 72, 48);
    ctx.globalAlpha = 1;
  }

  // 剑穗红丝
  ctx.strokeStyle = '#C83222';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.quadraticCurveTo(-44, 4, -52, -2);
  ctx.stroke();

  // 剑身
  ctx.fillStyle = golden ? '#FFF3C4' : '#EEF6F3';
  ctx.strokeStyle = golden ? '#A66D12' : '#245B52';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.lineTo(-14, -5.8);
  ctx.lineTo(-19, 0);
  ctx.lineTo(-14, 5.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 剑脊金线
  ctx.strokeStyle = golden ? '#E09B1E' : '#4DA596';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-13, 0);
  ctx.lineTo(31, 0);
  ctx.stroke();

  // 鎏金云纹护手与乌木剑柄
  ctx.fillStyle = '#C48A24';
  ctx.fillRect(-20, -10, 4.5, 20);
  ctx.fillStyle = '#2E2118';
  ctx.fillRect(-33, -2.6, 13, 5.2);
  ctx.fillStyle = '#C83222';
  ctx.beginPath();
  ctx.arc(-34, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 主舞台「青金水墨灵手」叠层（让摄像头手势直接在游戏世界施法，零割裂感）
export function drawSpiritHand(ctx, pts, swordSeal, tension, nightBlend, glowJade, glowGold) {
  if (!pts || pts.length !== 21) return;
  ctx.save();
  ctx.globalAlpha = nightBlend > 0.5 ? 0.52 : 0.42;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外层淡金/青灵气轮廓
  ctx.strokeStyle = swordSeal ? '#E8B33C' : '#3C9E8E';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  for (let i = 0; i < HAND_BONES.length; i++) {
    const [a, b] = HAND_BONES[i];
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
  }
  ctx.stroke();

  // 内层精瘦水墨骨线
  ctx.strokeStyle = nightBlend > 0.5 ? '#FAF0DC' : '#1E1712';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 拇指-食指蓄力灵丝（扣指时紧绷发红光）
  if (tension > 0.12) {
    ctx.globalAlpha = Math.min(0.9, tension * 0.95);
    ctx.strokeStyle = tension > 0.6 ? '#E83A28' : '#F0C24B';
    ctx.lineWidth = 2 + tension * 2.5;
    ctx.beginPath();
    ctx.moveTo(pts[4].x, pts[4].y);
    ctx.lineTo(pts[8].x, pts[8].y);
    ctx.stroke();
  }

  // 指尖剑气微光
  const tip = pts[8];
  const sp = swordSeal ? glowGold : glowJade;
  if (sp) {
    ctx.globalAlpha = 0.65;
    ctx.drawImage(sp, tip.x - 28, tip.y - 28, 56, 56);
  }
  ctx.restore();
}

// 点卯锁敌红金灵丝与朱砂数字锁印（Rez / 铁甲飞龙式连锁视觉高潮）
export function drawLockChain(ctx, lockQueue, aimX, aimY, elapsedTime, glowGold) {
  if (!lockQueue || lockQueue.length === 0) return;
  ctx.save();

  // 1. 串联红金灵丝
  ctx.strokeStyle = 'rgba(200, 44, 30, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -elapsedTime * 48;
  ctx.beginPath();
  ctx.moveTo(aimX, aimY);
  for (let i = 0; i < lockQueue.length; i++) {
    const t = lockQueue[i];
    ctx.lineTo(t.x, t.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // 2. 每个锁敌目标上的旋转朱砂八卦锁印与汉字序数
  for (let i = 0; i < lockQueue.length; i++) {
    const t = lockQueue[i];
    ctx.save();
    ctx.translate(t.x, t.y);
    if (glowGold) {
      ctx.globalAlpha = 0.52;
      ctx.drawImage(glowGold, -42, -42, 84, 84);
      ctx.globalAlpha = 1;
    }
    ctx.rotate(elapsedTime * 2.6 + i);
    ctx.strokeStyle = '#C83222';
    ctx.lineWidth = 2.4;
    for (let k = 0; k < 4; k++) {
      const a0 = k * (Math.PI * 0.5) + 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, 28, a0, a0 + 0.85);
      ctx.stroke();
    }
    ctx.rotate(-(elapsedTime * 2.6 + i));

    // 右上角朱砂序数小方印（壹/贰/叁...）
    ctx.fillStyle = '#B82B20';
    ctx.strokeStyle = '#FCE18D';
    ctx.lineWidth = 1.4;
    ctx.fillRect(14, -30, 20, 20);
    ctx.strokeRect(14, -30, 20, 20);
    ctx.fillStyle = '#FFF6E2';
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(CN_NUM[i] || String(i + 1), 24, -19);
    ctx.restore();
  }
  ctx.restore();
}

// 环绕准星的「七星盘旋剑阵」（锁定目标越多，环绕飞剑越多，从 1 柄分化到 7 柄！）
export function drawSwordFormation(ctx, aim, lockCount, ultReady, slowMo, elapsedTime, nightBlend, glowJade, glowGold) {
  const x = aim.x;
  const y = aim.y;
  const r = aim.swordSealBonus || lockCount > 0 ? 23 : 19;
  const rot = elapsedTime * (lockCount > 0 ? 3.2 : 1.3);

  // 准星外卦环
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = lockCount > 0 || aim.swordSealBonus ? '#F0C24B' : (nightBlend > 0.5 ? '#7CE0CD' : '#2B6E64');
  ctx.lineWidth = lockCount > 0 ? 2.6 : 2;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI * 0.5) + 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a0 + 0.92);
    ctx.stroke();
  }
  ctx.restore();

  // 实时扣指张力收缩环
  if (aim.tension > 0.08) {
    const tr = Math.max(5, r * (1 - aim.tension * 0.68));
    ctx.save();
    ctx.strokeStyle = aim.tension > 0.62 ? '#E83A28' : '#E8B33C';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, tr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // 盘旋飞剑数：基础 1 柄（剑指合一 2 柄），每锁 1 敌多召 1 柄，最高七星剑阵！
  const swordCount = Math.min(7, Math.max(aim.swordSealBonus ? 2 : 1, lockCount + 1));
  const golden = aim.swordSealBonus || ultReady || slowMo || lockCount >= 3;
  const sp = golden ? glowGold : glowJade;

  if (swordCount === 1) {
    const sx = x + 36 + aim.recoil * 12;
    const sy = y + 48 + aim.recoil * 18;
    const ang = Math.atan2(y - sy, x - sx);
    drawFlyingSword(ctx, sx, sy, ang, 0.95, golden, sp);
  } else {
    const orbitR = 46 + aim.recoil * 12;
    for (let i = 0; i < swordCount; i++) {
      const a = elapsedTime * 2.8 + (i * Math.PI * 2) / swordCount;
      const sx = x + Math.cos(a) * orbitR;
      const sy = y + Math.sin(a) * orbitR;
      const tangent = a + Math.PI * 0.5;
      drawFlyingSword(ctx, sx, sy, tangent, 0.78, golden, sp);
    }
  }
}

// 首屏水墨双环剑阵图腾（对标 G01《一刃回响》视觉锚点）
export function drawTitleEmblem(ctx, cx, cy, elapsedTime, glowGold, glowJade) {
  ctx.save();
  ctx.translate(cx, cy);

  // 柔和金晕
  if (glowGold) {
    ctx.globalAlpha = 0.42;
    ctx.drawImage(glowGold, -108, -108, 216, 216);
    ctx.globalAlpha = 1;
  }

  // 外墨笔刷圆环
  ctx.save();
  ctx.rotate(elapsedTime * 0.25);
  ctx.strokeStyle = 'rgba(34, 26, 20, 0.78)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 68, 0.2, Math.PI * 1.48);
  ctx.stroke();

  // 朱砂反弧
  ctx.strokeStyle = 'rgba(184, 43, 32, 0.85)';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.arc(0, 0, 72, Math.PI * 1.56, Math.PI * 2.1);
  ctx.stroke();

  // 内鎏金细环
  ctx.strokeStyle = 'rgba(208, 150, 38, 0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0.6, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();

  // 三柄青锋环绕旋转
  for (let i = 0; i < 3; i++) {
    const a = elapsedTime * 1.2 + (i * Math.PI * 2) / 3;
    drawFlyingSword(ctx, Math.cos(a) * 44, Math.sin(a) * 44, a + Math.PI * 0.5, 0.72, i === 0, i === 0 ? glowGold : glowJade);
  }

  // 中央剑指剪影徽记
  ctx.fillStyle = '#1E1712';
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E8B33C';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#FCE6A4';
  ctx.font = 'bold 20px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('剑', 0, 1);

  ctx.restore();
}

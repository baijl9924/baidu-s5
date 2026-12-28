/**
 * 《一指剑诀：青冥御剑》v7 Round 1 AAA 厚涂原画 + 预烘焙零过绘特效 + 七星化龙光链引擎
 * - 100% 纯离线载入 8 张高精国风仙侠厚涂原画与透明角色精灵
 * - 预烘焙高 DPR 离屏精灵（青莲破云、青莲剑盾、玄铁金钟罩、魔弹核心、粒子星花），彻底消除每帧 36+ 渐变分配卡顿
 * - 叁境氛围层（壹境青冥晓云 / 贰境赤霞鬼鼎残阳 / 叁境紫霄天劫）、1.32x 太古魔尊与像素级同步劫眼坐标、全屏无接缝万剑天门
 */

export const HAND_BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// 太古魔尊统一几何常量与共享坐标求解器（确保渲染劫眼与碰撞判定像素级 100% 同步！）
export const BOSS_VISUAL_SCALE_MULT = 1.32;

export function getBossBaseScale(z) {
  return 0.55 + 0.68 * z;
}

export function getBossVisualScale(boss) {
  return getBossBaseScale(boss.z) * BOSS_VISUAL_SCALE_MULT;
}

export function getBossOrbitRadius(z) {
  return 72 * BOSS_VISUAL_SCALE_MULT * getBossBaseScale(z);
}

export function getBossNodeGeometry(boss, nodeIdx) {
  const baseScale = getBossBaseScale(boss.z);
  const visualScale = baseScale * BOSS_VISUAL_SCALE_MULT;
  const orbitR = 72 * visualScale;
  const node = boss.nodes[nodeIdx];
  return {
    x: boss.x + Math.cos(node.ang) * orbitR,
    y: boss.y + Math.sin(node.ang) * orbitR,
    r: node.r * visualScale * 0.92,
    orbitR,
    visualScale,
  };
}

// 太古魔尊二阶「紫霄破劫阵」左右护阵魔符共享坐标求解器（视觉与碰撞 100% 像素级同步！）
export function getBossSealGeometry(boss, sealIdx) {
  const visualScale = getBossVisualScale(boss);
  const seal = boss.ritual && boss.ritual.seals[sealIdx];
  const side = sealIdx === 0 ? -1 : 1;
  const bobY = Math.sin((boss.phase || 0) * 2.2 + sealIdx * Math.PI) * 22;
  const swayX = Math.cos((boss.phase || 0) * 1.6 + sealIdx * Math.PI) * 10;
  const spread = Math.min(132, 98 * visualScale);
  const x = Math.max(44, Math.min(346, boss.x + side * spread + swayX));
  const y = Math.max(158, Math.min(460, boss.y + 8 + bobY));
  return {
    x,
    y,
    r: (seal ? seal.r : 25) * Math.max(0.9, visualScale * 0.88),
    visualScale,
  };
}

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

// ===== 一次性预烘焙高频离屏精灵图集（彻底根治 5x 掉帧尖峰！） =====
let vfxSprites = null;

function makeOffscreen(w, h) {
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  return off;
}

function bakeLotusBurstRing(golden, isInner) {
  const S = 256;
  const R = 118;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.5);

  if (!isInner) {
    // 外层 8 瓣渐变珠光莲瓣
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * Math.PI) / 4);
      const pg = c.createLinearGradient(0, -R * 0.12, 0, -R);
      if (golden) {
        pg.addColorStop(0, 'rgba(255, 250, 224, 0.82)');
        pg.addColorStop(0.55, 'rgba(246, 200, 94, 0.50)');
        pg.addColorStop(1, 'rgba(246, 200, 94, 0)');
      } else {
        pg.addColorStop(0, 'rgba(232, 255, 252, 0.82)');
        pg.addColorStop(0.55, 'rgba(94, 240, 218, 0.50)');
        pg.addColorStop(1, 'rgba(42, 168, 152, 0)');
      }
      c.fillStyle = pg;
      c.beginPath();
      c.moveTo(0, -R * 0.10);
      c.quadraticCurveTo(R * 0.30, -R * 0.56, 0, -R);
      c.quadraticCurveTo(-R * 0.30, -R * 0.56, 0, -R * 0.10);
      c.fill();
      c.restore();
    }
    // 柔光外环
    c.strokeStyle = golden ? 'rgba(255, 240, 184, 0.82)' : 'rgba(140, 249, 232, 0.82)';
    c.lineWidth = 3.2;
    c.beginPath();
    c.arc(0, 0, R * 0.94, 0, Math.PI * 2);
    c.stroke();
  } else {
    // 内层 8 瓣流金花心瓣
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * Math.PI) / 4);
      const ig = c.createLinearGradient(0, -R * 0.08, 0, -R * 0.68);
      ig.addColorStop(0, 'rgba(255, 255, 244, 0.92)');
      ig.addColorStop(0.6, 'rgba(255, 232, 156, 0.42)');
      ig.addColorStop(1, 'rgba(255, 232, 156, 0)');
      c.fillStyle = ig;
      c.beginPath();
      c.moveTo(0, -R * 0.08);
      c.quadraticCurveTo(R * 0.20, -R * 0.38, 0, -R * 0.68);
      c.quadraticCurveTo(-R * 0.20, -R * 0.38, 0, -R * 0.08);
      c.fill();
      c.restore();
    }
  }
  return off;
}

function bakeLotusShieldMandala(isInner) {
  const S = 256;
  const R = 114;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.5);

  if (!isInner) {
    // 外层 12 瓣流光碧玉莲瓣
    for (let i = 0; i < 12; i++) {
      c.save();
      c.rotate((i * Math.PI) / 6);
      const pg = c.createLinearGradient(0, -R * 0.22, 0, -R * 0.98);
      pg.addColorStop(0, 'rgba(218, 255, 248, 0.58)');
      pg.addColorStop(0.65, 'rgba(74, 232, 210, 0.34)');
      pg.addColorStop(1, 'rgba(255, 242, 190, 0.62)');
      c.fillStyle = pg;
      c.strokeStyle = 'rgba(182, 255, 245, 0.52)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, -R * 0.22);
      c.quadraticCurveTo(R * 0.22, -R * 0.64, 0, -R * 0.98);
      c.quadraticCurveTo(-R * 0.22, -R * 0.64, 0, -R * 0.22);
      c.fill();
      c.stroke();
      c.restore();
    }
    c.strokeStyle = 'rgba(255, 240, 184, 0.82)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, R * 0.96, 0, Math.PI * 2);
    c.stroke();
  } else {
    // 内层 8 瓣逆旋鎏金莲心 + 八卦内环
    for (let i = 0; i < 8; i++) {
      c.save();
      c.rotate((i * Math.PI) / 4);
      const ig = c.createLinearGradient(0, -R * 0.10, 0, -R * 0.60);
      ig.addColorStop(0, 'rgba(255, 252, 234, 0.85)');
      ig.addColorStop(1, 'rgba(230, 190, 104, 0.18)');
      c.fillStyle = ig;
      c.beginPath();
      c.moveTo(0, -R * 0.10);
      c.quadraticCurveTo(R * 0.16, -R * 0.35, 0, -R * 0.60);
      c.quadraticCurveTo(-R * 0.16, -R * 0.35, 0, -R * 0.10);
      c.fill();
      c.restore();
    }
    c.strokeStyle = 'rgba(140, 249, 232, 0.78)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.arc(0, 0, R * 0.64, 0, Math.PI * 2);
    c.stroke();
  }
  return off;
}

function bakeHexArmorSprite(size, radius, isBoss) {
  const off = makeOffscreen(size, size);
  const c = off.getContext('2d');
  c.translate(size * 0.5, size * 0.5);
  const grd = c.createRadialGradient(0, 0, radius * 0.28, 0, 0, radius);
  grd.addColorStop(0, 'rgba(255, 224, 130, 0.04)');
  grd.addColorStop(0.75, isBoss ? 'rgba(240, 188, 86, 0.26)' : 'rgba(230, 182, 82, 0.24)');
  grd.addColorStop(1, isBoss ? 'rgba(255, 240, 176, 0.68)' : 'rgba(255, 240, 176, 0.60)');
  c.fillStyle = grd;
  c.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const hx = Math.cos(a) * radius;
    const hy = Math.sin(a) * radius;
    if (k === 0) c.moveTo(hx, hy);
    else c.lineTo(hx, hy);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = '#FFE488';
  c.lineWidth = isBoss ? 3.2 : 2.8;
  c.stroke();
  return off;
}

function bakeLotusRuneSprite() {
  const S = 96;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.5);
  for (let i = 0; i < 8; i++) {
    c.save();
    c.rotate((i * Math.PI) / 4);
    const pg = c.createRadialGradient(0, -14, 1, 0, -14, 14);
    pg.addColorStop(0, '#FFFFFF');
    pg.addColorStop(0.55, i % 2 === 0 ? '#7BF7EC' : '#FFF0B8');
    pg.addColorStop(1, 'rgba(94, 240, 218, 0.15)');
    c.fillStyle = pg;
    c.beginPath();
    c.moveTo(0, -3);
    c.quadraticCurveTo(10, -15, 0, -27);
    c.quadraticCurveTo(-10, -15, 0, -3);
    c.fill();
    c.restore();
  }
  c.fillStyle = '#FFFFFF';
  c.beginPath();
  c.arc(0, 0, 6.5, 0, Math.PI * 2);
  c.fill();
  return off;
}

function bakeParticleSprite(color, shape) {
  const S = 48;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.5);
  c.fillStyle = color;
  if (shape === 'star') {
    c.beginPath();
    c.moveTo(-20, 0); c.lineTo(0, -6);
    c.lineTo(20, 0); c.lineTo(0, 6);
    c.closePath();
    c.fill();
    c.globalAlpha = 0.72;
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.moveTo(-10, 0); c.lineTo(0, -2.8);
    c.lineTo(10, 0); c.lineTo(0, 2.8);
    c.closePath();
    c.fill();
  } else {
    c.beginPath();
    c.ellipse(0, 0, 14, 6.5, 0, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 0.55;
    c.fillStyle = '#FFFFFF';
    c.beginPath();
    c.ellipse(-2, -1, 7, 2.8, 0, 0, Math.PI * 2);
    c.fill();
  }
  return off;
}

function bakeOrbCore(kind) {
  const S = 64;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.5);
  if (kind === 'super') {
    const cg = c.createRadialGradient(-3, -3, 2, 0, 0, 20);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.5, '#FFF0A8');
    cg.addColorStop(1, '#D9921A');
    c.fillStyle = cg;
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 2.8;
    c.beginPath();
    c.arc(0, 0, 18, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#3E1C04';
    c.font = 'bold 14px "Songti SC", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('逆', 0, 1);
  } else if (kind === 'reflected') {
    const cg = c.createRadialGradient(-3, -3, 2, 0, 0, 16);
    cg.addColorStop(0, '#FFFFFF');
    cg.addColorStop(0.55, '#7BF7EC');
    cg.addColorStop(1, '#1A7D76');
    c.fillStyle = cg;
    c.strokeStyle = '#FFF5D0';
    c.lineWidth = 2.2;
    c.beginPath();
    c.arc(0, 0, 15, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#093436';
    c.font = 'bold 13px "Songti SC", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('反', 0, 1);
  } else if (kind === 'fox') {
    const fg = c.createRadialGradient(-2, -2, 2, 0, 0, 16);
    fg.addColorStop(0, '#FFE8FF');
    fg.addColorStop(0.5, '#C46BFF');
    fg.addColorStop(1, '#310C4E');
    c.fillStyle = fg;
    c.strokeStyle = '#F2C2FF';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, -18); c.lineTo(14, 0); c.lineTo(0, 18); c.lineTo(-14, 0);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#FFFFFF';
    c.font = 'bold 12px "Songti SC", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('妖', 0, 1);
  } else {
    const og = c.createRadialGradient(-3, -3, 2, 0, 0, 18);
    og.addColorStop(0, '#FFD4DC');
    og.addColorStop(0.45, '#E23B60');
    og.addColorStop(1, '#2D0A26');
    c.fillStyle = og;
    c.strokeStyle = '#FF94A8';
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, 17, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#FFF0F4';
    c.font = 'bold 13px "Songti SC", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('煞', 0, 1);
  }
  return off;
}

// 预烘焙高精「聚魂鬼灯」青铜朱青灯笼精灵（幽蓝鬼火芯 + 青铜飞檐 + 朱金招魂符穗）
function bakeGhostLanternSprite() {
  const W = 160;
  const H = 192;
  const off = makeOffscreen(W, H);
  const c = off.getContext('2d');
  c.translate(W * 0.5, H * 0.46);

  // 1. 顶部古铜吊环与垂杆
  c.strokeStyle = '#E6BE68';
  c.lineWidth = 3.2;
  c.beginPath();
  c.arc(0, -68, 9, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = '#6A5838';
  c.lineWidth = 3.6;
  c.beginPath();
  c.moveTo(0, -59);
  c.lineTo(0, -46);
  c.stroke();

  // 2. 六角灯身底层朱红幽青内发光纸罩
  const bodyGrad = c.createRadialGradient(0, -2, 6, 0, 2, 46);
  bodyGrad.addColorStop(0, '#FFFFFF');
  bodyGrad.addColorStop(0.28, '#8EFDF0');
  bodyGrad.addColorStop(0.58, '#28B8A8');
  bodyGrad.addColorStop(0.84, '#B92B3E');
  bodyGrad.addColorStop(1, '#4C1020');
  c.fillStyle = bodyGrad;
  c.beginPath();
  c.moveTo(-26, -34);
  c.lineTo(26, -34);
  c.lineTo(38, -4);
  c.lineTo(28, 30);
  c.lineTo(-28, 30);
  c.lineTo(-38, -4);
  c.closePath();
  c.fill();

  // 两侧朱漆透光格栅面
  c.fillStyle = 'rgba(218, 52, 72, 0.48)';
  c.beginPath();
  c.moveTo(-26, -34);
  c.lineTo(-14, -34);
  c.lineTo(-20, -4);
  c.lineTo(-15, 30);
  c.lineTo(-28, 30);
  c.lineTo(-38, -4);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(26, -34);
  c.lineTo(14, -34);
  c.lineTo(20, -4);
  c.lineTo(15, 30);
  c.lineTo(28, 30);
  c.lineTo(38, -4);
  c.closePath();
  c.fill();

  // 3. 内部幽冥鬼火芯（摇曳青白灵焰）
  const flameGrad = c.createRadialGradient(0, 0, 2, 0, -4, 24);
  flameGrad.addColorStop(0, '#FFFFFF');
  flameGrad.addColorStop(0.45, '#72FCEB');
  flameGrad.addColorStop(1, 'rgba(66, 232, 214, 0)');
  c.fillStyle = flameGrad;
  c.beginPath();
  c.moveTo(0, -24);
  c.quadraticCurveTo(18, -6, 12, 14);
  c.quadraticCurveTo(0, 22, -12, 14);
  c.quadraticCurveTo(-18, -6, 0, -24);
  c.closePath();
  c.fill();

  // 4. 古铜金边灯骨
  c.strokeStyle = '#1B2D36';
  c.lineWidth = 4.2;
  c.beginPath();
  c.moveTo(-26, -34);
  c.lineTo(26, -34);
  c.lineTo(38, -4);
  c.lineTo(28, 30);
  c.lineTo(-28, 30);
  c.lineTo(-38, -4);
  c.closePath();
  c.stroke();

  c.strokeStyle = '#E6BE68';
  c.lineWidth = 2.0;
  c.stroke();
  c.beginPath();
  c.moveTo(-14, -34); c.lineTo(-20, -4); c.lineTo(-15, 30);
  c.moveTo(14, -34); c.lineTo(20, -4); c.lineTo(15, 30);
  c.stroke();

  // 5. 青铜翘角飞檐灯盖（金饰勾边）
  const capGrad = c.createLinearGradient(0, -52, 0, -32);
  capGrad.addColorStop(0, '#44686C');
  capGrad.addColorStop(0.55, '#1B363C');
  capGrad.addColorStop(1, '#10222A');
  c.fillStyle = capGrad;
  c.beginPath();
  c.moveTo(0, -52);
  c.quadraticCurveTo(22, -44, 46, -38);
  c.quadraticCurveTo(36, -31, 28, -33);
  c.lineTo(-28, -33);
  c.quadraticCurveTo(-36, -31, -46, -38);
  c.quadraticCurveTo(-22, -44, 0, -52);
  c.closePath();
  c.fill();
  c.strokeStyle = '#FFE488';
  c.lineWidth = 2.0;
  c.stroke();

  // 6. 青铜底座与双耳挂饰
  c.fillStyle = '#172E36';
  c.strokeStyle = '#E6BE68';
  c.lineWidth = 2.0;
  c.beginPath();
  c.moveTo(-32, 30);
  c.lineTo(32, 30);
  c.lineTo(22, 40);
  c.lineTo(-22, 40);
  c.closePath();
  c.fill();
  c.stroke();

  // 7. 底部招魂朱金符箓与流苏穗
  c.fillStyle = '#B82538';
  c.strokeStyle = '#FFE488';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(-10, 42);
  c.lineTo(10, 42);
  c.lineTo(8, 78);
  c.lineTo(0, 71);
  c.lineTo(-8, 78);
  c.closePath();
  c.fill();
  c.stroke();

  // 两侧垂穗丝线
  c.strokeStyle = '#FF6E7E';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(-16, 40); c.quadraticCurveTo(-20, 56, -15, 70);
  c.moveTo(16, 40); c.quadraticCurveTo(20, 56, 15, 70);
  c.stroke();
  c.fillStyle = '#FFE488';
  c.beginPath();
  c.arc(0, 42, 4.2, 0, Math.PI * 2);
  c.fill();

  // 灯心朱金「魂」字印
  c.fillStyle = 'rgba(10, 28, 34, 0.82)';
  c.beginPath();
  c.arc(0, -2, 13.5, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#7BF7EC';
  c.lineWidth = 1.6;
  c.stroke();
  c.fillStyle = '#FFF6D4';
  c.font = 'bold 15px "Songti SC", "Noto Serif SC", serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('魂', 0, -1);

  return off;
}

// 预烘焙「九尾幻影妖后」璀璨九尾光扇 + 绯红流纱环（与普通妖狐/冰紫幻影彻底区分！）
function bakeQueenFanSprite() {
  const S = 280;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.54);

  // 1. 璀璨九尾光扇（九条对称赤金光翎羽扇）
  for (let i = 0; i < 9; i++) {
    const spread = ((i - 4) / 4) * 1.28;
    const len = 114 - Math.abs(i - 4) * 5;
    c.save();
    c.rotate(spread);
    const tg = c.createLinearGradient(0, -14, 0, -len);
    if (i % 2 === 0) {
      tg.addColorStop(0, 'rgba(255, 246, 206, 0.88)');
      tg.addColorStop(0.5, 'rgba(255, 198, 86, 0.62)');
      tg.addColorStop(1, 'rgba(255, 114, 86, 0.08)');
    } else {
      tg.addColorStop(0, 'rgba(255, 224, 214, 0.82)');
      tg.addColorStop(0.5, 'rgba(240, 74, 108, 0.58)');
      tg.addColorStop(1, 'rgba(255, 210, 112, 0.10)');
    }
    c.fillStyle = tg;
    c.beginPath();
    c.moveTo(0, -12);
    c.quadraticCurveTo(22, -len * 0.56, 0, -len);
    c.quadraticCurveTo(-22, -len * 0.56, 0, -12);
    c.closePath();
    c.fill();

    // 鎏金羽脉中脊
    c.strokeStyle = 'rgba(255, 244, 194, 0.82)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, -16);
    c.lineTo(0, -len * 0.90);
    c.stroke();

    // 尾尖金珠光点
    c.fillStyle = '#FFF6CE';
    c.beginPath();
    c.arc(0, -len * 0.92, 3.0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // 2. 鎏金日轮光环
  c.strokeStyle = 'rgba(255, 232, 148, 0.72)';
  c.lineWidth = 2.4;
  c.beginPath();
  c.arc(0, -8, 76, Math.PI * 1.06, Math.PI * 1.94);
  c.stroke();

  // 3. 敦煌飞天式「绯红流纱环」绕肩飘举
  const silkGrad = c.createLinearGradient(-118, -40, 118, 40);
  silkGrad.addColorStop(0, 'rgba(255, 76, 108, 0.14)');
  silkGrad.addColorStop(0.22, 'rgba(238, 46, 86, 0.78)');
  silkGrad.addColorStop(0.5, 'rgba(255, 224, 134, 0.88)');
  silkGrad.addColorStop(0.78, 'rgba(238, 46, 86, 0.78)');
  silkGrad.addColorStop(1, 'rgba(255, 76, 108, 0.14)');

  c.lineCap = 'round';
  c.strokeStyle = silkGrad;
  c.lineWidth = 11;
  c.beginPath();
  c.moveTo(-112, 46);
  c.bezierCurveTo(-124, -18, -76, -86, 0, -76);
  c.bezierCurveTo(76, -86, 124, -18, 112, 46);
  c.stroke();

  c.strokeStyle = 'rgba(255, 246, 198, 0.86)';
  c.lineWidth = 2.0;
  c.beginPath();
  c.moveTo(-108, 42);
  c.bezierCurveTo(-118, -16, -72, -80, 0, -70);
  c.bezierCurveTo(72, -80, 118, -16, 108, 42);
  c.stroke();

  return off;
}

// 预烘焙「九尾幻影妖后」三层鎏金凤冠金饰（镶嵌朱红宝珠 + 展翼金凤 + 步摇珠穗）
function bakeQueenCrownSprite() {
  const S = 180;
  const off = makeOffscreen(S, S);
  const c = off.getContext('2d');
  c.translate(S * 0.5, S * 0.62);

  // 鎏金冠座底托
  const goldGrad = c.createLinearGradient(0, -48, 0, 8);
  goldGrad.addColorStop(0, '#FFF8D4');
  goldGrad.addColorStop(0.45, '#F2C452');
  goldGrad.addColorStop(1, '#A66C14');

  // 左右展翼金凤翅
  for (let side = -1; side <= 1; side += 2) {
    c.save();
    c.scale(side, 1);
    c.fillStyle = goldGrad;
    c.strokeStyle = '#FFF7D6';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(8, 2);
    c.quadraticCurveTo(32, -8, 56, -34);
    c.quadraticCurveTo(44, -6, 48, 4);
    c.quadraticCurveTo(28, 2, 12, 8);
    c.closePath();
    c.fill();
    c.stroke();

    // 凤羽次翎
    c.beginPath();
    c.moveTo(14, -4);
    c.quadraticCurveTo(30, -24, 42, -42);
    c.quadraticCurveTo(28, -16, 26, -2);
    c.closePath();
    c.fill();

    // 步摇垂珠穗
    c.strokeStyle = '#FFE488';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(42, 4);
    c.lineTo(44, 24);
    c.moveTo(32, 6);
    c.lineTo(33, 20);
    c.stroke();
    c.fillStyle = '#FF5C74';
    c.beginPath();
    c.arc(44, 26, 3.6, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#FFF7D6';
    c.beginPath();
    c.arc(33, 22, 2.8, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // 中央三层凤冠主峰
  c.fillStyle = goldGrad;
  c.strokeStyle = '#FFF9DF';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(-24, 8);
  c.lineTo(-16, -24);
  c.lineTo(-8, -12);
  c.lineTo(0, -48);
  c.lineTo(8, -12);
  c.lineTo(16, -24);
  c.lineTo(24, 8);
  c.closePath();
  c.fill();
  c.stroke();

  // 中央绯红宝石明珠
  const gemGrad = c.createRadialGradient(-2, -16, 1, 0, -14, 10);
  gemGrad.addColorStop(0, '#FFE4EC');
  gemGrad.addColorStop(0.45, '#FF3E62');
  gemGrad.addColorStop(1, '#7A0C26');
  c.fillStyle = gemGrad;
  c.strokeStyle = '#FFF2C0';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(0, -25);
  c.lineTo(8, -14);
  c.lineTo(0, -3);
  c.lineTo(-8, -14);
  c.closePath();
  c.fill();
  c.stroke();

  return off;
}

function getVfxSprites() {
  if (vfxSprites) return vfxSprites;
  const palette = ['#5EF0DA', '#FFF0B8', '#FF5C6C', '#C77DFF', '#FFE488', '#7BF7EC', '#FFFFFF'];
  const starMap = {};
  const petalMap = {};
  for (let i = 0; i < palette.length; i++) {
    const col = palette[i];
    starMap[col] = bakeParticleSprite(col, 'star');
    petalMap[col] = bakeParticleSprite(col, 'petal');
  }
  vfxSprites = {
    burstCyanOuter: bakeLotusBurstRing(false, false),
    burstGoldOuter: bakeLotusBurstRing(true, false),
    burstInner: bakeLotusBurstRing(false, true),
    shieldOuter: bakeLotusShieldMandala(false),
    shieldInner: bakeLotusShieldMandala(true),
    hexCauldron: bakeHexArmorSprite(160, 56, false),
    hexBoss: bakeHexArmorSprite(240, 96, true),
    lotusRune: bakeLotusRuneSprite(),
    lanternSprite: bakeGhostLanternSprite(),
    queenFanSprite: bakeQueenFanSprite(),
    queenCrownSprite: bakeQueenCrownSprite(),
    orbs: {
      demon: bakeOrbCore('demon'),
      fox: bakeOrbCore('fox'),
      reflected: bakeOrbCore('reflected'),
      super: bakeOrbCore('super'),
    },
    starMap,
    petalMap,
    fallbackStar: starMap['#5EF0DA'],
    fallbackPetal: petalMap['#FFF0B8'],
  };
  return vfxSprites;
}

// 高速预烘焙粒子池渲染（零 save/restore 堆叠、零路径重算，稳 60fps！）
export function drawParticlePool(ctx, particles, poolSize) {
  const atlas = getVfxSprites();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < poolSize; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const a = Math.max(0, p.life / p.maxLife);
    const sp = p.shape === 'star'
      ? (atlas.starMap[p.color] || atlas.fallbackStar)
      : (atlas.petalMap[p.color] || atlas.fallbackPetal);
    const sz = p.size * 3.4;
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.drawImage(sp, -sz * 0.5, -sz * 0.5, sz, sz);
    ctx.rotate(-p.rot);
    ctx.translate(-p.x, -p.y);
  }
  ctx.restore();
}

// 视口级离屏预烘焙背景（壹境青冥晓云 / 贰境赤霞鬼鼎残阳 / 叁境紫霄天劫，运行期 1:1 零缩放直贴）
const backdropCache = {
  w: 0,
  h: 0,
  dpr: 0,
  dayReady: false,
  stormReady: false,
  dayCanvas: null,
  duskCanvas: null,
  stormCanvas: null,
};

function drawDistantBronzeCensers(c, w, h) {
  // 贰境专属：深邃赤霞残阳云海中的远景青铜古鼎剪影与赤金焚烟柔雾（极具辨识度且零贴纸感！）
  c.save();
  const baseY = h * 0.72;

  // 远山薄雾渐隐轮廓 + 残阳赤金云脊高光
  const ridgeGrad = c.createLinearGradient(0, baseY - 58, 0, baseY + 78);
  ridgeGrad.addColorStop(0, 'rgba(98, 28, 26, 0.34)');
  ridgeGrad.addColorStop(0.55, 'rgba(54, 16, 18, 0.52)');
  ridgeGrad.addColorStop(1, 'rgba(42, 12, 16, 0)');
  c.fillStyle = ridgeGrad;
  c.beginPath();
  c.moveTo(0, baseY + 78);
  c.lineTo(0, baseY + 10);
  c.quadraticCurveTo(w * 0.17, baseY - 40, w * 0.35, baseY + 2);
  c.quadraticCurveTo(w * 0.53, baseY - 28, w * 0.72, baseY + 6);
  c.quadraticCurveTo(w * 0.87, baseY - 38, w, baseY + 8);
  c.lineTo(w, baseY + 78);
  c.closePath();
  c.fill();

  // 云脊残阳金霞边线
  c.strokeStyle = 'rgba(255, 168, 86, 0.34)';
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(0, baseY + 10);
  c.quadraticCurveTo(w * 0.17, baseY - 40, w * 0.35, baseY + 2);
  c.quadraticCurveTo(w * 0.53, baseY - 28, w * 0.72, baseY + 6);
  c.quadraticCurveTo(w * 0.87, baseY - 38, w, baseY + 8);
  c.stroke();

  // 远景云雾中若隐若现的两尊古铜镇魔巨鼎剪影（雾化溶入云海 + 袅袅赤金焚烟，零贴纸硬边！）
  const censers = [
    { x: w * 0.14, y: baseY - 12, s: Math.min(w, h) * 0.00095 + 0.54 },
    { x: w * 0.86, y: baseY - 18, s: Math.min(w, h) * 0.00105 + 0.58 },
  ];
  for (let i = 0; i < censers.length; i++) {
    const cs = censers[i];
    c.save();
    c.translate(cs.x, cs.y);
    c.scale(cs.s, cs.s);

    // 鼎炉上空赤金焚烟柔霞
    const ember = c.createRadialGradient(0, -36, 4, 0, -28, 92);
    ember.addColorStop(0, 'rgba(255, 198, 108, 0.36)');
    ember.addColorStop(0.48, 'rgba(232, 88, 48, 0.16)');
    ember.addColorStop(1, 'rgba(224, 66, 42, 0)');
    c.fillStyle = ember;
    c.beginPath();
    c.arc(0, -28, 92, 0, Math.PI * 2);
    c.fill();

    // 雾化渐隐古铜巨鼎身（低不透明度自然溶进赤霞云海）
    const bodyGrad = c.createLinearGradient(0, -22, 0, 34);
    bodyGrad.addColorStop(0, 'rgba(56, 18, 20, 0.42)');
    bodyGrad.addColorStop(0.58, 'rgba(64, 22, 22, 0.24)');
    bodyGrad.addColorStop(1, 'rgba(64, 22, 22, 0)');
    c.fillStyle = bodyGrad;
    c.beginPath();
    c.moveTo(-24, -18);
    c.lineTo(24, -18);
    c.quadraticCurveTo(30, 8, 15, 18);
    c.lineTo(18, 32);
    c.lineTo(10, 32);
    c.lineTo(8, 18);
    c.lineTo(-8, 18);
    c.lineTo(-10, 32);
    c.lineTo(-18, 32);
    c.lineTo(-15, 18);
    c.quadraticCurveTo(-30, 8, -24, -18);
    c.closePath();
    c.fill();

    // 残阳鎏金炉口与双耳细线高光
    c.strokeStyle = 'rgba(255, 194, 110, 0.30)';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(-25, -18);
    c.lineTo(25, -18);
    c.stroke();
    c.beginPath();
    c.arc(-26, -12, 6, Math.PI * 0.5, Math.PI * 1.5);
    c.stroke();
    c.beginPath();
    c.arc(26, -12, 6, -Math.PI * 0.5, Math.PI * 0.5);
    c.stroke();
    c.restore();
  }
  c.restore();
}

function bakeSingleBackdrop(w, h, dpr, im, variant) {
  const off = makeOffscreen(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(h * dpr)));
  const c = off.getContext('2d', { alpha: false });
  c.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 兜底仙侠渐变
  const fallback = c.createLinearGradient(0, 0, 0, h);
  if (variant === 'storm') {
    fallback.addColorStop(0, '#100820');
    fallback.addColorStop(0.55, '#24123C');
    fallback.addColorStop(1, '#361B4A');
  } else if (variant === 'dusk') {
    fallback.addColorStop(0, '#220A16');
    fallback.addColorStop(0.42, '#6A1F26');
    fallback.addColorStop(0.76, '#A84424');
    fallback.addColorStop(1, '#4C1B18');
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

  // 贰境深朱赤霞残阳氛围叠染 + 熔金云沿 + 远景青铜巨鼎剪影
  if (variant === 'dusk') {
    const duskTint = c.createLinearGradient(0, 0, 0, h);
    duskTint.addColorStop(0, 'rgba(42, 8, 22, 0.64)');
    duskTint.addColorStop(0.32, 'rgba(156, 34, 38, 0.54)');
    duskTint.addColorStop(0.64, 'rgba(226, 98, 38, 0.52)');
    duskTint.addColorStop(1, 'rgba(58, 16, 16, 0.68)');
    c.fillStyle = duskTint;
    c.fillRect(0, 0, w, h);

    // 残阳赤金霞光晕 + 天际朱金云沿
    c.save();
    c.globalCompositeOperation = 'lighter';
    const sunHalo = c.createRadialGradient(w * 0.5, h * 0.36, 10, w * 0.5, h * 0.36, Math.max(w, h) * 0.58);
    sunHalo.addColorStop(0, 'rgba(255, 204, 112, 0.34)');
    sunHalo.addColorStop(0.42, 'rgba(238, 92, 46, 0.18)');
    sunHalo.addColorStop(1, 'rgba(232, 72, 44, 0)');
    c.fillStyle = sunHalo;
    c.fillRect(0, 0, w, h);

    const rimGrad = c.createLinearGradient(0, h * 0.52, 0, h * 0.68);
    rimGrad.addColorStop(0, 'rgba(255, 168, 82, 0)');
    rimGrad.addColorStop(0.5, 'rgba(255, 174, 84, 0.18)');
    rimGrad.addColorStop(1, 'rgba(255, 112, 54, 0)');
    c.fillStyle = rimGrad;
    c.fillRect(0, h * 0.52, w, h * 0.16);
    c.restore();

    drawDistantBronzeCensers(c, w, h);
  }

  // 柔羽化月华 / 紫霄 / 残阳弥散光
  c.save();
  c.globalCompositeOperation = 'lighter';
  const mx = w * 0.76;
  const my = h * 0.16;
  const moonHalo = c.createRadialGradient(mx, my, 8, mx, my, Math.max(w, h) * 0.44);
  if (variant === 'storm') {
    moonHalo.addColorStop(0, 'rgba(218, 128, 255, 0.15)');
    moonHalo.addColorStop(0.45, 'rgba(168, 86, 224, 0.05)');
    moonHalo.addColorStop(1, 'rgba(168, 86, 224, 0)');
  } else if (variant === 'dusk') {
    moonHalo.addColorStop(0, 'rgba(255, 186, 112, 0.16)');
    moonHalo.addColorStop(0.45, 'rgba(226, 94, 62, 0.06)');
    moonHalo.addColorStop(1, 'rgba(226, 94, 62, 0)');
  } else {
    moonHalo.addColorStop(0, 'rgba(148, 246, 238, 0.14)');
    moonHalo.addColorStop(0.45, 'rgba(94, 218, 210, 0.045)');
    moonHalo.addColorStop(1, 'rgba(94, 218, 210, 0)');
  }
  c.fillStyle = moonHalo;
  c.fillRect(0, 0, w, h);
  c.restore();

  // 桌面宽屏（>=960 / offsetX >= 100）一次性预烘焙双翼仙山轮廓、柔和云脊与星宿玉纹（零每帧全屏叠加损耗！）
  bakeDesktopSideWings(c, w, h, variant);

  // 顶部与底部柔暗压边（确保白色/金色 HUD 文字与底栏清晰可读）
  const topShade = c.createLinearGradient(0, 0, 0, 122);
  topShade.addColorStop(0, 'rgba(5, 14, 22, 0.58)');
  topShade.addColorStop(1, 'rgba(5, 14, 22, 0)');
  c.fillStyle = topShade;
  c.fillRect(0, 0, w, 122);

  const botShade = c.createLinearGradient(0, h - 186, 0, h);
  botShade.addColorStop(0, 'rgba(5, 14, 22, 0)');
  botShade.addColorStop(1, 'rgba(5, 14, 22, 0.64)');
  c.fillStyle = botShade;
  c.fillRect(0, h - 186, w, 186);

  return off;
}

// 一次性离线烘焙桌面宽屏双翼：水墨远山薄影 + 柔和羽化云脊 + 穹顶星宿金纬花丝（每境仅烘焙 1 次！）
function bakeDesktopSideWings(c, w, h, variant) {
  const stageScale = Math.min(w / 390, h / 844);
  const offsetX = (w - 390 * stageScale) * 0.5;
  if (offsetX < 220) return;

  const isStorm = variant === 'storm';
  const isDusk = variant === 'dusk';

  const peakDark = isStorm
    ? 'rgba(18, 8, 38, 0.44)'
    : (isDusk ? 'rgba(56, 16, 18, 0.42)' : 'rgba(6, 24, 36, 0.38)');
  const peakMid = isStorm
    ? 'rgba(42, 18, 72, 0.22)'
    : (isDusk ? 'rgba(108, 34, 28, 0.22)' : 'rgba(14, 52, 64, 0.20)');
  const cloudRgb = isStorm
    ? '176, 114, 244'
    : (isDusk ? '255, 164, 96' : '136, 238, 228');
  const filigreeCol = isStorm
    ? 'rgba(218, 156, 255, 0.20)'
    : (isDusk ? 'rgba(255, 208, 130, 0.22)' : 'rgba(230, 190, 104, 0.20)');
  const starDotCol = isStorm
    ? 'rgba(232, 186, 255, 0.46)'
    : (isDusk ? 'rgba(255, 226, 158, 0.48)' : 'rgba(176, 248, 238, 0.44)');

  c.save();

  for (let side = 0; side < 2; side++) {
    const isLeft = side === 0;
    const xOuter = isLeft ? 0 : w;
    const dir = isLeft ? 1 : -1;
    const wingW = offsetX * 0.92;

    // 1. 外翼低矮层峦水墨暗影（无生硬描边弧，自然托底、丝滑溶入中景山水！）
    const mGrad = c.createLinearGradient(xOuter, h * 0.62, xOuter + dir * wingW, h * 0.95);
    mGrad.addColorStop(0, peakDark);
    mGrad.addColorStop(0.55, peakMid);
    mGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = mGrad;
    c.beginPath();
    c.moveTo(xOuter, h);
    c.lineTo(xOuter, h * 0.68);
    c.lineTo(xOuter + dir * wingW * 0.18, h * 0.60);
    c.lineTo(xOuter + dir * wingW * 0.34, h * 0.72);
    c.lineTo(xOuter + dir * wingW * 0.56, h * 0.66);
    c.lineTo(xOuter + dir * wingW * 0.84, h * 0.84);
    c.lineTo(xOuter + dir * wingW, h);
    c.closePath();
    c.fill();

    // 2. 双翼舒展羽化云脊（温润层叠流云，柔和承托左右画幅！）
    const clouds = [
      { cx: xOuter + dir * offsetX * 0.30, cy: h * 0.78, rx: offsetX * 0.52, ry: 34, a: 0.13 },
      { cx: xOuter + dir * offsetX * 0.56, cy: h * 0.86, rx: offsetX * 0.46, ry: 26, a: 0.10 },
      { cx: xOuter + dir * offsetX * 0.24, cy: h * 0.22, rx: offsetX * 0.38, ry: 18, a: 0.08 },
    ];
    for (let k = 0; k < clouds.length; k++) {
      const cl = clouds[k];
      const cg = c.createRadialGradient(cl.cx, cl.cy, 4, cl.cx, cl.cy, cl.rx);
      cg.addColorStop(0, `rgba(${cloudRgb}, ${cl.a})`);
      cg.addColorStop(0.52, `rgba(${cloudRgb}, ${(cl.a * 0.38).toFixed(3)})`);
      cg.addColorStop(1, `rgba(${cloudRgb}, 0)`);
      c.fillStyle = cg;
      c.beginPath();
      c.ellipse(cl.cx, cl.cy, cl.rx, cl.ry, dir * -0.05, 0, Math.PI * 2);
      c.fill();
    }

    // 3. 穹顶高空星宿金纬花丝（悬置于开阔天幕，不遮挡崖壁瀑流！）
    const sx = xOuter + dir * Math.max(118, offsetX * 0.46);
    const sy = isLeft ? h * 0.26 : h * 0.24;
    c.save();
    c.translate(sx, sy);
    c.strokeStyle = filigreeCol;
    c.lineWidth = 1.0;
    c.beginPath();
    c.arc(0, 0, 52, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([5, 6]);
    c.beginPath();
    c.arc(0, 0, 34, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);

    // 星宿连纬与微明星曜
    const starNodes = [
      { x: -46, y: -22 }, { x: -12, y: -48 }, { x: 28, y: -26 },
      { x: 42, y: 12 }, { x: 10, y: 40 }, { x: -30, y: 26 },
    ];
    c.beginPath();
    for (let i = 0; i < starNodes.length; i++) {
      const p = starNodes[i];
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.closePath();
    c.stroke();
    c.fillStyle = starDotCol;
    for (let i = 0; i < starNodes.length; i++) {
      const p = starNodes[i];
      c.beginPath();
      c.arc(p.x, p.y, 2.0, 0, Math.PI * 2);
      c.fill();
    }
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI * 0.5;
      c.beginPath();
      c.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      c.lineTo(Math.cos(a) * 62, Math.sin(a) * 62);
      c.stroke();
    }
    c.restore();
  }

  c.restore();
}

// 绘制全屏厚涂仙侠背景 + 壹/贰/叁境按需懒烘焙无缝渐变 + 轻量流动仙雾
export function drawPaintedBackdrop(ctx, w, h, assets, stormBlend, elapsedTime, dpr = 1, duskBlend = 0) {
  const dayReady = isImgReady(assets.bgDay);
  const stormReady = isImgReady(assets.bgStorm);
  const sizeChanged = backdropCache.w !== w || backdropCache.h !== h || backdropCache.dpr !== dpr;

  if (sizeChanged) {
    backdropCache.dayCanvas = null;
    backdropCache.duskCanvas = null;
    backdropCache.stormCanvas = null;
    backdropCache.w = w;
    backdropCache.h = h;
    backdropCache.dpr = dpr;
  }

  if (backdropCache.dayReady !== dayReady || !backdropCache.dayCanvas) {
    backdropCache.dayCanvas = bakeSingleBackdrop(w, h, dpr, assets.bgDay, 'day');
    backdropCache.duskCanvas = null;
    backdropCache.dayReady = dayReady;
  }

  // 1:1 零缩放直贴预烘焙原画（性能近零开销！）
  ctx.drawImage(backdropCache.dayCanvas, 0, 0, w, h);

  if (duskBlend > 0.01 && stormBlend < 0.99) {
    if (!backdropCache.duskCanvas) {
      backdropCache.duskCanvas = bakeSingleBackdrop(w, h, dpr, assets.bgDay, 'dusk');
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, duskBlend * (1 - stormBlend)));
    ctx.drawImage(backdropCache.duskCanvas, 0, 0, w, h);
    ctx.restore();
  }
  if (stormBlend > 0.01) {
    if (backdropCache.stormReady !== stormReady || !backdropCache.stormCanvas) {
      backdropCache.stormCanvas = bakeSingleBackdrop(w, h, dpr, assets.bgStorm, 'storm');
      backdropCache.stormReady = stormReady;
    }
    ctx.save();
    ctx.globalAlpha = stormBlend;
    ctx.drawImage(backdropCache.stormCanvas, 0, 0, w, h);
    ctx.restore();
  }

  // 单层轻纱流云缓慢涌动（零渐变对象分配）
  ctx.save();
  const cRgb = stormBlend > 0.5
    ? '146, 92, 198'
    : (duskBlend > 0.45 ? '235, 132, 82' : '162, 234, 230');
  const y0 = h * 0.87;
  ctx.fillStyle = `rgba(${cRgb}, ${duskBlend > 0.45 && stormBlend <= 0.5 ? '0.13' : '0.11'})`;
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

// 桌面宽屏双翼轻量动态星屑（静态山峦/云脊/星纬已一次性预烘焙进 backdropCache，运行期零重绘开销！）
export function drawDesktopSideAtmosphere(ctx, cssW, cssH, offsetX, elapsedTime, duskBlend = 0, stormBlend = 0, renderDpr = 2) {
  if (offsetX < 100) return;
  const inStorm = stormBlend > 0.5;
  const inDusk = duskBlend > 0.45 && !inStorm;
  const mistRgb = inStorm
    ? '188, 118, 255'
    : (inDusk ? '255, 166, 92' : '116, 238, 224');
  const moteCount = renderDpr <= 1.5 ? 6 : 10;

  ctx.save();
  for (let i = 0; i < moteCount; i++) {
    const isLeft = i % 2 === 0;
    const laneU = ((i * 37) % 100) / 100;
    const bx = isLeft ? (18 + laneU * (offsetX - 36)) : (cssW - 18 - laneU * (offsetX - 36));
    const speed = 13 + (i % 4) * 5;
    const by = cssH - ((elapsedTime * speed + i * 79) % (cssH + 40)) + 20;
    const sx = bx + Math.sin(elapsedTime * 0.9 + i) * 9;
    ctx.fillStyle = i % 3 === 0
      ? (inDusk ? 'rgba(255, 212, 116, 0.58)' : 'rgba(255, 240, 184, 0.50)')
      : `rgba(${mistRgb}, 0.46)`;
    ctx.beginPath();
    ctx.arc(sx, by, 1.4 + (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 全屏无接缝「万剑归宗」天穹压暗层（在 beginFullBleed 下绘制，彻底根治 1280x720 竖直黑缝！）
export function drawUltimateBackdropDim(ctx, cssW, cssH, ultSeq) {
  if (!ultSeq || !ultSeq.active) return;
  const p = Math.min(1, ultSeq.t / ultSeq.dur);
  const env = p < 0.14 ? p / 0.14 : (p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1);
  if (env <= 0.01) return;
  ctx.save();
  ctx.fillStyle = `rgba(4, 10, 22, ${(env * 0.48).toFixed(3)})`;
  ctx.fillRect(0, 0, cssW, cssH);
  ctx.restore();
}

// 二次中点样条细分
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

// 丝绸级渐变流光剑气飘带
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

// 剑阵阶位专属阵纹连链：三才三角青金阵 / 五行凌霄流环 / 七星凌霄·青金龙脊光链！
export function drawSwordArrayAura(ctx, spiritSwords, activeCount, tierIdx, aim, elapsedTime, ascendTimer, glowCyan, glowGold) {
  if (activeCount < 3) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  if (tierIdx === 1 && activeCount >= 3) {
    // 三柄「三才剑阵」：清越青金三才连阵
    ctx.strokeStyle = 'rgba(110, 245, 226, 0.42)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(spiritSwords[0].x, spiritSwords[0].y);
    ctx.lineTo(spiritSwords[1].x, spiritSwords[1].y);
    ctx.lineTo(spiritSwords[2].x, spiritSwords[2].y);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 240, 184, 0.36)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 44 + Math.sin(elapsedTime * 5) * 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tierIdx === 2 && activeCount >= 5) {
    // 五柄「五行剑阵」：五行周天青金光环 + 互连灵弦
    ctx.strokeStyle = 'rgba(94, 240, 218, 0.36)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = spiritSwords[i];
      const b = spiritSwords[(i + 1) % 5];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(aim.x, aim.y);
    ctx.rotate(elapsedTime * 1.4);
    ctx.strokeStyle = 'rgba(255, 230, 146, 0.48)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (tierIdx >= 3 && activeCount >= 7) {
    // 七柄「七星凌霄·化龙剑阵」：青金龙脊光链串联全部 7 柄飞剑！
    const pts = [];
    for (let i = 0; i < 7; i++) {
      pts.push({ x: spiritSwords[i].x, y: spiritSwords[i].y });
    }
    const pulse = 0.78 + Math.sin(elapsedTime * 9) * 0.22;

    // 外层青玉龙气阔链
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(94, 240, 218, ${(0.52 * pulse).toFixed(3)})`;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 7; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + cur.x) * 0.5, (prev.y + cur.y) * 0.5);
    }
    ctx.lineTo(pts[6].x, pts[6].y);
    ctx.stroke();

    // 中层赤金龙脊主脉
    ctx.strokeStyle = `rgba(255, 224, 126, ${(0.88 * pulse).toFixed(3)})`;
    ctx.lineWidth = 4.6;
    ctx.stroke();

    // 炽白龙骨星芯
    ctx.strokeStyle = 'rgba(255, 255, 244, 0.95)';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    // 七星北斗星曜节点（每柄剑柄镶嵌青金星芒）
    for (let i = 0; i < 7; i++) {
      const p = pts[i];
      const sp = i % 2 === 0 ? glowGold : glowCyan;
      if (sp) {
        ctx.globalAlpha = 0.55 * pulse;
        ctx.drawImage(sp, p.x - 24, p.y - 24, 48, 48);
      }
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#FFF9DC';
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === 0 ? 4.4 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 飞升 0.35s 黄金龙啸光环
    if (ascendTimer > 0) {
      const p = 1 - Math.min(1, ascendTimer / 0.35);
      const r = 36 + p * 165;
      const a = Math.max(0, 1 - p);
      ctx.globalAlpha = a * 0.92;
      ctx.strokeStyle = '#FFF0B8';
      ctx.lineWidth = 5 * a;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#5EF0DA';
      ctx.lineWidth = 3 * a;
      ctx.beginPath();
      ctx.arc(aim.x, aim.y, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// 护体无敌 / 新手护体仙气闪烁金青双环
export function drawInvulnWardRing(ctx, x, y, timer, elapsedTime, glowCyan, glowGold) {
  if (timer <= 0) return;
  const flash = 0.45 + Math.abs(Math.sin(elapsedTime * 24)) * 0.55;
  const r = 56 + Math.sin(elapsedTime * 12) * 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'lighter';
  if (glowGold) {
    ctx.globalAlpha = 0.38 * flash;
    ctx.drawImage(glowGold, -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  }
  if (glowCyan) {
    ctx.globalAlpha = 0.32 * flash;
    ctx.drawImage(glowCyan, -r * 1.1, -r * 1.1, r * 2.2, r * 2.2);
  }
  ctx.rotate(elapsedTime * 3.2);
  ctx.globalAlpha = 0.9 * flash;
  ctx.strokeStyle = '#FFF0B8';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-elapsedTime * 5.8);
  ctx.strokeStyle = '#5EF0DA';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// 破甲易伤金色裂纹光环（清晰提示 2.2s 易伤窗口！）
function drawFractureOverlay(ctx, radius, vulnTimer, phase) {
  if (vulnTimer <= 0) return;
  const pulse = 0.65 + Math.sin(phase * 10) * 0.35;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, vulnTimer * 1.2) * pulse;
  ctx.strokeStyle = '#FFE47A';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4 道碎甲金裂锯齿纹
  ctx.strokeStyle = '#FFF6C8';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI * 0.5) + 0.45;
    const x1 = Math.cos(a) * radius * 0.32;
    const y1 = Math.sin(a) * radius * 0.32;
    const x2 = Math.cos(a + 0.12) * radius * 0.66;
    const y2 = Math.sin(a + 0.12) * radius * 0.66;
    const x3 = Math.cos(a - 0.06) * radius * 1.04;
    const y3 = Math.sin(a - 0.06) * radius * 1.04;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.stroke();
  }
  ctx.restore();

  // 顶部「易伤」金徽
  ctx.save();
  ctx.fillStyle = 'rgba(42, 10, 14, 0.92)';
  ctx.strokeStyle = '#FFE47A';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-24, -radius - 18, 48, 18, 3) : ctx.rect(-24, -radius - 18, 48, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF0A8';
  ctx.font = 'bold 11px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('易伤', 0, -radius - 8);
  ctx.restore();
}

// 化境「冰魄断魂」冰金易伤印记
function drawFrostMarkOverlay(ctx, radius, frostTimer, phase) {
  if (frostTimer <= 0) return;
  const pulse = 0.72 + Math.sin(phase * 12) * 0.28;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, frostTimer * 1.1) * pulse;
  ctx.strokeStyle = '#9BF9F0';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFF0B8';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + phase * 0.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * radius * 0.76, Math.sin(a) * radius * 0.76);
    ctx.lineTo(Math.cos(a) * radius * 1.14, Math.sin(a) * radius * 1.14);
    ctx.stroke();
  }
  ctx.restore();
}

// 厚涂本命仙剑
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

  ctx.fillStyle = golden ? '#FFF1B8' : '#A8FFF4';
  ctx.beginPath();
  ctx.moveTo(40, 0); ctx.lineTo(-14, -5); ctx.lineTo(-18, 0); ctx.lineTo(-14, 5); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E6BE68';
  ctx.fillRect(-19, -9, 4, 18);
  ctx.restore();
}

// 妖邪 1：赤煞妖鸦
export function drawDemonCrow(ctx, x, y, scale, phase, hitFlash, glowCrimson, assets, frostMarked = 0) {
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
  if (frostMarked > 0) drawFrostMarkOverlay(ctx, 44, frostMarked, phase);
  ctx.restore();
}

// 妖邪 2：幽冥九尾
export function drawSpiritFox(ctx, x, y, scale, phase, hitFlash, glowViolet, assets, frostMarked = 0) {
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
  if (frostMarked > 0) drawFrostMarkOverlay(ctx, 46, frostMarked, phase);
  ctx.restore();
}

// 第贰境小首领：「九尾幻影妖后」（预烘焙鎏金凤冠金饰 + 绯红流纱环 + 璀璨九尾光扇，一眼即辨妖后真身！）
export function drawNineTailQueen(ctx, e, glowGold, glowViolet, glowCrimson, assets) {
  const atlas = getVfxSprites();
  const scale = (0.68 + e.z * 0.72) * 1.28;
  const fanBreath = 1 + Math.sin(e.phase * 2.4) * 0.045;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(scale, scale);

  // 1. 背后预烘焙「璀璨九尾光扇 + 绯红流纱环」+ 炽金日轮光晕
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowGold) {
    ctx.globalAlpha = 0.82;
    ctx.drawImage(glowGold, -112, -112, 224, 224);
  }
  if (glowCrimson) {
    ctx.globalAlpha = 0.56;
    ctx.drawImage(glowCrimson, -96, -96, 192, 192);
  }
  ctx.restore();

  ctx.save();
  ctx.scale(fanBreath, fanBreath);
  ctx.rotate(Math.sin(e.phase * 1.4) * 0.05);
  ctx.drawImage(atlas.queenFanSprite, -138, -142, 276, 276);
  ctx.restore();

  // 灵动飘曳的双侧绯红流纱尾带
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255, 118, 138, 0.78)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  const flutter = Math.sin(e.phase * 3.6) * 14;
  ctx.beginPath();
  ctx.moveTo(-88, 22);
  ctx.quadraticCurveTo(-104, 52 + flutter * 0.6, -86 + flutter, 76);
  ctx.moveTo(88, 22);
  ctx.quadraticCurveTo(104, 52 - flutter * 0.6, 86 - flutter, 76);
  ctx.stroke();
  ctx.restore();

  // 2. 妖后主体原画精灵
  const im = assets && assets.fox;
  if (isImgReady(im)) {
    const sz = 114;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
    if (e.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.92, e.hitFlash * 5);
      ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
  }

  // 3. 预烘焙三层鎏金「凤冠金饰」稳踞额首（带微幅仪态轻晃）
  ctx.save();
  ctx.translate(0, -48 + Math.sin(e.phase * 2.2) * 1.8);
  ctx.rotate(Math.sin(e.phase * 1.6) * 0.035);
  ctx.drawImage(atlas.queenCrownSprite, -58, -62, 116, 116);
  ctx.restore();

  // 4. 鎏金「后」真身尊印（居于凤冠之上，瞬间区分真身与冰紫幻影！）
  ctx.save();
  ctx.fillStyle = 'rgba(54, 10, 20, 0.94)';
  ctx.strokeStyle = '#FFF0A8';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, -78, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFF7D6';
  ctx.font = 'bold 11px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('后', 0, -77);
  ctx.restore();

  if (e.armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(e.phase * 0.65);
    ctx.drawImage(atlas.hexCauldron, -80, -80, 160, 160);
    ctx.restore();
  } else if (e.vulnTimer > 0) {
    drawFractureOverlay(ctx, 58, e.vulnTimer, e.phase);
  }
  if (e.frostMarked > 0) drawFrostMarkOverlay(ctx, 66, e.frostMarked, e.phase);
  ctx.restore();
}

// 九尾妖后分身：「幽冥幻影」（半透明冰紫幽雾幻狐，与绯金凤冠妖后真身鲜明区分，青莲破云瞬灭！）
export function drawPhantomFoxDecoy(ctx, e, glowViolet, assets) {
  const scale = (0.54 + e.z * 0.68);
  const shimmer = 0.50 + Math.sin(e.phase * 5.2) * 0.14;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(scale, scale);

  if (glowViolet) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = shimmer * 0.72;
    ctx.drawImage(glowViolet, -62, -62, 124, 124);
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = shimmer;
  const im = assets && assets.fox;
  if (isImgReady(im)) {
    const sz = 92;
    ctx.drawImage(im, -sz * 0.5, -sz * 0.5, sz, sz);
  }
  ctx.restore();

  // 冰蓝幽紫幻影虚环 + 「幻」印
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(130, 186, 255, 0.16)';
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(154, 206, 255, 0.88)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(16, 18, 48, 0.92)';
  ctx.strokeStyle = '#9ECAFF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -48, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#D8EEFF';
  ctx.font = 'bold 11px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('幻', 0, -47);
  ctx.restore();

  ctx.restore();
}

// 妖邪 4：「聚魂鬼灯」（青铜朱青浮灯 + 幽焰鬼芯 + 剑涡/斩击触发连锁魂灯爆破！）
export function drawGhostLantern(ctx, x, y, scale, phase, hitFlash, glowCyan, glowCrimson, frostMarked = 0) {
  const atlas = getVfxSprites();
  const sway = Math.sin(phase * 1.45) * 0.14;
  const bob = Math.sin(phase * 2.5) * 4.5;
  const pulse = 0.84 + Math.sin(phase * 6.0) * 0.16;

  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(sway);
  ctx.scale(scale * 0.94, scale * 0.94);

  // 幽青 + 朱红双色爆裂灵焰光晕
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowCrimson) {
    ctx.globalAlpha = (hitFlash > 0 ? 0.88 : 0.42) * pulse;
    ctx.drawImage(glowCrimson, -68, -68, 136, 136);
  }
  if (glowCyan) {
    ctx.globalAlpha = (hitFlash > 0 ? 0.96 : 0.66) * pulse;
    ctx.drawImage(glowCyan, -54, -54, 108, 108);
  }
  // 易爆提示脉冲虚环（清晰传达「引爆连炸」机制！）
  ctx.strokeStyle = 'rgba(110, 248, 232, 0.62)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, -4, 46 + (1 - pulse) * 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 单次 drawImage 直贴预烘焙高精鬼灯精灵
  ctx.drawImage(atlas.lanternSprite, -60, -72, 120, 144);
  if (hitFlash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.92, hitFlash * 5);
    ctx.drawImage(atlas.lanternSprite, -60, -72, 120, 144);
    ctx.restore();
  }

  if (frostMarked > 0) drawFrostMarkOverlay(ctx, 46, frostMarked, phase);
  ctx.restore();
}

// 妖邪 3：玄铁鬼面鼎（预烘焙六棱金钟罩 + 碎甲易伤裂纹 + 蓄力预警）
export function drawDemonCauldron(ctx, x, y, scale, phase, armor, hitFlash, chargeRatio, glowViolet, glowCrimson, assets, vulnTimer = 0, frostMarked = 0) {
  const atlas = getVfxSprites();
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

  // 玄铁金钟罩（单次 drawImage 贴预烘焙六棱盾，零每帧渐变分配！）
  if (armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(phase * 0.55);
    ctx.drawImage(atlas.hexCauldron, -80, -80, 160, 160);

    // 逆旋三道护盾弧
    ctx.rotate(-phase * 1.45);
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
  } else if (vulnTimer > 0) {
    drawFractureOverlay(ctx, 54, vulnTimer, phase);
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

  if (frostMarked > 0) drawFrostMarkOverlay(ctx, 58, frostMarked, phase);

  ctx.restore();
}

// 仙灵奇物（九霄神雷符 / 玄冰剑境符 / 护道仙莲）
export function drawCelestialRune(ctx, x, y, scale, phase, kind, glowSprite) {
  const atlas = getVfxSprites();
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
    ctx.drawImage(atlas.lotusRune, -48, -48, 96, 96);
    ctx.restore();
    return;
  }

  ctx.rotate(Math.sin(phase * 1.2) * 0.08);
  const isThunder = kind === 'thunder';
  ctx.fillStyle = isThunder ? 'rgba(54, 20, 82, 0.92)' : 'rgba(11, 54, 72, 0.92)';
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

// 第叁境大妖：「紫霄剑魔 · 太古魔尊」（1.32x 巨型威压 + 像素级同步劫眼 + 顶部独立 DOM 血条零遮挡）
export function drawSwordDemonBoss(ctx, e, glowGold, glowViolet, glowCrimson, assets) {
  const atlas = getVfxSprites();
  const scale = getBossVisualScale(e);
  ctx.save();
  ctx.translate(e.x, e.y);

  // 背后巨型紫金魔轮光晕与旋转法阵
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (glowViolet) {
    ctx.globalAlpha = 0.78;
    ctx.drawImage(glowViolet, -154 * scale, -154 * scale, 308 * scale, 308 * scale);
  }
  ctx.rotate(e.phase * 0.36);
  ctx.strokeStyle = 'rgba(218, 128, 255, 0.68)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, 86 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 206, 108, 0.48)';
  ctx.lineWidth = 1.5;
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

  // 厚涂太古魔尊原画精灵（1.32x 宏伟压迫感）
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

  // 魔尊「紫霄魔甲」护罩（预烘焙贴图，零每帧渐变分配）
  if (e.armor > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(-e.phase * 0.45);
    const hexSz = 240 * scale;
    ctx.drawImage(atlas.hexBoss, -hexSz * 0.5, -hexSz * 0.5, hexSz, hexSz);
    ctx.restore();
  } else if (e.vulnTimer > 0) {
    drawFractureOverlay(ctx, 84 * scale, e.vulnTimer, e.phase);
  }
  if (e.frostMarked > 0) drawFrostMarkOverlay(ctx, 90 * scale, e.frostMarked, e.phase);
  ctx.restore();

  // 三枚环绕「劫」眼（调用与 game.js 完全一致的 getBossNodeGeometry！）
  for (let i = 0; i < e.nodes.length; i++) {
    const node = e.nodes[i];
    if (!node.alive) continue;
    const g = getBossNodeGeometry(e, i);
    ctx.save();
    ctx.translate(g.x, g.y);
    if (glowCrimson) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.80;
      const gs = g.r * 3.4;
      ctx.drawImage(glowCrimson, -gs * 0.5, -gs * 0.5, gs, gs);
      ctx.restore();
    }
    ctx.fillStyle = '#B82140';
    ctx.strokeStyle = '#FFF0B8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, g.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 134, 158, 0.72)';
    ctx.beginPath();
    ctx.arc(-g.r * 0.18, -g.r * 0.18, g.r * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF7E2';
    ctx.font = `bold ${Math.round(g.r * 0.72)}px "Songti SC", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('劫', 0, 1);
    ctx.restore();
  }

  // 二阶终极破阵演出：「紫霄破劫阵」（紫霄天雷柱 + 3.6s 蓄力环 + 左右护阵魔符！）
  if (e.ritual && e.ritual.active) {
    drawBossRitual(ctx, e, glowViolet, glowGold, glowCrimson);
  }
}

// 太古魔尊二阶签名技能：「紫霄破劫阵」天雷柱 + 蓄力圆环 + 左右护阵魔符
export function drawBossRitual(ctx, boss, glowViolet, glowGold, glowCrimson) {
  const rit = boss.ritual;
  if (!rit || !rit.active) return;
  const prog = Math.max(0, Math.min(1, 1 - rit.timer / rit.maxTimer));
  const pulse = 0.78 + Math.sin(boss.phase * 14) * 0.22;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. 擎天紫霄天雷柱
  const colW = 36 + prog * 28 + Math.sin(boss.phase * 22) * 5;
  const colGrad = ctx.createLinearGradient(boss.x - colW, 0, boss.x + colW, 0);
  colGrad.addColorStop(0, 'rgba(138, 42, 226, 0)');
  colGrad.addColorStop(0.24, `rgba(176, 78, 255, ${(0.36 * pulse).toFixed(2)})`);
  colGrad.addColorStop(0.5, `rgba(248, 224, 255, ${(0.72 * pulse).toFixed(2)})`);
  colGrad.addColorStop(0.76, `rgba(176, 78, 255, ${(0.36 * pulse).toFixed(2)})`);
  colGrad.addColorStop(1, 'rgba(138, 42, 226, 0)');
  ctx.fillStyle = colGrad;
  ctx.fillRect(boss.x - colW, 0, colW * 2, boss.y + 130);

  // 2. 魔尊周身 3.6s 收缩蓄力环 + 进度弧
  const chargeR = 112 * (1 - prog * 0.34);
  ctx.strokeStyle = 'rgba(214, 130, 255, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(boss.x, boss.y, chargeR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FFE488';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(boss.x, boss.y, chargeR + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * (1 - prog));
  ctx.stroke();

  // 3. 左右两道护阵魔符与雷锁连线
  for (let i = 0; i < rit.seals.length; i++) {
    const seal = rit.seals[i];
    if (!seal.alive) continue;
    const g = getBossSealGeometry(boss, i);

    // 紫金雷锁牵引线
    ctx.strokeStyle = 'rgba(218, 128, 255, 0.85)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(boss.x, boss.y);
    ctx.quadraticCurveTo((boss.x + g.x) * 0.5, (boss.y + g.y) * 0.5 - 18, g.x, g.y);
    ctx.stroke();
    ctx.strokeStyle = '#FFF0C2';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();

  // 绘制护阵魔符实体（清晰可斩的道家紫金符箓！）
  for (let i = 0; i < rit.seals.length; i++) {
    const seal = rit.seals[i];
    if (!seal.alive) continue;
    const g = getBossSealGeometry(boss, i);
    const ringPulse = 1 + Math.sin(boss.phase * 10 + i * 2) * 0.12;

    ctx.save();
    ctx.translate(g.x, g.y);

    if (glowViolet) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(glowViolet, -44, -44, 88, 88);
      ctx.restore();
    }
    if (glowGold) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.60;
      ctx.drawImage(glowGold, -32, -32, 64, 64);
      ctx.restore();
    }

    // 外圈金色瞄准斩击提示环
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#FFE896';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, g.r * ringPulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 竖版道家护阵魔符箓
    ctx.rotate(Math.sin(boss.phase * 3 + i) * 0.08);
    ctx.fillStyle = '#310E4A';
    ctx.strokeStyle = '#FFE488';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-14, -22, 28, 44, 3) : ctx.rect(-14, -22, 28, 44);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(218, 128, 255, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-10, -18, 20, 36);

    ctx.fillStyle = '#FFF2C0';
    ctx.font = 'bold 14px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('符', 0, -4);
    ctx.fillStyle = '#FF92B0';
    ctx.font = 'bold 9px "Songti SC", serif';
    ctx.fillText('可斩', 0, 12);
    ctx.restore();
  }

  // 魔尊下方简洁读秒提示（水平严格钳制在 [116, 274] 安全区，绝不截断！）
  ctx.save();
  ctx.font = 'bold 12px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = 'rgba(10, 4, 22, 0.96)';
  const label = `紫霄破劫阵 ${rit.timer.toFixed(1)}s · 斩双符破阵`;
  const labelX = Math.max(116, Math.min(390 - 116, boss.x));
  const labelY = Math.min(478, boss.y + 124);
  ctx.strokeText(label, labelX, labelY);
  ctx.fillStyle = '#FFE89E';
  ctx.fillText(label, labelX, labelY);
  ctx.restore();
}

// 周天剑涡蓄力青光环（累计绕圈 >=180° 时于圆心浮现，实时反馈蓄力进尺！）
export function drawLoopChargeRing(ctx, loopCharge, elapsedTime, glowCyan) {
  if (!loopCharge || !loopCharge.active || loopCharge.alpha <= 0.02) return;
  const a = Math.max(0, Math.min(1, loopCharge.alpha));
  const prog = Math.max(0, Math.min(1, loopCharge.progress || 0));
  const r = Math.max(38, Math.min(76, loopCharge.r || 54));

  ctx.save();
  ctx.translate(loopCharge.cx, loopCharge.cy);
  ctx.globalCompositeOperation = 'lighter';

  if (glowCyan) {
    ctx.globalAlpha = a * 0.42;
    ctx.drawImage(glowCyan, -r * 1.25, -r * 1.25, r * 2.5, r * 2.5);
  }

  // 半透明青光聚气底环
  ctx.globalAlpha = a * 0.36;
  ctx.strokeStyle = '#5EF0DA';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 实时蓄力弧（随绕圈角度平滑充盈至满环！）
  ctx.globalAlpha = a * 0.92;
  ctx.strokeStyle = prog >= 0.85 ? '#FFF2C0' : '#7BF7EC';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  const startA = -Math.PI * 0.5 + elapsedTime * 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, startA, startA + Math.PI * 2 * prog);
  ctx.stroke();

  // 内旋聚气星核
  ctx.fillStyle = '#E8FFF9';
  ctx.globalAlpha = a * 0.80;
  ctx.beginPath();
  ctx.arc(0, 0, 4 + prog * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 居中钳制提示文字「再绕半圈出剑涡」
  const tx = Math.max(116, Math.min(390 - 116, loopCharge.cx));
  const ty = Math.max(146, Math.min(620, loopCharge.cy - r - 12));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = 'bold 12px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.4;
  ctx.strokeStyle = 'rgba(4, 14, 22, 0.94)';
  ctx.strokeText('再绕半圈出剑涡', tx, ty);
  ctx.fillStyle = '#9BF9F0';
  ctx.fillText('再绕半圈出剑涡', tx, ty);
  ctx.restore();
}

// 第二签名轨迹技：「青冥裂空斩」（高速折返 / Z字斩劈出青金裂空空间刃！）
export function drawRiftSlashBeam(ctx, rs, glowCyan, glowGold) {
  const prog = 1 - rs.life / rs.maxLife;
  const flashEnv = prog < 0.14 ? (prog / 0.14) : Math.max(0, 1 - (prog - 0.14) / 0.86);
  if (flashEnv <= 0.01) return;

  const halfLen = (rs.len || 540) * 0.5 * Math.min(1, 0.35 + prog * 4.5);
  const thick = (26 + (1 - prog) * 18) * flashEnv;

  ctx.save();
  ctx.translate(rs.cx, rs.cy);
  ctx.rotate(rs.angle);

  // 1. 外层青金辉光裂空冲击带
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const outerGrad = ctx.createLinearGradient(0, -thick * 1.5, 0, thick * 1.5);
  outerGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
  outerGrad.addColorStop(0.28, `rgba(94, 240, 218, ${(0.58 * flashEnv).toFixed(3)})`);
  outerGrad.addColorStop(0.5, `rgba(255, 244, 198, ${(0.95 * flashEnv).toFixed(3)})`);
  outerGrad.addColorStop(0.72, `rgba(246, 200, 94, ${(0.60 * flashEnv).toFixed(3)})`);
  outerGrad.addColorStop(1, 'rgba(246, 200, 94, 0)');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.quadraticCurveTo(0, -thick * 1.45, halfLen, 0);
  ctx.quadraticCurveTo(0, thick * 1.45, -halfLen, 0);
  ctx.closePath();
  ctx.fill();

  // 斩点中心星爆光晕
  if (glowGold) {
    ctx.globalAlpha = flashEnv * 0.85;
    ctx.drawImage(glowGold, -72, -72, 144, 144);
  }
  if (glowCyan) {
    ctx.globalAlpha = flashEnv * 0.72;
    ctx.drawImage(glowCyan, -110, -48, 220, 96);
  }
  ctx.restore();

  // 2. 空间撕裂暗渊狭缝（营造「一剑裂虚空」高对比层次！）
  if (prog < 0.72) {
    const voidA = Math.max(0, 1 - prog / 0.72);
    ctx.save();
    ctx.globalAlpha = voidA * 0.82;
    ctx.fillStyle = '#071422';
    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.88, 0);
    ctx.quadraticCurveTo(0, -thick * 0.28, halfLen * 0.88, 0);
    ctx.quadraticCurveTo(0, thick * 0.28, -halfLen * 0.88, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 3. 炽白鎏金双刃边缘线 + 飞溅空间菱晶碎片
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = flashEnv;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.5, 4.4 * flashEnv);
  ctx.beginPath();
  ctx.moveTo(-halfLen, 0);
  ctx.lineTo(halfLen, 0);
  ctx.stroke();

  ctx.strokeStyle = '#FFE488';
  ctx.lineWidth = Math.max(1.0, 2.2 * flashEnv);
  for (let i = -3; i <= 3; i++) {
    const sx = i * 54;
    const drift = prog * 34 * (i % 2 === 0 ? 1 : -1);
    ctx.beginPath();
    ctx.moveTo(sx - 10, drift);
    ctx.lineTo(sx, drift - 4);
    ctx.lineTo(sx + 10, drift);
    ctx.lineTo(sx, drift + 4);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  ctx.restore();
}

// 回旋剑诀：「周天剑涡」（高速画圈触发青莲剑气旋涡，聚拢并连斩周边妖魔！）
export function drawSwordVortex(ctx, v, elapsedTime, glowCyan, glowGold, assets) {
  const prog = 1 - v.life / v.maxLife;
  const enter = Math.min(1, prog / 0.16);
  const fade = prog > 0.78 ? Math.max(0, (1 - prog) / 0.22) : 1;
  const alpha = enter * fade;
  if (alpha <= 0.01) return;

  const r = v.r * (0.76 + enter * 0.24);
  ctx.save();
  ctx.translate(v.x, v.y);
  ctx.globalCompositeOperation = 'lighter';

  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.72;
    ctx.drawImage(glowCyan, -r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * 0.42;
    ctx.drawImage(glowGold, -r * 0.75, -r * 0.75, r * 1.5, r * 1.5);
  }

  // 双层逆旋剑气漩涡弧
  ctx.save();
  ctx.rotate(elapsedTime * 7.8);
  ctx.globalAlpha = alpha * 0.92;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI * 0.5);
    ctx.strokeStyle = i % 2 === 0 ? '#66F5E0' : '#FFF0B8';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.92, a0, a0 + 1.12);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 255, 248, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, a0 + 0.35, a0 + 1.25);
    ctx.stroke();
  }
  ctx.restore();

  // 6 柄环绕飞旋小灵剑
  for (let i = 0; i < 6; i++) {
    const a = elapsedTime * 9.5 + (i * Math.PI) / 3;
    const sr = r * (0.68 + Math.sin(elapsedTime * 12 + i) * 0.08);
    ctx.globalAlpha = alpha * 0.92;
    drawSpiritSword(ctx, Math.cos(a) * sr, Math.sin(a) * sr, a + Math.PI * 0.52, 0.56, i % 2 === 0, null, assets);
  }

  // 中心剑涡星芯
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 7 + Math.sin(elapsedTime * 18) * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 双修化境「龙渊剑潮」：青金双灵龙盘旋贯穿战区
export function drawCelestialDragon(ctx, dr, glowCyan, glowGold, assets) {
  if (!dr || !dr.trail || dr.trail.length < 2) return;
  const alpha = Math.min(1, dr.life / 0.35);
  const gold = dr.golden;
  drawTaperedRibbon(
    ctx,
    dr.trail,
    24,
    gold ? '#D9921A' : '#189E92',
    gold ? '#FFE082' : '#5EF0DA',
    '#FFFFFF',
    alpha * 0.96
  );

  // 灵龙头星耀与护首仙剑
  const sp = gold ? glowGold : glowCyan;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (sp) {
    ctx.globalAlpha = alpha * 0.88;
    ctx.drawImage(sp, dr.x - 42, dr.y - 42, 84, 84);
  }
  ctx.restore();
  drawSpiritSword(ctx, dr.x, dr.y, dr.angle, 1.05, gold, sp, assets);
}

// 魔煞火球 / 狐火灵矢 / 弹反青莲仙珠（预烘焙魔弹核，零每帧渐变分配！）
export function drawCelestialOrb(ctx, fb, glowCyan, glowCrimson, glowGold = null, glowViolet = null) {
  const atlas = getVfxSprites();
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

  // 临近未弹反魔弹：z >= 0.56 亮起 Sekiro 黄金精准弹反双环！
  if (!fb.reflected && fb.z > 0.40) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const warnR = 25 + (1 - ((fb.phase * 0.22) % 1)) * 20;
    ctx.strokeStyle = perfectWindow ? 'rgba(255, 240, 168, 0.98)' : 'rgba(255, 130, 152, 0.78)';
    ctx.lineWidth = perfectWindow ? 3.0 : 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, warnR, 0, Math.PI * 2);
    ctx.stroke();
    if (perfectWindow) {
      ctx.strokeStyle = 'rgba(94, 240, 218, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 23, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  const coreImg = isSuper
    ? atlas.orbs.super
    : (fb.reflected ? atlas.orbs.reflected : (isFox ? atlas.orbs.fox : atlas.orbs.demon));
  ctx.drawImage(coreImg, -32, -32, 64, 64);
  ctx.restore();
}

// 法诀二特效：「青莲破云」（单次预烘焙离屏贴图旋转直贴，0 渐变分配，60fps 稳如泰山！）
export function drawLotusBurstWave(ctx, lb, glowCyan, glowGold) {
  const prog = 1 - lb.life / lb.maxLife;
  const ease = 1 - Math.pow(1 - prog, 3);
  const alpha = Math.max(0, 1 - Math.pow(prog, 1.3));
  if (alpha <= 0.01) return;

  const atlas = getVfxSprites();
  const r = 20 + ease * (lb.maxR || 110);
  const drawSz = r * 2.16;

  ctx.save();
  ctx.translate(lb.x, lb.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = lb.golden ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(sp, -r * 1.45, -r * 1.45, r * 2.9, r * 2.9);
  }

  // 外层 8 瓣预烘焙莲环
  ctx.save();
  ctx.rotate(prog * 0.65);
  ctx.globalAlpha = alpha * 0.92;
  ctx.drawImage(lb.golden ? atlas.burstGoldOuter : atlas.burstCyanOuter, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
  ctx.restore();

  // 内层 8 瓣逆旋预烘焙流金花心
  ctx.save();
  ctx.rotate(-prog * 0.85 + Math.PI / 8);
  ctx.globalAlpha = alpha * 0.95;
  ctx.drawImage(atlas.burstInner, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
  ctx.restore();

  // 炽白十字剑芒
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

// 法诀三特效：「青莲剑盾」（单次预烘焙 256x256 光莲曼陀罗双层反旋，0 渐变分配！）
export function drawLotusShield(ctx, shield, elapsedTime, glowCyan, glowGold) {
  if (!shield || shield.timer <= 0) return;
  const atlas = getVfxSprites();
  const alpha = Math.min(1, shield.timer / 0.14) * 0.96;
  const primeWindow = shield.elapsed <= 0.22;
  const r = (primeWindow ? 82 : 74) + Math.sin(elapsedTime * 16) * 3.5;
  const drawSz = r * 2.24;

  ctx.save();
  ctx.translate(shield.x, shield.y);
  ctx.globalCompositeOperation = 'lighter';

  if (glowCyan) {
    ctx.globalAlpha = alpha * 0.62;
    ctx.drawImage(glowCyan, -r * 1.5, -r * 1.5, r * 3.0, r * 3.0);
  }
  if (glowGold) {
    ctx.globalAlpha = alpha * (primeWindow ? 0.62 : 0.36);
    ctx.drawImage(glowGold, -r * 1.0, -r * 1.0, r * 2.0, r * 2.0);
  }

  // 外层 12 瓣流光碧玉莲盾
  ctx.save();
  ctx.rotate(elapsedTime * 1.9);
  ctx.globalAlpha = alpha;
  ctx.drawImage(atlas.shieldOuter, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
  ctx.restore();

  // 内层 8 瓣逆旋鎏金莲心
  ctx.save();
  ctx.rotate(-elapsedTime * 2.6);
  ctx.globalAlpha = alpha;
  ctx.drawImage(atlas.shieldInner, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
  ctx.restore();

  // 黄金精准弹反初瞬高亮锐环（前 0.22s 清晰可见）
  if (primeWindow) {
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = '#FFF5C2';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, Math.PI * 2);
    ctx.stroke();
  }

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
  const cy = designH * 0.23;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(designW * 0.5, cy);

  const halfW = 128 + enter * 42;
  const grad = ctx.createLinearGradient(-halfW - 24, 0, halfW + 24, 0);
  grad.addColorStop(0, 'rgba(8, 28, 40, 0)');
  grad.addColorStop(0.2, 'rgba(8, 28, 42, 0.86)');
  grad.addColorStop(0.8, 'rgba(8, 28, 42, 0.86)');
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
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = 'rgba(4, 12, 20, 0.96)';
  ctx.strokeText(banner.text, -76, 1);
  ctx.fillStyle = banner.golden ? '#FFF2BE' : '#C6FFF6';
  ctx.fillText(banner.text, -76, 1);
  ctx.restore();
  ctx.restore();
}

// 画布内直觉空间指引
export function drawSpatialGuides(ctx, guideState, enemies, fireballs, camActive, handVisible, elapsedTime, glowCyan, glowGold) {
  ctx.save();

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
      ctx.restore();
      const tipX = Math.max(116, Math.min(390 - 116, target.x));
      const tipY = Math.max(146, Math.min(600, target.y - 54));
      ctx.save();
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(4, 12, 20, 0.95)';
      ctx.strokeText('金钟罩！瞄准点「青莲破云」碎甲！', tipX, tipY);
      ctx.fillStyle = '#FFF4C8';
      ctx.fillText('金钟罩！瞄准点「青莲破云」碎甲！', tipX, tipY);
      ctx.restore();
    }
  }

  if (guideState.step === 2) {
    const orb = fireballs.find((f) => !f.reflected);
    if (orb) {
      const r = 34 + Math.sin(elapsedTime * 10) * 6;
      const inPerfect = orb.z >= 0.56;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = inPerfect ? '#FFF0B8' : '#5EF0DA';
      ctx.lineWidth = inPerfect ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      const tipX = Math.max(116, Math.min(390 - 116, orb.x));
      const tipY = Math.max(146, Math.min(600, orb.y - 38));
      ctx.save();
      ctx.font = 'bold 13px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(4, 12, 20, 0.95)';
      const tip = inPerfect ? '金环已亮！立刻「莲盾弹反」逆杀！' : '待金环亮起按「莲盾」精准弹反！';
      ctx.strokeText(tip, tipX, tipY);
      ctx.fillStyle = inPerfect ? '#FFF2B2' : '#BFFFEF';
      ctx.fillText(tip, tipX, tipY);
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

// 灵指针星引导印 + 「剑意内视」双侧极细冷却弧（左青莲破云 / 右莲盾弹反）+ 黄金弹反瞬闪环
export function drawGuideStar(ctx, aim, elapsedTime, glowCyan, glowGold, hudInfo = null) {
  ctx.save();
  ctx.translate(aim.x, aim.y);
  ctx.globalCompositeOperation = 'lighter';

  const sp = aim.swordSealBonus ? glowGold : glowCyan;
  if (sp) {
    ctx.globalAlpha = 0.52;
    ctx.drawImage(sp, -34, -34, 68, 68);
  }

  // 1. 内环四段旋转指针星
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

  // 2. 剑意内视：左右双侧极细技能冷却微弧（左青=青莲破云 / 右金=莲盾弹反）
  if (hudInfo) {
    const arcR = 25;
    const span = Math.PI * 0.56; // ~100° 对称纤细弧
    const lStart = Math.PI * 0.72; // 左下 -> 左上顺时针充能
    const rStart = Math.PI * 0.28; // 右下 -> 右上逆时针充能
    const lRatio = Math.max(0, Math.min(1, hudInfo.lotusReadyRatio ?? 1));
    const rRatio = Math.max(0, Math.min(1, hudInfo.shieldReadyRatio ?? 1));
    const refundFlash = hudInfo.parryRefundFlash || 0;

    ctx.lineCap = 'round';

    // 左青弧暗底轨
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = '#3C888A';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, lStart, lStart + span, false);
    ctx.stroke();

    // 左青弧充能进尺
    if (lRatio > 0.01) {
      const lEnd = lStart + span * lRatio;
      ctx.globalAlpha = lRatio >= 0.995 ? 0.88 : 0.74;
      ctx.strokeStyle = lRatio >= 0.995 ? '#7BF7EC' : '#42C8B8';
      ctx.lineWidth = lRatio >= 0.995 ? 2.3 : 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, arcR, lStart, lEnd, false);
      ctx.stroke();
      if (lRatio < 0.995) {
        ctx.fillStyle = '#E8FFF9';
        ctx.beginPath();
        ctx.arc(Math.cos(lEnd) * arcR, Math.sin(lEnd) * arcR, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 右金弧暗底轨
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = '#997A3C';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, arcR, rStart, rStart - span, true);
    ctx.stroke();

    // 右金弧充能进尺（完美弹反返半数冷却时高亮鎏金瞬充！）
    if (rRatio > 0.01) {
      const rEnd = rStart - span * rRatio;
      ctx.globalAlpha = refundFlash > 0 ? 1.0 : (rRatio >= 0.995 ? 0.90 : 0.76);
      ctx.strokeStyle = refundFlash > 0 ? '#FFFBE0' : (rRatio >= 0.995 ? '#FFE894' : '#D9A844');
      ctx.lineWidth = refundFlash > 0 ? 3.4 : (rRatio >= 0.995 ? 2.3 : 2.0);
      ctx.beginPath();
      ctx.arc(0, 0, arcR, rStart, rEnd, true);
      ctx.stroke();
      if (rRatio < 0.995) {
        ctx.fillStyle = '#FFF8DC';
        ctx.beginPath();
        ctx.arc(Math.cos(rEnd) * arcR, Math.sin(rEnd) * arcR, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. 完美弹反黄金预警闪光环：任意魔弹进入 z >= 0.56 黄金区即在准星周身脉冲闪耀！
    if (hudInfo.parryAlert) {
      const pulse = 0.65 + Math.abs(Math.sin(elapsedTime * 24)) * 0.35;
      const alertR = 31 + Math.sin(elapsedTime * 28) * 2.5;
      if (glowGold) {
        ctx.globalAlpha = 0.55 * pulse;
        ctx.drawImage(glowGold, -44, -44, 88, 88);
      }
      ctx.globalAlpha = 0.96 * pulse;
      ctx.strokeStyle = '#FFF4B8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, alertR, 0, Math.PI * 2);
      ctx.stroke();

      // 4 颗高速旋转鎏金弹反星芒提示
      ctx.save();
      ctx.rotate(-elapsedTime * 6.4);
      ctx.fillStyle = '#FFFBE4';
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI * 0.5;
        const sx = Math.cos(a) * (alertR + 3);
        const sy = Math.sin(a) * (alertR + 3);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. 底部青玉灵珠 / 微折翼：「周天剑涡」就绪 vs 冷却极简视觉指示（零遮挡、一眼感知！）
    const vReady = hudInfo.vortexReady !== false;
    const vRatio = Math.max(0, Math.min(1, hudInfo.vortexReadyRatio ?? 1));
    const gemY = arcR + 2;
    ctx.save();
    ctx.translate(0, gemY);
    if (vReady) {
      const gemPulse = 0.72 + Math.sin(elapsedTime * 5.2) * 0.28;
      // 柔和青玉菱珠
      ctx.globalAlpha = 0.92 * gemPulse;
      ctx.fillStyle = '#7BF7EC';
      ctx.beginPath();
      ctx.moveTo(0, -4.2);
      ctx.lineTo(3.8, 0);
      ctx.lineTo(0, 4.2);
      ctx.lineTo(-3.8, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // 底部极细青玉微折翼
      ctx.globalAlpha = 0.78 * gemPulse;
      ctx.strokeStyle = '#9BF9F0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, 4.5);
      ctx.lineTo(0, 8.2);
      ctx.lineTo(6, 4.5);
      ctx.stroke();
    } else {
      // 冷却中：暗青虚框 + 微缩蓄能线
      ctx.globalAlpha = 0.30;
      ctx.strokeStyle = '#56989C';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.lineTo(3.2, 0);
      ctx.lineTo(0, 3.5);
      ctx.lineTo(-3.2, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = '#5EF0DA';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 5.8, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * vRatio);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (aim.tension > 0.1) {
    const tr = Math.max(4, 17 * (1 - aim.tension * 0.7));
    ctx.strokeStyle = aim.tension > 0.62 ? '#FFF2C2' : '#5EF0DA';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, tr, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 奥义电影级演武：「万剑归宗」太虚天门金阵 + 终结太虚巨剑镇霄（压暗层已迁至全屏 beginFullBleed，零宽屏黑缝！）
export function drawUltimateHeavenGate(ctx, ultSeq, elapsedTime, glowCyan, glowGold, assets) {
  if (!ultSeq || !ultSeq.active) return;
  const p = Math.min(1, ultSeq.t / ultSeq.dur);
  const env = p < 0.14 ? p / 0.14 : (p > 0.84 ? Math.max(0, (1 - p) / 0.16) : 1);
  if (env <= 0.01) return;

  // 1. 高空旋转「万剑天门」鎏金八卦剑阵
  ctx.save();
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

  // 2. 终结技：「太虚巨剑镇霄」（t = 0.98s ~ 1.65s 从天门垂天贯落！）
  if (ultSeq.t >= 0.98) {
    const sp = Math.min(1, (ultSeq.t - 0.98) / 0.24);
    const fade = ultSeq.t > 1.34 ? Math.max(0, 1 - (ultSeq.t - 1.34) / 0.31) : 1;
    const easeDrop = 1 - Math.pow(1 - sp, 3);
    const swordY = -90 + easeDrop * 560;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const beamW = (46 + (1 - sp) * 26) * fade;
    const beamGrad = ctx.createLinearGradient(195 - beamW, 0, 195 + beamW, 0);
    beamGrad.addColorStop(0, 'rgba(94, 240, 218, 0)');
    beamGrad.addColorStop(0.28, `rgba(94, 240, 218, ${(0.42 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.5, `rgba(255, 250, 224, ${(0.95 * fade).toFixed(2)})`);
    beamGrad.addColorStop(0.72, `rgba(246, 200, 94, ${(0.48 * fade).toFixed(2)})`);
    beamGrad.addColorStop(1, 'rgba(246, 200, 94, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(195 - beamW, 0, beamW * 2, swordY + 120);

    ctx.globalAlpha = fade;
    drawSpiritSword(ctx, 195, swordY, Math.PI * 0.5, 4.35, true, glowGold, assets);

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

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = elapsedTime * 1.1 + (i * Math.PI * 2) / 7;
    const orbitR = 64 + Math.sin(elapsedTime * 2 + i) * 3.5;
    const isGold = i === 0 || i === 3;
    ctx.strokeStyle = isGold ? 'rgba(255, 224, 130, 0.55)' : 'rgba(123, 247, 236, 0.50)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, orbitR, a - 0.52, a);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, orbitR, a - 0.34, a);
    ctx.stroke();
  }
  ctx.restore();

  for (let i = 0; i < 7; i++) {
    const a = elapsedTime * 1.1 + (i * Math.PI * 2) / 7;
    const orbitR = 64 + Math.sin(elapsedTime * 2 + i) * 3.5;
    const isGold = i === 0 || i === 3;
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

/**
 * 摸摸布丁 · Round 2 毛绒公仔级羽化绒毛烘焙引擎 + 8 品种真实解剖与个性动态 + 60fps GPU 硬件加速渲染
 * - 彻底移除所有离屏画布 willReadFrequently 标志，释放浏览器 GPU 硬件加速
 * - 极速离屏羽化绒毛笔刷管线：SVG 轮廓数学采样 + 预烘焙羽化毛簇微贴图，沿 8 品种头/耳/身/爪/尾密铺柔毛绒边、
 *   多层顺向丝绒短毛、温暖接触 AO 阴影与逆光轮辉 Rim Light，彻底消除生硬矢量实线描边与硬白条！
 * - 支持双爪独立/齐举三连击掌、抛物线空接饼干瞄准区、小黄鸭澡盆帽/小蜜蜂发箍隐藏穿搭与 8 品种专属微动态
 */

const PI = Math.PI;
const TAU = PI * 2;
const { sin, cos, pow, abs, min, max, hypot, exp } = Math;
const clip = (n, a = 0, b = 1) => max(a, min(n, b));
const mix = (a, b, t) => a + (b - a) * t;

export const BREEDS = [
  {
    id: 'golden',
    name: '奶油金毛',
    nickname: '布丁',
    title: '摸摸布丁',
    personality: 'gentle',
    swatch: '#f4b357',
    swatch2: '#ffe5a5',
    pitchMul: 0.94,
    earType: 'floppy',
    headShape: 'golden',
    tailType: 'plume',
    furStyle: 'silky',
    bodyLong: 1.0,
    furBorder: '#b25e28',
    cocoa: '#49251b',
    headStops: ['#ffefba', [0.34, '#ffd482'], [0.68, '#efa44a'], [0.91, '#d57c33'], '#b65b25'],
    cheekStops: ['#ffe8a8', '#fff5d4', '#f0b66c'],
    earStops: ['#f4a848', '#dc7d2e', '#bc5b24', '#9e451e'],
    earInner: '#eba074',
    bodyStops: ['#ffe292', '#f4a644', '#d1722b', '#aa5223'],
    chestStops: ['#dc8341', '#ffd98e', '#fff0ba', '#f9c274'],
    pawStops: ['#fffee8', '#fff0be', '#ffce82', '#d78d48'],
    tailStops: ['#ffd474', '#f4a342', '#be6026'],
    tailTip: ['#fffde6', '#fff4c2', '#ffd688'],
    muzzleStops: ['#fffdec', '#fff6d2', '#ffe5ac'],
    tuftLight: '#fff0be',
    tuftMid: '#eb9a40',
    tuftDark: '#be6428',
    browCol: '#ffe8a8',
    blush: 'rgba(255,140,112,0.56)',
    nose: '#342122',
    padCol: '#ea897d',
    mark: 'blaze',
  },
  {
    id: 'shiba',
    name: '赤柴犬',
    nickname: '团子',
    title: '摸摸团子',
    personality: 'tsundere',
    swatch: '#e88b3c',
    swatch2: '#fff6e6',
    pitchMul: 1.08,
    earType: 'erectTri',
    headShape: 'shiba',
    tailType: 'curlTail',
    furStyle: 'plush',
    bodyLong: 0.98,
    furBorder: '#9e4a1c',
    cocoa: '#422017',
    headStops: ['#fbbc6c', [0.36, '#ee9440'], [0.72, '#d8732c'], [0.92, '#bc5820'], '#9c4318'],
    cheekStops: ['#fffaf0', '#fffef9', '#f6e4c6'],
    earStops: ['#e68132', '#c56022', '#9e4418', '#823414'],
    earInner: '#f7c1a8',
    bodyStops: ['#f8b15e', '#e58434', '#c56022', '#9c4318'],
    chestStops: ['#f5e6cc', '#fff9ee', '#fffefa', '#f1ddbe'],
    pawStops: ['#fffef9', '#fff5e4', '#f5e0c4', '#d8ba93'],
    tailStops: ['#ee913e', '#d06c26', '#a54a1c'],
    tailTip: ['#fffbf2', '#fff1d8', '#f4d19e'],
    muzzleStops: ['#ffffff', '#fffbf2', '#f5e6cd'],
    tuftLight: '#ffdfa8',
    tuftMid: '#e28234',
    tuftDark: '#ad5020',
    browCol: '#fff8e8',
    blush: 'rgba(255,148,128,0.52)',
    nose: '#2a1c1d',
    padCol: '#d97c74',
    mark: 'shiba',
  },
  {
    id: 'blackshiba',
    name: '豆黑柴',
    nickname: '黑豆',
    title: '摸摸黑豆',
    personality: 'tsundere',
    swatch: '#3a353e',
    swatch2: '#f5c484',
    pitchMul: 1.06,
    earType: 'erectTri',
    headShape: 'shiba',
    tailType: 'curlTail',
    furStyle: 'plush',
    bodyLong: 0.98,
    furBorder: '#24202b',
    cocoa: '#17131a',
    headStops: ['#665e6d', [0.38, '#4a4450'], [0.72, '#342f39'], [0.92, '#26222b'], '#1c1821'],
    cheekStops: ['#f8ce96', '#fce5c0', '#e4ae70'],
    earStops: ['#514a57', '#38333e', '#27232c', '#1b1820'],
    earInner: '#dca986',
    bodyStops: ['#5d5664', '#413c48', '#2c2832', '#1f1c25'],
    chestStops: ['#e0a96e', '#f6d4a2', '#fce7c6', '#e5b47c'],
    pawStops: ['#fce9ca', '#f2cd98', '#dfa86b', '#b87e48'],
    tailStops: ['#4f4955', '#35303a', '#211e27'],
    tailTip: ['#f4ce9a', '#e5b57c', '#c9935b'],
    muzzleStops: ['#fdf3de', '#f7e3bf', '#e9c590'],
    tuftLight: '#756d7e',
    tuftMid: '#433e4b',
    tuftDark: '#231f29',
    browCol: '#f6c886',
    blush: 'rgba(239,133,109,0.46)',
    nose: '#161115',
    padCol: '#b6746b',
    mark: 'shiba',
  },
  {
    id: 'samoyed',
    name: '萨摩耶',
    nickname: '糯米',
    title: '摸摸糯米',
    personality: 'snowy',
    swatch: '#ffffff',
    swatch2: '#f3e1d0',
    pitchMul: 0.96,
    earType: 'samoyedEar',
    headShape: 'samoyed',
    tailType: 'cloudTail',
    furStyle: 'fluffy',
    bodyLong: 1.03,
    furBorder: '#cbb9a6',
    cocoa: '#493228',
    headStops: ['#ffffff', [0.46, '#fffdf9'], [0.78, '#f5eee4'], [0.93, '#e7dbc9'], '#d5c5b2'],
    cheekStops: ['#ffffff', '#fffffc', '#f4ebe0'],
    earStops: ['#fdfaf5', '#f1e7db', '#e2d5c5', '#d2c2af'],
    earInner: '#f9d2ca',
    bodyStops: ['#ffffff', '#faf5ee', '#ede4d8', '#dbcebf'],
    chestStops: ['#f2e9de', '#fefbf7', '#ffffff', '#f6efe5'],
    pawStops: ['#ffffff', '#fefaf5', '#f1e8dc', '#dfd3c3'],
    tailStops: ['#fefbf7', '#f4ebe0', '#e0d4c5'],
    tailTip: ['#ffffff', '#fffffc', '#f8f2ea'],
    muzzleStops: ['#ffffff', '#fffefb', '#f6efe5'],
    tuftLight: '#ffffff',
    tuftMid: '#f6ede2',
    tuftDark: '#ddd0c0',
    browCol: '#f7eee4',
    blush: 'rgba(255,168,160,0.50)',
    nose: '#2d2122',
    padCol: '#e99894',
    mark: 'samoyed',
  },
  {
    id: 'corgi',
    name: '小柯基',
    nickname: '麻薯',
    title: '摸摸麻薯',
    personality: 'wiggle',
    swatch: '#f19c45',
    swatch2: '#fffaf0',
    pitchMul: 1.18,
    earType: 'corgiEar',
    headShape: 'corgi',
    tailType: 'nubTail',
    furStyle: 'plush',
    bodyLong: 1.12,
    furBorder: '#b25e26',
    cocoa: '#462319',
    headStops: ['#fcc170', [0.38, '#f29f48'], [0.72, '#dd7e2f'], [0.92, '#c26322'], '#a34d1b'],
    cheekStops: ['#fffcf5', '#ffffff', '#f5e8d2'],
    earStops: ['#ef9842', '#d47528', '#b5591f', '#964418'],
    earInner: '#fbc8b3',
    bodyStops: ['#f9b664', '#e68c3a', '#c96b25', '#a64f1c'],
    chestStops: ['#f4e7d2', '#fffcf5', '#ffffff', '#f5e9d5'],
    pawStops: ['#ffffff', '#fffcf4', '#f4e7d4', '#dfcbb0'],
    tailStops: ['#f4a24a', '#d97c2d', '#b85c20'],
    tailTip: ['#fffcf4', '#f9eed9', '#edd3ac'],
    muzzleStops: ['#ffffff', '#fffcf4', '#f5e9d6'],
    tuftLight: '#ffe2a8',
    tuftMid: '#e9923d',
    tuftDark: '#b65c24',
    browCol: '#fff5e2',
    blush: 'rgba(255,150,124,0.54)',
    nose: '#2c1d1e',
    padCol: '#e88b82',
    mark: 'corgi',
  },
  {
    id: 'teddy',
    name: '焦糖泰迪',
    nickname: '摩卡',
    title: '摸摸摩卡',
    personality: 'bouncy',
    swatch: '#ac6034',
    swatch2: '#e4a46e',
    pitchMul: 1.24,
    earType: 'teddyEar',
    headShape: 'teddy',
    tailType: 'pomTail',
    furStyle: 'curly',
    bodyLong: 0.94,
    furBorder: '#6e3419',
    cocoa: '#32160c',
    headStops: ['#e39a62', [0.38, '#c5763f'], [0.72, '#a15528'], [0.92, '#823f1c'], '#682e14'],
    cheekStops: ['#d1824b', '#e49e68', '#ae6131'],
    earStops: ['#b16232', '#914821', '#733517', '#5a2610'],
    earInner: '#a45930',
    bodyStops: ['#d68a53', '#b46736', '#904922', '#6f3517'],
    chestStops: ['#975026', '#c2753f', '#dc925a', '#ad6132'],
    pawStops: ['#e7a672', '#d0844e', '#ad6131', '#884520'],
    tailStops: ['#c0723d', '#9c5226', '#793918'],
    tailTip: ['#ebab78', '#d89058', '#bb6f3b'],
    muzzleStops: ['#f0ba88', '#df9b64', '#c37a45'],
    tuftLight: '#ecb27e',
    tuftMid: '#c1723d',
    tuftDark: '#823e1c',
    browCol: '#eeb37d',
    blush: 'rgba(232,110,84,0.46)',
    nose: '#25130f',
    padCol: '#c67468',
    mark: 'teddy',
  },
  {
    id: 'collie',
    name: '黑白边牧',
    nickname: '奥利奥',
    title: '摸摸奥利奥',
    personality: 'smart',
    swatch: '#2c2c35',
    swatch2: '#ffffff',
    pitchMul: 1.02,
    earType: 'tippedEar',
    headShape: 'collie',
    tailType: 'brushTail',
    furStyle: 'silky',
    bodyLong: 1.05,
    furBorder: '#21212a',
    cocoa: '#16141a',
    headStops: ['#595966', [0.38, '#3d3d49'], [0.72, '#2a2a34'], [0.92, '#202028'], '#17171f'],
    cheekStops: ['#ffffff', '#fbf9f7', '#eae5df'],
    earStops: ['#494955', '#31313b', '#212129', '#17171f'],
    earInner: '#d4a8a2',
    bodyStops: ['#535360', '#383843', '#26262f', '#1a1a22'],
    chestStops: ['#e8e4de', '#fbfaf8', '#ffffff', '#eeeae4'],
    pawStops: ['#ffffff', '#fbf9f6', '#eee9e2', '#d7d1c9'],
    tailStops: ['#44444f', '#2d2d37', '#1d1d25'],
    tailTip: ['#ffffff', '#f7f4f0', '#e4dfd8'],
    muzzleStops: ['#ffffff', '#fbf9f6', '#efeae3'],
    tuftLight: '#666675',
    tuftMid: '#3b3b47',
    tuftDark: '#1e1e26',
    browCol: '#efebe5',
    blush: 'rgba(244,156,160,0.46)',
    nose: '#171418',
    padCol: '#c9888c',
    mark: 'collie',
  },
  {
    id: 'westie',
    name: '西高地',
    nickname: '雪球',
    title: '摸摸雪球',
    personality: 'perky',
    swatch: '#fbf5ea',
    swatch2: '#e7dac5',
    pitchMul: 1.26,
    earType: 'westieEar',
    headShape: 'westie',
    tailType: 'carrotTail',
    furStyle: 'fluffy',
    bodyLong: 0.95,
    furBorder: '#c0aa90',
    cocoa: '#3a2920',
    headStops: ['#fffffc', [0.42, '#fbf5ea'], [0.76, '#f0e4d0'], [0.93, '#e1d1b2'], '#cfbda0'],
    cheekStops: ['#fffef8', '#fffffc', '#f0e3ce'],
    earStops: ['#f8efe0', '#eadcc7', '#dac8ae', '#c8b599'],
    earInner: '#f5cac1',
    bodyStops: ['#fffef8', '#f6eddc', '#e7d9c2', '#d4c3aa'],
    chestStops: ['#e9dcc7', '#fbf4e7', '#fffef9', '#f2e6d1'],
    pawStops: ['#fffef9', '#fbf3e5', '#ece0cc', '#dac9b2'],
    tailStops: ['#faf2e4', '#ecdec7', '#d8c6ab'],
    tailTip: ['#fffefa', '#fbf5ea', '#f1e5d2'],
    muzzleStops: ['#fffffc', '#fbf4e6', '#efe3ce'],
    tuftLight: '#fffffb',
    tuftMid: '#f2e5ce',
    tuftDark: '#d1bfa2',
    browCol: '#fffaef',
    blush: 'rgba(255,162,150,0.48)',
    nose: '#231b1c',
    padCol: '#e4928e',
    mark: 'westie',
  },
];

export const ACCESSORIES = [
  { id: 'scarf', label: '红波点围巾', unlock: null },
  { id: 'bow', label: '学院蝴蝶结', unlock: null },
  { id: 'daisy', label: '头顶小雏菊', unlock: null },
  { id: 'shades', label: '酷盖墨镜', unlock: null },
  { id: 'none', label: '清爽裸奔', unlock: null },
  { id: 'duck', label: '小黄鸭澡盆帽', unlock: 'bliss', hint: '完成 1 轮满心拍立得' },
  { id: 'bee', label: '小蜜蜂发箍', unlock: 'badges', hint: '达成 4 枚治愈图鉴' },
];

export const CUSHION_THEMES = [
  { id: 'mint', label: '薄荷格纹', swatch: '#a6dace', swatch2: '#fff8d4', unlock: null },
  { id: 'floral', label: '奶油碎花', swatch: '#ffecc2', swatch2: '#f48c74', unlock: 'pets', target: 8, hint: '累计撸毛 8 次解锁' },
  { id: 'sakura', label: '晚樱毛绒', swatch: '#ffd3e0', swatch2: '#fff2f6', unlock: 'polaroid', target: 1, hint: '解锁任意 1 张拍立得' },
];

export const HEAD_X = -194;
export const HEAD_Y = -22;
export const HEAD_SCALE = 0.87;

/* ==================== 全局 Path2D 与 SVG 轮廓采样器 ==================== */
const pathCache = new Map();
function getPath(d) {
  let p = pathCache.get(d);
  if (!p) {
    p = new Path2D(d);
    pathCache.set(d, p);
  }
  return p;
}

/**
 * 极速解析绝对 SVG 路径（M/L/Q/C/H/V/Z）并按等间距采样轮廓点 + 外法线 + 切线
 * 用于在 8 种犬种立体轮廓上精准密铺羽化绒毛与逆光轮辉（单轮廓耗时 < 0.3ms）
 */
function sampleSvgPath(d, stepPx = 11) {
  const tokens = d.match(/[MLQCHVZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi);
  if (!tokens) return [];

  const raw = [];
  let i = 0;
  let cmd = 'M';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;

  const num = () => parseFloat(tokens[i++]);
  const pushPt = (x, y) => {
    if (raw.length === 0 || hypot(x - raw[raw.length - 1].x, y - raw[raw.length - 1].y) > 0.5) {
      raw.push({ x, y });
    }
  };

  while (i < tokens.length) {
    const tk = tokens[i];
    if (/^[MLQCHVZ]$/i.test(tk)) {
      cmd = tk.toUpperCase();
      i++;
      if (cmd === 'Z') {
        const dist = hypot(sx - cx, sy - cy);
        const n = max(1, Math.ceil(dist / stepPx));
        for (let k = 1; k <= n; k++) {
          const u = k / n;
          pushPt(mix(cx, sx, u), mix(cy, sy, u));
        }
        cx = sx;
        cy = sy;
      }
      continue;
    }

    if (cmd === 'M') {
      cx = num();
      cy = num();
      sx = cx;
      sy = cy;
      pushPt(cx, cy);
      cmd = 'L';
    } else if (cmd === 'L') {
      const nx = num();
      const ny = num();
      const dist = hypot(nx - cx, ny - cy);
      const n = max(1, Math.ceil(dist / stepPx));
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        pushPt(mix(cx, nx, u), mix(cy, ny, u));
      }
      cx = nx;
      cy = ny;
    } else if (cmd === 'H') {
      const nx = num();
      const dist = abs(nx - cx);
      const n = max(1, Math.ceil(dist / stepPx));
      for (let k = 1; k <= n; k++) pushPt(mix(cx, nx, k / n), cy);
      cx = nx;
    } else if (cmd === 'V') {
      const ny = num();
      const dist = abs(ny - cy);
      const n = max(1, Math.ceil(dist / stepPx));
      for (let k = 1; k <= n; k++) pushPt(cx, mix(cy, ny, k / n));
      cy = ny;
    } else if (cmd === 'Q') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      const approx = hypot(x1 - cx, y1 - cy) + hypot(x2 - x1, y2 - y1);
      const n = max(2, Math.ceil(approx / stepPx));
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        const m = 1 - u;
        pushPt(
          m * m * cx + 2 * m * u * x1 + u * u * x2,
          m * m * cy + 2 * m * u * y1 + u * u * y2
        );
      }
      cx = x2;
      cy = y2;
    } else if (cmd === 'C') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      const x3 = num();
      const y3 = num();
      const approx = hypot(x1 - cx, y1 - cy) + hypot(x2 - x1, y2 - y1) + hypot(x3 - x2, y3 - y2);
      const n = max(3, Math.ceil(approx / stepPx));
      for (let k = 1; k <= n; k++) {
        const u = k / n;
        const m = 1 - u;
        pushPt(
          m * m * m * cx + 3 * m * m * u * x1 + 3 * m * u * u * x2 + u * u * u * x3,
          m * m * m * cy + 3 * m * m * u * y1 + 3 * m * u * u * y2 + u * u * u * y3
        );
      }
      cx = x3;
      cy = y3;
    } else {
      i++;
    }
  }

  const len = raw.length;
  if (len < 3) return [];

  // 计算有向面积，确保法线永远朝外
  let area2 = 0;
  for (let k = 0; k < len; k++) {
    const a = raw[k];
    const b = raw[(k + 1) % len];
    area2 += a.x * b.y - b.x * a.y;
  }
  const sign = area2 >= 0 ? 1 : -1;

  const out = new Array(len);
  for (let k = 0; k < len; k++) {
    const prev = raw[(k - 1 + len) % len];
    const cur = raw[k];
    const next = raw[(k + 1) % len];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dl = hypot(dx, dy) || 1;
    const tx = dx / dl;
    const ty = dy / dl;
    out[k] = {
      x: cur.x,
      y: cur.y,
      tx,
      ty,
      nx: sign * ty,
      ny: -sign * tx,
    };
  }
  return out;
}

function makeRng(seedStart) {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function grad(ctx, g, stops) {
  stops.forEach((v, i) => {
    if (Array.isArray(v)) g.addColorStop(v[0], v[1]);
    else g.addColorStop(i / max(1, stops.length - 1), v);
  });
  return g;
}

function lin(ctx, a, b, c, d, ...s) {
  return grad(ctx, ctx.createLinearGradient(a, b, c, d), s);
}

function rad(ctx, x, y, r, ...s) {
  return grad(ctx, ctx.createRadialGradient(x, y, 0, x, y, r), s);
}

function hexToRgba(hex, a) {
  if (!hex || hex[0] !== '#') return hex || `rgba(255,255,255,${a})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function drawPath(ctx, d, fill, stroke, width = 2) {
  const p = typeof d === 'string' ? getPath(d) : d;
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
  return p;
}

function drawOval(ctx, x, y, rx, ry, fill, rot = 0, stroke = null, width = 2) {
  ctx.beginPath();
  ctx.ellipse(x, y, max(0.5, rx), max(0.5, ry), rot, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function drawBox(ctx, x, y, w, h, r, fill, stroke = null, width = 2) {
  const p = new Path2D();
  if (typeof p.roundRect === 'function') p.roundRect(x, y, w, h, r);
  else p.rect(x, y, w, h);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(p);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }
  return p;
}

function drawDot(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, max(0.5, r), 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawShade(ctx, x, y, w, h, col, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(w, h);
  const fade = col[0] === '#'
    ? col.slice(0, 7) + '00'
    : col.replace(/,[^,]+\)$/, ',0)');
  drawDot(ctx, 0, 0, 1, rad(ctx, 0, 0, 1, col, fade));
  ctx.restore();
}

/* ==================== 离屏无 willReadFrequently GPU 烘焙工具 ==================== */
function bakeLayer(w, h, ox, oy, drawFn) {
  const scale = 0.85;
  const c = document.createElement('canvas');
  c.width = max(1, Math.round(w * scale));
  c.height = max(1, Math.round(h * scale));
  const ctx = c.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.translate(ox, oy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawFn(ctx);
  return { canvas: c, w, h, ox, oy };
}

function stampLayer(ctx, layer) {
  if (!layer) return;
  ctx.drawImage(layer.canvas, -layer.ox, -layer.oy, layer.w, layer.h);
}

/* ==================== 双笔刷羽化毛绒微贴图工厂（外缘云朵蓬松 + 内部顺滑丝绒毛流，零斑点零硬刺！） ==================== */
function makeEdgePlushBrush(hexColor, style = 'silky', maxAlpha = 0.88) {
  const isCurly = style === 'curly';
  const isFluffy = style === 'fluffy';
  const w = isCurly ? 38 : isFluffy ? 46 : 42;
  const h = isCurly ? 38 : isFluffy ? 34 : 30;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  if (isCurly) {
    // 焦糖泰迪：柔软蓬松卷毛云球微贴图
    const puffs = [
      [15, 19, 13.5, maxAlpha * 0.92],
      [25, 15, 11.2, maxAlpha * 0.82],
      [24, 24, 10.6, maxAlpha * 0.78],
      [12, 13, 8.8, maxAlpha * 0.70],
    ];
    for (const [px, py, r, a] of puffs) {
      const g = ctx.createRadialGradient(px - r * 0.22, py - r * 0.22, 0, px, py, r);
      g.addColorStop(0, hexToRgba(hexColor, a));
      g.addColorStop(0.58, hexToRgba(hexColor, a * 0.68));
      g.addColorStop(1, hexToRgba(hexColor, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    }
    return c;
  }

  // 云朵般柔和的宽羽化底晕（彻底消除锯齿与刺猬感，让边缘呈现绘本毛绒公仔的蓬松毛茸边！）
  const cy = h * 0.5;
  ctx.save();
  ctx.translate(w * 0.46, cy);
  ctx.scale(w * 0.44, h * 0.42);
  const bg = ctx.createRadialGradient(-0.1, 0, 0, 0, 0, 1);
  bg.addColorStop(0, hexToRgba(hexColor, maxAlpha * 0.84));
  bg.addColorStop(0.48, hexToRgba(hexColor, maxAlpha * 0.52));
  bg.addColorStop(0.80, hexToRgba(hexColor, maxAlpha * 0.16));
  bg.addColorStop(1, hexToRgba(hexColor, 0));
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 柔和微弧细绒梢（细腻蓬松不扎眼）
  const wisps = isFluffy
    ? [
      [8, -5.5, 38, -8.5, 4.4, 0.52],
      [7, -2.0, 42, -2.5, 5.0, 0.72],
      [7, 1.5, 43, 1.8, 5.2, 0.76],
      [8, 5.2, 37, 8.2, 4.2, 0.50],
    ]
    : [
      [8, -4.2, 35, -6.2, 3.8, 0.50],
      [7, -1.2, 39, -1.6, 4.5, 0.74],
      [7, 1.5, 39, 1.9, 4.5, 0.74],
      [8, 4.4, 34, 6.2, 3.6, 0.48],
    ];

  ctx.lineCap = 'round';
  for (const [x0, y0, x1, y1, lw, aMul] of wisps) {
    const sy0 = cy + y0;
    const sy1 = cy + y1;
    const lg = ctx.createLinearGradient(x0, sy0, x1, sy1);
    lg.addColorStop(0, hexToRgba(hexColor, 0));
    lg.addColorStop(0.28, hexToRgba(hexColor, maxAlpha * aMul));
    lg.addColorStop(0.75, hexToRgba(hexColor, maxAlpha * aMul * 0.45));
    lg.addColorStop(1, hexToRgba(hexColor, 0));
    ctx.strokeStyle = lg;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, sy0);
    ctx.quadraticCurveTo((x0 + x1) * 0.52, (sy0 + sy1) * 0.5 - 1.2, x1, sy1);
    ctx.stroke();
  }
  return c;
}

/**
 * 内部顺向丝绒细毛刷（无中心实心圆斑，纯细丝叠织，呈现温润毛绒公仔短毛肌理！）
 */
function makeVelvetSilkBrush(hexColor, style = 'silky', maxAlpha = 0.72) {
  const isCurly = style === 'curly';
  if (isCurly) return makeEdgePlushBrush(hexColor, 'curly', maxAlpha * 0.76);

  const w = 52;
  const h = 22;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const cy = h * 0.5;
  ctx.lineCap = 'round';

  const strands = [
    [4, -5.0, 44, -4.2, 2.2, 0.48],
    [2, -2.2, 48, -1.6, 2.6, 0.78],
    [3, 0.4, 50, 0.8, 2.8, 0.88],
    [2, 2.8, 47, 3.2, 2.5, 0.72],
    [5, 5.2, 43, 5.6, 2.0, 0.44],
  ];
  for (const [x0, y0, x1, y1, lw, aMul] of strands) {
    const sy0 = cy + y0;
    const sy1 = cy + y1;
    const lg = ctx.createLinearGradient(x0, sy0, x1, sy1);
    lg.addColorStop(0, hexToRgba(hexColor, 0));
    lg.addColorStop(0.28, hexToRgba(hexColor, maxAlpha * aMul));
    lg.addColorStop(0.72, hexToRgba(hexColor, maxAlpha * aMul * 0.76));
    lg.addColorStop(1, hexToRgba(hexColor, 0));
    ctx.strokeStyle = lg;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x0, sy0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5, (sy0 + sy1) * 0.5 - 1.4, x1, sy1);
    ctx.stroke();
  }
  return c;
}

function createBreedBrushes(breed) {
  const st = breed.furStyle || 'silky';
  const bodyTopCol = breed.bodyStops[0];
  const bodyMidCol = breed.bodyStops[1];
  const bodyDeepCol = breed.bodyStops[2];
  const earToneCol = breed.earStops[1] || breed.tuftMid;
  return {
    light: makeEdgePlushBrush(breed.tuftLight, st, 0.88),
    mid: makeEdgePlushBrush(breed.tuftMid, st, 0.88),
    dark: makeEdgePlushBrush(breed.tuftDark, st, 0.86),
    cheek: makeEdgePlushBrush(breed.cheekStops[0], st, 0.90),
    cheekMid: makeEdgePlushBrush(breed.cheekStops[1], st, 0.88),
    edge: makeEdgePlushBrush(breed.furBorder, st, 0.44),
    rim: makeEdgePlushBrush('#fffcf0', st === 'curly' ? 'fluffy' : st, 0.68),
    // 同色系丝绒内部细毛刷（零花斑点，呈现逼真顺毛毛流！）
    silkLight: makeVelvetSilkBrush(bodyTopCol, st, 0.65),
    silkMid: makeVelvetSilkBrush(bodyMidCol, st, 0.68),
    silkDark: makeVelvetSilkBrush(bodyDeepCol, st, 0.64),
    silkEar: makeVelvetSilkBrush(earToneCol, st, 0.64),
    silkCheek: makeVelvetSilkBrush(breed.cheekStops[1], st, 0.66),
  };
}

function stampTuft(ctx, brush, x, y, ang, sx = 1, sy = 1, alpha = 0.85) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalAlpha = alpha;
  const bw = brush.width * sx;
  const bh = brush.height * sy;
  ctx.drawImage(brush, -bw * 0.36, -bh * 0.5, bw, bh);
  ctx.restore();
}

/**
 * 沿轮廓采样点密铺柔软蓬松毛边（顺向贴合毛流，柔和云朵绒感，绝不炸刺！）
 */
function stampContourFringe(ctx, pts, rng, pickBrush, opts = {}) {
  const {
    outOffset = 1.0,
    flowMix = 0.72,
    scaleMin = 0.72,
    scaleMax = 1.08,
    alphaMin = 0.54,
    alphaMax = 0.86,
    stride = 1,
    flowFn = null,
    onlyRim = false,
  } = opts;

  for (let i = 0; i < pts.length; i += stride) {
    const pt = pts[i];
    if (onlyRim) {
      const sunDot = pt.nx * -0.45 + pt.ny * -0.89;
      if (sunDot < 0.30) continue;
      const rimA = clip((sunDot - 0.30) / 0.70, 0, 1) * (0.34 + rng() * 0.26);
      // 逆光轮辉沿毛流顺向扫过轮廓，不再竖直立起！
      let ang;
      if (flowFn) {
        const fv = flowFn(pt);
        ang = Math.atan2(mix(pt.ny, fv.y, 0.78), mix(pt.nx, fv.x, 0.78)) + (rng() - 0.5) * 0.18;
      } else {
        ang = Math.atan2(pt.ty, pt.tx) + (rng() - 0.5) * 0.16;
      }
      const sc = mix(scaleMin, scaleMax, rng());
      stampTuft(ctx, pickBrush(pt, i), pt.x + pt.nx * outOffset, pt.y + pt.ny * outOffset, ang, sc, sc * 0.88, rimA);
      continue;
    }

    const brush = pickBrush(pt, i);
    if (!brush) continue;
    let dirX = pt.nx;
    let dirY = pt.ny;
    if (flowFn) {
      const fv = flowFn(pt);
      const fl = hypot(fv.x, fv.y) || 1;
      dirX = mix(pt.nx, fv.x / fl, flowMix);
      dirY = mix(pt.ny, fv.y / fl, flowMix);
    } else {
      dirX = mix(pt.nx, pt.tx, flowMix * 0.65);
      dirY = mix(pt.ny, pt.ty, flowMix * 0.65);
    }
    const ang = Math.atan2(dirY, dirX) + (rng() - 0.5) * 0.24;
    const sc = mix(scaleMin, scaleMax, rng());
    const sy = sc * (0.88 + rng() * 0.22);
    const al = mix(alphaMin, alphaMax, rng());
    const px = pt.x + pt.nx * outOffset + (rng() - 0.5) * 2.4;
    const py = pt.y + pt.ny * outOffset + (rng() - 0.5) * 2.4;
    stampTuft(ctx, brush, px, py, ang, sc, sy, al);
  }
}

/* ==================== 共享预烘焙精灵（按需惰性烘焙，首屏极速 <0.9s，全 GPU！） ==================== */
let sharedSprites = null;
const lazySpriteCache = Object.create(null);

const LAZY_SPRITE_BUILDERS = {
  scarf: () => bakeLayer(440, 260, 210, 40, (ctx) => {
    drawShade(ctx, 0, 152, 186, 44, 'rgba(66,24,14,0.22)');
    drawPath(ctx, 'M122 133Q206 126 218 158Q202 196 144 160L162 208Q112 205 110 147Z', '#d54b36', '#a03827', 2.4);
    const cloth = drawPath(
      ctx,
      'M-181 112Q-158 52 0 96Q152 60 173 115C139 173 45 191 8 207Q-1 212-15 205Q-156 162-181 112Z',
      lin(ctx, 0, 125, 0, 215, '#992c21', '#df4935', '#ff7550'),
      '#a3361f',
      3.0
    );
    ctx.save();
    ctx.clip(cloth);
    for (let i = -5; i < 6; i++) drawDot(ctx, 31 * i, 181 - abs(i) * 10, 4.4, '#ffe8aa');
    drawShade(ctx, -40, 118, 120, 42, 'rgba(255,234,196,0.26)', -0.08);
    ctx.restore();
  }),
  tag: () => bakeLayer(60, 60, 30, 30, (ctx) => {
    drawDot(ctx, 0, 0, 21, '#c96632');
    drawOval(ctx, -1, -3, 20, 20, lin(ctx, -9, -20, 15, 14, '#fff297', '#ffca43', '#ffa02f'), 0, '#ffdf6b', 2);
    drawPawIcon(ctx, -1, -2, 0.75, '#ac6224');
  }),
  bow: () => bakeLayer(270, 100, 135, 45, (ctx) => {
    drawPath(ctx, 'M-120-26Q0 8 120-26L114-6Q0 28-114-6Z', '#31557c', '#1e3754', 2.4);
    drawPath(ctx, 'M0 10L-58-22Q-72 10-54 38Z', '#e05344', '#942e25', 2.4);
    drawPath(ctx, 'M0 10L58-22Q72 10 54 38Z', '#e05344', '#942e25', 2.4);
    drawOval(ctx, 0, 10, 16, 14, '#f37556', 0, '#942e25', 2.4);
  }),
  daisy: () => bakeLayer(96, 96, 48, 48, (ctx) => {
    drawShade(ctx, 2, 12, 26, 12, 'rgba(72,38,16,0.22)');
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * PI) / 4);
      drawOval(ctx, 0, -19, 8.8, 16, '#fffef4', 0, '#e0cfa8', 1.4);
      ctx.restore();
    }
    drawDot(ctx, 0, 0, 12, '#ffc738');
    drawDot(ctx, -3, -3, 4.2, '#fff4b4');
  }),
  shades: () => bakeLayer(330, 110, 165, 50, (ctx) => {
    drawPath(ctx, 'M-150-10H156', null, '#231f24', 7);
    for (const s of [-1, 1]) {
      drawBox(ctx, s < 0 ? -140 : 20, -34, s < 0 ? 120 : 128, 74, [18, 18, 42, 42], lin(ctx, 0, -34, 0, 40, '#3b3947', '#17161e'), '#d8a94c', 3.6);
      drawPath(ctx, s < 0 ? 'M-120-16L-86 14' : 'M40-16L74 14', null, 'rgba(255,255,255,0.34)', 7);
    }
  }),
  duckHat: () => bakeLayer(210, 170, 105, 116, (ctx) => {
    drawShade(ctx, 0, 22, 74, 18, 'rgba(66,34,16,0.24)');
    drawPath(ctx, 'M-64 8C-68 30 68 30 64 8L56-16H-56Z', lin(ctx, 0, -16, 0, 28, '#95dcff', '#58b7e8', '#3c96ca'), '#2e7ba8', 2.4);
    drawOval(ctx, 0, -16, 62, 14, '#bcebff', 0, '#4498c9', 2.2);
    const foams = [[-44, -18, 16], [-24, -24, 18], [0, -20, 19], [25, -24, 18], [45, -18, 15], [-34, -8, 12], [36, -8, 12]];
    for (const [fx, fy, fr] of foams) {
      drawDot(ctx, fx, fy, fr, rad(ctx, fx - fr * 0.25, fy - fr * 0.25, fr, '#ffffff', '#e6f7ff', '#c9ecff'));
    }
    drawOval(ctx, 2, -26, 36, 25, rad(ctx, -8, -36, 42, '#fff59e', '#ffd942', '#f2aa1e'), -0.04, '#c77c12', 2.0);
    drawPath(ctx, 'M-10-26Q10-34 26-22Q12-12-10-18Z', '#ffe45e', '#d68c16', 1.8);
    drawDot(ctx, -16, -54, 22, rad(ctx, -22, -62, 26, '#fff7b0', '#ffda44', '#f0a61c'));
    drawOval(ctx, -16, -54, 22, 22, null, 0, '#c77c12', 2.0);
    drawPath(ctx, 'M-20-75Q-16-86-8-79Q-10-89-2-78', null, '#f2a81c', 3.4);
    drawOval(ctx, -38, -51, 12, 6.2, lin(ctx, -46, -56, -32, -46, '#ff9848', '#f06328'), -0.1, '#a83d14', 1.8);
    drawDot(ctx, -24, -58, 3.8, '#281814');
    drawDot(ctx, -25.4, -59.4, 1.4, '#ffffff');
    drawOval(ctx, -16, -48, 5.2, 3.2, 'rgba(255,126,112,0.58)');
    for (const [bx, by, br] of [[44, -48, 9], [58, -68, 6.5], [-52, -44, 7.5]]) {
      drawDot(ctx, bx, by, br, 'rgba(235,250,255,0.58)');
      drawOval(ctx, bx, by, br, br, null, 0, 'rgba(255,255,255,0.88)', 1.5);
      drawDot(ctx, bx - br * 0.32, by - br * 0.32, br * 0.26, '#ffffff');
    }
  }),
  beeBand: () => bakeLayer(260, 100, 130, 82, (ctx) => {
    drawPath(ctx, 'M-112 8C-92-54 92-54 112 8', null, '#a86016', 16);
    drawPath(ctx, 'M-112 8C-92-54 92-54 112 8', null, '#ffd24c', 11.5);
    drawPath(ctx, 'M-102-4C-76-48 76-48 102-4', null, 'rgba(255,250,206,0.72)', 3.6);
  }),
  beeBob: () => bakeLayer(84, 110, 42, 92, (ctx) => {
    drawPath(ctx, 'M0 0C-6-22 10-42 0-62', null, '#4d2b18', 4.6);
    drawOval(ctx, -14, -74, 11, 7, 'rgba(244,252,255,0.82)', -0.55, 'rgba(182,216,232,0.8)', 1.5);
    drawOval(ctx, 14, -74, 11, 7, 'rgba(244,252,255,0.82)', 0.55, 'rgba(182,216,232,0.8)', 1.5);
    drawOval(ctx, 0, -64, 17, 15, rad(ctx, -5, -70, 20, '#fff4a3', '#ffd238', '#eba11c'), 0, '#8a4c12', 2.0);
    ctx.save();
    const clipP = new Path2D();
    clipP.ellipse(0, -64, 16, 14, 0, 0, TAU);
    ctx.clip(clipP);
    drawBox(ctx, -18, -68, 36, 4.5, 2, '#4a2614');
    drawBox(ctx, -18, -59, 36, 4.2, 2, '#4a2614');
    ctx.restore();
    drawDot(ctx, -6, -66, 2.2, '#24140e');
    drawDot(ctx, 6, -66, 2.2, '#24140e');
    drawOval(ctx, -10, -61, 3.2, 2, 'rgba(255,124,112,0.65)');
    drawOval(ctx, 10, -61, 3.2, 2, 'rgba(255,124,112,0.65)');
  }),
  biscuit: () => bakeLayer(108, 68, 54, 34, (ctx) => {
    drawShade(ctx, 0, 3, 44, 24, 'rgba(255,232,160,0.48)');
    const bone = 'M-22-9C-30-16-42-8-38 2C-42 12-30 20-22 11L22 11C30 20 42 12 38 2C42-8 30-16 22-9Z';
    drawPath(ctx, bone, lin(ctx, 0, -14, 0, 18, '#ffe9a4', '#f4bb5a', '#d28632'), '#9b581c', 2.5);
    drawPath(ctx, 'M-16 1H16', null, '#fff5ce', 3.2);
    drawDot(ctx, -26, -3, 2.4, '#c77c2c');
    drawDot(ctx, 26, 5, 2.2, '#c77c2c');
  }),
  bellBody: () => bakeLayer(100, 118, 50, 30, (ctx) => {
    drawPath(ctx, 'M-7 0Q0-18 7 0', null, '#d94232', 4);
    drawPath(ctx, 'M0 4L-21-9Q-26 6-14 14Z', '#e84d3b', '#96231a', 2.2);
    drawPath(ctx, 'M0 4L21-9Q26 6 14 14Z', '#e84d3b', '#96231a', 2.2);
    drawPath(ctx, 'M-4 8Q-13 24-18 32M4 8Q13 24 18 32', null, '#d63e2e', 3.5);
    drawOval(ctx, 0, 6, 7, 6, '#ff6b52', 0, '#96231a', 2);
    drawDot(ctx, 0, 36, 28, rad(ctx, -9, 25, 38, '#fff8c4', '#ffd652', '#e89e24', '#b36414'));
    drawOval(ctx, 0, 36, 28, 28, null, 0, '#9e5514', 2.4);
    drawPath(ctx, 'M-27 36Q0 42 27 36', null, '#b86d1c', 2.4);
    drawPath(ctx, 'M-26 33Q0 39 26 33', null, 'rgba(255,242,176,0.72)', 1.8);
    drawPath(ctx, 'M-13 48Q0 55 13 48', null, '#592b0c', 3.4);
    drawDot(ctx, 0, 48, 5.8, '#4f250a');
    drawOval(ctx, -10, 24, 7.5, 4.2, 'rgba(255,253,240,0.82)', -0.55);
  }),
};

function getLazySprite(key) {
  if (!lazySpriteCache[key] && LAZY_SPRITE_BUILDERS[key]) {
    lazySpriteCache[key] = LAZY_SPRITE_BUILDERS[key]();
  }
  return lazySpriteCache[key];
}

const IDLE_WARM_KEYS = Object.keys(LAZY_SPRITE_BUILDERS);
let idleWarmCursor = 0;

/**
 * 空闲帧每次仅预热 1 个次级配件/道具精灵，首屏 0 阻塞且切换零卡顿
 */
export function warmNextIdleSprite() {
  while (idleWarmCursor < IDLE_WARM_KEYS.length) {
    const key = IDLE_WARM_KEYS[idleWarmCursor++];
    if (!lazySpriteCache[key]) {
      lazySpriteCache[key] = LAZY_SPRITE_BUILDERS[key]();
      return true;
    }
  }
  return false;
}

function getSharedSprites() {
  if (sharedSprites) return sharedSprites;

  const makeRadialSprite = (size, colCenter, colMid, colEdge) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    const r = size * 0.5;
    const g = gctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, colCenter);
    if (colMid) g.addColorStop(0.55, colMid);
    g.addColorStop(1, colEdge);
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, size, size);
    return c;
  };

  // 核心首屏必用精灵（极快烘焙 < 4ms）
  const eyeSocket = bakeLayer(108, 114, 54, 57, (ctx) => {
    drawShade(ctx, 0, 2, 46, 48, 'rgba(64,26,14,0.22)');
    drawOval(ctx, 0, 0, 39, 43, '#2d191b', 0, '#4e2014', 2.4);
    drawPath(ctx, 'M-40-6C-36-50 27-60 40-10', null, '#3e1a12', 4.8);
  });

  const irisCanvas = document.createElement('canvas');
  irisCanvas.width = 96;
  irisCanvas.height = 96;
  const ictx = irisCanvas.getContext('2d');
  ictx.translate(48, 48);
  drawOval(ictx, 0, 4, 37, 38, lin(ictx, 0, -24, 0, 40, '#221719', '#45231b', '#b55520', '#f4a84c'));
  drawOval(ictx, 0, -3, 29, 31, lin(ictx, 0, -30, 0, 30, '#362629', '#191217', '#26171e'));
  drawPath(ictx, 'M-23 22Q-10 37 15 29', null, 'rgba(255,194,102,0.74)', 3);
  drawOval(ictx, -10, -16, 18, 13, 'rgba(130,98,90,0.36)', -0.25);

  const tongueSprite = bakeLayer(84, 96, 42, 22, (ctx) => {
    drawPath(ctx, 'M-35 4Q-35-14 0-13Q34-14 35 4L34 32C35 66 -33 70 -35 34Z', lin(ctx, 0, -12, 0, 62, '#c83d48', '#fc787b', '#ff9b94'), '#943a30', 2.5);
    drawPath(ctx, 'M0-1Q2 9 1 25', null, '#d54f5c', 3.2);
    drawOval(ctx, -18, 46, 7, 3.1, '#ffc4aa', 0.68);
  });

  const sheenRibbon = bakeLayer(220, 170, 110, 85, (ctx) => {
    ctx.rotate(-0.32);
    const g = ctx.createLinearGradient(-90, 0, 90, 0);
    g.addColorStop(0, 'rgba(255,250,218,0)');
    g.addColorStop(0.35, 'rgba(255,252,226,0.45)');
    g.addColorStop(0.5, 'rgba(255,255,242,0.82)');
    g.addColorStop(0.65, 'rgba(255,248,214,0.42)');
    g.addColorStop(1, 'rgba(255,248,214,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 92, 64, 0, 0, TAU);
    ctx.fill();
  });

  sharedSprites = {
    shadow: makeRadialSprite(64, 'rgba(54,26,14,0.50)', 'rgba(54,26,14,0.16)', 'rgba(54,26,14,0)'),
    warmGlow: makeRadialSprite(64, 'rgba(255,246,204,0.88)', 'rgba(255,214,136,0.34)', 'rgba(255,214,136,0)'),
    mintGlow: makeRadialSprite(64, 'rgba(138,244,206,0.78)', 'rgba(124,242,200,0.24)', 'rgba(124,242,200,0)'),
    coralGlow: makeRadialSprite(64, 'rgba(255,148,128,0.82)', 'rgba(255,125,107,0.28)', 'rgba(255,125,107,0)'),
    eyeSocket,
    iris: irisCanvas,
    tongueSprite,
    sheenRibbon,
    get scarf() { return getLazySprite('scarf'); },
    get tag() { return getLazySprite('tag'); },
    get bow() { return getLazySprite('bow'); },
    get daisy() { return getLazySprite('daisy'); },
    get shades() { return getLazySprite('shades'); },
    get duckHat() { return getLazySprite('duckHat'); },
    get beeBand() { return getLazySprite('beeBand'); },
    get beeBob() { return getLazySprite('beeBob'); },
    get biscuit() { return getLazySprite('biscuit'); },
    get bellBody() { return getLazySprite('bellBody'); },
  };
  return sharedSprites;
}

function stampSoftShadow(ctx, x, y, rx, ry, alpha = 0.72) {
  const sp = getSharedSprites().shadow;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sp, x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
}

function stampWarmGlow(ctx, x, y, rx, ry, alpha = 0.5) {
  const sp = getSharedSprites().warmGlow;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(sp, x - rx, y - ry, rx * 2, ry * 2);
  ctx.restore();
}

export function drawPawIcon(ctx, x, y, s, col, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(s, s);
  drawPath(ctx, 'M-14 6Q-17 14-8 13Q0 11 8 13Q17 14 14 6C9 0 6-4 0-4S-10 1-14 6', col);
  for (const i of [-1, 1]) {
    drawOval(ctx, i * 5, -10, 3.8, 5.3, col, i * 0.13);
    drawOval(ctx, i * 14, -4.5, 3.6, 4.7, col, i * 0.44);
  }
  ctx.restore();
}

export function drawHeartShape(ctx, x, y, s, col, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.scale(s, s);
  drawPath(ctx, 'M0 13C-34-6-10-23 0-10C10-23 34-6 0 13', col);
  ctx.restore();
}

/* ==================== 8 品种毛绒公仔级离屏烘焙（零硬实线描边，耗时 < 35ms！） ==================== */
export function buildBreedRig(breed) {
  const rng = makeRng(breed.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 23));
  const brushes = createBreedBrushes(breed);
  const isCurly = breed.furStyle === 'curly';
  const isFluffy = breed.furStyle === 'fluffy';
  const isLightCoat = breed.id === 'samoyed' || breed.id === 'westie';

  // 1. 头部毛绒公仔立体烘焙（增加四周羽化绒边余量，绝不裁切呆毛与颊毛）
  const head = bakeLayer(564, 504, 282, 284, (ctx) => {
    let hullPath;
    if (breed.headShape === 'shiba' || breed.headShape === 'corgi') {
      hullPath = 'M-44-202C-10-218 10-218 44-202C144-190 198-126 206-44Q232 4 242 46Q224 108 164 138Q96 174 0 174Q-96 174-164 138Q-224 108-242 46Q-232 4-206-44C-198-126-144-190-44-202Z';
    } else if (breed.headShape === 'samoyed') {
      hullPath = 'M-56-214Q-24-242 0-226Q24-242 56-214C152-206 218-136 226-44Q254 8 248 64Q228 134 156 164Q84 192 0 190Q-84 192-156 164Q-228 134-248 64Q-254 8-226-44C-218-136-152-206-56-214Z';
    } else if (breed.headShape === 'teddy') {
      hullPath = 'M-64-224Q-32-262 0-248Q32-262 64-224Q112-234 148-196Q204-174 214-114Q246-74 234-18Q254 34 224 84Q208 136 154 156Q98 188 0 184Q-98 188-154 156Q-208 136-224 84Q-254 34-234-18Q-246-74-214-114Q-204-174-148-196Q-112-234-64-224Z';
    } else if (breed.headShape === 'westie') {
      hullPath = 'M-48-210Q-26-246 0-224Q26-246 48-210Q104-228 138-184Q194-182 204-120Q248-84 228-24Q262 24 224 72Q234 128 172 146Q118 184 52 174Q0 194-52 174Q-118 184-172 146Q-234 128-224 72Q-262 24-228-24Q-248-84-204-120Q-194-182-138-184Q-104-228-48-210Z';
    } else if (breed.headShape === 'collie') {
      hullPath = 'M-44-214Q0-232 44-214C144-200 198-136 202-46Q222 14 212 66Q188 124 128 152Q68 176 0 176Q-68 176-128 152Q-188 124-212 66Q-222 14-202-46C-198-136-144-200-44-214Z';
    } else {
      hullPath = 'M-46-214Q-53-232-70-238Q-33-243-13-226Q-12-246-22-252Q7-250 21-227Q47-235 61-227L47-218C152-210 202-144 205-54Q214-12 226 14L215 10Q232 36 236 62L224 58Q218 102 172 130L176 116Q116 174 0 174Q-118 174-174 120L-169 132Q-210 112-226 70L-236 78Q-234 44-220 26L-232 34Q-224 2-210-26C-212-136-150-202-46-214Z';
    }

    const pts = sampleSvgPath(hullPath, isCurly ? 13 : 11);
    const headFlow = (pt) => (pt.y < -150 ? { x: pt.x * 0.6, y: -0.9 } : { x: pt.x * 0.85, y: 0.72 + abs(pt.x) * 0.002 });
    const pickHeadEdgeCol = (pt) => {
      if (pt.y > 18 && (breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie' || isLightCoat || breed.id === 'golden')) {
        return brushes.cheek;
      }
      if (pt.y < -82 && pt.x < 105) return brushes.light;
      if (pt.x > 130 || pt.y > 95) return brushes.dark;
      return brushes.mid;
    };

    // Pass 1：轮廓外缘柔和绒毛阴影与蓬松毛边（顺向柔融，完全替代硬描边！）
    stampContourFringe(ctx, pts, rng, () => brushes.edge, {
      outOffset: 2.8,
      flowMix: 0.72,
      scaleMin: isFluffy ? 0.96 : 0.80,
      scaleMax: isFluffy ? 1.30 : 1.12,
      alphaMin: isLightCoat ? 0.24 : 0.34,
      alphaMax: isLightCoat ? 0.44 : 0.54,
      flowFn: headFlow,
    });
    stampContourFringe(ctx, pts, rng, pickHeadEdgeCol, {
      outOffset: 1.2,
      flowMix: 0.76,
      scaleMin: isFluffy ? 0.94 : 0.80,
      scaleMax: isFluffy ? 1.28 : 1.14,
      alphaMin: 0.68,
      alphaMax: 0.92,
      flowFn: headFlow,
    });

    // Pass 2：3D 立体球体暖光渐变底色
    const hull = drawPath(ctx, hullPath, rad(ctx, -48, -126, 330, ...breed.headStops));
    ctx.save();
    ctx.clip(hull);

    // 立体顶光 + 暖暗面 + 薄荷软垫环境反光（无任何硬白弧线）
    drawShade(ctx, -108, -148, 205, 146, 'rgba(255,253,238,0.44)', -0.52);
    drawShade(ctx, 208, -56, 94, 228, 'rgba(38,16,8,0.20)', -0.15);
    drawShade(ctx, -214, -52, 78, 206, 'rgba(38,16,8,0.14)', 0.1);
    drawShade(ctx, 0, 176, 214, 68, 'rgba(130,204,190,0.22)', 0);

    // 颊部浅色绒毛过渡区（向两侧宽展至 ±290，彻底消除萨摩耶/西高地宽脸颊边缘硬切线！）
    drawPath(
      ctx,
      'M-285-16C-202 82-104 4-54 14Q-2 26 48 16C122-6 184 74 285-22L300 132L210 212H-296Z',
      lin(ctx, 0, 10, 2, 180, ...breed.cheekStops)
    );

    if (breed.mark === 'corgi' || breed.mark === 'collie') {
      drawPath(ctx, 'M-34-238Q0-218 34-238L24 28H-24Z', lin(ctx, 0, -220, 0, 28, '#ffffff', '#fbf5ea'));
    }
    if (breed.mark === 'shiba') {
      drawShade(ctx, 0, 76, 236, 128, breed.cheekStops[1]);
      for (const s of [-1, 1]) {
        drawOval(ctx, s * 86, -96, 25, 15.5, breed.browCol, -s * 0.22);
      }
    }
    if (breed.mark === 'blaze') {
      drawShade(ctx, -4, -64, 88, 162, 'rgba(255,244,206,0.50)');
    }
    if (breed.mark === 'samoyed' || breed.mark === 'westie') {
      drawShade(ctx, 0, 96, 258, 124, 'rgba(255,255,255,0.68)');
    }

    // 腮红与立体眼窝柔和 AO
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      drawShade(ctx, 146, 44, 46, 27, breed.blush, -0.13);
      drawShade(ctx, 102, -32, 68, 70, 'rgba(64,29,16,0.13)');
      ctx.restore();
    }

    // Pass 3：内部顺向丝绒细毛密织（使用低对比同色系 silk 笔刷，零花斑点且极速烘焙！）
    const headCount = isCurly ? 115 : 120;
    for (let i = 0; i < headCount; i++) {
      const a = rng() * TAU;
      const dist = 88 + pow(rng(), 0.72) * 155;
      const tx = cos(a) * dist * 1.04;
      const ty = sin(a) * dist * 0.90 - 16;
      if (abs(tx) < 126 && ty > -66 && ty < 60) continue;
      const dir = Math.atan2(ty + 46, tx) + (rng() - 0.5) * 0.28;
      const isCheekZone = ty > 24 && (breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie' || ty > 62);
      const b = isCheekZone
        ? brushes.silkCheek
        : (ty < -68 && tx < 95 ? brushes.silkLight : (tx > 120 ? brushes.silkDark : brushes.silkMid));
      const sc = isCurly ? 0.74 + rng() * 0.48 : 0.78 + rng() * 0.50;
      stampTuft(ctx, b, tx, ty, dir, sc, sc * 0.94, isCurly ? 0.36 + rng() * 0.22 : 0.22 + rng() * 0.16);
    }

    // 双色交界处缝合柔绒毛（消除色块硬线）
    if (breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie') {
      for (let i = 0; i < 28; i++) {
        const u = (i / 27) * 2 - 1;
        const bx = u * 224;
        const by = 18 + sin(abs(u) * PI) * 20 + (rng() - 0.5) * 14;
        if (abs(bx) < 95 && by < 36) continue;
        stampTuft(ctx, i % 2 ? brushes.cheek : brushes.silkMid, bx, by, Math.atan2(by + 30, bx), 0.76 + rng() * 0.28, 0.88, 0.38);
      }
    }

    // 头顶呆毛蓬松柔毛簇
    for (let i = 0; i < 12; i++) {
      const cx = -62 + i * 11.2 + (rng() - 0.5) * 7;
      const cy = -212 - sin((i / 11) * PI) * 20 + (rng() - 0.5) * 7;
      stampTuft(ctx, i % 3 === 0 ? brushes.rim : brushes.light, cx, cy, -PI * 0.5 + (cx / 180) * 0.65, 0.72 + rng() * 0.32, 0.85, 0.58);
    }

    ctx.restore();

    // Pass 4：柔润轮廓融合绒边 + 暖金逆光轮辉 Rim Light
    stampContourFringe(ctx, pts, rng, pickHeadEdgeCol, {
      outOffset: -1.5,
      flowMix: 0.78,
      scaleMin: 0.70,
      scaleMax: 1.06,
      alphaMin: 0.50,
      alphaMax: 0.82,
      flowFn: headFlow,
    });
    stampContourFringe(ctx, pts, rng, () => brushes.rim, {
      outOffset: 0.5,
      scaleMin: 0.70,
      scaleMax: 1.04,
      flowFn: headFlow,
      onlyRim: true,
    });
  });

  // 2. 7 种解剖耳型毛绒烘焙（顺滑垂坠/挺括绒耳 + 耳道长绒毛，零花斑零扎刺！）
  const ear = bakeLayer(248, 458, 74, 186, (ctx) => {
    const et = breed.earType;
    let outerPath;
    let innerPath = null;
    if (et === 'erectTri') {
      outerPath = 'M-38 28C-34-44-4-126 36-152C76-124 104-38 92 48Q44 76-18 58Z';
      innerPath = 'M-12 24C-8-26 12-90 36-112C62-84 74-24 64 34Q28 50-12 24Z';
    } else if (et === 'corgiEar') {
      outerPath = 'M-46 34C-54-56-6-162 56-168C118-162 142-56 106 54Q46 84-26 62Z';
      innerPath = 'M-16 28C-20-38 14-120 52-126C90-120 104-36 78 40Q32 58-16 28Z';
    } else if (et === 'samoyedEar') {
      outerPath = 'M-42 32C-40-36-6-118 38-132C82-120 106-38 90 48Q40 76-22 60Z';
      innerPath = 'M-14 22C-10-20 12-80 38-92C60-78 72-20 62 32Q26 48-14 22Z';
    } else if (et === 'westieEar') {
      outerPath = 'M-26 26C-22-36 4-112 32-128C62-112 78-36 68 38Q28 56-18 44Z';
      innerPath = 'M-6 20C-4-20 14-76 32-92C48-76 56-20 48 28Q20 38-6 20Z';
    } else if (et === 'tippedEar') {
      outerPath = 'M-40 24C-34-44 6-114 58-114C108-114 148-44 134 26Q108 42 86 18Q72 58 18 58Q-22 58-40 24Z';
      innerPath = 'M-14 18C-8-28 22-74 58-74C88-74 108-32 96 14Q64 34 18 38Z';
    } else if (et === 'teddyEar') {
      outerPath = 'M-34 8C-4-20 34-16 64 4Q112 28 118 82Q138 134 106 178Q74 218 24 202Q-24 212-34 156Q-50 106-22 64Q-42 34-34 8Z';
    } else {
      outerPath = 'M-36 10C-8-18 22-16 48 2C116 42 138 124 144 186Q148 218 126 238C104 266 56 276 22 256C-10 238-20 202-12 132C2 76-14 22-36 10Z';
    }

    const epts = sampleSvgPath(outerPath, isCurly ? 13 : 11);
    const isFloppy = !innerPath;
    const earFlow = () => (isFloppy ? { x: 0.22, y: 0.97 } : { x: 0.25, y: -0.94 });

    stampContourFringe(ctx, epts, rng, () => brushes.edge, {
      outOffset: 2.2,
      flowMix: 0.78,
      scaleMin: 0.68,
      scaleMax: 1.02,
      alphaMin: isLightCoat ? 0.24 : 0.34,
      alphaMax: isLightCoat ? 0.44 : 0.56,
      flowFn: earFlow,
    });
    stampContourFringe(ctx, epts, rng, (pt) => (pt.y < -30 ? brushes.light : (pt.y > 140 ? brushes.dark : brushes.mid)), {
      outOffset: 1.0,
      flowMix: 0.80,
      scaleMin: isFloppy ? 0.82 : 0.66,
      scaleMax: isFloppy ? 1.16 : 0.96,
      alphaMin: 0.66,
      alphaMax: 0.90,
      flowFn: earFlow,
    });

    const ep = drawPath(ctx, outerPath, lin(ctx, -20, -140, 110, 240, ...breed.earStops));
    ctx.save();
    ctx.clip(ep);
    if (innerPath) {
      drawPath(ctx, innerPath, lin(ctx, 20, -110, 40, 40, breed.earInner, 'rgba(255,244,234,0.88)'));
      drawShade(ctx, 36, -12, 34, 62, 'rgba(130,52,32,0.14)');
      for (let i = 0; i < 9; i++) {
        stampTuft(ctx, brushes.cheek, -12 + i * 9.5, 34 - i * 2.5, -0.82 + i * 0.16, 0.72 + rng() * 0.24, 0.88, 0.74);
      }
    } else {
      drawShade(ctx, 84, 125, 86, 175, 'rgba(255,255,240,0.26)', -0.22);
      drawShade(ctx, 4, 148, 52, 155, 'rgba(42,16,8,0.22)', 0.05);
      // 垂耳顺向丝绒耳毛（同色系柔和垂顺，彻底告别斑点！）
      const cnt = isCurly ? 44 : 52;
      for (let i = 0; i < cnt; i++) {
        const y = 8 + rng() * 238;
        const x = -14 + rng() * 142;
        const b = isCurly
          ? (x > 64 ? brushes.mid : brushes.dark)
          : (x > 72 && y < 130 ? brushes.silkMid : (x < 24 ? brushes.silkDark : brushes.silkEar));
        stampTuft(ctx, b, x, y, 1.44 + (rng() - 0.5) * 0.26, 0.84 + rng() * 0.42, 0.92, isCurly ? 0.42 : 0.28);
      }
    }
    ctx.restore();

    stampContourFringe(ctx, epts, rng, (pt) => (pt.y > 140 ? brushes.dark : brushes.mid), {
      outOffset: -1.0,
      flowMix: 0.82,
      scaleMin: 0.62,
      scaleMax: 0.94,
      alphaMin: 0.46,
      alphaMax: 0.76,
      flowFn: earFlow,
    });
    stampContourFringe(ctx, epts, rng, () => brushes.rim, {
      outOffset: 0.4,
      scaleMin: 0.60,
      scaleMax: 0.92,
      flowFn: earFlow,
      onlyRim: true,
    });
  });

  // 3. 长脊背身体 + 软糯后爪 + 蓬松胸毛围脖（顺向丝绒毛流，零斑点零刺猬边！）
  const backBody = bakeLayer(704, 404, 348, 142, (ctx) => {
    const isCorgi = breed.id === 'corgi';
    const bodyPath = isCorgi
      ? 'M-214 14C-152-66-36-96 86-102C212-108 320-52 340 52C358 134 320 202 226 208C98 216-74 214-224 194C-292 180-300 90-214 14Z'
      : 'M-198 10C-144-70-40-100 72-106C190-112 290-54 318 54C336 134 298 200 212 206C92 214-68 212-214 194C-280 180-288 88-198 10Z';

    const bpts = sampleSvgPath(bodyPath, isCurly ? 14 : 12);
    const bodyFlow = (pt) => ({ x: 0.95, y: 0.16 + clip((pt.y + 80) / 300, -0.18, 0.34) });
    const pickBodyEdgeCol = (pt) => {
      if (pt.y > 125 && (breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie' || isLightCoat)) {
        return brushes.cheek;
      }
      if (pt.x < -120 && (breed.id === 'corgi' || breed.id === 'collie' || breed.id === 'samoyed')) {
        return brushes.cheek;
      }
      if (pt.y < -52) return brushes.light;
      if (pt.y > 110) return brushes.dark;
      return brushes.mid;
    };

    // Pass 1：身体顺向毛绒轮廓（紧贴毛流，蓬松柔软如公仔！）
    stampContourFringe(ctx, bpts, rng, () => brushes.edge, {
      outOffset: 2.6,
      flowMix: 0.80,
      scaleMin: 0.86,
      scaleMax: 1.22,
      alphaMin: isLightCoat ? 0.24 : 0.32,
      alphaMax: isLightCoat ? 0.42 : 0.52,
      flowFn: bodyFlow,
    });
    stampContourFringe(ctx, bpts, rng, pickBodyEdgeCol, {
      outOffset: 1.2,
      flowMix: 0.82,
      scaleMin: 0.86,
      scaleMax: 1.24,
      alphaMin: 0.68,
      alphaMax: 0.92,
      flowFn: bodyFlow,
    });

    // Pass 2：身体体积渐变底色 + 品种毛色斑纹 + 柔和环境 AO
    const bh = drawPath(ctx, bodyPath, lin(ctx, -120, -112, 150, 214, ...breed.bodyStops));
    ctx.save();
    ctx.clip(bh);

    drawShade(ctx, 68, -68, 240, 78, 'rgba(255,253,234,0.40)', 0.05);
    drawShade(ctx, 250, 16, 92, 78, 'rgba(255,250,230,0.24)', -0.32);

    if (breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie') {
      drawPath(
        ctx,
        'M318 144C244 108 144 126 38 134C-66 140-168 102-258 106L-282 230H358Z',
        lin(ctx, 0, 114, 0, 222, breed.cheekStops[0], breed.cheekStops[1], breed.cheekStops[2])
      );
    }

    if (breed.id === 'corgi' || breed.id === 'collie' || breed.id === 'samoyed') {
      drawPath(
        ctx,
        'M-266 26C-194-44-112-84-54-92C-38-18-62 76-94 148C-164 166-238 148-278 102Z',
        lin(ctx, -220, -40, -90, 140, '#ffffff', breed.cheekStops[1])
      );
    }

    if (isCorgi) {
      drawShade(ctx, 294, 48, 78, 96, 'rgba(255,248,232,0.56)', -0.2);
      drawShade(ctx, 246, 128, 76, 52, 'rgba(130,52,20,0.16)', 0.25);
    }

    drawShade(ctx, 206, 116, 128, 88, 'rgba(42,18,10,0.15)', -0.25);
    drawShade(ctx, 44, 196, 290, 56, 'rgba(42,18,10,0.26)', 0);
    drawShade(ctx, 44, 178, 265, 44, 'rgba(130,210,196,0.22)', 0);
    drawShade(ctx, -152, 42, 102, 134, 'rgba(42,18,10,0.20)', -0.2);

    // Pass 3：165 簇同色系丝绒顺毛细丝叠织（极速烘焙 + 清晰自然毛流！）
    const bodyCount = isCurly ? 150 : 168;
    for (let i = 0; i < bodyCount; i++) {
      const tx = -245 + rng() * 565;
      const ty = -94 + rng() * 288;
      const ang = 0.08 + (ty + 80) * 0.0020 + (rng() - 0.5) * 0.20;
      let b;
      if ((breed.id === 'corgi' || breed.id === 'collie' || breed.id === 'samoyed') && tx < -88 && ty < 135) {
        b = brushes.silkCheek;
      } else if ((breed.mark === 'shiba' || breed.mark === 'corgi' || breed.mark === 'collie') && ty > 116) {
        b = brushes.silkCheek;
      } else if (ty < -42) {
        b = brushes.silkLight;
      } else if (ty > 78) {
        b = brushes.silkDark;
      } else {
        b = rng() > 0.5 ? brushes.silkMid : brushes.silkDark;
      }
      const sc = isCurly ? 0.78 + rng() * 0.48 : 0.96 + rng() * 0.58;
      const al = isCurly ? 0.32 + rng() * 0.20 : 0.20 + rng() * 0.16;
      stampTuft(ctx, b, tx, ty, ang, sc, sc * 0.92, al);
    }

    ctx.restore();

    // Pass 4：脊背融合绒边 + 顺向暖金背脊逆光丝绒（柔润扫光，零刺猬感零硬白条！）
    stampContourFringe(ctx, bpts, rng, pickBodyEdgeCol, {
      outOffset: -1.4,
      flowMix: 0.84,
      scaleMin: 0.76,
      scaleMax: 1.14,
      alphaMin: 0.50,
      alphaMax: 0.82,
      flowFn: bodyFlow,
    });
    stampContourFringe(ctx, bpts, rng, () => brushes.rim, {
      outOffset: 0.4,
      scaleMin: 0.76,
      scaleMax: 1.12,
      flowFn: bodyFlow,
      onlyRim: true,
    });

    // 融合烘焙圆润毛绒后爪与柔和接触影（底部圆润饱满无杂刺！）
    drawShade(ctx, 228, 204, 78, 24, 'rgba(55,28,16,0.34)');
    ctx.save();
    ctx.translate(230, 176);
    ctx.rotate(0.05);
    ctx.scale(0.76, 0.58);
    const bpStr = 'M-83 19C-95-13-59-66-5-64Q57-65 82-16C97 11 83 43 55 43Q36 55 14 48Q-13 61-37 46Q-71 50-83 19Z';
    const bpPts = sampleSvgPath(bpStr, 12);
    stampContourFringe(ctx, bpPts, rng, (pt) => (pt.y < -12 ? brushes.cheek : null), { outOffset: 0.4, flowMix: 0.82, scaleMin: 0.48, scaleMax: 0.72, alphaMin: 0.45, alphaMax: 0.72 });
    const bp = drawPath(ctx, bpStr, rad(ctx, -16, -44, 112, ...breed.pawStops));
    ctx.save();
    ctx.clip(bp);
    drawShade(ctx, -36, -21, 46, 34, 'rgba(255,255,245,0.56)', -0.35);
    drawShade(ctx, 14, 48, 74, 24, 'rgba(54,22,10,0.18)', 0);
    ctx.restore();
    drawPath(ctx, 'M-36 46Q-46 26-38 12M14 47Q6 32 14 13M55 42Q67 33 61 20', null, hexToRgba(breed.furBorder, 0.46), 2.4);
    ctx.restore();

    // 融合烘焙蓬松立体胸毛围脖（顺向柔软垂坠绒毛！）
    const chestStr = 'M-82 54C-56 142-106 202-158 212L-154 202Q-202 225-256 214L-250 222Q-312 212-318 158L-306 68Z';
    const cpts = sampleSvgPath(chestStr, 11);
    drawShade(ctx, -196, 206, 116, 28, 'rgba(54,26,14,0.22)');
    drawPath(ctx, chestStr, lin(ctx, -195, 82, -195, 222, ...breed.chestStops));
    stampContourFringe(ctx, cpts, rng, (pt) => (pt.y > 130 ? brushes.cheek : brushes.light), {
      outOffset: 1.0,
      flowMix: 0.82,
      scaleMin: 0.72,
      scaleMax: 1.08,
      alphaMin: 0.52,
      alphaMax: 0.84,
      flowFn: () => ({ x: 0.08, y: 0.98 }),
    });
    for (let i = 0; i < 28; i++) {
      const cx = -290 + rng() * 200;
      const cy = 96 + rng() * 108;
      stampTuft(ctx, brushes.silkCheek, cx, cy, PI * 0.5 + (rng() - 0.5) * 0.35, 0.78 + rng() * 0.32, 0.9, 0.36);
    }
  });

  // 4. 7 种毛绒尾巴解剖烘焙（零硬实线，满载蓬松羽毛感！）
  const tail = bakeLayer(264, 324, 48, 236, (ctx) => {
    const tt = breed.tailType;
    let tailPath = '';
    let tipPath = '';
    if (tt === 'curlTail') {
      tailPath = 'M-18 32C12-48 86-118 136-74C182-32 146 52 84 46C34 40 36-24 80-22C108-20 112 12 88 18C62 24 44-4 64-24C22-4-2 52-18 54Z';
    } else if (tt === 'nubTail') {
      tailPath = 'M-16 14C12-34 74-36 86 6C96 42 54 74 12 62Q-12 52-16 14Z';
    } else if (tt === 'pomTail') {
      tailPath = 'M-12 24Q-4-28 32-44Q56-76 96-54Q132-44 122-4Q138 30 98 50Q66 76 28 56Q-8 62-12 24Z';
    } else if (tt === 'cloudTail') {
      tailPath = 'M-18 38C-10-46 32-124 94-156Q136-180 172-136Q204-90 176-28Q158 34 86 58Q24 72-18 58Z';
    } else if (tt === 'carrotTail') {
      tailPath = 'M-14 40C4-26 24-118 58-158C88-142 98-46 74 28Q46 64-14 58Z';
    } else if (tt === 'brushTail') {
      tailPath = 'M-14 36C24-12 88-46 132-138Q168-114 156-56Q144 12 72 48Q24 66-14 56Z';
      tipPath = 'M86-70Q114-102 132-138Q168-114 156-56Q134-34 94-36Z';
    } else {
      tailPath = 'M-12 34C12-41 80-60 86-153Q98-140 99-125Q125-144 125-203Q167-179 163-118L174-138Q200-62 144 2Q90 57-12 57Z';
      tipPath = 'M72-89Q88-128 86-153L100-124Q128-158 125-203Q169-169 161-116L174-137Q186-88 168-49L162-68Q124-43 98-49L111-53Q85-53 60-33Z';
    }

    const tpts = sampleSvgPath(tailPath, isCurly ? 13 : 10);
    const pickTailBrush = (pt) => {
      if (tt === 'brushTail' && pt.y < -52) return brushes.cheek;
      if (tt === 'plume' && pt.y < -60) return brushes.light;
      if (tt === 'cloudTail' || tt === 'carrotTail') return brushes.light;
      return pt.y < -20 ? brushes.light : brushes.mid;
    };

    stampContourFringe(ctx, tpts, rng, () => brushes.edge, {
      outOffset: 3.5,
      scaleMin: 0.72,
      scaleMax: 1.15,
      alphaMin: isLightCoat ? 0.30 : 0.40,
      alphaMax: isLightCoat ? 0.48 : 0.62,
    });
    stampContourFringe(ctx, tpts, rng, pickTailBrush, {
      outOffset: 2.0,
      flowMix: 0.45,
      scaleMin: 0.80,
      scaleMax: 1.28,
      alphaMin: 0.66,
      alphaMax: 0.92,
      flowFn: () => ({ x: 0.65, y: -0.75 }),
    });

    let fillGrad;
    if (tt === 'curlTail') fillGrad = rad(ctx, 84, -32, 118, breed.tailTip[0], breed.tailStops[0], breed.tailStops[1], breed.tailStops[2]);
    else if (tt === 'nubTail') fillGrad = rad(ctx, 32, 0, 68, breed.tailTip[0], breed.tailStops[0], breed.tailStops[1]);
    else if (tt === 'pomTail') fillGrad = rad(ctx, 56, -12, 88, breed.tailTip[0], breed.tailStops[0], breed.tailStops[1]);
    else if (tt === 'cloudTail') fillGrad = rad(ctx, 88, -74, 155, '#ffffff', breed.tailStops[0], breed.tailStops[1]);
    else if (tt === 'carrotTail') fillGrad = lin(ctx, 24, -155, 58, 52, breed.tailTip[0], breed.tailStops[0], breed.tailStops[1]);
    else fillGrad = lin(ctx, 60, -180, 96, 52, ...breed.tailStops);

    const tp = drawPath(ctx, tailPath, fillGrad);
    ctx.save();
    ctx.clip(tp);
    if (tipPath) {
      drawPath(ctx, tipPath, lin(ctx, 114, -195, 126, -38, ...breed.tailTip));
    }
    if (tt === 'curlTail') {
      drawShade(ctx, 96, -42, 60, 50, 'rgba(255,252,236,0.48)', -0.4);
      drawOval(ctx, 86, -8, 34, 26, breed.tailTip[0], 0.3);
    } else {
      drawShade(ctx, 72, -62, 74, 68, 'rgba(255,255,244,0.46)');
    }
    const tStrands = isCurly ? 36 : 48;
    for (let i = 0; i < tStrands; i++) {
      const tx = -8 + rng() * 175;
      const ty = -170 + rng() * 225;
      const tb = isCurly ? (i % 2 ? brushes.light : brushes.mid) : (ty < -60 ? brushes.silkCheek : brushes.silkMid);
      stampTuft(ctx, tb, tx, ty, -0.78 + (rng() - 0.5) * 0.42, 0.72 + rng() * 0.38, 0.9, isCurly ? 0.38 : 0.28);
    }
    ctx.restore();

    stampContourFringe(ctx, tpts, rng, pickTailBrush, {
      outOffset: -0.8,
      flowMix: 0.76,
      scaleMin: 0.66,
      scaleMax: 1.04,
      alphaMin: 0.46,
      alphaMax: 0.78,
      flowFn: () => ({ x: 0.65, y: -0.75 }),
    });
    stampContourFringe(ctx, tpts, rng, () => brushes.rim, {
      outOffset: 0.6,
      scaleMin: 0.62,
      scaleMax: 0.96,
      flowFn: () => ({ x: 0.65, y: -0.75 }),
      onlyRim: true,
    });
  });

  // 5. 软糯毛绒前爪（仅上腕有绒毛袖口，掌底圆润饱满 Q 弹绝不扎刺！）
  const paw = bakeLayer(264, 214, 132, 102, (ctx) => {
    drawShade(ctx, 0, 48, 110, 34, 'rgba(55,28,16,0.40)');
    const pawStr = 'M-83 19C-95-13-59-66-5-64Q57-65 82-16C97 11 83 43 55 43Q36 55 14 48Q-13 61-37 46Q-71 50-83 19Z';
    const ppts = sampleSvgPath(pawStr, 11);
    // 仅在脚腕上方边缘柔和过渡绒毛，掌底保持软糯肉团圆弧
    stampContourFringe(ctx, ppts, rng, (pt) => (pt.y < -6 ? brushes.edge : null), { outOffset: 1.8, flowMix: 0.80, scaleMin: 0.52, scaleMax: 0.78, alphaMin: 0.22, alphaMax: 0.38, flowFn: () => ({ x: 0, y: 1 }) });
    stampContourFringe(ctx, ppts, rng, (pt) => (pt.y < -6 ? brushes.cheek : null), { outOffset: 0.8, flowMix: 0.82, scaleMin: 0.54, scaleMax: 0.82, alphaMin: 0.55, alphaMax: 0.82, flowFn: () => ({ x: 0, y: 1 }) });
    const pp = drawPath(ctx, pawStr, rad(ctx, -16, -44, 112, ...breed.pawStops));
    ctx.save();
    ctx.clip(pp);
    drawShade(ctx, -36, -21, 48, 34, 'rgba(255,255,245,0.56)', -0.35);
    drawShade(ctx, 20, 46, 76, 28, 'rgba(60,24,10,0.20)', 0);
    for (let i = 0; i < 18; i++) {
      stampTuft(ctx, brushes.silkCheek, -62 + rng() * 128, -46 + rng() * 68, 1.48 + (rng() - 0.5) * 0.28, 0.58 + rng() * 0.26, 0.85, 0.26);
    }
    ctx.restore();
    // 柔和绒爪指缝影（半透明暖棕，饱满不僵硬）
    drawPath(ctx, 'M-36 46Q-46 26-38 12M14 47Q6 32 14 13M55 42Q67 33 61 20', null, hexToRgba(breed.furBorder, 0.48), 2.5);
  });

  // 6. 击掌专用举起肉垫爪（顺绒圆润轮廓 + 粉嫩软糖肉垫）
  const raisedPaw = bakeLayer(224, 224, 112, 112, (ctx) => {
    const rpStr = 'M-68 18C-82-22-48-76 2-74C54-72 82-22 68 24C56 64 26 78-4 76C-38 74-58 52-68 18Z';
    const rpts = sampleSvgPath(rpStr, 11);
    stampContourFringe(ctx, rpts, rng, () => brushes.edge, { outOffset: 1.8, flowMix: 0.82, scaleMin: 0.54, scaleMax: 0.78, alphaMin: 0.26, alphaMax: 0.44 });
    stampContourFringe(ctx, rpts, rng, () => brushes.cheek, { outOffset: 0.8, flowMix: 0.84, scaleMin: 0.56, scaleMax: 0.82, alphaMin: 0.60, alphaMax: 0.86 });
    const palm = drawPath(ctx, rpStr, rad(ctx, -10, -20, 96, ...breed.pawStops));
    ctx.save();
    ctx.clip(palm);
    drawShade(ctx, -20, -34, 48, 36, 'rgba(255,255,248,0.52)');
    ctx.restore();
    const padCol = breed.padCol || '#ea8d84';
    drawPath(ctx, 'M-30 22Q-34 48-12 44Q2 38 16 44Q36 48 30 22C20 4 12-6 0-6S-20 4-30 22Z', padCol, '#a64d47', 1.8);
    drawOval(ctx, -6, 16, 8, 5, 'rgba(255,235,230,0.52)', -0.3);
    for (const [bx, by, rot] of [[-38, -14, -0.35], [-14, -34, -0.12], [14, -34, 0.12], [38, -14, 0.35]]) {
      drawOval(ctx, bx, by, 13, 17, padCol, rot, '#a64d47', 1.6);
      drawOval(ctx, bx - 3, by - 5, 4, 6, 'rgba(255,238,234,0.48)', rot);
    }
  });

  // 7. 预烘焙软绒嘴套与湿润小黑鼻
  const muzzleFluff = bakeLayer(256, 176, 128, 62, (ctx) => {
    const smileLift = (breed.id === 'samoyed' || breed.id === 'shiba' || breed.id === 'corgi') ? -6 : 0;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      drawShade(ctx, 44, 30, 56, 44, 'rgba(72,34,16,0.12)');
      drawPath(ctx, 'M-5-21C21-36 89-22 92 24C98 68 42 90 0 52Z', rad(ctx, 28, 0, 91, ...breed.muzzleStops));
      // 柔和绒毛嘴套边缘点缀
      stampTuft(ctx, brushes.cheek, 76, 18, 0.35, 0.56, 0.65, 0.55);
      stampTuft(ctx, brushes.cheek, 66, 42, 0.65, 0.52, 0.62, 0.50);
      drawPath(ctx, `M0 47Q36 ${80 + smileLift} 74 ${50 + smileLift}L79 ${44 + smileLift}`, null, breed.cocoa, 5.4);
      drawDot(ctx, 79, 44 + smileLift, 3.2, breed.cocoa);
      for (const pt of [[46, 25], [59, 17], [60, 34]]) {
        drawDot(ctx, pt[0], pt[1], 2.3, hexToRgba(breed.furBorder, 0.65));
      }
      ctx.restore();
    }
    drawPath(ctx, 'M0 18V47', null, breed.cocoa, 4.5);
  });

  const noseSprite = bakeLayer(130, 96, 65, 44, (ctx) => {
    drawShade(ctx, 0, 18, 54, 20, 'rgba(84,37,16,0.34)');
    drawPath(ctx, 'M-45-8C-43-31 41-31 45-8Q49 6 22 23Q1 40-23 22Q-48 5-45-8Z', lin(ctx, 0, -27, 2, 31, '#6c443c', breed.nose, '#1c151a'), '#341915', 2.8);
    drawOval(ctx, -12, -12, 19, 6.2, '#d4ad8e', -0.1);
    drawOval(ctx, 14, -11, 6.8, 3.4, '#a67f72', 0.22);
    for (const s of [-1, 1]) drawOval(ctx, s * 26, 7, 11, 6, '#181112', -s * 0.52);
  });

  return { breed, brushes, head, ear, backBody, tail, paw, raisedPaw, muzzleFluff, noseSprite };
}

/* ==================== 60fps 零 GC 物理毛簇场（放大顺毛丝绸扫光 + 逆毛炸毛爽感！） ==================== */
export function createFurField() {
  const tufts = [];
  const rng = makeRng(20261225);

  for (let i = 0; i < 46; i++) {
    const u = i / 45;
    const x = -135 + u * 410 + (rng() - 0.5) * 26;
    const y = -88 + sin(u * PI) * -14 + (rng() - 0.35) * 140;
    tufts.push({
      zone: 'back',
      lx: x,
      ly: y,
      ax: 0.96,
      ay: 0.20 + clip((y + 60) / 220, 0, 0.30),
      sc: 0.85 + rng() * 0.45,
      rx: 0,
      ry: 0,
      vx: 0,
      vy: 0,
      loft: 0,
      sheen: 0,
      stiff: 11 + rng() * 4,
      tone: y < -24 ? 'light' : 'mid',
    });
  }

  for (let i = 0; i < 30; i++) {
    const a = -PI * 0.92 + (i / 29) * PI * 0.84;
    const r = 152 + rng() * 52;
    const lx = cos(a) * r * 1.04;
    const ly = sin(a) * r * 0.88 - 24;
    tufts.push({
      zone: 'head',
      lx,
      ly,
      ax: cos(a + 0.32),
      ay: sin(a + 0.32),
      sc: 0.80 + rng() * 0.40,
      rx: 0,
      ry: 0,
      vx: 0,
      vy: 0,
      loft: 0,
      sheen: 0,
      stiff: 12 + rng() * 4,
      tone: ly < -95 ? 'light' : 'mid',
    });
  }

  let shakeStart = -10;
  let lastAgainst = 0;
  let smoothRun = 0;
  let sheenWaveX = -260;
  let sheenIntensity = 0;
  let headSheen = 0;
  let tailPulse = 0;
  const brushQueue = [];

  function brush(x, y, dx, dy, force = 1) {
    if (brushQueue.length < 24) {
      brushQueue.push({ x, y, dx, dy, force });
    }
  }

  function triggerShake(nowT) {
    shakeStart = nowT;
  }

  function step(dt, nowT, headX, headY, headScale, bx, by) {
    lastAgainst *= exp(-dt * 3.8);
    tailPulse *= exp(-dt * 6.0);
    sheenIntensity *= exp(-dt * 1.9);
    headSheen *= exp(-dt * 2.2);
    if (sheenIntensity > 0.02) {
      sheenWaveX += dt * 420;
    }

    const st = nowT - shakeStart;
    const shaking = st >= 0 && st < 0.62;

    for (let i = 0; i < tufts.length; i++) {
      const p = tufts[i];
      let wx, wy;
      if (p.zone === 'head') {
        wx = headX + p.lx * headScale;
        wy = headY + p.ly * headScale;
      } else {
        wx = -135 + (p.lx + 135) * bx;
        wy = 90 + (p.ly - 90) * by;
      }

      for (let j = 0; j < brushQueue.length; j++) {
        const b = brushQueue[j];
        const ddx = wx - b.x;
        const ddy = wy - b.y;
        const R = 88;
        if (abs(ddx) > R || abs(ddy) > R) continue;
        const rr = (ddx * ddx + ddy * ddy) / (R * R);
        if (rr >= 1) continue;
        const fall = (1 - rr) * (1 - rr);
        const spd = hypot(b.dx, b.dy);
        if (spd > 0.3) {
          const along = (p.ax * b.dx + p.ay * b.dy) / spd;
          const against = clip(-along + 0.18);
          const combed = clip(along + 0.14);
          lastAgainst = max(lastAgainst, against * fall);
          if (combed > 0.56) {
            p.sheen = max(p.sheen, fall * combed * 1.15);
            smoothRun += dt * fall * 0.48;
            if (p.zone === 'back') {
              sheenIntensity = max(sheenIntensity, 1.0 * fall);
              sheenWaveX = mix(sheenWaveX, b.x - 20, 0.32);
            } else {
              headSheen = max(headSheen, 0.95 * fall);
            }
          }
          // 逆毛炸毛幅度显著放大，视觉爽感立现！
          p.loft = mix(p.loft, against * 1.65, clip(fall * 0.64 * b.force, 0, 0.92));
          p.rx = clip(p.rx + b.dx * fall * 0.78 * b.force, -30, 30);
          p.ry = clip(p.ry + b.dy * fall * 0.78 * b.force, -30, 30);
        }
        if (wx > 235) tailPulse = max(tailPulse, fall);
      }

      if (shaking) {
        const power = sin((PI * st) / 0.62);
        p.vx += dt * 1950 * power * sin(st * 42 + p.ly * 0.03);
        p.vy += dt * 920 * power * cos(st * 42 + p.lx * 0.025);
        p.loft *= exp(-dt * 8.5);
      }

      const k = p.stiff;
      const damp = exp(-dt * 1.35 * k);
      p.vx = (p.vx - k * k * p.rx * dt) * damp;
      p.vy = (p.vy - k * k * p.ry * dt) * damp;
      p.rx += p.vx * dt;
      p.ry += p.vy * dt;
      p.sheen *= exp(-dt * 1.85);
      p.loft *= exp(-dt * (p.loft > 0.22 ? 0.38 : 2.2));
    }

    brushQueue.length = 0;
  }

  function renderZone(ctx, zone, rig) {
    const { brushes } = rig;
    const sp = getSharedSprites();

    for (let i = 0; i < tufts.length; i++) {
      const p = tufts[i];
      if (p.zone !== zone) continue;
      const activity = abs(p.rx) + abs(p.ry) + p.loft * 22 + p.sheen * 14;
      if (activity < 0.42) continue;

      const bristled = p.loft;
      const baseAng = Math.atan2(p.ay, p.ax);
      const liftAng = zone === 'back' ? -1.78 : baseAng - 1.15;
      const ang = mix(baseAng, liftAng, clip(bristled * 0.85, 0, 1)) + p.ry * 0.025;
      const scX = p.sc * (1 + bristled * 0.68 + p.sheen * 0.24);
      const scY = p.sc * (1 + bristled * 0.44);

      const px = p.lx + p.rx * 0.48;
      const py = p.ly + p.ry * 0.48 - bristled * 10;

      // 逆毛炸毛时叠绘深色毛根投影 + 蓬松亮色翘毛簇，立体炸毛感十足！
      if (bristled > 0.28) {
        stampTuft(ctx, brushes.dark, px - 3, py + 5, ang, scX * 0.88, scY * 0.92, clip(bristled * 0.48, 0, 0.56));
      }
      const mainBrush = p.sheen > 0.28
        ? brushes.rim
        : (p.tone === 'light' || bristled > 0.45 ? brushes.light : brushes.mid);
      const alpha = clip(0.34 + bristled * 0.60 + p.sheen * 0.56, 0.28, 0.94);
      stampTuft(ctx, mainBrush, px, py, ang, scX, scY, alpha);
    }

    // 顺毛丝绸日光扫光带（从头滑向背脊的柔润暖光缎）
    if (zone === 'back' && sheenIntensity > 0.04) {
      const gx = clip(sheenWaveX, -150, 265);
      ctx.save();
      ctx.globalAlpha = clip(sheenIntensity * 0.72, 0, 0.68);
      ctx.translate(gx, -18);
      stampLayer(ctx, sp.sheenRibbon);
      ctx.restore();
      stampWarmGlow(ctx, gx, -32, 136, 62, clip(sheenIntensity * 0.55, 0, 0.50));
    }
    if (zone === 'head' && headSheen > 0.06) {
      stampWarmGlow(ctx, -12, -135, 132, 72, clip(headSheen * 0.48, 0, 0.42));
    }
  }

  return {
    brush,
    triggerShake,
    step,
    renderZone,
    get shakeStart() { return shakeStart; },
    get against() { return lastAgainst; },
    get smoothRun() { return smoothRun; },
    get tailPulse() { return tailPulse; },
    resetSmooth() { smoothRun = 0; },
  };
}

/* ==================== 表情与互动绘制（支持 8 品种个性微动态 + 双爪击掌） ==================== */

function drawEye(ctx, breed, sign, x, y, open, lookX, lookY, glee, curious, sad = 0, crave = 0, ruffled = 0) {
  const sp = getSharedSprites();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sign * 0.03);

  const browTilt = -sign * (0.07 + 0.18 * curious) + sign * (0.42 * sad + 0.28 * ruffled);
  const shibaBrowBounce = breed.id === 'blackshiba' || breed.id === 'shiba' ? sin(curious * 3) * 3.5 : 0;
  ctx.save();
  ctx.translate(0, -68 - 6 * glee - 14 * curious - 8 * crave + 7 * sad + 6 * ruffled + shibaBrowBounce);
  ctx.rotate(browTilt);
  drawOval(ctx, 0, 0, 26, 10, hexToRgba(breed.furBorder, 0.55), sign * 0.11);
  drawOval(ctx, -1, -3.5, 24, 8.5, breed.browCol, sign * 0.11);
  ctx.restore();

  if (open > 0.12) {
    ctx.save();
    ctx.scale(1 + crave * 0.058, open * (1 + crave * 0.058));

    stampLayer(ctx, sp.eyeSocket);

    const lx = lookX * 7.5;
    const ly = lookY * 6.0;
    ctx.drawImage(sp.iris, -46 + lx, -44 + ly, 92, 92);

    const r1 = 10.4 + sad * 2.4 + crave * 3.0;
    const r2 = 4.6 + sad * 1.8 + crave * 1.8;
    const r3 = 3.0 + crave * 1.3;
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.moveTo(-12 + lx + r1, -16 + ly);
    ctx.arc(-12 + lx, -16 + ly, r1, 0, TAU);
    ctx.moveTo(13 + lx + r2, 10 + ly);
    ctx.arc(13 + lx, 10 + ly, r2, 0, TAU);
    ctx.moveTo(-22 + lx + r3, -1 + ly);
    ctx.arc(-22 + lx, -1 + ly, r3, 0, TAU);
    ctx.fill();

    if (crave > 0.32) {
      ctx.strokeStyle = '#fff9d0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(10 + lx, -14 + ly); ctx.lineTo(18 + lx, -14 + ly);
      ctx.moveTo(14 + lx, -18 + ly); ctx.lineTo(14 + lx, -10 + ly);
      ctx.stroke();
    }

    if (sad > 0.18 || ruffled > 0.45) {
      ctx.save();
      ctx.globalAlpha = max(sad * 0.86, ruffled * 0.55);
      drawOval(ctx, 0, 26, 22, 7, '#e4f7ff');
      drawDot(ctx, -11, 21, 4.2, '#ffffff');
      drawDot(ctx, 12, 20, 3.4, '#ffffff');
      ctx.restore();
    }

    ctx.restore();
  } else {
    const arch = 16 + 8 * glee;
    ctx.strokeStyle = breed.cocoa;
    ctx.lineWidth = 7.6;
    ctx.beginPath();
    ctx.moveTo(-34, 6);
    ctx.quadraticCurveTo(0, -arch - 5, 34, 6);
    ctx.stroke();
    ctx.strokeStyle = breed.browCol;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-21, 12);
    ctx.quadraticCurveTo(0, 5, 21, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMuzzle(ctx, rig, t, a) {
  const { breed } = rig;
  const { joy, lick, boop, eat, sleep, chin, sniff, sad, crave, mouthOpen = 0, ruffled = 0 } = a;
  const chewWave = eat > 0.05 ? abs(sin(t * 20)) * eat : 0;
  const samoyedSmile = breed.id === 'samoyed' ? 0.14 : 0;
  const gap = (1 - sleep) * (1 - sad * 0.86) * (1 - ruffled * 0.58) * clip(
    0.42 + samoyedSmile + joy * 0.44 + crave * 0.48 + mouthOpen * 0.62 + sin(t * 4.5) * 0.05 + chin * 0.1 - chewWave * 0.35,
    0,
    1.18
  );
  const low = 61 + gap * 58;

  drawOval(ctx, 0, 76, 84, 43 + gap * 30, breed.muzzleStops[2]);

  if (gap > 0.12) {
    const sp = getSharedSprites();
    ctx.fillStyle = '#5c1f26';
    ctx.beginPath();
    ctx.moveTo(-68, 43);
    ctx.quadraticCurveTo(-54, low + 2, 0, low);
    ctx.quadraticCurveTo(58, low, 68, 42);
    ctx.lineTo(0, 23);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(0, 69);
    const tStretch = clip(gap * 1.38 + sin(t * (5 + joy * 7)) * 0.06, 0.25, 1.55);
    ctx.scale(1, tStretch);
    stampLayer(ctx, sp.tongueSprite);
    ctx.restore();
  }

  // 软萌嘴套（咀嚼与逆毛鼓腮弹性起伏）
  ctx.save();
  ctx.scale(1 + chewWave * 0.08 + ruffled * 0.05, 1 - chewWave * 0.08 + ruffled * 0.03);
  stampLayer(ctx, rig.muzzleFluff);
  ctx.restore();

  // 湿润小黑鼻
  ctx.save();
  ctx.translate(0, 3 + sin(t * 4) * 1.2 + sniff * 3.8);
  ctx.scale(1 - 0.11 * boop + sniff * 0.045, 1 - 0.21 * boop);
  stampLayer(ctx, rig.noseSprite);
  ctx.restore();

  if (lick > 0.06) {
    ctx.save();
    ctx.translate(4, 56);
    ctx.rotate(-0.14);
    ctx.scale(1, clip(lick, 0.05, 1.1));
    drawPath(ctx, 'M-30 0C-51-31-3-103 34-83Q51-70 28-50Q13-35 21 0Q-5 22-30 0', '#ff928d', '#b54540', 2.6);
    drawPath(ctx, 'M-2-23Q-8-43 8-58', null, '#de6663', 2.8);
    ctx.restore();
  }
}

/* ==================== 翻肚皮 Fever 专用毛绒软肚皮按需烘焙（首次触发 <6ms，100% 统一毛绒公仔质感！） ==================== */
function getBellyTorsoLayer(rig) {
  if (rig.bellyTorso) return rig.bellyTorso;
  const { breed, brushes } = rig;
  const rng = makeRng(breed.id.charCodeAt(0) * 997 + 131);
  const isLightCoat = breed.id === 'samoyed' || breed.id === 'westie';

  rig.bellyTorso = bakeLayer(580, 340, 290, 170, (ctx) => {
    const outerStr = 'M-212 10C-196-96-74-128 44-124C168-120 242-56 244 26C246 106 164 146 38 148C-86 150-224 114-212 10Z';
    const pts = sampleSvgPath(outerStr, 13);

    stampContourFringe(ctx, pts, rng, () => brushes.edge, {
      outOffset: 2.6,
      flowMix: 0.75,
      scaleMin: 0.84,
      scaleMax: 1.18,
      alphaMin: isLightCoat ? 0.24 : 0.34,
      alphaMax: isLightCoat ? 0.44 : 0.54,
    });
    stampContourFringe(ctx, pts, rng, (pt) => (pt.y < -30 ? brushes.light : brushes.mid), {
      outOffset: 1.2,
      flowMix: 0.78,
      scaleMin: 0.86,
      scaleMax: 1.22,
      alphaMin: 0.68,
      alphaMax: 0.92,
    });

    const bodyP = drawPath(ctx, outerStr, rad(ctx, 18, -16, 260, ...breed.bodyStops));
    ctx.save();
    ctx.clip(bodyP);

    // 蓬松浅色暖绒软肚皮大椭圆（超治愈可挠区域！）
    drawOval(ctx, 22, -4, 176, 102, rad(ctx, 10, -24, 186, '#fffef8', breed.cheekStops[1], breed.cheekStops[0], breed.cheekStops[2]));
    drawShade(ctx, 24, 6, 128, 72, 'rgba(255,168,154,0.26)');
    drawShade(ctx, 24, 134, 210, 44, 'rgba(46,20,10,0.24)');

    // 柔软顺毛肚皮旋涡细绒
    for (let i = 0; i < 64; i++) {
      const a = rng() * TAU;
      const rr = pow(rng(), 0.72);
      const tx = 20 + cos(a) * rr * 165;
      const ty = -2 + sin(a) * rr * 92;
      const ang = Math.atan2(ty * 0.5, tx - 20) + (rng() - 0.5) * 0.35;
      stampTuft(ctx, i % 3 === 0 ? brushes.silkLight : brushes.silkCheek, tx, ty, ang, 0.76 + rng() * 0.36, 0.9, 0.34);
    }

    // 软萌粉色小肚脐与暖光高光
    drawOval(ctx, 56, 22, 11, 7.5, 'rgba(232,126,118,0.44)', 0.12);
    drawShade(ctx, -18, -42, 92, 46, 'rgba(255,255,244,0.44)', -0.2);
    ctx.restore();

    stampContourFringe(ctx, pts, rng, () => brushes.rim, {
      outOffset: 0.5,
      scaleMin: 0.72,
      scaleMax: 1.04,
      onlyRim: true,
    });
  });
  return rig.bellyTorso;
}

/**
 * 6 秒「翻肚皮狂喜 Fever」仰肚蹬腿超治愈动态绘制（全 8 品种通用毛绒质感）
 */
export function drawBellyUpPuppy(ctx, rig, t, state, accId, chonkFactor, showGuide = true) {
  const { breed } = rig;
  const sp = getSharedSprites();
  const bellyLayer = getBellyTorsoLayer(rig);
  const kp = state.bellyKickPhase || t * 9.5;
  const kickAmp = 0.65 + (state.bellyKickBoost || 0) * 0.55;
  const wiggle = sin(kp * 0.5) * 0.045 * kickAmp;
  const bx = mix(1, chonkFactor, 0.44) * mix(1, breed.bodyLong, 0.6);
  const by = mix(1, chonkFactor, 0.36);

  ctx.save();
  // 翻滚弹出弹性缩放
  const bf = clip(state.bellyFever || 1, 0, 1);
  const popScale = 0.86 + 0.14 * sin(min(1, bf * 1.4) * PI * 0.5) + sin(kp) * 0.015 * kickAmp;
  ctx.translate(0, 12 + sin(kp * 0.5) * 4);
  ctx.scale(popScale, popScale);

  // 1. 绚丽暖金粉星光背景光环
  stampWarmGlow(ctx, 18, 22, 340, 210, 0.56 + sin(t * 7.5) * 0.12);

  // 2. 地面柔和接触投影
  stampSoftShadow(ctx, 18, 178, 300 * bx, 72, 0.56);

  // 3. 狂摇毛绒尾巴（从右后方露出来欢快狂甩！）
  ctx.save();
  ctx.translate(216 * bx, 96);
  ctx.rotate(0.45 + sin(kp * 1.35) * 0.42);
  ctx.scale(0.88, 0.88);
  stampLayer(ctx, rig.tail);
  ctx.restore();

  // 4. 翻过来的毛绒身体 + 蓬松软肚皮
  ctx.save();
  ctx.translate(22, 58);
  ctx.rotate(-0.07 + wiggle);
  ctx.scale(
    bx * (1 + state.squishX * 0.055 + sin(kp) * 0.025 * kickAmp),
    by * (1 - state.squishY * 0.045 - sin(kp) * 0.025 * kickAmp)
  );
  stampLayer(ctx, bellyLayer);
  ctx.restore();

  // 5. 四脚朝天蹬腿肉垫爪（后双腿狂蹬 + 前双爪胸口划水，肉垫超可爱！）
  const hindL = sin(kp) * 26 * kickAmp;
  const hindR = sin(kp + PI) * 26 * kickAmp;
  const frontL = sin(kp + 1.1) * 18 * kickAmp;
  const frontR = sin(kp + PI + 1.1) * 18 * kickAmp;

  // 右后爪（远侧）
  ctx.save();
  ctx.translate(184 * bx + hindR * 0.4, -22 + hindR * 0.7);
  ctx.rotate(0.42 + sin(kp + PI) * 0.28 * kickAmp);
  ctx.scale(0.74, 0.74);
  stampLayer(ctx, rig.raisedPaw);
  ctx.restore();

  // 左后爪（近侧）
  ctx.save();
  ctx.translate(132 * bx + hindL * 0.4, 24 + hindL * 0.65);
  ctx.rotate(0.28 + sin(kp) * 0.30 * kickAmp);
  ctx.scale(-0.78, 0.78);
  stampLayer(ctx, rig.raisedPaw);
  ctx.restore();

  // 远侧前爪
  ctx.save();
  ctx.translate(24 + frontR * 0.3, -46 + frontR * 0.5);
  ctx.rotate(0.18 + sin(kp + 2.2) * 0.24 * kickAmp);
  ctx.scale(0.70, 0.70);
  stampLayer(ctx, rig.raisedPaw);
  ctx.restore();

  // 颈部配饰（丝绒围巾或蝴蝶结）
  if (accId === 'scarf') {
    ctx.save();
    ctx.translate(-108, 32);
    ctx.rotate(-0.46 + wiggle);
    ctx.scale(0.68, 0.72);
    stampLayer(ctx, sp.scarf);
    ctx.restore();
  } else if (accId === 'bow') {
    ctx.save();
    ctx.translate(-104, 62);
    ctx.rotate(-0.42 + wiggle);
    ctx.scale(0.76, 0.76);
    stampLayer(ctx, sp.bow);
    ctx.restore();
  }

  // 6. 仰肚歪头爆笑小狗头（笑成弯月眼 + 晃动粉嫩小舌头！）
  ctx.save();
  ctx.translate(-170, 26 + sin(kp * 0.5) * 6);
  ctx.rotate(-0.24 + sin(kp * 0.45) * 0.07 * kickAmp);
  const hs = HEAD_SCALE * 0.90 * mix(1, chonkFactor, 0.32);
  ctx.scale(hs * (1 + state.squishX * 0.04), hs * (1 - state.squishY * 0.04));

  const isErect = breed.earType !== 'floppy' && breed.earType !== 'teddyEar';
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(isErect ? s * 124 : s * 148, isErect ? -168 : -154);
    ctx.rotate(-s * (0.28 + sin(kp * 0.7 + s) * 0.14 * kickAmp));
    ctx.scale(s < 0 ? -0.94 : 1.02, 1);
    stampLayer(ctx, rig.ear);
    ctx.restore();
  }

  stampLayer(ctx, rig.head);

  if (accId === 'bee') {
    ctx.save();
    ctx.translate(0, -182);
    stampLayer(ctx, sp.beeBand);
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 48, -32);
      ctx.rotate(s * 0.28 + sin(kp * 0.9 + s) * 0.16);
      stampLayer(ctx, sp.beeBob);
      ctx.restore();
    }
    ctx.restore();
  }

  // 超满足弯月笑眼 + 炫彩红晕
  for (const s of [-1, 1]) {
    drawShade(ctx, s * 144, 42, 54, 32, 'rgba(255,126,112,0.52)', -s * 0.1);
    ctx.save();
    ctx.translate(s < 0 ? -96 : 100, -24);
    drawEye(ctx, breed, s, 0, 0, 0, 0, -0.2, 1.45, 0, 0, 0, 0);
    ctx.restore();
  }

  if (accId === 'daisy') {
    ctx.save();
    ctx.translate(64, -214);
    ctx.rotate(0.22 + sin(kp) * 0.08);
    stampLayer(ctx, sp.daisy);
    ctx.restore();
  } else if (accId === 'duck') {
    ctx.save();
    ctx.translate(4, -218);
    ctx.rotate(sin(kp * 0.5) * 0.08);
    stampLayer(ctx, sp.duckHat);
    ctx.restore();
  } else if (accId === 'shades') {
    ctx.save();
    ctx.translate(2, -24);
    stampLayer(ctx, sp.shades);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(0, 18);
  drawMuzzle(ctx, rig, t * 1.4, {
    joy: 1.0,
    lick: 0,
    boop: 0,
    eat: 0,
    sleep: 0,
    chin: 0.4,
    sniff: 0.2,
    sad: 0,
    crave: 0.6,
    mouthOpen: 0.95,
    ruffled: 0,
  });
  ctx.restore();
  ctx.restore();

  // 近侧前爪（护在软肚皮前萌萌划水）
  ctx.save();
  ctx.translate(-52 + frontL * 0.35, 36 + frontL * 0.5);
  ctx.rotate(-0.34 + sin(kp + 0.8) * 0.26 * kickAmp);
  ctx.scale(-0.74, 0.74);
  stampLayer(ctx, rig.raisedPaw);
  ctx.restore();

  // 7. 环绕闪烁小星星光环（拍立得保留梦幻星光，交互提示框在拍照时隐藏）
  for (let i = 0; i < 6; i++) {
    const ang = t * 1.35 + (i * TAU) / 6;
    const sx = 24 + cos(ang) * 238;
    const sy = 26 + sin(ang) * 144;
    const tw = 0.65 + 0.35 * sin(t * 8 + i * 1.7);
    const sz = (10 + (i % 2) * 5) * tw;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = 0.78 * tw;
    ctx.strokeStyle = i % 2 === 0 ? '#ffd84d' : '#ff9174';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0);
    ctx.moveTo(0, -sz); ctx.lineTo(0, sz);
    ctx.stroke();
    ctx.restore();
  }

  // 软肚皮交互热区微光虚线环 + 高对比药丸引导
  if (showGuide) {
    const pulse = 1 + sin(t * 6.4) * 0.06;
    ctx.save();
    ctx.translate(36, 48);
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = 'rgba(255,152,78,0.88)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([11, 8]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 118, 66, -0.06, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    drawCanvasPillLabel(ctx, '✨ 狂挠软肚皮！', 36, 178, {
      bg: 'rgba(255,252,240,0.96)',
      border: '#f08a42',
      textCol: '#9b3a16',
    });
  }

  ctx.restore();
}

export function drawPuppyScene(ctx, rig, furField, t, state, accId, chonkFactor, showGuide = true) {
  if ((state.bellyFever || 0) > 0.38) {
    drawBellyUpPuppy(ctx, rig, t, state, accId, chonkFactor, showGuide);
    return;
  }
  const { breed } = rig;
  const sp = getSharedSprites();
  const bx = mix(1, chonkFactor, 0.50) * breed.bodyLong;
  const by = mix(1, chonkFactor, 0.36);

  // 焦糖泰迪原地小跳 & 空接微腾跃位移
  const hopY = -(state.hopY || 0) - (state.catchLunge || 0) * 18;
  const buttWig = state.buttWiggle || 0;
  const corgiShake = breed.id === 'corgi' && buttWig > 0.02 ? sin(t * 30) * buttWig : 0;
  const corgiSquash = breed.id === 'corgi' && buttWig > 0.02 ? cos(t * 30) * buttWig : 0;

  ctx.save();
  ctx.translate(0, hopY);

  // 1. 尾巴（小柯基电臀时高频振动，柴犬得意轻弹，金毛温柔大弧摇摆）
  const tx = -135 + (breed.id === 'corgi' ? 430 : 408) * bx + corgiShake * 11;
  const ty = (breed.id === 'corgi' ? 98 : 90) - 2 * by + corgiSquash * 6;
  const breedWagAmp = breed.id === 'golden' ? 1.18 : breed.id === 'corgi' ? 1.35 : 1.0;
  const wag = (0.24 + 0.16 * state.joy + 0.10 * furField.tailPulse + 0.12 * state.bliss + buttWig * 0.24) * breedWagAmp * sin(state.wagPhase);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(0.18 + wag + corgiShake * 0.26);
  const st = state.tailStretch;
  ctx.scale(0.95 + st * 0.30, 1.0 + st * 0.38);
  stampLayer(ctx, rig.tail);
  ctx.restore();

  // 2. 身体与脊背（柯基电臀高频桃臀 Q 弹扭动！）
  ctx.save();
  const breathY = sin(t * 2.15) * 0.015;
  ctx.translate(-135 + corgiShake * 7, 90 + state.backRub * 5 - state.bliss * 6 + corgiSquash * 5);
  if (corgiShake) ctx.rotate(corgiShake * 0.048);
  ctx.scale(
    bx * (1 + state.squishX * 0.048 + abs(corgiShake) * 0.032),
    by * (1 + breathY - state.squishY * 0.044 - state.backRub * 0.025 + corgiSquash * 0.038)
  );
  ctx.translate(135, -90);
  stampLayer(ctx, rig.backBody);
  furField.renderZone(ctx, 'back', rig);
  ctx.restore();

  // 3. 颈部配饰
  if (accId === 'scarf') {
    ctx.save();
    ctx.translate(HEAD_X + 6 + (state.tsundereX || 0) * 0.4, 14);
    ctx.rotate(state.turn * 0.05);
    ctx.scale(HEAD_SCALE * 0.91 * mix(1, chonkFactor, 0.28), HEAD_SCALE * 1.01);
    stampLayer(ctx, sp.scarf);
    ctx.save();
    ctx.translate(0, 181);
    ctx.rotate(state.turn * 0.18);
    stampLayer(ctx, sp.tag);
    ctx.restore();
    ctx.restore();
  } else if (accId === 'bow') {
    ctx.save();
    ctx.translate(HEAD_X + 6 + (state.tsundereX || 0) * 0.4, 132);
    ctx.rotate(state.turn * 0.07);
    ctx.scale(HEAD_SCALE * mix(1, chonkFactor, 0.35), HEAD_SCALE);
    stampLayer(ctx, sp.bow);
    ctx.restore();
  }

  // 4. 头部（含柴犬傲娇轻躲/边牧专注歪头/低头嗅嗅/空接腾跃）
  const hsx = HEAD_SCALE * mix(1, chonkFactor, 0.40) * (1 + state.boop * 0.028 + state.press * 0.042 + state.squishX * 0.044);
  const hsy = HEAD_SCALE * (1 - state.boop * 0.048 - state.press * 0.062 - state.squishY * 0.042 + (state.catchLunge || 0) * 0.05);
  const sniffDipY = (state.sniffDip || 0) * 62;
  const sniffDipX = (state.sniffDip || 0) * 28;
  const catchForward = (state.catchLunge || 0) * 18;

  ctx.save();
  ctx.translate(HEAD_X + state.hx + (state.tsundereX || 0) + sniffDipX + catchForward, HEAD_Y + state.hy + sniffDipY - (state.catchLunge || 0) * 16);
  ctx.rotate(state.rot + (state.tsundereRot || 0) + (state.sniffDip || 0) * 0.22);
  ctx.scale(hsx, hsy);

  const isErect = breed.earType !== 'floppy' && breed.earType !== 'teddyEar';
  const westiePerk = breed.id === 'westie' ? sin(t * 7.5) * 0.03 * (0.3 + state.joy) : 0;
  for (const s of [-1, 1]) {
    const e = s < 0 ? state.earL : state.earR;
    const earX = isErect ? (s < 0 ? -122 : 126) : (s < 0 ? -142 : 154);
    const earY = isErect ? -172 : -158;
    const earScX = s < 0 ? -0.92 : 1.02;
    const erectPerk = isErect ? (-s * (state.sad * 0.34 - state.crave * 0.16 + (state.ruffled || 0) * 0.22)) : 0;
    const flopTilt = isErect ? state.flop * 0.42 : state.flop;

    ctx.save();
    ctx.translate(earX, earY + state.up * 8 + state.sad * 12 - state.crave * 10);
    ctx.rotate(-s * (0.02 + e * 0.45 + state.crave * 0.15 - state.sad * 0.16 + sin(t * 2.7 + s) * 0.022 + westiePerk) + erectPerk + flopTilt + state.dragX * 0.045);
    ctx.scale(earScX, 1 - e * 0.08 + e * state.dragY * 0.12);
    stampLayer(ctx, rig.ear);
    ctx.restore();
  }

  stampLayer(ctx, rig.head);
  furField.renderZone(ctx, 'head', rig);

  // 头顶隐藏穿搭：小蜜蜂触角发箍（弹性双触角随晃头摇摆！）
  if (accId === 'bee') {
    ctx.save();
    ctx.translate(0, -182);
    stampLayer(ctx, sp.beeBand);
    const sway = state.flop * 0.65 + sin(t * 7.2) * 0.09;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 48, -32);
      ctx.rotate(s * 0.24 + sway + sin(t * 8.5 + s) * 0.06);
      stampLayer(ctx, sp.beeBob);
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(state.turn * 30 + state.dragX * 5, state.up * 18 - state.chin * 17 + state.dragY * 6);
  for (const s of [-1, 1]) {
    const e = s < 0 ? state.earL : state.earR;
    const ruf = state.ruffled || 0;
    let open = clip(1 - state.blink - state.sleep - state.boop * 1.32 - state.joy * 0.72 - state.rub * 0.65 - e * 0.58 - state.chin * 0.56 - state.bliss * 0.9 - ruf * 0.35 + state.sad * 0.85 + state.crave * 0.95);
    if (open < 0.32) open = 0;
    const eyeX = s < 0 ? -96 : 100;
    const eyeScale = s < 0 ? 0.95 : 1.02;
    ctx.save();
    ctx.translate(eyeX, -25 + e * 9);
    ctx.scale(eyeScale, eyeScale);
    drawEye(ctx, breed, s, 0, 0, open, state.lookX, state.lookY, state.joy + state.bliss * 0.4, s * state.curious, state.sad, state.crave, ruf);
    ctx.restore();
  }

  if (accId === 'daisy') {
    ctx.save();
    ctx.translate(64, -214);
    ctx.rotate(0.18 + state.flop * 0.22);
    stampLayer(ctx, sp.daisy);
    ctx.restore();
  } else if (accId === 'duck') {
    ctx.save();
    ctx.translate(4, -218);
    ctx.rotate(state.flop * 0.22 + sin(t * 3.6) * 0.03);
    stampLayer(ctx, sp.duckHat);
    ctx.restore();
  } else if (accId === 'shades') {
    ctx.save();
    ctx.translate(2, -24);
    stampLayer(ctx, sp.shades);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(state.turn * 12, 17 + state.up * 8 - state.chin * 13);
  ctx.rotate(-state.dragX * 0.032);
  ctx.scale(1 + state.chin * 0.048, 1 + state.chin * 0.034);
  drawMuzzle(ctx, rig, t, state);
  ctx.restore();

  ctx.restore();
  ctx.restore();

  // 5. 前双爪（支持左爪 / 右爪 / 双爪齐举三连击掌！）
  drawFrontPaw(ctx, rig, -1, state.pawL, 102, 180, 0.88, chonkFactor, state.highFiveLiftL || 0);
  drawFrontPaw(ctx, rig, 1, state.pawR, 114, 186, 0.96, chonkFactor, state.highFiveLiftR || 0);

  ctx.restore();
}

function drawFrontPaw(ctx, rig, sign, wiggle, px, py, sc, chonkFactor, highFiveLift) {
  const x = HEAD_X + sign * px * mix(1, chonkFactor, 0.32);
  const y = py + 14 - wiggle * 16;

  if (highFiveLift > 0.04) {
    const liftY = y - highFiveLift * 158;
    const liftX = x + sign * highFiveLift * 46;
    stampSoftShadow(ctx, x, py + 54, 106 * sc * (1 - highFiveLift * 0.42), 34 * (1 - highFiveLift * 0.35), 0.46);
    ctx.save();
    ctx.translate(liftX, liftY);
    ctx.rotate(-sign * 0.26 * highFiveLift + sin(highFiveLift * PI) * 0.14 * sign);
    const ps = sc * (1 + highFiveLift * 0.24);
    ctx.scale(sign < 0 ? -ps : ps, ps);
    stampLayer(ctx, rig.raisedPaw);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sign * (-0.10 + wiggle * 0.18));
  ctx.scale(sign * sc * (1 + wiggle * 0.08) * mix(1, chonkFactor, 0.22), sc * (1 - wiggle * 0.06));
  stampLayer(ctx, rig.paw);
  ctx.restore();
}

export function drawJingleBell(ctx, x, y, ang, ring) {
  const sp = getSharedSprites();
  ctx.save();
  ctx.translate(x, y);
  if (ring > 0.08) {
    ctx.save();
    ctx.globalAlpha = ring * 0.78;
    ctx.strokeStyle = '#ffe270';
    ctx.lineWidth = 3.2;
    const rad1 = 38 + (1 - ring) * 28;
    ctx.beginPath(); ctx.arc(0, 22, rad1, -PI * 0.85, -PI * 0.15); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 22, rad1, PI * 0.15, PI * 0.85); ctx.stroke();
    ctx.restore();
  }
  ctx.translate(0, -24);
  ctx.rotate(ang);
  stampLayer(ctx, sp.bellBody);
  drawDot(ctx, sin(ang * 3) * 2.2, 49, 2.8, '#ffd866');
  ctx.restore();
}

export function drawBoneBiscuit(ctx, x, y, rot, scale = 1) {
  const sp = getSharedSprites();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  stampLayer(ctx, sp.biscuit);
  ctx.restore();
}

/**
 * 高对比圆角暖白小药丸标签（杜绝在任何毛色/夜景下发糊或压眼！）
 */
function drawCanvasPillLabel(ctx, text, cx, cy, opts = {}) {
  const {
    bg = 'rgba(255,253,245,0.96)',
    border = '#e89b52',
    textCol = '#6e3418',
    fontSize = 18,
  } = opts;
  ctx.save();
  ctx.font = `900 ${fontSize}px "Arial Rounded MT Bold","PingFang SC",sans-serif`;
  const tw = ctx.measureText(text).width;
  const padX = 14;
  const bw = tw + padX * 2;
  const bh = fontSize + 14;
  const rx = cx - bw * 0.5;
  const ry = cy - bh * 0.5;
  drawBox(ctx, rx, ry + 3, bw, bh, bh * 0.5, 'rgba(94,48,20,0.18)');
  drawBox(ctx, rx, ry, bw, bh, bh * 0.5, bg, border, 2.4);
  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cx, cy + 0.5);
  ctx.restore();
}

/**
 * 抛物线空接饼干瞄准辅助（发光嘴前空接甜蜜区 + 拖拽实时抛物线虚线预览）
 */
export function drawTreatAimGuide(ctx, mouthX, mouthY, t, aimState) {
  const pulse = 1 + sin(t * 5.0) * 0.07;
  const locked = aimState && aimState.active && aimState.willAirCatch;

  // 嘴前发光空接区圆环
  ctx.save();
  ctx.translate(mouthX, mouthY);
  ctx.scale(pulse, pulse);
  stampWarmGlow(ctx, 0, 0, locked ? 78 : 64, locked ? 78 : 64, locked ? 0.72 : 0.44);
  ctx.strokeStyle = locked ? '#ff9d3b' : 'rgba(255,212,118,0.86)';
  ctx.lineWidth = locked ? 3.8 : 2.8;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, locked ? 50 : 44, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawCanvasPillLabel(ctx, locked ? '✨ 完美空接区' : '空接区', mouthX, mouthY - 64, {
    bg: locked ? '#fff3d6' : 'rgba(255,253,245,0.94)',
    border: locked ? '#f27838' : '#e4a45a',
    textCol: locked ? '#b83c18' : '#743b1c',
    fontSize: 16,
  });

  // 拖拽瞄准时的抛物线轨迹预测点
  if (aimState && aimState.active) {
    ctx.save();
    const steps = 11;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps;
      const px = mix(aimState.startX, aimState.targetX, u);
      const py = mix(aimState.startY, aimState.targetY, u) - sin(u * PI) * aimState.arcLift;
      const r = mix(6.8, 3.8, u);
      ctx.globalAlpha = mix(0.88, 0.35, u);
      drawDot(ctx, px, py, r, locked ? '#ff9c38' : '#ffe285');
      drawDot(ctx, px, py, r * 0.48, '#fffef5');
    }
    drawBoneBiscuit(ctx, aimState.startX, aimState.startY, -0.3 + sin(t * 8) * 0.12, 0.94);
    ctx.restore();
  }
}

export function drawHighFiveTarget(ctx, x, y, t, activeFlash = 0, labelText = '', side = 'R') {
  const pulse = 1 + sin(t * 5.6) * 0.09 + activeFlash * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  stampWarmGlow(ctx, 0, 0, 76, 76, 0.68);
  ctx.strokeStyle = activeFlash > 0.1 ? '#ff6f48' : 'rgba(255,152,82,0.92)';
  ctx.lineWidth = 3.6;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.arc(0, 0, 50, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  drawOval(ctx, 0, 0, 40, 40, 'rgba(255,251,234,0.92)');
  drawPawIcon(ctx, 0, 2, 1.35, activeFlash > 0.1 ? '#f46a45' : '#f4954c', -0.12);
  ctx.restore();

  // 暖白高对比小药丸底衬：精准锚定在肉垫正下方微外侧，100% 避开修勾右眼眶与粉嫩肉垫！
  if (labelText) {
    const offX = side === 'L' ? -8 : side === 'R' ? 12 : 0;
    drawCanvasPillLabel(ctx, labelText, x + offX, y + 90, {
      bg: 'rgba(255,253,245,0.97)',
      border: activeFlash > 0.1 ? '#f06840' : '#e6984d',
      textCol: '#6d3015',
      fontSize: 17,
    });
  }
}

export function drawHandCursor(ctx, x, y, tilt, pressing, gesture = 'palm') {
  const sp = getSharedSprites();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt * 0.22);
  ctx.scale(1 + (pressing ? 0.06 : 0), 1 - (pressing ? 0.06 : 0));

  const glowSp = gesture === 'fist' ? sp.warmGlow : gesture === 'pinch' ? sp.coralGlow : sp.mintGlow;
  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.drawImage(glowSp, -64, -60, 128, 128);
  ctx.restore();

  ctx.strokeStyle = gesture === 'fist' ? '#ffd454' : gesture === 'pinch' ? '#ff7d6b' : '#6eeac0';
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(0, 2, 34, 0, TAU);
  ctx.stroke();

  ctx.globalAlpha = 0.90;
  if (gesture === 'pinch') {
    drawBoneBiscuit(ctx, 0, 0, -0.35, 0.76);
  } else {
    const handPath = 'M-14 14L-24-4C-27-10-19-14-15-8L-9 2L-15-18C-18-25-9-27-6-20L1-2L-2-23C-4-30 5-31 7-24L11-2L14-19C15-25 23-24 22-17L19 4C22 14 17 25 6 28C-5 31-16 27-23 19L-32 10C-37 5-31-1-25 3L-14 14Z';
    drawPath(ctx, handPath, 'rgba(255,244,218,0.94)', '#c98249', 2.2);
    drawPath(ctx, 'M-8 14Q2 7 12 13', null, 'rgba(226,161,104,0.65)', 2);
  }
  ctx.restore();
}

/* ==================== 昼/暮/夜 治愈阳光客厅一次性 GPU 烘焙 ==================== */
function drawPlant(ctx, rng, x, y, z, night = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  for (let i = 0; i < 13; i++) {
    const side = i % 2 === 1 ? 1 : -1;
    const u = side * (12 + rng() * 113);
    const v = -65 - rng() * 152;
    drawPath(ctx, `M0 18 Q${u * 0.25} ${v * 0.9} ${u} ${v}`, null, night ? '#415242' : '#829144', 4);
    ctx.save();
    ctx.translate(u, v);
    ctx.rotate(side * (0.08 + rng() * 1.28));
    const ls = 0.6 + rng() * 0.68;
    ctx.scale(ls, ls);
    const l1 = night ? '#4c6b58' : (i % 3 ? '#c6d766' : '#e2de78');
    const l2 = night ? '#2f4842' : (i % 3 ? '#87ac55' : '#a3b659');
    const l3 = night ? '#1c2e30' : '#4d894d';
    drawPath(ctx, 'M0 12C-49-18-39-70 0-98C32-80 54-27 0 12', lin(ctx, -20, -70, 18, 0, l1, l2, l3));
    drawPath(ctx, 'M0 9Q-8-35 0-74', null, night ? 'rgba(153,184,164,0.28)' : 'rgba(243,239,174,0.55)', 2);
    ctx.restore();
  }
  drawBox(ctx, -73, 12, 145, 119, [6, 6, 37, 37], lin(ctx, -80, 0, 76, 15, night ? '#6c4e4a' : '#ffcf8b', night ? '#4f3636' : '#ec9a60', night ? '#362326' : '#bf6446'));
  drawBox(ctx, -80, -10, 160, 39, 11, lin(ctx, -80, 0, 76, 15, night ? '#7c5b53' : '#ffe0a3', night ? '#5a3f3e' : '#f8b370', night ? '#3e292b' : '#cf784e'));
  ctx.restore();
}

function drawWindow(ctx, rng, x, y, w, h, tm) {
  const night = tm === 'night';
  const sunset = tm === 'sunset';
  ctx.save();
  ctx.translate(x, y);
  const sky = night ? ['#131932', '#222d54', '#38446c'] : sunset ? ['#eb8a6c', '#ffc482', '#ffe9a8'] : ['#a6dbeb', '#fdfdd3', '#d5db71'];
  drawBox(ctx, 0, 0, w, h, 11, lin(ctx, 0, 0, 20, h, ...sky));
  ctx.save();
  ctx.clip(new Path2D(`M0 0H${w}V${h}H0Z`));
  if (night) {
    for (let i = 0; i < 56; i++) {
      drawDot(ctx, rng() * w, rng() * h * 0.85, rng() * 2.1 + 0.6, `rgba(255,248,214,${0.35 + rng() * 0.6})`);
    }
    ctx.save();
    ctx.translate(w * 0.62, h * 0.36);
    drawDot(ctx, 0, 0, 34, '#fff4c2');
    drawDot(ctx, 13, -8, 30, '#1d2648');
    ctx.restore();
    for (let i = 0; i < 72; i++) {
      const a = rng() * w;
      const b = h * 0.72 + rng() * h * 0.35;
      drawDot(ctx, a, b, rng() * 48 + 14, ['#1a2b3c88', '#24394988', '#15223288'][i % 3]);
    }
  } else {
    const cols = sunset
      ? ['#ffcf9a7a', '#e5986680', '#ffe8b899', '#d47f5d70', '#f5ba888a', '#ffefd08a']
      : ['#fffece7a', '#c8de728a', '#ffffdfb5', '#aedb87ab', '#9cc87980', '#fffada9a'];
    for (let i = 0; i < 160; i++) {
      const a = rng() * w;
      const b = rng() * h * 0.96 + 95 - 90 * cos(a / 125);
      drawDot(ctx, a, b, rng() * 52 + 9, cols[i % 6]);
    }
    for (let i = 0; i < 40; i++) drawDot(ctx, rng() * w, rng() * h, rng() * 9 + 1, 'rgba(255,255,249,0.65)');
  }
  ctx.restore();

  const f1 = night ? '#3d3852' : '#efcc8f';
  const f2 = night ? '#57506f' : '#ffffe9';
  const sill1 = night ? '#3a2d3a' : '#ce8b54';
  const sill2 = night ? '#574657' : '#fff6d3';
  for (const a of [0, w * 0.52, w]) {
    drawBox(ctx, a - 19, 0, 34, h, 2, f1);
    drawBox(ctx, a - 15, 0, 32, h, 2, f2);
  }
  drawBox(ctx, 0, h * 0.55, w, 32, 1, f2);
  drawBox(ctx, -48, h, w + 89, 45, 10, sill1);
  drawBox(ctx, -48, h - 5, w + 89, 33, 8, sill2);

  ctx.save();
  ctx.translate(w + 12, -30);
  ctx.scale(1, (h + 12) / 500);
  const curt = night
    ? ['#4a4463', '#5e567a', '#3d3752', '#524b6b', '#37314a']
    : sunset
      ? ['#ffe0ba', '#ffebd0', '#df9c74', '#ffdbb2', '#d89268']
      : ['#fff5cd', '#fffcdf', '#edbb7a', '#ffedba', '#eab477'];
  drawPath(ctx, 'M-80 0Q-128 120-15 322L-45 494Q-7 527 26 503Q82 540 133 505Q95 376 40 312Q94 137 70 0', lin(ctx, -60, 300, 133, 260, ...curt));
  drawPath(ctx, 'M-58 54Q-66 202 4 314L0 484M28 355Q60 391 79 490', null, night ? 'rgba(143,135,176,0.34)' : 'rgba(255,255,227,0.52)', 15);
  drawBox(ctx, -22, 304, 78, 28, 11, night ? '#6c5b7a' : '#e8a960');
  ctx.restore();
  ctx.restore();
}

function drawShelf(ctx, rng, x, y, z, night = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  drawBox(ctx, -20, 0, 520, 264, 13, lin(ctx, 0, 0, 0, 240, night ? '#3b2a34' : '#a8603b', night ? '#4d3844' : '#ca8955', night ? '#32232c' : '#a3583d'));
  drawBox(ctx, 1, 35, 458, 179, 5, lin(ctx, 10, 0, 10, 200, night ? '#261b26' : '#7e4235', night ? '#3b2b38' : '#b06a4c'));
  for (let i = 0; i < 5; i++) {
    const h = [102, 127, 113, 105, 128][i];
    ctx.save();
    ctx.translate(42 + i * 35, 211);
    if (i === 4) ctx.rotate(0.29);
    const cols = night ? ['#6f4b4a', '#445e5b', '#78644d', '#6e4548', '#736350'] : ['#eda15f', '#86ac96', '#e6c780', '#e78b60', '#f4da9b'];
    drawBox(ctx, -15, -h, 32, h, 4, cols[i]);
    drawBox(ctx, -12, -h + 16, 26, 6, 2, 'rgba(255,242,182,0.4)');
    ctx.restore();
  }
  drawBox(ctx, 252, 89, 175, 126, 25, night ? '#6e5450' : '#fbc28c');
  drawBox(ctx, 303, 117, 61, 18, 8, night ? '#493638' : '#b6754f');
  drawBox(ctx, -34, -6, 550, 38, 10, lin(ctx, 0, -5, 0, 35, night ? '#57404a' : '#ffcd8a', night ? '#422f3a' : '#ea955d'));

  ctx.save();
  ctx.translate(80, -7);
  ctx.rotate(-0.02);
  drawBox(ctx, -72, -163, 145, 166, 5, night ? '#3a2933' : '#a95f3c');
  drawBox(ctx, -76, -168, 145, 166, 5, night ? '#563e4a' : '#e39355');
  drawBox(ctx, -64, -155, 121, 140, 2, night ? '#3f3850' : '#fff2cf');
  drawPawIcon(ctx, -4, -82, 2.1, night ? '#b5865a' : '#efad63', -0.23);
  ctx.restore();

  drawPlant(ctx, rng, 334, -93, 0.74, night);
  ctx.restore();
}

export function renderRoomCanvas(roomCanvas, W, H, dpr, X, Y, S, timeMode, cushionId = 'mint') {
  const rng = makeRng(678);
  const night = timeMode === 'night';
  const sunset = timeMode === 'sunset';

  // 用双线性软采样降尺度烘焙背景虚化，取代昂贵的软件 ctx.filter blur，首屏立省 150ms+！
  const L = (W / H) * 900;
  const k = min(0.56, (dpr * H) / 1450);
  const bg = document.createElement('canvas');
  bg.width = max(1, Math.ceil(L * k));
  bg.height = max(1, Math.ceil(900 * k));
  const bctx = bg.getContext('2d');
  bctx.setTransform(k, 0, 0, k, 0, 0);
  bctx.lineCap = 'round';
  bctx.lineJoin = 'round';

  const wallCols = night ? ['#262238', '#2e2943', '#28223a', '#1e182d'] : sunset ? ['#f6b482', '#ffd09e', '#f2a472', '#d67a58'] : ['#ffdb9e', '#ffe9b8', '#ffd89f', '#efa26a'];
  drawBox(bctx, 0, 0, L, 900, 0, lin(bctx, 0, 0, 0, 644, ...wallCols));
  drawBox(bctx, 0, 382, L, 132, 0, lin(bctx, 0, 381, 0, 515, night ? '#2e273d' : '#e7a168', night ? '#382f48' : '#f5b874', night ? '#282136' : '#dfa06a'));
  for (let i = 0; i < L; i += 98) drawBox(bctx, i, 388, 3, 122, 1, night ? 'rgba(19,14,28,0.26)' : 'rgba(188,115,67,0.20)');
  drawBox(bctx, 0, 368, L, 25, 0, night ? '#3a2f46' : '#e89555');
  drawBox(bctx, 0, 364, L, 18, 1, night ? '#4b3e5a' : '#ffc880');
  drawBox(bctx, 0, 480, L, 28, 3, night ? '#2c2336' : '#d48750');
  drawBox(bctx, 0, 499, L, 401, 0, lin(bctx, 0, 489, 0, 892, night ? '#2c2233' : '#dc9158', night ? '#3b2e42' : '#ffc782', night ? '#251c2c' : '#eea761'));
  for (const y of [510, 585, 693, 835]) {
    drawBox(bctx, 0, y, L, 3, 1, night ? 'rgba(19,13,25,0.34)' : 'rgba(173,105,51,0.30)');
    drawBox(bctx, 0, y + 4, L, 4, 1, night ? 'rgba(87,70,102,0.25)' : 'rgba(255,227,154,0.52)');
  }
  for (let i = 0; i < 64; i++) {
    drawOval(bctx, rng() * L, 500 + rng() * 390, rng() * 120, rng() * 2, night ? 'rgba(79,61,88,0.22)' : 'rgba(239,151,85,0.28)');
  }

  drawWindow(bctx, rng, -51, -120, max(265, L * 0.33), 453, timeMode);
  if (L > 850) {
    bctx.save();
    bctx.translate(L * 0.686, 147);
    bctx.rotate(0.09);
    bctx.scale(0.87, 0.87);
    drawBox(bctx, -96, -91, 192, 182, 7, night ? '#4e3c4c' : '#e4a061');
    drawBox(bctx, -87, -82, 174, 164, 3, night ? '#363047' : '#fff5d5');
    drawBox(bctx, -71, -64, 142, 128, 0, night ? '#24354c' : '#a6d6cb');
    drawDot(bctx, -31, -27, 18, night ? '#fff2b2' : '#fff5b5');
    drawPath(bctx, 'M-71 48Q-29-28 5 12L18 24Q45-11 71-11V64H-71Z', night ? '#344f4c' : '#8eb56e');
    bctx.restore();
  }
  drawShelf(bctx, rng, L - clip(L * 0.232, 113, 415), 315, 0.96, night);
  const px = L < 880 ? 2 : L * 0.118;
  drawShade(bctx, px, 525, 178, 54, night ? 'rgba(18,12,26,0.6)' : 'rgba(142,77,50,0.48)');
  drawPlant(bctx, rng, px, 391, 1.05, night);

  if (night) {
    drawShade(bctx, L * 0.5, 480, 540, 460, 'rgba(255,207,122,0.22)');
    drawShade(bctx, L * 0.18, 220, 380, 320, 'rgba(154,184,255,0.14)');
  } else {
    const beam1 = sunset ? 'rgba(255,203,138,0.40)' : 'rgba(255,254,210,0.42)';
    const beam2 = sunset ? 'rgba(255,152,96,0.12)' : 'rgba(255,249,188,0.14)';
    for (let i = 0; i < 4; i++) {
      bctx.save();
      bctx.translate(120 + i * 177, 0);
      drawPath(bctx, 'M-400 100L-298 100L480 765H244Z', lin(bctx, 0, 0, 40, 732, beam1, beam2));
      bctx.restore();
    }
    drawBox(bctx, 0, 0, L, 900, 0, lin(bctx, 0, 0, L, 500, sunset ? 'rgba(255,214,165,0.28)' : 'rgba(255,255,227,0.32)', sunset ? 'rgba(255,154,104,0.14)' : 'rgba(225,168,168,0.10)', 'rgba(255,160,101,0.04)'));
    drawShade(bctx, L * 0.24, 206, 480, 420, sunset ? 'rgba(255,212,155,0.44)' : 'rgba(255,254,207,0.50)');
  }

  const rctx = roomCanvas.getContext('2d', { alpha: false }) || roomCanvas.getContext('2d');
  rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  rctx.save();
  rctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in rctx) rctx.imageSmoothingQuality = 'high';
  rctx.drawImage(bg, -4, -4, W + 8, H + 8);
  rctx.restore();
  rctx.lineJoin = 'round';
  rctx.lineCap = 'round';

  // 3 款可解锁离线程序化布艺软垫（薄荷格纹 / 奶油碎花 / 晚樱毛绒）
  rctx.save();
  rctx.translate(X, Y);
  rctx.scale(S, S);
  const a = max(690, (W / S) * 0.52);
  const y = clip((H / S) * 0.125, 74, 148);
  drawShade(rctx, 0, y + 204, a + 94, 250, night ? 'rgba(13,8,22,0.70)' : 'rgba(136,66,33,0.60)');

  let bedEdge;
  let bedTop;
  let bedPipe;
  if (cushionId === 'floral') {
    bedEdge = night ? ['#5b4b45', '#463936', '#332828'] : ['#dcb078', '#c69358', '#a3713c'];
    bedTop = night ? ['#6d5d54', '#584a45', '#443835'] : ['#fff7de', '#fce8be', '#edd29c'];
    bedPipe = night ? '#9c8c7e' : '#fffdf4';
  } else if (cushionId === 'sakura') {
    bedEdge = night ? ['#5e3f55', '#482f42', '#332030'] : ['#db8fa8', '#c67691', '#a65773'];
    bedTop = night ? ['#75516a', '#5d3e54', '#472e41'] : ['#ffe7ef', '#fac6d8', '#eba6be'];
    bedPipe = night ? '#b58ca6' : '#fff4f8';
  } else {
    bedEdge = night ? ['#3f5e66', '#334f57', '#243a42'] : ['#68aba2', '#699f90', '#487e71'];
    bedTop = night ? ['#567c7d', '#446a6d', '#335257'] : ['#c6eacc', '#a6dace', '#80c1b4'];
    bedPipe = night ? '#8cb4ab' : '#e6f6d1';
  }

  drawOval(rctx, 0, y + 202, a, 265, lin(rctx, 0, y, 0, y + 413, ...bedEdge));
  drawOval(rctx, 0, y + 148, a, 234, lin(rctx, -360, y - 64, 170, y + 319, ...bedTop), 0, bedPipe, 8);

  rctx.save();
  const bedClip = new Path2D();
  bedClip.ellipse(0, y + 148, a - 2, 232, 0, 0, TAU);
  rctx.clip(bedClip);

  if (cushionId === 'floral') {
    // 奶油碎花田园棉布：柔和棋盘暗纹 + 精致小雏菊、珊瑚花苞与鼠尾草嫩叶
    rctx.save();
    rctx.translate(0, 132);
    rctx.transform(1, 0.08, -0.22, 0.60, 0, 0);
    const weaveCol = night ? 'rgba(244,226,196,0.08)' : 'rgba(218,170,104,0.16)';
    for (let j = -22; j < 22; j++) {
      const v = j * 84;
      drawBox(rctx, v, -1100, 16, 2200, 0, weaveCol);
      drawBox(rctx, -1800, v, 3600, 16, 0, weaveCol);
    }
    const fRng = makeRng(202603);
    for (let row = -5; row <= 6; row++) {
      for (let col = -11; col <= 11; col++) {
        const fx = col * 116 + (row % 2) * 58 + (fRng() - 0.5) * 24;
        const fy = row * 98 + (fRng() - 0.5) * 20;
        const leafCol = night ? 'rgba(116,144,112,0.55)' : 'rgba(128,176,120,0.72)';
        drawOval(rctx, fx - 14, fy + 8, 12, 5.5, leafCol, -0.5);
        drawOval(rctx, fx + 15, fy - 7, 11, 5.2, leafCol, 0.6);
        const petalCol = (row + col) % 2 === 0
          ? (night ? 'rgba(248,238,220,0.68)' : '#fffdf6')
          : (night ? 'rgba(226,154,138,0.66)' : '#ffab92');
        for (let p = 0; p < 5; p++) {
          const pa = (p * TAU) / 5 + 0.2;
          drawDot(rctx, fx + cos(pa) * 9.5, fy + sin(pa) * 9.5, 6.2, petalCol);
        }
        drawDot(rctx, fx, fy, 4.8, night ? '#d9a854' : '#f8c444');
      }
    }
    rctx.restore();
    drawShade(rctx, -360, 96, 392, 220, night ? 'rgba(255,217,148,0.16)' : 'rgba(255,254,224,0.40)');
    for (let i = 0; i < 650; i++) {
      const gx = (rng() - 0.5) * a * 1.9;
      const gv = rng() * 440 + y - 75;
      rctx.fillStyle = i % 2 ? 'rgba(182,134,74,0.12)' : 'rgba(255,253,234,0.28)';
      rctx.fillRect(gx, gv, 1.5 + rng() * 2.5, 1.2);
    }
  } else if (cushionId === 'sakura') {
    // 晚樱毛绒软垫：云朵绒感底纹 + 柔雾五瓣樱花 + 飘落樱瓣
    const sRng = makeRng(202604);
    for (let i = 0; i < 190; i++) {
      const px = (sRng() - 0.5) * a * 1.85;
      const py = y - 60 + sRng() * 420;
      const radP = 28 + sRng() * 42;
      drawShade(rctx, px, py, radP, radP * 0.55, i % 2
        ? (night ? 'rgba(235,176,204,0.12)' : 'rgba(255,248,252,0.34)')
        : (night ? 'rgba(138,88,122,0.14)' : 'rgba(232,144,174,0.18)'));
    }
    rctx.save();
    rctx.translate(0, 128);
    rctx.transform(1, 0.06, -0.18, 0.58, 0, 0);
    for (let i = 0; i < 42; i++) {
      const sx = (sRng() - 0.5) * a * 2.0;
      const sy = (sRng() - 0.5) * 720;
      const rot = sRng() * TAU;
      const sc = 0.72 + sRng() * 0.55;
      rctx.save();
      rctx.translate(sx, sy);
      rctx.rotate(rot);
      rctx.scale(sc, sc);
      if (i % 3 === 0) {
        // 五瓣樱花
        const pCol = night ? 'rgba(246,196,216,0.54)' : 'rgba(255,246,250,0.88)';
        for (let p = 0; p < 5; p++) {
          rctx.save();
          rctx.rotate((p * TAU) / 5);
          drawOval(rctx, 0, -13, 7.2, 11.5, pCol);
          rctx.restore();
        }
        drawDot(rctx, 0, 0, 4.4, night ? '#d98ba6' : '#f489ab');
      } else {
        // 散落樱花瓣
        drawOval(rctx, 0, 0, 10, 5.5, night ? 'rgba(242,182,208,0.42)' : 'rgba(255,232,242,0.78)', 0.4);
      }
      rctx.restore();
    }
    rctx.restore();
    drawShade(rctx, -360, 96, 392, 220, night ? 'rgba(255,212,232,0.16)' : 'rgba(255,252,248,0.42)');
    for (let i = 0; i < 720; i++) {
      const gx = (rng() - 0.5) * a * 1.9;
      const gv = rng() * 440 + y - 75;
      rctx.fillStyle = i % 2 ? 'rgba(202,118,148,0.14)' : 'rgba(255,248,252,0.34)';
      rctx.fillRect(gx, gv, 2 + rng() * 3.2, 1.5);
    }
  } else {
    // 默认薄荷格纹亚麻布艺
    rctx.save();
    rctx.translate(0, 132);
    rctx.transform(1, 0.11, -0.31, 0.62, 0, 0);
    const plaidA = night ? 'rgba(184,216,210,0.14)' : 'rgba(255,253,217,0.38)';
    const plaidB = night ? 'rgba(214,235,231,0.18)' : 'rgba(246,250,216,0.42)';
    for (let j = -32; j < 32; j++) {
      const v = j * 96;
      drawBox(rctx, v, -1200, 45, 2400, 0, plaidA);
      drawBox(rctx, v + 53, -1200, 3, 2400, 0, plaidB);
      drawBox(rctx, -2000, v, 4000, 45, 0, plaidA);
      drawBox(rctx, -2000, v + 53, 4000, 3, 0, plaidB);
    }
    rctx.restore();
    drawShade(rctx, -380, 96, 392, 220, night ? 'rgba(255,217,148,0.18)' : 'rgba(255,255,187,0.38)');
    for (let i = 0; i < 800; i++) {
      const gx = (rng() - 0.5) * a * 1.9;
      const gv = rng() * 440 + y - 75;
      rctx.fillStyle = i % 2 ? 'rgba(67,127,103,0.14)' : 'rgba(255,255,211,0.26)';
      rctx.fillRect(gx, gv, 1.5 + rng() * 2.5, 1.2);
    }
  }
  rctx.restore();
  drawShade(rctx, 18, 218, 465, 82, night ? 'rgba(10,6,18,0.48)' : 'rgba(54,28,16,0.34)');
  rctx.restore();
}

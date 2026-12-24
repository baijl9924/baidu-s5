/**
 * 《一指剑诀：七星点煞》v3 旗舰主循环与核心玩法引擎
 * - 核心循环升级为「点卯锁敌 · 七星贯杀」：扫过纸妖串起 1~7 枚朱砂锁印 -> 扣指/松手唤青锋剑龙连穿处决
 * - 借鉴 G01《一刃回响》水墨竹林宝塔绯日纵深构图 + open-source-hands 3D 关节灵手直绘主舞台
 * - 编排式国风民俗阵型波次（雁字五鹤阵、双狐戏雷阵、福煞错位阵、双墨灯夹击阵、子时百面纸傀大妖）
 * - 100% 纯离线、零外链、零 shadowBlur、零 GC 对象池、严格等比缩放与完整生命周期暂停
 */

import { getSafeStorage, bindS5Lifecycle } from './storage.js';
import { createSwordAudio } from './audio.js';
import { createSwordGestureController } from './gesture.js';
import {
  createGlowSprite,
  bakeStageBackdrop,
  drawPaperCrane,
  drawPaperFox,
  drawInkLantern,
  drawTalisman,
  drawBossPuppet,
  drawFireball,
  drawFlyingSword,
  drawTaperedRibbon,
  drawCrescentSlash,
  drawInkShockwave,
  drawForkedLightning,
  drawFrostMandala,
  drawCalloutCutIn,
  drawSpiritHand,
  drawLockChain,
  drawSwordFormation,
  drawTitleEmblem,
} from './art.js';

const DESIGN_W = 390;
const DESIGN_H = 844;
const HORIZON_X = 195;
const HORIZON_Y = 278;
const MAX_AMMO = 6;
const MAX_HEARTS = 3;
const MAX_LOCK = 7;
const STORAGE_BEST_KEY = 's5_sword_seal_best_v1';

const ACTS = [
  {
    seal: '第壹幕',
    shortName: '竹林纸鸢',
    name: '第壹幕 · 竹林纸鸢',
    sub: '扫过纸妖串起七星锁印，扣指或松手唤剑龙连穿！',
    duration: 21,
    waveGap: 2.85,
    speedMul: 0.92,
    night: false,
    formations: ['crane_arc', 'fox_thunder', 'bamboo_cross', 'crane_v'],
  },
  {
    seal: '第贰幕',
    shortName: '墨灯护福',
    name: '第贰幕 · 墨灯护福',
    sub: '垂手歇息片刻 · 墨灯会吐煞弹，展掌或连穿可铜钟弹反！',
    duration: 24,
    waveGap: 2.65,
    speedMul: 1.05,
    night: false,
    formations: ['blessing_ring', 'twin_lanterns', 'fox_lantern_thunder', 'frost_swarm'],
  },
  {
    seal: '第叁幕',
    shortName: '子时百面傀儡',
    name: '第叁幕 · 子时傀儡',
    sub: '子时血月启幕 · 一气扫锁三枚「破」眼，或弹反煞弹重创大妖！',
    duration: 999,
    waveGap: 3.6,
    speedMul: 1.08,
    night: true,
    hasBoss: true,
    formations: ['boss_escort_a', 'boss_escort_b'],
  },
  {
    seal: '无尽演武',
    shortName: '万符除煞',
    name: '无尽 · 万符除煞',
    sub: '大妖伏诛，万煞再起，尽展七星剑仙风采！',
    duration: 9999,
    waveGap: 2.35,
    speedMul: 1.2,
    night: true,
    formations: ['crane_arc', 'twin_lanterns', 'blessing_ring', 'fox_lantern_thunder', 'frost_swarm'],
  },
];

function createStageScaler(canvas, designW, designH, maxDpr = 2) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = {
    left: 0, top: 0, cssW: designW, cssH: designH,
    dpr: 1, scale: 1, offsetX: 0, offsetY: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const bufW = Math.round(cssW * dpr);
    const bufH = Math.round(cssH * dpr);

    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    const scale = Math.min(cssW / designW, cssH / designH);
    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.scale = scale;
    view.offsetX = (cssW - designW * scale) * 0.5;
    view.offsetY = (cssH - designH * scale) * 0.5;
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(canvas);

  return {
    ctx,
    view,
    resize,
    beginFullBleed() {
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    },
    beginLogical() {
      const s = view.scale * view.dpr;
      ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);
    },
    clientToLogical(clientX, clientY) {
      return {
        x: (clientX - view.left - view.offsetX) / view.scale,
        y: (clientY - view.top - view.offsetY) / view.scale,
      };
    },
  };
}

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

// DOM 绑定
const canvas = document.getElementById('game-canvas');
const videoEl = document.getElementById('cam-video');
const pipWrap = document.getElementById('pip-wrap');
const pipCanvas = document.getElementById('pip-canvas');
const pipTag = document.getElementById('pip-tag');
const toastEl = document.getElementById('toast');
const actBanner = document.getElementById('act-banner');
const actBannerSeal = document.getElementById('act-banner-seal');
const actBannerTitle = document.getElementById('act-banner-title');
const actBannerSub = document.getElementById('act-banner-sub');

const hudTop = document.getElementById('hud-top');
const hudBottom = document.getElementById('hud-bottom');
const heartsRow = document.getElementById('hearts-row');
const wavePill = document.getElementById('wave-pill');
const scoreVal = document.getElementById('score-val');
const comboBadge = document.getElementById('combo-badge');
const ammoRow = document.getElementById('ammo-row');
const btnReload = document.getElementById('btn-reload');
const btnUlt = document.getElementById('btn-ult');
const ultRing = document.getElementById('ult-ring');
const ultPct = document.getElementById('ult-pct');
const gestureHint = document.getElementById('gesture-hint');

const btnCamToggle = document.getElementById('btn-cam-toggle');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');

const titleOverlay = document.getElementById('title-overlay');
const bestChip = document.getElementById('best-chip');
const btnStartTouch = document.getElementById('btn-start-touch');
const btnStartGesture = document.getElementById('btn-start-gesture');

const pauseOverlay = document.getElementById('pause-overlay');
const pauseModeDesc = document.getElementById('pause-mode-desc');
const btnResume = document.getElementById('btn-resume');
const btnPauseCam = document.getElementById('btn-pause-cam');
const btnRestartPause = document.getElementById('btn-restart-pause');

const resultOverlay = document.getElementById('result-overlay');
const resultRankSeal = document.getElementById('result-rank-seal');
const resultTitle = document.getElementById('result-title');
const resultSubtitle = document.getElementById('result-subtitle');
const resScore = document.getElementById('res-score');
const resCombo = document.getElementById('res-combo');
const resKills = document.getElementById('res-kills');
const resChain = document.getElementById('res-chain');
const resBest = document.getElementById('res-best');
const btnContinueEndless = document.getElementById('btn-continue-endless');
const btnReplay = document.getElementById('btn-replay');
const btnBackTitle = document.getElementById('btn-back-title');

const storage = getSafeStorage();
const audio = createSwordAudio();
const scaler = createStageScaler(canvas, DESIGN_W, DESIGN_H, 2);

// 离屏预烘焙背景与软光晕精灵（零每帧 shadowBlur）
let paperBgDay = bakeStageBackdrop(scaler.view.cssW, scaler.view.cssH, false);
let paperBgNight = bakeStageBackdrop(scaler.view.cssW, scaler.view.cssH, true);
let bgW = scaler.view.cssW;
let bgH = scaler.view.cssH;

const glowGold = createGlowSprite(240, 194, 75);
const glowJade = createGlowSprite(62, 168, 148);
const glowRed = createGlowSprite(216, 56, 38);
const glowFrost = createGlowSprite(86, 198, 210);

// 核心战局状态
let mode = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
let score = 0;
let bestScore = parseInt(storage.get(STORAGE_BEST_KEY, '0'), 10) || 0;
let hearts = MAX_HEARTS;
let ammo = MAX_AMMO;
let ultCharge = 0;
let combo = 0;
let maxCombo = 0;
let kills = 0;
let maxChain = 0;

let actIdx = 0;
let actTimer = 0;
let actTransitionTimer = 0;
let bossSpawnedInAct = false;
let endlessWaveCount = 0;
let nightBlend = 0;
let slowMoTimer = 0;

let formationIdx = 0;
let waveTimer = 0.55;
let autoRegenTimer = 0;
let shakeTime = 0;
let shakeAmp = 0;
let flashAlpha = 0;
let flashColor = '#FFF3D1';
let hitstopTime = 0;
let elapsedTime = 0;
let toastTimer = 0;
let nextEntityId = 1;

// 点卯锁敌 & 七星贯杀剑龙队列
const lockQueue = []; // { id, kind: 'enemy'|'bossNode'|'fireball', ref, nodeIdx, x, y }
let lockIdleTimer = 0;
let autoUnleashDelay = 0;
const chainExecQueue = []; // 顺序出鞘队列 { item, fromX, fromY, seqIdx, totalCount, delay, isSwordSeal }
const dragonBolts = []; // 正在穿梭连穿的青锋游龙剑
const ribbonTrails = []; // 连穿留下的金红水墨丝带

// 电影级大字挥毫横幅（连穿 >= 3 / 弹反 / 雷爆 / 霜凝 / 万剑）
const calloutBanner = {
  active: false,
  text: '',
  seal: '',
  color: '#B82B20',
  timer: 0,
  maxTimer: 1.05,
};

// 漏怪纸狐探头坏笑嘲讽
const foxTaunt = { active: false, timer: 0, maxTimer: 1.15, x: DESIGN_W * 0.5 };

// 瞄准与剑阵状态
const aim = {
  x: DESIGN_W * 0.5,
  y: DESIGN_H * 0.44,
  tx: DESIGN_W * 0.5,
  ty: DESIGN_H * 0.44,
  swordSealBonus: false,
  tension: 0,
  recoil: 0,
  inputMode: 'touch',
};

// 实体列表与零 GC 粒子池
const enemies = [];
const fireballs = [];
const bolts = [];
const slashes = [];
const shockwaves = [];
const frostMandalas = [];
const brushMarks = [];
const lightningArcs = [];
const halves = [];
const stamps = [];
const floaters = [];
const cursorTrail = []; // 实时滑屏/剑指水墨流光拖尾

const PARTICLE_POOL_SIZE = 220;
const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
  active: false, x: 0, y: 0, vx: 0, vy: 0, size: 4, rot: 0, vrot: 0,
  life: 0, maxLife: 0.6, color: '#B82B20', shape: 'paper',
}));

// 漂浮水墨竹叶与微光纸尘
const bambooLeaves = Array.from({ length: 16 }, (_, i) => ({
  x: ((i * 89) % DESIGN_W),
  y: ((i * 113) % DESIGN_H),
  vx: -12 - (i % 4) * 5,
  vy: 16 + (i % 5) * 6,
  rot: i * 0.7,
  vrot: (i % 2 === 0 ? 1 : -1) * (0.6 + (i % 3) * 0.3),
  len: 10 + (i % 4) * 4,
  phase: i * 1.1,
}));

const embers = Array.from({ length: 20 }, (_, i) => ({
  x: ((i * 73) % DESIGN_W),
  y: ((i * 127) % DESIGN_H),
  vy: 7 + (i % 5) * 3.5,
  phase: i * 0.9,
  r: 1.1 + (i % 3) * 0.55,
}));

const titleCranes = [
  { x: 64, y: 224, phase: 0.2, scale: 0.60 },
  { x: 326, y: 264, phase: 2.1, scale: 0.68 },
  { x: 62, y: 374, phase: 4.0, scale: 0.50 },
];

function updateBestChip() {
  bestChip.textContent = bestScore > 0 ? `最高功绩 · ${bestScore}` : '最高功绩 · 尚未出鞘';
}

function showToast(msg, durationMs = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
    toastTimer = 0;
  }, durationMs);
}

function showCallout(text, seal = '剑诀', color = '#B82B20', duration = 1.0) {
  calloutBanner.active = true;
  calloutBanner.text = text;
  calloutBanner.seal = seal;
  calloutBanner.color = color;
  calloutBanner.timer = duration;
  calloutBanner.maxTimer = duration;
}

function showActBanner(act, durationSec = 1.65) {
  actTransitionTimer = durationSec;
  actBannerSeal.textContent = act.seal;
  actBannerTitle.textContent = act.shortName;
  actBannerSub.textContent = act.sub;
  actBanner.classList.remove('hidden');
  audio.playActBanner();
}

function spawnParticle(x, y, vx, vy, size, color, shape = 'paper', maxLife = 0.55) {
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) {
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 12;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.color = color;
      p.shape = shape;
      return;
    }
  }
}

function spawnShockwave(x, y, { kind = 'red', angle = 0, scale = 1, maxR = 64, ringColor = null } = {}) {
  shockwaves.push({
    x, y, kind, angle, scale, maxR,
    ringColor: ringColor || (nightBlend > 0.5 ? '#FCE18D' : '#1E1712'),
    seed: Math.random() * Math.PI * 2,
    life: 0.38,
    maxLife: 0.38,
  });
  if (shockwaves.length > 22) shockwaves.shift();
}

function buildJaggedSegment(x0, y0, x1, y1, steps = 7, jitter = 24) {
  const pts = [{ x: x0, y: y0 }];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < steps; i++) {
    const u = i / steps;
    const off = (Math.random() - 0.5) * 2 * jitter * Math.sin(u * Math.PI);
    pts.push({ x: x0 + dx * u + nx * off, y: y0 + dy * u + ny * off });
  }
  pts.push({ x: x1, y: y1 });
  return pts;
}

function spawnLightningBolt(x0, y0, x1, y1) {
  const pts = buildJaggedSegment(x0, y0, x1, y1, 8, 26);
  const branches = [];
  for (let b = 0; b < 2; b++) {
    const anchor = pts[2 + b * 3];
    if (anchor) {
      const a = Math.random() * Math.PI * 2;
      const blen = 28 + Math.random() * 34;
      branches.push(buildJaggedSegment(anchor.x, anchor.y, anchor.x + Math.cos(a) * blen, anchor.y + Math.sin(a) * blen, 4, 12));
    }
  }
  lightningArcs.push({ pts, branches, life: 0.44, maxLife: 0.44 });
  if (lightningArcs.length > 16) lightningArcs.shift();
}

function spawnStamp(x, y, char, color = '#B82B20') {
  stamps.push({
    x, y, char, color,
    rot: (Math.random() - 0.5) * 0.24,
    life: 0.85,
    maxLife: 0.85,
    scale: 1.48,
  });
  if (stamps.length > 8) stamps.shift();
}

function spawnBrushMark(x0, y0, x1, y1, color = '#221C16') {
  brushMarks.push({ x0, y0, x1, y1, color, life: 0.62, maxLife: 0.62 });
  if (brushMarks.length > 14) brushMarks.shift();
}

function spawnFloater(x, y, text, color = '#221C16') {
  floaters.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  if (floaters.length > 16) floaters.shift();
}

function triggerFoxTaunt(x) {
  foxTaunt.active = true;
  foxTaunt.timer = foxTaunt.maxTimer;
  foxTaunt.x = Math.max(95, Math.min(DESIGN_W - 95, x));
  audio.playFoxTaunt();
}

function getBossNodePos(boss, nodeIdx) {
  const scale = 0.48 + boss.z * 0.78;
  const orbitR = 64 * scale;
  const node = boss.nodes[nodeIdx];
  return {
    x: boss.x + Math.cos(node.ang) * orbitR,
    y: boss.y + Math.sin(node.ang) * orbitR,
    r: node.r * scale,
  };
}

function isLockItemAlive(item) {
  if (!item || !item.ref) return false;
  if (item.kind === 'enemy') {
    return item.ref.hp > 0 && enemies.indexOf(item.ref) !== -1;
  }
  if (item.kind === 'bossNode') {
    const boss = item.ref;
    return boss.hp > 0 && enemies.indexOf(boss) !== -1 && boss.nodes[item.nodeIdx] && boss.nodes[item.nodeIdx].alive;
  }
  if (item.kind === 'fireball') {
    return !item.ref.reflected && fireballs.indexOf(item.ref) !== -1;
  }
  return false;
}

function syncLockQueuePositions() {
  for (let i = lockQueue.length - 1; i >= 0; i--) {
    const item = lockQueue[i];
    if (!isLockItemAlive(item)) {
      lockQueue.splice(i, 1);
      continue;
    }
    if (item.kind === 'bossNode') {
      const pos = getBossNodePos(item.ref, item.nodeIdx);
      item.x = pos.x;
      item.y = pos.y;
    } else {
      item.x = item.ref.x;
      item.y = item.ref.y;
    }
  }
}

function hasLocked(kind, ref, nodeIdx = -1) {
  for (let i = 0; i < lockQueue.length; i++) {
    const it = lockQueue[i];
    if (it.kind === kind && it.ref === ref && it.nodeIdx === nodeIdx) return true;
  }
  return false;
}

function pushLockItem(kind, ref, x, y, nodeIdx = -1) {
  if (lockQueue.length >= MAX_LOCK) return false;
  if (hasLocked(kind, ref, nodeIdx)) return false;

  lockQueue.push({ kind, ref, nodeIdx, x, y });
  lockIdleTimer = 0;
  audio.playLockNote(lockQueue.length);

  // 锁敌瞬间朱砂涟漪火花
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI * 2 * k) / 6;
    spawnParticle(x, y, Math.cos(a) * 65, Math.sin(a) * 65, 3, '#F0C24B', 'spark', 0.25);
  }

  // 锁满七星时短促停顿后自动爆发「七星诛邪」
  if (lockQueue.length >= MAX_LOCK) {
    autoUnleashDelay = 0.16;
  }
  return true;
}

// 扫过目标即锁入「七星锁印」队列（自动跳过白「福」符，防误伤）
function tryLockAt(x, y, radiusBonus = 22) {
  if (mode !== 'playing' || actTransitionTimer > 0) return false;
  if (lockQueue.length >= MAX_LOCK) return false;
  let added = false;

  // 1. 优先锁可弹反的墨煞火球
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    if (fb.reflected) continue;
    const hitR = fb.radius * (0.55 + fb.z * 0.95) + radiusBonus;
    if (Math.hypot(x - fb.x, y - fb.y) <= hitR) {
      if (pushLockItem('fireball', fb, fb.x, fb.y)) added = true;
    }
  }

  // 2. 扫锁 Boss 的三枚「破」字符眼与各类敌妖/彩蛋符（跳过 blessing 福符）
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.type === 'blessing') continue;
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) {
        if (!e.nodes[n].alive) continue;
        const pos = getBossNodePos(e, n);
        if (Math.hypot(x - pos.x, y - pos.y) <= pos.r + radiusBonus + 10) {
          if (pushLockItem('bossNode', e, pos.x, pos.y, n)) added = true;
        }
      }
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    const hitR = e.radius * scale * 1.18 + radiusBonus;
    if (Math.hypot(x - e.x, y - e.y) <= hitR) {
      if (pushLockItem('enemy', e, e.x, e.y)) added = true;
    }
  }
  return added;
}

// 释放「点卯锁敌 · 七星贯杀」青锋游龙连穿！
function unleashLockChain(isSwordSeal = false) {
  syncLockQueuePositions();
  autoUnleashDelay = 0;
  lockIdleTimer = 0;

  if (lockQueue.length === 0) return false;

  const targets = lockQueue.splice(0, lockQueue.length);
  const count = targets.length;

  // 消耗 1 枚剑筹（锁敌 >= 2 时即使剑筹空也能以聚灵余劲强发，鼓励扫锁节奏）
  if (ammo > 0) {
    ammo -= 1;
    renderAmmoHUD();
  } else if (count === 1) {
    reloadAmmo(true);
    return false;
  }

  aim.recoil = 1;
  audio.playChainBurst(count);

  if (count >= 6) {
    showCallout('七星诛邪！', '七星', '#B82B20', 1.15);
    flashColor = '#FCE6A4';
    flashAlpha = 0.24;
  } else if (count >= 4) {
    showCallout('一剑贯长虹！', '贯杀', '#C88D22', 1.0);
    flashColor = '#FFF3D1';
    flashAlpha = 0.16;
  } else if (count === 3) {
    showCallout('三星连破', '连穿', '#235E55', 0.8);
  }

  if (count > maxChain) maxChain = count;

  let prevX = aim.x;
  let prevY = aim.y;
  for (let i = 0; i < count; i++) {
    const it = targets[i];
    chainExecQueue.push({
      item: it,
      fromX: prevX,
      fromY: prevY,
      seqIdx: i,
      totalCount: count,
      delay: i * 0.058,
      isSwordSeal: isSwordSeal || aim.swordSealBonus,
    });
    prevX = it.x;
    prevY = it.y;
  }
  return true;
}

// 隔空手势控制器 v3（3D 关节角 + 主舞台灵手）
const gesture = createSwordGestureController({
  videoEl,
  pipCanvas,
  pipTagEl: pipTag,
  designW: DESIGN_W,
  designH: DESIGN_H,
  onAim(x, y, isSwordSeal, tension = 0) {
    aim.inputMode = 'gesture';
    if (x !== null && y !== null) {
      aim.tx = x;
      aim.ty = y;
      // 隔空手势悬空扫过即自动点卯锁敌！
      if (mode === 'playing' && actTransitionTimer <= 0) {
        tryLockAt(x, y, isSwordSeal ? 28 : 22);
      }
    }
    aim.swordSealBonus = isSwordSeal;
    aim.tension = tension;
  },
  onTrigger(x, y, isSwordSeal) {
    if (mode !== 'playing' || actTransitionTimer > 0) return;
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    if (lockQueue.length > 0) {
      unleashLockChain(isSwordSeal);
    } else {
      fireSwordAt(x, y);
    }
  },
  onSlash(x0, y0, x1, y1, isSwordSeal) {
    if (mode !== 'playing' || actTransitionTimer > 0) return;
    aim.swordSealBonus = isSwordSeal;
    if (lockQueue.length >= 2) {
      unleashLockChain(isSwordSeal);
    }
    performSwordSlash(x0, y0, x1, y1);
  },
  onPalmDeflect(px, py) {
    if (mode !== 'playing') return;
    deflectNearestFireball(px, py, true);
  },
  onReload() {
    if (mode === 'playing') reloadAmmo(true);
  },
  onUltimate() {
    if (mode === 'playing' && ultCharge >= 100) triggerUltimate();
  },
  onStatus(state, message) {
    if (state === 'loading') {
      pipWrap.classList.remove('hidden');
      btnCamToggle.classList.add('active');
      showToast(message, 2600);
    } else if (state === 'ready') {
      pipWrap.classList.remove('hidden');
      gestureHint.classList.remove('hidden');
      btnCamToggle.classList.add('active');
      btnCamToggle.textContent = '手势中';
      btnPauseCam.querySelector('span').textContent = '关闭隔空剑指';
      pauseModeDesc.textContent = '当前模式：隔空剑指（3D 灵手本地识别）';
      showToast(message, 2400);
    } else {
      pipWrap.classList.add('hidden');
      gestureHint.classList.add('hidden');
      btnCamToggle.classList.remove('active');
      btnCamToggle.textContent = '隔空剑指';
      btnPauseCam.querySelector('span').textContent = '开启隔空剑指';
      pauseModeDesc.textContent = '当前模式：触控 / 鼠标御剑';
      if (message) showToast(message, 2400);
    }
  },
});

// HUD 脏检查缓存（零每帧 DOM innerHTML 重建，杜绝卡顿与重排）
const hudCache = {
  score: -1,
  hearts: -1,
  ammo: -1,
  ultPct: -1,
  combo: -1,
  waveText: '',
};

function renderHeartsHUD(force = false) {
  if (!force && hudCache.hearts === hearts) return;
  hudCache.hearts = hearts;
  let html = '';
  for (let i = 0; i < MAX_HEARTS; i++) {
    html += `<span class="heart-dot${i >= hearts ? ' lost' : ''}"></span>`;
  }
  heartsRow.innerHTML = html;
}

function renderAmmoHUD(force = false) {
  if (!force && hudCache.ammo === ammo) return;
  hudCache.ammo = ammo;
  let html = '';
  for (let i = 0; i < MAX_AMMO; i++) {
    html += `<span class="ammo-slip${i >= ammo ? ' spent' : ''}"></span>`;
  }
  ammoRow.innerHTML = html;
  btnReload.classList.toggle('low', ammo <= 1);
}

function renderUltHUD(force = false) {
  const pct = Math.min(100, Math.floor(ultCharge));
  if (!force && hudCache.ultPct === pct) return;
  hudCache.ultPct = pct;
  ultRing.style.height = pct + '%';
  ultPct.textContent = pct >= 100 ? '可放' : `${pct}%`;
  const ready = pct >= 100;
  btnUlt.disabled = !ready;
  btnUlt.classList.toggle('ready', ready);
}

function syncHUD(force = false) {
  if (force || hudCache.score !== score) {
    hudCache.score = score;
    scoreVal.textContent = String(score);
  }
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  const nextWaveText = actIdx < 2
    ? `${act.name} · ${Math.max(0, Math.ceil(act.duration - actTimer))}s`
    : act.name;
  if (force || hudCache.waveText !== nextWaveText) {
    hudCache.waveText = nextWaveText;
    wavePill.textContent = nextWaveText;
  }
  if (force || hudCache.combo !== combo) {
    hudCache.combo = combo;
    if (combo >= 2) {
      comboBadge.textContent = `连破 x${combo}`;
      comboBadge.classList.remove('hidden');
    } else {
      comboBadge.classList.add('hidden');
    }
  }
  renderHeartsHUD(force);
  renderAmmoHUD(force);
  renderUltHUD(force);
}

function resetRun() {
  score = 0;
  hearts = MAX_HEARTS;
  ammo = MAX_AMMO;
  ultCharge = 0;
  combo = 0;
  maxCombo = 0;
  kills = 0;
  maxChain = 0;

  actIdx = 0;
  actTimer = 0;
  actTransitionTimer = 0;
  bossSpawnedInAct = false;
  endlessWaveCount = 0;
  nightBlend = 0;
  slowMoTimer = 0;

  formationIdx = 0;
  waveTimer = 0.45;
  autoRegenTimer = 0;
  shakeTime = 0;
  flashAlpha = 0;
  hitstopTime = 0;
  lockIdleTimer = 0;
  autoUnleashDelay = 0;
  calloutBanner.active = false;
  foxTaunt.active = false;
  aim.tension = 0;

  lockQueue.length = 0;
  chainExecQueue.length = 0;
  dragonBolts.length = 0;
  ribbonTrails.length = 0;
  enemies.length = 0;
  fireballs.length = 0;
  bolts.length = 0;
  slashes.length = 0;
  shockwaves.length = 0;
  frostMandalas.length = 0;
  brushMarks.length = 0;
  lightningArcs.length = 0;
  halves.length = 0;
  stamps.length = 0;
  floaters.length = 0;
  cursorTrail.length = 0;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = false;
  audio.setNightMode(false);
  syncHUD(true);
}

function startPlay(enableCamera = false) {
  lifecycle.wake();
  audio.unlock();
  audio.startMusic();
  resetRun();
  mode = 'playing';
  titleOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  showActBanner(ACTS[0], 1.4);
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
  }
  if (enableCamera && !gesture.isActive() && !gesture.isStarting()) {
    gesture.start().finally(() => lifecycle.wake());
  }
}

function continueEndless() {
  lifecycle.wake();
  audio.unlock();
  audio.startMusic();
  audio.setNightMode(true);
  actIdx = 3;
  actTimer = 0;
  endlessWaveCount = 0;
  hearts = MAX_HEARTS;
  ammo = MAX_AMMO;
  mode = 'playing';
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
  }
  showActBanner(ACTS[3], 1.4);
  syncHUD();
}

function openPause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  gesture.setPaused(true);
  pauseOverlay.classList.remove('hidden');
}

function closePause() {
  if (mode !== 'paused') return;
  mode = 'playing';
  pauseOverlay.classList.add('hidden');
  gesture.setPaused(false);
}

function finishGame(isVictory = false) {
  mode = 'gameover';
  audio.stopMusic();
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');

  if (score > bestScore) {
    bestScore = score;
    storage.set(STORAGE_BEST_KEY, String(bestScore));
  }
  updateBestChip();

  let rank = '初入山门';
  let sub = '再试一局，扫锁连穿可触发七星诛邪！';
  if (isVictory || score >= 3600) {
    rank = '七星剑仙';
    sub = '子时伏妖，青锋游龙气贯长虹！';
  } else if (score >= 1800) {
    rank = '除煞天师';
    sub = '剑阵成势，群煞望风披靡';
  } else if (score >= 800) {
    rank = '青锋校尉';
    sub = '已谙点卯锁敌之道，连穿更盛';
  }

  resultRankSeal.textContent = rank;
  resultTitle.textContent = isVictory ? '子时伏妖大捷' : '灵心耗尽';
  resultSubtitle.textContent = sub;
  resScore.textContent = String(score);
  resCombo.textContent = String(maxCombo);
  resKills.textContent = String(kills);
  resChain.textContent = `${maxChain}连`;
  resBest.textContent = `历次最高：${bestScore}`;
  btnContinueEndless.classList.toggle('hidden', !isVictory);
  resultOverlay.classList.remove('hidden');
}

function backToTitle() {
  mode = 'title';
  audio.stopMusic();
  audio.setNightMode(false);
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
  nightBlend = 0;
  updateBestChip();
}

function reloadAmmo(playSfx = true) {
  if (ammo >= MAX_AMMO) return;
  ammo = MAX_AMMO;
  autoRegenTimer = 0;
  renderAmmoHUD();
  if (playSfx) {
    audio.playReload();
    spawnFloater(aim.x, Math.max(140, aim.y - 36), '回气圆满', '#235E55');
  }
}

function createEnemyEntity(type, laneX, laneY, speedMul, zStart = 0.12, extra = {}) {
  const speedBase = type === 'fox'
    ? 0.195
    : (type === 'lantern' ? 0.115 : (type === 'thunder' || type === 'frost' ? 0.135 : 0.148));
  const hp = type === 'lantern' ? 2 : 1;
  return {
    id: nextEntityId++,
    type,
    laneX,
    laneY,
    x: HORIZON_X + laneX * 0.18,
    y: HORIZON_Y + laneY * 0.18,
    z: zStart,
    vz: (extra.vzMul || 1) * speedBase * speedMul,
    phase: extra.phase !== undefined ? extra.phase : Math.random() * Math.PI * 2,
    hp,
    maxHp: hp,
    radius: type === 'lantern' ? 35 : (type === 'blessing' || type === 'thunder' || type === 'frost' ? 30 : 32),
    fireballTimer: type === 'lantern' ? (extra.fireDelay || (2.4 + Math.random() * 1.1)) : 99,
    hitFlash: 0,
  };
}

function spawnBoss() {
  const nodes = [
    { ang: -Math.PI * 0.5, alive: true, r: 19 },
    { ang: -Math.PI * 0.5 + (Math.PI * 2) / 3, alive: true, r: 19 },
    { ang: -Math.PI * 0.5 + (Math.PI * 4) / 3, alive: true, r: 19 },
  ];
  enemies.push({
    id: nextEntityId++,
    type: 'boss',
    laneX: 0,
    laneY: -26,
    x: HORIZON_X,
    y: HORIZON_Y,
    z: 0.16,
    targetZ: 0.62,
    vz: 0.16,
    phase: 0,
    hp: 6,
    maxHp: 6,
    radius: 56,
    nodes,
    fireballTimer: 3.2,
    hitFlash: 0,
    stunTimer: 0,
  });
  showCallout('百面纸傀现世！', '大妖', '#B82B20', 1.25);
  showToast('一气扫锁三枚「破」眼，或弹反墨煞火球重创大妖！', 3000);
}

// 编排式国风阵型生成（每波 3~6 个可读构图目标，天然适合扫锁七星连穿！）
function spawnFormation(name, speedMul) {
  // 限制同屏总数避免过载
  if (enemies.length >= 11) return;

  switch (name) {
    case 'crane_arc': {
      // 雁字五鹤阵：5 只朱砂纸鹤呈舒展大弧线展开，轮廓分明便于扫锁连穿
      const flip = Math.random() > 0.5 ? 1 : -1;
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) / 2; // -1..1
        const lx = flip * u * 165;
        const ly = -82 + Math.abs(u) * 145;
        enemies.push(createEnemyEntity('crane', lx, ly, speedMul, 0.22 + i * 0.03, { phase: i * 0.7 }));
      }
      break;
    }
    case 'crane_v': {
      // 飞燕倒阵：4 鹤 + 1 狡狐居中
      const coords = [[-125, -70], [-65, 25], [65, 25], [125, -70]];
      coords.forEach(([lx, ly], i) => {
        enemies.push(createEnemyEntity('crane', lx, ly, speedMul, 0.13 + i * 0.02));
      });
      enemies.push(createEnemyEntity('fox', 0, -25, speedMul, 0.16));
      break;
    }
    case 'fox_thunder': {
      // 双狐戏雷阵：中间一枚红雷符，两侧纸狐与双鹤环伺
      enemies.push(createEnemyEntity('thunder', 0, -15, speedMul, 0.15));
      enemies.push(createEnemyEntity('fox', -115, -55, speedMul, 0.13));
      enemies.push(createEnemyEntity('fox', 115, -55, speedMul, 0.13));
      enemies.push(createEnemyEntity('crane', -78, 70, speedMul, 0.12));
      enemies.push(createEnemyEntity('crane', 78, 70, speedMul, 0.12));
      break;
    }
    case 'bamboo_cross': {
      // 翠竹穿林阵：两排交错纸鹤与纸狐
      enemies.push(createEnemyEntity('crane', -120, -85, speedMul, 0.16));
      enemies.push(createEnemyEntity('crane', -40, -20, speedMul, 0.14));
      enemies.push(createEnemyEntity('crane', 40, 45, speedMul, 0.12));
      enemies.push(createEnemyEntity('fox', 118, -35, speedMul, 0.15));
      break;
    }
    case 'blessing_ring': {
      // 福煞错位阵：中央白福符，四角纸煞环伺（测试扫锁避福）
      enemies.push(createEnemyEntity('blessing', 0, 5, speedMul, 0.14));
      enemies.push(createEnemyEntity('crane', -112, -75, speedMul, 0.13));
      enemies.push(createEnemyEntity('crane', 112, -75, speedMul, 0.13));
      enemies.push(createEnemyEntity('fox', -105, 82, speedMul, 0.12));
      enemies.push(createEnemyEntity('crane', 105, 82, speedMul, 0.12));
      break;
    }
    case 'twin_lanterns': {
      // 双墨灯夹击阵：左右宫灯鬼 + 中路霜符 + 双鹤
      enemies.push(createEnemyEntity('lantern', -104, -35, speedMul, 0.14, { fireDelay: 2.3 }));
      enemies.push(createEnemyEntity('lantern', 104, -35, speedMul, 0.14, { fireDelay: 3.1 }));
      enemies.push(createEnemyEntity('frost', 0, 55, speedMul, 0.13));
      enemies.push(createEnemyEntity('crane', -45, -90, speedMul, 0.12));
      enemies.push(createEnemyEntity('crane', 45, -90, speedMul, 0.12));
      break;
    }
    case 'fox_lantern_thunder': {
      // 狐影灯阵
      enemies.push(createEnemyEntity('lantern', 0, -68, speedMul, 0.14, { fireDelay: 2.5 }));
      enemies.push(createEnemyEntity('fox', -115, 22, speedMul, 0.13));
      enemies.push(createEnemyEntity('fox', 115, 22, speedMul, 0.13));
      enemies.push(createEnemyEntity('thunder', 0, 82, speedMul, 0.12));
      break;
    }
    case 'frost_swarm': {
      // 寒霜六鹤阵：先扫霜符缓时，再一气连穿全收
      enemies.push(createEnemyEntity('frost', -110, -45, speedMul, 0.16));
      for (let i = 0; i < 4; i++) {
        enemies.push(createEnemyEntity('crane', -50 + i * 58, -80 + (i % 2) * 95, speedMul, 0.12 + i * 0.02));
      }
      enemies.push(createEnemyEntity('fox', 88, 72, speedMul, 0.13));
      break;
    }
    case 'boss_escort_a': {
      // Boss 护卫阵 A：双鹤 + 引雷符
      enemies.push(createEnemyEntity('crane', -124, 65, speedMul, 0.14));
      enemies.push(createEnemyEntity('crane', 124, 65, speedMul, 0.14));
      if (!enemies.some((e) => e.type === 'thunder' || e.type === 'frost')) {
        enemies.push(createEnemyEntity('thunder', (Math.random() > 0.5 ? 1 : -1) * 98, -78, speedMul, 0.13));
      }
      break;
    }
    case 'boss_escort_b': {
      // Boss 护卫阵 B：双狐 + 寒霜符
      enemies.push(createEnemyEntity('fox', -118, 45, speedMul, 0.14));
      enemies.push(createEnemyEntity('fox', 118, 45, speedMul, 0.14));
      if (!enemies.some((e) => e.type === 'thunder' || e.type === 'frost')) {
        enemies.push(createEnemyEntity('frost', 0, 95, speedMul, 0.13));
      }
      break;
    }
    default: {
      enemies.push(createEnemyEntity('crane', (Math.random() - 0.5) * 240, -60 + Math.random() * 140, speedMul));
    }
  }
}

function spawnFireball(fromX, fromY, fromBoss = false) {
  fireballs.push({
    id: nextEntityId++,
    x: fromX,
    y: fromY,
    sx: fromX,
    sy: fromY,
    tx: DESIGN_W * 0.5 + (Math.random() - 0.5) * 120,
    ty: DESIGN_H * 0.58,
    z: 0.25,
    vz: fromBoss ? 0.38 : 0.32,
    reflected: false,
    fromBoss,
    radius: 22,
    phase: 0,
  });
}

function splitEnemy(enemy, slashAngle) {
  const color = enemy.type === 'lantern' ? '#241E1C' : (enemy.type === 'fox' ? '#C93524' : '#D93C2A');
  const scale = 0.48 + enemy.z * 0.78;
  for (let side = -1; side <= 1; side += 2) {
    halves.push({
      x: enemy.x + side * 6,
      y: enemy.y,
      vx: side * (62 + Math.random() * 48),
      vy: -74 - Math.random() * 45,
      rot: slashAngle + side * 0.18,
      vrot: side * (4.0 + Math.random() * 3.0),
      scale,
      color,
      side,
      life: 0.65,
      maxLife: 0.65,
    });
  }
}

function burstPaperFX(x, y, primaryColor, count = 18) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 85 + Math.random() * 230;
    const mod = i % 5;
    if (mod === 0 || mod === 1) {
      // 炽金流萤火星（lighter 发光粒子）
      spawnParticle(x, y, Math.cos(ang) * spd * 1.15, Math.sin(ang) * spd - 45, 2.8 + Math.random() * 3.8, '#FCE18D', 'ember', 0.42 + Math.random() * 0.28);
    } else if (mod === 2) {
      // 泼墨飞溅墨滴
      spawnParticle(x, y, Math.cos(ang) * spd * 0.9, Math.sin(ang) * spd - 20, 3.2 + Math.random() * 4.5, '#1D1510', 'inkdrop', 0.40 + Math.random() * 0.24);
    } else {
      // 剪纸菱形花瓣碎片
      spawnParticle(x, y, Math.cos(ang) * spd * 0.85, Math.sin(ang) * spd - 55, 4.2 + Math.random() * 5.2, primaryColor, 'paper', 0.56 + Math.random() * 0.26);
    }
  }
}

function triggerLightningChain(originX, originY) {
  audio.playThunderChain();
  flashColor = '#FDE7A2';
  flashAlpha = 0.34;
  shakeTime = 0.28;
  shakeAmp = 8.5;
  hitstopTime = 0.05;
  showCallout('九霄引雷！', '雷法', '#C88D22', 1.0);
  spawnShockwave(originX, originY, { kind: 'gold', scale: 1.35, maxR: 88, angle: -0.4 });

  // 使用快照安全遍历，彻底杜绝数组中途变更导致的 undefined 崩溃卡死
  const snapshot = enemies.slice();
  let prevX = originX;
  let prevY = originY;
  let cleared = 0;
  for (let i = snapshot.length - 1; i >= 0; i--) {
    const e = snapshot[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'blessing' || e.type === 'thunder' || e.type === 'frost') continue;
    spawnLightningBolt(prevX, prevY, e.x, e.y);
    spawnShockwave(e.x, e.y, { kind: 'gold', scale: 0.95, maxR: 54, angle: Math.atan2(e.y - prevY, e.x - prevX) });
    prevX = e.x;
    prevY = e.y;
    if (e.type === 'boss') {
      const aliveNode = e.nodes.find((n) => n.alive);
      if (aliveNode) {
        aliveNode.alive = false;
        damageBoss(e, 1, '雷破符眼 +260', 260);
      } else {
        damageBoss(e, 1, '九霄雷创 +260', 260);
      }
      cleared += 1;
    } else {
      const curIdx = enemies.indexOf(e);
      if (curIdx !== -1) enemies.splice(curIdx, 1);
      splitEnemy(e, -0.5);
      burstPaperFX(e.x, e.y, '#F0C24B', 16);
      kills += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      score += 150;
      cleared += 1;
    }
  }
  ultCharge = Math.min(100, ultCharge + 18);
  spawnStamp(originX, originY, '雷', '#B82B20');
  spawnFloater(originX, originY - 28, `连锁诛妖 x${Math.max(1, cleared)}`, '#B82B20');
  syncHUD();
}

function triggerFrostSlow(x, y) {
  audio.playFrostSlow();
  slowMoTimer = 4.6;
  flashColor = '#C9F0EE';
  flashAlpha = 0.24;
  showCallout('寒霜凝神！', '缓时', '#235E55', 0.95);
  frostMandalas.push({ x, y, life: 0.85, maxLife: 0.85 });
  if (frostMandalas.length > 4) frostMandalas.shift();
  spawnShockwave(x, y, { kind: 'deflect', scale: 1.3, maxR: 92, ringColor: '#6CD3C9' });
  spawnStamp(x, y, '霜', '#1E6E66');
  spawnFloater(x, y - 24, '时缓 4.6s · 趁机扫锁！', '#1E6E66');
  burstPaperFX(x, y, '#6CD3C9', 20);
  ultCharge = Math.min(100, ultCharge + 14);
  syncHUD();
}

function damageBoss(boss, amount, label, pts) {
  boss.hp = Math.max(0, boss.hp - amount);
  boss.hitFlash = 0.24;
  boss.stunTimer = 0.45;
  shakeTime = 0.24;
  shakeAmp = 7.5;
  hitstopTime = 0.05;
  score += pts;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  ultCharge = Math.min(100, ultCharge + 16);
  spawnStamp(boss.x, boss.y - 12, '破', '#B82B20');
  spawnFloater(boss.x, boss.y - 44, label, '#F0C24B');
  spawnShockwave(boss.x, boss.y, { kind: 'gold', scale: 1.4, maxR: 86, angle: -0.6 });
  burstPaperFX(boss.x, boss.y, '#B82B20', 24);

  if (boss.hp <= 0) {
    const idx = enemies.indexOf(boss);
    if (idx !== -1) enemies.splice(idx, 1);
    kills += 1;
    score += 700;
    flashColor = '#FCE18D';
    flashAlpha = 0.44;
    showCallout('大妖伏诛！', '圆满', '#B82B20', 1.35);
    audio.playUltimate();
    burstPaperFX(boss.x, boss.y, '#F0C24B', 38);
    syncHUD();
    window.setTimeout(() => {
      if (mode === 'playing') finishGame(true);
    }, 950);
    return;
  }

  // 三枚符眼全破但 Boss 未倒时，重生三枚符眼进入狂暴二阶段
  const anyAlive = boss.nodes.some((n) => n.alive);
  if (!anyAlive) {
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    showToast('百面纸傀重聚三枚朱砂符眼，再扫一轮！', 2200);
  }
  syncHUD();
}

function reflectFireball(fb) {
  if (fb.reflected) return;
  fb.reflected = true;
  fb.vz = -0.92;
  audio.playDeflect();
  hitstopTime = 0.045;
  shakeTime = 0.2;
  shakeAmp = 6.5;
  flashColor = '#FCE6A4';
  flashAlpha = 0.2;
  showCallout('铜钟弹反！', '弹反', '#235E55', 0.9);
  spawnShockwave(fb.x, fb.y, { kind: 'deflect', scale: 1.35, maxR: 82, ringColor: '#4BA898', angle: -0.5 });
  spawnStamp(fb.x, fb.y, '反', '#235E55');
  spawnFloater(fb.x, fb.y - 26, '煞弹逆返 +180', '#235E55');
  burstPaperFX(fb.x, fb.y, '#F0C24B', 16);
  score += 180;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  ultCharge = Math.min(100, ultCharge + 18);
  syncHUD();
}

function deflectNearestFireball(px, py, isPalm = false) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < fireballs.length; i++) {
    const fb = fireballs[i];
    if (fb.reflected) continue;
    const d = isPalm ? Math.hypot(fb.x - px, fb.y - py) * 0.4 : Math.hypot(fb.x - px, fb.y - py);
    if (d < bestDist && (isPalm || d <= 68)) {
      bestDist = d;
      best = fb;
    }
  }
  if (!best) return false;
  reflectFireball(best);
  return true;
}

function hitEnemy(idx, hitAngle, damage = 1, chainMult = 1.0, bonusSeal = false) {
  const e = enemies[idx];
  if (!e) return;

  if (e.type === 'blessing') {
    enemies.splice(idx, 1);
    audio.playBlessingHit();
    combo = 0;
    score = Math.max(0, score - 90);
    shakeTime = 0.2;
    shakeAmp = 6;
    spawnStamp(e.x, e.y, '戒', '#235E55');
    spawnFloater(e.x, e.y - 24, '误伤福符 -90', '#235E55');
    burstPaperFX(e.x, e.y, '#235E55', 14);
    syncHUD();
    return;
  }

  if (e.type === 'thunder') {
    const tx = e.x;
    const ty = e.y;
    enemies.splice(idx, 1);
    triggerLightningChain(tx, ty);
    return;
  }

  if (e.type === 'frost') {
    const fx = e.x;
    const fy = e.y;
    enemies.splice(idx, 1);
    triggerFrostSlow(fx, fy);
    return;
  }

  e.hp -= damage;
  e.hitFlash = 0.16;
  spawnBrushMark(
    e.x - Math.cos(hitAngle) * 34,
    e.y - Math.sin(hitAngle) * 34,
    e.x + Math.cos(hitAngle) * 34,
    e.y + Math.sin(hitAngle) * 34,
    nightBlend > 0.5 ? '#F4CA5A' : '#1E1712'
  );

  if (e.hp > 0) {
    audio.playArmorCrack();
    shakeTime = 0.1;
    shakeAmp = 3.5;
    spawnShockwave(e.x, e.y, { kind: 'gold', scale: 0.72, maxR: 42, angle: hitAngle });
    spawnFloater(e.x, e.y - 22, '破甲！', '#D8A334');
    burstPaperFX(e.x, e.y, '#D8A334', 12);
    return;
  }

  enemies.splice(idx, 1);
  kills += 1;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;

  const basePts = e.type === 'fox' ? 150 : (e.type === 'lantern' ? 210 : 100);
  const sealMul = bonusSeal ? 1.35 : 1.0;
  const comboMul = 1 + Math.min(1.8, (combo - 1) * 0.12);
  const gained = Math.round(basePts * sealMul * comboMul * chainMult);
  score += gained;
  ultCharge = Math.min(100, ultCharge + (e.type === 'lantern' ? 15 : 10));

  audio.playPaperSlice(combo);
  hitstopTime = Math.max(hitstopTime, 0.024);
  shakeTime = 0.12;
  shakeAmp = e.type === 'lantern' ? 5.5 : 3.6;
  splitEnemy(e, hitAngle);
  // 十字剑芒 + 泼墨震荡波 + 小弧月牙刀光
  const isGoldenHit = bonusSeal || chainMult > 1.1;
  spawnShockwave(e.x, e.y, {
    kind: isGoldenHit ? 'gold' : 'red',
    angle: hitAngle,
    scale: e.type === 'lantern' ? 1.25 : (isGoldenHit ? 1.08 : 0.92),
    maxR: isGoldenHit ? 68 : 54,
  });
  slashes.push({
    x0: e.x - Math.cos(hitAngle) * 44,
    y0: e.y - Math.sin(hitAngle) * 44,
    x1: e.x + Math.cos(hitAngle) * 44,
    y1: e.y + Math.sin(hitAngle) * 44,
    curveDir: (combo % 2 === 0 ? 1 : -1),
    width: isGoldenHit ? 20 : 14,
    life: 0.24,
    maxLife: 0.24,
    golden: isGoldenHit,
  });
  burstPaperFX(e.x, e.y, e.type === 'lantern' ? '#2A2623' : '#C93524', 18);

  if (chainMult > 1.25) {
    spawnStamp(e.x, e.y, '贯', '#B82B20');
  } else if (combo >= 5 && combo % 5 === 0) {
    spawnStamp(e.x, e.y, '斩', '#B82B20');
  } else {
    spawnStamp(e.x, e.y, '破', bonusSeal ? '#C89028' : '#B82B20');
  }
  spawnFloater(e.x, e.y - 24, `+${gained}`, bonusSeal || chainMult > 1.1 ? '#C89028' : '#1E1712');
  syncHUD();
}

// 单点精准飞剑（无锁敌队列时直接击发）
function fireSwordAt(tx, ty) {
  if (mode !== 'playing' || actTransitionTimer > 0) return;
  if (ammo <= 0) {
    reloadAmmo(true);
    return;
  }

  ammo -= 1;
  autoRegenTimer = 0;
  aim.recoil = 1;
  audio.playSwordFire();
  renderAmmoHUD();

  const sx = aim.x + 28;
  const sy = aim.y + 42;
  bolts.push({
    x0: sx, y0: sy, x1: tx, y1: ty,
    t: 0, dur: 0.14,
    golden: aim.swordSealBonus || ultCharge >= 100 || slowMoTimer > 0,
  });

  // 1. 优先弹反命中的墨煞火球
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    if (fb.reflected) continue;
    const r = fb.radius * (0.55 + fb.z * 0.95) + 22;
    if (Math.hypot(tx - fb.x, ty - fb.y) <= r) {
      reflectFireball(fb);
      return;
    }
  }

  // 2. 命中 Boss 符眼或敌妖
  let bestIdx = -1;
  let bestBossNode = null;
  let bestDist = Infinity;

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) {
        if (!e.nodes[n].alive) continue;
        const pos = getBossNodePos(e, n);
        const d = Math.hypot(tx - pos.x, ty - pos.y);
        if (d <= pos.r + 26 && d < bestDist) {
          bestDist = d;
          bestBossNode = { boss: e, nodeIdx: n, x: pos.x, y: pos.y };
          bestIdx = -1;
        }
      }
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    const hitR = e.radius * scale * 1.18 + 20;
    const d = Math.hypot(tx - e.x, ty - e.y);
    if (d <= hitR && d < bestDist) {
      bestDist = d;
      bestIdx = i;
      bestBossNode = null;
    }
  }

  if (bestBossNode) {
    bestBossNode.boss.nodes[bestBossNode.nodeIdx].alive = false;
    spawnBrushMark(bestBossNode.x - 24, bestBossNode.y - 24, bestBossNode.x + 24, bestBossNode.y + 24, '#FCE18D');
    audio.playPaperSlice(combo + 2);
    damageBoss(bestBossNode.boss, 1, '破煞符眼 +220', 220);
    return;
  }

  if (bestIdx !== -1) {
    const ang = Math.atan2(ty - sy, tx - sx);
    hitEnemy(bestIdx, ang, 1, 1.0, aim.swordSealBonus);
  } else {
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * Math.PI * 2;
      spawnParticle(tx, ty, Math.cos(a) * 55, Math.sin(a) * 55, 2.5, '#594A39', 'ink', 0.25);
    }
  }
}

// 青锋剑气横斩（高速手势横划或触控快滑，不耗剑筹！使用快照遍历彻底杜绝雷符清屏引发崩溃卡死）
function performSwordSlash(x0, y0, x1, y1) {
  if (mode !== 'playing' || actTransitionTimer > 0) return;
  audio.playSwordSlash();
  const ang = Math.atan2(y1 - y0, x1 - x0);
  slashes.push({
    x0, y0, x1, y1,
    curveDir: x1 >= x0 ? 1 : -1,
    width: 28,
    life: 0.36,
    maxLife: 0.36,
    golden: aim.swordSealBonus || slowMoTimer > 0,
  });

  // 弹反沿线火球（快照遍历）
  const fbSnap = fireballs.slice();
  for (let i = fbSnap.length - 1; i >= 0; i--) {
    const fb = fbSnap[i];
    if (!fb || fb.reflected || fireballs.indexOf(fb) === -1) continue;
    if (distPointToSegment(fb.x, fb.y, x0, y0, x1, y1) <= 46) {
      reflectFireball(fb);
    }
  }

  // 斩裂沿线所有妖邪（快照遍历 + 实时校验下标，跳过福符防误伤）
  const enemySnap = enemies.slice();
  let slashKills = 0;
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || e.type === 'blessing') continue;
    const curIdx = enemies.indexOf(e);
    if (curIdx === -1) continue;
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) {
        if (!e.nodes[n].alive) continue;
        const pos = getBossNodePos(e, n);
        if (distPointToSegment(pos.x, pos.y, x0, y0, x1, y1) <= pos.r + 24) {
          e.nodes[n].alive = false;
          damageBoss(e, 1, '剑气斩眼 +240', 240);
          slashKills += 1;
        }
      }
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    const hitR = e.radius * scale + 28;
    if (distPointToSegment(e.x, e.y, x0, y0, x1, y1) <= hitR) {
      hitEnemy(curIdx, ang, 1, 1.1, true);
      slashKills += 1;
    }
  }
  if (slashKills >= 2) {
    showCallout(`剑气连斩 x${slashKills}！`, '横斩', '#235E55', 0.85);
  }
}

// 万剑归宗大招（天穹剑雨 + 满屏金虹连斩，使用安全快照遍历）
function triggerUltimate() {
  if (mode !== 'playing' || ultCharge < 100) return;
  ultCharge = 0;
  lockQueue.length = 0;
  audio.playUltimate();
  flashColor = '#FCE6A4';
  flashAlpha = 0.44;
  shakeTime = 0.36;
  shakeAmp = 10;
  hitstopTime = 0.055;
  showCallout('万剑归宗！', '奥义', '#B82B20', 1.25);

  // 14 道天穹金虹斜斩背景视觉奇观
  for (let k = 0; k < 14; k++) {
    const sx = 24 + (k / 13) * (DESIGN_W - 48);
    const sy = 105 + (k % 3) * 28;
    const ex = sx + (k % 2 === 0 ? 55 : -55);
    const ey = 520 + (k % 4) * 45;
    bolts.push({ x0: sx, y0: sy, x1: ex, y1: ey, t: -k * 0.04, dur: 0.28, golden: true });
  }

  // 弹反全场火球
  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    if (fbSnap[i] && !fbSnap[i].reflected) reflectFireball(fbSnap[i]);
  }

  // 斩杀全场妖邪（安全快照遍历，跳过福符）
  const enemySnap = enemies.slice();
  let swept = 0;
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || e.type === 'blessing') continue;
    const curIdx = enemies.indexOf(e);
    if (curIdx === -1) continue;
    bolts.push({
      x0: DESIGN_W * 0.5 + (Math.random() - 0.5) * 240,
      y0: 110,
      x1: e.x, y1: e.y, t: 0, dur: 0.24, golden: true,
    });
    spawnShockwave(e.x, e.y, { kind: 'gold', scale: 1.15, maxR: 72, angle: -0.7 });
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) e.nodes[n].alive = false;
      damageBoss(e, 2, '万剑镇魔 +420', 420);
      swept += 1;
    } else {
      enemies.splice(curIdx, 1);
      splitEnemy(e, -0.7);
      burstPaperFX(e.x, e.y, '#F0C24B', 18);
      kills += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      score += 140;
      swept += 1;
    }
  }

  ammo = MAX_AMMO;
  spawnStamp(DESIGN_W * 0.5, DESIGN_H * 0.36, '剑', '#B82B20');
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.45, `万剑破煞 x${Math.max(1, swept)}`, '#B82B20');
  syncHUD();
}

function loseHeart(reason, x = DESIGN_W * 0.5, isFoxLeak = true) {
  hearts = Math.max(0, hearts - 1);
  combo = 0;
  shakeTime = 0.26;
  shakeAmp = 9;
  flashColor = '#B82B20';
  flashAlpha = 0.28;
  audio.playDamage();
  if (isFoxLeak) triggerFoxTaunt(x);
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.56, reason, '#B82B20');
  syncHUD();
  if (hearts <= 0) {
    finishGame(false);
  }
}

// 执行一条「剑龙游穿」命中
function resolveDragonBoltImpact(db) {
  const it = db.item;
  if (!isLockItemAlive(it)) return;

  const chainMult = 1 + db.seqIdx * 0.26;
  const armorBreakDmg = db.totalCount >= 3 ? 2 : 1; // 三星以上连穿自带破甲，一剑破墨灯！

  if (it.kind === 'fireball') {
    reflectFireball(it.ref);
    return;
  }
  if (it.kind === 'bossNode') {
    const boss = it.ref;
    boss.nodes[it.nodeIdx].alive = false;
    spawnBrushMark(db.x1 - 24, db.y1 - 24, db.x1 + 24, db.y1 + 24, '#FCE18D');
    audio.playPaperSlice(combo + db.seqIdx + 1);
    damageBoss(boss, 1, `七星破眼 +${Math.round(230 * chainMult)}`, Math.round(230 * chainMult));
    return;
  }
  if (it.kind === 'enemy') {
    const idx = enemies.indexOf(it.ref);
    if (idx !== -1) {
      const ang = Math.atan2(db.y1 - db.y0, db.x1 - db.x0);
      hitEnemy(idx, ang, armorBreakDmg, chainMult, db.isSwordSeal || db.totalCount >= 3);
    }
  }
}

// 触控与鼠标交互（按住滑屏串联七星锁印 -> 松手唤剑龙连穿；轻点直发；快划横斩）
let activePointerId = null;
let pointerDownPos = null;
let pointerDownTime = 0;
let pointerLastPos = null;
let pointerMovedDist = 0;

function onPointerDown(ev) {
  if (mode !== 'playing') return;
  if (ev.target !== canvas) return;
  audio.unlock();
  if (activePointerId !== null) return;

  activePointerId = ev.pointerId;
  const p = scaler.clientToLogical(ev.clientX, ev.clientY);
  aim.inputMode = 'touch';
  aim.tx = p.x;
  aim.ty = p.y;
  aim.x = p.x;
  aim.y = p.y;
  pointerDownPos = p;
  pointerLastPos = p;
  pointerDownTime = performance.now();
  pointerMovedDist = 0;

  if (actTransitionTimer <= 0) {
    tryLockAt(p.x, p.y, 24);
  }
}

function onPointerMove(ev) {
  if (mode !== 'playing') return;
  const p = scaler.clientToLogical(ev.clientX, ev.clientY);
  if (ev.pointerType === 'mouse' && activePointerId === null) {
    aim.inputMode = 'touch';
    aim.tx = p.x;
    aim.ty = p.y;
    return;
  }
  if (activePointerId !== ev.pointerId) return;

  aim.tx = p.x;
  aim.ty = p.y;
  if (pointerLastPos) {
    pointerMovedDist += Math.hypot(p.x - pointerLastPos.x, p.y - pointerLastPos.y);
  }
  pointerLastPos = p;

  if (actTransitionTimer <= 0) {
    tryLockAt(p.x, p.y, 26);
  }
}

function onPointerUp(ev) {
  if (activePointerId !== ev.pointerId) return;
  activePointerId = null;
  if (mode !== 'playing' || !pointerDownPos || actTransitionTimer > 0) {
    pointerDownPos = null;
    pointerLastPos = null;
    return;
  }

  const endPos = scaler.clientToLogical(ev.clientX, ev.clientY);
  const dtSec = Math.max(0.02, (performance.now() - pointerDownTime) * 0.001);
  const directDist = Math.hypot(endPos.x - pointerDownPos.x, endPos.y - pointerDownPos.y);

  if (lockQueue.length >= 2) {
    // 扫锁 >= 2 个目标：松手即爆「七星贯杀」青锋游龙！
    unleashLockChain(false);
  } else if (lockQueue.length === 1) {
    if (directDist >= 105 && directDist / dtSec >= 800) {
      unleashLockChain(false);
      performSwordSlash(pointerDownPos.x, pointerDownPos.y, endPos.x, endPos.y);
    } else {
      unleashLockChain(false);
    }
  } else if (directDist >= 92 && directDist / dtSec >= 760) {
    // 空地高速挥划：触发青锋剑气斩
    performSwordSlash(pointerDownPos.x, pointerDownPos.y, endPos.x, endPos.y);
  } else {
    // 轻点直发精准飞剑
    fireSwordAt(endPos.x, endPos.y);
  }

  pointerDownPos = null;
  pointerLastPos = null;
}

canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', () => {
  activePointerId = null;
  pointerDownPos = null;
  pointerLastPos = null;
});

// 桌面键鼠快捷控制
window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Escape') {
    if (mode === 'playing') openPause();
    else if (mode === 'paused') closePause();
    return;
  }
  if (mode !== 'playing') return;
  if (ev.code === 'Space') {
    ev.preventDefault();
    audio.unlock();
    if (lockQueue.length > 0) unleashLockChain(false);
    else fireSwordAt(aim.x, aim.y);
  } else if (ev.code === 'KeyR') {
    reloadAmmo(true);
  } else if (ev.code === 'KeyE' || ev.code === 'KeyQ') {
    triggerUltimate();
  }
});

// UI 按钮事件绑定
btnStartTouch.addEventListener('click', () => startPlay(false));
btnStartGesture.addEventListener('click', () => startPlay(true));
btnReload.addEventListener('click', () => { audio.unlock(); reloadAmmo(true); });
btnUlt.addEventListener('click', () => { audio.unlock(); triggerUltimate(); });
btnPause.addEventListener('click', () => openPause());
btnResume.addEventListener('click', () => closePause());
btnRestartPause.addEventListener('click', () => startPlay(false));
btnContinueEndless.addEventListener('click', () => continueEndless());
btnReplay.addEventListener('click', () => startPlay(false));
btnBackTitle.addEventListener('click', () => backToTitle());

btnMute.addEventListener('click', () => {
  audio.unlock();
  const next = !audio.isMuted();
  audio.setMuted(next);
  btnMute.textContent = next ? '静' : '音';
  btnMute.classList.toggle('active', next);
});

async function toggleCameraMode() {
  lifecycle.wake();
  audio.unlock();
  if (gesture.isActive() || gesture.isStarting()) {
    gesture.stop();
  } else {
    await gesture.start();
    lifecycle.wake();
  }
}

btnCamToggle.addEventListener('click', toggleCameraMode);
btnPauseCam.addEventListener('click', async () => {
  await toggleCameraMode();
  if (mode === 'paused') closePause();
});

// 更新循环
function update(dt, nowMs) {
  elapsedTime += dt;

  // 背景尺寸变动时重烘焙宣纸底图
  if (scaler.view.cssW !== bgW || scaler.view.cssH !== bgH) {
    bgW = scaler.view.cssW;
    bgH = scaler.view.cssH;
    paperBgDay = bakeStageBackdrop(bgW, bgH, false);
    paperBgNight = bakeStageBackdrop(bgW, bgH, true);
  }

  // 漂浮水墨竹叶与微光纸尘（首屏与战局常驻）
  for (let i = 0; i < bambooLeaves.length; i++) {
    const lf = bambooLeaves[i];
    lf.x += (lf.vx + Math.sin(elapsedTime * 1.4 + lf.phase) * 14) * dt;
    lf.y += lf.vy * dt;
    lf.rot += lf.vrot * dt;
    if (lf.y > DESIGN_H + 20 || lf.x < -30) {
      lf.x = DESIGN_W + 10 + (i * 23) % 80;
      lf.y = -15 - (i * 31) % 180;
    }
  }
  for (let i = 0; i < embers.length; i++) {
    const em = embers[i];
    em.y -= em.vy * dt;
    em.x += Math.sin(elapsedTime * 1.3 + em.phase) * 8 * dt;
    if (em.y < -12) {
      em.y = DESIGN_H + 12;
      em.x = (em.x + 117) % DESIGN_W;
    }
  }

  if (mode !== 'playing') return;

  // 日夜天色平滑过渡
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  const targetNight = act.night ? 1 : 0;
  nightBlend += (targetNight - nightBlend) * Math.min(1, dt * 1.4);

  // 驱动隔空手势识别（传入火球威胁态用于展掌瞬弹反）
  const hasIncomingThreat = fireballs.some((fb) => !fb.reflected && fb.z > 0.36);
  gesture.update(nowMs, ultCharge >= 100, hasIncomingThreat);

  // 准星跟手平滑 + 流光剑指拖尾采样
  const prevAimX = aim.x;
  const prevAimY = aim.y;
  const lerpK = Math.min(1, dt * 22);
  aim.x += (aim.tx - aim.x) * lerpK;
  aim.y += (aim.ty - aim.y) * lerpK;
  aim.recoil = Math.max(0, aim.recoil - dt * 5.2);

  if (activePointerId !== null || gesture.isActive()) {
    if (Math.hypot(aim.x - prevAimX, aim.y - prevAimY) > 2.2) {
      cursorTrail.push({ x: aim.x, y: aim.y, life: 0.24, maxLife: 0.24 });
      if (cursorTrail.length > 14) cursorTrail.shift();
    }
  }
  for (let i = cursorTrail.length - 1; i >= 0; i--) {
    cursorTrail[i].life -= dt;
    if (cursorTrail[i].life <= 0) cursorTrail.splice(i, 1);
  }

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.55);
  if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - dt);
  if (foxTaunt.active) {
    foxTaunt.timer -= dt;
    if (foxTaunt.timer <= 0) foxTaunt.active = false;
  }
  if (calloutBanner.active) {
    calloutBanner.timer -= dt;
    if (calloutBanner.timer <= 0) calloutBanner.active = false;
  }

  // 命中顿帧（仍保持音效、手势和剑龙队列丝滑）
  if (hitstopTime > 0) {
    hitstopTime = Math.max(0, hitstopTime - dt);
    return;
  }

  // 换幕歇臂喘息
  if (actTransitionTimer > 0) {
    actTransitionTimer -= dt;
    if (actTransitionTimer <= 0) {
      actTransitionTimer = 0;
      actBanner.classList.add('hidden');
      if (act.hasBoss && !bossSpawnedInAct) {
        bossSpawnedInAct = true;
        spawnBoss();
      }
    }
    return;
  }

  // 同步锁敌位置 & 相机悬空锁敌的温和自动释放
  syncLockQueuePositions();
  if (autoUnleashDelay > 0) {
    autoUnleashDelay -= dt;
    if (autoUnleashDelay <= 0 && lockQueue.length > 0) {
      unleashLockChain(aim.swordSealBonus);
    }
  } else if (lockQueue.length > 0 && activePointerId === null && gesture.isActive()) {
    lockIdleTimer += dt;
    if (lockIdleTimer >= 1.55) {
      unleashLockChain(aim.swordSealBonus);
    }
  }

  // 调度「七星贯杀」青锋游龙顺序出鞘
  for (let i = chainExecQueue.length - 1; i >= 0; i--) {
    const job = chainExecQueue[i];
    job.delay -= dt;
    if (job.delay <= 0) {
      chainExecQueue.splice(i, 1);
      if (!isLockItemAlive(job.item)) continue;
      const targetPos = job.item.kind === 'bossNode'
        ? getBossNodePos(job.item.ref, job.item.nodeIdx)
        : { x: job.item.ref.x, y: job.item.ref.y };
      const mx = (job.fromX + targetPos.x) * 0.5 + (job.seqIdx % 2 === 0 ? -48 : 48);
      const my = (job.fromY + targetPos.y) * 0.5 - 36;
      const trailPts = [];
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const inv = 1 - u;
        trailPts.push({
          x: inv * inv * job.fromX + 2 * inv * u * mx + u * u * targetPos.x,
          y: inv * inv * job.fromY + 2 * inv * u * my + u * u * targetPos.y,
        });
      }
      dragonBolts.push({
        item: job.item,
        x0: job.fromX, y0: job.fromY,
        cx: mx, cy: my,
        x1: targetPos.x, y1: targetPos.y,
        t: 0, dur: 0.14,
        seqIdx: job.seqIdx,
        totalCount: job.totalCount,
        isSwordSeal: job.isSwordSeal,
        history: [{ x: job.fromX, y: job.fromY }],
      });
      ribbonTrails.push({
        pts: trailPts,
        life: 0.48, maxLife: 0.48, golden: job.totalCount >= 3 || job.isSwordSeal,
      });
      audio.playSwordFire();
    }
  }

  // 更新飞行中的剑龙（记录实迹飘带与沿途迸发流金火星）
  for (let i = dragonBolts.length - 1; i >= 0; i--) {
    const db = dragonBolts[i];
    db.t += dt / db.dur;
    if (isLockItemAlive(db.item)) {
      if (db.item.kind === 'bossNode') {
        const pos = getBossNodePos(db.item.ref, db.item.nodeIdx);
        db.x1 = pos.x;
        db.y1 = pos.y;
      } else {
        db.x1 = db.item.ref.x;
        db.y1 = db.item.ref.y;
      }
    }
    const u = Math.min(1, Math.max(0, db.t));
    const inv = 1 - u;
    const px = inv * inv * db.x0 + 2 * inv * u * db.cx + u * u * db.x1;
    const py = inv * inv * db.y0 + 2 * inv * u * db.cy + u * u * db.y1;
    db.history.push({ x: px, y: py });
    if (db.history.length > 10) db.history.shift();
    if (Math.random() < 0.65) {
      spawnParticle(px, py, (Math.random() - 0.5) * 45, (Math.random() - 0.5) * 45 - 20, 2.4 + Math.random() * 2.2, '#FCE18D', 'ember', 0.28);
    }
    if (db.t >= 1) {
      dragonBolts.splice(i, 1);
      resolveDragonBoltImpact(db);
    }
  }

  // 幕次倒计时推进
  actTimer += dt;
  if (actIdx < 2 && actTimer >= act.duration) {
    actIdx += 1;
    actTimer = 0;
    formationIdx = 0;
    const nextAct = ACTS[actIdx];
    audio.setNightMode(!!nextAct.night);
    ammo = MAX_AMMO;
    lockQueue.length = 0;
    renderAmmoHUD();
    showActBanner(nextAct, 1.85);
    syncHUD();
    return;
  }
  syncHUD();

  // 剑筹自动缓回气
  if (ammo < MAX_AMMO) {
    autoRegenTimer += dt;
    if (autoRegenTimer >= (ammo === 0 ? 1.55 : 2.1)) {
      autoRegenTimer = 0;
      ammo += 1;
      renderAmmoHUD();
    }
  }

  // 缓时倍率：霜符 0.36x；正在点卯扫锁 >= 2 目标时自动享 0.62x 凝神专注缓时！
  const focusSlow = lockQueue.length >= 2 ? 0.62 : 1.0;
  const timeScale = slowMoTimer > 0 ? 0.36 : focusSlow;
  const worldDt = dt * timeScale;

  // 编排阵型刷怪节奏
  waveTimer -= worldDt;
  if (waveTimer <= 0) {
    const fList = act.formations;
    const fName = fList[formationIdx % fList.length];
    formationIdx += 1;
    spawnFormation(fName, act.speedMul);
    if (actIdx === 3) {
      endlessWaveCount += 1;
      if (endlessWaveCount % 5 === 0 && !enemies.some((e) => e.type === 'boss')) {
        spawnBoss();
      }
    }
    waveTimer = act.waveGap;
  }

  // 更新敌人与 Boss
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.phase += worldDt * (e.type === 'fox' ? 5.2 : 3.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.type === 'boss') {
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.z < e.targetZ) e.z = Math.min(e.targetZ, e.z + e.vz * worldDt);
      e.x = HORIZON_X + Math.sin(elapsedTime * 0.72) * 58;
      e.y = HORIZON_Y - 12 + Math.cos(elapsedTime * 1.15) * 24;
      for (let n = 0; n < e.nodes.length; n++) {
        e.nodes[n].ang += worldDt * (e.stunTimer > 0 ? 0.35 : 1.12);
      }
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0) {
        e.fireballTimer = 3.2;
        spawnFireball(e.x, e.y + 18, true);
      }
      continue;
    }

    e.z += e.vz * worldDt;
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.45) * 44 : Math.sin(e.phase) * 14;
    const persp = 0.24 + e.z * 0.86;
    e.x = Math.max(44, Math.min(DESIGN_W - 44, HORIZON_X + e.laneX * persp + sway * e.z));
    e.y = Math.max(138, Math.min(DESIGN_H - 210, HORIZON_Y + e.laneY * persp + Math.cos(e.phase) * 8));

    if (e.type === 'lantern' && e.z > 0.3 && e.z < 0.86) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 3.6;
        spawnFireball(e.x, e.y, false);
      }
    }

    if (e.z >= 1.0) {
      const lx = e.x;
      const type = e.type;
      enemies.splice(i, 1);
      if (type === 'blessing') {
        score += 90;
        spawnFloater(lx, DESIGN_H * 0.56, '福泽临门 +90', '#235E55');
        syncHUD();
      } else if (type !== 'thunder' && type !== 'frost') {
        loseHeart('煞气逼近，失一灵心！', lx, true);
        if (mode !== 'playing') break;
      }
    }
  }

  // 更新墨煞火球（可弹反逆袭重创大妖！）
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.phase += dt * 11;
    fb.z += fb.vz * (fb.reflected ? dt : worldDt);

    if (fb.reflected) {
      const boss = enemies.find((e) => e.type === 'boss');
      const targetX = boss ? boss.x : fb.sx;
      const targetY = boss ? boss.y : fb.sy;
      fb.x += (targetX - fb.x) * Math.min(1, dt * 8.5);
      fb.y += (targetY - fb.y) * Math.min(1, dt * 8.5);
      if (fb.z <= 0.26 || (boss && Math.hypot(fb.x - boss.x, fb.y - boss.y) < 48)) {
        fireballs.splice(i, 1);
        if (boss) {
          damageBoss(boss, 2, '铜钟反煞重创 +380！', 380);
        } else {
          burstPaperFX(fb.x, fb.y, '#F0C24B', 14);
        }
      }
    } else {
      const prog = Math.max(0, Math.min(1, (fb.z - 0.25) / 0.75));
      fb.x = fb.sx + (fb.tx - fb.sx) * prog;
      fb.y = fb.sy + (fb.ty - fb.sy) * prog;
      if (fb.z >= 1.0) {
        fireballs.splice(i, 1);
        loseHeart('遭墨煞火球击中！', fb.x, false);
        if (mode !== 'playing') break;
      }
    }
  }

  // 特效生命周期
  for (let i = bolts.length - 1; i >= 0; i--) {
    bolts[i].t += dt / bolts[i].dur;
    if (bolts[i].t >= 1) bolts.splice(i, 1);
  }
  for (let i = ribbonTrails.length - 1; i >= 0; i--) {
    ribbonTrails[i].life -= dt;
    if (ribbonTrails[i].life <= 0) ribbonTrails.splice(i, 1);
  }
  for (let i = slashes.length - 1; i >= 0; i--) {
    slashes[i].life -= dt;
    if (slashes[i].life <= 0) slashes.splice(i, 1);
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    shockwaves[i].life -= dt;
    if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
  }
  for (let i = frostMandalas.length - 1; i >= 0; i--) {
    frostMandalas[i].life -= dt;
    if (frostMandalas[i].life <= 0) frostMandalas.splice(i, 1);
  }
  for (let i = brushMarks.length - 1; i >= 0; i--) {
    brushMarks[i].life -= dt;
    if (brushMarks[i].life <= 0) brushMarks.splice(i, 1);
  }
  for (let i = lightningArcs.length - 1; i >= 0; i--) {
    lightningArcs[i].life -= dt;
    if (lightningArcs[i].life <= 0) lightningArcs.splice(i, 1);
  }
  for (let i = halves.length - 1; i >= 0; i--) {
    const h = halves[i];
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.vy += 290 * dt;
    h.rot += h.vrot * dt;
    h.life -= dt;
    if (h.life <= 0) halves.splice(i, 1);
  }
  for (let i = stamps.length - 1; i >= 0; i--) {
    const s = stamps[i];
    s.life -= dt;
    s.scale += (1 - s.scale) * Math.min(1, dt * 14);
    if (s.life <= 0) stamps.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 42 * dt;
    f.life -= dt;
    if (f.life <= 0) floaters.splice(i, 1);
  }
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 175 * dt;
    p.rot += p.vrot * dt;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }
}

// 渲染辅助：漏怪狐面探头
function drawFoxTauntPeek(ctx) {
  if (!foxTaunt.active) return;
  const p = 1 - foxTaunt.timer / foxTaunt.maxTimer;
  const lift = p < 0.25 ? p / 0.25 : (p > 0.72 ? (1 - p) / 0.28 : 1);
  const y = DESIGN_H - 132 + (1 - lift) * 66;
  ctx.save();
  ctx.translate(foxTaunt.x, y);
  drawPaperFox(ctx, 0, 0, 0.78, elapsedTime * 7, 0);
  if (lift > 0.65) {
    ctx.fillStyle = '#FAF2DE';
    ctx.strokeStyle = '#B82B20';
    ctx.lineWidth = 1.6;
    ctx.fillRect(24, -44, 54, 24);
    ctx.strokeRect(24, -44, 54, 24);
    ctx.fillStyle = '#B82B20';
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('嘻嘻~', 51, -32);
  }
  ctx.restore();
}

// 主渲染循环
function render() {
  const ctx = scaler.ctx;

  // 1. 全屏背景外延（水墨竹林宝塔绯日 / 子时血月平滑叠加）
  scaler.beginFullBleed();
  ctx.drawImage(paperBgDay, 0, 0, scaler.view.cssW, scaler.view.cssH);
  if (nightBlend > 0.01) {
    ctx.save();
    ctx.globalAlpha = nightBlend;
    ctx.drawImage(paperBgNight, 0, 0, scaler.view.cssW, scaler.view.cssH);
    ctx.restore();
  }

  // 缓时冷青纱幕 / 锁敌凝神压暗
  if (slowMoTimer > 0) {
    ctx.fillStyle = `rgba(42, 134, 128, ${Math.min(0.2, slowMoTimer * 0.05)})`;
    ctx.fillRect(0, 0, scaler.view.cssW, scaler.view.cssH);
  } else if (mode === 'playing' && lockQueue.length >= 2) {
    ctx.fillStyle = 'rgba(20, 14, 10, 0.12)';
    ctx.fillRect(0, 0, scaler.view.cssW, scaler.view.cssH);
  }

  // 2. 严格等比逻辑舞台
  scaler.beginLogical();
  ctx.save();
  if (shakeTime > 0) {
    ctx.translate((Math.random() - 0.5) * shakeAmp * 2, (Math.random() - 0.5) * shakeAmp * 2);
  }

  // 漂浮水墨竹叶与微光纸尘
  ctx.save();
  for (let i = 0; i < bambooLeaves.length; i++) {
    const lf = bambooLeaves[i];
    ctx.save();
    ctx.translate(lf.x, lf.y);
    ctx.rotate(lf.rot);
    ctx.fillStyle = nightBlend > 0.5 ? 'rgba(232, 184, 96, 0.24)' : 'rgba(54, 62, 50, 0.28)';
    ctx.beginPath();
    ctx.moveTo(-lf.len, 0);
    ctx.quadraticCurveTo(0, -3.2, lf.len, 0);
    ctx.quadraticCurveTo(0, 3.2, -lf.len, 0);
    ctx.fill();
    ctx.restore();
  }
  for (let i = 0; i < embers.length; i++) {
    const em = embers[i];
    ctx.fillStyle = nightBlend > 0.5 ? 'rgba(248, 206, 118, 0.42)' : 'rgba(196, 138, 48, 0.28)';
    ctx.beginPath();
    ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (mode === 'title') {
    // 首屏：三只折纸鹤翩跹 + 对标 G01 的中央双墨环三剑图腾（居中留白不压任何文字）
    for (let i = 0; i < titleCranes.length; i++) {
      const tc = titleCranes[i];
      const cx = tc.x + Math.sin(elapsedTime * 0.8 + tc.phase) * 14;
      const cy = tc.y + Math.cos(elapsedTime * 1.05 + tc.phase) * 9;
      drawPaperCrane(ctx, cx, cy, tc.scale, elapsedTime * 2.2 + tc.phase, 0);
    }
    drawTitleEmblem(ctx, DESIGN_W * 0.5, 332, elapsedTime, glowGold, glowJade);
    ctx.restore();
    return;
  }

  // 3. 宣纸飞白剑痕
  for (let i = 0; i < brushMarks.length; i++) {
    const b = brushMarks[i];
    const alpha = Math.max(0, b.life / b.maxLife) * 0.6;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x0, b.y0);
    ctx.lineTo(b.x1, b.y1);
    ctx.stroke();
    ctx.restore();
  }

  // 4. 剑龙连穿矿物彩流光飘带 + 实时剑指滑屏流光拖尾（浅纸高对比、夜幕耀流光）
  const isNight = nightBlend > 0.5;
  for (let i = 0; i < ribbonTrails.length; i++) {
    const rt = ribbonTrails[i];
    const alpha = Math.max(0, rt.life / rt.maxLife);
    drawTaperedRibbon(
      ctx,
      rt.pts,
      (rt.golden ? 16 : 12) * alpha,
      rt.golden ? '#B82B20' : '#145850',
      rt.golden ? '#E89E1E' : '#27A693',
      '#FFF8DF',
      alpha * 0.92,
      isNight
    );
  }

  if (cursorTrail.length >= 2) {
    const isHot = lockQueue.length > 0 || aim.swordSealBonus;
    drawTaperedRibbon(
      ctx,
      cursorTrail,
      isHot ? 12 : 8.5,
      isHot ? '#B82B20' : '#145850',
      isHot ? '#E89E1E' : '#27A693',
      '#FFF8DF',
      0.78,
      isNight
    );
  }

  // 寒霜六瓣道纹法阵
  for (let i = 0; i < frostMandalas.length; i++) {
    drawFrostMandala(ctx, frostMandalas[i], glowFrost);
  }

  // 5. 按景深排序绘制妖邪与道符
  const sorted = enemies.slice().sort((a, b) => a.z - b.z);
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const scale = 0.48 + e.z * 0.78;
    if (e.type === 'boss') {
      drawBossPuppet(ctx, e, glowGold, glowRed);
    } else if (e.type === 'crane') {
      drawPaperCrane(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    } else if (e.type === 'fox') {
      drawPaperFox(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    } else if (e.type === 'lantern') {
      const chargeRatio = e.fireballTimer < 1.1 ? (1 - e.fireballTimer / 1.1) : 0;
      drawInkLantern(ctx, e.x, e.y, scale, e.phase, e.hp, e.hitFlash, chargeRatio);
    } else if (e.type === 'blessing') {
      drawTalisman(ctx, e.x, e.y, scale, e.phase, 'blessing', glowJade);
    } else if (e.type === 'thunder') {
      drawTalisman(ctx, e.x, e.y, scale, e.phase, 'thunder', glowRed);
    } else if (e.type === 'frost') {
      drawTalisman(ctx, e.x, e.y, scale, e.phase, 'frost', glowFrost);
    }
  }

  // 6. 墨煞火球
  for (let i = 0; i < fireballs.length; i++) {
    drawFireball(ctx, fireballs[i], glowGold, glowRed);
  }

  // 7. 裂开飘落纸片半身
  for (let i = 0; i < halves.length; i++) {
    const h = halves[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, h.life / h.maxLife);
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);
    ctx.scale(h.scale, h.scale);
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.lineTo(h.side * 25, -4);
    ctx.lineTo(h.side * 12, 20);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 8. 连锁引雷多段分叉电弧
  for (let i = 0; i < lightningArcs.length; i++) {
    drawForkedLightning(ctx, lightningArcs[i], glowGold);
  }

  // 9. 月牙飞白青锋剑气斩
  for (let i = 0; i < slashes.length; i++) {
    drawCrescentSlash(ctx, slashes[i], glowGold, glowJade, nightBlend);
  }

  // 9.5 十字剑芒 + 泼墨有机震荡波
  for (let i = 0; i < shockwaves.length; i++) {
    drawInkShockwave(ctx, shockwaves[i], glowGold, glowJade, glowRed, nightBlend);
  }

  // 10. 直线飞剑 & 曲线七星游龙剑（带石青/赤金矿物彩彗尾！）
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i];
    if (b.t < 0) continue;
    const u = Math.min(1, b.t);
    const tailU = Math.max(0, u - 0.55);
    const tx0 = b.x0 + (b.x1 - b.x0) * tailU;
    const ty0 = b.y0 + (b.y1 - b.y0) * tailU;
    const cx = b.x0 + (b.x1 - b.x0) * u;
    const cy = b.y0 + (b.y1 - b.y0) * u;
    const ang = Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
    const bPts = [
      { x: tx0, y: ty0 },
      { x: (tx0 + cx) * 0.5, y: (ty0 + cy) * 0.5 },
      { x: cx, y: cy },
    ];
    drawTaperedRibbon(
      ctx,
      bPts,
      b.golden ? 13 : 10,
      b.golden ? '#B82B20' : '#145850',
      b.golden ? '#E89E1E' : '#27A693',
      '#FFF8DF',
      0.92,
      isNight
    );
    drawFlyingSword(ctx, cx, cy, ang, 0.86, b.golden, b.golden ? glowGold : glowJade);
  }

  for (let i = 0; i < dragonBolts.length; i++) {
    const db = dragonBolts[i];
    const u = Math.min(1, Math.max(0, db.t));
    const inv = 1 - u;
    const px = inv * inv * db.x0 + 2 * inv * u * db.cx + u * u * db.x1;
    const py = inv * inv * db.y0 + 2 * inv * u * db.cy + u * u * db.y1;
    const dx = 2 * inv * (db.cx - db.x0) + 2 * u * (db.x1 - db.cx);
    const dy = 2 * inv * (db.cy - db.y0) + 2 * u * (db.y1 - db.cy);
    const ang = Math.atan2(dy, dx);
    const golden = db.totalCount >= 3 || db.isSwordSeal;
    if (db.history && db.history.length >= 2) {
      drawTaperedRibbon(
        ctx,
        db.history,
        16,
        golden ? '#B82B20' : '#145850',
        golden ? '#E89E1E' : '#27A693',
        '#FFF8DF',
        0.95,
        isNight
      );
    }
    drawFlyingSword(ctx, px, py, ang, 0.96, golden, golden ? glowGold : glowJade);
  }

  // 11. 混合材质粒子特效（炽金流萤火星 + 泼墨飞溅滴 + 菱形剪纸花瓣）
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.shape === 'ember') {
      if (isNight) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      ctx.fillStyle = isNight ? p.color : '#E09218';
      ctx.beginPath();
      ctx.moveTo(-p.size * 1.4, 0);
      ctx.lineTo(0, -p.size * 0.45);
      ctx.lineTo(p.size * 1.4, 0);
      ctx.lineTo(0, p.size * 0.45);
      ctx.closePath();
      ctx.fill();
    } else if (p.shape === 'paper') {
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 0.85);
      ctx.lineTo(p.size * 0.55, 0);
      ctx.lineTo(0, p.size * 0.85);
      ctx.lineTo(-p.size * 0.55, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      // 泼墨飞溅墨滴
      ctx.globalAlpha = a * 0.82;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.65, p.size * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 12. 圆形雕纹朱砂印章与描边飘字
  for (let i = 0; i < stamps.length; i++) {
    const s = stamps[i];
    const a = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = a * 0.86;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.scale(s.scale, s.scale);
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(252, 245, 228, 0.72)';
    ctx.fill();
    ctx.fillStyle = s.color;
    ctx.font = 'bold 18px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.char, 0, 1);
    ctx.restore();
  }

  for (let i = 0; i < floaters.length; i++) {
    const f = floaters[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.font = 'bold 15px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = nightBlend > 0.5 ? 'rgba(14, 9, 8, 0.85)' : 'rgba(252, 244, 226, 0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = nightBlend > 0.5 && f.color === '#1E1712' ? '#FCE6A4' : f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  // 13. 点卯锁敌流光曲线丝带与八卦双环锁印
  drawLockChain(ctx, lockQueue, aim.x, aim.y, elapsedTime, glowGold, glowRed);

  // 14. 主舞台「青金水墨灵手」（开启摄像头隔空手势时直接融入画面施法）
  if (gesture.isActive()) {
    const handPts = gesture.getStageHandPoints();
    if (handPts) {
      drawSpiritHand(ctx, handPts, aim.swordSealBonus, aim.tension, nightBlend, glowJade, glowGold);
    }
  }

  // 15. 准星与七星流光飞剑阵
  drawSwordFormation(
    ctx, aim, lockQueue.length, ultCharge >= 100, slowMoTimer > 0,
    elapsedTime, nightBlend, glowJade, glowGold
  );

  // 16. 漏怪狐面探头嘲讽 & 泼墨飞白挥毫剑招破空字
  drawFoxTauntPeek(ctx);
  drawCalloutCutIn(ctx, calloutBanner, DESIGN_W, DESIGN_H, glowGold);

  ctx.restore();

  // 全屏闪光
  if (flashAlpha > 0.01) {
    scaler.beginFullBleed();
    ctx.save();
    ctx.globalAlpha = flashAlpha;
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, scaler.view.cssW, scaler.view.cssH);
    ctx.restore();
  }
}

// 主动画循环 + S5 生命周期严谨托管（try/finally 保底，单帧异常永不锁死主循环）
let rafId = 0;
let lastFrameMs = 0;
let lifecyclePaused = false;

function loop(nowMs) {
  if (lifecyclePaused) {
    rafId = 0;
    return;
  }
  const dt = lastFrameMs ? Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) * 0.001)) : 0.016;
  lastFrameMs = nowMs;
  try {
    update(dt, nowMs);
    render();
  } catch (_) {
    // 防御单帧意外异常导致 rAF 断链卡死
  } finally {
    if (!lifecyclePaused) {
      rafId = window.requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  }
}

function startLoop() {
  if (rafId) return;
  lastFrameMs = 0;
  rafId = window.requestAnimationFrame(loop);
}

const lifecycle = bindS5Lifecycle({
  onPause() {
    lifecyclePaused = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    audio.suspendAll();
    gesture.setPaused(true);
  },
  onResume() {
    lifecyclePaused = false;
    audio.resumeAll();
    if (mode === 'playing') {
      gesture.setPaused(false);
    }
    startLoop();
  },
});

updateBestChip();
syncHUD(true);
startLoop();

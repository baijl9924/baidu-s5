/**
 * 《一指剑诀：悬空点煞》v2 主循环与剪纸立体戏台渲染引擎
 * 升级亮点：
 * 1. 手势成型实时张力环 + 剑指高速横划「青锋剑气斩」+ 掌推弹反墨煞火球
 * 2. 折纸双面明暗脊线 + 纸艺投影 + 前景古寺雕花窗棂/悬灯景深 + 子时夜幕无缝切换
 * 3. 引雷红符（连锁雷爆清屏）+ 寒霜青符（4.5秒凝神缓时）+ 漏怪纸狐探头坏笑嘲讽
 * 4. 65秒三幕防手酸紧凑演武（换幕1.8s垂手歇臂）+ 击败大妖后解锁无尽模式
 */

import { getSafeStorage, bindS5Lifecycle } from './storage.js';
import { createSwordAudio } from './audio.js';
import { createSwordGestureController } from './gesture.js';

const DESIGN_W = 390;
const DESIGN_H = 844;
const HORIZON_X = 195;
const HORIZON_Y = 300;
const MAX_AMMO = 6;
const MAX_HEARTS = 3;
const STORAGE_BEST_KEY = 's5_sword_seal_best_v1';

const ACTS = [
  {
    seal: '第壹幕',
    shortName: '纸鸢破阵',
    name: '第壹幕 · 纸鸢破阵',
    sub: '扣指点射或横划斩纸 · 试试点爆红雷符！',
    duration: 18,
    spawnGap: 1.42,
    speedMul: 0.94,
    night: false,
    types: ['crane', 'crane', 'fox', 'crane', 'thunder'],
  },
  {
    seal: '第贰幕',
    shortName: '墨灯护福',
    name: '第贰幕 · 墨灯护福',
    sub: '垂手歇息片刻 · 墨灯会吐煞弹，点「霜」可缓时',
    duration: 22,
    spawnGap: 1.24,
    speedMul: 1.08,
    night: false,
    types: ['crane', 'fox', 'lantern', 'lantern', 'blessing', 'frost', 'thunder'],
  },
  {
    seal: '第叁幕',
    shortName: '子时百面傀儡',
    name: '第叁幕 · 子时傀儡',
    sub: '子时夜戏启幕 · 弹反煞弹或点破三枚朱砂符眼！',
    duration: 999,
    spawnGap: 1.48,
    speedMul: 1.12,
    night: true,
    hasBoss: true,
    types: ['crane', 'fox', 'thunder', 'frost'],
  },
  {
    seal: '无尽演武',
    shortName: '万符除煞',
    name: '无尽 · 万符除煞',
    sub: '大妖再临，尽展剑仙风采！',
    duration: 9999,
    spawnGap: 0.98,
    speedMul: 1.26,
    night: true,
    types: ['crane', 'fox', 'lantern', 'blessing', 'thunder', 'frost'],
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

// 离屏烘焙宣纸日景 / 子时朱红夜戏双底图（零每帧纹理生成开销）
function bakePaperBackdrop(w, h, isNight = false) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const c = off.getContext('2d');

  const bg = c.createRadialGradient(w * 0.5, h * 0.34, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
  if (!isNight) {
    bg.addColorStop(0, '#F7ECD3');
    bg.addColorStop(0.55, '#ECD9B2');
    bg.addColorStop(1, '#D5B885');
  } else {
    bg.addColorStop(0, '#462520');
    bg.addColorStop(0.52, '#2C1B1A');
    bg.addColorStop(1, '#181011');
  }
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // 子时冷月
  if (isNight) {
    const moon = c.createRadialGradient(w * 0.5, h * 0.33, 6, w * 0.5, h * 0.33, Math.min(w, h) * 0.24);
    moon.addColorStop(0, 'rgba(248, 224, 168, 0.55)');
    moon.addColorStop(0.45, 'rgba(208, 96, 62, 0.16)');
    moon.addColorStop(1, 'rgba(40, 20, 18, 0)');
    c.fillStyle = moon;
    c.fillRect(0, 0, w, h);
  }

  // 宣纸细纤维
  let seed = isNight ? 4242 : 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  c.strokeStyle = isNight ? 'rgba(245, 220, 175, 0.05)' : 'rgba(130, 102, 64, 0.08)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 320; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const ang = rand() * Math.PI * 2;
    const len = 3 + rand() * 11;
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  }
  c.stroke();

  // 三层剪纸远山剪影 + 纸边亮脊
  const drawRidge = (baseY, amp, freq, fill, edge) => {
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 16; x += 16) {
      const y = baseY - Math.sin(x * freq + baseY) * amp - Math.cos(x * freq * 2.1) * (amp * 0.42);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = edge;
    c.lineWidth = 1.2;
    c.stroke();
  };

  if (!isNight) {
    drawRidge(h * 0.55, 36, 0.008, 'rgba(66, 78, 72, 0.10)', 'rgba(255, 248, 232, 0.35)');
    drawRidge(h * 0.67, 28, 0.011, 'rgba(54, 62, 56, 0.13)', 'rgba(255, 248, 232, 0.30)');
    drawRidge(h * 0.79, 22, 0.015, 'rgba(46, 40, 32, 0.13)', 'rgba(255, 248, 232, 0.22)');
  } else {
    drawRidge(h * 0.55, 36, 0.008, 'rgba(18, 12, 14, 0.42)', 'rgba(216, 132, 68, 0.18)');
    drawRidge(h * 0.67, 28, 0.011, 'rgba(14, 9, 11, 0.58)', 'rgba(216, 132, 68, 0.16)');
    drawRidge(h * 0.79, 22, 0.015, 'rgba(10, 7, 8, 0.72)', 'rgba(216, 132, 68, 0.12)');
  }

  // 云雾横带
  const mist = c.createLinearGradient(0, h * 0.44, 0, h * 0.76);
  if (!isNight) {
    mist.addColorStop(0, 'rgba(247, 235, 209, 0)');
    mist.addColorStop(0.5, 'rgba(247, 235, 209, 0.44)');
    mist.addColorStop(1, 'rgba(247, 235, 209, 0)');
  } else {
    mist.addColorStop(0, 'rgba(184, 43, 32, 0)');
    mist.addColorStop(0.5, 'rgba(184, 43, 32, 0.14)');
    mist.addColorStop(1, 'rgba(24, 14, 14, 0)');
  }
  c.fillStyle = mist;
  c.fillRect(0, h * 0.44, w, h * 0.32);

  // 古寺戏台左右木质纸框暗角（营造立体戏台感）
  const vig = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
  vig.addColorStop(0, 'rgba(40, 24, 12, 0)');
  vig.addColorStop(1, isNight ? 'rgba(8, 4, 4, 0.48)' : 'rgba(72, 46, 20, 0.24)');
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  return off;
}

// 点到线段距离（用于剑气横斩精确命中判定）
function distPointToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 0.001) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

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
const resAcc = document.getElementById('res-acc');
const resBest = document.getElementById('res-best');
const btnContinueEndless = document.getElementById('btn-continue-endless');
const btnReplay = document.getElementById('btn-replay');
const btnBackTitle = document.getElementById('btn-back-title');

const storage = getSafeStorage();
const audio = createSwordAudio();
const scaler = createStageScaler(canvas, DESIGN_W, DESIGN_H, 2);

let paperBgDay = bakePaperBackdrop(scaler.view.cssW, scaler.view.cssH, false);
let paperBgNight = bakePaperBackdrop(scaler.view.cssW, scaler.view.cssH, true);
let bgW = scaler.view.cssW;
let bgH = scaler.view.cssH;

// 游戏状态
let mode = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
let score = 0;
let bestScore = parseInt(storage.get(STORAGE_BEST_KEY, '0'), 10) || 0;
let hearts = MAX_HEARTS;
let ammo = MAX_AMMO;
let ultCharge = 0;
let combo = 0;
let maxCombo = 0;
let kills = 0;
let shotsFired = 0;
let shotsHit = 0;

let actIdx = 0;
let actTimer = 0;
let actTransitionTimer = 0;
let bossSpawnedInAct = false;
let endlessUnlocked = false;
let nightBlend = 0;
let slowMoTimer = 0;

let spawnTimer = 0.7;
let autoRegenTimer = 0;
let shakeTime = 0;
let shakeAmp = 0;
let flashAlpha = 0;
let flashColor = '#FFF3D1';
let hitstopTime = 0;
let elapsedTime = 0;
let toastTimer = 0;

// 漏怪纸狐探头嘲讽
const foxTaunt = { active: false, timer: 0, maxTimer: 1.15, x: DESIGN_W * 0.5 };

// 瞄准、悬空青锋与实时张力状态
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
const brushMarks = [];
const lightningArcs = [];
const halves = [];
const stamps = [];
const floaters = [];

const PARTICLE_POOL_SIZE = 180;
const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
  active: false, x: 0, y: 0, vx: 0, vy: 0, size: 4, rot: 0, vrot: 0,
  life: 0, maxLife: 0.6, color: '#B82B20', shape: 'paper',
}));

const embers = Array.from({ length: 24 }, (_, i) => ({
  x: ((i * 73) % DESIGN_W),
  y: ((i * 119) % DESIGN_H),
  vy: 8 + (i % 5) * 4,
  phase: i * 0.9,
  r: 1.2 + (i % 3) * 0.6,
}));

const titleCranes = [
  { x: 75, y: 240, phase: 0, scale: 0.68 },
  { x: 315, y: 310, phase: 2.1, scale: 0.80 },
  { x: 140, y: 495, phase: 4.2, scale: 0.60 },
];

function showToast(msg, durationMs = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
    toastTimer = 0;
  }, durationMs);
}

function showActBanner(act, durationSec = 1.8) {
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

function spawnStamp(x, y, char, color = '#B82B20') {
  stamps.push({
    x, y, char, color,
    rot: (Math.random() - 0.5) * 0.28,
    life: 0.9,
    maxLife: 0.9,
    scale: 1.38,
  });
  if (stamps.length > 10) stamps.shift();
}

function spawnBrushMark(x0, y0, x1, y1, color = '#221C16') {
  brushMarks.push({ x0, y0, x1, y1, color, life: 0.65, maxLife: 0.65 });
  if (brushMarks.length > 12) brushMarks.shift();
}

function spawnFloater(x, y, text, color = '#221C16') {
  floaters.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  if (floaters.length > 14) floaters.shift();
}

function triggerFoxTaunt(x) {
  foxTaunt.active = true;
  foxTaunt.timer = foxTaunt.maxTimer;
  foxTaunt.x = Math.max(95, Math.min(DESIGN_W - 95, x));
  audio.playFoxTaunt();
}

// 隔空手势控制器 v2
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
    }
    aim.swordSealBonus = isSwordSeal;
    aim.tension = tension;
  },
  onFire(x, y, isSwordSeal) {
    if (mode !== 'playing' || actTransitionTimer > 0) return;
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    fireSwordAt(x, y);
  },
  onSlash(x0, y0, x1, y1, isSwordSeal) {
    if (mode !== 'playing' || actTransitionTimer > 0) return;
    aim.swordSealBonus = isSwordSeal;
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
      btnPauseCam.textContent = '关闭隔空剑指';
      pauseModeDesc.textContent = '当前模式：隔空剑指（前摄本地识别）';
      showToast(message, 2400);
    } else {
      pipWrap.classList.add('hidden');
      gestureHint.classList.add('hidden');
      btnCamToggle.classList.remove('active');
      btnCamToggle.textContent = '隔空剑指';
      btnPauseCam.textContent = '开启隔空剑指';
      pauseModeDesc.textContent = '当前模式：触控 / 鼠标御剑';
      if (message) showToast(message, 2400);
    }
  },
});

function renderHeartsHUD() {
  let html = '';
  for (let i = 0; i < MAX_HEARTS; i++) {
    html += `<span class="heart-dot${i >= hearts ? ' lost' : ''}"></span>`;
  }
  heartsRow.innerHTML = html;
}

function renderAmmoHUD() {
  let html = '';
  for (let i = 0; i < MAX_AMMO; i++) {
    html += `<span class="ammo-slip${i >= ammo ? ' spent' : ''}"></span>`;
  }
  ammoRow.innerHTML = html;
  btnReload.classList.toggle('low', ammo <= 1);
}

function renderUltHUD() {
  const pct = Math.min(100, Math.floor(ultCharge));
  ultRing.style.height = pct + '%';
  ultPct.textContent = pct >= 100 ? '可放' : `${pct}%`;
  const ready = pct >= 100;
  btnUlt.disabled = !ready;
  btnUlt.classList.toggle('ready', ready);
}

function syncHUD() {
  scoreVal.textContent = String(score);
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  if (actIdx < 2) {
    const remain = Math.max(0, Math.ceil(act.duration - actTimer));
    wavePill.textContent = `${act.name} · ${remain}s`;
  } else {
    wavePill.textContent = act.name;
  }
  if (combo >= 2) {
    comboBadge.textContent = `连破 x${combo}`;
    comboBadge.classList.remove('hidden');
  } else {
    comboBadge.classList.add('hidden');
  }
  renderHeartsHUD();
  renderAmmoHUD();
  renderUltHUD();
}

function resetRun() {
  score = 0;
  hearts = MAX_HEARTS;
  ammo = MAX_AMMO;
  ultCharge = 0;
  combo = 0;
  maxCombo = 0;
  kills = 0;
  shotsFired = 0;
  shotsHit = 0;
  actIdx = 0;
  actTimer = 0;
  actTransitionTimer = 0;
  bossSpawnedInAct = false;
  endlessUnlocked = false;
  nightBlend = 0;
  slowMoTimer = 0;
  spawnTimer = 0.65;
  autoRegenTimer = 0;
  shakeTime = 0;
  flashAlpha = 0;
  hitstopTime = 0;
  foxTaunt.active = false;
  aim.tension = 0;

  enemies.length = 0;
  fireballs.length = 0;
  bolts.length = 0;
  slashes.length = 0;
  brushMarks.length = 0;
  lightningArcs.length = 0;
  halves.length = 0;
  stamps.length = 0;
  floaters.length = 0;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = false;
  audio.setNightMode(false);
  syncHUD();
}

function startPlay(enableCamera = false) {
  audio.unlock();
  audio.startMusic();
  resetRun();
  mode = 'playing';
  titleOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  showActBanner(ACTS[0], 1.5);
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
  }
  if (enableCamera && !gesture.isActive() && !gesture.isStarting()) {
    gesture.start();
  }
}

function continueEndless() {
  audio.unlock();
  audio.startMusic();
  audio.setNightMode(true);
  actIdx = 3;
  actTimer = 0;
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
  showActBanner(ACTS[3], 1.5);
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
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');

  if (score > bestScore) {
    bestScore = score;
    storage.set(STORAGE_BEST_KEY, String(bestScore));
  }
  bestChip.textContent = `最高功绩 ${bestScore}`;

  const acc = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
  let rank = '初入山门';
  let sub = '再试一局，剑指愈发凌厉';
  if (isVictory || score >= 2800) {
    rank = '天师剑仙';
    sub = '子时伏妖，一指断煞气贯长虹！';
  } else if (score >= 1500) {
    rank = '除煞校尉';
    sub = '剑气如虹，纸妖望风而散';
  } else if (score >= 700) {
    rank = '青锋弟子';
    sub = '初窥御剑门径，连破可期';
  }

  resultRankSeal.textContent = rank;
  resultTitle.textContent = isVictory ? '天师演武大捷' : '灵心耗尽';
  resultSubtitle.textContent = sub;
  resScore.textContent = String(score);
  resCombo.textContent = String(maxCombo);
  resKills.textContent = String(kills);
  resAcc.textContent = `${acc}%`;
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
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
  nightBlend = 0;
  bestChip.textContent = `最高功绩 ${bestScore}`;
}

function reloadAmmo(playSfx = true) {
  if (ammo >= MAX_AMMO) return;
  ammo = MAX_AMMO;
  autoRegenTimer = 0;
  renderAmmoHUD();
  if (playSfx) {
    audio.playReload();
    spawnFloater(aim.x, Math.max(130, aim.y - 36), '回气圆满', '#2B6E64');
  }
}

function spawnEnemy(forceType = null) {
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  let type = forceType;
  if (!type) {
    // 防止同屏堆太多彩蛋符或平安符
    const hasSpecial = enemies.some((e) => e.type === 'thunder' || e.type === 'frost');
    const pool = hasSpecial ? act.types.filter((t) => t !== 'thunder' && t !== 'frost') : act.types;
    type = pool[Math.floor(Math.random() * pool.length)];
  }

  if (type === 'boss') {
    const nodes = [
      { ang: 0, alive: true, r: 18 },
      { ang: (Math.PI * 2) / 3, alive: true, r: 18 },
      { ang: (Math.PI * 4) / 3, alive: true, r: 18 },
    ];
    enemies.push({
      type: 'boss',
      laneX: 0,
      laneY: -22,
      x: HORIZON_X,
      y: HORIZON_Y,
      z: 0.16,
      targetZ: 0.64,
      vz: 0.15,
      phase: 0,
      hp: 3,
      maxHp: 3,
      radius: 56,
      nodes,
      fireballTimer: 3.6,
      hitFlash: 0,
    });
    showToast('百面纸傀现世！弹反煞弹或点破三枚朱砂符眼！', 3000);
    return;
  }

  const laneX = (Math.random() - 0.5) * 265;
  const laneY = -115 + Math.random() * 235;
  const speedBase = type === 'fox' ? 0.21 : (type === 'lantern' ? 0.125 : (type === 'thunder' || type === 'frost' ? 0.145 : 0.16));
  const hp = type === 'lantern' ? 2 : 1;

  enemies.push({
    type,
    laneX,
    laneY,
    x: HORIZON_X + laneX * 0.15,
    y: HORIZON_Y + laneY * 0.15,
    z: 0.12,
    vz: speedBase * act.speedMul,
    phase: Math.random() * Math.PI * 2,
    hp,
    maxHp: hp,
    radius: type === 'lantern' ? 35 : (type === 'blessing' || type === 'thunder' || type === 'frost' ? 30 : 32),
    fireballTimer: type === 'lantern' ? 2.4 + Math.random() * 1.2 : 99,
    hitFlash: 0,
  });
}

function spawnFireball(fromX, fromY, fromBoss = false) {
  fireballs.push({
    x: fromX,
    y: fromY,
    sx: fromX,
    sy: fromY,
    tx: DESIGN_W * 0.5 + (Math.random() - 0.5) * 140,
    ty: DESIGN_H * 0.62,
    z: 0.25,
    vz: fromBoss ? 0.42 : 0.34,
    reflected: false,
    fromBoss,
    radius: 22,
    phase: 0,
  });
}

function splitEnemy(enemy, slashAngle) {
  const color = enemy.type === 'lantern' ? '#2A2623' : (enemy.type === 'fox' ? '#C93822' : '#B82B20');
  const scale = 0.42 + enemy.z * 0.72;
  for (let side = -1; side <= 1; side += 2) {
    halves.push({
      x: enemy.x + side * 6,
      y: enemy.y,
      vx: side * (60 + Math.random() * 48),
      vy: -70 - Math.random() * 45,
      rot: slashAngle + side * 0.16,
      vrot: side * (3.8 + Math.random() * 3),
      size: enemy.radius * scale,
      color,
      side,
      life: 0.72,
      maxLife: 0.72,
    });
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 180;
    spawnParticle(
      enemy.x, enemy.y,
      Math.cos(a) * sp, Math.sin(a) * sp - 42,
      3 + Math.random() * 4,
      i % 3 === 0 ? '#F0C24B' : color,
      i % 4 === 0 ? 'spark' : 'paper',
      0.5 + Math.random() * 0.25
    );
  }
}

// 引雷红符：连锁雷击最多 4 个敌方目标
function triggerThunderChain(originX, originY) {
  audio.playThunderChain();
  flashAlpha = 0.52;
  flashColor = '#FCE6A4';
  shakeTime = 0.24;
  shakeAmp = 7;
  spawnStamp(originX, originY, '雷', '#C88D22');

  const hostiles = enemies
    .map((e, idx) => ({ e, idx, d: Math.hypot(e.x - originX, e.y - originY) }))
    .filter((it) => it.e.type !== 'blessing' && it.e.type !== 'thunder' && it.e.type !== 'frost' && it.e.type !== 'boss')
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);

  let prevX = originX;
  let prevY = originY;
  const toRemove = new Set();

  for (let i = 0; i < hostiles.length; i++) {
    const target = hostiles[i].e;
    lightningArcs.push({ x0: prevX, y0: prevY, x1: target.x, y1: target.y, life: 0.42, maxLife: 0.42 });
    prevX = target.x;
    prevY = target.y;
    splitEnemy(target, -Math.PI * 0.3);
    spawnStamp(target.x, target.y, '雷', '#B82B20');
    score += 140;
    kills += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    ultCharge = Math.min(100, ultCharge + 10);
    toRemove.add(target);
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    if (toRemove.has(enemies[i])) enemies.splice(i, 1);
  }
  spawnFloater(originX, originY - 26, hostiles.length > 0 ? `九霄神雷 · 连锁破 ${hostiles.length}！` : '九霄神雷！', '#C88D22');
}

// 寒霜青符：4.5 秒凝神缓时
function triggerFrostSlow(originX, originY) {
  audio.playFrostSlow();
  slowMoTimer = 4.5;
  flashAlpha = 0.34;
  flashColor = '#BFECE2';
  spawnStamp(originX, originY, '霜', '#2B6E64');
  spawnFloater(originX, originY - 26, '寒霜凝神 · 缓时 4.5s', '#2B6E64');
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    spawnParticle(originX, originY, Math.cos(a) * 140, Math.sin(a) * 140, 4, '#6ED3BE', 'spark', 0.55);
  }
}

// 弹反墨煞火球（可由射剑、剑气横斩或五指展掌触发）
function deflectNearestFireball(px, py, widePalm = false) {
  let deflected = false;
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    if (fb.reflected) continue;
    const hitR = widePalm ? 160 : (fb.radius + 36);
    if (Math.hypot(px - fb.x, py - fb.y) <= hitR) {
      fb.reflected = true;
      fb.vz = -1.25;
      audio.playDeflect();
      spawnStamp(fb.x, fb.y, '反', '#2B6E64');
      spawnFloater(fb.x, fb.y - 24, '弹反煞弹 +180！', '#2B6E64');
      score += 180;
      ultCharge = Math.min(100, ultCharge + 18);
      shakeTime = 0.14;
      shakeAmp = 5;
      hitstopTime = 0.03;
      deflected = true;
      for (let k = 0; k < 12; k++) {
        const a = Math.random() * Math.PI * 2;
        spawnParticle(fb.x, fb.y, Math.cos(a) * 160, Math.sin(a) * 160, 4, '#F0C24B', 'spark', 0.45);
      }
      if (!widePalm) break;
    }
  }
  if (deflected) syncHUD();
  return deflected;
}

function damageBossOneNode(boss, hitX, hitY, slashAngle) {
  const aliveNode = boss.nodes.find((n) => n.alive);
  if (aliveNode) aliveNode.alive = false;
  boss.hp -= 1;
  boss.hitFlash = 0.25;
  spawnStamp(hitX, hitY, '敕', '#B82B20');
  for (let k = 0; k < 12; k++) {
    const a = Math.random() * Math.PI * 2;
    spawnParticle(hitX, hitY, Math.cos(a) * 150, Math.sin(a) * 150, 4, '#F0C24B', 'spark', 0.48);
  }
  if (boss.hp <= 0) {
    splitEnemy(boss, slashAngle);
    spawnStamp(boss.x, boss.y, '镇', '#B82B20');
    score += 600;
    kills += 3;
    combo += 3;
    maxCombo = Math.max(maxCombo, combo);
    ultCharge = Math.min(100, ultCharge + 35);
    spawnFloater(boss.x, boss.y - 34, '大妖伏诛 +600！', '#B82B20');
    const idx = enemies.indexOf(boss);
    if (idx >= 0) enemies.splice(idx, 1);
    fireballs.length = 0;
    shakeTime = 0.28;
    shakeAmp = 8;
    hitstopTime = 0.055;
    if (actIdx === 2 && !endlessUnlocked) {
      endlessUnlocked = true;
      window.setTimeout(() => {
        if (mode === 'playing') finishGame(true);
      }, 950);
    }
  }
}

// 剑指高速横划 / 滑屏「青锋剑气斩」
function performSwordSlash(x0, y0, x1, y1) {
  if (mode !== 'playing' || actTransitionTimer > 0) return;
  audio.playSwordSlash();
  slashes.push({ x0, y0, x1, y1, life: 0.28, maxLife: 0.28, golden: aim.swordSealBonus || slowMoTimer > 0 });
  spawnBrushMark(x0, y0, x1, y1, nightBlend > 0.5 ? '#EED7A8' : '#263834');

  const slashAngle = Math.atan2(y1 - y0, x1 - x0);
  let hitCount = 0;

  // 先判弹反墨煞火球
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    if (!fb.reflected && distPointToSegment(fb.x, fb.y, x0, y0, x1, y1) <= fb.radius + 32) {
      deflectNearestFireball(fb.x, fb.y, false);
      hitCount += 1;
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const scale = 0.42 + e.z * 0.72;
    if (e.type === 'boss') continue;

    const d = distPointToSegment(e.x, e.y, x0, y0, x1, y1);
    if (d <= e.radius * scale + 26) {
      if (e.type === 'blessing') {
        // 剑气有灵，横划轻拨白福符不扣血，避免挥斩误伤挫败感
        spawnFloater(e.x, e.y - 20, '剑气避福', '#2B6E64');
        e.laneX += (x1 >= x0 ? 32 : -32);
        continue;
      }
      if (e.type === 'thunder') {
        enemies.splice(i, 1);
        triggerThunderChain(e.x, e.y);
        hitCount += 1;
        continue;
      }
      if (e.type === 'frost') {
        enemies.splice(i, 1);
        triggerFrostSlow(e.x, e.y);
        hitCount += 1;
        continue;
      }

      hitCount += 1;
      e.hp -= 1;
      e.hitFlash = 0.18;
      if (e.hp > 0) {
        audio.playArmorCrack();
        spawnFloater(e.x, e.y - 20, '剑气破壳！', '#2B6E64');
      } else {
        combo += 1;
        maxCombo = Math.max(maxCombo, combo);
        kills += 1;
        const pts = Math.round((e.type === 'fox' ? 120 : 90) * (1 + Math.min(combo, 12) * 0.12));
        score += pts;
        ultCharge = Math.min(100, ultCharge + 11);
        splitEnemy(e, slashAngle);
        spawnStamp(e.x, e.y, '斩', '#B82B20');
        spawnFloater(e.x, e.y - 18, `斩 +${pts}`, '#2B6E64');
        enemies.splice(i, 1);
      }
    }
  }

  if (hitCount > 0) {
    audio.playPaperSlice(combo);
    hitstopTime = 0.028;
    shakeTime = 0.1;
    shakeAmp = 4;
    if (hitCount >= 2) {
      spawnFloater((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 28, `一划连斩 x${hitCount}！`, '#B82B20');
      score += hitCount * 50;
    }
    syncHUD();
  }
}

function fireSwordAt(tx, ty, freeShot = false) {
  if (mode !== 'playing' || actTransitionTimer > 0) return;
  if (!freeShot) {
    if (ammo <= 0) {
      reloadAmmo(true);
      return;
    }
    ammo -= 1;
    shotsFired += 1;
    renderAmmoHUD();
    if (ammo === 0) autoRegenTimer = 0.95;
  }

  audio.playSwordFire();
  aim.recoil = 1;

  const startX = DESIGN_W * 0.5 + (tx - DESIGN_W * 0.5) * 0.22;
  const startY = DESIGN_H - 135;
  const ctrlX = (startX + tx) * 0.5 + (tx < DESIGN_W * 0.5 ? -36 : 36);
  const ctrlY = Math.min(startY, ty) + 40;

  bolts.push({
    sx: startX, sy: startY,
    cx: ctrlX, cy: ctrlY,
    tx, ty,
    t: 0,
    dur: 0.15,
    golden: freeShot || aim.swordSealBonus || slowMoTimer > 0,
  });

  const slashAngle = Math.atan2(ty - startY, tx - startX);
  spawnBrushMark(
    tx - Math.cos(slashAngle) * 28, ty - Math.sin(slashAngle) * 28,
    tx + Math.cos(slashAngle) * 28, ty + Math.sin(slashAngle) * 28,
    nightBlend > 0.5 ? 'rgba(242, 212, 146, 0.7)' : 'rgba(34, 28, 22, 0.55)'
  );

  let hitCount = 0;
  let hitBlessing = false;

  // 优先检查是否点中迎面墨煞火球（弹反）
  if (deflectNearestFireball(tx, ty, false)) {
    hitCount += 1;
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const scale = 0.42 + e.z * 0.72;

    if (e.type === 'boss') {
      const orbitR = 56 * scale;
      for (let n = 0; n < e.nodes.length; n++) {
        const node = e.nodes[n];
        if (!node.alive) continue;
        const nx = e.x + Math.cos(node.ang) * orbitR;
        const ny = e.y + Math.sin(node.ang) * orbitR;
        if (Math.hypot(tx - nx, ty - ny) <= (node.r * scale + 28)) {
          node.alive = false;
          hitCount += 1;
          damageBossOneNode(e, nx, ny, slashAngle);
          break;
        }
      }
      continue;
    }

    const hitR = e.radius * scale + (aim.inputMode === 'gesture' ? 26 : 19);
    if (Math.hypot(tx - e.x, ty - e.y) <= hitR) {
      if (e.type === 'blessing') {
        hitBlessing = true;
        combo = 0;
        hearts = Math.max(0, hearts - 1);
        audio.playBlessingHit();
        spawnStamp(e.x, e.y, '误', '#5A4A38');
        spawnFloater(e.x, e.y - 24, '误伤平安符！', '#8C1C14');
        shakeTime = 0.2;
        shakeAmp = 6;
        enemies.splice(i, 1);
        if (hearts <= 0) {
          syncHUD();
          finishGame(false);
          return;
        }
        continue;
      }
      if (e.type === 'thunder') {
        hitCount += 1;
        enemies.splice(i, 1);
        triggerThunderChain(e.x, e.y);
        continue;
      }
      if (e.type === 'frost') {
        hitCount += 1;
        enemies.splice(i, 1);
        triggerFrostSlow(e.x, e.y);
        continue;
      }

      hitCount += 1;
      e.hp -= 1;
      e.hitFlash = 0.18;
      if (e.hp > 0) {
        audio.playArmorCrack();
        spawnFloater(e.x, e.y - 22, '破壳！', '#2B6E64');
        for (let k = 0; k < 8; k++) {
          const a = Math.random() * Math.PI * 2;
          spawnParticle(e.x, e.y, Math.cos(a) * 120, Math.sin(a) * 120, 3.5, '#2A2623', 'paper', 0.4);
        }
      } else {
        combo += 1;
        maxCombo = Math.max(maxCombo, combo);
        kills += 1;
        const basePts = e.type === 'lantern' ? 160 : (e.type === 'fox' ? 120 : 80);
        const sealBonus = aim.swordSealBonus ? 1.2 : 1;
        const pts = Math.round(basePts * (1 + Math.min(combo, 12) * 0.12) * sealBonus);
        score += pts;
        ultCharge = Math.min(100, ultCharge + (e.type === 'lantern' ? 16 : 12));
        splitEnemy(e, slashAngle);
        spawnStamp(e.x, e.y, combo >= 5 ? '斩' : '破', '#B82B20');
        spawnFloater(e.x, e.y - 20, `+${pts}`, aim.swordSealBonus ? '#C88D22' : (nightBlend > 0.5 ? '#FCE6A4' : '#221C16'));
        enemies.splice(i, 1);
      }
    }
  }

  if (hitCount > 0) {
    if (!freeShot) shotsHit += 1;
    audio.playPaperSlice(combo);
    hitstopTime = hitCount >= 2 ? 0.04 : 0.022;
    shakeTime = 0.11;
    shakeAmp = hitCount >= 2 ? 5.5 : 3;
    if (hitCount >= 2) {
      spawnFloater(tx, ty - 42, `一剑贯串 x${hitCount}！`, '#B82B20');
      score += hitCount * 60;
    }
  } else if (!hitBlessing && !freeShot) {
    combo = 0;
  }

  syncHUD();
}

function triggerUltimate() {
  if (mode !== 'playing' || ultCharge < 100) return;
  ultCharge = 0;
  ammo = MAX_AMMO;
  audio.playUltimate();
  flashAlpha = 0.65;
  flashColor = '#FCE6A4';
  shakeTime = 0.3;
  shakeAmp = 8;

  // 清除迎面火球
  fireballs.length = 0;

  let cleared = 0;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.type === 'blessing') continue;
    cleared += 1;
    bolts.push({
      sx: (i % 2 === 0 ? 40 : DESIGN_W - 40),
      sy: 90 + (i * 37) % 120,
      cx: DESIGN_W * 0.5,
      cy: e.y - 50,
      tx: e.x,
      ty: e.y,
      t: 0,
      dur: 0.24,
      golden: true,
    });
    if (e.type === 'boss') {
      damageBossOneNode(e, e.x, e.y, -Math.PI * 0.25);
    } else {
      splitEnemy(e, -Math.PI * 0.25);
      spawnStamp(e.x, e.y, '敕', '#B82B20');
      score += 130;
      kills += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      enemies.splice(i, 1);
    }
  }
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.36, cleared > 0 ? `万剑归宗 · 斩煞 ${cleared}！` : '万剑护体！', '#B82B20');
  syncHUD();
}

function advanceAct(nextIdx) {
  actIdx = nextIdx;
  actTimer = 0;
  bossSpawnedInAct = false;
  // 换幕清屏歇臂，避免未结算敌人偷袭
  enemies.length = 0;
  fireballs.length = 0;
  ammo = MAX_AMMO;
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  audio.setNightMode(!!act.night);
  showActBanner(act, 1.85);
  syncHUD();
}

function updateSimulation(dt, nowMs) {
  elapsedTime += dt;

  // 缓时缩放因子（只慢敌人与火球，不慢玩家准星和飞剑）
  if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - dt);
  const worldScale = slowMoTimer > 0 ? 0.34 : 1.0;
  const worldDt = dt * worldScale;

  // 日夜无缝过渡
  const targetNight = mode === 'playing' && ACTS[Math.min(actIdx, ACTS.length - 1)].night ? 1 : 0;
  nightBlend += (targetNight - nightBlend) * Math.min(1, dt * 2.4);

  for (let i = 0; i < embers.length; i++) {
    const em = embers[i];
    em.y -= em.vy * dt;
    em.x += Math.sin(elapsedTime * 1.4 + em.phase) * 9 * dt;
    if (em.y < -10) {
      em.y = DESIGN_H + 10;
      em.x = (em.x + 97) % DESIGN_W;
    }
  }

  if (mode === 'title') {
    aim.x = DESIGN_W * 0.5 + Math.cos(elapsedTime * 1.1) * 48;
    aim.y = DESIGN_H * 0.43 + Math.sin(elapsedTime * 1.7) * 18;
    return;
  }

  if (mode !== 'playing') return;

  const hasThreat = fireballs.some((fb) => !fb.reflected);
  gesture.update(nowMs, ultCharge >= 100, hasThreat);

  if (hitstopTime > 0) {
    hitstopTime = Math.max(0, hitstopTime - dt);
    return;
  }

  const lerpK = Math.min(1, dt * 20);
  aim.x += (aim.tx - aim.x) * lerpK;
  aim.y += (aim.ty - aim.y) * lerpK;
  aim.recoil = Math.max(0, aim.recoil - dt * 5.5);

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.2);
  if (foxTaunt.active) {
    foxTaunt.timer -= dt;
    if (foxTaunt.timer <= 0) foxTaunt.active = false;
  }

  // 换幕 1.8s 歇臂横幅
  if (actTransitionTimer > 0) {
    actTransitionTimer -= dt;
    if (actTransitionTimer <= 0) {
      actTransitionTimer = 0;
      actBanner.classList.add('hidden');
    }
    return;
  }

  // 幕间计时（第壹幕 18s -> 第贰幕 22s -> 第叁幕大妖）
  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  actTimer += dt;
  if (actIdx < 2) {
    if (Math.floor(actTimer) !== Math.floor(actTimer - dt)) syncHUD();
    if (actTimer >= act.duration) {
      advanceAct(actIdx + 1);
      return;
    }
  }

  if (ammo === 0) {
    autoRegenTimer -= dt;
    if (autoRegenTimer <= 0) reloadAmmo(true);
  }

  // 刷怪导演
  const hasBossAlive = enemies.some((e) => e.type === 'boss');
  if (act.hasBoss && !bossSpawnedInAct && !hasBossAlive) {
    bossSpawnedInAct = true;
    spawnEnemy('boss');
  } else {
    spawnTimer -= worldDt;
    if (spawnTimer <= 0 && enemies.length < 7) {
      spawnEnemy();
      spawnTimer = act.spawnGap * (0.78 + Math.random() * 0.42);
    }
  }

  // 更新纸妖纵深逼近
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.phase += worldDt * 3.2;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.type === 'boss') {
      e.z = Math.min(e.targetZ, e.z + e.vz * worldDt);
      e.x = HORIZON_X + Math.sin(e.phase * 0.45) * 65;
      e.y = HORIZON_Y - 10 + Math.cos(e.phase * 0.7) * 20;
      for (let n = 0; n < e.nodes.length; n++) e.nodes[n].ang += worldDt * 1.15;

      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 3.2;
        spawnFireball(e.x, e.y + 18, true);
        spawnFloater(e.x, e.y - 44, '墨煞来袭！弹反或点破！', '#F0C24B');
      }
      continue;
    }

    e.z += e.vz * worldDt;
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.7) * 44 : Math.sin(e.phase) * 22;
    const bob = Math.cos(e.phase * 1.1) * 14;
    e.x = HORIZON_X + (e.laneX + sway) * e.z;
    e.y = HORIZON_Y + (e.laneY + bob) * e.z;
    e.x = Math.max(38, Math.min(DESIGN_W - 38, e.x));
    e.y = Math.max(118, Math.min(DESIGN_H - 185, e.y));

    if (e.type === 'lantern' && e.z > 0.42 && e.z < 0.85) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 3.8;
        spawnFireball(e.x, e.y, false);
      }
    }

    if (e.z >= 1.08) {
      enemies.splice(i, 1);
      if (e.type !== 'blessing' && e.type !== 'thunder' && e.type !== 'frost') {
        hearts = Math.max(0, hearts - 1);
        combo = 0;
        audio.playDamage();
        shakeTime = 0.22;
        shakeAmp = 6.5;
        flashAlpha = 0.36;
        flashColor = '#B82B20';
        spawnFloater(e.x, e.y, '漏煞近身！', '#B82B20');
        triggerFoxTaunt(e.x);
        syncHUD();
        if (hearts <= 0) {
          finishGame(false);
          return;
        }
      }
    }
  }

  // 更新墨煞火球（迎面逼近 & 弹反倒飞）
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.phase += dt * 8;
    fb.z += fb.vz * (fb.reflected ? dt : worldDt);

    if (fb.reflected) {
      const boss = enemies.find((e) => e.type === 'boss');
      const targetX = boss ? boss.x : HORIZON_X;
      const targetY = boss ? boss.y : HORIZON_Y;
      fb.x += (targetX - fb.x) * Math.min(1, dt * 8.5);
      fb.y += (targetY - fb.y) * Math.min(1, dt * 8.5);
      if (fb.z <= 0.42 || (boss && Math.hypot(fb.x - boss.x, fb.y - boss.y) < 48)) {
        fireballs.splice(i, 1);
        if (boss) {
          damageBossOneNode(boss, boss.x, boss.y, -Math.PI * 0.5);
          spawnFloater(boss.x, boss.y - 36, '弹反重创大妖！', '#F0C24B');
          syncHUD();
        } else {
          // 无大妖时在远景引爆冲击波清理附近纸妖
          triggerThunderChain(fb.x, fb.y);
          syncHUD();
        }
      }
    } else {
      const p = Math.max(0, Math.min(1, (fb.z - 0.25) / 0.8));
      fb.x = fb.sx + (fb.tx - fb.sx) * p;
      fb.y = fb.sy + (fb.ty - fb.sy) * p;
      if (fb.z >= 1.06) {
        fireballs.splice(i, 1);
        hearts = Math.max(0, hearts - 1);
        combo = 0;
        audio.playDamage();
        shakeTime = 0.24;
        shakeAmp = 7;
        flashAlpha = 0.42;
        flashColor = '#B82B20';
        spawnFloater(fb.x, fb.y, '煞弹袭面！', '#B82B20');
        syncHUD();
        if (hearts <= 0) {
          finishGame(false);
          return;
        }
      }
    }
  }

  for (let i = bolts.length - 1; i >= 0; i--) {
    bolts[i].t += dt / bolts[i].dur;
    if (bolts[i].t >= 1.15) bolts.splice(i, 1);
  }
  for (let i = slashes.length - 1; i >= 0; i--) {
    slashes[i].life -= dt;
    if (slashes[i].life <= 0) slashes.splice(i, 1);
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
    h.life -= dt;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.vy += 260 * dt;
    h.rot += h.vrot * dt;
    if (h.life <= 0) halves.splice(i, 1);
  }
  for (let i = stamps.length - 1; i >= 0; i--) {
    const st = stamps[i];
    st.life -= dt;
    st.scale = Math.max(1, st.scale - dt * 2.8);
    if (st.life <= 0) stamps.splice(i, 1);
  }
  for (let i = floaters.length - 1; i >= 0; i--) {
    const fl = floaters[i];
    fl.life -= dt;
    fl.y -= 36 * dt;
    if (fl.life <= 0) floaters.splice(i, 1);
  }
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.shape === 'paper' ? 140 : 60) * dt;
    p.vx *= 0.96;
    p.rot += p.vrot * dt;
  }
}

// ===== 立体剪纸折纸绘制（双面明暗脊线 + 纸艺投影） =====
function drawPaperCrane(ctx, x, y, scale, phase, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  const wing = Math.sin(phase * 2.2) * 0.28;
  ctx.scale(scale, scale);

  // 纸艺投影
  ctx.save();
  ctx.translate(5, 8);
  ctx.fillStyle = 'rgba(34, 22, 12, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(34, -18 - wing * 26);
  ctx.lineTo(14, 12);
  ctx.lineTo(0, 22);
  ctx.lineTo(-14, 12);
  ctx.lineTo(-34, -18 - wing * 26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 左翼（受光面）
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#D43A28';
  ctx.strokeStyle = '#6E140E';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-34, -18 - wing * 26);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 右翼（背光折面）
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#9B1F16';
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(34, -18 - wing * 26);
  ctx.lineTo(14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 鹤身双折面
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#C63022';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(-10, 4);
  ctx.lineTo(0, 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#8E1A12';
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(10, 4);
  ctx.lineTo(0, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 折纸中脊金线
  ctx.strokeStyle = 'rgba(248, 222, 158, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(0, 20);
  ctx.stroke();

  ctx.fillStyle = '#F5E7C6';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#221C16';
  ctx.beginPath();
  ctx.arc(0, -4, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPaperFox(ctx, x, y, scale, phase, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase) * 0.12);
  ctx.scale(scale, scale);

  // 纸影
  ctx.fillStyle = 'rgba(34, 22, 12, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-18, -22);
  ctx.lineTo(26, -22);
  ctx.lineTo(30, 8);
  ctx.lineTo(4, 32);
  ctx.lineTo(-22, 8);
  ctx.closePath();
  ctx.fill();

  // 左半受光折面
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#DC4129';
  ctx.strokeStyle = '#5B140C';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-7, -10);
  ctx.lineTo(-22, -28);
  ctx.lineTo(-26, 2);
  ctx.lineTo(0, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 右半背光折面
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#A62317';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, -10);
  ctx.lineTo(22, -28);
  ctx.lineTo(26, 2);
  ctx.lineTo(0, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 金箔额印 + 中脊折痕
  ctx.strokeStyle = 'rgba(248, 224, 168, 0.68)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 24);
  ctx.stroke();

  ctx.fillStyle = '#F0C24B';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(5, -2);
  ctx.lineTo(0, 5);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#F7EBD1';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-10, 2, 5, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(10, 2, 5, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}

function drawInkLantern(ctx, x, y, scale, phase, hp, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 0.8) * 0.09);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(20, 14, 10, 0.25)';
  ctx.beginPath();
  ctx.ellipse(5, 8, 25, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#26211E';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 灯笼骨架折线
  ctx.strokeStyle = 'rgba(216, 163, 52, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 29, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#8F641B';
  ctx.fillRect(-13, -34, 26, 6);
  ctx.fillRect(-11, 28, 22, 6);

  ctx.fillStyle = hp === 1 ? '#FF5E3A' : '#F2C14B';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#221C16';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (hp === 1) {
    ctx.strokeStyle = '#F7EBD1';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(-4, -2);
    ctx.lineTo(10, -10);
    ctx.moveTo(-4, -2);
    ctx.lineTo(14, 16);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTalisman(ctx, x, y, scale, phase, kind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 1.1) * 0.1);
  ctx.scale(scale, scale);

  const isBlessing = kind === 'blessing';
  const isThunder = kind === 'thunder';
  const halo = isBlessing ? 'rgba(77, 165, 150, 0.55)' : (isThunder ? 'rgba(240, 194, 75, 0.72)' : 'rgba(104, 214, 198, 0.72)');
  const fill = isBlessing ? '#FCF7E8' : (isThunder ? '#FCE29B' : '#DEF7F2');
  const stroke = isBlessing ? '#2B6E64' : (isThunder ? '#B82B20' : '#1E6E66');
  const char = isBlessing ? '福' : (isThunder ? '雷' : '霜');

  ctx.fillStyle = 'rgba(34, 22, 12, 0.2)';
  ctx.fillRect(-14, -20, 36, 52);

  ctx.strokeStyle = halo;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 32 + Math.sin(phase * 3) * 2.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.fillRect(-18, -26, 36, 52);
  ctx.strokeRect(-18, -26, 36, 52);

  // 内符框
  ctx.lineWidth = 1;
  ctx.strokeRect(-13, -21, 26, 42);

  ctx.fillStyle = stroke;
  ctx.font = 'bold 22px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 0, 2);
  ctx.restore();
}

function drawBossPuppet(ctx, e) {
  const scale = 0.42 + e.z * 0.72;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(scale, scale);

  // 傩面左/右双折面立体阴影
  ctx.fillStyle = e.hitFlash > 0 ? '#FFF7E0' : '#2C211D';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(-44, -22);
  ctx.lineTo(-36, 36);
  ctx.lineTo(0, 54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = e.hitFlash > 0 ? '#FFF7E0' : '#1B1412';
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.lineTo(44, -22);
  ctx.lineTo(36, 36);
  ctx.lineTo(0, 54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#B82B20';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-22, -10);
  ctx.lineTo(-8, -2);
  ctx.moveTo(22, -10);
  ctx.lineTo(8, -2);
  ctx.stroke();

  ctx.fillStyle = '#F0C24B';
  ctx.beginPath();
  ctx.arc(-16, -4, 6.5, 0, Math.PI * 2);
  ctx.arc(16, -4, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const orbitR = 56 * scale;
  for (let i = 0; i < e.nodes.length; i++) {
    const node = e.nodes[i];
    if (!node.alive) continue;
    const nx = e.x + Math.cos(node.ang) * orbitR;
    const ny = e.y + Math.sin(node.ang) * orbitR;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.fillStyle = '#B82B20';
    ctx.strokeStyle = '#FCE18D';
    ctx.lineWidth = 2.4;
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
}

function drawFireball(ctx, fb) {
  const s = 0.45 + Math.max(0.2, fb.z) * 0.95;
  ctx.save();
  ctx.translate(fb.x, fb.y);
  ctx.scale(s, s);
  const pulse = 1 + Math.sin(fb.phase) * 0.1;

  if (fb.reflected) {
    ctx.fillStyle = 'rgba(240, 194, 75, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FCE6A0';
    ctx.strokeStyle = '#2B6E64';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(184, 43, 32, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#221818';
    ctx.strokeStyle = '#FF5E3A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FF6B42';
    ctx.font = 'bold 12px "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('煞', 0, 1);
  }
  ctx.restore();
}

function drawFlyingSword(ctx, x, y, angle, scale = 1, golden = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  ctx.fillStyle = golden ? 'rgba(240, 194, 75, 0.28)' : 'rgba(77, 165, 150, 0.26)';
  ctx.beginPath();
  ctx.ellipse(6, 0, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = golden ? '#FCE6A0' : '#EBF4F0';
  ctx.strokeStyle = golden ? '#9E6910' : '#265E55';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(34, 0);
  ctx.lineTo(-14, -5.5);
  ctx.lineTo(-18, 0);
  ctx.lineTo(-14, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = golden ? '#D48A18' : '#4DA596';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();

  ctx.fillStyle = '#B87E24';
  ctx.fillRect(-19, -9, 4, 18);
  ctx.fillStyle = '#3B2B1E';
  ctx.fillRect(-31, -2.6, 12, 5.2);
  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(-33, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 前景剪纸戏台装饰（左右悬灯 + 松枝剪影，纯视觉景深不遮 HUD）
function drawForegroundDiorama(ctx) {
  const sway = Math.sin(elapsedTime * 1.3) * 4;
  // 右侧垂挂纸灯笼（置于胶囊下方边缘，纯装饰景深）
  const lx = DESIGN_W - 18;
  const ly = 158;
  ctx.save();
  ctx.strokeStyle = nightBlend > 0.5 ? 'rgba(216, 163, 52, 0.45)' : 'rgba(90, 62, 34, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx, 74);
  ctx.lineTo(lx + sway, ly - 16);
  ctx.stroke();

  ctx.translate(lx + sway, ly);
  ctx.fillStyle = nightBlend > 0.5 ? 'rgba(220, 62, 42, 0.78)' : 'rgba(184, 43, 32, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(240, 194, 75, 0.72)';
  ctx.fillRect(-6, -18, 12, 3);
  ctx.fillRect(-5, 15, 10, 3);
  ctx.restore();

  // 左下边缘松枝剪影
  ctx.save();
  ctx.strokeStyle = nightBlend > 0.5 ? 'rgba(16, 10, 10, 0.6)' : 'rgba(58, 46, 32, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-6, 565);
  ctx.quadraticCurveTo(26, 548, 52, 558);
  ctx.stroke();
  ctx.restore();
}

// 首屏手势线描小动画（零文字直觉展示：食指指 -> 拇指下扣 -> 剑芒闪动）
function drawTitleGestureGuide(ctx) {
  const cx = DESIGN_W * 0.5;
  const cy = 540;
  const cycle = (elapsedTime * 1.15) % 1;
  const press = cycle > 0.45 && cycle < 0.72 ? Math.sin(((cycle - 0.45) / 0.27) * Math.PI) : 0;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(62, 45, 28, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 掌背与剑指线描
  ctx.beginPath();
  ctx.moveTo(-18, 12);
  ctx.lineTo(-16, -2);
  ctx.lineTo(-6, -18); // 食指
  ctx.lineTo(-1, -18);
  ctx.lineTo(-3, -2);
  ctx.lineTo(14, 0);
  ctx.lineTo(12, 14);
  ctx.closePath();
  ctx.stroke();

  // 会上下扣动的大拇指
  const thumbY = -12 + press * 11;
  ctx.strokeStyle = press > 0.55 ? '#B82B20' : '#2B6E64';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-15, -1);
  ctx.lineTo(-24, thumbY);
  ctx.stroke();

  // 扣发瞬间剑芒星花
  if (press > 0.65) {
    ctx.strokeStyle = '#C88D22';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(-4 + Math.cos(a) * 5, -24 + Math.sin(a) * 5);
      ctx.lineTo(-4 + Math.cos(a) * 12, -24 + Math.sin(a) * 12);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawReticle(ctx) {
  const x = aim.x;
  const y = aim.y;
  const r = aim.swordSealBonus ? 22 : 18;
  const rot = elapsedTime * (aim.swordSealBonus ? 2.2 : 1.1);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = aim.swordSealBonus ? '#F0C24B' : (nightBlend > 0.5 ? '#7CE0CD' : '#2B6E64');
  ctx.lineWidth = aim.swordSealBonus ? 2.4 : 1.9;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI * 0.5) + 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a0 + 0.95);
    ctx.stroke();
  }
  ctx.restore();

  // 实时扣指张力收缩环（大拇指一压立刻收缩发亮，所见即所得）
  if (aim.tension > 0.08) {
    const tr = Math.max(5, r * (1 - aim.tension * 0.68));
    ctx.save();
    ctx.strokeStyle = aim.tension > 0.72 ? '#E83A28' : '#E8B33C';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, tr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const hum = aim.tension > 0.5 ? (Math.sin(elapsedTime * 55) * 1.4) : 0;
  const sx = x + 36 + aim.recoil * 12 + hum;
  const sy = y + 48 + aim.recoil * 18;
  const ang = Math.atan2(y - sy, x - sx);
  drawFlyingSword(ctx, sx, sy, ang, 0.92, aim.swordSealBonus || ultCharge >= 100 || slowMoTimer > 0);
}

// 漏怪纸狐探头坏笑嘲讽（严格位于 88px 底部安全区之上）
function drawFoxTaunt(ctx) {
  if (!foxTaunt.active) return;
  const p = 1 - foxTaunt.timer / foxTaunt.maxTimer;
  const pop = p < 0.2 ? p / 0.2 : (p > 0.8 ? (1 - p) / 0.2 : 1);
  const baseY = DESIGN_H - 178;
  const y = baseY + (1 - pop) * 46;
  ctx.save();
  ctx.translate(foxTaunt.x, y);
  ctx.rotate(Math.sin(elapsedTime * 18) * 0.08);
  drawPaperFox(ctx, 0, 0, 0.9, elapsedTime * 5, 0);
  ctx.fillStyle = '#FFF7E4';
  ctx.strokeStyle = '#6E140E';
  ctx.lineWidth = 1.5;
  ctx.fillRect(18, -36, 46, 20);
  ctx.strokeRect(18, -36, 46, 20);
  ctx.fillStyle = '#B82B20';
  ctx.font = 'bold 11px "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('溜咯~', 41, -26);
  ctx.restore();
}

function renderFrame() {
  const { ctx, view } = scaler;
  if (bgW !== view.cssW || bgH !== view.cssH) {
    paperBgDay = bakePaperBackdrop(view.cssW, view.cssH, false);
    paperBgNight = bakePaperBackdrop(view.cssW, view.cssH, true);
    bgW = view.cssW;
    bgH = view.cssH;
  }

  // 1. 全画布宣纸日景 / 子时夜戏外延（无黑边）
  scaler.beginFullBleed();
  ctx.drawImage(paperBgDay, 0, 0, view.cssW, view.cssH);
  if (nightBlend > 0.01) {
    ctx.save();
    ctx.globalAlpha = nightBlend;
    ctx.drawImage(paperBgNight, 0, 0, view.cssW, view.cssH);
    ctx.restore();
  }

  // 寒霜缓时边缘冰青微光
  if (slowMoTimer > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(92, 214, 192, ${Math.min(0.45, slowMoTimer * 0.22)})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, view.cssW - 10, view.cssH - 10);
    ctx.restore();
  }

  // 2. 逻辑等比舞台（390x844，形变比 1.000）
  scaler.beginLogical();
  ctx.save();
  if (shakeTime > 0) {
    ctx.translate((Math.random() - 0.5) * shakeAmp * 2, (Math.random() - 0.5) * shakeAmp * 2);
  }

  // 远景旋转八卦灵阵水印
  ctx.save();
  ctx.translate(HORIZON_X, HORIZON_Y);
  ctx.rotate(elapsedTime * (slowMoTimer > 0 ? 0.05 : 0.14));
  ctx.strokeStyle = nightBlend > 0.5 ? 'rgba(232, 180, 92, 0.22)' : 'rgba(130, 96, 52, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
    ctx.lineTo(Math.cos(a) * 86, Math.sin(a) * 86);
    ctx.stroke();
  }
  ctx.restore();

  // 漂浮香灰火星
  for (let i = 0; i < embers.length; i++) {
    const em = embers[i];
    ctx.fillStyle = nightBlend > 0.5 ? 'rgba(250, 178, 72, 0.48)' : 'rgba(200, 141, 34, 0.34)';
    ctx.beginPath();
    ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawForegroundDiorama(ctx);

  if (mode === 'title') {
    for (let i = 0; i < titleCranes.length; i++) {
      const tc = titleCranes[i];
      const cx = tc.x + Math.sin(elapsedTime * 1.1 + tc.phase) * 24;
      const cy = tc.y + Math.cos(elapsedTime * 1.5 + tc.phase) * 14;
      drawPaperCrane(ctx, cx, cy, tc.scale, elapsedTime * 2.2 + tc.phase, 0);
    }
    const ang = Math.atan2(Math.cos(elapsedTime * 1.7) * 18, -Math.sin(elapsedTime * 1.1) * 48);
    drawFlyingSword(ctx, aim.x, aim.y + 100, ang, 1.12, false);
    drawTitleGestureGuide(ctx);
    ctx.restore();
    return;
  }

  // 毛笔飞白墨痕层
  for (let i = 0; i < brushMarks.length; i++) {
    const bm = brushMarks[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, bm.life / bm.maxLife) * 0.55;
    ctx.strokeStyle = bm.color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(bm.x0, bm.y0);
    ctx.lineTo(bm.x1, bm.y1);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bm.x0 + 3, bm.y0 - 3);
    ctx.lineTo(bm.x1 + 3, bm.y1 - 3);
    ctx.stroke();
    ctx.restore();
  }

  // 朱砂印记层
  for (let i = 0; i < stamps.length; i++) {
    const st = stamps[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, st.life / st.maxLife) * 0.84;
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    ctx.scale(st.scale, st.scale);
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-18, -18, 36, 36);
    ctx.fillStyle = st.color;
    ctx.font = 'bold 22px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st.char, 0, 1);
    ctx.restore();
  }

  // 按纵深绘制纸妖与灵符
  const sorted = enemies.slice().sort((a, b) => a.z - b.z);
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const scale = 0.42 + e.z * 0.72;
    if (e.type !== 'blessing' && e.type !== 'thunder' && e.type !== 'frost' && e.type !== 'boss' && e.z > 0.78) {
      ctx.save();
      ctx.strokeStyle = `rgba(220, 48, 32, ${(e.z - 0.75) * 2.5})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, (e.radius + 10) * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (e.type === 'crane') drawPaperCrane(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    else if (e.type === 'fox') drawPaperFox(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    else if (e.type === 'lantern') drawInkLantern(ctx, e.x, e.y, scale, e.phase, e.hp, e.hitFlash);
    else if (e.type === 'blessing' || e.type === 'thunder' || e.type === 'frost') drawTalisman(ctx, e.x, e.y, scale, e.phase, e.type);
    else if (e.type === 'boss') drawBossPuppet(ctx, e);
  }

  // 墨煞火球
  for (let i = 0; i < fireballs.length; i++) drawFireball(ctx, fireballs[i]);

  // 连锁雷电弧
  for (let i = 0; i < lightningArcs.length; i++) {
    const arc = lightningArcs[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
    ctx.strokeStyle = '#FCE6A0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(arc.x0, arc.y0);
    const mx = (arc.x0 + arc.x1) * 0.5 + (Math.random() - 0.5) * 26;
    const my = (arc.y0 + arc.y1) * 0.5 + (Math.random() - 0.5) * 26;
    ctx.lineTo(mx, my);
    ctx.lineTo(arc.x1, arc.y1);
    ctx.stroke();
    ctx.strokeStyle = '#E84A2C';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 剪纸劈半飘落
  for (let i = 0; i < halves.length; i++) {
    const h = halves[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, h.life / h.maxLife);
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rot);
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.moveTo(0, -h.size * 0.65);
    ctx.lineTo(h.side * h.size * 0.7, 0);
    ctx.lineTo(0, h.size * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 剑气横斩月牙光弧
  for (let i = 0; i < slashes.length; i++) {
    const sl = slashes[i];
    const alpha = Math.max(0, sl.life / sl.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = sl.golden ? '#FCE18D' : '#6CE0CA';
    ctx.lineWidth = 8 * alpha;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sl.x0, sl.y0);
    ctx.lineTo(sl.x1, sl.y1);
    ctx.stroke();
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 3 * alpha;
    ctx.stroke();
    ctx.restore();
  }

  // 飞剑弹道
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i];
    const u = Math.min(1, b.t);
    const inv = 1 - u;
    const px = inv * inv * b.sx + 2 * inv * u * b.cx + u * u * b.tx;
    const py = inv * inv * b.sy + 2 * inv * u * b.cy + u * u * b.ty;
    const dx = 2 * inv * (b.cx - b.sx) + 2 * u * (b.tx - b.cx);
    const dy = 2 * inv * (b.cy - b.sy) + 2 * u * (b.ty - b.cy);
    const ang = Math.atan2(dy, dx);

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1.15 - b.t);
    ctx.strokeStyle = b.golden ? 'rgba(240, 194, 75, 0.8)' : 'rgba(77, 165, 150, 0.75)';
    ctx.lineWidth = b.golden ? 5 : 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.sx, b.sy);
    ctx.quadraticCurveTo(b.cx, b.cy, px, py);
    ctx.stroke();
    drawFlyingSword(ctx, px, py, ang, 0.88 - u * 0.24, b.golden);
    ctx.restore();
  }

  // 粒子池
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'paper') ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
    else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFoxTaunt(ctx);
  if (mode === 'playing') drawReticle(ctx);

  for (let i = 0; i < floaters.length; i++) {
    const fl = floaters[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = 'bold 16px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = nightBlend > 0.5 ? 'rgba(20, 12, 12, 0.9)' : 'rgba(250, 240, 218, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
    ctx.restore();
  }

  if (flashAlpha > 0) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = flashAlpha;
    ctx.fillRect(-40, -40, DESIGN_W + 80, DESIGN_H + 80);
  }

  ctx.restore();
}

// ===== 指针与键鼠等效输入（点击射剑 + 滑屏剑气斩） =====
const activePointers = new Map();
let lastPointerSlashMs = 0;

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (mode !== 'playing') return;
  if (e.button === 2) {
    e.preventDefault();
    reloadAmmo(true);
    return;
  }
  const pt = scaler.clientToLogical(e.clientX, e.clientY);
  activePointers.set(e.pointerId, { x: pt.x, y: pt.y, t: performance.now() });
  aim.inputMode = 'touch';
  aim.tx = pt.x;
  aim.ty = pt.y;
  aim.swordSealBonus = false;
  aim.tension = 0;
  fireSwordAt(pt.x, pt.y);
});

canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'playing') return;
  const pt = scaler.clientToLogical(e.clientX, e.clientY);
  if (e.pointerType === 'mouse' || activePointers.has(e.pointerId)) {
    aim.inputMode = 'touch';
    aim.tx = pt.x;
    aim.ty = pt.y;
  }
  const prev = activePointers.get(e.pointerId);
  if (prev) {
    const now = performance.now();
    const d = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const dtSec = Math.max(0.016, (now - prev.t) * 0.001);
    if (d >= 72 && d / dtSec >= 820 && now - lastPointerSlashMs > 240) {
      lastPointerSlashMs = now;
      performSwordSlash(prev.x, prev.y, pt.x, pt.y);
      activePointers.set(e.pointerId, { x: pt.x, y: pt.y, t: now });
    } else if (now - prev.t > 120) {
      activePointers.set(e.pointerId, { x: pt.x, y: pt.y, t: now });
    }
  }
});

const clearPointer = (e) => activePointers.delete(e.pointerId);
canvas.addEventListener('pointerup', clearPointer);
canvas.addEventListener('pointercancel', clearPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.unlock();
  if (mode === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
    startPlay(false);
    return;
  }
  if (mode === 'playing') {
    if (e.code === 'KeyR' || e.code === 'Space') reloadAmmo(true);
    else if ((e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'ShiftLeft') && ultCharge >= 100) triggerUltimate();
    else if (e.code === 'KeyF') deflectNearestFireball(aim.x, aim.y, true);
    else if (e.code === 'Escape' || e.code === 'KeyP') openPause();
  } else if (mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
    closePause();
  }
});

btnStartTouch.addEventListener('click', () => startPlay(false));
btnStartGesture.addEventListener('click', () => startPlay(true));
btnCamToggle.addEventListener('click', () => {
  audio.unlock();
  if (gesture.isActive()) gesture.stop();
  else gesture.start();
});
btnPauseCam.addEventListener('click', () => {
  if (gesture.isActive()) gesture.stop();
  else { closePause(); gesture.start(); }
});
btnMute.addEventListener('click', () => {
  const next = audio.setMuted(!audio.isMuted());
  btnMute.textContent = next ? '静' : '音';
  btnMute.classList.toggle('active', next);
});
btnPause.addEventListener('click', openPause);
btnResume.addEventListener('click', closePause);
btnRestartPause.addEventListener('click', () => startPlay(false));
btnReload.addEventListener('click', () => { audio.unlock(); reloadAmmo(true); });
btnUlt.addEventListener('click', () => { audio.unlock(); triggerUltimate(); });
btnContinueEndless.addEventListener('click', continueEndless);
btnReplay.addEventListener('click', () => startPlay(false));
btnBackTitle.addEventListener('click', backToTitle);

// ===== 主循环与三重后台真停转 =====
let rafId = 0;
let lastTs = 0;
let loopSuspended = false;

function tick(ts) {
  rafId = 0;
  if (loopSuspended) return;
  if (!lastTs) lastTs = ts;
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;

  updateSimulation(dt, ts);
  renderFrame();

  if (!loopSuspended) rafId = window.requestAnimationFrame(tick);
}

function startLoop() {
  if (rafId || loopSuspended) return;
  lastTs = 0;
  rafId = window.requestAnimationFrame(tick);
}

function stopLoop() {
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  lastTs = 0;
}

bindS5Lifecycle({
  onPause() {
    loopSuspended = true;
    stopLoop();
    audio.suspendAll();
    gesture.setPaused(true);
    if (mode === 'playing') openPause();
  },
  onResume() {
    loopSuspended = false;
    audio.resumeAll();
    if (mode === 'playing') gesture.setPaused(false);
    startLoop();
  },
});

bestChip.textContent = `最高功绩 ${bestScore}`;
syncHUD();
startLoop();

/**
 * 《一指剑诀：悬空点煞》主循环与 Canvas2D 渲染引擎
 * - 零拉伸等比缩放 + 全画布宣纸山水外延
 * - 隔空手势（MediaPipe 离线）+ 触控/鼠标/键盘全等效双模
 * - 零 GC 对象池、离屏宣纸烘焙、三重后台真停转
 */

import { getSafeStorage, bindS5Lifecycle } from './storage.js';
import { createSwordAudio } from './audio.js';
import { createSwordGestureController } from './gesture.js';

const DESIGN_W = 390;
const DESIGN_H = 844;
const HORIZON_X = 195;
const HORIZON_Y = 305;
const MAX_AMMO = 6;
const MAX_HEARTS = 3;
const STORAGE_BEST_KEY = 's5_sword_seal_best_v1';

const WAVES = [
  { name: '第壹阵 · 纸鸢初现', killsNeed: 7, spawnGap: 1.55, speedMul: 0.92, types: ['crane', 'crane', 'fox'] },
  { name: '第贰阵 · 狐影墨灯', killsNeed: 16, spawnGap: 1.32, speedMul: 1.06, types: ['crane', 'fox', 'lantern', 'blessing'] },
  { name: '第叁阵 · 纸傀大妖', killsNeed: 26, spawnGap: 1.25, speedMul: 1.15, types: ['crane', 'fox', 'lantern', 'blessing'], hasBoss: true },
  { name: '无尽除煞 · 万符齐飞', killsNeed: 9999, spawnGap: 1.05, speedMul: 1.28, types: ['crane', 'fox', 'lantern', 'blessing'] },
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

// 离屏烘焙暖黄宣纸肌理与远山淡墨底图（零每帧生成成本）
function bakePaperBackdrop(w, h) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const c = off.getContext('2d');

  // 1. 古纸温润底色渐变
  const bg = c.createRadialGradient(w * 0.5, h * 0.36, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
  bg.addColorStop(0, '#F7EBD1');
  bg.addColorStop(0.55, '#ECD9B2');
  bg.addColorStop(1, '#D8BC8B');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // 2. 宣纸细纤维与颗粒
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  c.strokeStyle = 'rgba(130, 102, 64, 0.08)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 340; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const ang = rand() * Math.PI * 2;
    const len = 3 + rand() * 11;
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
  }
  c.stroke();

  for (let i = 0; i < 240; i++) {
    c.fillStyle = i % 2 === 0 ? 'rgba(98, 74, 45, 0.06)' : 'rgba(255, 250, 236, 0.14)';
    c.fillRect(rand() * w, rand() * h, 1.5, 1.5);
  }

  // 3. 远山三层淡墨山峦剪影
  const drawRidge = (baseY, amp, freq, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 16; x += 16) {
      const y = baseY - Math.sin(x * freq + baseY) * amp - Math.cos(x * freq * 2.1) * (amp * 0.42);
      c.lineTo(x, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  };
  drawRidge(h * 0.56, 36, 0.008, 'rgba(66, 78, 72, 0.10)');
  drawRidge(h * 0.68, 28, 0.011, 'rgba(54, 62, 56, 0.12)');
  drawRidge(h * 0.80, 22, 0.015, 'rgba(46, 40, 32, 0.11)');

  // 4. 山间云雾横带
  const mist = c.createLinearGradient(0, h * 0.45, 0, h * 0.78);
  mist.addColorStop(0, 'rgba(247, 235, 209, 0)');
  mist.addColorStop(0.5, 'rgba(247, 235, 209, 0.46)');
  mist.addColorStop(1, 'rgba(247, 235, 209, 0)');
  c.fillStyle = mist;
  c.fillRect(0, h * 0.45, w, h * 0.33);

  // 5. 四角柔和旧画晕染
  const vig = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(60, 40, 20, 0)');
  vig.addColorStop(1, 'rgba(72, 46, 20, 0.22)');
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  return off;
}

const canvas = document.getElementById('game-canvas');
const videoEl = document.getElementById('cam-video');
const pipWrap = document.getElementById('pip-wrap');
const pipCanvas = document.getElementById('pip-canvas');
const pipTag = document.getElementById('pip-tag');
const toastEl = document.getElementById('toast');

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
const btnReplay = document.getElementById('btn-replay');
const btnBackTitle = document.getElementById('btn-back-title');

const storage = getSafeStorage();
const audio = createSwordAudio();
const scaler = createStageScaler(canvas, DESIGN_W, DESIGN_H, 2);

let paperBg = bakePaperBackdrop(scaler.view.cssW, scaler.view.cssH);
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
let waveIdx = 0;
let bossSpawnedInWave = false;
let spawnTimer = 0.8;
let autoRegenTimer = 0;
let shakeTime = 0;
let shakeAmp = 0;
let flashAlpha = 0;
let flashColor = '#FFF3D1';
let hitstopTime = 0;
let elapsedTime = 0;
let toastTimer = 0;

// 瞄准与悬空青锋状态
const aim = {
  x: DESIGN_W * 0.5,
  y: DESIGN_H * 0.44,
  tx: DESIGN_W * 0.5,
  ty: DESIGN_H * 0.44,
  swordSealBonus: false,
  recoil: 0,
  inputMode: 'touch', // 'touch' | 'gesture'
};

// 实体列表与零 GC 对象池
const enemies = [];
const bolts = [];
const halves = [];
const stamps = [];
const floaters = [];

const PARTICLE_POOL_SIZE = 160;
const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
  active: false, x: 0, y: 0, vx: 0, vy: 0, size: 4, rot: 0, vrot: 0,
  life: 0, maxLife: 0.6, color: '#B82B20', shape: 'paper',
}));

// 背景漂浮香灰微粒
const embers = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 73) % DESIGN_W),
  y: ((i * 119) % DESIGN_H),
  vy: 8 + (i % 5) * 4,
  phase: i * 0.9,
  r: 1.2 + (i % 3) * 0.6,
}));

// 首屏演示纸鸢
const titleCranes = [
  { x: 75, y: 240, phase: 0, scale: 0.65 },
  { x: 315, y: 310, phase: 2.1, scale: 0.78 },
  { x: 140, y: 500, phase: 4.2, scale: 0.58 },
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
    life: 0.85,
    maxLife: 0.85,
    scale: 1.35,
  });
  if (stamps.length > 10) stamps.shift();
}

function spawnFloater(x, y, text, color = '#221C16') {
  floaters.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  if (floaters.length > 12) floaters.shift();
}

// 隔空手势控制器
const gesture = createSwordGestureController({
  videoEl,
  pipCanvas,
  pipTagEl: pipTag,
  designW: DESIGN_W,
  designH: DESIGN_H,
  onAim(x, y, isSwordSeal) {
    aim.inputMode = 'gesture';
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
  },
  onFire(x, y, isSwordSeal) {
    if (mode !== 'playing') return;
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    fireSwordAt(x, y);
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
  wavePill.textContent = WAVES[Math.min(waveIdx, WAVES.length - 1)].name;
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
  waveIdx = 0;
  bossSpawnedInWave = false;
  spawnTimer = 0.45;
  autoRegenTimer = 0;
  shakeTime = 0;
  flashAlpha = 0;
  hitstopTime = 0;
  enemies.length = 0;
  bolts.length = 0;
  halves.length = 0;
  stamps.length = 0;
  floaters.length = 0;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = false;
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
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
  }
  if (enableCamera && !gesture.isActive() && !gesture.isStarting()) {
    gesture.start();
  }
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

function finishGame() {
  mode = 'gameover';
  audio.stopMusic();
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  pipWrap.classList.add('hidden');

  if (score > bestScore) {
    bestScore = score;
    storage.set(STORAGE_BEST_KEY, String(bestScore));
  }
  bestChip.textContent = `最高功绩 ${bestScore}`;

  const acc = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
  let rank = '初入山门';
  let sub = '再练一局，剑指愈发凌厉';
  if (score >= 2400) {
    rank = '天师剑仙';
    sub = '一指断煞，气贯长虹！';
  } else if (score >= 1300) {
    rank = '除煞校尉';
    sub = '剑气如虹，纸妖望风而散';
  } else if (score >= 600) {
    rank = '青锋弟子';
    sub = '初窥御剑门径，连破可期';
  }

  resultRankSeal.textContent = rank;
  resultTitle.textContent = score >= 1300 ? '大获全胜' : '灵心耗尽';
  resultSubtitle.textContent = sub;
  resScore.textContent = String(score);
  resCombo.textContent = String(maxCombo);
  resKills.textContent = String(kills);
  resAcc.textContent = `${acc}%`;
  resBest.textContent = `历次最高：${bestScore}`;
  resultOverlay.classList.remove('hidden');
}

function backToTitle() {
  mode = 'title';
  audio.stopMusic();
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  pipWrap.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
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
  const wave = WAVES[Math.min(waveIdx, WAVES.length - 1)];
  const type = forceType || wave.types[Math.floor(Math.random() * wave.types.length)];

  if (type === 'boss') {
    const nodes = [
      { ang: 0, alive: true, r: 17 },
      { ang: (Math.PI * 2) / 3, alive: true, r: 17 },
      { ang: (Math.PI * 4) / 3, alive: true, r: 17 },
    ];
    enemies.push({
      type: 'boss',
      laneX: 0,
      laneY: -22,
      x: HORIZON_X,
      y: HORIZON_Y,
      z: 0.16,
      targetZ: 0.62,
      vz: 0.14,
      phase: 0,
      hp: 3,
      maxHp: 3,
      radius: 56,
      nodes,
      attackTimer: 7.5,
      hitFlash: 0,
    });
    showToast('纸傀大妖现世！点破三枚朱砂符眼！', 2800);
    return;
  }

  // 安全区内目标点，避免贴顶部胶囊与底部 88px
  const laneX = (Math.random() - 0.5) * 260;
  const laneY = -120 + Math.random() * 250;
  const speedBase = type === 'fox' ? 0.21 : (type === 'lantern' ? 0.13 : 0.16);
  const hp = type === 'lantern' ? 2 : 1;

  enemies.push({
    type,
    laneX,
    laneY,
    x: HORIZON_X + laneX * 0.15,
    y: HORIZON_Y + laneY * 0.15,
    z: 0.12,
    vz: speedBase * wave.speedMul,
    phase: Math.random() * Math.PI * 2,
    hp,
    maxHp: hp,
    radius: type === 'lantern' ? 35 : (type === 'blessing' ? 30 : 32),
    hitFlash: 0,
  });
}

function splitEnemy(enemy, slashAngle) {
  const color = enemy.type === 'lantern' ? '#2A2623' : (enemy.type === 'fox' ? '#C93822' : '#B82B20');
  const scale = 0.42 + enemy.z * 0.72;
  for (let side = -1; side <= 1; side += 2) {
    halves.push({
      x: enemy.x + side * 6,
      y: enemy.y,
      vx: side * (55 + Math.random() * 45),
      vy: -65 - Math.random() * 45,
      rot: slashAngle + side * 0.15,
      vrot: side * (3.5 + Math.random() * 3),
      size: enemy.radius * scale,
      color,
      type: enemy.type,
      side,
      life: 0.72,
      maxLife: 0.72,
    });
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 170;
    spawnParticle(
      enemy.x, enemy.y,
      Math.cos(a) * sp, Math.sin(a) * sp - 40,
      3 + Math.random() * 4,
      i % 3 === 0 ? '#E8B33C' : color,
      i % 4 === 0 ? 'spark' : 'paper',
      0.48 + Math.random() * 0.25
    );
  }
}

function fireSwordAt(tx, ty, freeShot = false) {
  if (mode !== 'playing') return;
  if (!freeShot) {
    if (ammo <= 0) {
      reloadAmmo(true);
      return;
    }
    ammo -= 1;
    shotsFired += 1;
    renderAmmoHUD();
    if (ammo === 0) autoRegenTimer = 1.05;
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
    dur: 0.16,
    resolved: false,
    golden: freeShot || aim.swordSealBonus,
  });

  // 立即进行柔和磁吸判定，保证手势点射极强爽感
  const slashAngle = Math.atan2(ty - startY, tx - startX);
  let hitCount = 0;
  let hitBlessing = false;

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const scale = 0.42 + e.z * 0.72;

    if (e.type === 'boss') {
      const orbitR = 54 * scale;
      let bossNodeHit = false;
      for (let n = 0; n < e.nodes.length; n++) {
        const node = e.nodes[n];
        if (!node.alive) continue;
        const nx = e.x + Math.cos(node.ang) * orbitR;
        const ny = e.y + Math.sin(node.ang) * orbitR;
        if (Math.hypot(tx - nx, ty - ny) <= (node.r * scale + 26)) {
          node.alive = false;
          e.hp -= 1;
          e.hitFlash = 0.22;
          hitCount += 1;
          bossNodeHit = true;
          spawnStamp(nx, ny, '敕', '#B82B20');
          for (let k = 0; k < 10; k++) {
            const a = Math.random() * Math.PI * 2;
            spawnParticle(nx, ny, Math.cos(a) * 140, Math.sin(a) * 140, 4, '#F0C24B', 'spark', 0.45);
          }
          break;
        }
      }
      if (bossNodeHit && e.hp <= 0) {
        splitEnemy(e, slashAngle);
        spawnStamp(e.x, e.y, '镇', '#B82B20');
        score += 450;
        kills += 3;
        combo += 3;
        maxCombo = Math.max(maxCombo, combo);
        ultCharge = Math.min(100, ultCharge + 30);
        spawnFloater(e.x, e.y - 30, '大妖伏诛 +450', '#B82B20');
        enemies.splice(i, 1);
        shakeTime = 0.24;
        shakeAmp = 7;
        hitstopTime = 0.045;
      }
      continue;
    }

    const hitR = e.radius * scale + (aim.inputMode === 'gesture' ? 24 : 18);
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
          finishGame();
          return;
        }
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
        spawnFloater(e.x, e.y - 20, `+${pts}`, aim.swordSealBonus ? '#C88D22' : '#221C16');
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
    checkWaveAdvance();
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

  let cleared = 0;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.type === 'blessing') continue; // 万剑有灵，自动避开平安符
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
      resolved: false,
      golden: true,
    });
    splitEnemy(e, -Math.PI * 0.25);
    spawnStamp(e.x, e.y, '敕', '#B82B20');
    score += e.type === 'boss' ? 400 : 120;
    kills += 1;
    combo += 1;
    maxCombo = Math.max(maxCombo, combo);
    enemies.splice(i, 1);
  }
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.36, cleared > 0 ? `万剑归宗 · 斩煞 ${cleared}！` : '万剑护体！', '#B82B20');
  checkWaveAdvance();
  syncHUD();
}

function checkWaveAdvance() {
  if (waveIdx < WAVES.length - 1 && kills >= WAVES[waveIdx].killsNeed) {
    waveIdx += 1;
    bossSpawnedInWave = false;
    showToast(`阵法进阶：${WAVES[waveIdx].name}`, 2200);
  }
}

function updateSimulation(dt, nowMs) {
  elapsedTime += dt;

  // 背景香灰漂浮
  for (let i = 0; i < embers.length; i++) {
    const em = embers[i];
    em.y -= em.vy * dt;
    em.x += Math.sin(elapsedTime * 1.4 + em.phase) * 9 * dt;
    if (em.y < -10) {
      em.y = DESIGN_H + 10;
      em.x = (em.x + 97) % DESIGN_W;
    }
  }

  // 标题态轻动画
  if (mode === 'title') {
    aim.x = DESIGN_W * 0.5 + Math.cos(elapsedTime * 1.1) * 48;
    aim.y = DESIGN_H * 0.44 + Math.sin(elapsedTime * 1.7) * 20;
    return;
  }

  if (mode !== 'playing') return;

  // 隔空手势轮询（内部节流 ~19fps，不阻塞 60fps 渲染）
  gesture.update(nowMs, ultCharge >= 100);

  if (hitstopTime > 0) {
    hitstopTime = Math.max(0, hitstopTime - dt);
    return;
  }

  // 平滑跟随准星
  const lerpK = Math.min(1, dt * 18);
  aim.x += (aim.tx - aim.x) * lerpK;
  aim.y += (aim.ty - aim.y) * lerpK;
  aim.recoil = Math.max(0, aim.recoil - dt * 5.5);

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.2);

  // 空筹自动缓回气
  if (ammo === 0) {
    autoRegenTimer -= dt;
    if (autoRegenTimer <= 0) reloadAmmo(true);
  }

  // 刷怪导演
  const wave = WAVES[Math.min(waveIdx, WAVES.length - 1)];
  const hasBossAlive = enemies.some((e) => e.type === 'boss');
  if (wave.hasBoss && !bossSpawnedInWave && !hasBossAlive) {
    bossSpawnedInWave = true;
    spawnEnemy('boss');
  } else {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && enemies.length < 7) {
      spawnEnemy();
      spawnTimer = wave.spawnGap * (0.78 + Math.random() * 0.42);
    }
  }

  // 更新纸妖纵深逼近
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.phase += dt * 3.2;
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

    if (e.type === 'boss') {
      e.z = Math.min(e.targetZ, e.z + e.vz * dt);
      e.x = HORIZON_X + Math.sin(e.phase * 0.45) * 65;
      e.y = HORIZON_Y - 12 + Math.cos(e.phase * 0.7) * 20;
      for (let n = 0; n < e.nodes.length; n++) {
        e.nodes[n].ang += dt * 1.15;
      }
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        e.attackTimer = 5.5;
        hearts = Math.max(0, hearts - 1);
        combo = 0;
        audio.playDamage();
        shakeTime = 0.25;
        shakeAmp = 7;
        flashAlpha = 0.35;
        flashColor = '#B82B20';
        spawnFloater(e.x, e.y + 40, '大妖反噬 -1灵心', '#B82B20');
        syncHUD();
        if (hearts <= 0) {
          finishGame();
          return;
        }
      }
      continue;
    }

    e.z += e.vz * dt;
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.7) * 44 : Math.sin(e.phase) * 22;
    const bob = Math.cos(e.phase * 1.1) * 14;
    e.x = HORIZON_X + (e.laneX + sway) * e.z;
    e.y = HORIZON_Y + (e.laneY + bob) * e.z;
    // 防止敌人飘入顶部胶囊区或底部 88px 安全区
    e.x = Math.max(38, Math.min(DESIGN_W - 38, e.x));
    e.y = Math.max(115, Math.min(DESIGN_H - 185, e.y));

    if (e.z >= 1.08) {
      enemies.splice(i, 1);
      if (e.type !== 'blessing') {
        hearts = Math.max(0, hearts - 1);
        combo = 0;
        audio.playDamage();
        shakeTime = 0.22;
        shakeAmp = 6.5;
        flashAlpha = 0.38;
        flashColor = '#B82B20';
        spawnFloater(e.x, e.y, '漏煞近身！', '#B82B20');
        syncHUD();
        if (hearts <= 0) {
          finishGame();
          return;
        }
      }
    }
  }

  // 更新飞剑弹道
  for (let i = bolts.length - 1; i >= 0; i--) {
    bolts[i].t += dt / bolts[i].dur;
    if (bolts[i].t >= 1.15) bolts.splice(i, 1);
  }

  // 更新裂开剪纸半片
  for (let i = halves.length - 1; i >= 0; i--) {
    const h = halves[i];
    h.life -= dt;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    h.vy += 260 * dt;
    h.rot += h.vrot * dt;
    if (h.life <= 0) halves.splice(i, 1);
  }

  // 更新朱砂印与飘字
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

  // 更新粒子池
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.shape === 'paper' ? 140 : 60) * dt;
    p.vx *= 0.96;
    p.rot += p.vrot * dt;
  }
}

// ===== 剪纸小妖与器物绘制（纯矢量无外链） =====
function drawPaperCrane(ctx, x, y, scale, phase, hitFlash) {
  ctx.save();
  ctx.translate(x, y);
  const wing = Math.sin(phase * 2.2) * 0.28;
  ctx.scale(scale, scale);

  // 纸鹤主轮廓（朱红镂空剪纸）
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#B82B20';
  ctx.strokeStyle = '#6E140E';
  ctx.lineWidth = 2;

  // 左翼
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(-34, -18 - wing * 26);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 右翼
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(34, -18 - wing * 26);
  ctx.lineTo(14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 鹤身与尖喙
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(10, 4);
  ctx.lineTo(0, 22);
  ctx.lineTo(-10, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 民俗剪纸镂空纹样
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

  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#C93822';
  ctx.strokeStyle = '#5B140C';
  ctx.lineWidth = 2;

  // 狐面与双尖耳
  ctx.beginPath();
  ctx.moveTo(-22, -28);
  ctx.lineTo(-7, -10);
  ctx.lineTo(7, -10);
  ctx.lineTo(22, -28);
  ctx.lineTo(26, 2);
  ctx.lineTo(0, 26);
  ctx.lineTo(-26, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 金箔额印
  ctx.fillStyle = '#F0C24B';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(5, -2);
  ctx.lineTo(0, 5);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();

  // 狡黠月牙眼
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

  // 玄墨灯笼体
  ctx.fillStyle = hitFlash > 0 ? '#FFF6DD' : '#26211E';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 上下铜盖
  ctx.fillStyle = '#8F641B';
  ctx.fillRect(-13, -34, 26, 6);
  ctx.fillRect(-11, 28, 22, 6);

  // 幽黄鬼火核
  ctx.fillStyle = hp === 1 ? '#FF5E3A' : '#F2C14B';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#221C16';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 一击破壳裂痕
  if (hp === 1) {
    ctx.strokeStyle = '#F7EBD1';
    ctx.lineWidth = 2;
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

function drawBlessingTalisman(ctx, x, y, scale, phase) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(phase * 0.9) * 0.08);
  ctx.scale(scale, scale);

  // 淡金护光环
  ctx.strokeStyle = 'rgba(77, 165, 150, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, Math.PI * 2);
  ctx.stroke();

  // 素白平安符纸
  ctx.fillStyle = '#FCF7E8';
  ctx.strokeStyle = '#2B6E64';
  ctx.lineWidth = 2;
  ctx.fillRect(-18, -26, 36, 52);
  ctx.strokeRect(-18, -26, 36, 52);

  ctx.fillStyle = '#2B6E64';
  ctx.font = 'bold 22px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('福', 0, 2);
  ctx.restore();
}

function drawBossPuppet(ctx, e) {
  const scale = 0.42 + e.z * 0.72;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(scale, scale);

  // 傩戏百面纸傀大面具
  ctx.fillStyle = e.hitFlash > 0 ? '#FFF7E0' : '#261E1A';
  ctx.strokeStyle = '#D8A334';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(44, -22);
  ctx.lineTo(36, 36);
  ctx.lineTo(0, 52);
  ctx.lineTo(-36, 36);
  ctx.lineTo(-44, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 朱砂纹路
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
  ctx.arc(-16, -4, 6, 0, Math.PI * 2);
  ctx.arc(16, -4, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 环绕三枚朱砂符眼（弱点）
  const orbitR = 54 * scale;
  for (let i = 0; i < e.nodes.length; i++) {
    const node = e.nodes[i];
    if (!node.alive) continue;
    const nx = e.x + Math.cos(node.ang) * orbitR;
    const ny = e.y + Math.sin(node.ang) * orbitR;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.fillStyle = '#B82B20';
    ctx.strokeStyle = '#FCE18D';
    ctx.lineWidth = 2.2;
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

function drawFlyingSword(ctx, x, y, angle, scale = 1, golden = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // 柔和剑气外晕
  ctx.fillStyle = golden ? 'rgba(240, 194, 75, 0.28)' : 'rgba(77, 165, 150, 0.25)';
  ctx.beginPath();
  ctx.ellipse(6, 0, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // 青锋剑身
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

  // 剑脊金线
  ctx.strokeStyle = golden ? '#D48A18' : '#4DA596';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(28, 0);
  ctx.stroke();

  // 护手与剑柄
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

function drawReticle(ctx) {
  const x = aim.x;
  const y = aim.y;
  const r = aim.swordSealBonus ? 22 : 18;
  const rot = elapsedTime * (aim.swordSealBonus ? 2.2 : 1.1);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = aim.swordSealBonus ? '#C88D22' : '#2B6E64';
  ctx.lineWidth = aim.swordSealBonus ? 2.2 : 1.8;

  // 四象准星断环
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI * 0.5) + 0.22;
    const a1 = a0 + 0.95;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    ctx.stroke();
  }
  ctx.restore();

  // 中心朱砂星点
  ctx.fillStyle = '#B82B20';
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // 悬空青锋跟随在准星右下方蓄势待发
  const sx = x + 36 + aim.recoil * 12;
  const sy = y + 48 + aim.recoil * 18;
  const ang = Math.atan2(y - sy, x - sx);
  drawFlyingSword(ctx, sx, sy, ang, 0.92, aim.swordSealBonus || ultCharge >= 100);
}

function renderFrame() {
  const { ctx, view } = scaler;
  if (bgW !== view.cssW || bgH !== view.cssH) {
    paperBg = bakePaperBackdrop(view.cssW, view.cssH);
    bgW = view.cssW;
    bgH = view.cssH;
  }

  // 1. 全画布宣纸远山背景外延（无黑边）
  scaler.beginFullBleed();
  ctx.drawImage(paperBg, 0, 0, view.cssW, view.cssH);

  // 2. 逻辑等比舞台（390x844，零拉伸形变比 1.000）
  scaler.beginLogical();
  ctx.save();
  if (shakeTime > 0) {
    const sx = (Math.random() - 0.5) * shakeAmp * 2;
    const sy = (Math.random() - 0.5) * shakeAmp * 2;
    ctx.translate(sx, sy);
  }

  // 远景旋转八卦灵阵水印（营造纵深靶场视觉中心）
  ctx.save();
  ctx.translate(HORIZON_X, HORIZON_Y);
  ctx.rotate(elapsedTime * 0.14);
  ctx.strokeStyle = 'rgba(130, 96, 52, 0.18)';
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
    ctx.fillStyle = 'rgba(200, 141, 34, 0.34)';
    ctx.beginPath();
    ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 标题界面展示飞舞纸鹤与盘旋青锋
  if (mode === 'title') {
    for (let i = 0; i < titleCranes.length; i++) {
      const tc = titleCranes[i];
      const cx = tc.x + Math.sin(elapsedTime * 1.1 + tc.phase) * 24;
      const cy = tc.y + Math.cos(elapsedTime * 1.5 + tc.phase) * 14;
      drawPaperCrane(ctx, cx, cy, tc.scale, elapsedTime * 2.2 + tc.phase, 0);
    }
    const ang = Math.atan2(Math.cos(elapsedTime * 1.7) * 20, -Math.sin(elapsedTime * 1.1) * 48);
    drawFlyingSword(ctx, aim.x, aim.y + 125, ang, 1.15, false);
    ctx.restore();
    return;
  }

  // 朱砂印记层（盖在宣纸上逐渐淡去）
  for (let i = 0; i < stamps.length; i++) {
    const st = stamps[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, st.life / st.maxLife) * 0.82;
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

  // 按纵深排序绘制纸妖（远处先画，近处盖前面）
  const sorted = enemies.slice().sort((a, b) => a.z - b.z);
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const scale = 0.42 + e.z * 0.72;
    // 近身危险警示圈
    if (e.type !== 'blessing' && e.type !== 'boss' && e.z > 0.78) {
      ctx.save();
      ctx.strokeStyle = `rgba(184, 43, 32, ${(e.z - 0.75) * 2.4})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, (e.radius + 10) * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (e.type === 'crane') drawPaperCrane(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    else if (e.type === 'fox') drawPaperFox(ctx, e.x, e.y, scale, e.phase, e.hitFlash);
    else if (e.type === 'lantern') drawInkLantern(ctx, e.x, e.y, scale, e.phase, e.hp, e.hitFlash);
    else if (e.type === 'blessing') drawBlessingTalisman(ctx, e.x, e.y, scale, e.phase);
    else if (e.type === 'boss') drawBossPuppet(ctx, e);
  }

  // 裂开飘落的剪纸半片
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

  // 飞剑剑气弹道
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
    ctx.strokeStyle = b.golden ? 'rgba(240, 194, 75, 0.78)' : 'rgba(77, 165, 150, 0.72)';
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
    if (p.shape === 'paper') {
      ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 准星与悬空青锋
  if (mode === 'playing') drawReticle(ctx);

  // 得分飘字
  for (let i = 0; i < floaters.length; i++) {
    const fl = floaters[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = 'bold 16px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(250, 240, 218, 0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
    ctx.restore();
  }

  // 万剑 / 受击闪屏
  if (flashAlpha > 0) {
    ctx.fillStyle = flashColor;
    ctx.globalAlpha = flashAlpha;
    ctx.fillRect(-40, -40, DESIGN_W + 80, DESIGN_H + 80);
  }

  ctx.restore();
}

// ===== 指针与键鼠等效输入（无权限默认满血可玩） =====
const activePointers = new Map();

canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (mode !== 'playing') return;
  if (e.button === 2) {
    e.preventDefault();
    reloadAmmo(true);
    return;
  }
  const pt = scaler.clientToLogical(e.clientX, e.clientY);
  activePointers.set(e.pointerId, pt);
  aim.inputMode = 'touch';
  aim.tx = pt.x;
  aim.ty = pt.y;
  aim.swordSealBonus = false;
  fireSwordAt(pt.x, pt.y);
});

canvas.addEventListener('pointermove', (e) => {
  if (mode !== 'playing') return;
  if (e.pointerType === 'mouse' || activePointers.has(e.pointerId)) {
    const pt = scaler.clientToLogical(e.clientX, e.clientY);
    aim.inputMode = 'touch';
    aim.tx = pt.x;
    aim.ty = pt.y;
  }
});

const clearPointer = (e) => activePointers.delete(e.pointerId);
canvas.addEventListener('pointerup', clearPointer);
canvas.addEventListener('pointercancel', clearPointer);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  audio.unlock();
  if (mode === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
    startPlay(false);
    return;
  }
  if (mode === 'playing') {
    if (e.code === 'KeyR' || e.code === 'Space') reloadAmmo(true);
    else if ((e.code === 'KeyE' || e.code === 'KeyQ' || e.code === 'ShiftLeft') && ultCharge >= 100) triggerUltimate();
    else if (e.code === 'Escape' || e.code === 'KeyP') openPause();
  } else if (mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
    closePause();
  }
});

// UI 按钮事件绑定
btnStartTouch.addEventListener('click', () => startPlay(false));
btnStartGesture.addEventListener('click', () => startPlay(true));

btnCamToggle.addEventListener('click', () => {
  audio.unlock();
  if (gesture.isActive()) gesture.stop();
  else gesture.start();
});

btnPauseCam.addEventListener('click', () => {
  if (gesture.isActive()) {
    gesture.stop();
  } else {
    closePause();
    gesture.start();
  }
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

  if (!loopSuspended) {
    rafId = window.requestAnimationFrame(tick);
  }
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

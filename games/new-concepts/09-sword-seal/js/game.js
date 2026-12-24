/**
 * 《一指剑诀：青冥御剑》v5 真·仙侠御剑游龙主循环引擎
 * - 彻底去重 G01《一刃回响》：零弹匣、零按住慢镜，改为「实时御剑游龙巡航 + 1→3→5→7 七星剑阵成长 + 四式道家法诀」
 * - 剑指/滑屏实时牵引本命飞剑群穿梭青冥云海斩妖；捏指/轻点「青莲破云」破甲斩劫眼；展掌「青莲剑盾」弹反魔弹；握拳「万剑归宗」天降剑雨
 * - 全链路防卡死：快照安全遍历、HUD 脏检查缓存、rAF try/finally 保底、权限弹窗失焦自动唤醒
 */

import { getSafeStorage, bindS5Lifecycle } from './storage.js';
import { createSwordAudio } from './audio.js';
import { createSwordGestureController } from './gesture.js';
import {
  loadXianxiaAssets,
  createGlowSprite,
  drawPaintedBackdrop,
  drawTaperedRibbon,
  drawSpiritSword,
  drawDemonCrow,
  drawSpiritFox,
  drawDemonCauldron,
  drawCelestialRune,
  drawSwordDemonBoss,
  drawCelestialOrb,
  drawLotusBurstWave,
  drawLotusShield,
  drawImpactStar,
  drawForkedLightning,
  drawFrostMandala,
  drawCutInCalligraphy,
  drawSpatialGuides,
  drawCelestialHand,
  drawGuideStar,
  drawTitleStarCompass,
} from './art.js';

const DESIGN_W = 390;
const DESIGN_H = 844;
const HORIZON_X = 195;
const HORIZON_Y = 276;
const MAX_HEARTS = 3;
const STORAGE_BEST_KEY = 's5_sword_seal_xianxia_best_v5';

const ARRAY_TIERS = [
  { minExp: 0, count: 1, name: '一剑初鸣', short: '一剑' },
  { minExp: 3, count: 3, name: '三清化剑', short: '三清' },
  { minExp: 7, count: 5, name: '五行剑阵', short: '五行' },
  { minExp: 12, count: 7, name: '七星凌霄', short: '七星' },
];

const ACTS = [
  {
    seal: '第壹境',
    shortName: '青冥初试',
    name: '壹境 · 青冥初试',
    sub: '滑屏或剑指实时御龙穿斩，连斩自动觉醒三清、七星剑阵！',
    duration: 22,
    waveGap: 2.75,
    speedMul: 0.90,
    storm: false,
    formations: ['crow_stream', 'fox_thunder', 'lotus_wing', 'crow_spiral'],
  },
  {
    seal: '第贰境',
    shortName: '鬼鼎镇魔',
    name: '贰境 · 鬼鼎镇魔',
    sub: '轻点/捏指发「青莲破云」破鬼鼎重甲，展掌「莲盾」弹反魔弹！',
    duration: 25,
    waveGap: 2.55,
    speedMul: 1.03,
    storm: false,
    formations: ['twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'lotus_swarm'],
  },
  {
    seal: '第叁境',
    shortName: '紫霄天劫',
    name: '叁境 · 紫霄天劫',
    sub: '太古魔尊降世！游龙穿斩三枚「劫」眼，展掌弹反魔弹重创大妖！',
    duration: 999,
    waveGap: 3.65,
    speedMul: 1.08,
    storm: true,
    hasBoss: true,
    formations: ['boss_escort_a', 'boss_escort_b'],
  },
  {
    seal: '无尽问道',
    shortName: '九霄剑海',
    name: '无尽 · 九霄剑海',
    sub: '魔尊伏诛，九霄再起群魔，尽展七星剑仙风采！',
    duration: 9999,
    waveGap: 2.30,
    speedMul: 1.18,
    storm: true,
    formations: ['crow_stream', 'twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'lotus_swarm'],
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
const arrayRankLabel = document.getElementById('array-rank-label');
const starsRow = document.getElementById('stars-row');
const btnLotus = document.getElementById('btn-lotus');
const btnShield = document.getElementById('btn-shield');
const btnUlt = document.getElementById('btn-ult');
const ultRing = document.getElementById('ult-ring');
const ultPct = document.getElementById('ult-pct');
const gestureHint = document.getElementById('gesture-hint');
const guidePanel = document.getElementById('guide-panel');
const guideStepTag = document.getElementById('guide-step-tag');
const guidePips = document.getElementById('guide-pips');
const guideText = document.getElementById('guide-text');
const btnSkipGuide = document.getElementById('btn-skip-guide');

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
const resArray = document.getElementById('res-array');
const resBest = document.getElementById('res-best');
const btnContinueEndless = document.getElementById('btn-continue-endless');
const btnReplay = document.getElementById('btn-replay');
const btnBackTitle = document.getElementById('btn-back-title');

const storage = getSafeStorage();
const audio = createSwordAudio();
const scaler = createStageScaler(canvas, DESIGN_W, DESIGN_H, 2);

// 预加载 8 张离线 AAA 仙侠厚涂原画与透明角色精灵
const assets = loadXianxiaAssets();

const glowCyan = createGlowSprite(94, 240, 218);
const glowGold = createGlowSprite(246, 206, 108);
const glowViolet = createGlowSprite(194, 114, 255);
const glowCrimson = createGlowSprite(255, 92, 112);

// 4 步交互式实时剑诀指引（非阻塞、自动检测动作推进、随时可跳过）
const GUIDE_STEPS = [
  { tag: '指引 1/4 · 御剑', text: '沿青光轨滑屏 / 举手移剑指，穿斩 2 只赤煞妖鸦' },
  { tag: '指引 2/4 · 破云', text: '轻点鬼鼎 / 捏指（或点「青莲破云」）一击碎重甲！' },
  { tag: '指引 3/4 · 莲盾', text: '魔煞火球袭来！五指展掌或点「莲盾弹反」逆返重创！' },
  { tag: '指引 4/4 · 万剑', text: '灵气已蓄满！握拳或点右下「万剑」降下星河剑雨！' },
];
const guideState = { step: 0, done: false, sliceCount: 0, orbPromptTimer: 0 };

// 核心战局状态
let mode = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
let score = 0;
let bestScore = parseInt(storage.get(STORAGE_BEST_KEY, '0'), 10) || 0;
let hearts = MAX_HEARTS;
let ultCharge = 0;
let combo = 0;
let maxCombo = 0;
let kills = 0;
let arrayExp = 0;
let currentTierIdx = 0;
let peakTierIdx = 0;

let lotusCd = 0;
let shieldCd = 0;
const lotusShield = { timer: 0, x: DESIGN_W * 0.5, y: DESIGN_H * 0.5 };

let actIdx = 0;
let actTimer = 0;
let bannerTimer = 0; // 非阻塞云霓飘带计时（绝不禁用操作！）
let bossSpawnedInAct = false;
let endlessWaveCount = 0;
let stormBlend = 0;
let slowMoTimer = 0;

let formationIdx = 0;
let waveTimer = 0.55;
let shakeTime = 0;
let shakeAmp = 0;
let flashAlpha = 0;
let flashColor = '#9EF8EE';
let hitstopTime = 0;
let elapsedTime = 0;
let toastTimer = 0;
let nextEntityId = 1;

// 剑诀破空字横幅
const cutInBanner = {
  active: false,
  text: '',
  seal: '',
  color: '#44CBB8',
  golden: false,
  timer: 0,
  maxTimer: 1.0,
};

// 灵指针星目标位置
const aim = {
  x: DESIGN_W * 0.5,
  y: DESIGN_H * 0.46,
  tx: DESIGN_W * 0.5,
  ty: DESIGN_H * 0.46,
  swordSealBonus: false,
  tension: 0,
  inputMode: 'touch',
};

// 实时游龙本命飞剑群（最多 7 柄，具备丝滑弹簧巡航与自动绕杀穿刺物理！）
const spiritSwords = Array.from({ length: 7 }, (_, i) => ({
  idx: i,
  x: DESIGN_W * 0.5,
  y: DESIGN_H * 0.62,
  vx: 0,
  vy: 0,
  angle: -Math.PI * 0.5,
  orbitPhase: (i * Math.PI * 2) / 7,
  trail: [],
}));

// 实体列表与零 GC 粒子池
const enemies = [];
const fireballs = [];
const rainBolts = [];
const lotusWaves = [];
const shockwaves = [];
const frostMandalas = [];
const lightningArcs = [];
const floaters = [];

const PARTICLE_POOL_SIZE = 220;
const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
  active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, rot: 0, vrot: 0,
  life: 0, maxLife: 0.6, color: '#5EF0DA', shape: 'star',
}));

// 飘浮仙气灵尘
const spiritMotes = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 67) % DESIGN_W,
  y: (i * 109) % DESIGN_H,
  vy: 9 + (i % 5) * 4.5,
  phase: i * 0.85,
  r: 1.0 + (i % 3) * 0.65,
  gold: i % 4 === 0,
}));

function getTierForExp(exp) {
  let idx = 0;
  for (let i = ARRAY_TIERS.length - 1; i >= 0; i--) {
    if (exp >= ARRAY_TIERS[i].minExp) { idx = i; break; }
  }
  return idx;
}

function getActiveSwordCount() {
  return ARRAY_TIERS[currentTierIdx].count;
}

function updateBestChip() {
  bestChip.textContent = bestScore > 0 ? `剑仙道果 · ${bestScore}` : '剑仙道果 · 尚未御剑';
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

function showCutIn(text, seal = '剑诀', golden = false, color = '#44CBB8', duration = 0.95) {
  cutInBanner.active = true;
  cutInBanner.text = text;
  cutInBanner.seal = seal;
  cutInBanner.golden = golden;
  cutInBanner.color = color;
  cutInBanner.timer = duration;
  cutInBanner.maxTimer = duration;
}

function showActBanner(act, durationSec = 2.1) {
  bannerTimer = durationSec;
  actBannerSeal.textContent = act.seal;
  actBannerTitle.textContent = act.shortName;
  actBannerSub.textContent = act.sub;
  actBanner.classList.remove('hidden');
  audio.playActBanner();
}

function spawnParticle(x, y, vx, vy, size, color, shape = 'star', maxLife = 0.55) {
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
      p.vrot = (Math.random() - 0.5) * 10;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.color = color;
      p.shape = shape;
      return;
    }
  }
}

function spawnImpact(x, y, { kind = 'cyan', angle = 0, scale = 1, maxR = 58 } = {}) {
  shockwaves.push({ x, y, kind, angle, scale, maxR, life: 0.34, maxLife: 0.34 });
  if (shockwaves.length > 24) shockwaves.shift();
}

function burstCelestialFX(x, y, primaryColor, count = 16) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 75 + Math.random() * 210;
    const c = i % 3 === 0 ? '#FFF0B8' : (i % 4 === 0 ? '#5EF0DA' : primaryColor);
    const shape = i % 2 === 0 ? 'star' : 'petal';
    spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 35, 3 + Math.random() * 4.2, c, shape, 0.44 + Math.random() * 0.28);
  }
}

function spawnFloater(x, y, text, color = '#FFF0B8') {
  floaters.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  if (floaters.length > 16) floaters.shift();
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

function getBossNodePos(boss, nodeIdx) {
  const scale = 0.52 + boss.z * 0.72;
  const orbitR = 68 * scale;
  const node = boss.nodes[nodeIdx];
  return {
    x: boss.x + Math.cos(node.ang) * orbitR,
    y: boss.y + Math.sin(node.ang) * orbitR,
    r: node.r * scale,
  };
}

function addArrayExp(delta) {
  const prevTier = currentTierIdx;
  arrayExp = Math.max(0, Math.min(14, arrayExp + delta));
  currentTierIdx = getTierForExp(arrayExp);
  if (currentTierIdx > peakTierIdx) peakTierIdx = currentTierIdx;
  if (currentTierIdx > prevTier) {
    const tier = ARRAY_TIERS[currentTierIdx];
    audio.playArrayLevelUp();
    showCutIn(`${tier.name}！`, '剑阵', true, '#E6BE68', 1.05);
    flashColor = '#7BF7EC';
    flashAlpha = 0.22;
    spawnImpact(aim.x, aim.y, { kind: 'gold', scale: 1.5, maxR: 86 });
    // 新觉醒的飞剑立即从星标周围绚丽出鞘
    for (let i = 0; i < tier.count; i++) {
      const sw = spiritSwords[i];
      if (sw.trail.length === 0) {
        const a = (i * Math.PI * 2) / tier.count;
        sw.x = aim.x + Math.cos(a) * 32;
        sw.y = aim.y + Math.sin(a) * 32;
        sw.vx = Math.cos(a) * 180;
        sw.vy = Math.sin(a) * 180;
      }
    }
  }
}

// HUD 脏检查缓存（零每帧 DOM innerHTML 重建）
const hudCache = {
  score: -1,
  hearts: -1,
  swordCount: -1,
  ultPct: -1,
  combo: -1,
  waveText: '',
  lotusCool: false,
  shieldCool: false,
  lotusPulse: false,
  shieldPulse: false,
  guideKey: '',
};

function syncGuideUI(force = false) {
  const showNow = mode === 'playing' && !guideState.done && (guideState.step < 3 || ultCharge >= 100);
  const key = showNow ? `${guideState.step}` : 'hidden';
  if (!force && hudCache.guideKey === key) return;
  hudCache.guideKey = key;

  if (!showNow) {
    guidePanel.classList.add('hidden');
    return;
  }
  const st = GUIDE_STEPS[guideState.step];
  guideStepTag.textContent = st.tag;
  guideText.textContent = st.text;
  let pipsHtml = '';
  for (let i = 0; i < 4; i++) {
    const cls = i < guideState.step ? 'done' : (i === guideState.step ? 'active' : '');
    pipsHtml += `<span class="guide-pip ${cls}"></span>`;
  }
  guidePips.innerHTML = pipsHtml;
  guidePanel.classList.remove('hidden');
}

function advanceGuide(expectedStep) {
  if (guideState.done || guideState.step !== expectedStep) return;
  guideState.step += 1;
  if (guideState.step >= 4) {
    guideState.done = true;
    showToast('四式剑诀融会贯通，尽展青冥剑仙风采！', 2400);
  } else if (guideState.step === 1) {
    // 立即奉上一尊玄铁鬼面鼎供玩家体验「青莲破云」碎甲快感
    if (!enemies.some((e) => e.type === 'cauldron')) {
      enemies.push(createEnemyEntity('cauldron', 0, -24, 0.9, 0.28, { fireDelay: 2.2 }));
    }
  } else if (guideState.step === 2) {
    guideState.orbPromptTimer = 0.55;
  }
  syncGuideUI(true);
}

function renderHeartsHUD(force = false) {
  if (!force && hudCache.hearts === hearts) return;
  hudCache.hearts = hearts;
  let html = '';
  for (let i = 0; i < MAX_HEARTS; i++) {
    html += `<span class="heart-lotus${i >= hearts ? ' lost' : ''}"></span>`;
  }
  heartsRow.innerHTML = html;
}

function renderStarsHUD(force = false) {
  const cnt = getActiveSwordCount();
  if (!force && hudCache.swordCount === cnt) return;
  hudCache.swordCount = cnt;
  arrayRankLabel.textContent = ARRAY_TIERS[currentTierIdx].name;
  let html = '';
  for (let i = 0; i < 7; i++) {
    html += `<span class="dipper-star${i < cnt ? ' lit' : ''}"></span>`;
  }
  starsRow.innerHTML = html;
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
      comboBadge.textContent = `连斩 x${combo}`;
      comboBadge.classList.remove('hidden');
    } else {
      comboBadge.classList.add('hidden');
    }
  }
  const lc = lotusCd > 0;
  if (force || hudCache.lotusCool !== lc) {
    hudCache.lotusCool = lc;
    btnLotus.classList.toggle('cooling', lc);
  }
  const sc = shieldCd > 0;
  if (force || hudCache.shieldCool !== sc) {
    hudCache.shieldCool = sc;
    btnShield.classList.toggle('cooling', sc);
  }
  const lp = !guideState.done && guideState.step === 1 && lotusCd <= 0;
  if (force || hudCache.lotusPulse !== lp) {
    hudCache.lotusPulse = lp;
    btnLotus.classList.toggle('guide-pulse', lp);
  }
  const incomingOrb = fireballs.some((fb) => !fb.reflected && fb.z > 0.42);
  const sp = ((!guideState.done && guideState.step === 2) || incomingOrb) && shieldCd <= 0;
  if (force || hudCache.shieldPulse !== sp) {
    hudCache.shieldPulse = sp;
    btnShield.classList.toggle('guide-pulse', sp);
  }
  syncGuideUI(force);
  renderHeartsHUD(force);
  renderStarsHUD(force);
  renderUltHUD(force);
}

// 隔空四式道家手印控制器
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
  onLotusBurst(x, y, isSwordSeal) {
    if (mode !== 'playing') return;
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    triggerLotusBurst(x, y, isSwordSeal);
  },
  onPalmShield(px, py) {
    if (mode !== 'playing') return;
    triggerLotusShield(px, py, true);
  },
  onFistGather(fx, fy) {
    if (mode !== 'playing') return;
    triggerFistGather(fx, fy);
  },
  onUltimate() {
    if (mode === 'playing' && ultCharge >= 100) triggerUltimate();
  },
  onStatus(state, message) {
    if (state === 'loading') {
      pipWrap.classList.remove('hidden');
      btnCamToggle.classList.add('active');
      showToast(message, 2500);
    } else if (state === 'ready') {
      if (mode === 'playing') {
        pipWrap.classList.remove('hidden');
        gestureHint.classList.remove('hidden');
      } else {
        pipWrap.classList.add('hidden');
        gestureHint.classList.add('hidden');
        gesture.setPaused(true, false);
      }
      btnCamToggle.classList.add('active');
      btnCamToggle.textContent = '灵手中';
      btnPauseCam.querySelector('span').textContent = '关闭隔空剑指';
      pauseModeDesc.textContent = '当前模式：隔空剑指（四式仙侠法诀）';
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

function resetRun() {
  score = 0;
  hearts = MAX_HEARTS;
  ultCharge = 0;
  combo = 0;
  maxCombo = 0;
  kills = 0;
  arrayExp = 0;
  currentTierIdx = 0;
  peakTierIdx = 0;
  lotusCd = 0;
  shieldCd = 0;
  lotusShield.timer = 0;

  actIdx = 0;
  actTimer = 0;
  bannerTimer = 0;
  bossSpawnedInAct = false;
  endlessWaveCount = 0;
  stormBlend = 0;
  slowMoTimer = 0;

  formationIdx = 0;
  waveTimer = 0.45;
  shakeTime = 0;
  flashAlpha = 0;
  hitstopTime = 0;
  cutInBanner.active = false;
  aim.x = DESIGN_W * 0.5;
  aim.y = DESIGN_H * 0.46;
  aim.tx = DESIGN_W * 0.5;
  aim.ty = DESIGN_H * 0.46;
  aim.tension = 0;

  for (let i = 0; i < spiritSwords.length; i++) {
    const sw = spiritSwords[i];
    sw.x = DESIGN_W * 0.5 + (i - 3) * 14;
    sw.y = DESIGN_H * 0.62;
    sw.vx = 0;
    sw.vy = -120;
    sw.angle = -Math.PI * 0.5;
    sw.trail.length = 0;
  }

  enemies.length = 0;
  fireballs.length = 0;
  rainBolts.length = 0;
  lotusWaves.length = 0;
  shockwaves.length = 0;
  frostMandalas.length = 0;
  lightningArcs.length = 0;
  floaters.length = 0;
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) particles[i].active = false;
  if (!guideState.done) {
    guideState.step = 0;
    guideState.sliceCount = 0;
    guideState.orbPromptTimer = 0;
  }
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
  showActBanner(ACTS[0], guideState.done ? 2.1 : 1.35); // 非阻塞，0秒即可自由御剑！
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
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
  mode = 'playing';
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
  }
  showActBanner(ACTS[3], 2.0);
  syncHUD(true);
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
  guidePanel.classList.add('hidden');

  if (score > bestScore) {
    bestScore = score;
    storage.set(STORAGE_BEST_KEY, String(bestScore));
  }
  updateBestChip();

  let rank = '青冥剑童';
  let sub = '再踏云海，连斩不断可觉醒七星凌霄剑阵！';
  if (isVictory || score >= 4500) {
    rank = '九霄剑尊';
    sub = '紫霄伏魔，七星化龙气贯长虹！';
  } else if (score >= 2200) {
    rank = '青莲剑仙';
    sub = '御剑游龙，群煞望风披靡';
  } else if (score >= 950) {
    rank = '御风剑修';
    sub = '三清初成，已窥御剑大道';
  }

  resultRankSeal.textContent = rank;
  resultTitle.textContent = isVictory ? '紫霄伏魔大捷' : '灵心耗尽';
  resultSubtitle.textContent = sub;
  resScore.textContent = String(score);
  resCombo.textContent = String(maxCombo);
  resKills.textContent = String(kills);
  resArray.textContent = ARRAY_TIERS[peakTierIdx].name;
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
  guidePanel.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
  stormBlend = 0;
  updateBestChip();
}

// 敌妖与仙缘实体生成
function createEnemyEntity(type, laneX, laneY, speedMul, zStart = 0.14, extra = {}) {
  const speedBase = type === 'fox'
    ? 0.185
    : (type === 'cauldron' ? 0.112 : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 0.13 : 0.142));
  const hp = type === 'cauldron' ? 2 : 1;
  return {
    id: nextEntityId++,
    type,
    laneX,
    laneY,
    x: HORIZON_X + laneX * 0.24,
    y: HORIZON_Y + laneY * 0.24,
    z: zStart,
    vz: (extra.vzMul || 1) * speedBase * speedMul,
    phase: extra.phase !== undefined ? extra.phase : Math.random() * Math.PI * 2,
    hp,
    maxHp: hp,
    radius: type === 'cauldron' ? 36 : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 30 : 32),
    fireballTimer: type === 'cauldron' ? (extra.fireDelay || (2.4 + Math.random() * 1.0)) : 99,
    hitFlash: 0,
    sliceCooldown: 0,
  };
}

function spawnBoss() {
  const nodes = [
    { ang: -Math.PI * 0.5, alive: true, r: 20, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 2) / 3, alive: true, r: 20, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 4) / 3, alive: true, r: 20, cd: 0 },
  ];
  enemies.push({
    id: nextEntityId++,
    type: 'boss',
    laneX: 0,
    laneY: -22,
    x: HORIZON_X,
    y: HORIZON_Y,
    z: 0.18,
    targetZ: 0.62,
    vz: 0.16,
    phase: 0,
    hp: 8,
    maxHp: 8,
    radius: 58,
    nodes,
    fireballTimer: 2.8,
    hitFlash: 0,
    stunTimer: 0,
  });
  showCutIn('太古魔尊降世！', '天劫', true, '#C77DFF', 1.25);
  showToast('御剑穿斩三枚「劫」眼，或展掌「莲盾」弹反魔弹重创魔尊！', 3000);
}

function spawnFormation(name, speedMul) {
  if (enemies.length >= 12) return;
  switch (name) {
    case 'crow_stream': {
      const flip = Math.random() > 0.5 ? 1 : -1;
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) / 2;
        enemies.push(createEnemyEntity('crow', flip * u * 160, -76 + Math.abs(u) * 140, speedMul, 0.20 + i * 0.03, { phase: i * 0.7 }));
      }
      break;
    }
    case 'crow_spiral': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        enemies.push(createEnemyEntity('crow', Math.cos(a) * 125, Math.sin(a) * 85 - 10, speedMul, 0.16 + i * 0.02));
      }
      enemies.push(createEnemyEntity('fox', 0, -10, speedMul, 0.20));
      break;
    }
    case 'fox_thunder': {
      enemies.push(createEnemyEntity('thunder', 0, -10, speedMul, 0.18));
      enemies.push(createEnemyEntity('fox', -118, -56, speedMul, 0.15));
      enemies.push(createEnemyEntity('fox', 118, -56, speedMul, 0.15));
      enemies.push(createEnemyEntity('crow', -80, 74, speedMul, 0.14));
      enemies.push(createEnemyEntity('crow', 80, 74, speedMul, 0.14));
      break;
    }
    case 'lotus_wing': {
      enemies.push(createEnemyEntity('lotus', 0, 12, speedMul, 0.16));
      enemies.push(createEnemyEntity('crow', -126, -68, speedMul, 0.16));
      enemies.push(createEnemyEntity('crow', 126, -68, speedMul, 0.16));
      enemies.push(createEnemyEntity('fox', -96, 78, speedMul, 0.14));
      enemies.push(createEnemyEntity('crow', 96, 78, speedMul, 0.14));
      break;
    }
    case 'twin_cauldrons': {
      enemies.push(createEnemyEntity('cauldron', -106, -30, speedMul, 0.16, { fireDelay: 2.2 }));
      enemies.push(createEnemyEntity('cauldron', 106, -30, speedMul, 0.16, { fireDelay: 3.0 }));
      enemies.push(createEnemyEntity('crow', -48, -94, speedMul, 0.14));
      enemies.push(createEnemyEntity('crow', 48, -94, speedMul, 0.14));
      enemies.push(createEnemyEntity('frost', 0, 62, speedMul, 0.15));
      break;
    }
    case 'fox_cauldron_frost': {
      enemies.push(createEnemyEntity('cauldron', 0, -64, speedMul, 0.16, { fireDelay: 2.4 }));
      enemies.push(createEnemyEntity('fox', -120, 26, speedMul, 0.14));
      enemies.push(createEnemyEntity('fox', 120, 26, speedMul, 0.14));
      enemies.push(createEnemyEntity('frost', 0, 88, speedMul, 0.14));
      break;
    }
    case 'crow_cauldron_thunder': {
      enemies.push(createEnemyEntity('cauldron', -112, 34, speedMul, 0.16, { fireDelay: 2.5 }));
      enemies.push(createEnemyEntity('cauldron', 112, 34, speedMul, 0.16, { fireDelay: 3.2 }));
      enemies.push(createEnemyEntity('thunder', 0, -45, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', -60, -88, speedMul, 0.14));
      enemies.push(createEnemyEntity('crow', 60, -88, speedMul, 0.14));
      break;
    }
    case 'lotus_swarm': {
      enemies.push(createEnemyEntity('lotus', -112, -38, speedMul, 0.18));
      for (let i = 0; i < 4; i++) {
        enemies.push(createEnemyEntity('crow', -46 + i * 58, -82 + (i % 2) * 102, speedMul, 0.14 + i * 0.02));
      }
      enemies.push(createEnemyEntity('fox', 90, 74, speedMul, 0.15));
      break;
    }
    case 'boss_escort_a': {
      enemies.push(createEnemyEntity('crow', -126, 68, speedMul, 0.16));
      enemies.push(createEnemyEntity('crow', 126, 68, speedMul, 0.16));
      if (!enemies.some((e) => e.type === 'thunder' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('thunder', (Math.random() > 0.5 ? 1 : -1) * 102, -78, speedMul, 0.15));
      }
      break;
    }
    case 'boss_escort_b': {
      enemies.push(createEnemyEntity('fox', -122, 48, speedMul, 0.16));
      enemies.push(createEnemyEntity('fox', 122, 48, speedMul, 0.16));
      if (!enemies.some((e) => e.type === 'frost' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('lotus', 0, 96, speedMul, 0.15));
      }
      break;
    }
    default: {
      enemies.push(createEnemyEntity('crow', (Math.random() - 0.5) * 240, -60 + Math.random() * 140, speedMul));
    }
  }
}

function spawnFireball(fromX, fromY, fromBoss = false, speedMul = 1.0) {
  fireballs.push({
    id: nextEntityId++,
    x: fromX,
    y: fromY,
    sx: fromX,
    sy: fromY,
    tx: DESIGN_W * 0.5 + (Math.random() - 0.5) * 130,
    ty: DESIGN_H * 0.58,
    z: 0.25,
    vz: (fromBoss ? 0.36 : 0.31) * speedMul,
    reflected: false,
    fromBoss,
    radius: 22,
    phase: 0,
  });
}

function triggerLightningChain(originX, originY) {
  audio.playThunderChain();
  flashColor = '#D6A4FF';
  flashAlpha = 0.30;
  shakeTime = 0.26;
  shakeAmp = 8;
  hitstopTime = 0.045;
  showCutIn('九霄神雷！', '雷诀', true, '#C77DFF', 1.0);
  spawnImpact(originX, originY, { kind: 'gold', scale: 1.4, maxR: 92 });

  const snapshot = enemies.slice();
  let prevX = originX;
  let prevY = originY;
  let cleared = 0;
  for (let i = snapshot.length - 1; i >= 0; i--) {
    const e = snapshot[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'lotus' || e.type === 'thunder' || e.type === 'frost') continue;
    spawnLightningBolt(prevX, prevY, e.x, e.y);
    spawnImpact(e.x, e.y, { kind: 'gold', scale: 0.95, maxR: 54, angle: Math.atan2(e.y - prevY, e.x - prevX) });
    prevX = e.x;
    prevY = e.y;
    if (e.type === 'boss') {
      const aliveNode = e.nodes.find((n) => n.alive);
      if (aliveNode) {
        aliveNode.alive = false;
        damageBoss(e, 1, '神雷碎劫眼 +280', 280);
      } else {
        damageBoss(e, 1, '九霄雷创 +280', 280);
      }
      cleared += 1;
    } else {
      const curIdx = enemies.indexOf(e);
      if (curIdx !== -1) enemies.splice(curIdx, 1);
      burstCelestialFX(e.x, e.y, '#C77DFF', 16);
      kills += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      addArrayExp(1);
      score += 160;
      cleared += 1;
    }
  }
  ultCharge = Math.min(100, ultCharge + 18);
  spawnFloater(originX, originY - 26, `神雷诛魔 x${Math.max(1, cleared)}`, '#FFF0B8');
  syncHUD();
}

function triggerFrostSlow(x, y) {
  audio.playFrostSlow();
  slowMoTimer = 4.6;
  flashColor = '#9BF9F0';
  flashAlpha = 0.22;
  showCutIn('玄冰剑境！', '霜诀', false, '#5EF0DA', 0.95);
  frostMandalas.push({ x, y, life: 0.88, maxLife: 0.88 });
  if (frostMandalas.length > 4) frostMandalas.shift();
  spawnImpact(x, y, { kind: 'cyan', scale: 1.35, maxR: 92 });
  burstCelestialFX(x, y, '#7BF7EC', 20);
  spawnFloater(x, y - 24, '玄冰缓时 4.6s', '#9BF9F0');
  ultCharge = Math.min(100, ultCharge + 14);
  syncHUD();
}

function triggerLotusBlessing(x, y) {
  audio.playArrayLevelUp();
  burstCelestialFX(x, y, '#7BF7EC', 22);
  spawnImpact(x, y, { kind: 'cyan', scale: 1.25, maxR: 78 });
  if (hearts < MAX_HEARTS) {
    hearts += 1;
    spawnFloater(x, y - 24, '仙莲护道 · 灵心 +1', '#7BF7EC');
  } else {
    addArrayExp(3);
    score += 180;
    spawnFloater(x, y - 24, '仙莲增阵 +180', '#FFF0B8');
  }
  ultCharge = Math.min(100, ultCharge + 15);
  syncHUD();
}

function damageBoss(boss, amount, label, pts) {
  boss.hp = Math.max(0, boss.hp - amount);
  boss.hitFlash = 0.22;
  boss.stunTimer = 0.42;
  shakeTime = 0.24;
  shakeAmp = 7.5;
  hitstopTime = 0.045;
  score += pts;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  ultCharge = Math.min(100, ultCharge + 14);
  spawnFloater(boss.x, boss.y - 46, label, '#FFF0B8');
  spawnImpact(boss.x, boss.y, { kind: 'gold', scale: 1.45, maxR: 88, angle: -0.6 });
  burstCelestialFX(boss.x, boss.y, '#C77DFF', 24);

  if (boss.hp <= 0) {
    const idx = enemies.indexOf(boss);
    if (idx !== -1) enemies.splice(idx, 1);
    kills += 1;
    score += 900;
    flashColor = '#FFF0B8';
    flashAlpha = 0.42;
    showCutIn('魔尊伏诛！', '飞升', true, '#E6BE68', 1.35);
    audio.playUltimate();
    burstCelestialFX(boss.x, boss.y, '#FFF0B8', 42);
    syncHUD();
    window.setTimeout(() => {
      if (mode === 'playing') finishGame(true);
    }, 950);
    return;
  }

  const anyAlive = boss.nodes.some((n) => n.alive);
  if (!anyAlive) {
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    showToast('太古魔尊重聚三枚「劫」眼，再破一轮！', 2200);
  }
  syncHUD();
}

function reflectFireball(fb) {
  if (fb.reflected) return;
  fb.reflected = true;
  fb.vz = -0.95;
  audio.playLotusShield();
  hitstopTime = 0.04;
  shakeTime = 0.18;
  shakeAmp = 6;
  flashColor = '#7BF7EC';
  flashAlpha = 0.2;
  showCutIn('青莲弹反！', '剑盾', false, '#5EF0DA', 0.88);
  spawnImpact(fb.x, fb.y, { kind: 'cyan', scale: 1.35, maxR: 82 });
  spawnFloater(fb.x, fb.y - 26, '魔弹逆返 +200', '#7BF7EC');
  burstCelestialFX(fb.x, fb.y, '#5EF0DA', 16);
  score += 200;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  ultCharge = Math.min(100, ultCharge + 18);
  advanceGuide(2);
  syncHUD();
}

function hitEnemy(e, hitAngle, damage = 1, bonusGold = false, fromBurst = false) {
  const idx = enemies.indexOf(e);
  if (idx === -1) return;

  if (e.type === 'lotus') {
    enemies.splice(idx, 1);
    triggerLotusBlessing(e.x, e.y);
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
  e.sliceCooldown = 0.30;

  if (e.hp > 0) {
    audio.playArmorCrack();
    shakeTime = 0.09;
    shakeAmp = 3.2;
    spawnImpact(e.x, e.y, { kind: 'crimson', scale: 0.78, maxR: 44, angle: hitAngle });
    spawnFloater(e.x, e.y - 24, '护盾破损！捏指青莲秒杀', '#E6BE68');
    burstCelestialFX(e.x, e.y, '#C77DFF', 10);
    return;
  }

  enemies.splice(idx, 1);
  kills += 1;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  addArrayExp(1);

  const basePts = e.type === 'fox' ? 160 : (e.type === 'cauldron' ? 240 : 110);
  const sealMul = bonusGold ? 1.35 : 1.0;
  const burstMul = fromBurst ? 1.25 : 1.0;
  const comboMul = 1 + Math.min(1.8, (combo - 1) * 0.10);
  const gained = Math.round(basePts * sealMul * burstMul * comboMul);
  score += gained;
  ultCharge = Math.min(100, ultCharge + (e.type === 'cauldron' ? 15 : 8));

  audio.playSwordSlice(combo);
  if (fromBurst || e.type === 'cauldron') hitstopTime = Math.max(hitstopTime, 0.025);
  shakeTime = 0.1;
  shakeAmp = e.type === 'cauldron' ? 5.2 : 2.8;
  spawnImpact(e.x, e.y, {
    kind: bonusGold || fromBurst ? 'gold' : 'cyan',
    angle: hitAngle,
    scale: e.type === 'cauldron' ? 1.3 : 0.96,
    maxR: fromBurst ? 70 : 54,
  });
  burstCelestialFX(e.x, e.y, e.type === 'fox' ? '#C77DFF' : (e.type === 'cauldron' ? '#FFF0B8' : '#FF5C6C'), 16);
  spawnFloater(e.x, e.y - 22, `+${gained}`, bonusGold || fromBurst ? '#FFF0B8' : '#9BF9F0');
  if (!guideState.done && guideState.step === 0) {
    guideState.sliceCount += 1;
    if (guideState.sliceCount >= 2) advanceGuide(0);
  }
  syncHUD();
}

// 法诀二：「青莲破云」（聚剑穿云爆发，重甲鬼鼎一击粉碎，劫眼瞬间点破！）
function triggerLotusBurst(tx, ty, isGold = false) {
  if (mode !== 'playing') return;
  if (lotusCd > 0) return;

  lotusCd = 0.95;
  audio.playLotusBurst();
  const count = getActiveSwordCount();
  const radius = 104 + count * 9;
  const golden = isGold || aim.swordSealBonus || count >= 5;

  lotusWaves.push({ x: tx, y: ty, maxR: radius, golden, life: 0.46, maxLife: 0.46 });
  if (lotusWaves.length > 6) lotusWaves.shift();
  flashColor = golden ? '#FFF0B8' : '#7BF7EC';
  flashAlpha = 0.16;
  shakeTime = 0.16;
  shakeAmp = 5.5;

  // 所有飞剑瞬时朝爆发点冲刺聚拢，视觉爆发感拉满！
  for (let i = 0; i < count; i++) {
    const sw = spiritSwords[i];
    const ang = Math.atan2(ty - sw.y, tx - sw.x);
    sw.vx += Math.cos(ang) * 420;
    sw.vy += Math.sin(ang) * 420;
  }

  // 弹反范围内的魔弹
  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    const fb = fbSnap[i];
    if (fb && !fb.reflected && Math.hypot(fb.x - tx, fb.y - ty) <= radius + 16) {
      reflectFireball(fb);
    }
  }

  // 轰杀范围内妖邪与 Boss 劫眼（2 点破甲伤害！）
  let hits = 0;
  const enemySnap = enemies.slice();
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) {
        if (!e.nodes[n].alive) continue;
        const pos = getBossNodePos(e, n);
        if (Math.hypot(pos.x - tx, pos.y - ty) <= radius + pos.r) {
          e.nodes[n].alive = false;
          damageBoss(e, 1, '青莲碎劫眼 +260', 260);
          hits += 1;
        }
      }
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    if (Math.hypot(e.x - tx, e.y - ty) <= radius + e.radius * scale * 0.7) {
      hitEnemy(e, Math.atan2(e.y - ty, e.x - tx), 2, golden, true);
      hits += 1;
    }
  }

  if (hits >= 3) {
    showCutIn(`青莲破云 x${hits}！`, '青莲', golden, '#5EF0DA', 0.9);
  }
  advanceGuide(1);
  syncHUD();
}

// 法诀三：「青莲剑盾」（展掌撑开十二瓣光莲，全屏/近身魔弹统统弹反！）
function triggerLotusShield(sx, sy, fullScreenDeflect = true) {
  if (mode !== 'playing') return;
  if (shieldCd > 0) return;

  shieldCd = 1.25;
  lotusShield.timer = 0.78;
  lotusShield.x = sx;
  lotusShield.y = sy;
  audio.playLotusShield();

  let deflected = 0;
  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    const fb = fbSnap[i];
    if (!fb || fb.reflected) continue;
    if (fullScreenDeflect || Math.hypot(fb.x - sx, fb.y - sy) <= 155) {
      reflectFireball(fb);
      deflected += 1;
    }
  }
  if (deflected === 0) {
    spawnFloater(sx, Math.max(140, sy - 42), '青莲剑盾护体', '#7BF7EC');
  }
  advanceGuide(2);
  syncHUD();
}

// 未满灵气握拳：剑阵归心震荡
function triggerFistGather(fx, fy) {
  if (mode !== 'playing') return;
  audio.playLotusBurst();
  spawnImpact(fx, fy, { kind: 'cyan', scale: 1.3, maxR: 86 });
  const count = getActiveSwordCount();
  for (let i = 0; i < count; i++) {
    const sw = spiritSwords[i];
    const a = (i * Math.PI * 2) / count;
    sw.x = fx + Math.cos(a) * 44;
    sw.y = fy + Math.sin(a) * 44;
    sw.vx = Math.cos(a + Math.PI * 0.5) * 320;
    sw.vy = Math.sin(a + Math.PI * 0.5) * 320;
  }
  spawnFloater(fx, Math.max(140, fy - 34), '剑阵归心', '#7BF7EC');
}

// 法诀四：「万剑归宗」（天降二十二道青金星河剑雨！）
function triggerUltimate() {
  if (mode !== 'playing' || ultCharge < 100) return;
  ultCharge = 0;
  audio.playUltimate();
  flashColor = '#BDFCF6';
  flashAlpha = 0.42;
  shakeTime = 0.36;
  shakeAmp = 10;
  hitstopTime = 0.05;
  showCutIn('万剑归宗！', '奥义', true, '#E6BE68', 1.3);

  for (let k = 0; k < 22; k++) {
    const sx = 16 + (k / 21) * (DESIGN_W - 32);
    const sy = 96 + (k % 4) * 26;
    const ex = sx + (k % 2 === 0 ? 48 : -48);
    const ey = 540 + (k % 3) * 55;
    rainBolts.push({ x0: sx, y0: sy, x1: ex, y1: ey, t: -k * 0.025, dur: 0.30, golden: k % 2 === 0 });
  }

  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    if (fbSnap[i] && !fbSnap[i].reflected) reflectFireball(fbSnap[i]);
  }

  const enemySnap = enemies.slice();
  let swept = 0;
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'lotus') continue;
    spawnImpact(e.x, e.y, { kind: 'gold', scale: 1.2, maxR: 72, angle: -0.7 });
    if (e.type === 'boss') {
      for (let n = 0; n < e.nodes.length; n++) e.nodes[n].alive = false;
      damageBoss(e, 2, '万剑镇魔 +460', 460);
      swept += 1;
    } else {
      const curIdx = enemies.indexOf(e);
      if (curIdx !== -1) enemies.splice(curIdx, 1);
      burstCelestialFX(e.x, e.y, '#FFF0B8', 18);
      kills += 1;
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      addArrayExp(1);
      score += 150;
      swept += 1;
    }
  }

  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.44, `万剑伏魔 x${Math.max(1, swept)}`, '#FFF0B8');
  advanceGuide(3);
  syncHUD();
}

function loseHeart(reason) {
  hearts = Math.max(0, hearts - 1);
  combo = 0;
  addArrayExp(-4);
  shakeTime = 0.26;
  shakeAmp = 8.5;
  flashColor = '#FF5C6C';
  flashAlpha = 0.26;
  audio.playDamage();
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.55, reason, '#FF8EA0');
  syncHUD();
  if (hearts <= 0) {
    finishGame(false);
  }
}

// 触控与鼠标交互（滑屏实时御剑游龙，轻点即发「青莲破云」，点魔弹瞬弹反！）
let activePointerId = null;
let pointerDownPos = null;
let pointerDownTime = 0;
let pointerMovedDist = 0;

function clampAim(x, y) {
  return {
    x: Math.max(30, Math.min(DESIGN_W - 30, x)),
    y: Math.max(118, Math.min(DESIGN_H - 208, y)),
  };
}

function onPointerDown(ev) {
  if (mode !== 'playing') return;
  if (ev.target !== canvas) return;
  lifecycle.wake();
  audio.unlock();
  if (activePointerId !== null) return;

  activePointerId = ev.pointerId;
  const raw = scaler.clientToLogical(ev.clientX, ev.clientY);
  const p = clampAim(raw.x, raw.y);
  aim.inputMode = 'touch';
  aim.tx = p.x;
  aim.ty = p.y;
  pointerDownPos = p;
  pointerDownTime = performance.now();
  pointerMovedDist = 0;

  // 若直接点到飞来的魔煞火球，立即绽放青莲盾弹反！
  for (let i = 0; i < fireballs.length; i++) {
    const fb = fireballs[i];
    if (!fb.reflected && Math.hypot(raw.x - fb.x, raw.y - fb.y) <= 58) {
      reflectFireball(fb);
      return;
    }
  }
}

function onPointerMove(ev) {
  if (mode !== 'playing') return;
  if (ev.pointerType === 'mouse' && activePointerId === null) {
    // 移至底部/顶部 HUD 按钮时不把飞剑与剑盾拖离战区！
    if (ev.target !== canvas) return;
    const raw = scaler.clientToLogical(ev.clientX, ev.clientY);
    const p = clampAim(raw.x, raw.y);
    aim.inputMode = 'touch';
    aim.tx = p.x;
    aim.ty = p.y;
    return;
  }
  if (activePointerId !== ev.pointerId) return;
  const raw = scaler.clientToLogical(ev.clientX, ev.clientY);
  const p = clampAim(raw.x, raw.y);
  pointerMovedDist += Math.hypot(p.x - aim.tx, p.y - aim.ty);
  aim.tx = p.x;
  aim.ty = p.y;
}

function onPointerUp(ev) {
  if (activePointerId !== ev.pointerId) return;
  activePointerId = null;
  if (mode !== 'playing' || !pointerDownPos) {
    pointerDownPos = null;
    return;
  }
  const endPos = scaler.clientToLogical(ev.clientX, ev.clientY);
  const dtMs = performance.now() - pointerDownTime;
  // 轻点（未大范围拖拽）直接催发「青莲破云」破甲穿云！
  if (pointerMovedDist < 28 && dtMs < 320) {
    triggerLotusBurst(endPos.x, endPos.y, false);
  }
  pointerDownPos = null;
}

canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', () => {
  activePointerId = null;
  pointerDownPos = null;
});

// 桌面快捷键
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
    triggerLotusBurst(aim.x, aim.y, false);
  } else if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') {
    audio.unlock();
    triggerLotusShield(aim.x, aim.y, true);
  } else if (ev.code === 'KeyE' || ev.code === 'KeyQ') {
    audio.unlock();
    triggerUltimate();
  }
});

// 按钮绑定
btnStartTouch.addEventListener('click', () => startPlay(false));
btnStartGesture.addEventListener('click', () => startPlay(true));
btnLotus.addEventListener('click', () => { audio.unlock(); triggerLotusBurst(aim.x, aim.y, false); });
btnShield.addEventListener('click', () => { audio.unlock(); triggerLotusShield(aim.x, aim.y, true); });
btnUlt.addEventListener('click', () => { audio.unlock(); triggerUltimate(); });
btnPause.addEventListener('click', () => openPause());
btnResume.addEventListener('click', () => closePause());
btnRestartPause.addEventListener('click', () => startPlay(false));
btnContinueEndless.addEventListener('click', () => continueEndless());
btnReplay.addEventListener('click', () => startPlay(false));
btnBackTitle.addEventListener('click', () => backToTitle());
btnSkipGuide.addEventListener('click', () => {
  guideState.done = true;
  syncHUD(true);
});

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

// 游龙飞剑实时物理巡航与穿刺碰撞
function updateSpiritSwords(dt) {
  const activeCount = getActiveSwordCount();
  for (let i = 0; i < activeCount; i++) {
    const sw = spiritSwords[i];
    let goalX = aim.x;
    let goalY = aim.y;

    if (i > 0) {
      // 僚剑环绕灵指针星优雅游曳，遇到 96px 内敌妖自动变轨俯冲补刀！
      const ang = elapsedTime * (2.6 + (i % 2) * 0.45) + sw.orbitPhase;
      const r = 34 + (i % 3) * 14;
      goalX = aim.x + Math.cos(ang) * r;
      goalY = aim.y + Math.sin(ang) * r;

      let bestDist = 104;
      for (let k = 0; k < enemies.length; k++) {
        const e = enemies[k];
        if (e.type === 'boss') continue;
        const d = Math.hypot(e.x - aim.x, e.y - aim.y);
        if (d < bestDist && e.sliceCooldown <= 0) {
          bestDist = d;
          goalX = e.x;
          goalY = e.y;
        }
      }
    }

    const stiffness = i === 0 ? 115 : 78;
    const damping = i === 0 ? 12.5 : 10.2;
    const ax = (goalX - sw.x) * stiffness - sw.vx * damping;
    const ay = (goalY - sw.y) * stiffness - sw.vy * damping;
    sw.vx += ax * dt;
    sw.vy += ay * dt;
    const spd = Math.hypot(sw.vx, sw.vy);
    const maxSpd = i === 0 ? 1280 : 1080;
    if (spd > maxSpd) {
      sw.vx = (sw.vx / spd) * maxSpd;
      sw.vy = (sw.vy / spd) * maxSpd;
    }
    sw.x += sw.vx * dt;
    sw.y += sw.vy * dt;

    if (spd > 32) {
      sw.angle = Math.atan2(sw.vy, sw.vx);
      if (i === 0 && spd > 560) audio.playSwordGlide(spd / maxSpd);
    }

    sw.trail.push({ x: sw.x, y: sw.y });
    const maxTrail = i === 0 ? 14 : 10;
    if (sw.trail.length > maxTrail) sw.trail.shift();

    // 流金火星尾尘
    if (spd > 280 && Math.random() < (i === 0 ? 0.45 : 0.2)) {
      spawnParticle(sw.x, sw.y, -sw.vx * 0.1 + (Math.random() - 0.5) * 30, -sw.vy * 0.1 + (Math.random() - 0.5) * 30, 2.2, aim.swordSealBonus || activeCount >= 5 ? '#FFF0B8' : '#5EF0DA', 'star', 0.26);
    }

    // 实时穿斩碰撞检测（快照遍历安全防崩溃！）
    const enemySnap = enemies.slice();
    for (let k = enemySnap.length - 1; k >= 0; k--) {
      const e = enemySnap[k];
      if (!e || enemies.indexOf(e) === -1) continue;
      if (e.type === 'boss') {
        for (let n = 0; n < e.nodes.length; n++) {
          const node = e.nodes[n];
          if (!node.alive || node.cd > 0) continue;
          const pos = getBossNodePos(e, n);
          if (Math.hypot(sw.x - pos.x, sw.y - pos.y) <= pos.r + 24) {
            node.alive = false;
            node.cd = 0.35;
            audio.playSwordSlice(combo + 2);
            damageBoss(e, 1, '御龙碎劫眼 +240', 240);
          }
        }
        continue;
      }
      if (e.sliceCooldown > 0) continue;
      const scale = 0.48 + e.z * 0.78;
      const hitR = e.radius * scale * 1.05 + (i === 0 ? 22 : 17);
      if (Math.hypot(sw.x - e.x, sw.y - e.y) <= hitR) {
        hitEnemy(e, sw.angle, 1, aim.swordSealBonus || activeCount >= 5, false);
      }
    }
  }
}

// 主更新循环
function update(dt, nowMs) {
  elapsedTime += dt;

  for (let i = 0; i < spiritMotes.length; i++) {
    const m = spiritMotes[i];
    m.y -= m.vy * dt;
    m.x += Math.sin(elapsedTime * 1.1 + m.phase) * 9 * dt;
    if (m.y < -12) {
      m.y = DESIGN_H + 12;
      m.x = (m.x + 113) % DESIGN_W;
    }
  }

  if (mode !== 'playing') return;

  const act = ACTS[Math.min(actIdx, ACTS.length - 1)];
  const targetStorm = act.storm ? 1 : 0;
  stormBlend += (targetStorm - stormBlend) * Math.min(1, dt * 1.2);

  gesture.update(nowMs, ultCharge >= 100);

  const p = clampAim(aim.tx, aim.ty);
  aim.tx = p.x;
  aim.ty = p.y;
  const lerpK = Math.min(1, dt * 24);
  aim.x += (aim.tx - aim.x) * lerpK;
  aim.y += (aim.ty - aim.y) * lerpK;

  if (lotusCd > 0) lotusCd = Math.max(0, lotusCd - dt);
  if (shieldCd > 0) shieldCd = Math.max(0, shieldCd - dt);
  if (lotusShield.timer > 0) {
    lotusShield.timer = Math.max(0, lotusShield.timer - dt);
    lotusShield.x = aim.x;
    lotusShield.y = aim.y;
    // 莲盾持续期间自动弹反一切靠近魔弹！
    for (let i = 0; i < fireballs.length; i++) {
      const fb = fireballs[i];
      if (!fb.reflected && Math.hypot(fb.x - lotusShield.x, fb.y - lotusShield.y) <= 102) {
        reflectFireball(fb);
      }
    }
  }

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.6);
  if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - dt);
  if (cutInBanner.active) {
    cutInBanner.timer -= dt;
    if (cutInBanner.timer <= 0) cutInBanner.active = false;
  }

  // 非阻塞换境飘带淡出（零停顿！）
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) {
      bannerTimer = 0;
      actBanner.classList.add('hidden');
    }
  }

  if (hitstopTime > 0) {
    hitstopTime = Math.max(0, hitstopTime - dt);
    return;
  }

  // 驱动实时御剑游龙群
  updateSpiritSwords(dt);

  // 境次推进
  actTimer += dt;
  if (actIdx < 2 && actTimer >= act.duration) {
    actIdx += 1;
    actTimer = 0;
    formationIdx = 0;
    const nextAct = ACTS[actIdx];
    audio.setNightMode(!!nextAct.storm);
    showActBanner(nextAct, 2.2);
    if (nextAct.hasBoss && !bossSpawnedInAct) {
      bossSpawnedInAct = true;
      spawnBoss();
    }
  }
  syncHUD();

  // 指引第 3 步：若当前没有在飞魔弹，温和生成 1 枚演示魔煞火球供玩家练习弹反！
  if (!guideState.done && guideState.step === 2) {
    const hasOrb = fireballs.some((f) => !f.reflected);
    if (!hasOrb) {
      guideState.orbPromptTimer -= dt;
      if (guideState.orbPromptTimer <= 0) {
        guideState.orbPromptTimer = 3.2;
        spawnFireball(DESIGN_W * 0.5, HORIZON_Y - 12, false, 0.72);
      }
    }
  }

  const worldDt = dt * (slowMoTimer > 0 ? 0.36 : 1.0);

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
    e.phase += worldDt * (e.type === 'fox' ? 5.0 : 3.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.sliceCooldown > 0) e.sliceCooldown = Math.max(0, e.sliceCooldown - dt);

    if (e.type === 'boss') {
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.z < e.targetZ) e.z = Math.min(e.targetZ, e.z + e.vz * worldDt);
      e.x = HORIZON_X + Math.sin(elapsedTime * 0.72) * 56;
      e.y = HORIZON_Y - 12 + Math.cos(elapsedTime * 1.12) * 24;
      for (let n = 0; n < e.nodes.length; n++) {
        e.nodes[n].ang += worldDt * (e.stunTimer > 0 ? 0.32 : 1.08);
        if (e.nodes[n].cd > 0) e.nodes[n].cd = Math.max(0, e.nodes[n].cd - dt);
      }
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0) {
        e.fireballTimer = 3.0;
        spawnFireball(e.x, e.y + 18, true);
      }
      continue;
    }

    e.z += e.vz * worldDt;
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.4) * 44 : Math.sin(e.phase) * 14;
    const persp = 0.24 + e.z * 0.86;
    e.x = Math.max(44, Math.min(DESIGN_W - 44, HORIZON_X + e.laneX * persp + sway * e.z));
    e.y = Math.max(138, Math.min(DESIGN_H - 210, HORIZON_Y + e.laneY * persp + Math.cos(e.phase) * 8));

    if (e.type === 'cauldron' && e.z > 0.3 && e.z < 0.86) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 3.4;
        spawnFireball(e.x, e.y, false);
      }
    }

    if (e.z >= 1.0) {
      const type = e.type;
      enemies.splice(i, 1);
      if (type !== 'lotus' && type !== 'thunder' && type !== 'frost') {
        loseHeart('魔煞突破剑阵，失一灵心！');
        if (mode !== 'playing') break;
      }
    }
  }

  // 更新魔弹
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
          damageBoss(boss, 2, '莲盾反魔重创 +400！', 400);
        } else {
          burstCelestialFX(fb.x, fb.y, '#5EF0DA', 16);
        }
      }
    } else {
      const prog = Math.max(0, Math.min(1, (fb.z - 0.25) / 0.75));
      fb.x = fb.sx + (fb.tx - fb.sx) * prog;
      fb.y = fb.sy + (fb.ty - fb.sy) * prog;
      if (fb.z >= 1.0) {
        fireballs.splice(i, 1);
        loseHeart('遭魔煞火球击中！');
        if (mode !== 'playing') break;
      }
    }
  }

  // 特效生命周期
  for (let i = rainBolts.length - 1; i >= 0; i--) {
    rainBolts[i].t += dt / rainBolts[i].dur;
    if (rainBolts[i].t >= 1) rainBolts.splice(i, 1);
  }
  for (let i = lotusWaves.length - 1; i >= 0; i--) {
    lotusWaves[i].life -= dt;
    if (lotusWaves[i].life <= 0) lotusWaves.splice(i, 1);
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    shockwaves[i].life -= dt;
    if (shockwaves[i].life <= 0) shockwaves.splice(i, 1);
  }
  for (let i = frostMandalas.length - 1; i >= 0; i--) {
    frostMandalas[i].life -= dt;
    if (frostMandalas[i].life <= 0) frostMandalas.splice(i, 1);
  }
  for (let i = lightningArcs.length - 1; i >= 0; i--) {
    lightningArcs[i].life -= dt;
    if (lightningArcs[i].life <= 0) lightningArcs.splice(i, 1);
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
    p.vy += 120 * dt;
    p.rot += p.vrot * dt;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }
}

// 主渲染循环
function render() {
  const ctx = scaler.ctx;

  // 1. 全屏预烘焙厚涂九霄青冥云海 / 紫霄天劫底图 + 轻量流动仙雾
  scaler.beginFullBleed();
  drawPaintedBackdrop(ctx, scaler.view.cssW, scaler.view.cssH, assets, stormBlend, elapsedTime, scaler.view.dpr);

  if (slowMoTimer > 0) {
    ctx.fillStyle = `rgba(94, 240, 218, ${Math.min(0.16, slowMoTimer * 0.04)})`;
    ctx.fillRect(0, 0, scaler.view.cssW, scaler.view.cssH);
  }

  // 2. 严格等比逻辑舞台
  scaler.beginLogical();
  ctx.save();
  if (shakeTime > 0) {
    ctx.translate((Math.random() - 0.5) * shakeAmp * 2, (Math.random() - 0.5) * shakeAmp * 2);
  }

  // 上升星光仙气微尘
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < spiritMotes.length; i++) {
    const m = spiritMotes[i];
    ctx.fillStyle = m.gold ? 'rgba(255, 240, 184, 0.52)' : 'rgba(94, 240, 218, 0.45)';
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (mode === 'title') {
    // 首屏：青玉周天星盘 + 七柄厚涂仙剑环绕游弋
    drawTitleStarCompass(ctx, DESIGN_W * 0.5, 336, elapsedTime, glowCyan, glowGold, assets);
    ctx.restore();
    return;
  }

  // 3. 玄冰法阵 & 青莲破云光莲波
  for (let i = 0; i < frostMandalas.length; i++) {
    drawFrostMandala(ctx, frostMandalas[i], glowCyan);
  }
  for (let i = 0; i < lotusWaves.length; i++) {
    drawLotusBurstWave(ctx, lotusWaves[i], glowCyan, glowGold);
  }

  // 4. 景深排序绘制 AAA 厚涂妖邪与仙缘奇物
  const sorted = enemies.slice().sort((a, b) => a.z - b.z);
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const scale = 0.48 + e.z * 0.78;
    if (e.type === 'boss') {
      drawSwordDemonBoss(ctx, e, glowGold, glowViolet, glowCrimson, assets);
    } else if (e.type === 'crow') {
      drawDemonCrow(ctx, e.x, e.y, scale, e.phase, e.hitFlash, glowCrimson, assets);
    } else if (e.type === 'fox') {
      drawSpiritFox(ctx, e.x, e.y, scale, e.phase, e.hitFlash, glowViolet, assets);
    } else if (e.type === 'cauldron') {
      const chargeRatio = e.fireballTimer < 1.1 ? (1 - e.fireballTimer / 1.1) : 0;
      drawDemonCauldron(ctx, e.x, e.y, scale, e.phase, e.hp, e.hitFlash, chargeRatio, glowViolet, glowCrimson, assets);
    } else if (e.type === 'thunder') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'thunder', glowGold);
    } else if (e.type === 'frost') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'frost', glowCyan);
    } else if (e.type === 'lotus') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'lotus', glowCyan);
    }
  }

  // 5. 魔煞火球 / 弹反仙珠
  for (let i = 0; i < fireballs.length; i++) {
    drawCelestialOrb(ctx, fireballs[i], glowCyan, glowCrimson);
  }

  // 6. 九霄紫金天雷分叉电弧 & 星芒冲击波
  for (let i = 0; i < lightningArcs.length; i++) {
    drawForkedLightning(ctx, lightningArcs[i], glowGold, glowViolet);
  }
  for (let i = 0; i < shockwaves.length; i++) {
    drawImpactStar(ctx, shockwaves[i], glowCyan, glowGold, glowCrimson);
  }

  // 7. 万剑归宗天降剑雨
  for (let i = 0; i < rainBolts.length; i++) {
    const b = rainBolts[i];
    if (b.t < 0) continue;
    const u = Math.min(1, b.t);
    const tailU = Math.max(0, u - 0.55);
    const tx0 = b.x0 + (b.x1 - b.x0) * tailU;
    const ty0 = b.y0 + (b.y1 - b.y0) * tailU;
    const cx = b.x0 + (b.x1 - b.x0) * u;
    const cy = b.y0 + (b.y1 - b.y0) * u;
    const ang = Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
    drawTaperedRibbon(
      ctx,
      [{ x: tx0, y: ty0 }, { x: (tx0 + cx) * 0.5, y: (ty0 + cy) * 0.5 }, { x: cx, y: cy }],
      14,
      b.golden ? '#D9921A' : '#1EBBA8',
      b.golden ? '#FFE082' : '#7BF7EC',
      '#FFFFFF',
      0.94
    );
    drawSpiritSword(ctx, cx, cy, ang, 0.85, b.golden, b.golden ? glowGold : glowCyan, assets);
  }

  // 8. 实时游龙本命飞剑群（厚涂仙剑 + 二次样条丝滑星轨尾焰！）
  const activeCount = getActiveSwordCount();
  const isGoldArray = aim.swordSealBonus || activeCount >= 5 || ultCharge >= 100;
  for (let i = activeCount - 1; i >= 0; i--) {
    const sw = spiritSwords[i];
    const isMain = i === 0;
    const gold = isGoldArray || (activeCount >= 3 && i % 2 === 1);
    if (sw.trail.length >= 2) {
      drawTaperedRibbon(
        ctx,
        sw.trail,
        isMain ? 15 : 10,
        gold ? '#D9921A' : '#189E92',
        gold ? '#FFE082' : '#5EF0DA',
        '#FFFFFF',
        isMain ? 0.94 : 0.78
      );
    }
    drawSpiritSword(ctx, sw.x, sw.y, sw.angle, isMain ? 0.96 : 0.76, gold, gold ? glowGold : glowCyan, assets);
  }

  // 9. 青莲剑盾护体光莲
  drawLotusShield(ctx, lotusShield, elapsedTime, glowCyan, glowGold);

  // 9.5 实时空间视觉指引（御剑光轨 / 鬼鼎碎甲靶环 / 魔弹弹反环 / 前摄手影引导）
  drawSpatialGuides(ctx, guideState, enemies, fireballs, gesture.isActive(), gesture.isHandVisible(), elapsedTime, glowCyan, glowGold);

  // 10. 星尘与花瓣粒子（additive 熠熠生辉）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.shape === 'star') {
      ctx.beginPath();
      ctx.moveTo(-p.size * 1.4, 0); ctx.lineTo(0, -p.size * 0.42);
      ctx.lineTo(p.size * 1.4, 0); ctx.lineTo(0, p.size * 0.42);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.9, p.size * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 11. 仙气飘字
  for (let i = 0; i < floaters.length; i++) {
    const f = floaters[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.font = 'bold 15px "Songti SC", "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(6, 16, 24, 0.88)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  // 12. 灵指针星与主舞台星光灵手
  if (gesture.isActive()) {
    const handPts = gesture.getStageHandPoints();
    if (handPts) {
      drawCelestialHand(ctx, handPts, aim.swordSealBonus, aim.tension, glowCyan, glowGold);
    }
  }
  drawGuideStar(ctx, aim, elapsedTime, glowCyan, glowGold);

  // 13. 剑诀云霓破空字
  drawCutInCalligraphy(ctx, cutInBanner, DESIGN_W, DESIGN_H, glowCyan, glowGold);

  ctx.restore();

  if (flashAlpha > 0.01) {
    scaler.beginFullBleed();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = flashAlpha;
    ctx.fillStyle = flashColor;
    ctx.fillRect(0, 0, scaler.view.cssW, scaler.view.cssH);
    ctx.restore();
  }
}

// 主动画循环（try/finally 保底 + 生命周期防卡死唤醒）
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
    // 防御单帧异常中断主循环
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
    gesture.setPaused(true, true);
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

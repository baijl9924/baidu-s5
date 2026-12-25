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
  drawSceneLighting,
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
  drawUltimateHeavenGate,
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
  { minExp: 6, count: 3, name: '三清化剑', short: '三清' },
  { minExp: 14, count: 5, name: '五行剑阵', short: '五行' },
  { minExp: 26, count: 7, name: '七星凌霄', short: '七星' },
];

const ACTS = [
  {
    seal: '第壹境',
    shortName: '青冥初试',
    name: '壹境 · 青冥初试',
    sub: '御龙穿斩妖鸦，用「青莲破云」碎金钟罩，「莲盾」弹反狐火！',
    duration: 18,
    waveGap: 2.35,
    speedMul: 1.02,
    storm: false,
    formations: ['crow_stream', 'fox_volley', 'cauldron_vanguard', 'crow_fox_pincer'],
  },
  {
    seal: '第贰境',
    shortName: '鬼鼎镇魔',
    name: '贰境 · 鬼鼎镇魔',
    sub: '重甲鬼鼎连发魔弹！捏指破甲聚灵气，展掌完美弹反逆杀群魔！',
    duration: 22,
    waveGap: 2.12,
    speedMul: 1.18,
    storm: false,
    formations: ['twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'armor_crossfire'],
  },
  {
    seal: '第叁境',
    shortName: '紫霄天劫',
    name: '叁境 · 紫霄天劫',
    sub: '太古魔尊降世！破云碎魔甲、展掌逆返魔弹齐射、万剑镇霄！',
    duration: 999,
    waveGap: 3.15,
    speedMul: 1.24,
    storm: true,
    hasBoss: true,
    formations: ['boss_escort_a', 'boss_escort_b'],
  },
  {
    seal: '无尽问道',
    shortName: '九霄剑海',
    name: '无尽 · 九霄剑海',
    sub: '魔尊伏诛，九霄魔潮全面狂暴，尽展剑仙极限！',
    duration: 9999,
    waveGap: 1.92,
    speedMul: 1.34,
    storm: true,
    formations: ['armor_crossfire', 'twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'lotus_swarm'],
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
const handReadyCard = document.getElementById('hand-ready-card');
const handReadyBadge = document.getElementById('hand-ready-badge');
const handReadyTitle = document.getElementById('hand-ready-title');
const handReadySub = document.getElementById('hand-ready-sub');
const btnReadyTouch = document.getElementById('btn-ready-touch');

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
  { tag: '指引 2/4 · 破甲', text: '鬼鼎身披金钟罩！轻点 / 捏指「青莲破云」瞬碎并+18%灵气！' },
  { tag: '指引 3/4 · 弹反', text: '魔弹袭来！展掌或点「莲盾弹反」逆返破敌+22%灵气！' },
  { tag: '指引 4/4 · 万剑', text: '灵气已蓄满！握拳或点右下「万剑」开启太虚天门剑雨！' },
];
const guideState = { step: 0, done: false, sliceCount: 0, orbPromptTimer: 0 };

// 电影级「万剑归宗」分阶段演武状态机（1.65s 天门展开 -> 30柄实绘金剑逐波贯杀 -> 太虚巨剑镇霄）
const ultimateSeq = {
  active: false,
  t: 0,
  dur: 1.65,
  nextSalvo: 0,
  giantSlammed: false,
  swept: 0,
};

// 核心战局状态
let mode = 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
let awaitingHand = false; // 隔空御剑候手护盾：检测到手指前绝不刷怪、不计时、不扣血！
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
  const showNow = mode === 'playing' && !awaitingHand && !guideState.done && (guideState.step < 3 || ultCharge >= 100);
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
  const hasArmoredThreat = enemies.some((e) => e.armor > 0 && e.z > 0.22);
  const lp = ((!guideState.done && guideState.step === 1) || hasArmoredThreat) && lotusCd <= 0;
  if (force || hudCache.lotusPulse !== lp) {
    hudCache.lotusPulse = lp;
    btnLotus.classList.toggle('guide-pulse', lp);
  }
  const incomingOrb = fireballs.some((fb) => !fb.reflected && fb.z > 0.36);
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

function syncHandReadyUI() {
  const show = mode === 'playing' && awaitingHand;
  if (!show) {
    handReadyCard.classList.add('hidden');
    return;
  }
  if (gesture.isStarting()) {
    handReadyBadge.textContent = '灵瞳凝聚中 · 暂缓刷妖';
    handReadyTitle.textContent = '请允许前摄权限，正在加载隔空灵手…';
    handReadySub.textContent = '就绪并检测到手指前，不会刷怪也不会扣灵心';
  } else {
    handReadyBadge.textContent = '灵瞳已就绪 · 抬手开战';
    handReadyTitle.textContent = '请举起手掌入镜，感应到手指即刻出鞘！';
    handReadySub.textContent = '未检测到手指前绝不刷怪；亦可滑屏或点下方切触控';
  }
  handReadyCard.classList.remove('hidden');
}

function releaseHandReadyWait(toastMsg = '') {
  if (!awaitingHand) return;
  awaitingHand = false;
  waveTimer = 0.35;
  syncHandReadyUI();
  syncGuideUI(true);
  if (mode === 'playing') {
    audio.playArrayLevelUp();
    flashColor = '#7BF7EC';
    flashAlpha = 0.16;
    showActBanner(ACTS[0], guideState.done ? 2.1 : 1.35);
    if (toastMsg) showToast(toastMsg, 2200);
  }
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
    if (mode === 'playing' && awaitingHand) {
      releaseHandReadyWait('剑指已锁 · 群妖现身！');
    }
  },
  onLotusBurst(x, y, isSwordSeal) {
    if (mode !== 'playing') return;
    if (awaitingHand) releaseHandReadyWait('剑指已锁 · 群妖现身！');
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    triggerLotusBurst(x, y, isSwordSeal);
  },
  onPalmShield(px, py) {
    if (mode !== 'playing') return;
    if (awaitingHand) releaseHandReadyWait('剑指已锁 · 群妖现身！');
    triggerLotusShield(px, py, true);
  },
  onFistGather(fx, fy) {
    if (mode !== 'playing') return;
    if (awaitingHand) releaseHandReadyWait('剑指已锁 · 群妖现身！');
    triggerFistGather(fx, fy);
  },
  onUltimate() {
    if (mode === 'playing' && ultCharge >= 100) triggerUltimate();
  },
  onStatus(state, message) {
    if (state === 'loading') {
      pipWrap.classList.remove('hidden');
      btnCamToggle.classList.add('active');
      syncHandReadyUI();
      showToast(message, 2500);
    } else if (state === 'ready') {
      if (mode === 'playing') {
        pipWrap.classList.remove('hidden');
        gestureHint.classList.remove('hidden');
        syncHandReadyUI();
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
      if (mode === 'playing' && awaitingHand) {
        releaseHandReadyWait('');
      }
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
  ultimateSeq.active = false;
  ultimateSeq.t = 0;
  ultimateSeq.nextSalvo = 0;
  ultimateSeq.giantSlammed = false;
  ultimateSeq.swept = 0;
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

function startPlay(enableCamera = false, forceTouch = false) {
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

  if (forceTouch && (gesture.isActive() || gesture.isStarting())) {
    gesture.stop();
  }
  const useGestureHold = !forceTouch && (enableCamera || gesture.isActive() || gesture.isStarting());
  awaitingHand = useGestureHold;
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
  }
  if (enableCamera && !gesture.isActive() && !gesture.isStarting()) {
    gesture.start().finally(() => {
      lifecycle.wake();
      syncHandReadyUI();
    });
  }

  if (awaitingHand) {
    actBanner.classList.add('hidden');
    bannerTimer = 0;
    syncHandReadyUI();
    syncGuideUI(true);
  } else {
    syncHandReadyUI();
    showActBanner(ACTS[0], guideState.done ? 2.1 : 1.35); // 触控模式 0 秒即可自由御剑！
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
  handReadyCard.classList.add('hidden');
  pauseOverlay.classList.remove('hidden');
}

function closePause() {
  if (mode !== 'paused') return;
  mode = 'playing';
  pauseOverlay.classList.add('hidden');
  gesture.setPaused(false);
  syncHandReadyUI();
}

function finishGame(isVictory = false) {
  mode = 'gameover';
  awaitingHand = false;
  audio.stopMusic();
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  guidePanel.classList.add('hidden');
  handReadyCard.classList.add('hidden');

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
  awaitingHand = false;
  audio.stopMusic();
  audio.setNightMode(false);
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  guidePanel.classList.add('hidden');
  handReadyCard.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
  stormBlend = 0;
  updateBestChip();
}

// 敌妖与仙缘实体生成
function createEnemyEntity(type, laneX, laneY, speedMul, zStart = 0.14, extra = {}) {
  const speedBase = type === 'fox'
    ? 0.20
    : (type === 'cauldron' ? 0.118 : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 0.135 : 0.165));
  const hp = 1;
  const armor = type === 'cauldron' ? 5 : 0;
  const fireDelay = type === 'cauldron'
    ? (extra.fireDelay !== undefined ? extra.fireDelay : (1.55 + Math.random() * 0.65))
    : (type === 'fox' ? (extra.fireDelay !== undefined ? extra.fireDelay : (1.45 + Math.random() * 0.7)) : 99);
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
    armor,
    maxArmor: armor,
    radius: type === 'cauldron' ? 38 : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 30 : 32),
    fireballTimer: fireDelay,
    hitFlash: 0,
    sliceCooldown: 0,
    stunTimer: 0,
  };
}

function spawnBoss() {
  const nodes = [
    { ang: -Math.PI * 0.5, alive: true, r: 21, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 2) / 3, alive: true, r: 21, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 4) / 3, alive: true, r: 21, cd: 0 },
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
    vz: 0.18,
    phase: 0,
    hp: 18,
    maxHp: 18,
    armor: 5,
    maxArmor: 5,
    armorTimer: 9.0,
    phase2: false,
    radius: 60,
    nodes,
    fireballTimer: 2.1,
    hitFlash: 0,
    stunTimer: 0,
  });
  showCutIn('太古魔尊降世！', '天劫', true, '#C77DFF', 1.25);
  showToast('先用「青莲破云」碎魔尊魔甲，再展掌「莲盾」逆返魔弹齐射！', 3200);
}

function spawnFormation(name, speedMul) {
  if (enemies.length >= 14) return;
  switch (name) {
    case 'crow_stream': {
      const flip = Math.random() > 0.5 ? 1 : -1;
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) / 2;
        enemies.push(createEnemyEntity('crow', flip * u * 165, -76 + Math.abs(u) * 140, speedMul, 0.20 + i * 0.03, { phase: i * 0.7 }));
      }
      break;
    }
    case 'fox_volley': {
      enemies.push(createEnemyEntity('fox', -112, -52, speedMul, 0.18, { fireDelay: 1.25 }));
      enemies.push(createEnemyEntity('fox', 112, -52, speedMul, 0.18, { fireDelay: 1.75 }));
      enemies.push(createEnemyEntity('crow', 0, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', -72, 68, speedMul, 0.15));
      enemies.push(createEnemyEntity('crow', 72, 68, speedMul, 0.15));
      break;
    }
    case 'cauldron_vanguard': {
      enemies.push(createEnemyEntity('cauldron', 0, -24, speedMul, 0.20, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('crow', -124, -66, speedMul, 0.18));
      enemies.push(createEnemyEntity('crow', 124, -66, speedMul, 0.18));
      enemies.push(createEnemyEntity('fox', 0, 74, speedMul, 0.16, { fireDelay: 1.6 }));
      break;
    }
    case 'crow_fox_pincer': {
      enemies.push(createEnemyEntity('thunder', 0, -12, speedMul, 0.18));
      enemies.push(createEnemyEntity('fox', -122, -46, speedMul, 0.17, { fireDelay: 1.2 }));
      enemies.push(createEnemyEntity('fox', 122, -46, speedMul, 0.17, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('cauldron', -64, 58, speedMul, 0.16, { fireDelay: 1.85 }));
      enemies.push(createEnemyEntity('crow', 86, 62, speedMul, 0.16));
      break;
    }
    case 'twin_cauldrons': {
      enemies.push(createEnemyEntity('cauldron', -106, -30, speedMul, 0.18, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('cauldron', 106, -30, speedMul, 0.18, { fireDelay: 2.05 }));
      enemies.push(createEnemyEntity('crow', -50, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', 50, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('frost', 0, 62, speedMul, 0.16));
      break;
    }
    case 'fox_cauldron_frost': {
      enemies.push(createEnemyEntity('cauldron', 0, -64, speedMul, 0.18, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('fox', -122, 24, speedMul, 0.17, { fireDelay: 1.25 }));
      enemies.push(createEnemyEntity('fox', 122, 24, speedMul, 0.17, { fireDelay: 1.75 }));
      enemies.push(createEnemyEntity('frost', 0, 88, speedMul, 0.15));
      break;
    }
    case 'crow_cauldron_thunder': {
      enemies.push(createEnemyEntity('cauldron', -112, 34, speedMul, 0.18, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('cauldron', 112, 34, speedMul, 0.18, { fireDelay: 2.15 }));
      enemies.push(createEnemyEntity('thunder', 0, -45, speedMul, 0.18));
      enemies.push(createEnemyEntity('crow', -62, -90, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', 62, -90, speedMul, 0.17));
      break;
    }
    case 'armor_crossfire': {
      enemies.push(createEnemyEntity('cauldron', -108, -42, speedMul, 0.18, { fireDelay: 1.45 }));
      enemies.push(createEnemyEntity('cauldron', 108, -42, speedMul, 0.18, { fireDelay: 1.95 }));
      enemies.push(createEnemyEntity('fox', 0, 56, speedMul, 0.18, { fireDelay: 1.2 }));
      enemies.push(createEnemyEntity('crow', -70, 84, speedMul, 0.16));
      enemies.push(createEnemyEntity('crow', 70, 84, speedMul, 0.16));
      break;
    }
    case 'lotus_swarm': {
      enemies.push(createEnemyEntity('lotus', -112, -38, speedMul, 0.18));
      enemies.push(createEnemyEntity('cauldron', 74, -44, speedMul, 0.18, { fireDelay: 1.5 }));
      for (let i = 0; i < 4; i++) {
        enemies.push(createEnemyEntity('crow', -54 + i * 58, -82 + (i % 2) * 102, speedMul, 0.16 + i * 0.02));
      }
      enemies.push(createEnemyEntity('fox', 90, 74, speedMul, 0.17, { fireDelay: 1.3 }));
      break;
    }
    case 'boss_escort_a': {
      enemies.push(createEnemyEntity('cauldron', -118, 62, speedMul, 0.17, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('crow', 124, 68, speedMul, 0.17));
      if (!enemies.some((e) => e.type === 'thunder' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('thunder', (Math.random() > 0.5 ? 1 : -1) * 102, -78, speedMul, 0.16));
      }
      break;
    }
    case 'boss_escort_b': {
      enemies.push(createEnemyEntity('fox', -122, 48, speedMul, 0.17, { fireDelay: 1.35 }));
      enemies.push(createEnemyEntity('fox', 122, 48, speedMul, 0.17, { fireDelay: 1.85 }));
      if (!enemies.some((e) => e.type === 'frost' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('lotus', 0, 96, speedMul, 0.16));
      }
      break;
    }
    default: {
      enemies.push(createEnemyEntity('crow', (Math.random() - 0.5) * 240, -60 + Math.random() * 140, speedMul));
    }
  }
}

function spawnFireball(fromX, fromY, fromBoss = false, speedMul = 1.0, kind = 'demon', targetOffsetX = 0) {
  const baseVz = kind === 'fox' ? 0.42 : (fromBoss ? 0.41 : 0.37);
  fireballs.push({
    id: nextEntityId++,
    x: fromX,
    y: fromY,
    sx: fromX,
    sy: fromY,
    tx: Math.max(46, Math.min(DESIGN_W - 46, DESIGN_W * 0.5 + targetOffsetX + (Math.random() - 0.5) * 56)),
    ty: DESIGN_H * 0.58 + (Math.random() - 0.5) * 44,
    z: 0.25,
    vz: baseVz * speedMul,
    reflected: false,
    super: false,
    fromBoss,
    kind,
    radius: kind === 'fox' ? 19 : 23,
    phase: 0,
  });
}

function spawnVolley(fromX, fromY, count, fromBoss = false, speedMul = 1.0, kind = 'demon') {
  for (let i = 0; i < count; i++) {
    const spread = count === 1 ? 0 : ((i / (count - 1)) - 0.5) * (count >= 5 ? 240 : 175);
    spawnFireball(fromX + spread * 0.12, fromY, fromBoss, speedMul, kind, spread);
  }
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
  addUltCharge(10);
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

  if (!boss.phase2 && boss.hp <= Math.ceil(boss.maxHp * 0.5)) {
    boss.phase2 = true;
    boss.armor = 5;
    boss.fireballTimer = 1.2;
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    showCutIn('魔尊狂暴！', '二阶', true, '#FF5C6C', 1.15);
    showToast('太古魔尊开启紫霄魔甲与五连魔弹！快用破云碎甲、莲盾弹反！', 2800);
  }

  const anyAlive = boss.nodes.some((n) => n.alive);
  if (!anyAlive) {
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    showToast('太古魔尊重聚三枚「劫」眼，再破一轮！', 2200);
  }
  syncHUD();
}

function addUltCharge(delta) {
  if (ultimateSeq.active) return; // 奥义演武期间不返还灵气，维持爽感与挑战平衡
  ultCharge = Math.min(100, ultCharge + delta);
}

function detonateArmorShatter(originX, originY) {
  lotusWaves.push({ x: originX, y: originY, maxR: 118, golden: true, life: 0.44, maxLife: 0.44 });
  if (lotusWaves.length > 8) lotusWaves.shift();
  spawnImpact(originX, originY, { kind: 'gold', scale: 1.5, maxR: 105 });
  burstCelestialFX(originX, originY, '#FFF0B8', 22);
  addUltCharge(18);
  spawnFloater(originX, originY - 36, '破甲震爆！灵气+18%', '#FFF0B8');

  const snap = enemies.slice();
  for (let i = snap.length - 1; i >= 0; i--) {
    const other = snap[i];
    if (!other || enemies.indexOf(other) === -1 || other.type === 'boss') continue;
    if (other.type === 'lotus' || other.type === 'thunder' || other.type === 'frost') continue;
    if (Math.hypot(other.x - originX, other.y - originY) <= 120) {
      other.armor = 0;
      hitEnemy(other, Math.atan2(other.y - originY, other.x - originX), 2, true, true, true);
    }
  }
}

function reflectFireball(fb, isPerfect = false, silent = false) {
  if (fb.reflected) return false;
  const perfect = isPerfect || fb.z >= 0.56;
  fb.reflected = true;
  fb.super = perfect;
  fb.vz = perfect ? -1.35 : -1.05;
  if (!silent) {
    audio.playLotusShield();
    hitstopTime = Math.max(hitstopTime, perfect ? 0.075 : 0.035);
    shakeTime = perfect ? 0.22 : 0.14;
    shakeAmp = perfect ? 7.2 : 4.5;
    flashColor = perfect ? '#FFF0B8' : '#7BF7EC';
    flashAlpha = perfect ? 0.26 : 0.16;
    showCutIn(perfect ? '完美弹反！' : '青莲弹反！', perfect ? '逆杀' : '剑盾', perfect, perfect ? '#FFE488' : '#5EF0DA', 0.92);
  }
  if (perfect) {
    slowMoTimer = Math.max(slowMoTimer, 1.55);
  }
  spawnImpact(fb.x, fb.y, { kind: perfect ? 'gold' : 'cyan', scale: perfect ? 1.55 : 1.25, maxR: perfect ? 96 : 74 });
  spawnFloater(fb.x, fb.y - 26, perfect ? '完美逆杀 +360 · 灵气+22%' : '魔弹逆返 +200', perfect ? '#FFF0B8' : '#7BF7EC');
  burstCelestialFX(fb.x, fb.y, perfect ? '#FFF0B8' : '#5EF0DA', perfect ? 22 : 14);
  score += perfect ? 360 : 200;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  addUltCharge(perfect ? 22 : 12);
  advanceGuide(2);
  syncHUD();
  return perfect;
}

function hitEnemy(e, hitAngle, damage = 1, bonusGold = false, fromBurst = false, pierceArmor = false) {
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

  // 玄铁金钟罩护甲逻辑：普攻飞剑刮痧弹刀，唯有「青莲破云」/ 弹反 / 雷诀 / 万剑瞬间粉碎并引爆震爆！
  if (e.armor > 0) {
    e.hitFlash = 0.16;
    e.sliceCooldown = 0.28;
    if (pierceArmor) {
      e.armor = 0;
      audio.playArmorCrack();
      detonateArmorShatter(e.x, e.y);
    } else {
      e.armor = Math.max(0, e.armor - 1);
      audio.playArmorCrack();
      shakeTime = 0.07;
      shakeAmp = 2.6;
      spawnImpact(e.x, e.y, { kind: 'gold', scale: 0.72, maxR: 38, angle: hitAngle });
      spawnFloater(e.x, e.y - 26, e.armor > 0 ? '铛！金钟罩须「青莲破云」' : '金钟罩已破！', '#FFE488');
      burstCelestialFX(e.x, e.y, '#FFE488', 8);
      return;
    }
  }

  e.hp -= damage;
  e.hitFlash = 0.16;
  e.sliceCooldown = 0.28;

  if (e.hp > 0) {
    audio.playArmorCrack();
    shakeTime = 0.09;
    shakeAmp = 3.2;
    spawnImpact(e.x, e.y, { kind: 'crimson', scale: 0.78, maxR: 44, angle: hitAngle });
    burstCelestialFX(e.x, e.y, '#C77DFF', 10);
    return;
  }

  enemies.splice(idx, 1);
  kills += 1;
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  addArrayExp(1);

  const basePts = e.type === 'fox' ? 170 : (e.type === 'cauldron' ? 320 : 110);
  const sealMul = bonusGold ? 1.35 : 1.0;
  const burstMul = fromBurst ? 1.30 : 1.0;
  const comboMul = 1 + Math.min(1.8, (combo - 1) * 0.10);
  const gained = Math.round(basePts * sealMul * burstMul * comboMul);
  score += gained;
  addUltCharge(e.type === 'cauldron' ? 8 : 4);

  audio.playSwordSlice(combo);
  if (fromBurst || e.type === 'cauldron') hitstopTime = Math.max(hitstopTime, 0.025);
  shakeTime = 0.1;
  shakeAmp = e.type === 'cauldron' ? 5.6 : 2.8;
  spawnImpact(e.x, e.y, {
    kind: bonusGold || fromBurst ? 'gold' : 'cyan',
    angle: hitAngle,
    scale: e.type === 'cauldron' ? 1.35 : 0.96,
    maxR: fromBurst ? 74 : 54,
  });
  burstCelestialFX(e.x, e.y, e.type === 'fox' ? '#C77DFF' : (e.type === 'cauldron' ? '#FFF0B8' : '#FF5C6C'), 16);
  spawnFloater(e.x, e.y - 22, `+${gained}`, bonusGold || fromBurst ? '#FFF0B8' : '#9BF9F0');
  if (!guideState.done && guideState.step === 0) {
    guideState.sliceCount += 1;
    if (guideState.sliceCount >= 2) advanceGuide(0);
  }
  syncHUD();
}

// 法诀二：「青莲破云」（专职破除金钟罩/魔尊魔甲 + 聚怪震爆 + 高额聚气，与莲盾弹反分工鲜明！）
function triggerLotusBurst(tx, ty, isGold = false) {
  if (mode !== 'playing') return;
  if (lotusCd > 0) return;

  lotusCd = 0.90;
  audio.playLotusBurst();
  const count = getActiveSwordCount();
  const radius = 138 + count * 8;
  const golden = isGold || aim.swordSealBonus || count >= 5;

  lotusWaves.push({ x: tx, y: ty, maxR: radius, golden, life: 0.50, maxLife: 0.50 });
  if (lotusWaves.length > 8) lotusWaves.shift();
  flashColor = golden ? '#FFF0B8' : '#7BF7EC';
  flashAlpha = 0.18;
  shakeTime = 0.18;
  shakeAmp = 6.0;

  // 所有飞剑瞬时朝爆发点疾驰贯杀！
  for (let i = 0; i < count; i++) {
    const sw = spiritSwords[i];
    const ang = Math.atan2(ty - sw.y, tx - sw.x);
    sw.vx += Math.cos(ang) * 520;
    sw.vy += Math.sin(ang) * 520;
  }

  // 轰杀范围内妖邪、瞬碎金钟罩与魔尊魔甲（不再抢占莲盾弹反的反弹职责！）
  let hits = 0;
  let shattered = 0;
  const enemySnap = enemies.slice();
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'boss') {
      if (e.armor > 0 && Math.hypot(e.x - tx, e.y - ty) <= radius + 82) {
        e.armor = 0;
        e.stunTimer = 1.25;
        shattered += 1;
        audio.playArmorCrack();
        addUltCharge(18);
        damageBoss(e, 2, '青莲碎魔甲 +360 · 灵气+18%', 360);
        hits += 1;
      }
      for (let n = 0; n < e.nodes.length; n++) {
        if (!e.nodes[n].alive) continue;
        const pos = getBossNodePos(e, n);
        if (Math.hypot(pos.x - tx, pos.y - ty) <= radius + pos.r + 12) {
          e.nodes[n].alive = false;
          damageBoss(e, 1, '青莲碎劫眼 +280', 280);
          hits += 1;
        }
      }
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    const dist = Math.hypot(e.x - tx, e.y - ty);
    if (dist <= radius + e.radius * scale * 0.75) {
      if (e.armor > 0) shattered += 1;
      // 聚怪吸扯 + 破甲贯杀
      e.x += (tx - e.x) * 0.28;
      e.y += (ty - e.y) * 0.28;
      e.stunTimer = 0.65;
      hitEnemy(e, Math.atan2(e.y - ty, e.x - tx), 3, golden, true, true);
      hits += 1;
    }
  }

  if (shattered > 0) {
    showCutIn(`破甲震爆 x${shattered}！`, '破云', true, '#FFE488', 0.95);
  } else if (hits >= 3) {
    showCutIn(`青莲破云 x${hits}！`, '青莲', golden, '#5EF0DA', 0.9);
  }
  advanceGuide(1);
  syncHUD();
}

// 法诀三：「青莲剑盾」（全屏弹幕逆杀 + 完美弹反时停反击 + 近身俯冲震退保命！）
function triggerLotusShield(sx, sy, fullScreenDeflect = true) {
  if (mode !== 'playing') return;
  if (shieldCd > 0) return;

  shieldCd = 1.05;
  lotusShield.timer = 1.00;
  lotusShield.x = sx;
  lotusShield.y = sy;
  audio.playLotusShield();

  let deflected = 0;
  let anyPerfect = false;
  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    const fb = fbSnap[i];
    if (!fb || fb.reflected) continue;
    if (fullScreenDeflect || Math.hypot(fb.x - sx, fb.y - sy) <= 175) {
      const wasPerfect = reflectFireball(fb, fb.z >= 0.56, deflected > 0);
      if (wasPerfect) anyPerfect = true;
      deflected += 1;
    }
  }

  // 完美弹反额外释放 4 道青莲追魂反击剑光！
  if (anyPerfect) {
    const targets = enemies.filter((e) => e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost').slice(0, 4);
    for (let k = 0; k < targets.length; k++) {
      const t = targets[k];
      rainBolts.push({
        x0: sx + (k - 1.5) * 28,
        y0: sy,
        x1: t.x,
        y1: t.y,
        t: -k * 0.04,
        dur: 0.24,
        golden: true,
      });
      if (t.type === 'boss') {
        damageBoss(t, 1, '逆反剑光 +220', 220);
      } else {
        hitEnemy(t, Math.atan2(t.y - sy, t.x - sx), 2, true, true, true);
      }
    }
  }

  // 护体震退：将贴脸俯冲的妖鸦/九尾震退安全距离，关键时刻真正能救命！
  let pushed = 0;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.type !== 'boss' && e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost' && e.z > 0.62) {
      e.z = Math.max(0.28, e.z - 0.36);
      e.stunTimer = 0.7;
      pushed += 1;
    }
  }
  if (pushed > 0) {
    spawnImpact(sx, sy, { kind: 'cyan', scale: 1.4, maxR: 112 });
    spawnFloater(sx, Math.max(150, sy - 54), `莲盾震退 x${pushed}！`, '#7BF7EC');
  } else if (deflected === 0) {
    spawnFloater(sx, Math.max(140, sy - 42), '青莲剑盾护体（1秒自动弹反）', '#7BF7EC');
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

// 法诀四：「万剑归宗」（1.65s 电影级分阶段演武：万剑天门 -> 30柄实绘金剑逐波贯杀 -> 太虚巨剑镇霄！）
function triggerUltimate() {
  if (mode !== 'playing' || ultCharge < 100 || ultimateSeq.active) return;
  ultCharge = 0;
  ultimateSeq.active = true;
  ultimateSeq.t = 0;
  ultimateSeq.dur = 1.65;
  ultimateSeq.nextSalvo = 0;
  ultimateSeq.giantSlammed = false;
  ultimateSeq.swept = 0;

  audio.playUltimate();
  flashColor = '#FFF2C2';
  flashAlpha = 0.34;
  shakeTime = 0.30;
  shakeAmp = 8.5;
  hitstopTime = 0.055;
  showCutIn('万剑归宗！', '奥义', true, '#FFE488', 1.45);
  advanceGuide(3);
  syncHUD();
}

function updateUltimateSeq(dt) {
  if (!ultimateSeq.active) return;
  ultimateSeq.t += dt;

  // 5 波天门实绘金剑齐射（共 30 柄仙剑逐波贯杀，弹幕逆转、金钟罩碎裂、敌妖层层爆散！）
  const salvoTimes = [0.14, 0.34, 0.54, 0.74, 0.94];
  while (ultimateSeq.nextSalvo < salvoTimes.length && ultimateSeq.t >= salvoTimes[ultimateSeq.nextSalvo]) {
    const si = ultimateSeq.nextSalvo;
    ultimateSeq.nextSalvo += 1;

    for (let k = 0; k < 6; k++) {
      const sx = 120 + (k / 5) * 150 + (Math.random() - 0.5) * 26;
      const sy = 126 + (k % 2) * 18;
      const ex = 26 + (k / 5) * (DESIGN_W - 52) + (si % 2 === 0 ? 18 : -18);
      const ey = 540 + (k % 3) * 52;
      rainBolts.push({
        x0: sx,
        y0: sy,
        x1: ex,
        y1: ey,
        t: -k * 0.025,
        dur: 0.28,
        golden: (k + si) % 2 === 0,
      });
    }

    audio.playSwordSlice(combo + si * 2);
    shakeTime = Math.max(shakeTime, 0.14);
    shakeAmp = Math.max(shakeAmp, 5.5 + si * 0.8);

    // 逆返当前所有魔弹
    const fbSnap = fireballs.slice();
    for (let i = 0; i < fbSnap.length; i++) {
      if (fbSnap[i] && !fbSnap[i].reflected) reflectFireball(fbSnap[i], true, true);
    }

    // 每波击破最多 3 只在场敌妖或 1 枚 Boss 劫眼，营造极致的逐波连爆节奏！
    let waveHits = 0;
    const snap = enemies.slice();
    for (let i = snap.length - 1; i >= 0 && waveHits < 3; i--) {
      const e = snap[i];
      if (!e || enemies.indexOf(e) === -1 || e.type === 'lotus') continue;
      if (e.type === 'boss') {
        if (e.armor > 0) {
          e.armor = 0;
          audio.playArmorCrack();
        }
        const aliveNode = e.nodes.find((n) => n.alive);
        if (aliveNode) {
          aliveNode.alive = false;
          damageBoss(e, 1, '万剑碎劫眼 +280', 280);
          ultimateSeq.swept += 1;
          waveHits += 1;
        }
        continue;
      }
      e.armor = 0;
      hitEnemy(e, Math.PI * 0.5, 3, true, true, true);
      ultimateSeq.swept += 1;
      waveHits += 1;
    }
  }

  // 终结一击：「太虚巨剑镇霄」（t >= 1.20s 垂天巨剑重锤云海，清屏并重创 Boss！）
  if (!ultimateSeq.giantSlammed && ultimateSeq.t >= 1.20) {
    ultimateSeq.giantSlammed = true;
    audio.playThunderChain();
    flashColor = '#FFF4C8';
    flashAlpha = 0.48;
    shakeTime = 0.40;
    shakeAmp = 13;
    hitstopTime = 0.06;
    spawnImpact(195, 470, { kind: 'gold', scale: 2.2, maxR: 168 });
    burstCelestialFX(195, 460, '#FFF0B8', 36);

    const snap = enemies.slice();
    for (let i = snap.length - 1; i >= 0; i--) {
      const e = snap[i];
      if (!e || enemies.indexOf(e) === -1 || e.type === 'lotus') continue;
      if (e.type === 'boss') {
        e.armor = 0;
        for (let n = 0; n < e.nodes.length; n++) e.nodes[n].alive = false;
        damageBoss(e, 3, '太虚巨剑镇霄 +680！', 680);
        ultimateSeq.swept += 1;
      } else {
        e.armor = 0;
        hitEnemy(e, Math.PI * 0.5, 4, true, true, true);
        ultimateSeq.swept += 1;
      }
    }
    spawnFloater(DESIGN_W * 0.5, 405, `太虚巨剑镇霄 · 诛魔 x${Math.max(1, ultimateSeq.swept)}`, '#FFF0B8');
    syncHUD();
  }

  if (ultimateSeq.t >= ultimateSeq.dur) {
    ultimateSeq.active = false;
  }
}

function loseHeart(reason) {
  if (ultimateSeq.active) return; // 奥义演武期间剑仙护体无敌！
  hearts = Math.max(0, hearts - 1);
  combo = 0;
  addArrayExp(-6);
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
  if (awaitingHand && !gesture.isStarting()) {
    releaseHandReadyWait('触控出鞘 · 群妖现身！');
  }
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
btnStartTouch.addEventListener('click', () => startPlay(false, true));
btnStartGesture.addEventListener('click', () => startPlay(true, false));
btnLotus.addEventListener('click', () => {
  audio.unlock();
  const armored = enemies.find((e) => e.armor > 0) || enemies.find((e) => e.type === 'boss');
  const tx = armored ? armored.x : aim.x;
  const ty = armored ? armored.y : aim.y;
  triggerLotusBurst(tx, ty, false);
});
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
btnReadyTouch.addEventListener('click', () => {
  lifecycle.wake();
  audio.unlock();
  if (gesture.isStarting()) {
    gesture.stop();
  }
  releaseHandReadyWait('触控出鞘 · 群妖现身！');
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

      let bestDist = 66;
      for (let k = 0; k < enemies.length; k++) {
        const e = enemies[k];
        if (e.type === 'boss' || e.armor > 0) continue;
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
        if (e.armor > 0) {
          if (Math.hypot(sw.x - e.x, sw.y - e.y) <= 78 && e.hitFlash <= 0) {
            e.hitFlash = 0.14;
            audio.playArmorCrack();
            spawnFloater(e.x, e.y - 68, '魔尊魔甲！须「青莲破云」碎甲', '#FFE488');
            sw.vx = -sw.vx * 0.6;
            sw.vy = -sw.vy * 0.6;
          }
          continue;
        }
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
      const hitR = e.radius * scale * 1.02 + (i === 0 ? 20 : 14);
      if (Math.hypot(sw.x - e.x, sw.y - e.y) <= hitR) {
        if (e.armor > 0) {
          sw.vx = -sw.vx * 0.55;
          sw.vy = -sw.vy * 0.55;
        }
        hitEnemy(e, sw.angle, 1, aim.swordSealBonus || activeCount >= 5, false, false);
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
    // 莲盾持续 1.0s 期间，自动拦截并逆返进入战场的魔弹！
    for (let i = 0; i < fireballs.length; i++) {
      const fb = fireballs[i];
      if (!fb.reflected && fb.z > 0.34) {
        reflectFireball(fb, fb.z >= 0.56, false);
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

  // 驱动电影级「万剑归宗」分阶段演武
  updateUltimateSeq(dt);

  // 驱动实时御剑游龙群
  updateSpiritSwords(dt);

  // 隔空御剑候手 / 前摄初始化期间：暂缓刷怪、暂缓境次计时、不推进敌妖与弹幕，彻底杜绝未见手指先阵亡！
  if (awaitingHand) {
    if (gesture.isActive() && gesture.isHandVisible()) {
      releaseHandReadyWait('剑指已锁 · 群妖现身！');
    } else {
      syncHandReadyUI();
      syncHUD();
      return;
    }
  }
  if (gesture.isStarting()) {
    syncHUD();
    return;
  }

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

  const worldDt = dt * (ultimateSeq.active ? 0.15 : (slowMoTimer > 0 ? 0.36 : 1.0));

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
      e.x = HORIZON_X + Math.sin(elapsedTime * (e.phase2 ? 1.05 : 0.76)) * 66;
      e.y = HORIZON_Y - 12 + Math.cos(elapsedTime * (e.phase2 ? 1.45 : 1.12)) * 28;
      for (let n = 0; n < e.nodes.length; n++) {
        e.nodes[n].ang += worldDt * (e.stunTimer > 0 ? 0.32 : (e.phase2 ? 1.48 : 1.12));
        if (e.nodes[n].cd > 0) e.nodes[n].cd = Math.max(0, e.nodes[n].cd - dt);
      }
      if (e.armor <= 0 && e.stunTimer <= 0) {
        e.armorTimer -= worldDt;
        if (e.armorTimer <= 0) {
          e.armor = 5;
          e.armorTimer = e.phase2 ? 7.5 : 10.5;
          spawnFloater(e.x, e.y - 72, '魔尊重铸紫霄魔甲！', '#FFE488');
        }
      }
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0) {
        e.fireballTimer = e.phase2 ? 1.85 : 2.35;
        spawnVolley(e.x, e.y + 18, e.phase2 ? 5 : 3, true, e.phase2 ? 1.12 : 1.0, 'demon');
      }
      continue;
    }

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
    } else {
      const diveBoost = e.type === 'crow' && e.z > 0.64 ? 1.48 : 1.0;
      e.z += e.vz * diveBoost * worldDt;
    }
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.55) * 52 : Math.sin(e.phase) * 16;
    const persp = 0.24 + e.z * 0.86;
    e.x = Math.max(44, Math.min(DESIGN_W - 44, HORIZON_X + e.laneX * persp + sway * e.z));
    e.y = Math.max(138, Math.min(DESIGN_H - 210, HORIZON_Y + e.laneY * persp + Math.cos(e.phase) * 8));

    if (e.type === 'cauldron' && e.z > 0.26 && e.z < 0.88 && e.stunTimer <= 0) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 2.05;
        spawnVolley(e.x, e.y, actIdx >= 1 ? 3 : 2, false, 1.0, 'demon');
      }
    } else if (e.type === 'fox' && e.z > 0.34 && e.z < 0.86 && e.stunTimer <= 0) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 2.45;
        spawnFireball(e.x, e.y, false, 1.0, 'fox', (Math.random() - 0.5) * 80);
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

  // 更新魔弹（逆返仙珠真正自动追踪在场 Boss / 活体敌妖并造成穿甲爆炸反杀！）
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.phase += dt * 12;
    fb.z += fb.vz * (fb.reflected ? dt : worldDt);

    if (fb.reflected) {
      const boss = enemies.find((e) => e.type === 'boss');
      let target = boss;
      if (!target) {
        let bestD = Infinity;
        for (let k = 0; k < enemies.length; k++) {
          const cand = enemies[k];
          if (cand.type === 'lotus' || cand.type === 'thunder' || cand.type === 'frost') continue;
          const d = Math.hypot(cand.x - fb.x, cand.y - fb.y);
          if (d < bestD) {
            bestD = d;
            target = cand;
          }
        }
      }
      const targetX = target ? target.x : fb.sx;
      const targetY = target ? target.y : fb.sy;
      const seekK = Math.min(1, dt * (fb.super ? 14 : 10.5));
      fb.x += (targetX - fb.x) * seekK;
      fb.y += (targetY - fb.y) * seekK;

      const hitTarget = target && Math.hypot(fb.x - target.x, fb.y - target.y) < (target.type === 'boss' ? 54 : 38);
      if (hitTarget || fb.z <= 0.22) {
        fireballs.splice(i, 1);
        const splashR = fb.super ? 98 : 66;
        spawnImpact(fb.x, fb.y, { kind: fb.super ? 'gold' : 'cyan', scale: fb.super ? 1.65 : 1.2, maxR: splashR });
        burstCelestialFX(fb.x, fb.y, fb.super ? '#FFF0B8' : '#5EF0DA', fb.super ? 26 : 16);
        if (target && enemies.indexOf(target) !== -1) {
          if (target.type === 'boss') {
            if (fb.super && target.armor > 0) target.armor = 0;
            const dmg = fb.super ? 3 : 2;
            damageBoss(target, dmg, fb.super ? '完美逆杀重创 +520！' : '莲盾反魔重创 +380！', fb.super ? 520 : 380);
          } else {
            hitEnemy(target, Math.atan2(target.y - fb.y, target.x - fb.x), fb.super ? 3 : 2, true, true, true);
          }
        }
        // 逆返仙珠溅射波及周边敌妖
        const snap = enemies.slice();
        for (let k = snap.length - 1; k >= 0; k--) {
          const other = snap[k];
          if (!other || other === target || enemies.indexOf(other) === -1 || other.type === 'boss') continue;
          if (other.type === 'lotus' || other.type === 'thunder' || other.type === 'frost') continue;
          if (Math.hypot(other.x - fb.x, other.y - fb.y) <= splashR) {
            hitEnemy(other, Math.atan2(other.y - fb.y, other.x - fb.x), 2, true, true, fb.super);
          }
        }
      }
    } else {
      const prog = Math.max(0, Math.min(1, (fb.z - 0.25) / 0.75));
      fb.x = fb.sx + (fb.tx - fb.sx) * prog;
      fb.y = fb.sy + (fb.ty - fb.sy) * prog;
      if (fb.z >= 1.0) {
        fireballs.splice(i, 1);
        loseHeart(fb.kind === 'fox' ? '遭幽冥狐火击中！' : '遭魔煞火球击中！');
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

  // 2.5 场景级多光源实时光照（月华天光、道观暖晕、飞剑随行光源与法诀反光！）
  drawSceneLighting(
    ctx,
    elapsedTime,
    stormBlend,
    aim,
    mode === 'title' ? 7 : getActiveSwordCount(),
    lotusWaves,
    lotusShield,
    ultimateSeq,
    glowCyan,
    glowGold,
    glowViolet
  );

  // 上升星光仙气微尘（双层柔光散景萤点，零高填充率过绘）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < spiritMotes.length; i++) {
    const m = spiritMotes[i];
    const pulse = 0.55 + Math.sin(elapsedTime * 2.4 + m.phase) * 0.25;
    ctx.fillStyle = m.gold ? `rgba(255, 224, 130, ${(pulse * 0.28).toFixed(2)})` : `rgba(94, 240, 218, ${(pulse * 0.26).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.gold ? `rgba(255, 250, 224, ${(pulse * 0.85).toFixed(2)})` : `rgba(218, 255, 250, ${(pulse * 0.82).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (mode === 'title') {
    // 首屏：青玉周天星盘 + 七柄厚涂仙剑环绕游弋
    drawTitleStarCompass(ctx, DESIGN_W * 0.5, 336, elapsedTime, glowCyan, glowGold, assets);
    ctx.restore();
    return;
  }

  // 3. 玄冰法阵 & AAA 精绘青莲破云光莲波
  for (let i = 0; i < frostMandalas.length; i++) {
    drawFrostMandala(ctx, frostMandalas[i], glowCyan);
  }
  for (let i = 0; i < lotusWaves.length; i++) {
    drawLotusBurstWave(ctx, lotusWaves[i], glowCyan, glowGold, assets);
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
      const chargeRatio = e.fireballTimer < 1.05 ? (1 - e.fireballTimer / 1.05) : 0;
      drawDemonCauldron(ctx, e.x, e.y, scale, e.phase, e.armor, e.hitFlash, chargeRatio, glowViolet, glowCrimson, assets);
    } else if (e.type === 'thunder') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'thunder', glowGold);
    } else if (e.type === 'frost') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'frost', glowCyan);
    } else if (e.type === 'lotus') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'lotus', glowCyan, assets);
    }
  }

  // 5. 魔煞火球 / 狐火灵矢 / 弹反仙珠
  for (let i = 0; i < fireballs.length; i++) {
    drawCelestialOrb(ctx, fireballs[i], glowCyan, glowCrimson, glowGold, glowViolet);
  }

  // 6. 九霄紫金天雷分叉电弧 & 星芒冲击波 & 万剑天门太虚巨剑
  drawUltimateHeavenGate(ctx, ultimateSeq, elapsedTime, glowCyan, glowGold, assets);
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

  // 9. AAA 雕玉青莲剑盾 + 逆旋太虚八卦法轮
  drawLotusShield(ctx, lotusShield, elapsedTime, glowCyan, glowGold, assets, slowMoTimer > 0.2);

  // 9.5 实时空间视觉指引（候手期仅保留居中手掌定位圈，不叠加斩鸦轨迹！）
  drawSpatialGuides(
    ctx,
    awaitingHand ? { done: true } : guideState,
    enemies,
    fireballs,
    gesture.isActive() || gesture.isStarting(),
    gesture.isHandVisible(),
    elapsedTime,
    glowCyan,
    glowGold
  );

  // 10. 柔光星尘、散景光斑与渐变灵瓣粒子（多层次光影！）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const a = Math.max(0, p.life / p.maxLife);
    if (p.shape === 'star') {
      const sp = p.color === '#FFF0B8' || p.color === '#FFE488' ? glowGold : (p.color === '#FF5C6C' ? glowCrimson : (p.color === '#C77DFF' ? glowViolet : glowCyan));
      const gs = p.size * 6.5;
      ctx.globalAlpha = a * 0.65;
      ctx.drawImage(sp, p.x - gs * 0.5, p.y - gs * 0.5, gs, gs);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(-p.size * 1.45, 0); ctx.lineTo(0, -p.size * 0.34);
      ctx.lineTo(p.size * 1.45, 0); ctx.lineTo(0, p.size * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-p.size * 1.15, 0);
      ctx.quadraticCurveTo(0, -p.size * 0.65, p.size * 1.15, 0);
      ctx.quadraticCurveTo(0, p.size * 0.45, -p.size * 1.15, 0);
      ctx.fill();
      ctx.restore();
    }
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

/**
 * 《一指剑诀：青冥御剑》v9 Round 3 终极冲奖版主循环引擎
 * - 事件驱动零漏判「周天剑涡」（>=180° 青光蓄力环 + 准星底部青玉就绪珠）+ 第二签名轨迹技「青冥裂空斩」（高速折返 / Z字斩）
 * - 「聚魂鬼灯」连锁爆破机制妖魔 + 鎏金凤冠绯纱「九尾幻影妖后」+ 中境限时「剑意悬赏」精技微挑战
 * - 宣纸实底「三境化境图鉴」与首屏「已悟化境 X/3」持久化 + 结算「本局剑宗道果」构筑徽章架
 * - 零 0.0s 冷却残影 + 空间指引水平安全钳制 + 桌面 1280×720 顶栏平衡与离线预烘焙双翼画卷 + 900ms 稳帧 DPR 调度
 */

import { getSafeStorage, bindS5Lifecycle } from './storage.js';
import { createSwordAudio } from './audio.js';
import { createSwordGestureController } from './gesture.js';
import {
  loadXianxiaAssets,
  createGlowSprite,
  getBossNodeGeometry,
  getBossSealGeometry,
  drawPaintedBackdrop,
  drawDesktopSideAtmosphere,
  drawUltimateBackdropDim,
  drawTaperedRibbon,
  drawSwordArrayAura,
  drawInvulnWardRing,
  drawSpiritSword,
  drawDemonCrow,
  drawSpiritFox,
  drawNineTailQueen,
  drawPhantomFoxDecoy,
  drawGhostLantern,
  drawDemonCauldron,
  drawCelestialRune,
  drawSwordDemonBoss,
  drawCelestialOrb,
  drawLotusBurstWave,
  drawLotusShield,
  drawLoopChargeRing,
  drawRiftSlashBeam,
  drawSwordVortex,
  drawCelestialDragon,
  drawImpactStar,
  drawForkedLightning,
  drawFrostMandala,
  drawCutInCalligraphy,
  drawSpatialGuides,
  drawUltimateHeavenGate,
  drawCelestialHand,
  drawGuideStar,
  drawTitleStarCompass,
  drawParticlePool,
} from './art.js';

const DESIGN_W = 390;
const DESIGN_H = 844;
const HORIZON_X = 195;
const HORIZON_Y = 276;
const MAX_HEARTS = 3;
const STORAGE_BEST_KEY = 's5_sword_seal_xianxia_best_v5';
const STORAGE_CODEX_KEY = 's5_sword_seal_duos_v1';

const LOTUS_COOLDOWN_DUR = 2.45;
const SHIELD_ACTIVE_DUR = 0.34;
const SHIELD_COOLDOWN_DUR = 2.15;
const SHIELD_PRIME_DUR = 0.22;
const POST_HIT_INVULN_DUR = 0.72;
const VORTEX_COOLDOWN_DUR = 3.8;
const VORTEX_ACTIVE_DUR = 1.1;
const RIFT_SLASH_COOLDOWN_DUR = 5.2;
const ACT1_REQUIRED_KILLS = 12;

// 四阶剑阵（arrayExp 上限 30，1-3 境顺畅飞升七星凌霄！）
const ARRAY_TIERS = [
  { minExp: 0, count: 1, name: '一剑初鸣', short: '一剑' },
  { minExp: 5, count: 3, name: '三才剑阵', short: '三才' },
  { minExp: 12, count: 5, name: '五行剑阵', short: '五行' },
  { minExp: 22, count: 7, name: '七星凌霄', short: '七星' },
];

// 六大「剑宗心法·三选一」构筑池（每条 <=15 字，杜绝 375/390 窄屏单字孤行！）
const BOON_POOL = [
  {
    id: 'lotus_chain',
    glyph: '莲',
    name: '青莲连爆',
    tag: '破云强化',
    desc: '破云范围 +35%，碎甲再爆冲击波',
  },
  {
    id: 'purple_thunder',
    glyph: '雷',
    name: '紫霄雷引',
    tag: '连斩天雷',
    desc: '每 7 连斩召紫霄天雷劈斩妖魔',
  },
  {
    id: 'frost_parry',
    glyph: '霜',
    name: '玄冰返照',
    tag: '弹反控场',
    desc: '完美弹反冻魔 1.8s 并 +30% 灵气',
  },
  {
    id: 'sword_pierce',
    glyph: '贯',
    name: '剑意贯杀',
    tag: '易伤暴击',
    desc: '碎甲易伤升至 ×2.2，必出金光暴击',
  },
  {
    id: 'twin_dragon',
    glyph: '龙',
    name: '双龙护体',
    tag: '续航化龙',
    desc: '即刻回复 1 灵心，剑阵经验 +35%',
  },
  {
    id: 'sword_echo',
    glyph: '剑',
    name: '万剑回响',
    tag: '飞剑齐射',
    desc: '万剑或升阶追加 12 道追踪剑气',
  },
];

// 三大「双修化境」合击羁绊（集齐成对心法自动觉醒！）
const DUO_SYNERGIES = [
  {
    id: 'thunder_lotus',
    pair: ['lotus_chain', 'purple_thunder'],
    glyph: '雷',
    name: '雷莲九爆',
    tag: '双修化境',
    desc: '青莲破甲即召三道紫霄天雷连劈群魔',
  },
  {
    id: 'frost_pierce',
    pair: ['frost_parry', 'sword_pierce'],
    glyph: '魄',
    name: '冰魄断魂',
    tag: '双修化境',
    desc: '弹反冻魔全挂易伤，穿斩必出冰金暴击',
  },
  {
    id: 'dragon_tide',
    pair: ['twin_dragon', 'sword_echo'],
    glyph: '渊',
    name: '龙渊剑潮',
    tag: '双修化境',
    desc: '剑阵升阶或万剑归宗召青金双龙扫荡',
  },
];

const ACTS = [
  {
    seal: '第壹境',
    shortName: '青冥初试',
    name: '壹境 · 青冥初试',
    sub: '御龙穿斩妖鸦 · 破云碎甲 · 莲盾逆杀',
    duration: 26,
    waveGap: 1.95,
    speedMul: 1.12,
    dusk: false,
    storm: false,
    formations: ['crow_stream', 'fox_volley', 'cauldron_vanguard', 'crow_fox_pincer'],
  },
  {
    seal: '第贰境',
    shortName: '鬼鼎镇魔',
    name: '贰境 · 鬼鼎镇魔',
    sub: '赤霞鬼鼎齐射 · 破云破幻 · 弹反返冷',
    duration: 32,
    waveGap: 1.78,
    speedMul: 1.28,
    dusk: true,
    storm: false,
    formations: ['twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'armor_crossfire'],
  },
  {
    seal: '第叁境',
    shortName: '紫霄天劫',
    name: '叁境 · 紫霄天劫',
    sub: '太古魔尊降世 · 破甲斩劫 · 万剑镇霄',
    duration: 999,
    waveGap: 2.70,
    speedMul: 1.34,
    dusk: false,
    storm: true,
    hasBoss: true,
    formations: ['boss_escort_a', 'boss_escort_b'],
  },
  {
    seal: '无尽问道',
    shortName: '九霄剑海',
    name: '无尽 · 九霄剑海',
    sub: '三波悟道心法 · 四波妖尊交替来袭',
    duration: 9999,
    waveGap: 1.95,
    speedMul: 1.32,
    dusk: false,
    storm: true,
    formations: ['armor_crossfire', 'twin_cauldrons', 'fox_cauldron_frost', 'crow_cauldron_thunder', 'lotus_swarm'],
  },
];

function createStageScaler(canvas, designW, designH, maxDpr = 2) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let currentMaxDpr = maxDpr;
  const view = {
    left: 0, top: 0, cssW: designW, cssH: designH,
    dpr: 1, scale: 1, offsetX: 0, offsetY: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, currentMaxDpr);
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
    getMaxDpr() {
      return currentMaxDpr;
    },
    setMaxDpr(nextCap) {
      const clamped = Math.max(1.25, Math.min(maxDpr, nextCap));
      if (Math.abs(clamped - currentMaxDpr) > 0.01) {
        currentMaxDpr = clamped;
        resize();
      }
    },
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
const pipGlCanvas = document.getElementById('pip-gl-canvas');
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
const boonStrip = document.getElementById('boon-strip');
const bossHud = document.getElementById('boss-hud');
const bossHudName = document.getElementById('boss-hud-name');
const bossHpFill = document.getElementById('boss-hp-fill');
const bossStateTag = document.getElementById('boss-state-tag');
const bountyPill = document.getElementById('bounty-pill');
const bountyText = document.getElementById('bounty-text');
const bountyTally = document.getElementById('bounty-tally');
const desktopLegend = document.getElementById('desktop-legend');

const arrayRankLabel = document.getElementById('array-rank-label');
const starsRow = document.getElementById('stars-row');
const btnLotus = document.getElementById('btn-lotus');
const btnShield = document.getElementById('btn-shield');
const lotusCdSweep = document.getElementById('lotus-cd-sweep');
const lotusCdSec = document.getElementById('lotus-cd-sec');
const shieldCdSweep = document.getElementById('shield-cd-sweep');
const shieldCdSec = document.getElementById('shield-cd-sec');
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
const btnDuoCodex = document.getElementById('btn-duo-codex');
const btnStartTouch = document.getElementById('btn-start-touch');
const btnStartGesture = document.getElementById('btn-start-gesture');

const codexOverlay = document.getElementById('codex-overlay');
const codexSummary = document.getElementById('codex-summary');
const codexList = document.getElementById('codex-list');
const btnCloseCodex = document.getElementById('btn-close-codex');

const pauseOverlay = document.getElementById('pause-overlay');
const pauseModeDesc = document.getElementById('pause-mode-desc');
const btnResume = document.getElementById('btn-resume');
const btnPauseCam = document.getElementById('btn-pause-cam');
const btnRestartPause = document.getElementById('btn-restart-pause');

const boonOverlay = document.getElementById('boon-overlay');
const boonStageBadge = document.getElementById('boon-stage-badge');
const boonStageDesc = document.getElementById('boon-stage-desc');
const boonCardsEl = document.getElementById('boon-cards');

const resultOverlay = document.getElementById('result-overlay');
const resultRankSeal = document.getElementById('result-rank-seal');
const resultTitle = document.getElementById('result-title');
const resultSubtitle = document.getElementById('result-subtitle');
const resScore = document.getElementById('res-score');
const resCombo = document.getElementById('res-combo');
const resKills = document.getElementById('res-kills');
const resArray = document.getElementById('res-array');
const resBuildShelf = document.getElementById('res-build-shelf');
const resBuildBadges = document.getElementById('res-build-badges');
const resBest = document.getElementById('res-best');
const btnContinueEndless = document.getElementById('btn-continue-endless');
const btnReplay = document.getElementById('btn-replay');
const btnBackTitle = document.getElementById('btn-back-title');

const storage = getSafeStorage();
const audio = createSwordAudio();
const scaler = createStageScaler(canvas, DESIGN_W, DESIGN_H, 2);
const assets = loadXianxiaAssets();

const glowCyan = createGlowSprite(94, 240, 218);
const glowGold = createGlowSprite(246, 206, 108);
const glowViolet = createGlowSprite(194, 114, 255);
const glowCrimson = createGlowSprite(255, 92, 112);

// 4 步交互式实时剑诀指引（1/4-3/4 全程护体仙气格挡保护，零孤字换行！）
const GUIDE_STEPS = [
  { tag: '指引 1/4 · 御剑', text: '隔空剑指或按住滑屏，御剑划过斩 2 只妖鸦' },
  { tag: '指引 2/4 · 破甲', text: '鬼鼎重甲弹刀！捏指 / 按「青莲破云」或折返斩碎甲' },
  { tag: '指引 3/4 · 弹反', text: '魔弹金环亮起！展掌 / 按「莲盾弹反」或右键逆杀' },
  { tag: '指引 4/4 · 万剑', text: '灵气已满！握拳或点右下「万剑」开启太虚剑雨' },
];
const guideState = { step: 0, done: false, sliceCount: 0, orbPromptTimer: 0 };

// 电影级「万剑归宗」分阶段演武状态机
const ultimateSeq = {
  active: false,
  t: 0,
  dur: 1.65,
  nextSalvo: 0,
  giantSlammed: false,
  swept: 0,
};

// 核心战局状态
let mode = 'title'; // 'title' | 'playing' | 'paused' | 'boon' | 'gameover'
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
let tierAscendTimer = 0;

let lotusCd = 0;
let shieldCd = 0;
let shieldRefundFlash = 0;
let shieldRefundTimerId = 0;
let vortexCd = 0;
let riftSlashCd = 0;
let invulnTimer = 0;
let swordDisruptTimer = 0;
let lastTapDownMs = 0;
let lastTapDownX = 0;
let lastTapDownY = 0;
const lotusShield = {
  timer: 0,
  maxTimer: SHIELD_ACTIVE_DUR,
  elapsed: 0,
  x: DESIGN_W * 0.5,
  y: DESIGN_H * 0.5,
  perfectRefunded: false,
};

let actIdx = 0;
let actTimer = 0;
let bannerTimer = 0;
let miniBossSpawnedInAct = false;
let pendingMiniBossDraftTimer = 0;
let bossSpawnedInAct = false;
let pendingBossSpawnTimer = 0;
let endlessWaveCount = 0;
let endlessBossToggle = 0;
let duskBlend = 0;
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
let bossVictoryTimer = 0;
let pendingBossVictory = false;
let nextEntityId = 1;

// 心法与「双修化境」构筑状态（含持久图鉴记录）
const activeBoons = [];
const boonIdSet = new Set();
const activeDuos = [];
const activeDuoSet = new Set();
const discoveredDuoSet = new Set();
let pendingBoonChoices = [];
let pendingAfterBoon = null;

try {
  const savedDuos = JSON.parse(storage.get(STORAGE_CODEX_KEY, '[]'));
  if (Array.isArray(savedDuos)) {
    for (let i = 0; i < savedDuos.length; i++) {
      const id = savedDuos[i];
      if (DUO_SYNERGIES.some((d) => d.id === id)) discoveredDuoSet.add(id);
    }
  }
} catch (_) {
  // 安全降级忽略异常存档
}

// 事件驱动「周天剑涡」与「青冥裂空斩」轨迹缓冲 + 实时聚气环状态
const loopTrail = [];
const slashTrail = [];
const loopCharge = {
  active: false,
  cx: DESIGN_W * 0.5,
  cy: DESIGN_H * 0.45,
  r: 54,
  progress: 0,
  alpha: 0,
  lastUpdateMs: 0,
};

// 中境「剑意悬赏」限时精技微挑战状态
const BOUNTY_TEMPLATES = [
  { id: 'kills', title: '剑意悬赏 · 6秒诛魔5只', target: 5 },
  { id: 'parry', title: '剑意悬赏 · 完美弹反1次', target: 1 },
  { id: 'crit', title: '剑意悬赏 · 破甲暴击2次', target: 2 },
];
const bountyState = {
  active: false,
  id: '',
  title: '',
  count: 0,
  target: 1,
  timer: 0,
  completed: false,
  fading: false,
  hideTimerId: 0,
};
let act2BountyTriggered = false;
let bountyCycleIdx = 0;

// 剑诀破空字横幅与互斥队列（绝不与 DOM act-banner 重叠！）
const cutInBanner = {
  active: false,
  text: '',
  seal: '',
  color: '#44CBB8',
  golden: false,
  timer: 0,
  maxTimer: 1.0,
};
const cutInQueue = [];

// 飘字节流表（相同提示文案 0.85s 内不重复刷屏）
const floaterLastTime = new Map();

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

// 实时游龙本命飞剑群（最多 7 柄）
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
const riftSlashes = [];
const swordVortexes = [];
const celestialDragons = [];
const shockwaves = [];
const frostMandalas = [];
const lightningArcs = [];
const floaters = [];

const PARTICLE_POOL_SIZE = 220;
const particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
  active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, rot: 0, vrot: 0,
  life: 0, maxLife: 0.6, color: '#5EF0DA', shape: 'star',
}));

const spiritMotes = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 67) % DESIGN_W,
  y: (i * 109) % DESIGN_H,
  vy: 10 + (i % 5) * 4.5,
  phase: i * 0.85,
  r: 1.1 + (i % 3) * 0.65,
  gold: i % 4 === 0,
}));

function hasBoon(id) {
  return boonIdSet.has(id);
}

function hasDuo(id) {
  return activeDuoSet.has(id);
}

function getCompletableDuo(boonId) {
  for (let i = 0; i < DUO_SYNERGIES.length; i++) {
    const duo = DUO_SYNERGIES[i];
    if (activeDuoSet.has(duo.id)) continue;
    const [a, b] = duo.pair;
    if (boonId === a && boonIdSet.has(b) && !boonIdSet.has(a)) return duo;
    if (boonId === b && boonIdSet.has(a) && !boonIdSet.has(b)) return duo;
  }
  return null;
}

function isTutorialProtected() {
  // 仅开局前 3.5 秒缓冲期保护初次上手，彻底杜绝卡教程锁血混过关！
  return actIdx === 0 && actTimer < 3.5 && !guideState.done && guideState.step === 0;
}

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

function clearBossVictoryTimer() {
  if (bossVictoryTimer) {
    window.clearTimeout(bossVictoryTimer);
    bossVictoryTimer = 0;
  }
}

function clearToastTimer() {
  if (toastTimer) {
    window.clearTimeout(toastTimer);
    toastTimer = 0;
  }
}

function updateBestChip() {
  bestChip.textContent = bestScore > 0 ? `道果 · ${bestScore}` : '剑仙道果 · 尚未御剑';
}

function saveDiscoveredDuos() {
  try {
    storage.set(STORAGE_CODEX_KEY, JSON.stringify(Array.from(discoveredDuoSet)));
  } catch (_) {}
}

function updateCodexChip() {
  if (btnDuoCodex) {
    btnDuoCodex.textContent = `已悟化境 ${discoveredDuoSet.size}/${DUO_SYNERGIES.length}`;
  }
}

function renderCodexModal() {
  if (!codexList) return;
  codexSummary.textContent = `已领悟 ${discoveredDuoSet.size}/${DUO_SYNERGIES.length} 门双修化境 · 集齐成对心法自动觉醒`;
  let html = '';
  for (let i = 0; i < DUO_SYNERGIES.length; i++) {
    const duo = DUO_SYNERGIES[i];
    const unlocked = discoveredDuoSet.has(duo.id);
    const bA = BOON_POOL.find((b) => b.id === duo.pair[0]);
    const bB = BOON_POOL.find((b) => b.id === duo.pair[1]);
    html += `
      <div class="codex-item${unlocked ? ' unlocked' : ''}">
        <div class="codex-item-head">
          <div class="codex-item-left">
            <span class="codex-glyph">${duo.glyph}</span>
            <span class="codex-name">${duo.name}</span>
          </div>
          <span class="codex-state">${unlocked ? '已悟化境' : '尚未领悟'}</span>
        </div>
        <div class="codex-recipe">
          <span class="codex-ing">${bA ? bA.name : duo.pair[0]}</span>
          <span>+</span>
          <span class="codex-ing">${bB ? bB.name : duo.pair[1]}</span>
        </div>
        <div class="codex-desc">${duo.desc}</div>
      </div>
    `;
  }
  codexList.innerHTML = html;
}

function openCodexModal() {
  audio.unlock();
  audio.playCodexOpen();
  renderCodexModal();
  codexOverlay.classList.remove('hidden');
}

function closeCodexModal() {
  codexOverlay.classList.add('hidden');
}

function clearBountyHideTimer() {
  if (bountyState.hideTimerId) {
    window.clearTimeout(bountyState.hideTimerId);
    bountyState.hideTimerId = 0;
  }
}

function resetBounty() {
  clearBountyHideTimer();
  bountyState.active = false;
  bountyState.completed = false;
  bountyState.fading = false;
  bountyState.timer = 0;
  bountyState.count = 0;
  bountyPill.classList.add('hidden');
  bountyPill.classList.remove('completed', 'fading');
}

function syncBountyUI() {
  if (!bountyState.active && !bountyState.completed && !bountyState.fading) {
    bountyPill.classList.add('hidden');
    return;
  }
  if (mode !== 'playing') {
    bountyPill.classList.add('hidden');
    return;
  }
  bountyPill.classList.remove('hidden');
  bountyPill.classList.toggle('completed', bountyState.completed);
  bountyPill.classList.toggle('fading', bountyState.fading);
  if (bountyState.completed) {
    bountyText.textContent = '悬赏达成！灵气+35%';
    bountyTally.textContent = '+1200';
  } else {
    const secStr = (Math.ceil(Math.max(0.05, bountyState.timer) * 10) / 10).toFixed(1);
    bountyText.textContent = bountyState.title;
    bountyTally.textContent = `${bountyState.count}/${bountyState.target} · ${secStr}s`;
  }
}

function startMidActBounty(preferredId = null) {
  if (mode !== 'playing') return;
  clearBountyHideTimer();
  let tpl = preferredId ? BOUNTY_TEMPLATES.find((t) => t.id === preferredId) : null;
  if (!tpl) {
    tpl = BOUNTY_TEMPLATES[bountyCycleIdx % BOUNTY_TEMPLATES.length];
    bountyCycleIdx += 1;
  }
  bountyState.active = true;
  bountyState.id = tpl.id;
  bountyState.title = tpl.title;
  bountyState.count = 0;
  bountyState.target = tpl.target;
  bountyState.timer = 6.0;
  bountyState.completed = false;
  bountyState.fading = false;
  bountyPill.classList.remove('completed', 'fading', 'hidden');
  syncBountyUI();
}

function recordBountyEvent(kind, delta = 1) {
  if (!bountyState.active || bountyState.completed || bountyState.id !== kind) return;
  bountyState.count = Math.min(bountyState.target, bountyState.count + delta);
  if (bountyState.count >= bountyState.target) {
    bountyState.active = false;
    bountyState.completed = true;
    bountyState.fading = false;
    addUltCharge(35);
    score += 1200;
    audio.playBountyComplete();
    flashColor = '#FFF2C0';
    flashAlpha = Math.max(flashAlpha, 0.22);
    burstCelestialFX(aim.x, aim.y, '#FFE488', 22);
    spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.36, '悬赏达成！灵气+35%', '#FFF0B8');
    showCutIn('悬赏达成！', '剑赏', true, '#FFE488', 1.02);
    syncBountyUI();
    clearBountyHideTimer();
    bountyState.hideTimerId = window.setTimeout(() => {
      bountyState.hideTimerId = 0;
      bountyState.fading = true;
      syncBountyUI();
      bountyState.hideTimerId = window.setTimeout(() => {
        bountyState.hideTimerId = 0;
        bountyState.completed = false;
        bountyState.fading = false;
        bountyPill.classList.add('hidden');
        bountyPill.classList.remove('completed', 'fading');
      }, 440);
    }, 1250);
    syncHUD();
  } else {
    syncBountyUI();
  }
}

function updateBounty(dt) {
  if (!bountyState.active) return;
  bountyState.timer -= dt;
  if (bountyState.timer <= 0) {
    bountyState.active = false;
    bountyState.timer = 0;
    bountyState.fading = true;
    syncBountyUI();
    clearBountyHideTimer();
    bountyState.hideTimerId = window.setTimeout(() => {
      bountyState.hideTimerId = 0;
      bountyState.fading = false;
      bountyPill.classList.add('hidden');
      bountyPill.classList.remove('fading');
    }, 450);
  } else {
    syncBountyUI();
  }
}

function showToast(msg, durationMs = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearToastTimer();
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
    toastTimer = 0;
  }, durationMs);
}

function activateCutInNow(item) {
  cutInBanner.active = true;
  cutInBanner.text = item.text;
  cutInBanner.seal = item.seal;
  cutInBanner.golden = item.golden;
  cutInBanner.color = item.color;
  cutInBanner.timer = item.duration;
  cutInBanner.maxTimer = item.duration;
}

function showCutIn(text, seal = '剑诀', golden = false, color = '#44CBB8', duration = 0.95) {
  const item = { text, seal, golden, color, duration };
  // 与 DOM act-banner 严格互斥：act-banner 显示期间先入队，待其淡出后再接续播映！
  if (bannerTimer > 0 || cutInBanner.active) {
    const last = cutInQueue[cutInQueue.length - 1];
    if ((!last || last.text !== text) && (!cutInBanner.active || cutInBanner.text !== text)) {
      cutInQueue.push(item);
      if (cutInQueue.length > 4) cutInQueue.shift();
    }
    return;
  }
  activateCutInNow(item);
}

function showActBanner(act, durationSec = 2.0) {
  // 切换境次横幅时立刻清让 Canvas 破空字，确保零重叠！
  cutInBanner.active = false;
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
  const scaledCount = scaler.view.dpr <= 1.5 ? Math.max(5, Math.round(count * 0.68)) : count;
  for (let i = 0; i < scaledCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 75 + Math.random() * 210;
    const c = i % 3 === 0 ? '#FFF0B8' : (i % 4 === 0 ? '#5EF0DA' : primaryColor);
    const shape = i % 2 === 0 ? 'star' : 'petal';
    spawnParticle(x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 35, 3 + Math.random() * 4.2, c, shape, 0.44 + Math.random() * 0.28);
  }
}

// 防重叠、防刷屏飘字（同类提示 0.85s 节流 + >=26px 垂直槽位避让 + 避让顶部横幅区！）
function spawnFloater(x, y, text, color = '#FFF0B8') {
  const isScorePop = /^\+\d+$/.test(text);
  if (!isScorePop) {
    const throttleKey = text.replace(/\s*[+x×]\d[\d.]*.*$/, '').trim() || text;
    const lastT = floaterLastTime.get(throttleKey);
    if (lastT !== undefined && elapsedTime - lastT < 0.85) {
      return;
    }
    floaterLastTime.set(throttleKey, elapsedTime);
  }

  const MIN_Y = 232;
  const MAX_Y = DESIGN_H - 224;
  let fx = Math.max(76, Math.min(DESIGN_W - 76, x));
  let fy = Math.max(MIN_Y, Math.min(MAX_Y, y));

  const collidesAt = (cx, cy) => {
    for (let i = 0; i < floaters.length; i++) {
      const other = floaters[i];
      if (Math.abs(other.x - cx) < 138 && Math.abs(other.y - cy) < 26) return true;
    }
    return false;
  };

  if (collidesAt(fx, fy)) {
    let placed = false;
    for (let step = 1; step <= 6; step++) {
      const downY = fy + step * 26;
      if (downY <= MAX_Y && !collidesAt(fx, downY)) {
        fy = downY;
        placed = true;
        break;
      }
      const upY = fy - step * 26;
      if (upY >= MIN_Y && !collidesAt(fx, upY)) {
        fy = upY;
        placed = true;
        break;
      }
    }
    if (!placed) return;
  }

  floaters.push({ x: fx, y: fy, text, color, life: 0.86, maxLife: 0.86 });
  if (floaters.length > 10) floaters.shift();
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

// 统一调用 art.js 共享求解器，确保魔尊劫眼视觉与碰撞像素级对齐！
function getBossNodePos(boss, nodeIdx) {
  return getBossNodeGeometry(boss, nodeIdx);
}

// 额外释放追踪剑气（「万剑回响」心法触发：12 道追踪剑气贯穿在场妖魔！）
function fireEchoSwordQi(originX, originY, count = 12) {
  const hostile = enemies.filter((e) => e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost');
  for (let k = 0; k < count; k++) {
    const ang = (k / count) * Math.PI * 2;
    const target = hostile.length > 0 ? hostile[k % hostile.length] : null;
    const tx = target ? target.x + (Math.random() - 0.5) * 18 : Math.max(32, Math.min(DESIGN_W - 32, originX + Math.cos(ang) * 170));
    const ty = target ? target.y + (Math.random() - 0.5) * 18 : Math.max(130, Math.min(DESIGN_H - 220, originY + Math.sin(ang) * 170));
    rainBolts.push({
      x0: originX + Math.cos(ang) * 26,
      y0: originY + Math.sin(ang) * 26,
      x1: tx,
      y1: ty,
      t: -k * 0.02,
      dur: 0.24,
      golden: k % 2 === 0,
    });
  }
  audio.playSwordSlice(combo + 3, true);
  let struck = 0;
  const snap = hostile.slice(0, Math.min(hostile.length, 6));
  for (let i = 0; i < snap.length; i++) {
    const e = snap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'boss') {
      damageBoss(e, 1, '万剑回响 +220', 220);
      struck += 1;
    } else {
      hitEnemy(e, Math.atan2(e.y - originY, e.x - originX), 2, true, true, e.armor <= 0);
      struck += 1;
    }
  }
  spawnFloater(originX, originY - 46, `万剑回响 · 十二剑气！`, '#FFF0B8');
  return struck;
}

function clearShieldRefundTimer() {
  if (shieldRefundTimerId) {
    window.clearTimeout(shieldRefundTimerId);
    shieldRefundTimerId = 0;
  }
  btnShield.classList.remove('refund-flash');
}

// 完美弹反 50% 冷却返还时的鎏金瞬充脉冲
function triggerShieldRefundFlash() {
  shieldRefundFlash = 0.56;
  audio.playParryRefund();
  clearShieldRefundTimer();
  btnShield.classList.add('refund-flash');
  shieldRefundTimerId = window.setTimeout(() => {
    btnShield.classList.remove('refund-flash');
    shieldRefundTimerId = 0;
  }, 560);
}

// 双修化境「雷莲九爆」：青莲破甲召唤三道紫霄天雷连劈群魔！
function triggerThunderLotusTriple(originX, originY) {
  const candidates = enemies.filter((e) => e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost');
  audio.playThunderChain();
  const bolts = 3;
  let prevX = originX;
  let prevY = Math.max(64, originY - 120);
  for (let b = 0; b < bolts; b++) {
    const target = candidates.length > 0 ? candidates[b % candidates.length] : null;
    const tx = target ? target.x : Math.max(48, Math.min(DESIGN_W - 48, originX + (b - 1) * 86));
    const ty = target ? target.y : Math.max(150, Math.min(DESIGN_H - 250, originY + (b % 2 === 0 ? -42 : 42)));
    spawnLightningBolt(b === 0 ? tx + (Math.random() - 0.5) * 34 : prevX, b === 0 ? 64 : prevY, tx, ty);
    spawnImpact(tx, ty, { kind: 'gold', scale: 1.28, maxR: 72 });
    burstCelestialFX(tx, ty, '#C77DFF', 12);
    prevX = tx;
    prevY = ty;
    if (target && enemies.indexOf(target) !== -1) {
      if (target.type === 'boss') {
        damageBoss(target, 1, '雷莲九爆 +240', 240);
      } else {
        target.armor = 0;
        hitEnemy(target, Math.PI * 0.5, 3, true, true, true);
      }
    }
  }
  spawnFloater(originX, originY - 48, '化境 · 雷莲九爆！', '#E8B8FF');
}

// 双修化境「龙渊剑潮」：召唤青金双灵龙螺旋席卷战区！
function summonTwinCelestialDragons() {
  for (let i = 0; i < 2; i++) {
    const golden = i === 1;
    celestialDragons.push({
      golden,
      dir: i === 0 ? 1 : -1,
      t: 0,
      dur: 2.45,
      life: 2.45,
      x: DESIGN_W * 0.5 + (i === 0 ? -90 : 90),
      y: DESIGN_H * 0.72,
      angle: -Math.PI * 0.5,
      trail: [],
      hitCooldowns: new Map(),
    });
  }
  audio.playArrayLevelUp();
  spawnFloater(aim.x, aim.y - 52, '化境 · 龙渊双龙出鞘！', '#FFF2BC');
}

function updateCelestialDragons(dt) {
  for (let i = celestialDragons.length - 1; i >= 0; i--) {
    const dr = celestialDragons[i];
    dr.t += dt;
    dr.life = Math.max(0, dr.dur - dr.t);
    if (dr.life <= 0) {
      celestialDragons.splice(i, 1);
      continue;
    }
    const u = dr.t / dr.dur;
    const prevX = dr.x;
    const prevY = dr.y;
    const spin = u * Math.PI * 4.2 * dr.dir + (dr.golden ? Math.PI : 0);
    const rx = 112 + Math.sin(u * Math.PI) * 34;
    const ry = 178 + Math.cos(u * Math.PI * 2) * 30;
    dr.x = DESIGN_W * 0.5 + Math.sin(spin) * rx;
    dr.y = DESIGN_H * 0.44 + Math.cos(spin * 0.75) * ry - u * 54;
    dr.angle = Math.atan2(dr.y - prevY, dr.x - prevX);
    dr.trail.push({ x: dr.x, y: dr.y });
    if (dr.trail.length > 22) dr.trail.shift();

    if (Math.random() < 0.45) {
      spawnParticle(dr.x, dr.y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 2.8, dr.golden ? '#FFF0B8' : '#5EF0DA', 'star', 0.30);
    }

    const snap = enemies.slice();
    for (let k = snap.length - 1; k >= 0; k--) {
      const e = snap[k];
      if (!e || enemies.indexOf(e) === -1) continue;
      if (e.type === 'lotus' || e.type === 'thunder' || e.type === 'frost') continue;
      const lastHit = dr.hitCooldowns.get(e.id) || 0;
      if (elapsedTime - lastHit < 0.36) continue;
      if (e.type === 'boss') {
        // 灵龙亦能斩破魔尊二阶护阵魔符！
        if (e.ritual && e.ritual.active) {
          for (let s = 0; s < e.ritual.seals.length; s++) {
            if (!e.ritual.seals[s].alive) continue;
            const sg = getBossSealGeometry(e, s);
            if (Math.hypot(dr.x - sg.x, dr.y - sg.y) <= sg.r + 34) {
              hitBossRitualSeal(e, s, '双龙破魔符！');
              dr.hitCooldowns.set(e.id, elapsedTime);
            }
          }
        }
        if (Math.hypot(dr.x - e.x, dr.y - e.y) <= 92) {
          dr.hitCooldowns.set(e.id, elapsedTime);
          if (e.armor > 0) {
            e.armor = Math.max(0, e.armor - 2);
            if (e.armor === 0) e.vulnTimer = 2.2;
          }
          damageBoss(e, 1, '龙渊剑潮 +240', 240);
        }
      } else if (Math.hypot(dr.x - e.x, dr.y - e.y) <= 58) {
        dr.hitCooldowns.set(e.id, elapsedTime);
        hitEnemy(e, dr.angle, 3, true, true, true);
      }
    }
  }
}

// ===== 事件驱动零漏判轨迹检测：「周天剑涡」（>=180° 青光蓄力环）+「青冥裂空斩」（高速折返 / Z字斩）=====
function recordLoopSample(x, y, nowMs) {
  const n = loopTrail.length;
  if (n > 0) {
    const last = loopTrail[n - 1];
    if (Math.hypot(x - last.x, y - last.y) < 8) return;
  }
  loopTrail.push({ x, y, t: nowMs });
  const cutoff = nowMs - 980;
  while (loopTrail.length > 0 && loopTrail[0].t < cutoff) {
    loopTrail.shift();
  }
  if (loopTrail.length > 64) loopTrail.shift();
}

function recordSlashSample(x, y, nowMs) {
  const n = slashTrail.length;
  if (n > 0) {
    const last = slashTrail[n - 1];
    if (Math.hypot(x - last.x, y - last.y) < 8) return;
  }
  slashTrail.push({ x, y, t: nowMs });
  const cutoff = nowMs - 460;
  while (slashTrail.length > 0 && slashTrail[0].t < cutoff) {
    slashTrail.shift();
  }
  if (slashTrail.length > 40) slashTrail.shift();
}

function detectAndTriggerSwordVortex(nowMs) {
  if (vortexCd > 0) {
    loopCharge.active = false;
    return false;
  }
  const totalN = loopTrail.length;
  if (totalN < 4) {
    loopCharge.active = false;
    return false;
  }
  const newestT = loopTrail[totalN - 1].t;
  let bestCharge = null;

  // 检查最近 0.96s 内的多个子窗，兼顾低帧率弱机与 8 字单叶回旋（门槛放宽至 >= 6 采样点）
  const startCandidates = [0, Math.max(0, Math.floor(totalN * 0.30)), Math.max(0, Math.floor(totalN * 0.50))];
  for (let cIdx = 0; cIdx < startCandidates.length; cIdx++) {
    const sIdx = startCandidates[cIdx];
    const count = totalN - sIdx;
    if (count < 4) continue;
    if (newestT - loopTrail[sIdx].t > 960) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let sumX = 0;
    let sumY = 0;
    let pathLen = 0;

    for (let i = sIdx; i < totalN; i++) {
      const p = loopTrail[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      sumX += p.x;
      sumY += p.y;
      if (i > sIdx) {
        pathLen += Math.hypot(p.x - loopTrail[i - 1].x, p.y - loopTrail[i - 1].y);
      }
    }

    if (maxX - minX < 46 || maxY - minY < 46 || pathLen < 120) continue;
    const cx = sumX / count;
    const cy = sumY / count;

    let avgR = 0;
    let signedAngle = 0;
    let prevA = Math.atan2(loopTrail[sIdx].y - cy, loopTrail[sIdx].x - cx);
    for (let i = sIdx; i < totalN; i++) {
      const p = loopTrail[i];
      avgR += Math.hypot(p.x - cx, p.y - cy);
      if (i > sIdx) {
        const a = Math.atan2(p.y - cy, p.x - cx);
        let da = a - prevA;
        if (da > Math.PI) da -= Math.PI * 2;
        if (da < -Math.PI) da += Math.PI * 2;
        signedAngle += da;
        prevA = a;
      }
    }
    avgR /= count;
    if (avgR < 24) continue;

    const absAng = Math.abs(signedAngle);
    if (count >= 6 && maxX - minX >= 58 && maxY - minY >= 58 && pathLen >= 190 && avgR >= 26 && absAng >= 4.71) {
      triggerSwordVortex(
        Math.max(58, Math.min(DESIGN_W - 58, cx)),
        Math.max(152, Math.min(DESIGN_H - 240, cy))
      );
      loopTrail.length = 0;
      slashTrail.length = 0;
      loopCharge.active = false;
      loopCharge.alpha = 0;
      return true;
    }

    // 累计绕圈角度超过 180°（PI）即显示半透明青光蓄力环，实时提示「再绕半圈出剑涡」
    if (absAng >= Math.PI) {
      if (!bestCharge || absAng > bestCharge.absAng) {
        bestCharge = {
          cx: Math.max(64, Math.min(DESIGN_W - 64, cx)),
          cy: Math.max(162, Math.min(DESIGN_H - 240, cy)),
          r: Math.max(40, Math.min(72, avgR)),
          progress: Math.min(0.98, absAng / 4.71),
          absAng,
        };
      }
    }
  }

  if (bestCharge) {
    loopCharge.active = true;
    loopCharge.cx = bestCharge.cx;
    loopCharge.cy = bestCharge.cy;
    loopCharge.r = bestCharge.r;
    loopCharge.progress = bestCharge.progress;
    loopCharge.alpha = 0.92;
    loopCharge.lastUpdateMs = nowMs;
  }
  return false;
}

// 第二签名轨迹技检测：「青冥裂空斩」（0.42s 内两段 >=90px 疾速直线轨迹发生 >=135° 锐角折返 / Z字斩！）
function detectAndTriggerRiftSlash(nowMs) {
  if (riftSlashCd > 0) return false;
  const n = slashTrail.length;
  if (n < 3) return false;
  const endPt = slashTrail[n - 1];

  // 找到 420ms 窗口内最早的采样点
  let firstIdx = n - 1;
  while (firstIdx > 0 && endPt.t - slashTrail[firstIdx - 1].t <= 420) {
    firstIdx -= 1;
  }
  if (n - firstIdx < 3) return false;

  // 预计算前缀路径长度，用以校验折返前后两段皆为干净利落的疾斩（排除画圈误判！）
  const cumLen = new Array(n);
  cumLen[firstIdx] = 0;
  for (let i = firstIdx + 1; i < n; i++) {
    cumLen[i] = cumLen[i - 1] + Math.hypot(slashTrail[i].x - slashTrail[i - 1].x, slashTrail[i].y - slashTrail[i - 1].y);
  }

  const startOffsets = [firstIdx, Math.min(n - 3, firstIdx + Math.floor((n - 1 - firstIdx) * 0.25))];
  for (let so = 0; so < startOffsets.length; so++) {
    const s = startOffsets[so];
    const pS = slashTrail[s];
    if (endPt.t - pS.t > 420) continue;

    for (let m = s + 1; m < n - 1; m++) {
      const pM = slashTrail[m];
      const v1x = pM.x - pS.x;
      const v1y = pM.y - pS.y;
      const len1 = Math.hypot(v1x, v1y);
      if (len1 < 90) continue;

      const v2x = endPt.x - pM.x;
      const v2y = endPt.y - pM.y;
      const len2 = Math.hypot(v2x, v2y);
      if (len2 < 90) continue;

      // 直线度校验 >= 0.78，确保与圆弧「周天剑涡」零冲突！
      const segPath1 = Math.max(len1, cumLen[m] - cumLen[s]);
      const segPath2 = Math.max(len2, cumLen[n - 1] - cumLen[m]);
      if (len1 / segPath1 < 0.78 || len2 / segPath2 < 0.78) continue;

      const cosTheta = (v1x * v2x + v1y * v2y) / (len1 * len2);
      // 折返角 >= 135° <=> cosTheta <= -0.7071
      if (cosTheta <= -0.7071) {
        const cx = Math.max(58, Math.min(DESIGN_W - 58, (pM.x + endPt.x) * 0.5));
        const cy = Math.max(150, Math.min(DESIGN_H - 220, (pM.y + endPt.y) * 0.5));
        const angle = Math.atan2(v2y, v2x);
        triggerRiftSlash(cx, cy, angle);
        return true;
      }
    }
  }
  return false;
}

function recordTrajectoryInput(x, y, nowMs) {
  if (mode !== 'playing') return;
  recordLoopSample(x, y, nowMs);
  if (detectAndTriggerSwordVortex(nowMs)) return;
  recordSlashSample(x, y, nowMs);
  detectAndTriggerRiftSlash(nowMs);
}

function triggerRiftSlash(cx, cy, angle) {
  riftSlashCd = RIFT_SLASH_COOLDOWN_DUR;
  slashTrail.length = 0;
  loopTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;

  riftSlashes.push({
    cx,
    cy,
    angle,
    len: 560,
    life: 0.52,
    maxLife: 0.52,
  });
  if (riftSlashes.length > 3) riftSlashes.shift();

  audio.playRiftSlash();
  hitstopTime = Math.max(hitstopTime, 0.045);
  flashColor = '#FFF2C2';
  flashAlpha = Math.max(flashAlpha, 0.24);
  shakeTime = Math.max(shakeTime, 0.22);
  shakeAmp = Math.max(shakeAmp, 7.6);
  spawnImpact(cx, cy, { kind: 'gold', angle, scale: 1.8, maxR: 124 });
  burstCelestialFX(cx, cy, '#5EF0DA', 18);
  burstCelestialFX(cx, cy, '#FFE488', 14);
  showCutIn('青冥裂空斩！', '裂空', true, '#5EF0DA', 0.98);
  matchBossRitualSeal('burst', '折返裂空 · 破魔印！');

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const isNearRift = (px, py, pad = 0) => {
    const dx = px - cx;
    const dy = py - cy;
    const perp = Math.abs(-sinA * dx + cosA * dy);
    const along = Math.abs(cosA * dx + sinA * dy);
    return (perp <= 44 + pad && along <= 260 + pad) || Math.hypot(dx, dy) <= 58 + pad;
  };

  let cleaved = 0;
  const snap = enemies.slice();
  for (let i = snap.length - 1; i >= 0; i--) {
    const e = snap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'lotus' || e.type === 'thunder' || e.type === 'frost') {
      if (isNearRift(e.x, e.y, 16)) {
        hitEnemy(e, angle, 2, true, true, true);
      }
      continue;
    }
    if (e.type === 'boss') {
      if (e.ritual && e.ritual.active) {
        for (let s = 0; s < e.ritual.seals.length; s++) {
          if (!e.ritual.seals[s].alive) continue;
          const sg = getBossSealGeometry(e, s);
          if (isNearRift(sg.x, sg.y, sg.r + 16)) {
            hitBossRitualSeal(e, s, '裂空斩破符！');
            cleaved += 1;
          }
        }
      }
      if (isNearRift(e.x, e.y, 28)) {
        if (e.armor > 0) {
          e.armor = Math.max(0, e.armor - 2);
          audio.playArmorCrack(e.armor === 0);
          if (e.armor === 0) {
            e.vulnTimer = 2.2;
            recordBountyEvent('crit', 1);
            damageBoss(e, 2, '裂空破甲 +420', 420);
          } else {
            spawnFloater(e.x, e.y - 68, `裂空裂甲 (${e.armor}/${e.maxArmor})`, '#FFE488');
          }
        } else {
          damageBoss(e, 2, '裂空斩重创 +420', 420);
        }
        cleaved += 1;
      }
      continue;
    }
    if (!isNearRift(e.x, e.y, e.radius * 0.7)) continue;
    if (e.type === 'lantern') {
      detonateGhostLantern(e, 'rift');
      cleaved += 1;
      continue;
    }
    if (e.armor > 0) {
      e.armor = Math.max(0, e.armor - 3);
      audio.playArmorCrack(e.armor === 0);
      e.hitFlash = 0.18;
      if (e.armor === 0) {
        e.vulnTimer = e.type === 'miniboss' ? 2.6 : 2.2;
        recordBountyEvent('crit', 1);
        detonateArmorShatter(e.x, e.y, false);
        hitEnemy(e, angle, 3, true, true, true);
      } else {
        spawnImpact(e.x, e.y, { kind: 'gold', angle, scale: 1.25, maxR: 68 });
        burstCelestialFX(e.x, e.y, '#FFE488', 12);
        spawnFloater(e.x, e.y - 26, '裂空裂甲！', '#FFE488');
      }
      cleaved += 1;
    } else {
      hitEnemy(e, angle, 4, true, true, true);
      cleaved += 1;
    }
  }

  // 裂空斩专注斩敌破阵；拦截魔弹保留给「青莲剑盾」精准弹反，避免无脑乱划架空弹反机制
  addUltCharge(cleaved > 0 ? 10 : 0);
  spawnFloater(cx, cy - 36, cleaved > 0 ? `青冥裂空斩 · 破敌 x${cleaved}！` : '青冥裂空斩！', '#FFF2BC');
  syncHUD();
}

// 「聚魂鬼灯」连锁爆破机制（剑涡牵引或御剑斩击引爆：清退/震晕周边妖魔 + 恢复 +15% 灵气！）
function detonateGhostLantern(lantern, source = 'slash') {
  const idx = enemies.indexOf(lantern);
  if (idx === -1) return;
  const lx = lantern.x;
  const ly = lantern.y;
  enemies.splice(idx, 1);

  kills += 1;
  registerComboHit();
  recordBountyEvent('kills', 1);
  addArrayExp(1);
  score += 320;
  addUltCharge(15);

  const blastR = source === 'vortex' ? 185 : 155;
  audio.playLanternBlast();
  hitstopTime = Math.max(hitstopTime, 0.038);
  shakeTime = Math.max(shakeTime, 0.22);
  shakeAmp = Math.max(shakeAmp, 7.2);
  flashColor = '#7BF7EC';
  flashAlpha = Math.max(flashAlpha, 0.22);

  lotusWaves.push({ x: lx, y: ly, maxR: blastR, golden: false, life: 0.44, maxLife: 0.44 });
  if (lotusWaves.length > 8) lotusWaves.shift();
  spawnImpact(lx, ly, { kind: 'crimson', scale: 1.75, maxR: blastR });
  burstCelestialFX(lx, ly, '#5EF0DA', 22);
  burstCelestialFX(lx, ly, '#FF5C6C', 14);
  if (source !== 'chain') {
    showCutIn('魂灯爆破！', '鬼灯', false, '#5EF0DA', 0.88);
  }
  spawnFloater(lx, ly - 30, '魂灯爆破！灵气+15%', '#7BF7EC');

  // 范围溅射周围妖魔（连锁引爆邻近鬼灯、震晕并破甲！）
  const snap = enemies.slice();
  for (let i = snap.length - 1; i >= 0; i--) {
    const other = snap[i];
    if (!other || enemies.indexOf(other) === -1) continue;
    if (other.type === 'lotus' || other.type === 'thunder' || other.type === 'frost') continue;
    const dist = Math.hypot(other.x - lx, other.y - ly);
    if (other.type === 'boss') {
      if (other.ritual && other.ritual.active) {
        for (let s = 0; s < other.ritual.seals.length; s++) {
          if (!other.ritual.seals[s].alive) continue;
          const sg = getBossSealGeometry(other, s);
          if (Math.hypot(sg.x - lx, sg.y - ly) <= blastR + sg.r) {
            hitBossRitualSeal(other, s, '魂灯炸魔符！');
          }
        }
      }
      if (dist <= blastR + 58) {
        if (other.armor > 0) {
          other.armor = Math.max(0, other.armor - 2);
          if (other.armor === 0) {
            other.vulnTimer = 2.2;
            recordBountyEvent('crit', 1);
          }
        }
        damageBoss(other, 2, '魂灯爆破 +360', 360);
      }
      continue;
    }
    if (dist <= blastR + other.radius * 0.6) {
      if (other.type === 'lantern') {
        detonateGhostLantern(other, 'chain');
        continue;
      }
      other.stunTimer = Math.max(other.stunTimer, 1.1);
      if (other.armor > 0) {
        other.armor = Math.max(0, other.armor - 2);
        if (other.armor === 0) {
          other.vulnTimer = other.type === 'miniboss' ? 2.6 : 2.2;
          recordBountyEvent('crit', 1);
        }
      }
      hitEnemy(other, Math.atan2(other.y - ly, other.x - lx), 3, true, true, other.armor <= 0);
    }
  }

  // 同步清震爆圈内未弹反敌弹
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    if (!fb || fb.reflected) continue;
    if (Math.hypot(fb.x - lx, fb.y - ly) <= blastR) {
      fireballs.splice(i, 1);
      spawnImpact(fb.x, fb.y, { kind: 'cyan', scale: 0.8, maxR: 42 });
    }
  }
  syncHUD();
}

function triggerSwordVortex(cx, cy) {
  vortexCd = VORTEX_COOLDOWN_DUR;
  swordVortexes.push({
    x: cx,
    y: cy,
    r: 124,
    life: VORTEX_ACTIVE_DUR,
    maxLife: VORTEX_ACTIVE_DUR,
    tickCd: 0.04,
  });
  if (swordVortexes.length > 3) swordVortexes.shift();

  audio.playSwordVortex();
  flashColor = '#7BF7EC';
  flashAlpha = Math.max(flashAlpha, 0.16);
  shakeTime = Math.max(shakeTime, 0.16);
  shakeAmp = Math.max(shakeAmp, 4.8);
  spawnImpact(cx, cy, { kind: 'cyan', scale: 1.45, maxR: 112 });
  burstCelestialFX(cx, cy, '#5EF0DA', 20);
  showCutIn('周天剑涡！', '剑涡', false, '#5EF0DA', 0.92);
  spawnFloater(cx, cy - 42, '周天剑涡 · 聚斩群魔！', '#9BF9F0');
  matchBossRitualSeal('vortex', '画圈剑涡 · 破魔印！');
}

function updateSwordVortexes(dt) {
  for (let i = swordVortexes.length - 1; i >= 0; i--) {
    const v = swordVortexes[i];
    v.life -= dt;
    if (v.life <= 0) {
      swordVortexes.splice(i, 1);
      continue;
    }

    // 持续向中心牵引周边非 Boss 妖魔（「聚魂鬼灯」强磁吸引入即爆！）
    const pullSnap = enemies.slice();
    for (let k = 0; k < pullSnap.length; k++) {
      const e = pullSnap[k];
      if (!e || enemies.indexOf(e) === -1) continue;
      if (e.type === 'boss' || e.type === 'miniboss' || e.type === 'lotus' || e.type === 'thunder' || e.type === 'frost') continue;
      const dx = v.x - e.x;
      const dy = v.y - e.y;
      const d = Math.hypot(dx, dy);
      const maxPullR = e.type === 'lantern' ? v.r * 1.62 : v.r * 1.42;
      if (d > 10 && d <= maxPullR) {
        const pull = Math.min(1, dt * (e.type === 'lantern' ? 7.4 : 5.2));
        e.laneX += ((v.x - HORIZON_X) / Math.max(0.35, 0.24 + e.z * 0.86) - e.laneX) * pull * 0.65;
        e.laneY += ((v.y - HORIZON_Y) / Math.max(0.35, 0.24 + e.z * 0.86) - e.laneY) * pull * 0.65;
        e.x += dx * pull * 0.72;
        e.y += dy * pull * 0.72;
      }
      if (e.type === 'lantern' && d <= v.r * 0.82) {
        detonateGhostLantern(e, 'vortex');
      }
    }

    v.tickCd -= dt;
    if (v.tickCd <= 0) {
      v.tickCd = 0.24;
      const snap = enemies.slice();
      for (let k = snap.length - 1; k >= 0; k--) {
        const e = snap[k];
        if (!e || enemies.indexOf(e) === -1) continue;
        if (e.type === 'lotus' || e.type === 'thunder' || e.type === 'frost') continue;
        if (e.type === 'boss') {
          if (e.ritual && e.ritual.active) {
            for (let s = 0; s < e.ritual.seals.length; s++) {
              if (!e.ritual.seals[s].alive) continue;
              const sg = getBossSealGeometry(e, s);
              if (Math.hypot(sg.x - v.x, sg.y - v.y) <= v.r + sg.r) {
                hitBossRitualSeal(e, s, '剑涡碎魔符！');
              }
            }
          }
          if (Math.hypot(e.x - v.x, e.y - v.y) <= v.r + 68 && e.armor <= 0) {
            damageBoss(e, 1, '周天剑涡 +180', 180);
          }
          continue;
        }
        if (Math.hypot(e.x - v.x, e.y - v.y) <= v.r + 24) {
          if (e.type === 'lantern') {
            detonateGhostLantern(e, 'vortex');
          } else {
            hitEnemy(e, Math.atan2(e.y - v.y, e.x - v.x), 2, false, true, e.type === 'fox_decoy');
          }
        }
      }
    }
  }
}

// 自动紫霄天雷劈斩随机妖魔（七星凌霄高连斩 / 「紫霄雷引」心法每 7 连斩触发！）
function strikeAutoSkyLightning(label = '紫霄天雷！') {
  const candidates = enemies.filter((e) => e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost');
  if (candidates.length === 0) return;
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  const topX = Math.max(40, Math.min(DESIGN_W - 40, target.x + (Math.random() - 0.5) * 60));
  spawnLightningBolt(topX, 68, target.x, target.y);
  spawnImpact(target.x, target.y, { kind: 'gold', scale: 1.25, maxR: 72 });
  burstCelestialFX(target.x, target.y, '#C77DFF', 14);
  audio.playThunderChain();
  if (target.type === 'boss') {
    const aliveNode = target.nodes.find((n) => n.alive);
    if (aliveNode) {
      aliveNode.alive = false;
      damageBoss(target, 1, `${label} +260`, 260);
    } else {
      damageBoss(target, 1, `${label} +260`, 260);
    }
  } else {
    target.armor = 0;
    hitEnemy(target, Math.PI * 0.5, 4, true, true, true);
    spawnFloater(target.x, target.y - 34, label, '#E5B8FF');
  }
}

function addArrayExp(delta) {
  const prevTier = currentTierIdx;
  const scaledDelta = delta > 0 && hasBoon('twin_dragon') ? delta * 1.35 : delta;
  arrayExp = Math.max(0, Math.min(30, arrayExp + scaledDelta));
  currentTierIdx = getTierForExp(arrayExp);
  if (currentTierIdx > peakTierIdx) peakTierIdx = currentTierIdx;

  if (currentTierIdx > prevTier) {
    const tier = ARRAY_TIERS[currentTierIdx];
    const isSevenStar = currentTierIdx === 3;
    tierAscendTimer = isSevenStar ? 0.35 : 0.24;

    if (isSevenStar) {
      audio.playSevenStarAscend();
      showCutIn('七星凌霄 · 化龙！', '七星', true, '#FFE488', 1.25);
      flashColor = '#FFF2C0';
      flashAlpha = 0.40;
      hitstopTime = Math.max(hitstopTime, 0.055);
      shakeTime = Math.max(shakeTime, 0.28);
      shakeAmp = Math.max(shakeAmp, 7.5);
      spawnImpact(aim.x, aim.y, { kind: 'gold', scale: 2.0, maxR: 124 });
      burstCelestialFX(aim.x, aim.y, '#FFF0B8', 30);
    } else {
      audio.playArrayLevelUp();
      showCutIn(`${tier.name}！`, '剑阵', true, '#E6BE68', 1.05);
      flashColor = '#7BF7EC';
      flashAlpha = 0.24;
      spawnImpact(aim.x, aim.y, { kind: 'gold', scale: 1.5, maxR: 88 });
      burstCelestialFX(aim.x, aim.y, '#5EF0DA', 18);
    }

    for (let i = 0; i < tier.count; i++) {
      const sw = spiritSwords[i];
      if (sw.trail.length === 0) {
        const a = (i * Math.PI * 2) / tier.count;
        sw.x = aim.x + Math.cos(a) * 34;
        sw.y = aim.y + Math.sin(a) * 34;
        sw.vx = Math.cos(a) * 200;
        sw.vy = Math.sin(a) * 200;
      }
    }

    if (hasBoon('sword_echo')) {
      fireEchoSwordQi(aim.x, aim.y, 12);
    }
    if (hasDuo('dragon_tide')) {
      summonTwinCelestialDragons();
    }
  }
}

// 换境「剑宗心法·三选一」与「双修化境」择道系统
function renderBoonStrip() {
  if ((activeBoons.length === 0 && activeDuos.length === 0) || mode !== 'playing') {
    boonStrip.classList.add('hidden');
    return;
  }
  let html = '';
  for (let i = 0; i < activeDuos.length; i++) {
    const d = activeDuos[i];
    html += `<div class="boon-chip duo-chip" title="双修化境 · ${d.name}：${d.desc}"><span class="boon-chip-glyph">${d.glyph}</span><span class="boon-chip-name">${d.name}</span><span class="boon-chip-meta">化境</span></div>`;
  }
  for (let i = 0; i < activeBoons.length; i++) {
    const b = activeBoons[i];
    html += `<div class="boon-chip" title="${b.name}：${b.desc}"><span class="boon-chip-glyph">${b.glyph}</span><span class="boon-chip-name">${b.name}</span><span class="boon-chip-meta">${b.tag}</span></div>`;
  }
  boonStrip.innerHTML = html;
  boonStrip.classList.remove('hidden');
}

function sampleThreeBoons() {
  const unpicked = BOON_POOL.filter((b) => !boonIdSet.has(b.id));
  const pool = unpicked.length >= 3 ? unpicked.slice() : BOON_POOL.slice();

  // 优先纳入可凑成「双修化境」的心法，确保玩家自然体验合击构筑乐趣！
  const duoCandidates = pool.filter((b) => !!getCompletableDuo(b.id));
  const chosen = [];
  if (duoCandidates.length > 0) {
    const pick = duoCandidates[Math.floor(Math.random() * duoCandidates.length)];
    chosen.push(pick);
  }
  const rest = pool.filter((b) => !chosen.includes(b));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = rest[i];
    rest[i] = rest[j];
    rest[j] = tmp;
  }
  while (chosen.length < 3 && rest.length > 0) {
    chosen.push(rest.shift());
  }
  // 打乱三张卡位置避免总是第一张
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = chosen[i];
    chosen[i] = chosen[j];
    chosen[j] = tmp;
  }
  return chosen;
}

function openBoonSelection(stageBadge, stageDesc, onSelected) {
  pendingBoonChoices = sampleThreeBoons();
  pendingAfterBoon = onSelected;
  mode = 'boon';
  fireballs.length = 0; // 过境净场，绝不让残留魔弹在选心法后偷袭玩家
  loopTrail.length = 0;
  slashTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;
  resetBounty();
  gesture.setPaused(true, false);
  actBanner.classList.add('hidden');
  bannerTimer = 0;
  cutInBanner.active = false;
  guidePanel.classList.add('hidden');
  boonStrip.classList.add('hidden');
  desktopLegend.classList.add('hidden');

  boonStageBadge.textContent = stageBadge;
  boonStageDesc.textContent = stageDesc;

  boonCardsEl.innerHTML = '';
  pendingBoonChoices.forEach((b, idx) => {
    const owned = boonIdSet.has(b.id);
    const completableDuo = getCompletableDuo(b.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = completableDuo ? 'boon-card can-duo' : 'boon-card';
    btn.dataset.boonIdx = String(idx);
    btn.innerHTML = `
      <span class="boon-seal">${b.glyph}</span>
      <div class="boon-body">
        <div class="boon-head-row">
          <span class="boon-name">${b.name}${owned ? ' · 精进' : ''}</span>
          <span class="boon-tag">${b.tag}</span>
        </div>
        <div class="boon-desc">${b.desc}${owned ? '（再修 +1200 剑功并补灵气）' : ''}</div>
        ${completableDuo ? `<div class="boon-duo-badge">★ 可成化境 · ${completableDuo.name}</div>` : ''}
      </div>
      <span class="boon-key">${idx + 1}</span>
    `;
    btn.addEventListener('click', () => chooseBoon(idx));
    boonCardsEl.appendChild(btn);
  });

  boonOverlay.classList.remove('hidden');
}

function checkDuoAwakenings() {
  let newlyAwakened = null;
  for (let i = 0; i < DUO_SYNERGIES.length; i++) {
    const duo = DUO_SYNERGIES[i];
    if (activeDuoSet.has(duo.id)) continue;
    if (boonIdSet.has(duo.pair[0]) && boonIdSet.has(duo.pair[1])) {
      activeDuoSet.add(duo.id);
      activeDuos.push(duo);
      if (!discoveredDuoSet.has(duo.id)) {
        discoveredDuoSet.add(duo.id);
        saveDiscoveredDuos();
        updateCodexChip();
      }
      newlyAwakened = duo;
    }
  }
  if (newlyAwakened) {
    audio.playDuoAwaken();
    flashColor = '#FFF2C0';
    flashAlpha = 0.36;
    shakeTime = Math.max(shakeTime, 0.24);
    shakeAmp = Math.max(shakeAmp, 6.5);
    spawnImpact(DESIGN_W * 0.5, DESIGN_H * 0.44, { kind: 'gold', scale: 1.9, maxR: 132 });
    burstCelestialFX(DESIGN_W * 0.5, DESIGN_H * 0.44, '#FFE488', 28);
    showCutIn(`双修化境 · ${newlyAwakened.name}`, '化境', true, '#FFE488', 1.45);
    showToast(`化境觉醒「${newlyAwakened.name}」：${newlyAwakened.desc}`, 2800);
    if (newlyAwakened.id === 'dragon_tide') {
      summonTwinCelestialDragons();
    }
  }
  return newlyAwakened;
}

function chooseBoon(index) {
  if (mode !== 'boon') return;
  const chosen = pendingBoonChoices[index];
  if (!chosen) return;

  audio.unlock();
  audio.playBoonSelect();

  const alreadyOwned = boonIdSet.has(chosen.id);
  if (!alreadyOwned) {
    boonIdSet.add(chosen.id);
    activeBoons.push(chosen);
  } else {
    score += 1200;
    addUltCharge(35);
  }

  // 即时心法收益
  if (chosen.id === 'twin_dragon') {
    if (hearts < MAX_HEARTS) {
      hearts += 1;
      spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.48, '双龙护体 · 灵心 +1！', '#7BF7EC');
    } else {
      addArrayExp(4);
      score += 600;
      spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.48, '双龙护体 · 剑阵飞升！', '#FFF0B8');
    }
  }

  boonOverlay.classList.add('hidden');
  pendingBoonChoices = [];
  const cb = pendingAfterBoon;
  pendingAfterBoon = null;

  mode = 'playing';
  invulnTimer = Math.max(invulnTimer, 0.9);
  if (gesture.isActive()) {
    gesture.setPaused(false);
  }
  const awakened = checkDuoAwakenings();
  renderBoonStrip();
  if (!awakened) {
    showToast(`已修「${chosen.name}」· ${chosen.tag}`, 2200);
  }
  if (cb) cb();
  syncHUD(true);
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
  lotusDeg: -1,
  shieldDeg: -1,
  lotusSecText: '',
  shieldSecText: '',
  lotusPulse: false,
  shieldPulse: false,
  guideKey: '',
  bossVisible: false,
  bossKind: '',
  bossPct: -1,
  bossTag: '',
  bossTagMode: '',
  legendVisible: false,
};

function syncBossHUD(force = false) {
  const boss = mode === 'playing'
    ? (enemies.find((e) => e.type === 'boss') || enemies.find((e) => e.type === 'miniboss'))
    : null;
  const vis = !!boss;
  if (force || hudCache.bossVisible !== vis) {
    hudCache.bossVisible = vis;
    bossHud.classList.toggle('hidden', !vis);
    document.body.classList.toggle('has-boss-hud', vis);
  }
  if (!boss) return;

  const isMini = boss.type === 'miniboss';
  if (force || hudCache.bossKind !== boss.type) {
    hudCache.bossKind = boss.type;
    bossHud.classList.toggle('miniboss', isMini);
    bossHudName.textContent = isMini ? '九尾幻影妖后' : '太古魔尊';
  }

  const pct = Math.max(0, Math.min(100, Math.round((boss.hp / boss.maxHp) * 100)));
  if (force || hudCache.bossPct !== pct) {
    hudCache.bossPct = pct;
    bossHpFill.style.width = pct + '%';
  }

  let tagText = '';
  let tagMode = 'armor';
  if (isMini) {
    const decoysLeft = enemies.filter((e) => e.type === 'fox_decoy').length;
    if (decoysLeft > 0) {
      tagText = `幻影迷阵 ×${decoysLeft} · 破云破幻`;
      tagMode = 'ritual';
    } else if (boss.armor > 0) {
      tagText = '妖后护甲 · 须破云';
      tagMode = 'armor';
    } else if (boss.vulnTimer > 0) {
      tagText = `碎甲易伤 ×${hasBoon('sword_pierce') ? '2.2' : '1.6'}`;
      tagMode = 'vuln';
    } else {
      tagText = '真身破防 · 速斩';
      tagMode = 'open';
    }
  } else if (boss.ritual && boss.ritual.active) {
    const req = getBossCurrentCallout(boss);
    tagText = req
      ? `亮印【${req.short}】 ${boss.ritual.timer.toFixed(1)}s`
      : `紫霄破劫阵 ${boss.ritual.timer.toFixed(1)}s`;
    tagMode = 'ritual';
  } else if (boss.armor > 0) {
    tagText = '紫霄魔甲 · 须破云';
    tagMode = 'armor';
  } else if (boss.vulnTimer > 0) {
    tagText = `碎甲易伤 ×${hasBoon('sword_pierce') ? '2.2' : '1.6'}`;
    tagMode = 'vuln';
  } else {
    tagText = boss.phase2 ? '二阶狂暴 · 斩劫眼' : '破甲可斩劫眼';
    tagMode = 'open';
  }

  if (force || hudCache.bossTag !== tagText || hudCache.bossTagMode !== tagMode) {
    hudCache.bossTag = tagText;
    hudCache.bossTagMode = tagMode;
    bossStateTag.textContent = tagText;
    bossStateTag.classList.toggle('vuln', tagMode === 'vuln');
    bossStateTag.classList.toggle('ritual', tagMode === 'ritual');
    bossStateTag.classList.toggle('open', tagMode === 'open');
  }
}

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
    showToast('四式剑诀已通，尽展青冥剑仙风采！', 2400);
  } else if (guideState.step === 1) {
    if (!enemies.some((e) => e.type === 'cauldron')) {
      enemies.push(createEnemyEntity('cauldron', 0, -24, 0.78, 0.28, { fireDelay: 3.6 }));
    }
  } else if (guideState.step === 2) {
    guideState.orbPromptTimer = 0.45;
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
  let nextWaveText = act.name;
  if (actIdx === 0) {
    const leftSec = Math.max(0, Math.ceil(act.duration - actTimer));
    const killGoal = Math.min(kills, ACT1_REQUIRED_KILLS);
    nextWaveText = killGoal < ACT1_REQUIRED_KILLS
      ? `${act.name} · 诛魔 ${killGoal}/${ACT1_REQUIRED_KILLS}`
      : `${act.name} · ${leftSec}s`;
  } else if (actIdx === 1) {
    nextWaveText = miniBossSpawnedInAct ? '贰境 · 九尾妖后' : `${act.name} · ${Math.max(0, Math.ceil(16.5 - actTimer))}s`;
  } else if (actIdx === 3 && endlessWaveCount > 0) {
    nextWaveText = `无尽 · 第 ${endlessWaveCount} 波`;
  }
  if (force || hudCache.waveText !== nextWaveText) {
    hudCache.waveText = nextWaveText;
    wavePill.textContent = nextWaveText;
  }
  if (force || hudCache.combo !== combo) {
    hudCache.combo = combo;
    if (combo >= 2 && mode === 'playing') {
      comboBadge.textContent = `连斩 x${combo}`;
      comboBadge.classList.remove('hidden');
    } else {
      comboBadge.classList.add('hidden');
    }
  }

  // 青莲破云 按钮扇形倒计时与 0.1s 精确读秒（严禁出现 0.0s 残影！）
  const lc = lotusCd > 0.05;
  if (force || hudCache.lotusCool !== lc) {
    hudCache.lotusCool = lc;
    btnLotus.classList.toggle('cooling', lc);
    lotusCdSec.classList.toggle('hidden', !lc);
  }
  const lDeg = lc ? Math.min(360, Math.max(0, Math.round((lotusCd / LOTUS_COOLDOWN_DUR) * 360))) : 0;
  if (force || hudCache.lotusDeg !== lDeg) {
    hudCache.lotusDeg = lDeg;
    lotusCdSweep.style.setProperty('--cd-deg', `${lDeg}deg`);
  }
  const lSec = lc ? `${(Math.ceil(lotusCd * 10) / 10).toFixed(1)}s` : '';
  if (force || hudCache.lotusSecText !== lSec) {
    hudCache.lotusSecText = lSec;
    lotusCdSec.textContent = lSec;
  }

  // 莲盾弹反 按钮扇形倒计时与 0.1s 精确读秒（严禁出现 0.0s 残影！）
  const sc = shieldCd > 0.05;
  if (force || hudCache.shieldCool !== sc) {
    hudCache.shieldCool = sc;
    btnShield.classList.toggle('cooling', sc);
    shieldCdSec.classList.toggle('hidden', !sc);
  }
  const sDeg = sc ? Math.min(360, Math.max(0, Math.round((shieldCd / SHIELD_COOLDOWN_DUR) * 360))) : 0;
  if (force || hudCache.shieldDeg !== sDeg) {
    hudCache.shieldDeg = sDeg;
    shieldCdSweep.style.setProperty('--cd-deg', `${sDeg}deg`);
  }
  const sSec = sc ? `${(Math.ceil(shieldCd * 10) / 10).toFixed(1)}s` : '';
  if (force || hudCache.shieldSecText !== sSec) {
    hudCache.shieldSecText = sSec;
    shieldCdSec.textContent = sSec;
  }

  const hasArmoredThreat = enemies.some((e) => (e.armor > 0 && e.z > 0.22) || e.type === 'fox_decoy');
  const lp = ((!guideState.done && guideState.step === 1) || hasArmoredThreat) && lotusCd <= 0;
  if (force || hudCache.lotusPulse !== lp) {
    hudCache.lotusPulse = lp;
    btnLotus.classList.toggle('guide-pulse', lp);
  }
  const incomingOrb = fireballs.some((fb) => !fb.reflected && fb.z >= 0.48);
  const sp = ((!guideState.done && guideState.step === 2) || incomingOrb) && shieldCd <= 0;
  if (force || hudCache.shieldPulse !== sp) {
    hudCache.shieldPulse = sp;
    btnShield.classList.toggle('guide-pulse', sp);
  }
  const showLegend = mode === 'playing';
  if (force || hudCache.legendVisible !== showLegend) {
    hudCache.legendVisible = showLegend;
    desktopLegend.classList.toggle('hidden', !showLegend);
  }
  syncGuideUI(force);
  syncBossHUD(force);
  renderHeartsHUD(force);
  renderStarsHUD(force);
  renderUltHUD(force);
}

// 隔空四式道家手印控制器
const gesture = createSwordGestureController({
  videoEl,
  pipCanvas,
  pipGlCanvas,
  pipTagEl: pipTag,
  designW: DESIGN_W,
  designH: DESIGN_H,
  onAim(x, y, isSwordSeal, tension = 0) {
    aim.inputMode = 'gesture';
    if (x !== null && y !== null) {
      const clamped = clampAim(x, y);
      aim.tx = clamped.x;
      aim.ty = clamped.y;
      if (mode === 'playing') {
        recordTrajectoryInput(clamped.x, clamped.y, performance.now());
      }
    }
    aim.swordSealBonus = isSwordSeal;
    aim.tension = tension;
  },
  onLotusBurst(x, y, isSwordSeal) {
    if (mode !== 'playing') return;
    aim.tx = x;
    aim.ty = y;
    aim.swordSealBonus = isSwordSeal;
    const t = resolveLotusAimTarget(x, y, 120);
    triggerLotusBurst(t.x, t.y, isSwordSeal);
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
      document.body.classList.add('has-pip');
      btnCamToggle.classList.add('active');
      showToast(message, 2500);
    } else if (state === 'ready') {
      if (mode === 'playing') {
        pipWrap.classList.remove('hidden');
        document.body.classList.add('has-pip');
        gestureHint.classList.remove('hidden');
      } else {
        pipWrap.classList.add('hidden');
        document.body.classList.remove('has-pip');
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
      document.body.classList.remove('has-pip');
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
  clearBossVictoryTimer();
  clearShieldRefundTimer();
  pendingBossVictory = false;
  score = 0;
  hearts = MAX_HEARTS;
  ultCharge = 0;
  combo = 0;
  maxCombo = 0;
  kills = 0;
  arrayExp = 0;
  currentTierIdx = 0;
  peakTierIdx = 0;
  tierAscendTimer = 0;
  lotusCd = 0;
  shieldCd = 0;
  shieldRefundFlash = 0;
  vortexCd = 0;
  riftSlashCd = 0;
  invulnTimer = 0;
  swordDisruptTimer = 0;
  lastTapDownMs = 0;
  lastActiveSwipeMs = 0;
  activePointerId = null;
  pointerDownPos = null;
  pointerMovedDist = 0;
  lotusShield.timer = 0;
  lotusShield.elapsed = 0;
  lotusShield.perfectRefunded = false;

  activeBoons.length = 0;
  boonIdSet.clear();
  activeDuos.length = 0;
  activeDuoSet.clear();
  pendingBoonChoices = [];
  pendingAfterBoon = null;
  boonOverlay.classList.add('hidden');
  boonStrip.classList.add('hidden');
  codexOverlay.classList.add('hidden');
  resetBounty();
  act2BountyTriggered = false;
  bountyCycleIdx = 0;

  actIdx = 0;
  actTimer = 0;
  bannerTimer = 0;
  miniBossSpawnedInAct = false;
  pendingMiniBossDraftTimer = 0;
  bossSpawnedInAct = false;
  pendingBossSpawnTimer = 0;
  endlessWaveCount = 0;
  endlessBossToggle = 0;
  duskBlend = 0;
  stormBlend = 0;
  slowMoTimer = 0;

  formationIdx = 0;
  waveTimer = 0.45;
  shakeTime = 0;
  flashAlpha = 0;
  hitstopTime = 0;
  cutInBanner.active = false;
  cutInQueue.length = 0;
  floaterLastTime.clear();
  loopTrail.length = 0;
  slashTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;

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
  riftSlashes.length = 0;
  swordVortexes.length = 0;
  celestialDragons.length = 0;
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
  audio.setMusicAct(0);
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
  boonOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  showActBanner(ACTS[0], guideState.done ? 1.85 : 1.35);
  syncHUD(true);
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    document.body.classList.add('has-pip');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
  } else {
    document.body.classList.remove('has-pip');
  }
  if (enableCamera && !gesture.isActive() && !gesture.isStarting()) {
    gesture.start().finally(() => lifecycle.wake());
  }
}

function continueEndless() {
  lifecycle.wake();
  clearBossVictoryTimer();
  pendingBossVictory = false;
  audio.unlock();
  audio.startMusic();
  audio.setMusicAct(2);
  actIdx = 3;
  actTimer = 0;
  endlessWaveCount = 0;
  endlessBossToggle = 0;
  pendingBossSpawnTimer = 0;
  hearts = MAX_HEARTS;
  invulnTimer = 1.0;
  mode = 'playing';
  resultOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudBottom.classList.remove('hidden');
  if (gesture.isActive()) {
    pipWrap.classList.remove('hidden');
    document.body.classList.add('has-pip');
    gestureHint.classList.remove('hidden');
    gesture.setPaused(false);
  } else {
    document.body.classList.remove('has-pip');
  }
  renderBoonStrip();
  showActBanner(ACTS[3], 1.85);
  syncHUD(true);
}

function openPause() {
  if (mode !== 'playing') return;
  mode = 'paused';
  loopTrail.length = 0;
  slashTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;
  bountyPill.classList.add('hidden');
  desktopLegend.classList.add('hidden');
  gesture.setPaused(true);
  pauseOverlay.classList.remove('hidden');
}

function closePause() {
  if (mode !== 'paused') return;
  mode = 'playing';
  pauseOverlay.classList.add('hidden');
  gesture.setPaused(false);
  syncBountyUI();
  syncHUD(true);
}

function renderSettlementBuildShelf() {
  if (!resBuildBadges) return;
  let html = '';
  for (let i = 0; i < activeDuos.length; i++) {
    const d = activeDuos[i];
    html += `<span class="build-badge duo"><span class="bb-glyph">${d.glyph}</span><span>化境 · ${d.name}</span></span>`;
  }
  for (let i = 0; i < activeBoons.length; i++) {
    const b = activeBoons[i];
    html += `<span class="build-badge"><span class="bb-glyph">${b.glyph}</span><span>${b.name}</span></span>`;
  }
  if (!html) {
    html = '<span class="build-badge-empty">一剑破局 · 通壹境即悟剑宗心法</span>';
  }
  resBuildBadges.innerHTML = html;
}

function finishGame(isVictory = false) {
  clearBossVictoryTimer();
  clearShieldRefundTimer();
  clearToastTimer();
  toastEl.classList.add('hidden');
  resetBounty();
  pendingBossVictory = false;
  mode = 'gameover';
  loopTrail.length = 0;
  slashTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;
  audio.stopMusic();
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  boonStrip.classList.add('hidden');
  bossHud.classList.add('hidden');
  desktopLegend.classList.add('hidden');
  document.body.classList.remove('has-boss-hud');
  document.body.classList.remove('has-pip');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  guidePanel.classList.add('hidden');
  boonOverlay.classList.add('hidden');
  codexOverlay.classList.add('hidden');

  if (score > bestScore) {
    bestScore = score;
    storage.set(STORAGE_BEST_KEY, String(bestScore));
  }
  updateBestChip();

  // 科学标定战功段位（8000 / 20000 / 38000 / 60000），全文案严控 <=16 字零孤字折行！
  let rank = '初出剑童';
  let sub = '滑屏升七星阵，破云碎甲更易破局！';
  if (isVictory) {
    if (score >= 60000) {
      rank = '太虚剑圣';
      sub = '紫霄伏魔，七星化龙纵横九霄！';
    } else if (score >= 38000) {
      rank = '九霄剑尊';
      sub = '紫霄伏魔，七星凌霄气贯长虹！';
    } else if (score >= 20000) {
      rank = '青莲剑仙';
      sub = '御剑化龙，群煞伏诛道果初成！';
    } else {
      rank = '青冥真传';
      sub = '剑破紫霄，已证御剑诛魔大道！';
    }
  } else {
    if (score >= 38000) {
      rank = '浴血剑仙';
      sub = '虽折戟魔潮，剑意已震九霄！';
    } else if (score >= 20000) {
      rank = '砺锋剑修';
      sub = '金环亮起启莲盾，必可逆杀伏魔！';
    } else if (score >= 8000) {
      rank = '青冥剑徒';
      sub = '善用破云碎甲与莲盾，再战必胜！';
    } else {
      rank = '初出剑童';
      sub = '滑屏升七星阵，破云碎甲更易破局！';
    }
  }

  resultRankSeal.textContent = rank;
  resultTitle.textContent = isVictory ? '紫霄伏魔大捷' : '灵心耗尽';
  resultSubtitle.textContent = sub;
  resScore.textContent = String(score);
  resCombo.textContent = String(maxCombo);
  resKills.textContent = String(kills);
  resArray.textContent = ARRAY_TIERS[peakTierIdx].name;
  renderSettlementBuildShelf();
  resBest.textContent = `历次最高：${bestScore}`;
  btnContinueEndless.classList.toggle('hidden', !isVictory);
  resultOverlay.classList.remove('hidden');
}

function backToTitle() {
  clearBossVictoryTimer();
  clearShieldRefundTimer();
  clearToastTimer();
  toastEl.classList.add('hidden');
  resetBounty();
  pendingBossVictory = false;
  mode = 'title';
  loopTrail.length = 0;
  slashTrail.length = 0;
  loopCharge.active = false;
  loopCharge.alpha = 0;
  audio.stopMusic();
  audio.setMusicAct(0);
  gesture.setPaused(true);
  hudTop.classList.add('hidden');
  hudBottom.classList.add('hidden');
  comboBadge.classList.add('hidden');
  boonStrip.classList.add('hidden');
  bossHud.classList.add('hidden');
  desktopLegend.classList.add('hidden');
  document.body.classList.remove('has-boss-hud');
  document.body.classList.remove('has-pip');
  pipWrap.classList.add('hidden');
  actBanner.classList.add('hidden');
  guidePanel.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  boonOverlay.classList.add('hidden');
  codexOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  titleOverlay.classList.remove('hidden');
  duskBlend = 0;
  stormBlend = 0;
  updateBestChip();
  updateCodexChip();
}

// 敌妖与仙缘实体生成（含第贰/叁境与无尽机制妖魔「聚魂鬼灯」）
function createEnemyEntity(type, laneX, laneY, speedMul, zStart = 0.14, extra = {}) {
  const speedBase = type === 'fox'
    ? 0.22
    : (type === 'cauldron'
      ? 0.132
      : (type === 'lantern'
        ? 0.135
        : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 0.14 : 0.195)));
  const hp = type === 'cauldron' ? 5 : (type === 'fox_decoy' ? 3 : 1);
  const armor = type === 'cauldron' ? 5 : 0;
  const fireDelay = type === 'cauldron'
    ? (extra.fireDelay !== undefined ? extra.fireDelay : (1.35 + Math.random() * 0.55))
    : (type === 'fox' || type === 'fox_decoy' ? (extra.fireDelay !== undefined ? extra.fireDelay : (1.28 + Math.random() * 0.55)) : 99);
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
    vulnTimer: 0,
    frostMarked: 0,
    radius: type === 'cauldron' ? 38 : (type === 'lantern' ? 34 : (type === 'thunder' || type === 'frost' || type === 'lotus' ? 30 : 32)),
    fireballTimer: fireDelay,
    hitFlash: 0,
    sliceCooldown: 0,
    stunTimer: 0,
  };
}

// 第贰境小首领：「九尾幻影妖后」（1 真身 + 2 幻影分身，青莲破云瞬灭幻影并破甲易伤！）
function spawnNineTailQueen() {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const old = enemies[i];
    if (old.type !== 'boss' && old.type !== 'miniboss') {
      burstCelestialFX(old.x, old.y, '#FF9E6B', 8);
      enemies.splice(i, 1);
    }
  }
  const queenId = nextEntityId++;
  enemies.push({
    id: queenId,
    type: 'miniboss',
    laneX: 0,
    laneY: 8,
    x: HORIZON_X,
    y: HORIZON_Y - 70,
    z: 0.20,
    targetZ: 0.56,
    vz: 0.28,
    entryT: 0,
    phase: 0,
    hp: 18,
    maxHp: 18,
    armor: 5,
    maxArmor: 5,
    vulnTimer: 0,
    frostMarked: 0,
    radius: 56,
    fireballTimer: 1.65,
    hitFlash: 0,
    sliceCooldown: 0,
    stunTimer: 0,
  });

  // 左右各召一尊半透明「幽冥幻影」护翼分身
  [-1, 1].forEach((side, idx) => {
    enemies.push({
      id: nextEntityId++,
      type: 'fox_decoy',
      ownerId: queenId,
      decoySide: side,
      laneX: side * 116,
      laneY: 34,
      x: HORIZON_X + side * 110,
      y: HORIZON_Y + 34,
      z: 0.50,
      vz: 0,
      phase: idx * Math.PI,
      hp: 3,
      maxHp: 3,
      armor: 0,
      maxArmor: 0,
      vulnTimer: 0,
      frostMarked: 0,
      radius: 36,
      fireballTimer: 1.7 + idx * 0.75,
      hitFlash: 0,
      sliceCooldown: 0,
      stunTimer: 0,
    });
  });

  audio.playActBanner();
  flashColor = '#FFB88A';
  flashAlpha = 0.24;
  showCutIn('九尾幻影妖后！', '妖后', true, '#FF946E', 1.25);
  showToast('九尾妖后现身！青莲破云瞬灭幻影并碎甲', 2800);
  syncBossHUD(true);
}

function spawnBoss() {
  // 魔尊降世：清退场上残留小怪与鬼鼎，令 1.32x 太古魔尊自雷云垂降独霸天穹！
  for (let i = enemies.length - 1; i >= 0; i--) {
    const old = enemies[i];
    if (old.type !== 'boss') {
      burstCelestialFX(old.x, old.y, '#C77DFF', 10);
      spawnImpact(old.x, old.y, { kind: 'cyan', scale: 0.85, maxR: 48 });
      enemies.splice(i, 1);
    }
  }
  for (let i = fireballs.length - 1; i >= 0; i--) {
    if (!fireballs[i].reflected) fireballs.splice(i, 1);
  }

  const nodes = [
    { ang: -Math.PI * 0.5, alive: true, r: 21, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 2) / 3, alive: true, r: 21, cd: 0 },
    { ang: -Math.PI * 0.5 + (Math.PI * 4) / 3, alive: true, r: 21, cd: 0 },
  ];
  enemies.push({
    id: nextEntityId++,
    type: 'boss',
    laneX: 0,
    laneY: 44,
    x: HORIZON_X,
    y: HORIZON_Y - 110,
    entryT: 0,
    z: 0.22,
    targetZ: 0.62,
    vz: 0.24,
    phase: 0,
    hp: 44,
    maxHp: 44,
    armor: 6,
    maxArmor: 6,
    vulnTimer: 0,
    frostMarked: 0,
    armorTimer: 7.2,
    phase2: false,
    ritualStage: 0,
    ritual: {
      active: false,
      timer: 0,
      maxTimer: 5.8,
      parryBreaks: 0,
      orbStep: 0,
      cooldown: 11.5,
      seq: [],
      stepIdx: 0,
      seals: [
        { alive: false, r: 25, hitFlash: 0 },
        { alive: false, r: 25, hitFlash: 0 },
      ],
    },
    radius: 76,
    nodes,
    fireballTimer: 1.75,
    hitFlash: 0,
    stunTimer: 0,
  });
  showCutIn('太古魔尊降世！', '天劫', true, '#C77DFF', 1.15);
  showToast('青莲破云碎魔甲，金环亮起莲盾逆杀！', 2800);
  syncBossHUD(true);
}

// 魔尊亮印对诀字典：隔空手印与触屏/键鼠轨迹（画圈、折返、破云、莲盾）双向精准对应
const BOSS_RITUAL_SIGILS = {
  burst: {
    kind: 'burst',
    glyph: '破',
    short: '破云·折返',
    name: '青莲破云',
    camTip: '捏指 或 折返划斩 破印！',
    touchTip: '折返划斩 或 点「破云」破印！',
    color: '#FFE082',
    ring: '#FF9E44',
  },
  vortex: {
    kind: 'vortex',
    glyph: '涡',
    short: '剑涡·画圈',
    name: '周天剑涡',
    camTip: '握拳聚剑 或 画圈剑涡 破印！',
    touchTip: '画一整圈「周天剑涡」破印！',
    color: '#7BF7EC',
    ring: '#2EE6C8',
  },
  shield: {
    kind: 'shield',
    glyph: '盾',
    short: '御守·莲盾',
    name: '青莲御守',
    camTip: '开掌御守 破印！',
    touchTip: '点「御守」或轻点弹反破印！',
    color: '#D8B4FF',
    ring: '#C77DFF',
  },
};

function getBossCurrentCallout(boss) {
  if (!boss || !boss.ritual || !boss.ritual.active) return null;
  const seq = boss.ritual.seq || [];
  const idx = boss.ritual.stepIdx || 0;
  if (idx >= seq.length) return null;
  return BOSS_RITUAL_SIGILS[seq[idx]] || null;
}

function resetCooldownForSigil(kind) {
  if (kind === 'burst') {
    lotusCd = 0;
    riftSlashCd = 0;
  } else if (kind === 'vortex') {
    vortexCd = 0;
  } else if (kind === 'shield') {
    shieldCd = 0;
  }
}

function matchBossRitualSeal(kind, hitLabel) {
  const boss = enemies.find((e) => e.type === 'boss' && e.ritual && e.ritual.active);
  if (!boss) return false;
  const req = getBossCurrentCallout(boss);
  if (!req) return false;
  if (req.kind !== kind) {
    // 结错法印：受魔印反震，扣减 0.65s 倒计时并严厉警示，绝不允许胡乱乱按蒙混！
    boss.ritual.timer = Math.max(0.15, boss.ritual.timer - 0.65);
    audio.playArmorCrack(false);
    shakeTime = Math.max(shakeTime, 0.14);
    shakeAmp = Math.max(shakeAmp, 5.2);
    flashColor = '#FF5C6C';
    flashAlpha = Math.max(flashAlpha, 0.18);
    spawnFloater(boss.x, boss.y - 72, `印诀不合！须【${req.short}】`, '#FF9BAE');
    syncBossHUD(true);
    return false;
  }

  const total = boss.ritual.seq.length;
  boss.ritual.stepIdx += 1;
  boss.hitFlash = 0.24;
  audio.playArmorCrack(true);
  spawnLightningBolt(aim.x, aim.y, boss.x, boss.y);
  spawnImpact(boss.x, boss.y + 18, { kind: 'gold', scale: 1.65, maxR: 112 });
  burstCelestialFX(boss.x, boss.y, req.color, 26);
  score += 460;
  addUltCharge(16);
  registerComboHit();

  if (boss.ritual.stepIdx >= total) {
    shatterBossRitual(boss, '以印破劫！');
  } else {
    // 为下一道法印顺畅清零冷却并续时 +1.3s，拒绝 CD 死锁！
    boss.ritual.timer = Math.min(boss.ritual.maxTimer, boss.ritual.timer + 1.35);
    const nextReq = getBossCurrentCallout(boss);
    if (nextReq) resetCooldownForSigil(nextReq.kind);
    if (boss.ritual.seals[0] && boss.ritual.seals[0].alive) boss.ritual.seals[0].alive = false;
    spawnFloater(boss.x, boss.y - 68, `${hitLabel || '随印破劫！'} (${boss.ritual.stepIdx}/${total})`, req.color);
    if (nextReq) {
      showToast(`再结【${nextReq.name}】：${gesture.isActive() ? nextReq.camTip : nextReq.touchTip}`, 2200);
    }
  }
  syncBossHUD(true);
  syncHUD();
  return true;
}

// 太古魔尊二阶/三阶签名高潮：「紫霄亮印 · 破劫对诀」（Boss 依次亮出手印，玩家跟随结印或画圈/折返破劫！）
function startBossRitual(boss) {
  if (!boss || !boss.ritual || boss.ritual.active) return;
  const isFinalStage = (boss.ritualStage || 0) >= 2;
  const seq = isFinalStage ? ['vortex', 'burst', 'shield'] : ['burst', 'vortex'];
  boss.ritual.active = true;
  boss.ritual.timer = isFinalStage ? 7.4 : 5.8;
  boss.ritual.maxTimer = boss.ritual.timer;
  boss.ritual.parryBreaks = 0;
  boss.ritual.orbStep = 0;
  boss.ritual.seq = seq;
  boss.ritual.stepIdx = 0;
  boss.ritual.seals[0].alive = true;
  boss.ritual.seals[0].hitFlash = 0;
  boss.ritual.seals[1].alive = true;
  boss.ritual.seals[1].hitFlash = 0;
  boss.fireballTimer = 4.8;

  // 亮印开始立刻清零首印对应技能冷却，保证公平畅爽
  resetCooldownForSigil(seq[0]);

  audio.playThunderChain();
  flashColor = '#C77DFF';
  flashAlpha = 0.28;
  shakeTime = Math.max(shakeTime, 0.25);
  shakeAmp = Math.max(shakeAmp, 6.5);
  showCutIn('魔尊亮印！', '破劫', true, '#D072FF', 1.15);
  const firstReq = BOSS_RITUAL_SIGILS[seq[0]];
  showToast(`随印破劫【${firstReq.name}】：${gesture.isActive() ? firstReq.camTip : firstReq.touchTip}`, 3000);
  syncBossHUD(true);
}

function shatterBossRitual(boss, reasonLabel = '剑仙破劫！') {
  if (!boss || !boss.ritual || !boss.ritual.active) return;
  boss.ritual.active = false;
  boss.ritual.timer = 0;
  boss.ritual.cooldown = 12.0;
  boss.ritual.seals[0].alive = false;
  boss.ritual.seals[1].alive = false;

  boss.armor = 0;
  boss.vulnTimer = 3.2;
  boss.stunTimer = 3.0;
  boss.fireballTimer = 2.8;

  audio.playRitualBreak();
  flashColor = '#FFF4C8';
  flashAlpha = 0.44;
  hitstopTime = Math.max(hitstopTime, 0.085);
  shakeTime = 0.38;
  shakeAmp = 12.0;
  addUltCharge(40);
  spawnImpact(boss.x, boss.y, { kind: 'gold', scale: 2.3, maxR: 165 });
  burstCelestialFX(boss.x, boss.y, '#FFE488', 38);
  spawnLightningBolt(boss.x, 48, boss.x, boss.y);
  showCutIn(reasonLabel, '破劫', true, '#FFE488', 1.38);
  damageBoss(boss, 5, '以印破劫 +1500！', 1500, true);
  syncBossHUD(true);
}

function hitBossRitualSeal(boss, sealIdx, hitLabel = '破护阵魔符！') {
  if (!boss || !boss.ritual || !boss.ritual.active) return false;
  const seal = boss.ritual.seals[sealIdx];
  if (!seal || !seal.alive) return false;
  const g = getBossSealGeometry(boss, sealIdx);
  seal.alive = false;

  audio.playArmorCrack(true);
  spawnImpact(g.x, g.y, { kind: 'gold', scale: 1.45, maxR: 86 });
  burstCelestialFX(g.x, g.y, '#FFE488', 22);
  score += 360;
  addUltCharge(14);
  registerComboHit();

  const remaining = boss.ritual.seals.filter((s) => s.alive).length;
  if (remaining === 0) {
    shatterBossRitual(boss, '剑仙破劫！');
  } else {
    spawnFloater(g.x, g.y - 24, `${hitLabel} (1/2)`, '#FFE488');
  }
  syncHUD();
  return true;
}

function spawnFormation(name, speedMul) {
  if (enemies.length >= 14) return;
  switch (name) {
    case 'tutorial_crows': {
      for (let i = 0; i < 3; i++) {
        const u = i - 1;
        enemies.push(createEnemyEntity('crow', u * 110, -44 + Math.abs(u) * 56, speedMul * 0.78, 0.20 + i * 0.03, { phase: i * 0.8 }));
      }
      break;
    }
    case 'crow_stream': {
      const flip = Math.random() > 0.5 ? 1 : -1;
      for (let i = 0; i < 5; i++) {
        const u = (i - 2) / 2;
        enemies.push(createEnemyEntity('crow', flip * u * 165, -76 + Math.abs(u) * 140, speedMul, 0.20 + i * 0.03, { phase: i * 0.7 }));
      }
      break;
    }
    case 'fox_volley': {
      enemies.push(createEnemyEntity('fox', -112, -52, speedMul, 0.18, { fireDelay: 1.35 }));
      enemies.push(createEnemyEntity('fox', 112, -52, speedMul, 0.18, { fireDelay: 1.85 }));
      enemies.push(createEnemyEntity('crow', 0, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', -72, 68, speedMul, 0.15));
      enemies.push(createEnemyEntity('crow', 72, 68, speedMul, 0.15));
      break;
    }
    case 'cauldron_vanguard': {
      enemies.push(createEnemyEntity('cauldron', 0, -24, speedMul, 0.20, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('crow', -124, -66, speedMul, 0.18));
      enemies.push(createEnemyEntity('crow', 124, -66, speedMul, 0.18));
      enemies.push(createEnemyEntity('fox', 0, 74, speedMul, 0.16, { fireDelay: 1.7 }));
      break;
    }
    case 'crow_fox_pincer': {
      enemies.push(createEnemyEntity('thunder', 0, -12, speedMul, 0.18));
      enemies.push(createEnemyEntity('fox', -122, -46, speedMul, 0.17, { fireDelay: 1.3 }));
      enemies.push(createEnemyEntity('fox', 122, -46, speedMul, 0.17, { fireDelay: 1.75 }));
      enemies.push(createEnemyEntity('cauldron', -64, 58, speedMul, 0.16, { fireDelay: 1.95 }));
      enemies.push(createEnemyEntity('crow', 86, 62, speedMul, 0.16));
      break;
    }
    case 'twin_cauldrons': {
      enemies.push(createEnemyEntity('cauldron', -106, -30, speedMul, 0.18, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('cauldron', 106, -30, speedMul, 0.18, { fireDelay: 2.15 }));
      enemies.push(createEnemyEntity('lantern', 0, -28, speedMul, 0.20));
      enemies.push(createEnemyEntity('crow', -54, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', 54, -96, speedMul, 0.17));
      enemies.push(createEnemyEntity('frost', 0, 66, speedMul, 0.16));
      break;
    }
    case 'fox_cauldron_frost': {
      enemies.push(createEnemyEntity('cauldron', 0, -64, speedMul, 0.18, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('fox', -122, 24, speedMul, 0.17, { fireDelay: 1.35 }));
      enemies.push(createEnemyEntity('fox', 122, 24, speedMul, 0.17, { fireDelay: 1.85 }));
      enemies.push(createEnemyEntity('lantern', -64, -18, speedMul, 0.19));
      enemies.push(createEnemyEntity('frost', 0, 88, speedMul, 0.15));
      break;
    }
    case 'crow_cauldron_thunder': {
      enemies.push(createEnemyEntity('cauldron', -112, 34, speedMul, 0.18, { fireDelay: 1.65 }));
      enemies.push(createEnemyEntity('cauldron', 112, 34, speedMul, 0.18, { fireDelay: 2.25 }));
      enemies.push(createEnemyEntity('thunder', 0, -45, speedMul, 0.18));
      enemies.push(createEnemyEntity('lantern', 64, -22, speedMul, 0.19));
      enemies.push(createEnemyEntity('crow', -62, -90, speedMul, 0.17));
      enemies.push(createEnemyEntity('crow', 62, -90, speedMul, 0.17));
      break;
    }
    case 'armor_crossfire': {
      enemies.push(createEnemyEntity('cauldron', -108, -42, speedMul, 0.18, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('cauldron', 108, -42, speedMul, 0.18, { fireDelay: 2.05 }));
      enemies.push(createEnemyEntity('lantern', 0, -14, speedMul, 0.20));
      enemies.push(createEnemyEntity('fox', 0, 56, speedMul, 0.18, { fireDelay: 1.3 }));
      enemies.push(createEnemyEntity('crow', -70, 84, speedMul, 0.16));
      enemies.push(createEnemyEntity('crow', 70, 84, speedMul, 0.16));
      break;
    }
    case 'lotus_swarm': {
      enemies.push(createEnemyEntity('lotus', -112, -38, speedMul, 0.18));
      enemies.push(createEnemyEntity('cauldron', 74, -44, speedMul, 0.18, { fireDelay: 1.55 }));
      enemies.push(createEnemyEntity('lantern', 0, 14, speedMul, 0.19));
      for (let i = 0; i < 4; i++) {
        enemies.push(createEnemyEntity('crow', -54 + i * 58, -82 + (i % 2) * 102, speedMul, 0.16 + i * 0.02));
      }
      enemies.push(createEnemyEntity('fox', 90, 74, speedMul, 0.17, { fireDelay: 1.4 }));
      break;
    }
    case 'boss_escort_a': {
      enemies.push(createEnemyEntity('cauldron', -118, 72, speedMul, 0.17, { fireDelay: 1.85 }));
      enemies.push(createEnemyEntity('lantern', 0, 82, speedMul, 0.19));
      enemies.push(createEnemyEntity('crow', 124, 78, speedMul, 0.17));
      if (!enemies.some((e) => e.type === 'thunder' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('thunder', (Math.random() > 0.5 ? 1 : -1) * 102, -52, speedMul, 0.16));
      }
      break;
    }
    case 'boss_escort_b': {
      enemies.push(createEnemyEntity('fox', -122, 60, speedMul, 0.17, { fireDelay: 1.4 }));
      enemies.push(createEnemyEntity('fox', 122, 60, speedMul, 0.17, { fireDelay: 1.85 }));
      enemies.push(createEnemyEntity('lantern', -68, 92, speedMul, 0.19));
      if (hearts < MAX_HEARTS && Math.random() < 0.45 && !enemies.some((e) => e.type === 'frost' || e.type === 'lotus')) {
        enemies.push(createEnemyEntity('lotus', 0, 96, speedMul, 0.16));
      } else {
        enemies.push(createEnemyEntity('crow', 0, 88, speedMul, 0.18));
      }
      break;
    }
    default: {
      enemies.push(createEnemyEntity('crow', (Math.random() - 0.5) * 240, -60 + Math.random() * 140, speedMul));
    }
  }
}

function spawnFireball(fromX, fromY, fromBoss = false, speedMul = 1.0, kind = 'demon', targetOffsetX = 0) {
  const baseVz = kind === 'fox' ? 0.56 : (fromBoss ? 0.54 : 0.52);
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

function registerComboHit() {
  combo += 1;
  if (combo > maxCombo) maxCombo = combo;
  if (hasBoon('purple_thunder') && combo > 0 && combo % 7 === 0) {
    strikeAutoSkyLightning('紫霄雷引！');
  } else if (currentTierIdx >= 3 && combo >= 5 && combo % 5 === 0) {
    strikeAutoSkyLightning('七星天雷！');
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
      registerComboHit();
      recordBountyEvent('kills', 1);
      addArrayExp(1);
      score += 180;
      cleared += 1;
    }
  }
  addUltCharge(18);
  spawnFloater(originX, originY - 26, `神雷诛魔 x${Math.max(1, cleared)}`, '#FFF0B8');
  syncHUD();
}

function triggerFrostSlow(x, y, dur = 4.6, label = '玄冰缓时 4.6s') {
  audio.playFrostSlow();
  slowMoTimer = Math.max(slowMoTimer, dur);
  flashColor = '#9BF9F0';
  flashAlpha = 0.22;
  showCutIn('玄冰剑境！', '霜诀', false, '#5EF0DA', 0.95);
  frostMandalas.push({ x, y, life: 0.88, maxLife: 0.88 });
  if (frostMandalas.length > 4) frostMandalas.shift();
  spawnImpact(x, y, { kind: 'cyan', scale: 1.35, maxR: 92 });
  burstCelestialFX(x, y, '#7BF7EC', 20);
  spawnFloater(x, y - 24, label, '#9BF9F0');
  addUltCharge(14);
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
    score += 240;
    spawnFloater(x, y - 24, '仙莲增阵 +240', '#FFF0B8');
  }
  addUltCharge(15);
  syncHUD();
}

function damageBoss(boss, amount, label, pts, pierceArmor = false) {
  if (boss.armor > 0 && !pierceArmor) {
    boss.armor = Math.max(0, boss.armor - 1);
    boss.hitFlash = 0.16;
    audio.playArmorCrack(boss.armor === 0);
    if (boss.armor === 0) {
      boss.vulnTimer = 2.0;
      spawnFloater(boss.x, boss.y - 68, '魔甲破碎！乘胜斩劫眼', '#FFE488');
    } else {
      spawnFloater(boss.x, boss.y - 68, `魔甲格挡 (${boss.armor}/${boss.maxArmor})`, '#C5B8E8');
    }
    return;
  }
  const isIceCrit = boss.frostMarked > 0 && hasDuo('frost_pierce');
  const vulnMul = isIceCrit ? 1.85 : (boss.vulnTimer > 0 ? (hasBoon('sword_pierce') ? 1.75 : 1.45) : 1.0);
  const finalDmg = Math.min(5, Math.max(1, Math.round(amount * vulnMul)));
  const finalPts = Math.round(pts * vulnMul);

  boss.hp = Math.max(0, boss.hp - finalDmg);
  boss.hitFlash = 0.22;
  boss.stunTimer = Math.max(boss.stunTimer, 0.42);
  shakeTime = 0.24;
  shakeAmp = vulnMul > 1 ? 9.0 : 7.2;
  hitstopTime = Math.max(hitstopTime, vulnMul > 1 ? 0.055 : 0.042);
  score += finalPts;
  registerComboHit();
  if (vulnMul > 1) recordBountyEvent('crit', 1);
  addUltCharge(10);
  const popLabel = isIceCrit ? `冰魄暴击 · ${label}` : (vulnMul > 1 ? `破甲暴击 · ${label}` : label);
  spawnFloater(boss.x, boss.y - 54, popLabel, isIceCrit ? '#9BF9F0' : '#FFF0B8');
  spawnImpact(boss.x, boss.y, { kind: 'gold', scale: vulnMul > 1 ? 1.75 : 1.45, maxR: 92, angle: -0.6 });
  burstCelestialFX(boss.x, boss.y, isIceCrit ? '#7BF7EC' : (vulnMul > 1 ? '#FFE488' : '#C77DFF'), 24);

  if (boss.hp <= 0) {
    const idx = enemies.indexOf(boss);
    if (idx !== -1) enemies.splice(idx, 1);
    kills += 1;
    recordBountyEvent('kills', 1);
    flashColor = '#FFF0B8';
    flashAlpha = 0.42;
    audio.playUltimate();
    burstCelestialFX(boss.x, boss.y, '#FFF0B8', 42);

    if (actIdx === 3) {
      // 无尽问道击败太古魔尊：丰厚悬赏并继续无尽！
      score += 2400;
      if (hearts < MAX_HEARTS) hearts += 1;
      else addArrayExp(4);
      showCutIn('再斩魔尊！', '问道', true, '#FFE488', 1.35);
      showToast('再斩太古魔尊！灵心回复，继续无尽问道', 2600);
      syncHUD(true);
      return;
    }

    score += 1800;
    showCutIn('魔尊伏诛！', '飞升', true, '#E6BE68', 1.35);
    syncHUD(true);
    clearBossVictoryTimer();
    pendingBossVictory = true;
    bossVictoryTimer = window.setTimeout(() => {
      bossVictoryTimer = 0;
      if (mode === 'playing' && pendingBossVictory) {
        finishGame(true);
      }
    }, 950);
    return;
  }

  const hpRatio = boss.hp / boss.maxHp;
  if ((boss.ritualStage || 0) === 0 && hpRatio <= 0.65) {
    boss.ritualStage = 1;
    boss.phase2 = true;
    boss.armor = boss.maxArmor;
    boss.vulnTimer = 0;
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    startBossRitual(boss);
  } else if ((boss.ritualStage || 0) === 1 && hpRatio <= 0.30) {
    boss.ritualStage = 2;
    boss.armor = boss.maxArmor;
    boss.vulnTimer = 0;
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    startBossRitual(boss);
  }

  const anyAlive = boss.nodes.some((n) => n.alive);
  if (!anyAlive) {
    for (let i = 0; i < boss.nodes.length; i++) boss.nodes[i].alive = true;
    showToast('太古魔尊重聚三枚劫眼，再破一轮！', 2200);
  }
  syncHUD();
}

function addUltCharge(delta) {
  if (ultimateSeq.active) return;
  ultCharge = Math.min(100, ultCharge + delta);
}

function detonateArmorShatter(originX, originY, isSecondaryChain = false) {
  const waveR = isSecondaryChain ? 136 : 114;
  lotusWaves.push({ x: originX, y: originY, maxR: waveR, golden: true, life: 0.44, maxLife: 0.44 });
  if (lotusWaves.length > 8) lotusWaves.shift();
  spawnImpact(originX, originY, { kind: 'gold', scale: isSecondaryChain ? 1.7 : 1.45, maxR: waveR });
  burstCelestialFX(originX, originY, '#FFF0B8', 22);
  if (!isSecondaryChain) {
    addUltCharge(18);
  }

  const snap = enemies.slice();
  for (let i = snap.length - 1; i >= 0; i--) {
    const other = snap[i];
    if (!other || enemies.indexOf(other) === -1 || other.type === 'boss') continue;
    if (other.type === 'lotus' || other.type === 'thunder' || other.type === 'frost') continue;
    if (Math.hypot(other.x - originX, other.y - originY) <= waveR) {
      if (other.armor > 0) {
        other.armor = 0;
        other.vulnTimer = 2.2;
      }
      hitEnemy(other, Math.atan2(other.y - originY, other.x - originX), isSecondaryChain ? 3 : 2, true, true, false);
    }
  }
}

// Sekiro 级「完美弹反」：退还 50% CD + 鎏金瞬充脉冲 + 冰魄断魂化境冻魔易伤 + 紫霄破劫阵双弹反破阵！
function handlePerfectParry(fb, silent = false) {
  if (!fb || fb.reflected) return false;
  fb.reflected = true;
  fb.super = true;
  fb.vz = -1.42;

  if (!lotusShield.perfectRefunded) {
    lotusShield.perfectRefunded = true;
    shieldCd = Math.max(0, shieldCd - SHIELD_COOLDOWN_DUR * 0.5);
    triggerShieldRefundFlash();
  }

  if (!silent) {
    audio.playPerfectParry();
    hitstopTime = Math.max(hitstopTime, 0.075);
    shakeTime = 0.24;
    shakeAmp = 7.8;
    flashColor = '#FFF0B8';
    flashAlpha = 0.28;
    showCutIn('完美逆杀！', '弹反', true, '#FFE488', 0.96);
  }

  slowMoTimer = Math.max(slowMoTimer, 1.35);
  spawnImpact(fb.x, fb.y, { kind: 'gold', scale: 1.65, maxR: 102 });
  burstCelestialFX(fb.x, fb.y, '#FFF0B8', 24);

  const hasFrostBoon = hasBoon('frost_parry');
  const hasFrostDuo = hasDuo('frost_pierce');
  const spiritGain = hasFrostBoon ? 30 : 22;
  addUltCharge(spiritGain);
  score += 420;
  registerComboHit();
  recordBountyEvent('parry', 1);

  if (hasFrostBoon) {
    frostMandalas.push({ x: fb.x, y: fb.y, life: 0.85, maxLife: 0.85 });
    if (frostMandalas.length > 4) frostMandalas.shift();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost') {
        e.stunTimer = Math.max(e.stunTimer, 1.8);
        if (hasFrostDuo) {
          e.vulnTimer = Math.max(e.vulnTimer, 2.6);
          e.frostMarked = Math.max(e.frostMarked || 0, 2.6);
        }
      }
    }
    if (hasFrostDuo) {
      spawnFloater(fb.x, fb.y - 28, '冰魄断魂 · 冻魔全挂易伤！', '#9BF9F0');
    } else {
      spawnFloater(fb.x, fb.y - 28, `完美逆杀 · 冻魔 灵气+${spiritGain}%`, '#9BF9F0');
    }
  } else {
    spawnFloater(fb.x, fb.y - 26, `完美逆杀！冷却减半 +${spiritGain}%`, '#FFF2B2');
  }

  // 魔尊「紫霄破劫阵」蓄力期间，2 次完美弹反亦可直接震碎紫霄阵！
  const boss = enemies.find((e) => e.type === 'boss' && e.ritual && e.ritual.active);
  if (boss) {
    boss.ritual.parryBreaks += 1;
    if (boss.ritual.parryBreaks >= 2) {
      shatterBossRitual(boss, '剑仙破劫！');
    } else {
      spawnFloater(boss.x, boss.y - 68, '完美弹反破阵 (1/2)！', '#FFF0B8');
    }
  }

  advanceGuide(2);
  syncHUD();
  return true;
}

// 提前 / 非黄金窗格挡：「化解煞气」安全消弹，无追踪反杀与冷却返还，凸显时机掌控感！
function handleEarlyBlock(fb, silent = false) {
  if (!fb || fb.reflected) return false;
  const idx = fireballs.indexOf(fb);
  if (idx !== -1) fireballs.splice(idx, 1);

  if (!silent) {
    audio.playLotusShield();
    shakeTime = Math.max(shakeTime, 0.09);
    shakeAmp = Math.max(shakeAmp, 3.0);
    flashColor = '#7BF7EC';
    flashAlpha = Math.max(flashAlpha, 0.12);
  }
  spawnImpact(fb.x, fb.y, { kind: 'cyan', scale: 1.05, maxR: 62 });
  burstCelestialFX(fb.x, fb.y, '#7BF7EC', 12);
  spawnFloater(fb.x, fb.y - 24, '化解煞气', '#A8FFF6');
  score += 110;
  addUltCharge(6);
  advanceGuide(2);
  syncHUD();
  return true;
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
  if (e.type === 'lantern') {
    detonateGhostLantern(e, fromBurst ? 'burst' : 'slash');
    return;
  }

  // 玄铁金钟罩 / 妖后护甲逻辑：唯有「青莲破云」/ 弹反 / 天雷 / 万剑瞬碎护甲并挂易伤！
  if (e.armor > 0) {
    e.hitFlash = 0.16;
    e.sliceCooldown = 0.24;
    if (pierceArmor) {
      e.armor = 0;
      e.vulnTimer = e.type === 'miniboss' ? 2.6 : 2.2;
      e.stunTimer = Math.max(e.stunTimer, 0.85);
      recordBountyEvent('crit', 1);
      audio.playArmorCrack(true);
      const multText = hasBoon('sword_pierce') ? '×2.2' : '×1.6';
      spawnFloater(e.x, e.y - 34, `碎甲易伤 ${multText}！`, '#FFE47A');
      detonateArmorShatter(e.x, e.y, false);
      if (hasBoon('lotus_chain')) {
        detonateArmorShatter(e.x, e.y, true);
      }
    } else {
      // 护甲硬免疫普通划斩：绝不靠平砍硬磨掉甲，必须使出「青莲破云 / 折返裂空 / 弹反 / 剑涡」破甲！
      audio.playArmorCrack(false);
      shakeTime = 0.07;
      shakeAmp = 2.6;
      spawnImpact(e.x, e.y, { kind: 'gold', scale: 0.72, maxR: 38, angle: hitAngle });
      spawnFloater(e.x, e.y - 26, '铛！须「破云 / 折返斩」碎甲', '#FFE488');
      burstCelestialFX(e.x, e.y, '#FFE488', 8);
      return;
    }
  }

  // 破甲易伤 ×1.6 / 「剑意贯杀」×2.2 / 化境「冰魄断魂」必出冰金暴击！
  const isIceCrit = e.frostMarked > 0 && hasDuo('frost_pierce');
  const isVuln = e.vulnTimer > 0 || isIceCrit;
  const vulnMul = isIceCrit ? 2.2 : (isVuln ? (hasBoon('sword_pierce') ? 2.2 : 1.6) : 1.0);
  const finalDmg = isVuln ? Math.max(2, Math.round(damage * vulnMul)) : damage;

  e.hp -= finalDmg;
  e.hitFlash = 0.16;
  e.sliceCooldown = e.type === 'miniboss' ? 0.18 : 0.22;
  if (isVuln) recordBountyEvent('crit', 1);

  if (e.hp > 0) {
    audio.playSwordSlice(combo + 1, isVuln);
    shakeTime = 0.09;
    shakeAmp = isVuln ? 4.4 : 3.0;
    spawnImpact(e.x, e.y, { kind: isIceCrit ? 'cyan' : (isVuln ? 'gold' : 'crimson'), scale: isVuln ? 1.15 : 0.78, maxR: isVuln ? 62 : 44, angle: hitAngle });
    burstCelestialFX(e.x, e.y, isIceCrit ? '#7BF7EC' : (isVuln ? '#FFE488' : '#C77DFF'), isVuln ? 14 : 10);
    if (isIceCrit) {
      burstCelestialFX(e.x, e.y, '#FFE488', 8);
      spawnFloater(e.x, e.y - 24, `冰魄暴击 -${finalDmg}！`, '#9BF9F0');
    } else if (isVuln) {
      spawnFloater(e.x, e.y - 24, `金光暴击 -${finalDmg}！`, '#FFF0A8');
    }
    syncHUD();
    return;
  }

  enemies.splice(idx, 1);
  kills += 1;
  registerComboHit();
  recordBountyEvent('kills', 1);
  addArrayExp(e.type === 'miniboss' ? 4 : 1);

  const basePts = e.type === 'miniboss'
    ? 1200
    : (e.type === 'fox_decoy' ? 240 : (e.type === 'fox' ? 210 : (e.type === 'cauldron' ? 420 : 140)));
  const sealMul = bonusGold ? 1.35 : 1.0;
  const burstMul = fromBurst ? 1.25 : 1.0;
  const critMul = isVuln ? vulnMul : 1.0;
  const comboMul = 1 + Math.min(2.0, (combo - 1) * 0.10);
  const gained = Math.round(basePts * sealMul * burstMul * critMul * comboMul);
  score += gained;
  addUltCharge(e.type === 'miniboss' ? 28 : (e.type === 'cauldron' ? 9 : 4));

  audio.playSwordSlice(combo, isVuln);
  if (fromBurst || e.type === 'cauldron' || e.type === 'miniboss' || isVuln) {
    hitstopTime = Math.max(hitstopTime, e.type === 'miniboss' ? 0.065 : (isVuln ? 0.036 : 0.024));
  }
  shakeTime = e.type === 'miniboss' ? 0.28 : 0.10;
  shakeAmp = e.type === 'miniboss' ? 9.5 : (e.type === 'cauldron' ? 6.0 : (isVuln ? 4.5 : 2.8));
  spawnImpact(e.x, e.y, {
    kind: isIceCrit ? 'cyan' : (isVuln || bonusGold || fromBurst || e.type === 'miniboss' ? 'gold' : 'cyan'),
    angle: hitAngle,
    scale: e.type === 'miniboss' ? 1.9 : (e.type === 'cauldron' ? 1.45 : (isVuln ? 1.25 : 0.96)),
    maxR: e.type === 'miniboss' ? 128 : (fromBurst || isVuln ? 78 : 54),
  });
  burstCelestialFX(e.x, e.y, isIceCrit ? '#7BF7EC' : (isVuln || e.type === 'miniboss' ? '#FFF0B8' : (e.type === 'fox' || e.type === 'fox_decoy' ? '#C77DFF' : (e.type === 'cauldron' ? '#FFF0B8' : '#FF5C6C'))), e.type === 'miniboss' ? 32 : 16);
  if (isIceCrit) {
    burstCelestialFX(e.x, e.y, '#FFE488', 10);
    spawnFloater(e.x, e.y - 22, `冰魄暴击 +${gained}`, '#9BF9F0');
  } else if (e.type === 'miniboss') {
    // 击败九尾妖后：瞬灭所有残余幻影，若在贰境则 0.78s 后进入贰→叁境悟道择心法！
    for (let j = enemies.length - 1; j >= 0; j--) {
      if (enemies[j].type === 'fox_decoy') {
        burstCelestialFX(enemies[j].x, enemies[j].y, '#C77DFF', 12);
        enemies.splice(j, 1);
      }
    }
    audio.playSevenStarAscend();
    flashColor = '#FFF2C0';
    flashAlpha = 0.34;
    showCutIn('妖后伏诛！', '破幻', true, '#FFE488', 1.2);
    spawnFloater(e.x, e.y - 28, `斩杀九尾妖后 +${gained}`, '#FFF0B8');
    if (actIdx === 1) {
      pendingMiniBossDraftTimer = 0.78;
    } else if (actIdx === 3) {
      if (hearts < MAX_HEARTS) hearts += 1;
      showToast('九尾妖后伏诛！灵心回复，续战九霄', 2400);
    }
  } else {
    spawnFloater(e.x, e.y - 22, isVuln ? `破甲暴击 +${gained}` : `+${gained}`, isVuln || bonusGold || fromBurst ? '#FFF0B8' : '#9BF9F0');
  }

  if (!guideState.done && guideState.step === 0) {
    guideState.sliceCount += 1;
    if (guideState.sliceCount >= 2) advanceGuide(0);
  }
  syncHUD();
}

// 瞄准磁吸求解：以当前飞剑/指尖坐标为中心，仅在 snapRadius (<=155px) 内温和磁吸附近护甲/幻影/魔符目标！
function resolveLotusAimTarget(baseX, baseY, snapRadius = 155) {
  let best = null;
  let bestDist = snapRadius;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.armor > 0 || e.type === 'fox_decoy' || e.type === 'miniboss' || (e.type === 'boss' && (e.armor > 0 || e.nodes.some((n) => n.alive)))) {
      const d = Math.hypot(e.x - baseX, e.y - baseY);
      if (d <= bestDist) {
        bestDist = d;
        best = e;
      }
    }
  }
  return best ? { x: best.x, y: best.y } : { x: baseX, y: baseY };
}

// 法诀二：「青莲破云」（瞄准磁吸爆发 + 瞬灭九尾幻影 + 破甲易伤 + 化境「雷莲九爆」三道天雷！）
function triggerLotusBurst(tx, ty, isGold = false) {
  if (mode !== 'playing') return;
  if (lotusCd > 0) return;

  lotusCd = LOTUS_COOLDOWN_DUR;
  audio.playLotusBurst();
  const count = getActiveSwordCount();
  const baseRadius = 76 + count * 5;
  const radius = hasBoon('lotus_chain') ? Math.round(baseRadius * 1.28) : baseRadius;
  const golden = isGold || aim.swordSealBonus || count >= 5;

  lotusWaves.push({ x: tx, y: ty, maxR: radius, golden, life: 0.50, maxLife: 0.50 });
  if (lotusWaves.length > 8) lotusWaves.shift();
  flashColor = golden ? '#FFF0B8' : '#7BF7EC';
  flashAlpha = 0.18;
  shakeTime = 0.18;
  shakeAmp = 6.0;

  for (let i = 0; i < count; i++) {
    const sw = spiritSwords[i];
    const ang = Math.atan2(ty - sw.y, tx - sw.x);
    sw.vx += Math.cos(ang) * 520;
    sw.vy += Math.sin(ang) * 520;
  }

  let hits = 0;
  let shattered = 0;
  let decoysBroken = 0;

  // 破云专克范围内「九尾幻影妖后」分身（须瞄准分身附近，拒绝盲点全图瞬清）
  const decoySnap = enemies.filter((e) => e.type === 'fox_decoy');
  for (let d = 0; d < decoySnap.length; d++) {
    const dec = decoySnap[d];
    if (Math.hypot(dec.x - tx, dec.y - ty) > radius + 38) continue;
    const idx = enemies.indexOf(dec);
    if (idx !== -1) {
      enemies.splice(idx, 1);
      decoysBroken += 1;
      hits += 1;
      kills += 1;
      registerComboHit();
      recordBountyEvent('kills', 1);
      score += 260;
      addUltCharge(8);
      spawnImpact(dec.x, dec.y, { kind: 'gold', scale: 1.25, maxR: 74 });
      burstCelestialFX(dec.x, dec.y, '#C77DFF', 18);
    }
  }
  if (decoysBroken > 0) {
    spawnFloater(tx, ty - 48, `青莲破幻 · 灭分身 ×${decoysBroken}！`, '#E8B8FF');
  }

  const enemySnap = enemies.slice();
  if (matchBossRitualSeal('burst', '青莲破云 · 破魔印！')) {
    hits += 1;
  }
  for (let i = enemySnap.length - 1; i >= 0; i--) {
    const e = enemySnap[i];
    if (!e || enemies.indexOf(e) === -1) continue;
    if (e.type === 'boss') {
      // 亮印对诀期间魔尊完全免疫直接伤害，只接受随印破劫！
      if (e.ritual && e.ritual.active) continue;
      if (e.armor > 0 && Math.hypot(e.x - tx, e.y - ty) <= radius + 48) {
        e.armor = Math.max(0, e.armor - 2);
        e.hitFlash = 0.20;
        hits += 1;
        if (e.armor === 0) {
          e.vulnTimer = 2.2;
          e.stunTimer = 1.15;
          shattered += 1;
          recordBountyEvent('crit', 1);
          audio.playArmorCrack(true);
          addUltCharge(16);
          damageBoss(e, 1, '青莲碎魔甲 +360', 360, true);
          if (hasBoon('lotus_chain')) {
            detonateArmorShatter(e.x, e.y, true);
          }
        } else {
          audio.playArmorCrack(false);
          spawnFloater(e.x, e.y - 68, `魔甲裂隙 (${e.armor}/${e.maxArmor})`, '#FFE488');
        }
        continue;
      }
      // 破甲后须主动划斩绕身劫眼，禁止纯点破云按钮远距轰死 Boss！
      continue;
    }
    const scale = 0.48 + e.z * 0.78;
    const dist = Math.hypot(e.x - tx, e.y - ty);
    const extraReach = e.type === 'miniboss' ? 24 : 0;
    if (dist <= radius + e.radius * scale * 0.65 + extraReach) {
      const hadArmor = e.armor > 0;
      if (hadArmor) shattered += 1;
      if (e.type !== 'miniboss') {
        e.x += (tx - e.x) * 0.24;
        e.y += (ty - e.y) * 0.24;
      }
      e.stunTimer = 0.65;
      const burstDmg = 1;
      hitEnemy(e, Math.atan2(e.y - ty, e.x - tx), burstDmg, golden, true, true);
      hits += 1;
    }
  }

  // 空放惩罚：盲点落空时真气紊乱，冷却额外延长
  if (hits === 0) {
    lotusCd = LOTUS_COOLDOWN_DUR + 0.85;
    spawnFloater(tx, Math.max(144, ty - 24), '破云落空 · 真气滞缓', '#9FC7CC');
  }

  // 双修化境「雷莲九爆」：青莲破甲召唤三道紫霄天雷连劈群魔！
  if (shattered > 0 && hasDuo('thunder_lotus')) {
    triggerThunderLotusTriple(tx, ty);
  }

  if (shattered > 0) {
    const mult = hasBoon('sword_pierce') ? '×2.2' : '×1.6';
    showCutIn(`碎甲易伤 ${mult}！`, '破云', true, '#FFE488', 0.95);
  } else if (decoysBroken > 0) {
    showCutIn('青莲破幻！', '破幻', true, '#E8B8FF', 0.92);
  } else if (hits >= 3) {
    showCutIn(`青莲破云 x${hits}！`, '青莲', golden, '#5EF0DA', 0.9);
  }
  advanceGuide(1);
  syncHUD();
}

// 法诀三：「青莲剑盾」（0.38s 锐利弹反窗 / 1.85s CD：金环精准逆杀 vs 提前化解煞气！）
function triggerLotusShield(sx, sy, fullScreenDeflect = true) {
  if (mode !== 'playing') return;
  if (shieldCd > 0) return;

  shieldCd = SHIELD_COOLDOWN_DUR;
  lotusShield.timer = SHIELD_ACTIVE_DUR;
  lotusShield.maxTimer = SHIELD_ACTIVE_DUR;
  lotusShield.elapsed = 0;
  lotusShield.perfectRefunded = false;
  lotusShield.x = sx;
  lotusShield.y = sy;

  let perfectCount = 0;
  let earlyCount = 0;
  const fbSnap = fireballs.slice();
  for (let i = 0; i < fbSnap.length; i++) {
    const fb = fbSnap[i];
    if (!fb || fb.reflected) continue;
    const inRange = fullScreenDeflect || Math.hypot(fb.x - sx, fb.y - sy) <= 180;
    if (!inRange) continue;

    if (fb.z >= 0.56) {
      handlePerfectParry(fb, perfectCount > 0);
      perfectCount += 1;
    } else if (fb.z >= 0.32 && fb.z < 0.48) {
      // 过早开盾（尚在黄金弹反环之外超过 0.22s）：安全「化解煞气」，无追踪反杀与冷却返还
      handleEarlyBlock(fb, earlyCount > 0 || perfectCount > 0);
      earlyCount += 1;
    }
    // 0.48 <= fb.z < 0.56 留待前 0.22s 黄金弹反窗内冲入 z >= 0.56 时触发 Sekiro 完美逆杀！
  }

  if (perfectCount === 0 && earlyCount === 0) {
    audio.playLotusShield();
  }

  // 完美弹反额外释放 4 道青莲追魂反击剑光！
  if (perfectCount > 0) {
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

  // 护体震退：将贴脸俯冲的妖魔震退安全距离
  let pushed = 0;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.type !== 'boss' && e.type !== 'lotus' && e.type !== 'thunder' && e.type !== 'frost' && e.z > 0.64) {
      e.z = Math.max(0.28, e.z - 0.36);
      e.stunTimer = 0.72;
      pushed += 1;
    }
  }

  if (pushed > 0) {
    spawnImpact(sx, sy, { kind: 'cyan', scale: 1.4, maxR: 112 });
    spawnFloater(sx, Math.max(156, sy - 54), `莲盾震退 x${pushed}！`, '#A4FFF5');
  } else if (perfectCount === 0 && earlyCount === 0) {
    spawnFloater(sx, Math.max(150, sy - 42), '青莲剑盾护体', '#FFF2BE');
  }
  matchBossRitualSeal('shield', '青莲御守 · 破魔印！');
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
  spawnFloater(fx, Math.max(150, fy - 34), '剑阵归心', '#A4FFF5');
  matchBossRitualSeal('vortex', '剑阵归心 · 破魔印！');
}

// 法诀四：「万剑归宗」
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
  if (hasBoon('sword_echo')) {
    fireEchoSwordQi(aim.x, aim.y, 12);
  }
  if (hasDuo('dragon_tide')) {
    summonTwinCelestialDragons();
  }
  advanceGuide(3);
  syncHUD();
}

function updateUltimateSeq(dt) {
  if (!ultimateSeq.active) return;
  ultimateSeq.t += dt;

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

    audio.playSwordSlice(combo + si * 2, true);
    shakeTime = Math.max(shakeTime, 0.14);
    shakeAmp = Math.max(shakeAmp, 5.5 + si * 0.8);

    const fbSnap = fireballs.slice();
    for (let i = 0; i < fbSnap.length; i++) {
      if (fbSnap[i] && !fbSnap[i].reflected) {
        fbSnap[i].reflected = true;
        fbSnap[i].super = true;
        fbSnap[i].vz = -1.35;
      }
    }

    let waveHits = 0;
    const snap = enemies.slice();
    for (let i = snap.length - 1; i >= 0 && waveHits < 3; i--) {
      const e = snap[i];
      if (!e || enemies.indexOf(e) === -1 || e.type === 'lotus') continue;
      if (e.type === 'boss') {
        if (e.ritual && e.ritual.active) {
          const aliveSealIdx = e.ritual.seals.findIndex((s) => s.alive);
          if (aliveSealIdx !== -1) {
            hitBossRitualSeal(e, aliveSealIdx, '万剑碎魔符！');
            ultimateSeq.swept += 1;
            waveHits += 1;
            continue;
          }
        }
        if (e.armor > 0) {
          e.armor = 0;
          e.vulnTimer = 2.2;
          audio.playArmorCrack(true);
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
      hitEnemy(e, Math.PI * 0.5, 5, true, true, true);
      ultimateSeq.swept += 1;
      waveHits += 1;
    }
  }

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
        if (e.ritual && e.ritual.active) {
          shatterBossRitual(e, '太虚剑破劫！');
        } else {
          e.armor = 0;
          e.vulnTimer = 2.2;
          for (let n = 0; n < e.nodes.length; n++) e.nodes[n].alive = false;
          damageBoss(e, 3, '太虚巨剑镇霄 +680！', 680);
        }
        ultimateSeq.swept += 1;
      } else {
        e.armor = 0;
        hitEnemy(e, Math.PI * 0.5, 6, true, true, true);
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

function triggerGoldenWardBlock(msg = '护体仙气格挡 · 不损灵心') {
  audio.playWardBlock();
  invulnTimer = Math.max(invulnTimer, POST_HIT_INVULN_DUR);
  flashColor = '#FFF0B8';
  flashAlpha = Math.max(flashAlpha, 0.20);
  spawnImpact(aim.x, aim.y, { kind: 'gold', scale: 1.4, maxR: 92 });
  burstCelestialFX(aim.x, aim.y, '#FFF0B8', 14);
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.52, msg, '#FFF2B8');
}

function loseHeart(reason) {
  if (ultimateSeq.active) return;
  // 新手 1/4-3/4 护体仙气格挡：绝不 6 秒暴毙！
  if (isTutorialProtected()) {
    triggerGoldenWardBlock('护体仙气格挡 · 不损灵心');
    return;
  }
  // 受击后 0.85s 金青护体无敌期：杜绝 1 秒内连环秒杀！
  if (invulnTimer > 0) {
    spawnImpact(aim.x, aim.y, { kind: 'cyan', scale: 0.9, maxR: 56 });
    return;
  }

  hearts = Math.max(0, hearts - 1);
  invulnTimer = POST_HIT_INVULN_DUR;
  combo = 0;
  addArrayExp(-5);
  shakeTime = 0.26;
  shakeAmp = 8.5;
  flashColor = '#FF5C6C';
  flashAlpha = 0.26;
  audio.playDamage();
  spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.55, reason, '#FF9BAE');
  syncHUD();
  if (hearts <= 0) {
    finishGame(false);
  }
}

// 触控与鼠标交互：必须真正按住划剑才触发御剑穿斩！彻底拔除“画布随便乱点自动放破云/自动弹反”的无脑外挂！
let activePointerId = null;
let pointerDownPos = null;
let pointerDownTime = 0;
let pointerMovedDist = 0;
let lastActiveSwipeMs = 0;

function isSwordSlashArmed(nowMs) {
  // 隔空剑指模式下，镜头检测到灵手即全程持剑穿斩
  if (gesture.isActive() && gesture.isHandVisible()) return true;
  // 触控 / 键鼠模式下，必须真实按住滑动（位移 >= 20px 且处于按压或 160ms 收尾惯性内），绝不容许原地乱点或鼠标干晃自动割草！
  if (activePointerId !== null && pointerMovedDist >= 20) return true;
  return (nowMs - lastActiveSwipeMs) <= 160;
}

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
  // 桌面鼠标右键：快捷释放「青莲莲盾」精准弹反，单手键鼠体验拉满！
  if (ev.button === 2) {
    ev.preventDefault();
    triggerLotusShield(aim.x, aim.y, true);
    return;
  }
  if (activePointerId !== null) return;

  activePointerId = ev.pointerId;
  const raw = scaler.clientToLogical(ev.clientX, ev.clientY);
  const p = clampAim(raw.x, raw.y);
  const nowDown = performance.now();
  if (lastTapDownMs > 0 && nowDown - lastTapDownMs < 460 && Math.hypot(p.x - lastTapDownX, p.y - lastTapDownY) > 75) {
    swordDisruptTimer = 0.55;
  }
  lastTapDownMs = nowDown;
  lastTapDownX = p.x;
  lastTapDownY = p.y;
  aim.inputMode = 'touch';
  aim.tx = p.x;
  aim.ty = p.y;
  pointerDownPos = p;
  pointerDownTime = nowDown;
  pointerMovedDist = 0;
  recordTrajectoryInput(p.x, p.y, pointerDownTime);
}

function onPointerMove(ev) {
  if (mode !== 'playing') return;
  const nowMs = performance.now();
  // 桌面鼠标未按下时仅移动视觉灵指针，绝不触发剑气割草与轨迹技能！
  if (ev.pointerType === 'mouse' && activePointerId === null) {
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
  const seg = Math.hypot(p.x - aim.tx, p.y - aim.ty);
  pointerMovedDist += seg;
  if (pointerMovedDist >= 20 && seg >= 2) {
    lastActiveSwipeMs = nowMs;
  }
  aim.tx = p.x;
  aim.ty = p.y;
  recordTrajectoryInput(p.x, p.y, nowMs);
}

function onPointerUp(ev) {
  if (activePointerId !== ev.pointerId) return;
  activePointerId = null;
  if (mode !== 'playing' || !pointerDownPos) {
    pointerDownPos = null;
    return;
  }
  // 原地盲点不再白嫖「青莲破云」或「弹反」！给出清晰招式纠偏反馈
  if (pointerMovedDist < 20) {
    const endPos = scaler.clientToLogical(ev.clientX, ev.clientY);
    const nearOrb = fireballs.some((fb) => !fb.reflected && Math.hypot(fb.x - endPos.x, fb.y - endPos.y) <= 56);
    const nearArmor = enemies.some((e) => e.armor > 0 && Math.hypot(e.x - endPos.x, e.y - endPos.y) <= 72);
    if (nearOrb) {
      spawnFloater(endPos.x, Math.max(146, endPos.y - 26), '须按「莲盾」或右键弹反！', '#FFE488');
    } else if (nearArmor) {
      spawnFloater(endPos.x, Math.max(146, endPos.y - 26), '重甲弹刀！按「破云」或折返斩碎甲', '#FFE488');
    } else {
      spawnFloater(endPos.x, Math.max(146, endPos.y - 26), '按住滑屏御剑穿斩！', '#9FC7CC');
    }
  }
  pointerDownPos = null;
}

canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', () => {
  activePointerId = null;
  pointerDownPos = null;
});

// 桌面快捷键（含「剑宗心法·三选一」1/2/3 快捷键）
window.addEventListener('keydown', (ev) => {
  if (mode === 'boon') {
    if (ev.code === 'Digit1' || ev.key === '1') { ev.preventDefault(); chooseBoon(0); }
    else if (ev.code === 'Digit2' || ev.key === '2') { ev.preventDefault(); chooseBoon(1); }
    else if (ev.code === 'Digit3' || ev.key === '3') { ev.preventDefault(); chooseBoon(2); }
    return;
  }
  if (ev.code === 'Escape') {
    if (!codexOverlay.classList.contains('hidden')) {
      closeCodexModal();
      return;
    }
    if (mode === 'playing') openPause();
    else if (mode === 'paused') closePause();
    return;
  }
  if (mode !== 'playing') return;
  if (ev.code === 'Space') {
    ev.preventDefault();
    audio.unlock();
    const t = resolveLotusAimTarget(aim.x, aim.y, 155);
    triggerLotusBurst(t.x, t.y, false);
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
btnDuoCodex.addEventListener('click', () => openCodexModal());
btnCloseCodex.addEventListener('click', () => closeCodexModal());
codexOverlay.addEventListener('click', (ev) => {
  if (ev.target === codexOverlay) closeCodexModal();
});
btnLotus.addEventListener('click', () => {
  audio.unlock();
  // 以当前飞剑位置瞄准并温和磁吸 <=155px 内护甲敌妖，拒绝无脑全图瞬移锁敌
  const t = resolveLotusAimTarget(aim.x, aim.y, 155);
  triggerLotusBurst(t.x, t.y, false);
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

// 游龙飞剑实时物理巡航与穿刺碰撞（七星凌霄化龙阵列更宽更疾！）
function updateSpiritSwords(dt) {
  const activeCount = getActiveSwordCount();
  const isSevenStar = currentTierIdx >= 3;

  for (let i = 0; i < activeCount; i++) {
    const sw = spiritSwords[i];
    let goalX = aim.x;
    let goalY = aim.y;

    if (i > 0) {
      if (isSevenStar) {
        // 七星凌霄化龙：依次沿龙头剑脊蜿蜒护翼，宛若天龙穿云！
        const lead = spiritSwords[i - 1];
        const wave = Math.sin(elapsedTime * 7.2 - i * 0.72) * (16 + i * 2.2);
        const perpX = -Math.sin(lead.angle);
        const perpY = Math.cos(lead.angle);
        goalX = lead.x - Math.cos(lead.angle) * 20 + perpX * wave;
        goalY = lead.y - Math.sin(lead.angle) * 20 + perpY * wave;
      } else {
        const ang = elapsedTime * (2.6 + (i % 2) * 0.45) + sw.orbitPhase;
        const r = 34 + (i % 3) * 12;
        goalX = aim.x + Math.cos(ang) * r;
        goalY = aim.y + Math.sin(ang) * r;
      }
      // 彻底移除副剑自动脱手索敌外挂：剑阵严格随指尖/隔空手势轨道穿梭，须主动瞄准划斩！
    }

    const stiffness = i === 0 ? 118 : (isSevenStar ? 92 : 78);
    const damping = i === 0 ? 12.5 : 10.4;
    const ax = (goalX - sw.x) * stiffness - sw.vx * damping;
    const ay = (goalY - sw.y) * stiffness - sw.vy * damping;
    sw.vx += ax * dt;
    sw.vy += ay * dt;
    const spd = Math.hypot(sw.vx, sw.vy);
    const maxSpd = i === 0 ? (isSevenStar ? 1380 : 1280) : (isSevenStar ? 1220 : 1080);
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
    const maxTrail = i === 0 ? (isSevenStar ? 16 : 14) : (isSevenStar ? 12 : 10);
    if (sw.trail.length > maxTrail) sw.trail.shift();

    const sparkleProb = scaler.view.dpr <= 1.5 ? (i === 0 ? 0.22 : 0.10) : (i === 0 ? 0.45 : 0.22);
    if (spd > 280 && Math.random() < sparkleProb) {
      spawnParticle(sw.x, sw.y, -sw.vx * 0.1 + (Math.random() - 0.5) * 30, -sw.vy * 0.1 + (Math.random() - 0.5) * 30, 2.2, aim.swordSealBonus || activeCount >= 5 ? '#FFF0B8' : '#5EF0DA', 'star', 0.26);
    }

    // 实时穿斩碰撞检测：须隔空灵手在场或真实按住滑屏挥剑，绝不允许原地盲点或鼠标干晃自动割草！
    if (swordDisruptTimer > 0 || !isSwordSlashArmed(performance.now())) continue;
    const enemySnap = enemies.slice();
    for (let k = enemySnap.length - 1; k >= 0; k--) {
      const e = enemySnap[k];
      if (!e || enemies.indexOf(e) === -1) continue;
      if (e.type === 'boss') {
        // 亮印对诀期间普通平划飞剑不可绕过手印直接击碎魔符（防随机乱划蒙混过关！）
        if (e.ritual && e.ritual.active) {
          if (Math.hypot(sw.x - e.x, sw.y - e.y) <= 92 && e.hitFlash <= 0) {
            e.hitFlash = 0.14;
            const req = getBossCurrentCallout(e);
            spawnFloater(e.x, e.y - 74, req ? `随印破劫！须【${req.short}】` : '须依印破劫！', '#E8B8FF');
            sw.vx = -sw.vx * 0.65;
            sw.vy = -sw.vy * 0.65;
          }
          continue;
        }
        if (e.armor > 0) {
          if (Math.hypot(sw.x - e.x, sw.y - e.y) <= 92 && e.hitFlash <= 0) {
            e.hitFlash = 0.16;
            audio.playArmorCrack(false);
            spawnFloater(e.x, e.y - 74, '魔尊魔甲！须「青莲破云」碎甲', '#FFE488');
            sw.vx = -sw.vx * 0.6;
            sw.vy = -sw.vy * 0.6;
          }
          continue;
        }
        for (let n = 0; n < e.nodes.length; n++) {
          const node = e.nodes[n];
          if (!node.alive || node.cd > 0) continue;
          const pos = getBossNodePos(e, n);
          if (Math.hypot(sw.x - pos.x, sw.y - pos.y) <= pos.r + (isSevenStar ? 18 : 14)) {
            node.alive = false;
            node.cd = 0.35;
            audio.playSwordSlice(combo + 2, e.vulnTimer > 0);
            damageBoss(e, 1, '御龙碎劫眼 +260', 260);
          }
        }
        continue;
      }
      if (e.sliceCooldown > 0) continue;
      const scale = e.type === 'miniboss' ? (0.68 + e.z * 0.72) * 1.15 : (0.48 + e.z * 0.78);
      const hitR = e.radius * scale * 0.90 + (i === 0 ? 12 : 7) + (isSevenStar ? 4 : 0);
      if (Math.hypot(sw.x - e.x, sw.y - e.y) <= hitR) {
        if (e.armor > 0) {
          sw.vx = -sw.vx * 0.55;
          sw.vy = -sw.vy * 0.55;
        }
        hitEnemy(e, sw.angle, isSevenStar ? 2 : 1, aim.swordSealBonus || activeCount >= 5, false, false);
      }
    }
  }
}

function triggerEndlessBossCycle() {
  const spawnMega = endlessBossToggle % 2 === 1;
  endlessBossToggle += 1;
  if (spawnMega) {
    pendingBossSpawnTimer = 0.75;
    showToast('紫霄天雷骤聚，太古魔尊即将再临！', 2200);
  } else {
    spawnNineTailQueen();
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
  const targetDusk = act.dusk ? 1 : 0;
  const targetStorm = act.storm ? 1 : 0;
  // 贰境赤霞残阳迅速渐入，与壹境青冥晓云拉开鲜明对比！
  duskBlend += (targetDusk - duskBlend) * Math.min(1, dt * 2.8);
  stormBlend += (targetStorm - stormBlend) * Math.min(1, dt * 1.65);

  gesture.update(nowMs, ultCharge >= 100);

  const p = clampAim(aim.tx, aim.ty);
  aim.tx = p.x;
  aim.ty = p.y;
  const lerpK = Math.min(1, dt * 24);
  aim.x += (aim.tx - aim.x) * lerpK;
  aim.y += (aim.ty - aim.y) * lerpK;

  // 过期轨迹点清理 & 周天剑涡蓄力环平滑淡出（核心采样已完全事件驱动，绝不漏判！）
  const loopCutoff = nowMs - 980;
  while (loopTrail.length > 0 && loopTrail[0].t < loopCutoff) loopTrail.shift();
  const slashCutoff = nowMs - 460;
  while (slashTrail.length > 0 && slashTrail[0].t < slashCutoff) slashTrail.shift();
  if (loopCharge.active) {
    if (vortexCd > 0 || nowMs - loopCharge.lastUpdateMs > 180) {
      loopCharge.alpha = Math.max(0, loopCharge.alpha - dt * 5.2);
      if (loopCharge.alpha <= 0.01) loopCharge.active = false;
    }
  }

  if (lotusCd > 0) lotusCd = Math.max(0, lotusCd - dt);
  if (shieldCd > 0) shieldCd = Math.max(0, shieldCd - dt);
  if (shieldRefundFlash > 0) shieldRefundFlash = Math.max(0, shieldRefundFlash - dt);
  if (vortexCd > 0) vortexCd = Math.max(0, vortexCd - dt);
  if (riftSlashCd > 0) riftSlashCd = Math.max(0, riftSlashCd - dt);
  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
  if (swordDisruptTimer > 0) swordDisruptTimer = Math.max(0, swordDisruptTimer - dt);
  if (tierAscendTimer > 0) tierAscendTimer = Math.max(0, tierAscendTimer - dt);
  updateBounty(dt);

  if (lotusShield.timer > 0) {
    lotusShield.timer = Math.max(0, lotusShield.timer - dt);
    lotusShield.elapsed += dt;
    lotusShield.x = aim.x;
    lotusShield.y = aim.y;
    const fbSnap = fireballs.slice();
    for (let i = 0; i < fbSnap.length; i++) {
      const fb = fbSnap[i];
      if (!fb || fb.reflected || fireballs.indexOf(fb) === -1) continue;
      if (fb.z >= 0.56) {
        if (lotusShield.elapsed <= SHIELD_PRIME_DUR) {
          handlePerfectParry(fb, false);
        } else {
          handleEarlyBlock(fb, false);
        }
      }
    }
  }

  if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
  if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.6);
  if (slowMoTimer > 0) slowMoTimer = Math.max(0, slowMoTimer - dt);

  // 非阻塞换境飘带淡出 & 与 Canvas 破空字严格互斥队列推进
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) {
      bannerTimer = 0;
      actBanner.classList.add('hidden');
    }
  }
  if (cutInBanner.active) {
    cutInBanner.timer -= dt;
    if (cutInBanner.timer <= 0) cutInBanner.active = false;
  }
  if (bannerTimer <= 0 && !cutInBanner.active && cutInQueue.length > 0) {
    activateCutInNow(cutInQueue.shift());
  }

  if (hitstopTime > 0) {
    hitstopTime = Math.max(0, hitstopTime - dt);
    return;
  }

  updateUltimateSeq(dt);
  updateSpiritSwords(dt);
  updateSwordVortexes(dt);
  updateCelestialDragons(dt);

  // 延迟 0.9s 垂降魔尊（确保第叁境飘带优雅退场后再降临，绝不遮挡魔尊顶部劫眼！）
  if (pendingBossSpawnTimer > 0) {
    const prevT = pendingBossSpawnTimer;
    pendingBossSpawnTimer = Math.max(0, pendingBossSpawnTimer - dt);
    if (prevT > 0.45 && pendingBossSpawnTimer <= 0.45) {
      spawnLightningBolt(HORIZON_X, 20, HORIZON_X + (Math.random() - 0.5) * 40, HORIZON_Y - 16);
      flashColor = '#C77DFF';
      flashAlpha = 0.20;
    }
    if (pendingBossSpawnTimer <= 0 && !enemies.some((e) => e.type === 'boss')) {
      spawnBoss();
    }
  }

  // 境次推进：壹境必须真正斩杀 >= 12 只妖魔且通过时限才算圆满，绝不允许乱点拖时间混过境！
  actTimer += dt;
  if (!guideState.done && (actIdx > 0 || actTimer >= 12.0)) {
    guideState.done = true;
    syncGuideUI(true);
  }
  if (actIdx === 0 && actTimer >= act.duration && kills >= ACT1_REQUIRED_KILLS) {
    const nextAct = ACTS[1];
    openBoonSelection(
      '壹境圆满 · 悟道',
      '即将踏入赤霞第贰境，择一真传心法护道',
      () => {
        actIdx = 1;
        actTimer = 0;
        miniBossSpawnedInAct = false;
        pendingMiniBossDraftTimer = 0;
        formationIdx = 0;
        audio.setMusicAct(1);
        showActBanner(nextAct, 1.85);
      }
    );
    return;
  } else if (actIdx === 1) {
    if (!act2BountyTriggered && !miniBossSpawnedInAct && actTimer >= 3.0 && bannerTimer <= 0) {
      act2BountyTriggered = true;
      startMidActBounty();
    }
    if (!miniBossSpawnedInAct && actTimer >= 16.5) {
      miniBossSpawnedInAct = true;
      spawnNineTailQueen();
    } else if (miniBossSpawnedInAct && pendingMiniBossDraftTimer <= 0 && !enemies.some((e) => e.type === 'miniboss')) {
      // 安全防软锁：若妖后已伏诛且尚未切境，立即衔接贰→叁境悟道！
      pendingMiniBossDraftTimer = 0.35;
    }
    if (pendingMiniBossDraftTimer > 0) {
      pendingMiniBossDraftTimer -= dt;
      if (pendingMiniBossDraftTimer <= 0) {
        pendingMiniBossDraftTimer = 0;
        const nextAct = ACTS[2];
        openBoonSelection(
          '贰境破幻 · 迎劫',
          '太古魔尊即将降世，择一真传心法迎战',
          () => {
            actIdx = 2;
            actTimer = 0;
            formationIdx = 0;
            audio.setMusicAct(2);
            showActBanner(nextAct, 1.35);
            if (!bossSpawnedInAct) {
              bossSpawnedInAct = true;
              pendingBossSpawnTimer = 0.90;
            }
          }
        );
        return;
      }
    }
  }
  syncHUD();

  // 指引第 3 步：温和生成单发魔煞火球供玩家练习黄金环精准弹反
  if (!guideState.done && guideState.step === 2) {
    const hasOrb = fireballs.some((f) => !f.reflected);
    if (!hasOrb) {
      guideState.orbPromptTimer -= dt;
      if (guideState.orbPromptTimer <= 0) {
        guideState.orbPromptTimer = 2.6;
        spawnFireball(DESIGN_W * 0.5, HORIZON_Y - 10, false, 0.72);
      }
    }
  }

  const worldDt = dt * (ultimateSeq.active ? 0.15 : (slowMoTimer > 0 ? 0.36 : 1.0));

  // 波次与无尽模式节奏（无尽严格：每 3 波择心法，每 4 波交替小首领/太古魔尊，零连续堆叠 Boss！）
  waveTimer -= worldDt;
  if (waveTimer <= 0) {
    if (!guideState.done && guideState.step === 0) {
      if (enemies.length < 3) spawnFormation('tutorial_crows', 0.92);
      waveTimer = 2.4;
    } else if (!guideState.done && guideState.step === 1) {
      if (!enemies.some((e) => e.type === 'cauldron')) {
        enemies.push(createEnemyEntity('cauldron', 0, -24, 0.78, 0.28, { fireDelay: 3.6 }));
      }
      waveTimer = 2.6;
    } else if (!guideState.done && guideState.step === 2) {
      waveTimer = 1.8;
    } else if (actIdx === 1 && miniBossSpawnedInAct) {
      // 九尾妖后战期间保持清爽舞台，不再刷满屏杂兵
      waveTimer = 3.0;
    } else if (actIdx === 2 && pendingBossSpawnTimer > 0) {
      waveTimer = 0.6;
    } else if (actIdx === 3) {
      const hasActiveMajor = pendingBossSpawnTimer > 0 || enemies.some((e) => e.type === 'boss' || e.type === 'miniboss');
      if (hasActiveMajor) {
        spawnFormation(formationIdx % 2 === 0 ? 'boss_escort_a' : 'boss_escort_b', act.speedMul);
        formationIdx += 1;
        waveTimer = 3.1;
      } else {
        const fList = act.formations;
        const fName = fList[formationIdx % fList.length];
        formationIdx += 1;
        spawnFormation(fName, act.speedMul);
        endlessWaveCount += 1;
        const isDraftWave = endlessWaveCount % 3 === 0;
        const isBossWave = endlessWaveCount % 4 === 0;
        if (isDraftWave) {
          openBoonSelection(
            `无尽第 ${endlessWaveCount} 波 · 问道`,
            '剑意再破极境，择一心法融入本命剑阵',
            () => {
              if (isBossWave) {
                triggerEndlessBossCycle();
              }
              startMidActBounty();
            }
          );
          waveTimer = act.waveGap;
          return;
        }
        if (isBossWave) {
          triggerEndlessBossCycle();
        }
        waveTimer = act.waveGap;
      }
    } else {
      const fList = act.formations;
      const fName = fList[formationIdx % fList.length];
      formationIdx += 1;
      spawnFormation(fName, act.speedMul);
      waveTimer = act.waveGap;
    }
  }

  // 更新敌人、九尾妖后与太古魔尊
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.phase += worldDt * (e.type === 'fox' || e.type === 'miniboss' || e.type === 'fox_decoy' ? 4.6 : 3.2);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.sliceCooldown > 0) e.sliceCooldown = Math.max(0, e.sliceCooldown - dt);
    if (e.vulnTimer > 0) e.vulnTimer = Math.max(0, e.vulnTimer - dt);
    if (e.frostMarked > 0) e.frostMarked = Math.max(0, e.frostMarked - dt);

    if (e.type === 'boss') {
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.z < e.targetZ) e.z = Math.min(e.targetZ, e.z + e.vz * worldDt);
      e.entryT = Math.min(1, (e.entryT || 0) + dt / 0.85);
      const easeEntry = 1 - Math.pow(1 - e.entryT, 3);
      const restY = HORIZON_Y + 44 + Math.cos(elapsedTime * (e.phase2 ? 1.32 : 1.04)) * 16;
      e.x = HORIZON_X + Math.sin(elapsedTime * (e.phase2 ? 0.96 : 0.72)) * 48 * easeEntry;
      e.y = (HORIZON_Y - 110) * (1 - easeEntry) + restY * easeEntry;

      for (let n = 0; n < e.nodes.length; n++) {
        e.nodes[n].ang += worldDt * (e.stunTimer > 0 ? 0.30 : (e.phase2 ? 1.44 : 1.08));
        if (e.nodes[n].cd > 0) e.nodes[n].cd = Math.max(0, e.nodes[n].cd - dt);
      }

      // 二阶「紫霄破劫阵」3.6s 蓄力推进（期间发射 2 枚可弹反魔弹；若未破阵则齐射公平可弹反五连魔弹！）
      if (e.ritual && e.ritual.active) {
        e.ritual.timer -= worldDt;
        const elapsedRit = e.ritual.maxTimer - e.ritual.timer;
        if (e.ritual.orbStep === 0 && elapsedRit >= 0.85) {
          e.ritual.orbStep = 1;
          spawnFireball(e.x - 36, e.y + 24, true, 0.92, 'demon', -52);
        } else if (e.ritual.orbStep === 1 && elapsedRit >= 2.05) {
          e.ritual.orbStep = 2;
          spawnFireball(e.x + 36, e.y + 24, true, 0.92, 'demon', 52);
        }
        if (e.ritual.timer <= 0) {
          e.ritual.active = false;
          e.ritual.cooldown = 9.0;
          e.ritual.seals[0].alive = false;
          e.ritual.seals[1].alive = false;
          e.armor = e.maxArmor;
          e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.20));
          audio.playThunderChain();
          flashColor = '#C77DFF';
          flashAlpha = 0.42;
          shakeTime = 0.34;
          shakeAmp = 10.5;
          spawnLightningBolt(e.x, e.y, DESIGN_W * 0.5, DESIGN_H * 0.62);
          spawnVolley(e.x, e.y + 26, 5, true, 1.12, 'demon');
          // 未破紫霄亮印：天雷贯盾重创 2 颗灵心并回血重铸魔甲，彻底封死硬扛逃课路线！
          invulnTimer = 0;
          hearts = Math.max(0, hearts - 2);
          invulnTimer = POST_HIT_INVULN_DUR;
          combo = 0;
          addArrayExp(-8);
          audio.playDamage();
          spawnFloater(DESIGN_W * 0.5, DESIGN_H * 0.52, '未破魔尊亮印！紫霄天雷重创 2 心！', '#FF7B8E');
          syncHUD();
          if (hearts <= 0) {
            finishGame(false);
            break;
          }
          e.fireballTimer = 1.5;
        }
        continue;
      }

      if (e.phase2 && e.ritual && e.stunTimer <= 0) {
        e.ritual.cooldown -= worldDt;
        if (e.ritual.cooldown <= 0) {
          startBossRitual(e);
          continue;
        }
      }

      if (e.armor <= 0 && e.stunTimer <= 0 && e.vulnTimer <= 0) {
        e.armorTimer -= worldDt;
        if (e.armorTimer <= 0) {
          e.armor = e.maxArmor;
          e.armorTimer = e.phase2 ? 5.6 : 7.0;
          spawnFloater(e.x, e.y - 78, '魔尊重铸紫霄魔甲！', '#FFE488');
        }
      }
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0 && e.entryT >= 0.95) {
        e.fireballTimer = e.phase2 ? 1.15 : 1.48;
        spawnVolley(e.x, e.y + 24, e.phase2 ? 5 : 3, true, e.phase2 ? 1.10 : 1.02, 'demon');
      }
      continue;
    }

    if (e.type === 'miniboss') {
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.z < e.targetZ) e.z = Math.min(e.targetZ, e.z + e.vz * worldDt);
      e.entryT = Math.min(1, (e.entryT || 0) + dt / 0.7);
      const easeE = 1 - Math.pow(1 - e.entryT, 3);
      const targetY = HORIZON_Y + 52 + Math.cos(elapsedTime * 1.45) * 16;
      e.x = HORIZON_X + Math.sin(elapsedTime * 1.08) * 68 * easeE;
      e.y = (HORIZON_Y - 70) * (1 - easeE) + targetY * easeE;

      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0 && e.entryT >= 0.9) {
        e.fireballTimer = 2.25;
        spawnVolley(e.x, e.y + 18, 2, false, 0.98, 'fox');
      }
      continue;
    }

    if (e.type === 'fox_decoy') {
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      const queen = enemies.find((q) => q.id === e.ownerId);
      const anchorX = queen ? queen.x : HORIZON_X;
      const anchorY = queen ? queen.y : HORIZON_Y + 34;
      const goalX = Math.max(52, Math.min(DESIGN_W - 52, anchorX + e.decoySide * (96 + Math.sin(e.phase * 0.9) * 18)));
      const goalY = Math.max(166, Math.min(DESIGN_H - 260, anchorY + 38 + Math.cos(e.phase * 1.1) * 24));
      e.x += (goalX - e.x) * Math.min(1, dt * 6);
      e.y += (goalY - e.y) * Math.min(1, dt * 6);
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0 && e.stunTimer <= 0) {
        e.fireballTimer = 2.75;
        spawnFireball(e.x, e.y, false, 0.92, 'fox', e.decoySide * 38);
      }
      continue;
    }

    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
    } else {
      const diveBoost = e.type === 'crow' && e.z > 0.64 ? 1.45 : 1.0;
      e.z += e.vz * diveBoost * worldDt;
    }
    const sway = e.type === 'fox' ? Math.sin(e.phase * 1.55) * 52 : Math.sin(e.phase) * 16;
    const persp = 0.24 + e.z * 0.86;
    e.x = Math.max(44, Math.min(DESIGN_W - 44, HORIZON_X + e.laneX * persp + sway * e.z));
    e.y = Math.max(138, Math.min(DESIGN_H - 210, HORIZON_Y + e.laneY * persp + Math.cos(e.phase) * 8));

    const allowEnemyFire = guideState.done || guideState.step >= 1;
    if (allowEnemyFire && e.type === 'cauldron' && e.z > 0.26 && e.z < 0.88 && e.stunTimer <= 0) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 2.15;
        spawnVolley(e.x, e.y, actIdx >= 1 ? 3 : 2, false, 0.98, 'demon');
      }
    } else if (allowEnemyFire && e.type === 'fox' && e.z > 0.34 && e.z < 0.86 && e.stunTimer <= 0) {
      e.fireballTimer -= worldDt;
      if (e.fireballTimer <= 0) {
        e.fireballTimer = 2.55;
        spawnFireball(e.x, e.y, false, 0.98, 'fox', (Math.random() - 0.5) * 80);
      }
    }

    if (e.z >= 1.0) {
      const type = e.type;
      enemies.splice(i, 1);
      if (type !== 'lotus' && type !== 'thunder' && type !== 'frost') {
        loseHeart(type === 'lantern' ? '鬼灯煞爆，失一灵心！' : '魔煞突破剑阵，失一灵心！');
        if (mode !== 'playing') break;
      }
    }
  }

  // 更新魔弹
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.phase += dt * 12;
    fb.z += fb.vz * (fb.reflected ? dt : worldDt);

    if (fb.reflected) {
      const boss = enemies.find((e) => e.type === 'boss' || e.type === 'miniboss');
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

      const hitTarget = target && Math.hypot(fb.x - target.x, fb.y - target.y) < (target.type === 'boss' ? 66 : (target.type === 'miniboss' ? 54 : 40));
      if (hitTarget || fb.z <= 0.22) {
        fireballs.splice(i, 1);
        const splashR = fb.super ? 104 : 66;
        spawnImpact(fb.x, fb.y, { kind: fb.super ? 'gold' : 'cyan', scale: fb.super ? 1.65 : 1.2, maxR: splashR });
        burstCelestialFX(fb.x, fb.y, fb.super ? '#FFF0B8' : '#5EF0DA', fb.super ? 26 : 16);
        if (target && enemies.indexOf(target) !== -1) {
          if (target.type === 'boss') {
            if (fb.super && target.armor > 0) {
              target.armor = 0;
              target.vulnTimer = 2.2;
            }
            target.stunTimer = Math.max(target.stunTimer, 1.2);
            const dmg = fb.super ? 3 : 2;
            damageBoss(target, dmg, fb.super ? '完美逆杀重创 +520！' : '莲盾反魔重创 +380！', fb.super ? 520 : 380, true);
          } else {
            target.stunTimer = Math.max(target.stunTimer, 1.2);
            hitEnemy(target, Math.atan2(target.y - fb.y, target.x - fb.x), fb.super ? 5 : 3, true, true, true);
          }
        }
        const snap = enemies.slice();
        for (let k = snap.length - 1; k >= 0; k--) {
          const other = snap[k];
          if (!other || other === target || enemies.indexOf(other) === -1 || other.type === 'boss') continue;
          if (other.type === 'lotus' || other.type === 'thunder' || other.type === 'frost') continue;
          if (Math.hypot(other.x - fb.x, other.y - fb.y) <= splashR) {
            other.stunTimer = Math.max(other.stunTimer, 0.9);
            hitEnemy(other, Math.atan2(other.y - fb.y, other.x - fb.x), 3, true, true, fb.super);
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
  for (let i = riftSlashes.length - 1; i >= 0; i--) {
    riftSlashes[i].life -= dt;
    if (riftSlashes[i].life <= 0) riftSlashes.splice(i, 1);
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

  // 1. 全屏预烘焙厚涂九霄青冥晓云 / 贰境赤霞鬼鼎 / 叁境紫霄天劫底图 + 桌面宽屏预烘焙双翼画卷与轻量动态星屑
  scaler.beginFullBleed();
  drawPaintedBackdrop(ctx, scaler.view.cssW, scaler.view.cssH, assets, stormBlend, elapsedTime, scaler.view.dpr, duskBlend);
  drawDesktopSideAtmosphere(ctx, scaler.view.cssW, scaler.view.cssH, scaler.view.offsetX, elapsedTime, duskBlend, stormBlend, scaler.view.dpr);

  // 全屏无接缝「万剑归宗」压暗天穹（彻底修复桌面 1280x720 竖直黑缝！）
  drawUltimateBackdropDim(ctx, scaler.view.cssW, scaler.view.cssH, ultimateSeq);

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

  // 上升星光仙气微尘 / 贰境赤金火星余烬 / 叁境紫雷灵屑
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const inDusk = duskBlend > 0.45 && stormBlend <= 0.5;
  const inStorm = stormBlend > 0.5;
  const moteStep = scaler.view.dpr <= 1.5 ? 2 : 1;
  for (let i = 0; i < spiritMotes.length; i += moteStep) {
    const m = spiritMotes[i];
    if (inDusk) {
      ctx.fillStyle = m.gold ? 'rgba(255, 214, 118, 0.84)' : 'rgba(255, 114, 62, 0.72)';
    } else if (inStorm) {
      ctx.fillStyle = m.gold ? 'rgba(255, 240, 184, 0.58)' : 'rgba(202, 134, 255, 0.52)';
    } else {
      ctx.fillStyle = m.gold ? 'rgba(255, 240, 184, 0.52)' : 'rgba(94, 240, 218, 0.45)';
    }
    ctx.beginPath();
    ctx.arc(m.x, m.y, inDusk ? m.r * 1.35 : m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (mode === 'title') {
    drawTitleStarCompass(ctx, DESIGN_W * 0.5, 348, elapsedTime, glowCyan, glowGold, assets);
    ctx.restore();
    return;
  }

  // 3. 玄冰法阵、预烘焙青莲破云光莲波、「周天剑涡」蓄力青环与旋涡
  for (let i = 0; i < frostMandalas.length; i++) {
    drawFrostMandala(ctx, frostMandalas[i], glowCyan);
  }
  for (let i = 0; i < lotusWaves.length; i++) {
    drawLotusBurstWave(ctx, lotusWaves[i], glowCyan, glowGold);
  }
  drawLoopChargeRing(ctx, loopCharge, elapsedTime, glowCyan);
  for (let i = 0; i < swordVortexes.length; i++) {
    drawSwordVortex(ctx, swordVortexes[i], elapsedTime, glowCyan, glowGold, assets);
  }

  // 4. 景深排序绘制 AAA 厚涂妖邪、聚魂鬼灯、鎏金凤冠九尾妖后、太古魔尊与仙缘奇物
  const sorted = enemies.slice().sort((a, b) => a.z - b.z);
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    const scale = 0.48 + e.z * 0.78;
    if (e.type === 'boss') {
      drawSwordDemonBoss(ctx, e, glowGold, glowViolet, glowCrimson, assets);
    } else if (e.type === 'miniboss') {
      drawNineTailQueen(ctx, e, glowGold, glowViolet, glowCrimson, assets);
    } else if (e.type === 'fox_decoy') {
      drawPhantomFoxDecoy(ctx, e, glowViolet, assets);
    } else if (e.type === 'lantern') {
      drawGhostLantern(ctx, e.x, e.y, scale, e.phase, e.hitFlash, glowCyan, glowCrimson, e.frostMarked || 0);
    } else if (e.type === 'crow') {
      drawDemonCrow(ctx, e.x, e.y, scale, e.phase, e.hitFlash, glowCrimson, assets, e.frostMarked || 0);
    } else if (e.type === 'fox') {
      drawSpiritFox(ctx, e.x, e.y, scale, e.phase, e.hitFlash, glowViolet, assets, e.frostMarked || 0);
    } else if (e.type === 'cauldron') {
      const chargeRatio = e.fireballTimer < 1.05 ? (1 - e.fireballTimer / 1.05) : 0;
      drawDemonCauldron(ctx, e.x, e.y, scale, e.phase, e.armor, e.hitFlash, chargeRatio, glowViolet, glowCrimson, assets, e.vulnTimer, e.frostMarked || 0);
    } else if (e.type === 'thunder') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'thunder', glowGold);
    } else if (e.type === 'frost') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'frost', glowCyan);
    } else if (e.type === 'lotus') {
      drawCelestialRune(ctx, e.x, e.y, scale, e.phase, 'lotus', glowCyan);
    }
  }

  // 5. 魔煞火球 / 狐火灵矢 / 弹反仙珠
  for (let i = 0; i < fireballs.length; i++) {
    drawCelestialOrb(ctx, fireballs[i], glowCyan, glowCrimson, glowGold, glowViolet);
  }

  // 6. 万剑天门太虚巨剑、双修化境青金双龙、紫金天雷与星芒冲击波
  drawUltimateHeavenGate(ctx, ultimateSeq, elapsedTime, glowCyan, glowGold, assets);
  for (let i = 0; i < celestialDragons.length; i++) {
    drawCelestialDragon(ctx, celestialDragons[i], glowCyan, glowGold, assets);
  }
  for (let i = 0; i < lightningArcs.length; i++) {
    drawForkedLightning(ctx, lightningArcs[i], glowGold, glowViolet);
  }
  for (let i = 0; i < shockwaves.length; i++) {
    drawImpactStar(ctx, shockwaves[i], glowCyan, glowGold, glowCrimson);
  }
  for (let i = 0; i < riftSlashes.length; i++) {
    drawRiftSlashBeam(ctx, riftSlashes[i], glowCyan, glowGold);
  }

  // 7. 万剑归宗天降剑雨 & 万剑回响剑气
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

  // 8. 剑阵光链（三才 / 五行 / 七星凌霄·青金龙脊光链）+ 实时游龙本命飞剑群
  const activeCount = getActiveSwordCount();
  const isSevenStar = currentTierIdx >= 3;
  drawSwordArrayAura(ctx, spiritSwords, activeCount, currentTierIdx, aim, elapsedTime, tierAscendTimer, glowCyan, glowGold);

  const isGoldArray = aim.swordSealBonus || activeCount >= 5 || ultCharge >= 100;
  for (let i = activeCount - 1; i >= 0; i--) {
    const sw = spiritSwords[i];
    const isMain = i === 0;
    const gold = isSevenStar || isGoldArray || (activeCount >= 3 && i % 2 === 1);
    if (sw.trail.length >= 2) {
      drawTaperedRibbon(
        ctx,
        sw.trail,
        isMain ? (isSevenStar ? 18 : 15) : (isSevenStar ? 13 : 10),
        gold ? '#D9921A' : '#189E92',
        gold ? '#FFE082' : '#5EF0DA',
        '#FFFFFF',
        isMain ? 0.96 : (isSevenStar ? 0.86 : 0.78)
      );
    }
    drawSpiritSword(ctx, sw.x, sw.y, sw.angle, isMain ? (isSevenStar ? 1.06 : 0.96) : (isSevenStar ? 0.84 : 0.76), gold, gold ? glowGold : glowCyan, assets);
  }

  // 9. 预烘焙青莲剑盾护体光莲 + 受击/新手护体金青无敌环
  drawLotusShield(ctx, lotusShield, elapsedTime, glowCyan, glowGold);
  drawInvulnWardRing(ctx, aim.x, aim.y, invulnTimer, elapsedTime, glowCyan, glowGold);

  // 9.5 实时空间视觉指引 + 魔尊亮印对诀巨幅篆印提示
  drawSpatialGuides(ctx, guideState, enemies, fireballs, gesture.isActive(), gesture.isHandVisible(), elapsedTime, glowCyan, glowGold);
  const ritualBoss = enemies.find((e) => e.type === 'boss' && e.ritual && e.ritual.active);
  if (ritualBoss) {
    const req = getBossCurrentCallout(ritualBoss);
    if (req) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 9.5);
      const total = ritualBoss.ritual.seq.length;
      const done = ritualBoss.ritual.stepIdx;
      const cx = DESIGN_W * 0.5;
      const cy = Math.min(DESIGN_H * 0.44, ritualBoss.y + 114);
      const frac = Math.max(0, Math.min(1, ritualBoss.ritual.timer / Math.max(0.1, ritualBoss.ritual.maxTimer)));

      ctx.save();
      // 外圈道门呼吸法环 + 倒计时金弧
      ctx.fillStyle = 'rgba(10, 14, 28, 0.86)';
      ctx.strokeStyle = req.ring;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 146, cy - 30, 292, 60, 16) : ctx.rect(cx - 146, cy - 30, 292, 60);
      ctx.fill();
      ctx.stroke();

      // 左侧巨型发光篆印圆章
      const sx = cx - 108;
      ctx.beginPath();
      ctx.arc(sx, cy, 21 + pulse * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(24, 18, 42, 0.96)';
      ctx.fill();
      ctx.strokeStyle = req.color;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, cy, 25, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
      ctx.strokeStyle = '#FFE488';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.fillStyle = req.color;
      ctx.font = '900 22px "Songti SC", "Noto Serif SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(req.glyph, sx, cy + 1);

      // 右侧对诀说明与步进圆点
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFF7DE';
      ctx.font = '800 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`魔尊亮印【${req.name}】 (${done + 1}/${total})`, cx - 76, cy - 9);
      ctx.fillStyle = req.color;
      ctx.font = '700 12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(gesture.isActive() ? req.camTip : req.touchTip, cx - 76, cy + 11);
      ctx.restore();
    }
  }

  // 10. 预烘焙星尘与花瓣粒子池（零 save/restore 堆叠）
  drawParticlePool(ctx, particles, PARTICLE_POOL_SIZE);

  // 11. 高对比度防重叠仙气飘字（避让破空字横幅区，零互相遮挡）
  ctx.save();
  ctx.font = 'bold 15px "Songti SC", "Noto Serif SC", serif';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.0;
  ctx.strokeStyle = 'rgba(4, 12, 20, 0.96)';
  const cutInY = DESIGN_H * 0.23;
  for (let i = 0; i < floaters.length; i++) {
    const f = floaters[i];
    if (cutInBanner.active && Math.abs(f.y - cutInY) < 34) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, (f.life / f.maxLife) * 1.25));
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();

  // 12. 灵指针星（「剑意内视」左右冷却微弧 + 黄金弹反预警闪光环）与主舞台星光灵手
  if (gesture.isActive()) {
    const handPts = gesture.getStageHandPoints();
    if (handPts) {
      drawCelestialHand(ctx, handPts, aim.swordSealBonus, aim.tension, glowCyan, glowGold);
    }
  }
  const hasParryOrb = fireballs.some((fb) => !fb.reflected && fb.z >= 0.56);
  drawGuideStar(ctx, aim, elapsedTime, glowCyan, glowGold, {
    lotusReadyRatio: 1 - Math.max(0, Math.min(1, lotusCd / LOTUS_COOLDOWN_DUR)),
    shieldReadyRatio: 1 - Math.max(0, Math.min(1, shieldCd / SHIELD_COOLDOWN_DUR)),
    vortexReady: vortexCd <= 0,
    vortexReadyRatio: 1 - Math.max(0, Math.min(1, vortexCd / VORTEX_COOLDOWN_DUR)),
    parryAlert: hasParryOrb,
    parryRefundFlash: shieldRefundFlash,
  });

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

// 自适应 DPR 稳帧调速器（rawMs 上限放宽至 <=900ms 兼容弱机/软渲染，仍过滤 >1000ms 切后台毛刺；严守 <=1.002 等比！）
const slowFrameWindow = [];
function updateAdaptiveDpr(rawMs) {
  if (mode !== 'playing' || hitstopTime > 0 || rawMs <= 0 || rawMs > 900) return;
  if (scaler.view.dpr <= 1.25 || scaler.getMaxDpr() <= 1.25) return;
  slowFrameWindow.push(rawMs);
  if (slowFrameWindow.length > 14) slowFrameWindow.shift();
  if (slowFrameWindow.length === 14) {
    let sum = 0;
    for (let i = 0; i < 14; i++) sum += slowFrameWindow[i];
    if (sum / 14 > 42) {
      const curCap = scaler.getMaxDpr();
      scaler.setMaxDpr(curCap > 1.5 ? 1.5 : 1.25);
      slowFrameWindow.length = 0;
    }
  }
}

// 主动画循环（无静默吞错 catch，异常清晰可见 + 三重生命周期稳态停启）
let rafId = 0;
let lastFrameMs = 0;
let lifecyclePaused = false;

function loop(nowMs) {
  if (lifecyclePaused) {
    rafId = 0;
    return;
  }
  rafId = 0;
  const rawMs = lastFrameMs ? Math.max(0, nowMs - lastFrameMs) : 16.67;
  const dt = lastFrameMs ? Math.min(0.05, rawMs * 0.001) : 0.016;
  lastFrameMs = nowMs;
  updateAdaptiveDpr(rawMs);
  update(dt, nowMs);
  render();
  if (!lifecyclePaused) {
    rafId = window.requestAnimationFrame(loop);
  }
}

function startLoop() {
  if (rafId) return;
  lastFrameMs = 0;
  slowFrameWindow.length = 0;
  rafId = window.requestAnimationFrame(loop);
}

const lifecycle = bindS5Lifecycle({
  onPause(reason = 'hidden') {
    lifecyclePaused = true;
    clearBossVictoryTimer();
    clearToastTimer();
    clearShieldRefundTimer();
    clearBountyHideTimer();
    if (bountyState.completed || bountyState.fading) {
      bountyState.completed = false;
      bountyState.fading = false;
      bountyPill.classList.add('hidden');
      bountyPill.classList.remove('completed', 'fading');
    }
    loopTrail.length = 0;
    slashTrail.length = 0;
    loopCharge.active = false;
    loopCharge.alpha = 0;
    slowFrameWindow.length = 0;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    audio.suspendAll();
    gesture.setPaused(true, true, reason);
  },
  onResume() {
    lifecyclePaused = false;
    audio.resumeAll();
    if (mode === 'playing') {
      if (pendingBossVictory) {
        finishGame(true);
      } else {
        gesture.setPaused(false);
      }
    }
    startLoop();
  },
});

updateBestChip();
updateCodexChip();
syncHUD(true);
startLoop();

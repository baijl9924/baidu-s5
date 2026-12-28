/**
 * 摸摸布丁 · Round 2 主游戏协调器
 * - 彻底释放 GPU 硬件加速（主画布移除 willReadFrequently）+ 60fps 零 GC 对象池
 * - 抛物线空接小饼干技巧（点击/拖拽预览 + 完美空接连击暴击 / 落地嗅嗅刨爪吃零挫败）
 * - 左爪 → 右爪 → 双爪三连击掌大满贯（45ms 顿帧 + 升调五声音阶 + 满屏肉垫彩花）
 * - 8 品种真实性格微行为 + 动态昵称全同步 + 三时段精准分池拍立得寄语
 * - 页内「今日拍立得治愈相册墙」（最多 9 张，内存+本地双兜底）+ 2 款隐藏解锁穿搭
 * - 全双端安全区/胶囊避让 + 前后台完整停转 + 权限拒绝优雅降级无残留气泡
 */

import { createAudioEngine } from './audio.js';
import { createPuddingGestureEngine } from './gesture.js';
import {
  BREEDS,
  ACCESSORIES,
  CUSHION_THEMES,
  HEAD_X,
  HEAD_Y,
  HEAD_SCALE,
  buildBreedRig,
  createFurField,
  drawPuppyScene,
  drawJingleBell,
  drawBoneBiscuit,
  drawTreatAimGuide,
  drawHighFiveTarget,
  drawHandCursor,
  drawHeartShape,
  drawPawIcon,
  renderRoomCanvas,
} from './dog.js';

const $ = (s) => document.querySelector(s);
const PI = Math.PI;
const TAU = PI * 2;
const { sin, cos, pow, abs, min, max, hypot, exp } = Math;
const clip = (n, a = 0, b = 1) => max(a, min(n, b));
const mix = (a, b, t) => a + (b - a) * t;

/* ==================== 安全存储降级（无权限沙盒零报错） ==================== */
const store = (() => {
  const mem = Object.create(null);
  return {
    get(k, fb) {
      try {
        const ls = window.localStorage;
        if (ls && typeof ls.getItem === 'function') {
          const v = ls.getItem(k);
          if (v !== null) return v;
        }
      } catch (_) {}
      return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : fb;
    },
    set(k, v) {
      const sv = String(v);
      mem[k] = sv;
      try {
        const ls = window.localStorage;
        if (ls && typeof ls.setItem === 'function') {
          ls.setItem(k, sv);
        }
      } catch (_) {}
    },
  };
})();

/* ==================== 常量、图鉴、动态心愿与三时段精准拍立得寄语 ==================== */
const BADGES = [
  { id: 'sheen', label: '✨ 顺毛丝滑' },
  { id: 'ruffle', label: '🌪️ 薅乱甩头' },
  { id: 'tail', label: '🦊 顺捋长尾' },
  { id: 'boop', label: '👃 鼻尖阿嚏' },
  { id: 'jingle', label: '🔔 铃铛迷弟' },
  { id: 'treat', label: '🍪 空接饼干' },
  { id: 'highfive', label: '🐾 击掌搭档' },
  { id: 'pout', label: '🥺 委屈巴巴' },
];

const BREED_STAMPS = [
  { id: 'golden', name: '奶油金毛', stamp: '💛 温柔贴掌' },
  { id: 'shiba', name: '赤柴犬', stamp: '🦊 傲娇蹭掌' },
  { id: 'blackshiba', name: '豆黑柴', stamp: '🖤 得意卷尾' },
  { id: 'samoyed', name: '萨摩耶', stamp: '❄️ 飘雪微笑' },
  { id: 'corgi', name: '小柯基', stamp: '🍑 电动桃臀' },
  { id: 'teddy', name: '焦糖泰迪', stamp: '🦘 开心小跳' },
  { id: 'collie', name: '黑白边牧', stamp: '🎓 专注歪头' },
  { id: 'westie', name: '西高地', stamp: '⚡ 机灵双汪' },
];

const POLAROID_STICKERS = [
  { id: 'paw', label: '🐾 小爪印', short: '🐾', bg: '#fff3d6', border: '#e58644', color: '#a8441c' },
  { id: 'sweet', label: '💕 今日最甜', short: '💕', bg: '#ffe8ee', border: '#e86888', color: '#b53156' },
  { id: 'star', label: '🌟 满分修勾', short: '🌟', bg: '#fff7d4', border: '#e2a322', color: '#995c0c' },
];

const WISH_POOL = [
  { id: 'smoothBack', tpl: '顺毛从左向右撸{name}的背', target: 3 },
  { id: 'feedTreat', tpl: '给{name}抛一块香脆小饼干', target: 1 },
  { id: 'highFive', tpl: '和{name}完成元气击掌', target: 1 },
  { id: 'ringBell', tpl: '摇响金色小铃铛逗{name}', target: 2 },
  { id: 'chinScratch', tpl: '挠挠{name}软软的下巴听呼噜', target: 2 },
  { id: 'ruffleShake', tpl: '逆毛薅蓬{name}再松手看甩头', target: 1 },
  { id: 'noseBoop', tpl: '轻轻点一下{name}的小黑鼻尖', target: 1 },
];

const CHONK_LABELS = ['超苗条', '纤细', '轻盈', '偏瘦', '匀称', '标准', '微胖', '圆润', '肉嘟嘟', '大圆团', '液态圆团'];
const TIME_MODES = ['day', 'sunset', 'night'];
const TIME_LABELS = { day: '午后阳光', sunset: '橘子晚霞', night: '月夜台灯' };
const TIME_ICONS = { day: 'sun', sunset: 'sunset', night: 'moon' };

// 严格按三时段分池：月夜绝不出现“阳光”字样！
const POLAROID_QUOTES_BY_TIME = {
  day: [
    '“午后暖阳洒在软垫上，被你顺毛摸到快融化啦~”',
    '“窗边光斑暖洋洋的，有小饼干还有最好的你！”',
    '“每一根蓬松绒毛都晒得金灿灿，最喜欢陪你晒太阳啦！”',
  ],
  sunset: [
    '“橘色落日把客厅涂成蜂蜜色，靠着你超级安心~”',
    '“晚霞轻轻落在耳尖上，想和你一直玩到黄昏呀！”',
    '“微风带着晚霞香，今天也要一起吃掉落日味小饼干！”',
  ],
  night: [
    '“温柔月光洒在软垫上，窝在你手心里打着晚安呼噜~”',
    '“台灯暖黄、虫鸣轻轻，今晚也要在梦里和你击掌哦~”',
    '“月色静悄悄的，被你温柔摸头就是最甜的晚安！”',
  ],
};

/* ==================== DOM 引用（主画布移除 willReadFrequently，全速 GPU 渲染！） ==================== */
const roomOffscreen = document.createElement('canvas');
const pupCanvas = $('#pup');
const pupCtx = pupCanvas.getContext('2d', { alpha: false }) || pupCanvas.getContext('2d');
const elLove = $('#love');
const elPetCount = $('#petCount');
const elDogName = $('#dogName');
const tipEl = $('#coach');
const talkEl = $('#talk');
const noticeEl = $('#notice');
const badgeToastEl = $('#badgeToast');
const comboToastEl = $('#comboToast');
const guideEl = $('#guide');
const studioEl = $('#studio');
const monitorEl = $('#monitor');
const camVideoEl = $('#camVideo');
const monitorCanvasEl = $('#monitorCanvas');
const camReadoutEl = $('#camReadout');
const camLegendEl = $('#camLegend');
const camButtonEl = $('#gesture');
const onboardEl = $('#onboard');
const entryGateEl = $('#entryGate');
const wishBarEl = $('#wishBar');
const wishStarsEl = $('#wishStars');
const wishTextEl = $('#wishText');
const wishProgEl = $('#wishProg');
const polaroidModalEl = $('#polaroidModal');
const polaroidImgEl = $('#polaroidImg');
const polaroidTitleEl = $('#polaroidTitle');
const polaroidCaptionEl = $('#polaroidCaption');
const polaroidSignEl = $('#polaroidSign');
const polaroidStampEl = $('#polaroidStamp');
const polaroidStickerEl = $('#polaroidSticker');
const polaroidStampBtnEl = $('#polaroidStampBtn');
const shutterFlashEl = $('#shutterFlash');
const albumModalEl = $('#albumModal');
const albumGridEl = $('#albumGrid');
const albumEmptyEl = $('#albumEmpty');
const albumQuotaEl = $('#albumQuota');
const albumCountEl = $('#albumCount');

/* ==================== 持久化状态 ==================== */
let breedIdx = clip(parseInt(store.get('pudding_breed', '0'), 10) || 0, 0, BREEDS.length - 1);
let chonkStep = clip(parseInt(store.get('pudding_chonk', '5'), 10) || 5, 0, 10);
let sizePct = clip(parseInt(store.get('pudding_size', '100'), 10) || 100, 78, 118);
let accId = store.get('pudding_acc', 'scarf');
let cushionId = store.get('pudding_cushion', 'mint');
let timeMode = TIME_MODES.includes(store.get('pudding_time', 'day')) ? store.get('pudding_time', 'day') : 'day';
let totalPets = parseInt(store.get('pudding_pets', '0'), 10) || 0;
let love = clip(parseInt(store.get('pudding_love', '2'), 10) || 2, 1, 5);
let loveGain = 0;
let unlockedBadges = new Set((store.get('pudding_badges', '') || '').split(',').filter(Boolean));
let unlockedBreedStamps = new Set((store.get('pudding_breed_stamps', '') || '').split(',').filter(Boolean));
let blissRounds = parseInt(store.get('pudding_bliss_rounds', '0'), 10) || 0;
let soundEnabled = store.get('pudding_sound', '1') !== '0';

// 页内拍立得治愈相册墙（最多 9 张，内存 + localStorage 双兜底）
const ALBUM_MAX = 9;
let albumPhotos = (() => {
  try {
    const raw = store.get('pudding_album_v2', '');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, ALBUM_MAX);
    }
  } catch (_) {}
  return [];
})();

const curBreed = () => BREEDS[breedIdx];
const dogNick = () => curBreed().nickname;
const chonkFactor = () => 0.80 + (chonkStep / 10) * 0.50;
const sizeFactor = () => sizePct / 100;
const bodyScaleX = () => mix(1, chonkFactor(), 0.50) * curBreed().bodyLong;
const bodyScaleY = () => mix(1, chonkFactor(), 0.36);

function isAccessoryUnlocked(acc) {
  if (!acc || !acc.unlock) return true;
  if (acc.unlock === 'bliss') return blissRounds >= 1;
  if (acc.unlock === 'badges') return unlockedBadges.size >= 4;
  return true;
}

function isCushionUnlocked(theme) {
  if (!theme || !theme.unlock) return true;
  if (theme.unlock === 'pets') return totalPets >= (theme.target || 8);
  if (theme.unlock === 'polaroid') return albumPhotos.length >= 1 || blissRounds >= 1;
  return true;
}

// 如果历史存储里的配饰或软垫尚未解锁，回退至默认值
if (!isAccessoryUnlocked(ACCESSORIES.find((a) => a.id === accId))) {
  accId = 'scarf';
}
if (!isCushionUnlocked(CUSHION_THEMES.find((c) => c.id === cushionId))) {
  cushionId = 'mint';
}

/* ==================== 音频与品种模型缓存 ==================== */
const audio = createAudioEngine({
  initialMuted: !soundEnabled,
  onMuteChange(m) {
    soundEnabled = !m;
    store.set('pudding_sound', m ? '0' : '1');
  },
});
audio.setBreedPitch(curBreed().pitchMul);
audio.setTimeMode(timeMode);

function playBreedBark(pitchMul = 1.0, doubleBark = true) {
  const crisp = curBreed().id === 'westie';
  audio.playHappyBark(pitchMul, doubleBark || crisp, crisp);
  if (crisp && hadActivePlay) unlockBreedStamp('westie');
}

const rigCache = new Map();
let currentRig = null;
const furField = createFurField();

function syncBreedCopy() {
  const br = curBreed();
  const nick = br.nickname;
  elDogName.textContent = br.title;
  const tag = $('#breedTag');
  if (tag) tag.textContent = `${br.name} · ${nick}`;
  const entryTitle = $('#entryTitle');
  if (entryTitle) entryTitle.textContent = `🐾 选个方式开始陪${nick}玩`;
  const pClose = $('#polaroidClose');
  if (pClose) pClose.textContent = `继续陪${nick}玩`;
  const gTitle = $('#guideTitle');
  if (gTitle) gTitle.textContent = `和${nick}的治愈小秘籍`;
  const gOk = $('#guideOk');
  if (gOk) gOk.textContent = `继续陪${nick}玩`;
  renderWishUI();
  if (!onboardEl.hidden) renderOnboard();
}

function loadCurrentBreedRig() {
  const br = curBreed();
  if (!rigCache.has(br.id)) {
    rigCache.set(br.id, buildBreedRig(br));
  }
  currentRig = rigCache.get(br.id);
  audio.setBreedPitch(br.pitchMul);
  syncBreedCopy();
}

/* ==================== 舞台尺寸严格等比定标（双端黄金取景框 + 零每帧回流） ==================== */
let W = 390;
let H = 844;
let S = 0.5;
let X = 195;
let Y = 420;
let dpr = 1;
let adaptiveDprCap = 1.5;
let stageRect = { left: 0, top: 0, width: 390, height: 844 };

function fit() {
  const r = pupCanvas.getBoundingClientRect();
  stageRect = r;
  W = max(1, Math.round(r.width));
  H = max(1, Math.round(r.height));
  const shortH = H <= 519;
  const portrait = W / H < 0.88;
  // 桌面端合理收束缩放并微调纵坐标，既让前爪完整高于入场卡与底栏，又确保头顶呆毛/立耳与心愿条、气泡零碰压！
  S = (shortH
    ? min(H / 660, W / 960)
    : portrait
      ? min(H / 860, W / 920)
      : min(H / 860, W / 1060)) * sizeFactor();
  X = W * 0.5 - 4 * S;
  Y = H * (shortH ? 0.45 : portrait ? 0.435 : 0.434);
  dpr = min(adaptiveDprCap, window.devicePixelRatio || 1, 1800 / max(W, H));

  roomOffscreen.width = max(1, Math.round(W * dpr));
  roomOffscreen.height = max(1, Math.round(H * dpr));
  pupCanvas.width = roomOffscreen.width;
  pupCanvas.height = roomOffscreen.height;

  document.body.classList.toggle('theme-night', timeMode === 'night');
  document.body.classList.toggle('theme-sunset', timeMode === 'sunset');
  renderRoomCanvas(roomOffscreen, W, H, dpr, X, Y, S, timeMode, cushionId);

  pupCtx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in pupCtx) pupCtx.imageSmoothingQuality = 'low';
  pupCtx.setTransform(1, 0, 0, 1, 0, 0);
  pupCtx.drawImage(roomOffscreen, 0, 0);
  pupCtx.lineCap = 'round';
  pupCtx.lineJoin = 'round';
  needFullBgRedraw = true;
}

let needFullBgRedraw = true;
let activeParticleCount = 0;

/* ==================== 零 GC 粒子对象池（新增肉垫彩花 paw + 萨摩耶雪白绒球 snowFluff！） ==================== */
const PARTICLE_CAP = 128;
const PAW_COLORS = ['#ff8577', '#ffbe5c', '#ff98b6', '#72d4b4', '#ffa45b'];
const particles = Array.from({ length: PARTICLE_CAP }, () => ({
  active: false,
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  r: 1,
  born: 0,
  life: 1,
  kind: 'heart',
  spin: 0,
  color: '#ff8577',
}));
let particleCursor = 0;
let lastHeartAt = -10;

function burst(x, y, n = 4, kind = 'heart') {
  if (kind === 'heart') lastHeartAt = t;
  for (let i = 0; i < n; i++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_CAP;
    const a = (i * TAU) / max(1, n) + Math.random() * 0.65;
    p.active = true;
    p.x = x;
    p.y = y;
    const spread = kind === 'paw' ? (95 + Math.random() * 195) : kind === 'snowFluff' ? (45 + Math.random() * 115) : (35 + Math.random() * 95);
    p.dx = cos(a) * spread;
    p.dy = sin(a) * (kind === 'paw' ? 140 : 68) - (kind === 'crumb' ? 95 : kind === 'fluff' || kind === 'snowFluff' ? 75 : kind === 'paw' ? 175 : 125);
    p.r = kind === 'paw' ? (0.68 + Math.random() * 0.52) : (0.55 + Math.random() * 0.50);
    p.born = t;
    p.life = kind === 'crumb' ? 0.68 : kind === 'snowFluff' ? 1.55 : kind === 'paw' ? 1.45 : kind === 'fluff' ? 1.2 : 1.25;
    p.kind = kind;
    p.spin = (Math.random() - 0.5) * 1.4;
    p.color = PAW_COLORS[i % PAW_COLORS.length];
  }
}

function updateAndDrawParticles(dt) {
  let live = 0;
  for (let i = 0; i < PARTICLE_CAP; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const u = (t - p.born) / p.life;
    if (u >= 1) {
      p.active = false;
      continue;
    }
    live += 1;
    p.x += p.dx * dt;
    p.y += p.dy * dt;
    if (p.kind === 'crumb') p.dy += 440 * dt;
    else if (p.kind === 'paw') p.dy += 185 * dt;
    else if (p.kind === 'snowFluff') {
      p.dy -= 18 * dt;
      p.x += sin(t * 4.2 + i) * 18 * dt;
    } else if (p.kind === 'fluff') p.dy -= 26 * dt;
    else p.dy += 16 * dt;
    p.dx *= exp(-dt * (p.kind === 'paw' ? 1.15 : 1.9));

    pupCtx.save();
    pupCtx.translate(p.x, p.y);
    pupCtx.rotate(p.spin * (0.5 + u * 2.8));
    pupCtx.globalAlpha = clip(1.55 - u * 1.55);

    if (p.kind === 'crumb') {
      pupCtx.fillStyle = '#f8c35f';
      pupCtx.strokeStyle = '#9e591c';
      pupCtx.lineWidth = 1.6;
      pupCtx.beginPath();
      pupCtx.ellipse(0, 0, p.r * 5.2, p.r * 7, p.spin, 0, TAU);
      pupCtx.fill();
      pupCtx.stroke();
    } else if (p.kind === 'snowFluff') {
      // 萨摩耶专属雪白软绒球微粒
      pupCtx.fillStyle = '#ffffff';
      pupCtx.beginPath();
      pupCtx.arc(0, 0, p.r * 9.5, 0, TAU);
      pupCtx.arc(p.r * 6, -p.r * 3, p.r * 6.5, 0, TAU);
      pupCtx.arc(-p.r * 5, p.r * 2, p.r * 6.0, 0, TAU);
      pupCtx.fill();
    } else if (p.kind === 'fluff') {
      pupCtx.fillStyle = curBreed().tuftLight;
      pupCtx.beginPath();
      pupCtx.arc(0, 0, p.r * 7.8, 0, TAU);
      pupCtx.arc(p.r * 5, -p.r * 2, p.r * 5.4, 0, TAU);
      pupCtx.fill();
    } else if (p.kind === 'paw') {
      drawPawIcon(pupCtx, 0, 0, p.r * 0.92, p.color, p.spin * 0.6);
    } else if (p.kind === 'spark' || p.kind === 'star') {
      pupCtx.strokeStyle = p.kind === 'star' ? '#ff9f43' : '#ffe378';
      pupCtx.lineWidth = p.kind === 'star' ? 3.8 : 3;
      const len = (p.kind === 'star' ? 11.5 : 7.8) * p.r;
      pupCtx.beginPath();
      pupCtx.moveTo(-len, 0); pupCtx.lineTo(len, 0);
      pupCtx.moveTo(0, -len); pupCtx.lineTo(0, len);
      pupCtx.stroke();
    } else {
      drawHeartShape(pupCtx, 0, 0, p.r * sin(PI * pow(u, 0.65)), '#f86954');
    }
    pupCtx.restore();
  }
  activeParticleCount = live;
}

/* ==================== 核心状态机：修勾物理、品种个性、抛物线空接、三连击掌 ==================== */
let t = 0;
let lastNow = performance.now();
let idle = 0;
let mode = 'pet'; // 'pet' | 'bell' | 'treat' | 'five'
let modeAt = 0;

let hitStopLeft = 0;
let screenPunch = 0;
let blissUntil = -10;

const dog = {
  dragX: 0, dragY: 0, press: 0, hx: 0, hy: 0, rot: 0.03, flop: 0,
  lookX: -0.22, lookY: 0, turn: -0.22, up: 0, lean: 0,
  joy: 0, lick: 0, eat: 0, mouthOpen: 0, curious: 0, sleep: 0, blink: 0,
  earR: 0, earL: 0, boop: 0, chin: 0, sniff: 0, rub: 0, ruffled: 0,
  squishX: 0, squishY: 0, tailStretch: 0, sad: 0, crave: 0,
  pawL: 0, pawR: 0, backRub: 0,
  highFiveLiftL: 0, highFiveLiftR: 0,
  bliss: 0, wagPhase: 0,
  // Round 2 品种专属动态与互动技巧状态
  buttWiggle: 0,
  hopY: 0,
  tsundereX: 0,
  tsundereRot: 0,
  sniffDip: 0,
  catchLunge: 0,
  // Round 3 6秒「翻肚皮狂喜 Fever」状态
  bellyFever: 0,
  bellyKickPhase: 0,
  bellyKickBoost: 0,
};

// 6 秒翻肚皮狂喜 Fever 运行时状态
let feverActive = false;
const FEVER_DURATION = 6.0;
let feverLeft = 0;
let feverRubs = 0;
let feverDistAcc = 0;
let feverCooldownUntil = -10;
let feverLastMilestone = 0;
let feverTalkAt = -10;
let lastFeverRubMs = 0;
let currentPolaroidRecord = null;
let shutterFlashTimer = 0;

let squishVx = 0;
let squishVy = 0;
let angleV = 0;
let rubSpeedSmooth = 0;
let swipeX = 0;
let swipeY = 0;
let swipeTime = -20;
let tousle = 0;
let tailTarget = 0;

let joyUntil = -1;
let sadUntil = -10;
let blinkAt = 2.6;
let strokeAt = -10;
let boopAt = -10;
let pawLAt = -10;
let pawRAt = -10;
let eatUntil = -10;
let lickUntil = -10;
let lastNudgeAt = 0;
let lastWhineAt = -10;
let lastCooAt = -10;
let lastBarkComboAt = -10;
let hadActivePlay = false;
let missedWhineDone = false;

// 品种个性微行为状态
let buttWiggleUntil = -10;
let hopStartAt = -10;
let hopDouble = false;
let tsundereStartAt = -10;
let lastTsundereAt = -10;
let lastSnowEmitAt = -10;
let catchLungeAt = -10;

// 三连击掌 Combo 状态（0: 左爪 -> 1: 右爪 -> 2: 双爪齐举大满贯！）
let highFiveStep = 0;
let highFiveComboUntil = -10;
let highFiveHitLAt = -10;
let highFiveHitRAt = -10;
let highFiveFlashL = 0;
let highFiveFlashR = 0;
let lastHighFiveClickAt = -10;

// 铃铛物理状态
let bellStart = 0;
let bellX = 128;
let bellY = -168;
let bellAng = 0;
let bellAngV = 0;
let bellRing = 0;
let lastBellSfx = -10;
let bellRingCount = 0;
let bellTeased = false;

// 抛物线小饼干 + 空接连击 / 落地嗅嗅刨爪吃状态
let flyingTreat = null; // { x, y, startX, startY, targetX, targetY, arcLift, rot, vrot, age, dur, willAirCatch }
let groundedTreat = null; // { x, y, rot, age, stage: 'bounce'|'sniff'|'eat' }
let airCatchCombo = 0;
const treatAim = {
  down: false,
  active: false,
  downX: 0,
  downY: 0,
  startX: 240,
  startY: 110,
  targetX: 0,
  targetY: 0,
  arcLift: 165,
  willAirCatch: false,
};

// 指针与手势统一状态
const pointer = {
  force: 1,
  x: 0,
  y: 0,
  seen: false,
  down: false,
  source: 'mouse',
  stamp: -10,
  gesture: 'palm',
  activePointerId: null,
};
let region = '';
let contact = 0;
let travel = 0;
let heldFrom = -20;
let lastSweepMs = 0;
let smoothStrokeDist = 0;
let chinScratchAcc = 0;

// 计时器统一登记，切后台全部清理
const activeTimeouts = new Set();
function safeTimeout(fn, ms) {
  const id = window.setTimeout(() => {
    activeTimeouts.delete(id);
    fn();
  }, ms);
  activeTimeouts.add(id);
  return id;
}
function clearAllTimeouts() {
  for (const id of activeTimeouts) {
    window.clearTimeout(id);
  }
  activeTimeouts.clear();
}

/* ==================== 品种个性触发辅助 ==================== */
function triggerBreedExcitement(strength = 1) {
  const id = curBreed().id;
  if (id === 'corgi') {
    buttWiggleUntil = max(buttWiggleUntil, t + 1.65 * strength);
    if (hadActivePlay) unlockBreedStamp('corgi');
  } else if (id === 'teddy') {
    hopStartAt = t;
    hopDouble = strength >= 1.1;
    if (hadActivePlay) unlockBreedStamp('teddy');
  } else if (id === 'samoyed') {
    burst(HEAD_X + dog.hx + 40, HEAD_Y - 60, Math.round(6 * strength), 'snowFluff');
    burst(60, -20, Math.round(5 * strength), 'snowFluff');
    if (hadActivePlay) unlockBreedStamp('samoyed');
  } else if (id === 'golden' && hadActivePlay) {
    unlockBreedStamp('golden');
  }
}

function maybeTriggerShibaTsundere() {
  const id = curBreed().id;
  if (id !== 'shiba' && id !== 'blackshiba') return;
  if (t - lastTsundereAt < 7.5 || t < sadUntil) return;
  const firstStamp = !unlockedBreedStamps.has(id);
  if (firstStamp || Math.random() < 0.34) {
    tsundereStartAt = t;
    lastTsundereAt = t;
    unlockBreedStamp(id);
    say(id === 'blackshiba' ? '哼，看我得意的小卷尾~' : '哼，才不是想被你摸呢…', 1.25);
    safeTimeout(() => {
      if (curBreed().id === 'shiba' || curBreed().id === 'blackshiba') {
        say('好吧就给你蹭一下下~', 1.4);
      }
    }, 620);
  }
}

/* ==================== 连击横幅、消息气泡与通知 ==================== */
let sayUntil = 0;
let tipUntil = 0;
let noticeTimer = 0;
let badgeToastTimer = 0;
let comboToastTimer = 0;
let sayVisible = false;
let tipVisible = false;
let lastCursor = 'default';

function say(text, dur = 1.7) {
  talkEl.textContent = text;
  if (!sayVisible) {
    talkEl.classList.add('show');
    sayVisible = true;
  }
  sayUntil = t + dur;
}

function hideSay() {
  sayUntil = 0;
  if (sayVisible) {
    talkEl.classList.remove('show');
    sayVisible = false;
  }
}

function showComboBanner(text, durMs = 1550) {
  hideSay();
  comboToastEl.textContent = text;
  comboToastEl.classList.add('show');
  if (comboToastTimer) {
    window.clearTimeout(comboToastTimer);
    activeTimeouts.delete(comboToastTimer);
  }
  comboToastTimer = safeTimeout(() => {
    comboToastEl.classList.remove('show');
    comboToastTimer = 0;
  }, durMs);
}

function showBadgeBanner(text, durMs = 2600) {
  if (!onboardEl.hidden || !polaroidModalEl.hidden || !albumModalEl.hidden) return;
  hideSay();
  badgeToastEl.textContent = text;
  badgeToastEl.classList.add('show');
  if (badgeToastTimer) {
    window.clearTimeout(badgeToastTimer);
    activeTimeouts.delete(badgeToastTimer);
  }
  badgeToastTimer = safeTimeout(() => {
    badgeToastEl.classList.remove('show');
    badgeToastTimer = 0;
  }, durMs);
}

function coach(text, dur = 4.2) {
  if (!onboardEl.hidden || document.body.classList.contains('choosing')) {
    if (tipVisible) {
      tipEl.style.opacity = '0';
      tipVisible = false;
    }
    return;
  }
  tipEl.textContent = text;
  if (!tipVisible) {
    tipEl.style.opacity = '1';
    tipVisible = true;
  }
  tipUntil = t + dur;
}

function notice(text, durMs = 3400) {
  if (noticeTimer) {
    window.clearTimeout(noticeTimer);
    activeTimeouts.delete(noticeTimer);
    noticeTimer = 0;
  }
  if (text && !onboardEl.hidden) {
    noticeEl.hidden = true;
    return;
  }
  noticeEl.textContent = text;
  noticeEl.hidden = !text;
  if (text && durMs > 0) {
    noticeTimer = safeTimeout(() => {
      noticeEl.hidden = true;
      noticeTimer = 0;
    }, durMs);
  }
}

/* ==================== 心愿系统、隐藏穿搭解锁与拍立得相册墙 ==================== */
let wishOrderIdx = 0;
let currentWish = { ...WISH_POOL[0], count: 0 };
let wishStreak = 0;
let totalWishesDone = 0;
let polaroidPendingTimer = 0;
let hideCanvasGuides = false;

function formatWishLabel(w) {
  return w.tpl.replace('{name}', dogNick());
}

function renderWishUI() {
  if (feverActive) {
    wishBarEl.classList.add('fever');
    const pct = clip((feverLeft / FEVER_DURATION) * 100, 0, 100);
    wishBarEl.style.setProperty('--fever-pct', `${pct.toFixed(1)}%`);
    wishStarsEl.textContent = '🌟';
    wishTextEl.textContent = `翻肚皮狂喜 · 狂挠软肚皮 x${feverRubs}`;
    wishProgEl.textContent = `${max(0, feverLeft).toFixed(1)}s`;
    return;
  }
  wishBarEl.classList.remove('fever');
  wishBarEl.style.removeProperty('--fever-pct');
  const filled = wishStreak % 3;
  const stars = [0, 1, 2].map((i) => (i < filled ? '★' : '☆')).join('');
  wishStarsEl.textContent = stars;
  wishTextEl.textContent = `小心愿：${formatWishLabel(currentWish)}`;
  wishProgEl.textContent = `${Math.min(currentWish.count, currentWish.target)}/${currentWish.target}`;
}

function checkCushionUnlocks(prevPets, prevAlbumLen, prevBliss) {
  let unlockedTheme = null;
  if (prevPets < 8 && totalPets >= 8) {
    unlockedTheme = CUSHION_THEMES.find((c) => c.id === 'floral');
  } else if (prevAlbumLen < 1 && prevBliss < 1 && (albumPhotos.length >= 1 || blissRounds >= 1)) {
    unlockedTheme = CUSHION_THEMES.find((c) => c.id === 'sakura');
  }
  if (unlockedTheme) {
    renderCushionRow();
    audio.playCushionSwap();
    showBadgeBanner(`🛋️ 解锁软垫：${unlockedTheme.label}！去「换修勾」换上`, 3200);
  }
}

function checkHiddenAccessoryUnlocks(prevBliss, prevBadges) {
  let unlockedNew = '';
  if (prevBliss < 1 && blissRounds >= 1) {
    unlockedNew = '🦆 解锁隐藏头饰：小黄鸭澡盆帽！去「换修勾」戴上吧';
  } else if (prevBadges < 4 && unlockedBadges.size >= 4) {
    unlockedNew = '🐝 解锁隐藏头饰：小蜜蜂发箍！去「换修勾」戴上吧';
  }
  if (unlockedNew) {
    renderAccRow();
    audio.playPentatonicCombo(5, true);
    showBadgeBanner(unlockedNew, 3400);
  }
}

function startBellyFever(reason = 'wish') {
  if (feverActive || isModalOpen()) return false;
  if (reason !== 'wish' && t < feverCooldownUntil) return false;

  feverActive = true;
  feverLeft = FEVER_DURATION;
  feverRubs = 0;
  feverDistAcc = 0;
  feverLastMilestone = 0;
  feverTalkAt = t;
  flyingTreat = null;
  groundedTreat = null;
  treatAim.down = false;
  treatAim.active = false;
  toggleStudio(false);
  dismissEntryGate();

  blissUntil = max(blissUntil, t + FEVER_DURATION + 0.5);
  joyUntil = max(joyUntil, t + FEVER_DURATION + 0.5);
  sadUntil = -10;
  dog.bellyKickBoost = 1.25;
  needFullBgRedraw = true;

  audio.playFeverStart();
  safeTimeout(() => playBreedBark(1.16, true), 120);
  burst(20, 20, 14, 'heart');
  burst(40, -10, 12, 'star');
  burst(-40, 10, 10, 'paw');

  renderWishUI();
  showComboBanner('🌟 翻肚皮狂喜 Fever！狂挠软肚皮！', 2100);
  say(`${dogNick()}翻肚皮啦！快狂挠软肚皮汪~💖`, 2.2);
  coach('🌟 狂挠软肚皮！释放翻肚皮狂喜', 5.8);
  return true;
}

function rubBellyFever(x, y, src, dist = 0, down = false) {
  if (!feverActive) return;
  const hitBelly = hypot(x - 16, y - 34) < 310 || src === 'key';
  if (!hitBelly && !down) return;

  feverDistAcc += down ? 56 : min(dist, 46);
  const nowMs = performance.now();
  if (feverDistAcc < 56 || nowMs - lastFeverRubMs < 75) return;
  feverDistAcc = 0;
  lastFeverRubMs = nowMs;
  feverRubs += 1;

  dog.bellyKickBoost = min(2.4, dog.bellyKickBoost + 0.65);
  squishVx += (Math.random() - 0.5) * 3.0;
  squishVy += 2.0;
  hadActivePlay = true;
  missedWhineDone = false;

  audio.playBellyGiggle(feverRubs);
  const bx = clip(x, -80, 180);
  const by = clip(y, -55, 115);
  burst(bx, by - 36, 2, 'star');
  burst(bx, by - 48, 1, 'heart');

  if (feverRubs % 3 === 0) {
    playBreedBark(1.12 + min(0.18, feverRubs * 0.01), false);
    burst(bx + 20, by - 42, 3, 'paw');
    if (curBreed().id === 'samoyed') burst(bx, by - 36, 4, 'snowFluff');
  }

  countPetTick();
  bond(0.10);
  renderWishUI();

  if (feverRubs >= 5 && feverLastMilestone < 5) {
    feverLastMilestone = 5;
    showComboBanner('✨ 咯咯蹬腿 x5 连挠！', 1400);
  } else if (feverRubs >= 12 && feverLastMilestone < 12) {
    feverLastMilestone = 12;
    showComboBanner('🌟 肚皮暴击 x12 连挠！', 1500);
  } else if (feverRubs >= 20 && feverLastMilestone < 20) {
    feverLastMilestone = 20;
    showComboBanner('💖 笑成小太阳 x20！', 1600);
  }

  if (t - feverTalkAt > 1.35) {
    feverTalkAt = t;
    const lines = [
      '咯咯咯好痒呀汪~💖',
      '四脚朝天超幸福汪呜！',
      `再狂挠一下${dogNick()}软肚皮~`,
      '蹬腿蹬到起飞啦汪！',
    ];
    say(lines[feverRubs % lines.length], 1.3);
  }
}

function finishBellyFever() {
  if (!feverActive) return;
  const finalRubs = feverRubs;
  const prevBliss = blissRounds;
  const prevAlbumLen = albumPhotos.length;
  blissRounds += 1;
  store.set('pudding_bliss_rounds', blissRounds);

  // 定格超治愈翻肚皮笑脸拍立得
  dog.bellyFever = 1;
  feverActive = false;
  feverLeft = 0;
  feverCooldownUntil = t + 9.0;
  renderWishUI();

  openPolaroidCard(true, { fromFever: true, feverRubs: finalRubs });
  checkHiddenAccessoryUnlocks(prevBliss, unlockedBadges.size);
  checkCushionUnlocks(totalPets, prevAlbumLen, prevBliss);
}

function advanceWish(wishId, amount = 1) {
  if (currentWish.id !== wishId) return;
  currentWish.count += amount;
  renderWishUI();
  if (currentWish.count >= currentWish.target) {
    totalWishesDone += 1;
    wishStreak += 1;
    bond(0.85);
    audio.playChime(1.08);
    playBreedBark(1.12, true);
    triggerBreedExcitement(1.2);
    burst(HEAD_X + dog.hx, HEAD_Y - 120, 10, 'heart');
    burst(HEAD_X + dog.hx + 40, HEAD_Y - 90, 6, 'star');
    squishVy += 2.6;
    wishBarEl.classList.add('pop');
    safeTimeout(() => wishBarEl.classList.remove('pop'), 360);

    const isSuperBliss = wishStreak % 3 === 0;
    wishOrderIdx = (wishOrderIdx + 1) % WISH_POOL.length;
    currentWish = { ...WISH_POOL[wishOrderIdx], count: 0 };

    if (isSuperBliss) {
      if (polaroidPendingTimer) {
        window.clearTimeout(polaroidPendingTimer);
        activeTimeouts.delete(polaroidPendingTimer);
        polaroidPendingTimer = 0;
      }
      startBellyFever('wish');
    } else {
      say(`${dogNick()}的小心愿达成！汪汪~`, 1.8);
      renderWishUI();
    }
  }
}

function capturePolaroidSnapshot() {
  hideCanvasGuides = true;
  needFullBgRedraw = true;
  drawFrame(0.001);
  hideCanvasGuides = false;

  const snap = document.createElement('canvas');
  const tw = 560;
  const th = 420;
  snap.width = tw;
  snap.height = th;
  const sctx = snap.getContext('2d');

  const srcW = pupCanvas.width;
  const srcH = pupCanvas.height;
  const srcAspect = srcW / max(1, srcH);
  const dstAspect = tw / th;
  let sx = 0, sy = 0, sw = srcW, sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / dstAspect;
    sy = max(0, (srcH - sh) * 0.36);
  }
  sctx.drawImage(pupCanvas, sx, sy, sw, sh, 0, 0, tw, th);
  try {
    return snap.toDataURL('image/jpeg', 0.84);
  } catch (_) {
    return snap.toDataURL('image/png');
  }
}

function syncModalBodyClass() {
  const anyOverlay = !polaroidModalEl.hidden || !albumModalEl.hidden || guideEl.open;
  document.body.classList.toggle('modal-open', anyOverlay);
}

function triggerShutterFlash() {
  if (!shutterFlashEl) return;
  if (shutterFlashTimer) {
    window.clearTimeout(shutterFlashTimer);
    activeTimeouts.delete(shutterFlashTimer);
  }
  shutterFlashEl.hidden = false;
  shutterFlashEl.classList.remove('flashing');
  void shutterFlashEl.offsetWidth;
  shutterFlashEl.classList.add('flashing');
  shutterFlashTimer = safeTimeout(() => {
    shutterFlashEl.classList.remove('flashing');
    shutterFlashEl.hidden = true;
    shutterFlashTimer = 0;
  }, 240);
}

function applyPolaroidStickerUI(stickerId, animate = false) {
  const st = POLAROID_STICKERS.find((s) => s.id === stickerId);
  if (st) {
    polaroidStickerEl.textContent = st.label;
    polaroidStickerEl.style.background = st.bg;
    polaroidStickerEl.style.borderColor = st.border;
    polaroidStickerEl.style.color = st.color;
    polaroidStickerEl.hidden = false;
    if (animate) {
      polaroidStickerEl.classList.remove('pop');
      void polaroidStickerEl.offsetWidth;
      polaroidStickerEl.classList.add('pop');
    }
    polaroidStampBtnEl.textContent = `✨ 换一枚印章 (${st.label})`;
    polaroidStampBtnEl.classList.add('stamped');
  } else {
    polaroidStickerEl.hidden = true;
    polaroidStickerEl.textContent = '';
    polaroidStampBtnEl.textContent = '🐾 贴一枚可爱印章';
    polaroidStampBtnEl.classList.remove('stamped');
  }
}

function persistAlbum() {
  try {
    store.set('pudding_album_v2', JSON.stringify(albumPhotos.slice(0, ALBUM_MAX)));
  } catch (_) {}
  updateAlbumUI();
}

function updateAlbumUI() {
  const n = albumPhotos.length;
  albumCountEl.textContent = String(n);
  albumCountEl.hidden = n <= 0;
  albumQuotaEl.textContent = `${n} / ${ALBUM_MAX}`;
  const toAlbumBtn = $('#polaroidAlbum');
  if (toAlbumBtn) toAlbumBtn.textContent = `相册墙 (${n})`;

  albumEmptyEl.hidden = n > 0;
  albumGridEl.hidden = n === 0;
  albumGridEl.innerHTML = albumPhotos.map((item, idx) => {
    const st = POLAROID_STICKERS.find((s) => s.id === item.sticker);
    const stickerBadge = st ? `<span class="album-sticker-pill">${st.short}</span>` : '';
    return `
      <button type="button" class="album-item" data-album-idx="${idx}" aria-label="查看${item.nickname}的拍立得">
        <div class="album-thumb-wrap">
          <img src="${item.dataUrl}" alt="${item.nickname}的拍立得">
          <span class="album-time-pill">${item.timeLabel}</span>
          ${stickerBadge}
        </div>
        <div class="album-item-name">${item.nickname} · ${item.breedName}</div>
        <div class="album-item-quote">${item.quote}</div>
      </button>
    `;
  }).join('');

  albumGridEl.querySelectorAll('.album-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.albumIdx, 10);
      const photo = albumPhotos[idx];
      if (!photo) return;
      audio.unlock();
      audio.playChime(1.04);
      albumModalEl.hidden = true;
      displayPolaroidRecord(photo);
    });
  });
}

function displayPolaroidRecord(rec) {
  currentPolaroidRecord = rec;
  polaroidImgEl.src = rec.dataUrl;
  polaroidTitleEl.textContent = rec.title;
  polaroidCaptionEl.textContent = `${rec.timeLabel}${rec.accLabel} — ${rec.quote}`;
  polaroidSignEl.textContent = `—— 你的${rec.nickname}（${rec.breedName}）`;
  polaroidStampEl.textContent = rec.stamp;
  applyPolaroidStickerUI(rec.sticker || '', false);
  polaroidModalEl.hidden = false;
  toggleStudio(false);
  syncModalBodyClass();
}

function openPolaroidCard(fromBliss = false, opts = {}) {
  const { fromFever = false, feverRubs: rubs = 0 } = opts;
  const prevAlbumLen = albumPhotos.length;
  const prevBliss = blissRounds;

  // 确保截图时 Canvas 处于可见态
  document.body.classList.remove('modal-open');
  const dataUrl = capturePolaroidSnapshot();
  audio.playShutter();
  triggerShutterFlash();

  const br = curBreed();
  const accObj = ACCESSORIES.find((a) => a.id === accId);
  const accLabel = accObj && accObj.id !== 'none' ? ` · ${accObj.label}` : '';
  const timePool = POLAROID_QUOTES_BY_TIME[timeMode] || POLAROID_QUOTES_BY_TIME.day;
  const quote = fromFever
    ? `“四脚朝天被狂挠了 ${max(1, rubs)} 次软肚皮，咯咯笑成全世界最幸福的小狗啦~”`
    : timePool[(totalWishesDone + albumPhotos.length + breedIdx) % timePool.length];
  const record = {
    id: Date.now(),
    dataUrl,
    breedId: br.id,
    breedName: br.name,
    nickname: br.nickname,
    timeMode,
    timeLabel: TIME_LABELS[timeMode],
    accLabel,
    title: fromFever
      ? `🌟 翻肚皮狂喜时刻 · ${br.nickname}`
      : fromBliss
        ? `💖 超级满足时刻 · ${br.nickname}`
        : `📸 今日治愈留念 · ${br.nickname}`,
    quote,
    stamp: fromFever
      ? `狂挠肚皮 ${rubs} 次 · 印章 ${unlockedBreedStamps.size}/8`
      : `治愈图鉴 ${unlockedBadges.size}/${BADGES.length} · 撸毛 ${totalPets} 次`,
    sticker: '',
    fromBliss,
    fromFever,
  };

  albumPhotos.unshift(record);
  if (albumPhotos.length > ALBUM_MAX) albumPhotos.length = ALBUM_MAX;
  persistAlbum();
  displayPolaroidRecord(record);
  checkCushionUnlocks(totalPets, prevAlbumLen, prevBliss);
}

function closePolaroidCard() {
  polaroidModalEl.hidden = true;
  currentPolaroidRecord = null;
  if (!feverActive) dog.bellyFever = 0;
  needFullBgRedraw = true;
  syncModalBodyClass();
  idle = 0;
}

function openAlbumWall() {
  toggleStudio(false);
  polaroidModalEl.hidden = true;
  updateAlbumUI();
  albumModalEl.hidden = false;
  syncModalBodyClass();
}

function closeAlbumWall() {
  albumModalEl.hidden = true;
  needFullBgRedraw = true;
  syncModalBodyClass();
  idle = 0;
}

function isModalOpen() {
  return guideEl.open || !polaroidModalEl.hidden || !albumModalEl.hidden;
}

/* ==================== UI 辅助更新 ==================== */
elLove.innerHTML = '<svg viewBox="0 0 32 32"><use href="#heart"/></svg>'.repeat(5);

function updateLoveUI() {
  const children = elLove.children;
  for (let i = 0; i < children.length; i++) {
    children[i].classList.toggle('full', i < love);
  }
  elLove.setAttribute('aria-valuenow', String(love));
  elPetCount.textContent = `撸毛 ${totalPets} 次`;
}

function renderBadges() {
  const wrap = $('#badgesWrap');
  wrap.innerHTML = BADGES.map((b) => `<div class="badge-chip${unlockedBadges.has(b.id) ? ' unlocked' : ''}">${b.label}</div>`).join('');
  $('#badgeProgress').textContent = `${unlockedBadges.size} / ${BADGES.length}`;
  renderBreedStamps();
}

function renderBreedStamps() {
  const wrap = $('#breedStampsWrap');
  if (!wrap) return;
  wrap.innerHTML = BREED_STAMPS.map((b) => {
    const ok = unlockedBreedStamps.has(b.id);
    return `<div class="badge-chip${ok ? ' unlocked' : ''}"><strong>${b.name}</strong><small>${ok ? b.stamp : '🐾 待互动'}</small></div>`;
  }).join('');
  const prog = $('#breedStampProgress');
  if (prog) prog.textContent = `${unlockedBreedStamps.size} / ${BREED_STAMPS.length}`;
}

function updateBreedGridStamps() {
  const grid = $('#breedGrid');
  if (!grid) return;
  grid.querySelectorAll('.breed-btn').forEach((btn) => {
    const idx = parseInt(btn.dataset.idx, 10);
    const br = BREEDS[idx];
    if (!br) return;
    let dot = btn.querySelector('.breed-stamped-dot');
    const stamped = unlockedBreedStamps.has(br.id);
    if (stamped && !dot) {
      dot = document.createElement('span');
      dot.className = 'breed-stamped-dot';
      dot.textContent = '🐾';
      btn.appendChild(dot);
    } else if (!stamped && dot) {
      dot.remove();
    }
  });
}

function unlockBreedStamp(id) {
  if (!id || unlockedBreedStamps.has(id)) return;
  const item = BREED_STAMPS.find((b) => b.id === id);
  if (!item) return;
  unlockedBreedStamps.add(id);
  store.set('pudding_breed_stamps', [...unlockedBreedStamps].join(','));
  renderBreedStamps();
  updateBreedGridStamps();
  showBadgeBanner(`🐾 手账印章：${item.name} · ${item.stamp} (${unlockedBreedStamps.size}/8)`, 2500);
  audio.playChime(1.12);
}

function unlockBadge(id) {
  if (unlockedBadges.has(id)) return;
  const prevCount = unlockedBadges.size;
  unlockedBadges.add(id);
  store.set('pudding_badges', [...unlockedBadges].join(','));
  renderBadges();
  renderAccRow();
  const item = BADGES.find((b) => b.id === id);
  if (item) {
    showBadgeBanner(`解锁治愈瞬间 · ${item.label}`, 2400);
    audio.playChime();
  }
  checkHiddenAccessoryUnlocks(blissRounds, prevCount);
}

function bond(delta) {
  if (love >= 5) {
    // 满心情绪爆表：继续互动蓄满即可触发 6 秒翻肚皮狂喜 Fever！
    if (!feverActive && t >= feverCooldownUntil) {
      loveGain += delta;
      if (loveGain >= 2.2) {
        loveGain = 0;
        startBellyFever('maxlove');
      }
    }
    return;
  }
  loveGain += delta;
  if (loveGain >= 1) {
    loveGain = 0;
    love = min(5, love + 1);
    store.set('pudding_love', love);
    updateLoveUI();
    const el = elLove.children[love - 1];
    if (el) {
      el.classList.add('pop');
      safeTimeout(() => el.classList.remove('pop'), 450);
    }
    audio.playChime();
    if (love === 5) {
      playBreedBark(1.12, true);
      triggerBreedExcitement(1.2);
      burst(HEAD_X, -170, 14, 'heart');
      if (!startBellyFever('maxlove')) {
        say(`${dogNick()}最喜欢你啦！汪呜~`, 2.4);
      }
    }
  }
}

function countPetTick() {
  const prevPets = totalPets;
  totalPets += 1;
  if (totalPets % 4 === 0) {
    store.set('pudding_pets', totalPets);
    if (t - lastBarkComboAt > 2.0 && !feverActive) {
      lastBarkComboAt = t;
      playBreedBark(1.06, curBreed().id === 'westie');
    }
  }
  elPetCount.textContent = `撸毛 ${totalPets} 次`;
  if (curBreed().id === 'golden' && totalPets >= 2) {
    unlockBreedStamp('golden');
  } else if (curBreed().id === 'teddy' && !unlockedBreedStamps.has('teddy')) {
    triggerBreedExcitement(0.95);
  }
  checkCushionUnlocks(prevPets, albumPhotos.length, blissRounds);
}

function triggerSad(msg, dur = 3.0) {
  sadUntil = max(sadUntil, t + dur);
  joyUntil = -1;
  if (t - lastWhineAt > 2.0) {
    lastWhineAt = t;
    audio.playWhine();
  }
  say(msg, min(dur, 2.4));
  unlockBadge('pout');
}

function cheerUp(msg) {
  if (t < sadUntil) {
    sadUntil = -10;
    playBreedBark(1.1, false);
    if (msg) say(msg, 1.5);
  }
}

/* ==================== 互动区域判定、抛物线空接与三连击掌 ==================== */
function findZone(x, y) {
  const ck = chonkFactor();
  const bx = bodyScaleX();
  const by = bodyScaleY();
  const pawLX = HEAD_X - 102 * mix(1, ck, 0.32);
  const pawRX = HEAD_X + 114 * mix(1, ck, 0.32);
  if (y > 125 && hypot(x - pawLX, (y - 190) * 1.24) < 78) return 'pawL';
  if (y > 125 && hypot(x - pawRX, (y - 196) * 1.24) < 86) return 'pawR';

  const ux = -135 + (x + 135) / bx;
  const uy = 90 + (y - 90) / by;
  if ((ux > 280 && ux < 475 && uy > -165 && uy < 155) || (ux > 260 && ux < 450 && uy > -165 && uy < 28)) {
    return 'tail';
  }

  let lx = x - (HEAD_X + dog.hx);
  let ly = y - (HEAD_Y + dog.hy);
  const ca = cos(dog.rot);
  const sa = sin(dog.rot);
  const ny = ly * ca - lx * sa;
  lx = (lx * ca + ly * sa) / (HEAD_SCALE * mix(1, ck, 0.40));
  ly = ny / HEAD_SCALE;

  if (abs(lx) > 165 && hypot((abs(lx) - 215) * 1.2, (ly + 65) * 0.65) < 110) return lx < 0 ? 'earL' : 'earR';
  if (hypot(lx - dog.turn * 38, (ly - 18 - dog.up * 22) * 1.3) < 54) return 'nose';
  if (hypot(lx, (ly - 94) * 1.32) < 112) return 'chin';
  if (hypot(lx, (ly + 32) * 1.09) < 220 || (ly < -200 && ly > -265 && abs(lx) < 76)) {
    return ly > 10 ? 'cheek' : 'head';
  }
  if (ux < 335 && ux > -205 && uy > -115 && uy < 212) {
    const topCurve = -108 + max(0, (ux - 192) * 0.82) + max(0, (-46 - ux) * 0.45);
    if (uy > topCurve) return 'back';
  }
  return '';
}

function getMouthCatchPos() {
  return {
    x: HEAD_X + dog.hx + 16,
    y: HEAD_Y + dog.hy + 32,
  };
}

function getHighFiveTargetPos(side = 'R') {
  const ck = chonkFactor();
  if (side === 'L') {
    return {
      x: HEAD_X - 102 * mix(1, ck, 0.32) - 52,
      y: 50,
    };
  }
  return {
    x: HEAD_X + 114 * mix(1, ck, 0.32) + 60,
    y: 50,
  };
}

function computeTreatArc(startX, startY, targetX, targetY) {
  const mp = getMouthCatchPos();
  const distToMouth = hypot(targetX - mp.x, targetY - mp.y);
  const willAirCatch = distToMouth < 115;
  const finalTx = willAirCatch ? mp.x : clip(targetX, -290, 220);
  const finalTy = willAirCatch ? mp.y : clip(max(targetY, 158), 158, 228);
  const span = hypot(finalTx - startX, finalTy - startY);
  const arcLift = clip(90 + span * 0.28, 95, 210);
  return { startX, startY, targetX: finalTx, targetY: finalTy, arcLift, willAirCatch };
}

function launchTreatArc(arc) {
  if (flyingTreat || groundedTreat) return;
  audio.unlock();
  audio.playToss();
  flyingTreat = {
    x: arc.startX,
    y: arc.startY,
    startX: arc.startX,
    startY: arc.startY,
    targetX: arc.targetX,
    targetY: arc.targetY,
    arcLift: arc.arcLift,
    willAirCatch: arc.willAirCatch,
    rot: -0.4,
    vrot: 8.5,
    age: 0,
    dur: arc.willAirCatch ? 0.56 : 0.52,
  };
  sadUntil = -10;
  hadActivePlay = true;
  missedWhineDone = false;
  say(arc.willAirCatch ? '哇！看我空接小饼干！' : '咦，饼干飞过去啦~', 1.0);
}

function tossBiscuitTo(targetX, targetY, startX = null, startY = null) {
  const mp = getMouthCatchPos();
  const sx = startX !== null ? clip(startX, -360, 390) : (targetX < 40 ? 255 : clip(targetX + 140, -340, 380));
  const sy = startY !== null ? clip(startY, -250, 160) : -140;
  const arc = computeTreatArc(sx, sy, targetX ?? mp.x, targetY ?? mp.y);
  launchTreatArc(arc);
}

function triggerHighFive(fromCam = false, clickX = null, clickY = null) {
  if (t - lastHighFiveClickAt < 0.24) return;
  const pL = getHighFiveTargetPos('L');
  const pR = getHighFiveTargetPos('R');

  // 如果带有屏幕坐标，检验是否命中有目标的爪爪（若点到非当前爪也给温和引导或宽松命中）
  if (clickX !== null && clickY !== null && !fromCam) {
    const hitL = hypot(clickX - pL.x, clickY - pL.y) < 110;
    const hitR = hypot(clickX - pR.x, clickY - pR.y) < 110;
    if (highFiveStep === 0 && !hitL && !region) return;
    if (highFiveStep === 1 && !hitR && !region) return;
    if (highFiveStep === 2 && !hitL && !hitR && !region) return;
  }

  audio.unlock();
  lastHighFiveClickAt = t;
  sadUntil = -10;
  hadActivePlay = true;
  missedWhineDone = false;
  joyUntil = max(joyUntil, t + 2.0);

  const stepNow = highFiveStep + 1; // 1 = 左爪, 2 = 右爪, 3 = 双爪大满贯！
  highFiveComboUntil = t + 4.4;

  if (stepNow === 1) {
    highFiveHitLAt = t;
    highFiveFlashL = 1;
    highFiveStep = 1;
    squishVy += 2.2;
    squishVx -= 1.6;
    audio.playHighFive(1);
    burst(pL.x, pL.y, 7, 'star');
    burst(pL.x, pL.y - 18, 4, 'heart');
    say('啪！左爪击掌 1/3！来拍右爪~', 1.5);
    bond(0.25);
  } else if (stepNow === 2) {
    highFiveHitRAt = t;
    highFiveFlashR = 1;
    highFiveStep = 2;
    squishVy += 2.6;
    squishVx += 1.8;
    audio.playHighFive(2);
    burst(pR.x, pR.y, 9, 'star');
    burst(pR.x, pR.y - 20, 6, 'heart');
    say('啪！右爪连击 2/3！双爪齐举啦！', 1.6);
    bond(0.32);
  } else {
    // 3/3 双爪大满贯！45ms 顿帧 + 升调五声清脆击掌音 + 满屏肉垫彩花！
    highFiveHitLAt = t;
    highFiveHitRAt = t;
    highFiveFlashL = 1;
    highFiveFlashR = 1;
    highFiveStep = 0;
    highFiveComboUntil = -10;
    hitStopLeft = 0.045;
    screenPunch = 1.15;
    squishVy += 3.8;
    squishVx += 2.4;
    audio.playHighFive(3);
    safeTimeout(() => playBreedBark(1.14, true), 95);
    triggerBreedExcitement(1.35);

    burst(pL.x, pL.y, 12, 'paw');
    burst(pR.x, pR.y, 12, 'paw');
    burst((pL.x + pR.x) * 0.5, pL.y - 45, 14, 'heart');
    burst((pL.x + pR.x) * 0.5, pL.y - 20, 12, 'star');
    showComboBanner('🌟 三连击掌大满贯！', 1800);
    say(`耶！和${dogNick()}打出三连击掌大满贯！汪汪~`, 2.2);
    bond(0.65);
    unlockBadge('highfive');
    advanceWish('highFive', 1);
    // 三连击掌大满贯后无缝衔接 6 秒翻肚皮狂喜 Fever！
    if (!feverActive && t >= feverCooldownUntil) {
      safeTimeout(() => {
        if (!feverActive && !isModalOpen()) startBellyFever('highfive');
      }, 360);
    }
  }

  if (fromCam) completeOnboardStep('pinch');
}

function ringBell(intensity = 1, fromCam = false) {
  if (t - lastBellSfx < 0.19) return;
  lastBellSfx = t;
  bellRing = 1;
  bellRingCount += 1;
  bellTeased = true;
  joyUntil = max(joyUntil, t + 1.5);
  sadUntil = -10;
  hadActivePlay = true;
  missedWhineDone = false;
  squishVy += 1.5 * intensity;
  audio.playBell(intensity);
  burst(bellX, bellY - 8, 3, 'spark');
  advanceWish('ringBell', 1);

  if (bellRingCount % 3 === 0) {
    playBreedBark(1.1, true);
    triggerBreedExcitement(1.0);
    say(bellRingCount % 6 === 0 ? '叮铃铃！好喜欢！' : '汪呜！看铃铛~', 1.6);
    bond(0.42);
    unlockBadge('jingle');
  }
  if (fromCam) completeOnboardStep('bell');
}

function boop() {
  if (t - boopAt < 1.05) return;
  boopAt = t;
  joyUntil = max(joyUntil, t + 1.1);
  sadUntil = -10;
  squishVy += 2.8;
  audio.playBoop();
  if (curBreed().id === 'westie') {
    safeTimeout(() => playBreedBark(1.14, true), 260);
  }
  burst(HEAD_X + dog.hx - 40, HEAD_Y + dog.hy - 30, 5, 'spark');
  say('阿-嚏！', 1.2);
  bond(0.24);
  unlockBadge('boop');
  advanceWish('noseBoop', 1);
}

function ticklePaw(side) {
  if (side < 0) {
    if (t - pawLAt < 0.7) return;
    pawLAt = t;
  } else {
    if (t - pawRAt < 0.7) return;
    pawRAt = t;
  }
  joyUntil = max(joyUntil, t + 1.1);
  sadUntil = -10;
  hadActivePlay = true;
  missedWhineDone = false;
  squishVy += 1.8;
  playBreedBark(1.14, curBreed().id === 'westie');
  burst(HEAD_X + side * 108, 165, 3, 'heart');
  say('爪爪痒痒的~', 1.2);
  bond(0.22);
}

function setMode(m, quiet = false) {
  if (m !== 'pet' && m !== 'bell' && m !== 'treat' && m !== 'five') m = 'pet';
  if (mode === 'bell' && m !== 'bell' && bellTeased && t - bellStart > 2.2 && bellRingCount < 3) {
    triggerSad('呜呜…再摇一下铃铛嘛🥺', 2.8);
  }
  if (m !== 'treat') {
    treatAim.down = false;
    treatAim.active = false;
    flyingTreat = null;
    groundedTreat = null;
    airCatchCombo = 0;
  }
  mode = m;
  modeAt = t;
  idle = 0;
  contact = 0;
  travel = 0;
  region = '';

  const nick = dogNick();
  if (m === 'bell') {
    bellStart = t;
    bellTeased = false;
    bellAng = 0;
    bellAngV = 5.5;
    ringBell(0.95, false);
  } else if (m === 'treat') {
    const mp = getMouthCatchPos();
    tossBiscuitTo(mp.x, mp.y, 240, -140);
  } else if (m === 'five') {
    highFiveStep = 0;
    highFiveComboUntil = t + 6.0;
    joyUntil = max(joyUntil, t + 1.6);
    say(`先拍拍${nick}的左爪吧🐾`, 1.8);
  }

  document.querySelectorAll('nav button').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.mode === m));
  });

  if (!quiet) {
    const camOn = gestureEngine.isActive();
    const msg = feverActive
      ? '🌟 狂挠软肚皮！释放翻肚皮狂喜'
      : m === 'bell'
        ? (camOn ? `✊ 握拳摇晃，摇铃逗${nick}` : `晃动或轻点铃铛，逗${nick}歪头`)
        : m === 'treat'
          ? (camOn ? `🤏 捏合对准嘴前圈，完美空接` : `点按或拖抛瞄准嘴前，完美空接`)
          : m === 'five'
            ? (camOn ? `🖐️ 碰光环或 🤏 捏合三连击掌` : `按 左→右→双爪 连拍三连击掌`)
            : (camOn ? '🖐️ 摸摸 · ✊ 摇铃 · 🤏 喂食' : '向右顺毛泛光 · 逆毛甩头 · 挠下巴');
    coach(msg, 4.6);
  } else {
    tipUntil = 0;
  }
}

/* ==================== 抚摸物理传导 ==================== */
function comb(x, y, src, down, fresh, dist) {
  const p = pointer;
  const pressed = down || p.down;
  const dx = x - p.x;
  const dy = y - p.y;
  const strength = src === 'cam' ? 1.08 : pressed ? (p.force || 1) : 0.62;

  if (fresh || down || dist > 230) {
    if (down) {
      furField.brush(x, y, 0, 0, strength);
      squishVy += 2.6 * strength;
      squishVx += 2.0 * strength;
      const z0 = findZone(x, y);
      if (z0 === 'head' || z0 === 'cheek') maybeTriggerShibaTsundere();
    }
    return;
  }
  if (dist < 0.2) return;

  const steps = Math.min(6, Math.ceil(dist / 22));
  for (let j = 1; j <= steps; j++) {
    furField.brush(p.x + (dx * j) / steps, p.y + (dy * j) / steps, dx / steps, dy / steps, strength);
  }

  const z = findZone(x, y);
  if (!z) return;

  const nowMs = performance.now();
  const speed = clip(dist / max(1, nowMs - lastSweepMs) / 0.78, 0.26, 1.0);
  lastSweepMs = nowMs;
  rubSpeedSmooth = mix(rubSpeedSmooth, speed * strength, 0.46);

  const bend = 1 - exp(-dist / 18);
  swipeX = mix(swipeX, (strength * speed * dx) / dist, bend);
  swipeY = mix(swipeY, (strength * speed * dy) / dist, bend);
  swipeTime = t;

  // 逆毛（从右向左）快速累加炸毛值，顺毛（从左向右）累加丝绸日光进度
  if (dx < -1.4) {
    tousle = min(1.9, tousle + abs(dx) * strength * 0.0058);
  } else if (dx > 1.4 && (z === 'back' || z === 'head')) {
    smoothStrokeDist += dx;
    if (curBreed().id === 'corgi' && z === 'back' && dx > 3) {
      buttWiggleUntil = max(buttWiggleUntil, t + 1.15);
      unlockBreedStamp('corgi');
    }
    if (curBreed().id === 'samoyed' && t - lastSnowEmitAt > 0.32) {
      lastSnowEmitAt = t;
      burst(x, y - 16, 2, 'snowFluff');
      unlockBreedStamp('samoyed');
    }
    if (smoothStrokeDist > 115) {
      smoothStrokeDist = 0;
      advanceWish('smoothBack', 1);
      burst(x, y - 16, 3, 'spark');
    }
  }

  squishVx += clip(dx * 0.017, -1.8, 1.8) * strength;
  squishVy += clip(dy * 0.017, -1.8, 1.8) * strength;

  if (furField.against < 0.16 && dx > 1 && Math.random() < 0.22) {
    burst(x, y - 10, 1, 'spark');
  }

  if (z === 'tail') {
    if (curBreed().id === 'blackshiba') unlockBreedStamp('blackshiba');
    if (dx > 1.2) {
      tailTarget = clip(tailTarget + dx * 0.0068, 0, 1);
      if (tailTarget > 0.72) {
        say('尾巴长长啦~', 1.3);
        unlockBadge('tail');
      }
    } else if (dx < -3.5) {
      tailTarget = clip(tailTarget + dx * 0.008, 0, 1);
      if (t - lastWhineAt > 3.2) triggerSad('别揪我小尾巴嘛🥺', 2.2);
    }
  }
}

function handleInput(x, y, src, down = false) {
  if (!Number.isFinite(x + y)) return;
  audio.unlock();
  const p = pointer;
  const diff = t - p.stamp;
  const dist = hypot(x - p.x, y - p.y);
  const fresh = !p.seen || p.source !== src || diff > 0.4;
  if (dist > 1.8 || down || fresh) idle = 0;

  // 翻肚皮 Fever 狂喜时刻：所有触控/鼠标/隔空手势均直接狂挠软肚皮！
  if (feverActive && !isModalOpen()) {
    p.x = x;
    p.y = y;
    p.source = src;
    p.stamp = t;
    p.seen = true;
    rubBellyFever(x, y, src, fresh ? 0 : dist, down);
    return;
  }

  const camFist = src === 'cam' && p.gesture === 'fist';
  if (mode === 'pet' && !isModalOpen() && !camFist) {
    comb(x, y, src, down, fresh, dist);
  }

  const dx = fresh ? 0 : x - p.x;
  p.x = x;
  p.y = y;
  p.source = src;
  p.stamp = t;
  p.seen = true;

  const before = region;
  region = findZone(x, y);
  if (before !== region) contact = 0;

  // 模式：摇铃铛
  if (mode === 'bell') {
    const tx = clip(x, -360, 360);
    const ty = clip(y, -195, 175);
    const moveDx = tx - bellX;
    bellX = mix(bellX, tx, 0.48);
    bellY = mix(bellY, ty, 0.48);
    bellAngV += clip(-moveDx * 0.16, -9, 9);
    if (down) {
      bellAngV += (Math.random() > 0.5 ? 1 : -1) * 8.5;
      ringBell(1.15, src === 'cam');
    } else if (dist > 10 || abs(dx) > 9) {
      ringBell(clip(dist / 22, 0.65, 1.25), src === 'cam');
    }
    return;
  }

  // 模式：抛物线空接小饼干（支持点击直抛 + 拖拽抛物线瞄准）
  if (mode === 'treat') {
    if (src === 'cam') return;
    if (down) {
      treatAim.down = true;
      treatAim.active = false;
      treatAim.downX = x;
      treatAim.downY = y;
      treatAim.startX = clip(x, -340, 380);
      treatAim.startY = clip(y, -240, 160);
    } else if (treatAim.down && !flyingTreat && !groundedTreat) {
      const dragDist = hypot(x - treatAim.downX, y - treatAim.downY);
      if (dragDist >= 18) {
        treatAim.active = true;
        // 直观拖动：朝着拖拽终点瞄准落点（若向后拉也可以，直接映射拖拽末端为目标点最直觉零学习成本！）
        const arc = computeTreatArc(treatAim.startX, treatAim.startY, x, y);
        treatAim.targetX = arc.targetX;
        treatAim.targetY = arc.targetY;
        treatAim.arcLift = arc.arcLift;
        treatAim.willAirCatch = arc.willAirCatch;
      }
    }
    return;
  }

  // 模式：三连击掌（左爪 -> 右爪 -> 双爪）
  if (mode === 'five') {
    const pL = getHighFiveTargetPos('L');
    const pR = getHighFiveTargetPos('R');
    const nearCur = (highFiveStep === 0 && hypot(x - pL.x, y - pL.y) < 105)
      || (highFiveStep === 1 && hypot(x - pR.x, y - pR.y) < 105)
      || (highFiveStep === 2 && (hypot(x - pL.x, y - pL.y) < 105 || hypot(x - pR.x, y - pR.y) < 105));
    if (down || (src === 'cam' && nearCur && !fresh)) {
      triggerHighFive(src === 'cam', x, y);
    }
    return;
  }

  if (camFist) return;
  if ((region === 'pawL' || region === 'pawR') && down) {
    ticklePaw(region === 'pawL' ? -1 : 1);
    return;
  }
  if (region === 'nose' && (down || (src === 'cam' && before !== 'nose' && !fresh && t - strokeAt > 0.35))) {
    boop();
    return;
  }
  if (region === 'tail' && t - lastHeartAt > 0.72) {
    burst(x, y - 8, 2, 'heart');
    bond(0.14);
    countPetTick();
  }
  if (!region || region === 'pawL' || region === 'pawR') return;

  if (down || (!fresh && dist > 0.65 && dist < 155)) {
    if (!fresh) travel += min(dist, 30);
    if (down || travel > 5) {
      travel = 0;
      strokeAt = t;
      joyUntil = max(joyUntil, t + 0.65);
      hadActivePlay = true;
      missedWhineDone = false;
      cheerUp('汪呜！就知道你最好啦！');

      if (region === 'chin') {
        chinScratchAcc += max(dist, 12);
        if (chinScratchAcc > 85) {
          chinScratchAcc = 0;
          advanceWish('chinScratch', 1);
        }
      }

      if ((region === 'chin' || region === 'earL' || region === 'earR' || region === 'back') && t - lastCooAt > 2.4) {
        lastCooAt = t;
        audio.playCoo();
      }
      if (t - lastHeartAt > 0.56) {
        burst(x, y - 34, 1, 'heart');
        bond(0.22);
        countPetTick();
        if (src === 'cam') completeOnboardStep('pet');
      }
    }
  }
}

/* ==================== 手势引导（动态绑定当前修勾昵称） ==================== */
const ONBOARD_STEPS = [
  { key: 'pet', tpl: '🖐️ 张开大掌，从左向右顺毛摸摸{name}', sub: '掌心稳定追踪，从头摸到尾泛起日光丝绸光泽' },
  { key: 'bell', tpl: '✊ 紧握拳头摇一摇，变出红绳金铃铛！', sub: '松开拳头自动切回大掌摸摸' },
  { key: 'pinch', tpl: '🤏 拇食指轻轻一捏，给{name}隔空抛小饼干！', sub: '学会这三招就能完全隔空撸狗啦' },
];
let onboardIdx = -1;
let onboardPetCount = 0;
let onboardBellCount = 0;

function renderOnboard() {
  if (!gestureEngine.isActive() || gestureEngine.isMotionOnly() || onboardIdx < 0 || onboardIdx >= ONBOARD_STEPS.length) {
    onboardEl.hidden = true;
    return;
  }
  noticeEl.hidden = true;
  badgeToastEl.classList.remove('show');
  tipEl.style.opacity = '0';
  const st = ONBOARD_STEPS[onboardIdx];
  onboardEl.hidden = false;
  $('#obTag').textContent = `手势引导 ${onboardIdx + 1}/${ONBOARD_STEPS.length}`;
  $('#obText').textContent = st.tpl.replace('{name}', dogNick());
  $('#obSub').textContent = st.sub;
  const dots = $('#obDots').children;
  for (let i = 0; i < dots.length; i++) {
    dots[i].classList.toggle('done', i < onboardIdx);
    dots[i].classList.toggle('cur', i === onboardIdx);
  }
}

function startOnboard(force = false) {
  if (!force && store.get('pudding_cam_onboard_v4', '0') === '1') return false;
  onboardIdx = 0;
  onboardPetCount = 0;
  onboardBellCount = 0;
  renderOnboard();
  return true;
}

function stopOnboard(saveDone = true) {
  onboardIdx = -1;
  onboardEl.hidden = true;
  if (saveDone) store.set('pudding_cam_onboard_v4', '1');
}

function completeOnboardStep(key) {
  if (!gestureEngine.isActive() || onboardIdx < 0 || onboardIdx >= ONBOARD_STEPS.length) return;
  if (ONBOARD_STEPS[onboardIdx].key !== key) return;
  if (key === 'pet' && ++onboardPetCount < 2) return;
  if (key === 'bell' && ++onboardBellCount < 2) return;
  onboardIdx += 1;
  audio.playChime();
  if (onboardIdx >= ONBOARD_STEPS.length) {
    stopOnboard(true);
    notice('🎉 三式隔空撸狗手势全学会啦~', 3200);
    playBreedBark(1.12, true);
    say(`最喜欢和你隔空玩啦！汪汪~`, 2.2);
  } else {
    renderOnboard();
  }
}

/* ==================== 100% 离线 MediaPipe 手势控制器绑定（修复拒权气泡误弹！） ==================== */
let camBellActive = false;
let openReleaseAt = 0;

function updateCamButtonUI(st) {
  const pressed = st !== 'off';
  camButtonEl.setAttribute('aria-pressed', String(pressed));
  const label = st === 'loading' ? '取消开启' : st === 'on' ? '关闭手势' : '开启手势';
  const span = camButtonEl.querySelector('span');
  if (span) span.textContent = label;
  camButtonEl.setAttribute('aria-label', label);
  document.body.classList.toggle('cam-open', st === 'on');
}

const gestureEngine = createPuddingGestureEngine({
  videoEl: camVideoEl,
  pipCanvas: monitorCanvasEl,
  readoutEl: camReadoutEl,
  legendEl: camLegendEl,
  getDogName: () => dogNick(),
  onStatus(status, msg) {
    if (status === 'loading') {
      updateCamButtonUI('loading');
      notice(msg, 0);
    } else if (status === 'modelLoading') {
      monitorEl.hidden = false;
      document.body.classList.add('cam-open');
      notice(msg, 0);
    } else if (status === 'ready') {
      monitorEl.hidden = false;
      updateCamButtonUI('on');
      noticeEl.hidden = true;
      // 仅在摄像头真正授权启动成功后才弹出欢迎手势气泡！
      playBreedBark(1.06, true);
      say('汪汪！举起手和我玩呀~', 2.2);
      burst(HEAD_X, -145, 6, 'heart');
      const shown = startOnboard(false);
      if (!shown) notice(msg, 3400);
    } else if (status === 'motion') {
      monitorEl.hidden = false;
      updateCamButtonUI('on');
      stopOnboard(false);
      playBreedBark(1.06, true);
      say('汪汪！挥挥手和我玩呀~', 2.2);
      burst(HEAD_X, -145, 5, 'heart');
      notice(msg, 4200);
    } else if (status === 'fallback') {
      // 权限被拒或无摄像头：彻底清除任何残留手势气泡，只柔和提示触屏同样畅玩！
      monitorEl.hidden = true;
      updateCamButtonUI('off');
      hideSay();
      notice(msg, 4000);
      coach('触屏畅玩：顺毛撸、空接、击掌', 4.6);
    } else if (status === 'off') {
      monitorEl.hidden = true;
      updateCamButtonUI('off');
      onboardEl.hidden = true;
      camBellActive = false;
      openReleaseAt = 0;
      if (pointer.source === 'cam') {
        leavePointer();
        if (mode === 'bell') setMode('pet', true);
      }
      if (msg) notice(msg, 3200);
    }
  },
  onTrack({ x, y, gesture }) {
    if (pointer.down || isModalOpen()) return;
    pointer.gesture = gesture;
    if (feverActive) {
      handleInput(x, y, 'cam', false);
      return;
    }
    if (gesture === 'fist') {
      openReleaseAt = 0;
      if (!camBellActive) {
        camBellActive = true;
        if (mode !== 'bell') setMode('bell', false);
        bellX = clip(x, -360, 360);
        bellY = clip(y, -195, 175);
      }
    } else if (camBellActive) {
      if (!openReleaseAt) openReleaseAt = t;
      if (t - openReleaseAt > 0.24) {
        camBellActive = false;
        openReleaseAt = 0;
        if (mode === 'bell') setMode('pet', true);
      }
    }
    handleInput(x, y, 'cam', false);
  },
  onPinchAction(x, y) {
    if (pointer.down || isModalOpen()) return;
    if (feverActive) {
      rubBellyFever(x, y, 'cam', 44, true);
      return;
    }
    const z = findZone(x, y);
    if (mode === 'five') {
      triggerHighFive(true);
      return;
    }
    if (z === 'nose') {
      boop();
      completeOnboardStep('pinch');
      return;
    }
    if (z === 'pawL' || z === 'pawR') {
      triggerHighFive(true);
      return;
    }
    // 隔空捏合：瞄准修勾嘴前空接区抛出一块香脆小饼干！
    const mp = getMouthCatchPos();
    tossBiscuitTo(mp.x, mp.y, x, min(y, -20));
    completeOnboardStep('pinch');
  },
  onLost() {
    camBellActive = false;
    openReleaseAt = 0;
    if (pointer.source === 'cam') {
      leavePointer();
    }
  },
});

/* ==================== 物理、品种个性与表情动画更新 ==================== */
function updateMotion(dt) {
  const a = dog;
  const p = pointer;
  const br = curBreed();
  const ease = (k, target, rate) => { a[k] += (target - a[k]) * (1 - exp(-dt * rate)); };

  idle += dt;
  rubSpeedSmooth *= exp(-dt * 8.5);
  bellRing *= exp(-dt * 5.2);
  highFiveFlashL *= exp(-dt * 4.8);
  highFiveFlashR *= exp(-dt * 4.8);
  screenPunch *= exp(-dt * 11);

  // 6 秒翻肚皮狂喜 Fever 计时、蹬腿相位与自动定格拍立得
  ease('bellyFever', feverActive ? 1 : 0, feverActive ? 10 : 8);
  a.bellyKickBoost *= exp(-dt * 2.6);
  if (feverActive || a.bellyFever > 0.05) {
    a.bellyKickPhase += dt * (8.5 + a.bellyKickBoost * 15.5);
  }
  if (feverActive) {
    feverLeft = max(0, feverLeft - dt);
    renderWishUI();
    if (feverLeft <= 0) {
      finishBellyFever();
    }
  }

  // 三连击掌超时后温和复位至左爪
  if (mode === 'five' && highFiveStep > 0 && t > highFiveComboUntil) {
    highFiveStep = 0;
  }

  // 飞抛小饼干物理曲线：精准空接暴击 vs 落地嗅嗅刨爪吃
  if (flyingTreat) {
    flyingTreat.age += dt;
    const u = clip(flyingTreat.age / flyingTreat.dur, 0, 1);
    const mp = getMouthCatchPos();
    const tx = flyingTreat.willAirCatch ? mp.x : flyingTreat.targetX;
    const ty = flyingTreat.willAirCatch ? mp.y : flyingTreat.targetY;
    flyingTreat.x = mix(flyingTreat.startX, tx, u);
    flyingTreat.y = mix(flyingTreat.startY, ty, u) - sin(u * PI) * flyingTreat.arcLift;
    flyingTreat.rot += flyingTreat.vrot * dt;

    if (u >= 1) {
      const wasAirCatch = flyingTreat.willAirCatch;
      const landX = flyingTreat.x;
      const landY = flyingTreat.y;
      flyingTreat = null;

      if (wasAirCatch) {
        airCatchCombo += 1;
        hitStopLeft = 0.038;
        screenPunch = 0.72;
        catchLungeAt = t;
        eatUntil = t + 0.68;
        lickUntil = t + 1.25;
        joyUntil = max(joyUntil, t + 2.2);
        squishVy += 3.0;
        squishVx += 2.2;
        audio.playAirCatch(airCatchCombo);
        safeTimeout(() => playBreedBark(1.1 + min(0.18, airCatchCombo * 0.04), true), 360);
        triggerBreedExcitement(1.25);

        burst(tx, ty, 11, 'crumb');
        burst(tx, ty - 44, 10, 'heart');
        burst(tx, ty - 28, 7, 'star');
        showComboBanner(
          airCatchCombo >= 2 ? `✨ 完美空接！${airCatchCombo} 连击！` : '✨ 完美空接！',
          1550
        );
        say(airCatchCombo >= 2 ? `哇！连续空接 ${airCatchCombo} 块超厉害汪！` : '✨ 完美空接！咔嚓超脆汪！', 1.9);
        bond(0.55);
        unlockBadge('treat');
        advanceWish('feedTreat', 1);
      } else {
        // 落地弹跳 -> 修勾低头嗅嗅刨爪开心吃掉，零挫败感！
        airCatchCombo = 0;
        groundedTreat = { x: landX, y: landY, rot: 0.25, age: 0, sniffPlayed: false, pawPlayed: false };
        burst(landX, landY, 4, 'crumb');
      }
    }
  }

  // 落地饼干：弹跳 -> 低头嗅嗅 -> 刨爪吃掉
  let sniffDipTarget = 0;
  if (groundedTreat) {
    groundedTreat.age += dt;
    if (groundedTreat.age < 0.28) {
      sniffDipTarget = 0.45;
    } else if (groundedTreat.age < 0.85) {
      sniffDipTarget = 1.0;
      if (!groundedTreat.sniffPlayed) {
        groundedTreat.sniffPlayed = true;
        audio.playSniff();
        say('嗅嗅…掉在爪边啦！', 0.9);
      }
      if (groundedTreat.age > 0.56 && !groundedTreat.pawPlayed) {
        groundedTreat.pawPlayed = true;
        pawRAt = t;
      }
    } else {
      const gx = groundedTreat.x;
      const gy = groundedTreat.y;
      groundedTreat = null;
      eatUntil = t + 0.65;
      lickUntil = t + 1.15;
      joyUntil = max(joyUntil, t + 1.6);
      squishVy += 2.2;
      audio.playCrunch();
      safeTimeout(() => playBreedBark(1.04, false), 380);
      burst(gx, gy - 12, 7, 'crumb');
      burst(HEAD_X, HEAD_Y - 40, 4, 'heart');
      say('刨过来咔嚓吃掉！瞄准嘴前还能空接哦~', 1.9);
      bond(0.32);
      unlockBadge('treat');
      advanceWish('feedTreat', 1);
    }
  }
  ease('sniffDip', sniffDipTarget, 10);

  // 空接向上腾跃微动画
  const clAge = t - catchLungeAt;
  a.catchLunge = clAge >= 0 && clAge < 0.34 ? sin((clAge / 0.34) * PI) : 0;

  // 8 品种专属个性微动态更新
  // 1) 小柯基：电臀高速扭扭抖动
  ease('buttWiggle', br.id === 'corgi' && (t < buttWiggleUntil || a.bliss > 0.1 || a.joy > 0.72) ? 1 : 0, 10);

  // 2) 焦糖泰迪：兴奋原地 Q 弹小跳（支持单跳/双跳）
  const hopDur = hopDouble ? 0.64 : 0.34;
  const hopAge = t - hopStartAt;
  if (br.id === 'teddy' && hopAge >= 0 && hopAge < hopDur) {
    const phase = hopDouble ? (hopAge / 0.32) % 1 : (hopAge / 0.34);
    a.hopY = sin(phase * PI) * 44;
  } else {
    a.hopY *= exp(-dt * 18);
  }

  // 3) 赤柴 / 豆黑柴：偶发傲娇轻躲一下再凑回来蹭掌
  const tsAge = t - tsundereStartAt;
  if ((br.id === 'shiba' || br.id === 'blackshiba') && tsAge >= 0 && tsAge < 1.15) {
    if (tsAge < 0.44) {
      const u = sin((tsAge / 0.44) * PI);
      a.tsundereX = mix(a.tsundereX, u * 34, 1 - exp(-dt * 16));
      a.tsundereRot = mix(a.tsundereRot, u * 0.14, 1 - exp(-dt * 16));
    } else {
      const u = sin(((tsAge - 0.44) / 0.71) * PI);
      a.tsundereX = mix(a.tsundereX, -u * 26, 1 - exp(-dt * 14));
      a.tsundereRot = mix(a.tsundereRot, -u * 0.10, 1 - exp(-dt * 14));
    }
  } else {
    a.tsundereX *= exp(-dt * 10);
    a.tsundereRot *= exp(-dt * 10);
  }

  // 铃铛物理钟摆
  bellAngV += (-150 * bellAng - 9.5 * bellAngV) * dt;
  bellAng = clip(bellAng + bellAngV * dt, -0.78, 0.78);

  // Q 弹果冻弹簧阻尼
  const kSq = 135;
  const dSq = 12;
  squishVx += (-kSq * a.squishX - dSq * squishVx) * dt;
  a.squishX = clip(a.squishX + squishVx * dt, -1.4, 1.4);
  squishVy += (-kSq * a.squishY - dSq * squishVy) * dt;
  a.squishY = clip(a.squishY + squishVy * dt, -1.4, 1.4);

  tailTarget *= exp(-dt * 0.45);
  ease('tailStretch', tailTarget, 7);

  if (furField.smoothRun > 1.15) {
    unlockBadge('sheen');
    furField.resetSmooth();
  }

  const ready = !isModalOpen() && p.seen;
  if (ready) region = findZone(p.x, p.y);
  const keep = ready && mode === 'pet' && region && region !== 'pawL' && region !== 'pawR';
  contact = keep ? contact + dt : 0;

  // 逆毛炸毛视觉委屈小表情 + 松手弹性甩头抖落柔毛微粒！
  tousle *= exp(-dt * 0.48);
  ease('ruffled', mode === 'pet' && tousle > 0.34 ? clip((tousle - 0.34) * 1.4, 0, 1) : 0, 10);
  if (mode === 'pet' && tousle > 0.68 && !p.down && t - swipeTime > 0.34 && t - furField.shakeStart > 3.8) {
    furField.triggerShake(t);
    audio.playRuffle();
    tousle = 0;
    unlockBadge('ruffle');
    advanceWish('ruffleShake', 1);
    const fKind = br.id === 'samoyed' ? 'snowFluff' : 'fluff';
    burst(HEAD_X + a.hx, HEAD_Y + a.hy - 30, br.id === 'samoyed' ? 14 : 10, fKind);
    burst(40, -10, br.id === 'samoyed' ? 12 : 9, fKind);
    say('啪嗒啪嗒！抖落蓬松柔毛~', 1.6);
  }

  const wr = t - furField.shakeStart;
  const shake = wr >= 0 && wr < 0.62 ? sin((PI * wr) / 0.62) * sin(38 * wr) : 0;

  const active = keep && region !== 'nose' && region !== 'tail';
  const headActive = active && region !== 'back';
  const contactPush = headActive && (p.down || p.source === 'cam') && t - heldFrom > 0;
  ease('press', contactPush ? (region === 'head' ? 0.96 : 0.45) : 0, 14);
  ease('backRub', keep && region === 'back' && (p.down || p.source === 'cam' || t - strokeAt < 0.35) ? 1 : 0, 10);
  ease('dragX', headActive && t - swipeTime < 0.16 ? swipeX : 0, 19);
  ease('dragY', headActive && t - swipeTime < 0.16 ? swipeY : 0, 19);

  const rub = keep && (t - strokeAt < 0.34 || p.down);
  const cuddle = keep && contact > 0.62 && contact < 4.2;
  if (cuddle && contact > 1.5 && t - lastNudgeAt > 3.8 && t - lastHeartAt > 1.0) {
    lastNudgeAt = t;
    burst(region === 'back' ? 45 : HEAD_X + a.hx + 65, -135 + a.hy, 2, 'heart');
    bond(0.35);
  }

  const treatCrave = flyingTreat ? 1.0 : (mode === 'treat' || treatAim.active) ? 0.58 : 0;
  const fiveCrave = mode === 'five' ? 0.68 : 0;
  ease('crave', max(mode === 'bell' ? 0.55 + bellRing * 0.45 : 0, treatCrave, fiveCrave), 9);
  ease('mouthOpen', flyingTreat && flyingTreat.willAirCatch ? 1.0 : treatAim.active && treatAim.willAirCatch ? 0.55 : 0, 14);
  ease('eat', t < eatUntil ? 1 : 0, 14);
  ease('lick', t >= eatUntil && t < lickUntil ? sin(((t - eatUntil) / max(0.01, lickUntil - eatUntil)) * PI) : 0, 16);

  // 三连击掌双爪独立抬起与邀约预举（清晰可见左爪 / 右爪 / 双爪齐举！）
  const hfLAge = t - highFiveHitLAt;
  const hfRAge = t - highFiveHitRAt;
  const hitLiftL = hfLAge >= 0 && hfLAge < 0.55 ? sin((hfLAge / 0.55) * PI) : 0;
  const hitLiftR = hfRAge >= 0 && hfRAge < 0.55 ? sin((hfRAge / 0.55) * PI) : 0;
  const inviteL = mode === 'five' && (highFiveStep === 0 || highFiveStep === 2) ? 0.36 + sin(t * 5.2) * 0.05 : 0;
  const inviteR = mode === 'five' && (highFiveStep === 1 || highFiveStep === 2) ? 0.36 + sin(t * 5.2 + 0.8) * 0.05 : 0;
  ease('highFiveLiftL', max(hitLiftL, inviteL), 20);
  ease('highFiveLiftR', max(hitLiftR, inviteR), 20);
  ease('bliss', t < blissUntil ? 1 : 0, 6);

  if (t > blinkAt + 0.22) blinkAt = t + 2.5 + Math.random() * 3.5;
  a.blink = sin(PI * clip((t - blinkAt) / 0.21)) ** 2;

  const napDelay = timeMode === 'night' ? 12 : 28;
  const napping = idle > napDelay && mode === 'pet' && !flyingTreat && !groundedTreat && (idle % 36 > napDelay - 4 || idle % 36 < 4);
  ease('sleep', napping ? 1 : 0, napping ? 2 : 7);
  if (napping && t > sayUntil + 2.2) {
    say(timeMode === 'night' ? '呼噜…晚安 Z z z' : 'Z z z', 2.0);
  }

  if (hadActivePlay && !missedWhineDone && idle > 11 && mode === 'pet' && !napping && timeMode !== 'night') {
    missedWhineDone = true;
    triggerSad(`呜…再摸摸${dogNick()}嘛🥺`, 3.2);
  }
  ease('sad', t < sadUntil && !napping ? 1 : 0, 7);

  // 动态目光追踪
  const activePawPos = highFiveStep === 0 ? getHighFiveTargetPos('L') : getHighFiveTargetPos('R');
  const aimTargetX = flyingTreat
    ? flyingTreat.x
    : groundedTreat
      ? groundedTreat.x
      : treatAim.active
        ? treatAim.targetX
        : mode === 'bell'
          ? bellX
          : mode === 'five'
            ? activePawPos.x
            : ready && idle < 7
              ? p.x
              : HEAD_X - 95 + sin(t * 0.81) * 38;
  const aimTargetY = flyingTreat
    ? flyingTreat.y
    : groundedTreat
      ? groundedTreat.y
      : treatAim.active
        ? treatAim.targetY
        : mode === 'bell'
          ? bellY
          : mode === 'five'
            ? activePawPos.y
            : ready && idle < 7
              ? p.y
              : HEAD_Y - 8 + sin(t * 0.67) * 22;

  const aimX = clip((aimTargetX - HEAD_X) / 340, -0.82, 0.74);
  const aimY = clip((aimTargetY - HEAD_Y) / 235, -1, 1);
  // 边牧高智商专注追手（目光与歪头更敏捷深刻！）
  const isCollie = br.id === 'collie';
  const isGolden = br.id === 'golden';
  ease('lookX', aimX, isCollie ? 22 : 16);
  ease('lookY', aimY, isCollie ? 22 : 16);
  ease('turn', aimX * (isCollie ? 0.96 : 0.88), isCollie ? 7.5 : 5.5);
  ease('up', aimY * 0.74, 5.5);
  ease('curious', mode === 'bell' || flyingTreat || treatAim.active ? aimX * (isCollie ? 1.45 : 1.15) : ready && !keep ? aimX * (isCollie ? 1.55 : 1.0) : 0, 6.5);
  ease('joy', t >= sadUntil && (t < joyUntil || rub || cuddle || mode === 'bell' || t < blissUntil) ? 1 : 0, 6);
  ease('rub', rub || cuddle ? 1 : 0, 9);
  ease('chin', keep && region === 'chin' ? 1 : 0, 6);

  for (const k of ['earL', 'earR']) {
    ease(
      k,
      keep && region === k
        ? 0.48 + 0.14 * sin(t * 13) + a.dragX * (k === 'earR' ? 0.27 : -0.27)
        : max(bellRing * 0.38, flyingTreat ? 0.34 : 0),
      10
    );
  }

  a.boop = sin(clip((t - boopAt) / 0.46) * PI) ** 2;
  a.sniff = cos(t * 22) * ((keep && region === 'nose') || groundedTreat ? 1.15 : 0.2);
  // 奶油金毛：温柔主动贴掌蹭蹭
  const leanMul = isGolden ? 1.38 : 1.0;
  ease('lean', keep && (rub || cuddle) ? aimX * (region === 'back' ? 0.42 : 1) * leanMul : mode === 'bell' ? aimX * 0.48 : 0, 6);

  a.pawL = sin(PI * clip((t - pawLAt) / 0.48)) ** 2;
  a.pawR = sin(PI * clip((t - pawRAt) / 0.48)) ** 2;

  const phase = t * 2.05;
  ease('hx', a.turn * 24 + a.lean * 20 + a.dragX * 13 + shake * 32, 9);
  ease('hy', 3.7 * sin(phase) + a.up * 16 - a.chin * 18 - 6 * a.rub + a.press * 12 + a.dragY * 10 + a.boop * 13 + 18 * a.sleep - bellRing * 12 + a.backRub * 5 - a.bliss * 8, 11);

  const bellTilt = mode === 'bell' ? clip((bellX - HEAD_X) / 320, -1, 1) * 0.19 : 0;
  // 边牧高智商专注追手歪大头！
  const collieTilt = isCollie && ready ? clip(aimX * 0.22, -0.22, 0.22) : 0;
  if (isCollie && hadActivePlay && abs(a.curious) > 0.22) {
    unlockBreedStamp('collie');
  }
  const targetRot = 0.03 + 0.03 * sin(t * 1.41) + 0.08 * clip((idle - 3) * 1.6) * pow(sin(t * 0.87), 9) +
    a.turn * 0.08 - a.dragX * 0.08 + a.lean * 0.12 + bellTilt + collieTilt + shake * 0.40 + (a.earR - a.earL) * 0.17;
  angleV += ((targetRot - a.rot) * 125 - angleV * 15) * dt;
  a.rot += angleV * dt;
  ease('flop', clip(-angleV * 0.20, -0.32, 0.32) + 0.029 * sin(t * 14) * a.rub + shake * 0.45, 12);

  const wagSpeedMul = isGolden ? 0.85 : br.id === 'corgi' ? 1.45 : 1.0;
  a.wagPhase += dt * wagSpeedMul * (3.8 + 9.8 * a.joy + 7 * furField.tailPulse + a.tailStretch * 5 + bellRing * 7.5 + a.bliss * 9 + a.buttWiggle * 11 - 2.6 * a.sleep);

  furField.step(dt, t, HEAD_X + a.hx, HEAD_Y + a.hy, HEAD_SCALE * mix(1, chonkFactor(), 0.40), bodyScaleX(), bodyScaleY());
  audio.updateContinuous(dt, rubSpeedSmooth, furField.against, a.joy, a.sleep);

  if (sayVisible && t > sayUntil) {
    talkEl.classList.remove('show');
    sayVisible = false;
  }
  if (tipVisible && t > tipUntil) {
    tipEl.style.opacity = '0';
    tipVisible = false;
  }
  const nextCursor = p.source === 'cam' ? 'default' : mode === 'bell' ? 'none' : region || mode === 'five' || mode === 'treat' ? 'pointer' : 'default';
  if (nextCursor !== lastCursor) {
    pupCanvas.style.cursor = nextCursor;
    lastCursor = nextCursor;
  }
}

/* ==================== 60fps GPU 硬件加速主渲染管线 ==================== */
let prevWasFull = true;
function drawFrame(dt) {
  const dynamicOverlay = feverActive || dog.bellyFever > 0.04 || mode === 'bell' || mode === 'treat' || mode === 'five' || !!flyingTreat || !!groundedTreat || activeParticleCount > 0 || pointer.source === 'cam' || dog.bliss > 0.04 || dog.hopY > 0.5;
  const needFull = needFullBgRedraw || prevWasFull || dynamicOverlay;
  pupCtx.setTransform(1, 0, 0, 1, 0, 0);

  if (needFull) {
    pupCtx.drawImage(roomOffscreen, 0, 0);
    needFullBgRedraw = false;
    prevWasFull = dynamicOverlay;
  } else {
    const bx = bodyScaleX();
    const dx = max(0, Math.floor((X - 475 * S) * dpr));
    const dy = max(0, Math.floor((Y - 340 * S) * dpr));
    const rx = min(pupCanvas.width, Math.ceil((X + (450 * bx + 130) * S) * dpr));
    const ry = min(pupCanvas.height, Math.ceil((Y + 300 * S) * dpr));
    const dw = max(1, rx - dx);
    const dh = max(1, ry - dy);
    pupCtx.drawImage(roomOffscreen, dx, dy, dw, dh, dx, dy, dw, dh);
  }
  pupCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  pupCtx.save();
  const punchX = screenPunch > 0.02 ? sin(t * 70) * screenPunch * 5 : 0;
  const punchY = screenPunch > 0.02 ? cos(t * 58) * screenPunch * 4 : 0;
  pupCtx.translate(X + punchX, Y + punchY);
  pupCtx.scale(S, S);

  if (dog.bliss > 0.04) {
    pupCtx.save();
    pupCtx.globalAlpha = dog.bliss * 0.55;
    const g = pupCtx.createRadialGradient(0, -10, 40, 0, -10, 460);
    g.addColorStop(0, 'rgba(255,234,158,0.85)');
    g.addColorStop(0.6, 'rgba(255,180,120,0.34)');
    g.addColorStop(1, 'rgba(255,180,120,0)');
    pupCtx.fillStyle = g;
    pupCtx.beginPath();
    pupCtx.arc(0, -10, 460, 0, TAU);
    pupCtx.fill();
    pupCtx.restore();
  }

  // 午后飘浮微光尘粒（零路径三角化极速绘制）
  pupCtx.save();
  pupCtx.fillStyle = timeMode === 'night' ? '#ffe494' : '#fffed2';
  pupCtx.globalAlpha = 0.38;
  for (let i = 0; i < 10; i++) {
    const dx = ((i * 293) % 780) - 390 + sin(t * 0.65 + i) * 20;
    const dy = 210 - ((i * 97 + t * (9 + (i % 5))) % 470);
    const sz = 2.6 + (i % 3) * 1.1;
    pupCtx.fillRect(dx - sz * 0.5, dy - sz * 0.5, sz, sz);
  }
  pupCtx.restore();

  // 绘制毛绒公仔级多品种修勾本体 + 物理绒毛层（支持 6 秒翻肚皮狂喜 Fever 仰肚蹬腿形态）
  drawPuppyScene(pupCtx, currentRig, furField, t, dog, accId, chonkFactor(), !hideCanvasGuides);

  // 饼干模式：发光嘴前空接区 + 拖拽抛物线瞄准虚线
  if (!feverActive && mode === 'treat' && !hideCanvasGuides && !flyingTreat && !groundedTreat) {
    const mp = getMouthCatchPos();
    drawTreatAimGuide(pupCtx, mp.x, mp.y, t, treatAim);
  }

  // 击掌模式：左爪 / 右爪 / 双爪齐举 3 阶发光肉垫目标圈（暖白药丸标签精准锚定肉垫下方，绝不压眼！）
  if (!feverActive && mode === 'five' && !hideCanvasGuides) {
    const pL = getHighFiveTargetPos('L');
    const pR = getHighFiveTargetPos('R');
    if (highFiveStep === 0) {
      drawHighFiveTarget(pupCtx, pL.x, pL.y, t, highFiveFlashL, '1/3 左爪', 'L');
    } else if (highFiveStep === 1) {
      drawHighFiveTarget(pupCtx, pR.x, pR.y, t, highFiveFlashR, '2/3 右爪', 'R');
    } else {
      drawHighFiveTarget(pupCtx, pL.x, pL.y, t, highFiveFlashL, '3/3 左爪', 'L');
      drawHighFiveTarget(pupCtx, pR.x, pR.y, t, highFiveFlashR, '3/3 右爪', 'R');
    }
  }

  // 空中飞抛或落地弹跳的小饼干
  if (flyingTreat) {
    drawBoneBiscuit(pupCtx, flyingTreat.x, flyingTreat.y, flyingTreat.rot, 1.08);
  } else if (groundedTreat) {
    const bounceY = groundedTreat.age < 0.28 ? -abs(sin((groundedTreat.age / 0.28) * PI * 1.5)) * 22 : 0;
    drawBoneBiscuit(pupCtx, groundedTreat.x, groundedTreat.y + bounceY, groundedTreat.rot, 0.96);
  }

  // 零 GC 粒子特效层
  updateAndDrawParticles(dt);

  // 鎏金小铃铛 / 隔空手掌光环 / 触摸暖光反馈
  if (mode === 'bell') {
    drawJingleBell(pupCtx, bellX, bellY + sin(t * 4) * 5, bellAng, bellRing);
  } else if (pointer.seen && pointer.source === 'cam') {
    drawHandCursor(pupCtx, pointer.x, pointer.y, swipeX, dog.press > 0.2, pointer.gesture);
  } else if (pointer.seen && pointer.down && mode === 'pet') {
    pupCtx.save();
    pupCtx.globalAlpha = 0.26;
    const rg = pupCtx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, 52);
    rg.addColorStop(0, 'rgba(255,248,214,0.95)');
    rg.addColorStop(1, 'rgba(255,248,214,0)');
    pupCtx.fillStyle = rg;
    pupCtx.beginPath();
    pupCtx.arc(pointer.x, pointer.y, 52, 0, TAU);
    pupCtx.fill();
    pupCtx.restore();
  }

  pupCtx.restore();
}

/* ==================== rAF 主循环、自适应 DPR 稳帧护栏与三重后台停转生命周期 ==================== */
let rafId = 0;
let pausedBg = false;
let activeFrameCount = 0;
let bootSlowFrames = 0;
let consecutiveSlowFrames = 0;

function stepDownAdaptiveDpr() {
  if (dpr <= 1.01) return;
  const nextCap = dpr > 1.26 ? 1.25 : 1.0;
  if (nextCap < adaptiveDprCap) {
    adaptiveDprCap = nextCap;
    consecutiveSlowFrames = 0;
    bootSlowFrames = 0;
    fit();
  }
}

function frame(now) {
  if (pausedBg) {
    rafId = 0;
    return;
  }
  const frameDeltaMs = now - lastNow;
  const rawDt = clip(frameDeltaMs / 1000, 0.001, 0.048);
  lastNow = now;

  gestureEngine.update(now, isModalOpen());

  if (!isModalOpen()) {
    const workStart = performance.now();
    if (hitStopLeft > 0) {
      hitStopLeft = max(0, hitStopLeft - rawDt);
      drawFrame(0.001);
    } else {
      t += rawDt;
      updateMotion(rawDt);
      drawFrame(rawDt);
    }
    const workMs = performance.now() - workStart;
    const effectiveMs = max(workMs, frameDeltaMs < 240 ? frameDeltaMs : workMs);

    // 自适应 DPR 稳帧监控：首 30 帧高负载或连续 20 帧耗时 > 36ms 且渲染 DPR > 1.0 时平滑降档至 1.25 / 1.0
    activeFrameCount += 1;
    if (activeFrameCount > 3 && dpr > 1.01) {
      if (effectiveMs > 36) {
        consecutiveSlowFrames += 1;
        if (activeFrameCount <= 33) bootSlowFrames += 1;
      } else {
        consecutiveSlowFrames = 0;
      }
      if ((activeFrameCount === 33 && bootSlowFrames >= 14) || consecutiveSlowFrames >= 20) {
        stepDownAdaptiveDpr();
      }
    }
  }
  rafId = window.requestAnimationFrame(frame);
}

function startMainLoop() {
  if (rafId || pausedBg) return;
  lastNow = performance.now();
  consecutiveSlowFrames = 0;
  rafId = window.requestAnimationFrame(frame);
}

function pauseForBackground(reason = 'hidden') {
  pausedBg = true;
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }
  leavePointer();
  clearAllTimeouts();
  audio.suspend();
  // 系统摄像头权限弹窗会短暂触发 window.blur，此时不能取消正在等待授权的请求；真退后台（hidden/pagehide）仍立即停流
  const keepPendingPermission =
    reason === 'blur' && !document.hidden && gestureEngine.isAwaitingPermission();
  if (!keepPendingPermission && gestureEngine.getState() !== 'off') {
    gestureEngine.stop();
  }
}

function resumeFromBackground() {
  if (!pausedBg) return;
  pausedBg = false;
  audio.resume();
  startMainLoop();
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseForBackground('hidden');
  else resumeFromBackground();
});
window.addEventListener('pagehide', () => pauseForBackground('pagehide'));
window.addEventListener('pageshow', () => resumeFromBackground());
window.addEventListener('blur', () => pauseForBackground('blur'));
window.addEventListener('focus', () => {
  if (!document.hidden) resumeFromBackground();
});
// 防止部分安卓 WebView 权限弹窗关闭后未补发 focus 导致主循环停滞
const wakeIfVisible = () => {
  if (pausedBg && !document.hidden) resumeFromBackground();
};
window.addEventListener('pointerdown', wakeIfVisible, { passive: true });
window.addEventListener('touchstart', wakeIfVisible, { passive: true });
window.addEventListener('keydown', wakeIfVisible);

/* ==================== 触控 / 鼠标 / 键盘事件绑定 ==================== */
function leavePointer() {
  pointer.seen = false;
  pointer.down = false;
  pointer.activePointerId = null;
  treatAim.down = false;
  treatAim.active = false;
  region = '';
  contact = 0;
  pointer.gesture = 'palm';
}

function mapClientToStage(ev, down = false) {
  if (!studioEl.hidden && !down) return;
  if (gestureEngine.isActive() && gestureEngine.isHandVisible() && ev.pointerType === 'mouse' && !down && !pointer.down) {
    return;
  }
  pointer.force = ev.pointerType === 'pen'
    ? clip(0.56 + ev.pressure * 0.72, 0.56, 1.25)
    : ev.pointerType === 'touch'
      ? 1.12
      : 1;
  const sx = (ev.clientX - stageRect.left - X) / S;
  const sy = (ev.clientY - stageRect.top - Y) / S;
  handleInput(sx, sy, ev.pointerType || 'mouse', down);
}

pupCanvas.addEventListener('pointerdown', (e) => {
  if (pointer.activePointerId !== null && pointer.activePointerId !== e.pointerId) return;
  dismissEntryGate();
  if (!studioEl.hidden) toggleStudio(false);
  pointer.activePointerId = e.pointerId;
  pointer.down = true;
  heldFrom = t;
  try { pupCanvas.setPointerCapture(e.pointerId); } catch (_) {}
  mapClientToStage(e, true);
});

pupCanvas.addEventListener('pointermove', (e) => {
  if (pointer.activePointerId !== null && pointer.activePointerId !== e.pointerId) return;
  const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : null;
  if (coalesced && coalesced.length) {
    for (let i = 0; i < coalesced.length; i++) mapClientToStage(coalesced[i], false);
  } else {
    mapClientToStage(e, false);
  }
});

pupCanvas.addEventListener('pointerup', (e) => {
  if (pointer.activePointerId !== null && pointer.activePointerId !== e.pointerId) return;
  if (mode === 'treat' && treatAim.down) {
    const sx = (e.clientX - stageRect.left - X) / S;
    const sy = (e.clientY - stageRect.top - Y) / S;
    if (treatAim.active) {
      launchTreatArc({
        startX: treatAim.startX,
        startY: treatAim.startY,
        targetX: treatAim.targetX,
        targetY: treatAim.targetY,
        arcLift: treatAim.arcLift,
        willAirCatch: treatAim.willAirCatch,
      });
    } else {
      // 点击直抛：点在嘴前空接区则完美空接，点在爪边则落地嗅嗅吃！
      tossBiscuitTo(sx, sy);
    }
    treatAim.down = false;
    treatAim.active = false;
  }
  pointer.down = false;
  pointer.activePointerId = null;
  if (e.pointerType !== 'mouse') leavePointer();
});

pupCanvas.addEventListener('pointercancel', (e) => {
  if (pointer.activePointerId === null || pointer.activePointerId === e.pointerId) {
    leavePointer();
  }
});

pupCanvas.addEventListener('pointerleave', () => {
  if (!pointer.down && pointer.source !== 'cam') leavePointer();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!albumModalEl.hidden) { closeAlbumWall(); return; }
    if (!polaroidModalEl.hidden) { closePolaroidCard(); return; }
    if (guideEl.open) return;
    toggleStudio(false);
    setMode('pet', true);
    if (gestureEngine.getState() !== 'off') gestureEngine.stop();
    return;
  }
  if (isModalOpen() || e.repeat) return;
  if (e.key === ' ') {
    e.preventDefault();
    audio.unlock();
    dismissEntryGate();
    if (feverActive) {
      rubBellyFever(24 + (Math.random() - 0.5) * 90, 40 + (Math.random() - 0.5) * 50, 'key', 46, true);
      return;
    }
    if (mode === 'five') {
      triggerHighFive(false);
    } else if (mode === 'treat') {
      const mp = getMouthCatchPos();
      tossBiscuitTo(mp.x, mp.y, 240, -140);
    } else {
      setMode('pet', true);
      const rx = HEAD_X + 60 + Math.random() * 210;
      furField.brush(rx, -40, 62, 10, 1.1);
      handleInput(rx, -40, 'key', true);
      leavePointer();
    }
  } else if (e.key === '1') {
    dismissEntryGate();
    setMode('pet');
  } else if (e.key === '2') {
    dismissEntryGate();
    setMode('bell');
  } else if (e.key === '3') {
    dismissEntryGate();
    setMode('treat');
  } else if (e.key === '4') {
    dismissEntryGate();
    setMode('five');
  } else if (e.key === 'n' || e.key === 'N') {
    $('#timeBtn').click();
  } else if (e.key === 'm' || e.key === 'M') {
    $('#soundBtn').click();
  }
});

/* ==================== 面板与按钮绑定 ==================== */
function dismissEntryGate() {
  if (!entryGateEl || entryGateEl.hidden) return;
  entryGateEl.hidden = true;
  document.body.classList.remove('choosing');
}

function toggleStudio(force) {
  const next = typeof force === 'boolean' ? force : studioEl.hidden;
  if (next) dismissEntryGate();
  studioEl.hidden = !next;
  $('#customizeBtn').setAttribute('aria-expanded', String(next));
  if (next) {
    renderAccRow();
    renderCushionRow();
    updateBreedGridStamps();
  }
  if (next && mode === 'bell') {
    bellX = -200;
    bellY = -110;
  }
}

function renderCushionRow() {
  const cr = $('#cushionRow');
  if (!cr) return;
  const unlockedCount = CUSHION_THEMES.filter((c) => isCushionUnlocked(c)).length;
  const tagEl = $('#cushionUnlockTag');
  if (tagEl) tagEl.textContent = `已解锁 ${unlockedCount}/${CUSHION_THEMES.length}`;

  cr.innerHTML = CUSHION_THEMES.map((c) => {
    const unlocked = isCushionUnlocked(c);
    let sub = '';
    if (!unlocked) {
      sub = c.unlock === 'pets'
        ? `<small>撸毛 ${min(totalPets, c.target)}/${c.target}</small>`
        : `<small>拍立得 ${min(albumPhotos.length + blissRounds, 1)}/1</small>`;
    }
    return `
      <button type="button" class="cushion-btn${unlocked ? '' : ' locked'}" data-cushion="${c.id}" aria-pressed="${unlocked && c.id === cushionId}" title="${unlocked ? c.label : c.hint}">
        <span class="cushion-dot" style="background:linear-gradient(135deg,${c.swatch} 54%,${c.swatch2} 54%)"></span>
        <span class="cushion-meta"><span>${unlocked ? '' : '🔒'}${c.label}</span>${sub}</span>
      </button>
    `;
  }).join('');

  cr.querySelectorAll('.cushion-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      const item = CUSHION_THEMES.find((c) => c.id === btn.dataset.cushion);
      if (!item) return;
      if (!isCushionUnlocked(item)) {
        audio.playLockBump();
        btn.classList.remove('wobble');
        void btn.offsetWidth;
        btn.classList.add('wobble');
        notice(`🔒 ${item.label}：${item.hint}哦~`, 2600);
        return;
      }
      cushionId = item.id;
      store.set('pudding_cushion', cushionId);
      cr.querySelectorAll('.cushion-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      audio.playCushionSwap();
      fit();
      squishVy += 1.6;
      burst(0, 140, 6, 'heart');
      say(`换上${item.label}软垫好舒服呀汪~`, 1.7);
    });
  });
}

function renderAccRow() {
  const ar = $('#accRow');
  if (!ar) return;
  const unlockedSpecials = ACCESSORIES.filter((a) => a.unlock && isAccessoryUnlocked(a)).length;
  const tagEl = $('#accUnlockTag');
  if (tagEl) tagEl.textContent = `隐藏头饰 ${unlockedSpecials}/2`;

  ar.innerHTML = ACCESSORIES.map((a) => {
    const unlocked = isAccessoryUnlocked(a);
    let prog = '';
    if (!unlocked) {
      prog = a.unlock === 'bliss'
        ? `<small>满心 ${min(blissRounds, 1)}/1</small>`
        : `<small>图鉴 ${min(unlockedBadges.size, 4)}/4</small>`;
    }
    const prefix = !unlocked ? '🔒 ' : (a.unlock ? '✨ ' : '');
    return `<button type="button" class="acc-btn${unlocked ? '' : ' locked'}" data-acc="${a.id}" aria-pressed="${unlocked && a.id === accId}" title="${unlocked ? a.label : a.hint}">${prefix}${a.label}${prog}</button>`;
  }).join('');

  ar.querySelectorAll('.acc-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      const item = ACCESSORIES.find((a) => a.id === btn.dataset.acc);
      if (!item) return;
      if (!isAccessoryUnlocked(item)) {
        audio.playLockBump();
        btn.classList.remove('wobble');
        void btn.offsetWidth;
        btn.classList.add('wobble');
        notice(`🔒 ${item.label}：${item.hint}即可解锁哦~`, 2600);
        return;
      }
      accId = item.id;
      store.set('pudding_acc', accId);
      ar.querySelectorAll('.acc-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      audio.playChime(1.05);
      squishVy += 1.6;
      if (item.unlock) {
        say(`戴上${item.label}超可爱吧！汪~`, 1.7);
      }
    });
  });
}

function buildStudioUI() {
  const grid = $('#breedGrid');
  grid.innerHTML = BREEDS.map((b, i) => `
    <button type="button" class="breed-btn" data-idx="${i}" aria-pressed="${i === breedIdx}">
      <span class="swatch" style="background:linear-gradient(135deg,${b.swatch} 52%,${b.swatch2} 52%)"></span>
      <span>${b.name}</span>
    </button>
  `).join('');

  grid.querySelectorAll('.breed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      breedIdx = parseInt(btn.dataset.idx, 10);
      store.set('pudding_breed', breedIdx);
      grid.querySelectorAll('.breed-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      loadCurrentBreedRig();
      needFullBgRedraw = true;
      playBreedBark(1.04, true);
      triggerBreedExcitement(1.15);
      squishVy += 2.6;
      burst(HEAD_X, -130, 5, 'heart');
      const br = curBreed();
      const greetMap = {
        golden: `汪汪！我是${br.nickname}，快贴贴摸我~`,
        shiba: `哼，我是${br.nickname}，可不许乱揉我脸哦~`,
        blackshiba: `汪！我是${br.nickname}，看我得意的小卷尾！`,
        samoyed: `嘻嘻，我是微笑天使${br.nickname}☁️`,
        corgi: `汪！我是${br.nickname}，看我小电臀扭扭扭🍑`,
        teddy: `哒哒！我是${br.nickname}，开心原地小跳！`,
        collie: `盯——我是${br.nickname}，你的手往哪我都跟得上！`,
        westie: `汪汪！机灵的${br.nickname}报道！`,
      };
      say(greetMap[br.id] || `汪汪！我是${br.nickname}！`, 2.0);
    });
  });

  const cs = $('#chonkSlider');
  cs.value = String(chonkStep);
  $('#chonkVal').textContent = CHONK_LABELS[chonkStep];
  cs.addEventListener('input', () => {
    chonkStep = parseInt(cs.value, 10);
    store.set('pudding_chonk', chonkStep);
    needFullBgRedraw = true;
    $('#chonkVal').textContent = CHONK_LABELS[chonkStep];
    squishVx += 1.6;
    if (chonkStep === 10) say(`胖成液态${dogNick()}啦！`, 1.6);
  });

  const ss = $('#sizeSlider');
  ss.value = String(sizePct);
  $('#sizeVal').textContent = `${sizePct}%`;
  ss.addEventListener('input', () => {
    sizePct = parseInt(ss.value, 10);
    store.set('pudding_size', sizePct);
    $('#sizeVal').textContent = `${sizePct}%`;
    fit();
  });

  renderAccRow();
  renderCushionRow();
  updateBreedGridStamps();
}

function updateTimeUI() {
  $('#timeIcon').setAttribute('href', '#' + (TIME_ICONS[timeMode] || 'sun'));
}

function updateSoundUI() {
  const on = !audio.isMuted();
  $('#soundBtn').setAttribute('aria-pressed', String(on));
  $('#soundIcon').setAttribute('href', on ? '#vol' : '#mute');
}

$('#customizeBtn').addEventListener('click', () => {
  audio.unlock();
  toggleStudio();
});
$('#studioClose').addEventListener('click', () => toggleStudio(false));

$('#timeBtn').addEventListener('click', () => {
  audio.unlock();
  timeMode = TIME_MODES[(TIME_MODES.indexOf(timeMode) + 1) % TIME_MODES.length];
  store.set('pudding_time', timeMode);
  audio.setTimeMode(timeMode);
  updateTimeUI();
  fit();
  coach(`已切换：${TIME_LABELS[timeMode]}`, 2.5);
  if (timeMode === 'night') say(`月色好温柔，摸摸${dogNick()}就打呼噜~`, 2.2);
  else if (timeMode === 'sunset') say('橘子晚霞照在毛毛上暖暖的~', 2.0);
});

$('#soundBtn').addEventListener('click', () => {
  audio.setMuted(!audio.isMuted());
  updateSoundUI();
  if (!audio.isMuted()) playBreedBark(1.06, false);
});

$('#photo').addEventListener('click', () => {
  audio.unlock();
  dismissEntryGate();
  openPolaroidCard(false);
});

$('#albumBtn').addEventListener('click', () => {
  audio.unlock();
  dismissEntryGate();
  openAlbumWall();
});
$('#albumClose').addEventListener('click', () => closeAlbumWall());
$('#albumSnapNow').addEventListener('click', () => {
  audio.unlock();
  closeAlbumWall();
  safeTimeout(() => openPolaroidCard(false), 60);
});
albumModalEl.addEventListener('click', (e) => {
  if (e.target === albumModalEl) closeAlbumWall();
});

$('#polaroidStampBtn').addEventListener('click', () => {
  audio.unlock();
  if (!currentPolaroidRecord) return;
  const order = ['', 'paw', 'sweet', 'star'];
  const curIdx = order.indexOf(currentPolaroidRecord.sticker || '');
  const nextId = order[(curIdx + 1) % order.length];
  currentPolaroidRecord.sticker = nextId;
  audio.playStamp();
  applyPolaroidStickerUI(nextId, true);
  persistAlbum();
});

$('#polaroidAlbum').addEventListener('click', () => {
  audio.unlock();
  audio.playChime(1.04);
  openAlbumWall();
});

$('#polaroidClose').addEventListener('click', () => {
  audio.unlock();
  closePolaroidCard();
  playBreedBark(1.05, false);
  say(`继续陪${dogNick()}玩吧！汪~`, 1.6);
});

$('#tips').addEventListener('click', () => {
  leavePointer();
  toggleStudio(false);
  renderBadges();
  if (typeof guideEl.showModal === 'function') guideEl.showModal();
  else guideEl.setAttribute('open', '');
  syncModalBodyClass();
});
guideEl.addEventListener('close', () => {
  syncModalBodyClass();
  needFullBgRedraw = true;
  idle = 0;
});

document.querySelectorAll('nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    dismissEntryGate();
    if (pointer.source !== 'cam') leavePointer();
    setMode(btn.dataset.mode);
  });
});

// 修复前摄权限被拒残留气泡：点击时不再提前弹出“举起手和我玩呀~”，仅授权启动成功后再触发！
$('#chooseCam').addEventListener('click', () => {
  audio.unlock();
  dismissEntryGate();
  gestureEngine.start().finally(wakeIfVisible);
});

$('#chooseTouch').addEventListener('click', () => {
  audio.unlock();
  dismissEntryGate();
  playBreedBark(1.04, true);
  triggerBreedExcitement(1.0);
  say(`汪汪！快从左向右摸摸${dogNick()}~`, 2.2);
  burst(HEAD_X, -145, 6, 'heart');
  coach('向右顺毛泛光 · 空接饼干 · 三连击掌', 5.0);
});

camButtonEl.addEventListener('click', () => {
  audio.unlock();
  dismissEntryGate();
  if (gestureEngine.getState() === 'off') {
    gestureEngine.start().finally(wakeIfVisible);
  } else {
    gestureEngine.stop(`已关闭隔空手势，可继续触屏陪${dogNick()}玩`);
  }
});

$('#obSkip').addEventListener('click', () => stopOnboard(true));
$('#replayOnboard').addEventListener('click', () => {
  audio.unlock();
  startOnboard(true);
});

/* ==================== 启动初始化 ==================== */
loadCurrentBreedRig();
fit();
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => fit()).observe(pupCanvas);
} else {
  window.addEventListener('resize', fit);
}
window.addEventListener('orientationchange', () => safeTimeout(fit, 80));

buildStudioUI();
updateLoveUI();
updateTimeUI();
updateSoundUI();
updateAlbumUI();
renderBadges();
renderWishUI();
startMainLoop();

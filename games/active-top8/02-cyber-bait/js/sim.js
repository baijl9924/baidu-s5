/* Pure DOM-free simulation core for Cyber Pond */
(function (root) {
  'use strict';

  var POND_W = 360;
  var POND_H = 480;
  var BAIT_MARGIN = 28;
  var MAX_SCOOPS = 3;
  var SCOOP_REFILL_SEC = 1.75;
  var MAX_STAMPS = 3;
  var MAX_DOMINO_DEPTH = 2;
  var MAX_AUTO_VORTICES_PER_ACTION = 3;
  var PLAYER_IDLE_SEC = 6.0;
  var WAVE_FINISH_CLIMAX_SEC = 1.35;

  var WAVE_DEFS = [
    { wave: 1, name: '晨露碧瓷', shortName: '晨露', duration: 16, minTime: 8, koiQuota: 1, pickAfter: true, pickMode: 'slip', spawnRate: 2.55, cap: 48, fatChance: 0, pufferChance: 0, fakeChance: 0, influencerChance: 0, hasCurrent: false },
    { wave: 2, name: '午阳晴波', shortName: '午阳', duration: 18, minTime: 10, koiQuota: 2, pickAfter: true, pickMode: 'slip', spawnRate: 2.85, cap: 54, fatChance: 0, pufferChance: 0, fakeChance: 0.08, influencerChance: 0, hasCurrent: false },
    { wave: 3, name: '荷风细雨', shortName: '细雨', duration: 20, minTime: 11, koiQuota: 2, pickAfter: true, pickMode: 'essence2', spawnRate: 2.95, cap: 58, fatChance: 0.12, pufferChance: 0.14, fakeChance: 0.10, influencerChance: 0, hasCurrent: true },
    { wave: 4, name: '暮霞流金', shortName: '暮霞', duration: 22, minTime: 12, koiQuota: 2, pickAfter: true, pickMode: 'slip', spawnRate: 3.15, cap: 60, fatChance: 0.12, pufferChance: 0.13, fakeChance: 0.13, influencerChance: 0, hasCurrent: false },
    { wave: 5, name: '夜市暖灯', shortName: '暖灯', duration: 22, minTime: 12, koiQuota: 3, pickAfter: true, pickMode: 'finalResonance', spawnRate: 3.45, cap: 64, fatChance: 0.14, pufferChance: 0.15, fakeChance: 0.13, influencerChance: 0.09, hasCurrent: false },
    { wave: 6, name: '满月塘王', shortName: '满月', duration: 26, minTime: 12, koiQuota: 1, pickAfter: false, pickMode: 'slip', spawnRate: 2.50, cap: 58, fatChance: 0.10, pufferChance: 0.14, fakeChance: 0.10, influencerChance: 0, hasCurrent: false, hasBoss: true }
  ];

  var MUTATORS = {
    standard: { id: 'standard', name: '常规清塘', short: '常规', bonusMult: 1.0, badge: '标准', desc: '标准六波清塘节奏' },
    pinball: { id: 'pinball', name: '河豚弹球', short: '弹球', bonusMult: 1.2, badge: '+20%', desc: '河豚倍增高弹扫塘 · 得分+20%' },
    blindbox: { id: 'blindbox', name: '伪人盲盒', short: '盲盒', bonusMult: 1.25, badge: '+25%', desc: '首波现伪人双倍赏 · 得分+25%' },
    turbo: { id: 'turbo', name: '极速险沸', short: '险沸', bonusMult: 1.3, badge: '+30%', desc: '水位速涨险沸开局 · 得分+30%' }
  };

  var SLIPS = {
    S1: { id: 'S1', code: '壹', short: '螺蛳', name: '螺蛳粉暴论窝', desc: '窝引力半径 +40%，并将真活人温柔推向清净边域。' },
    S2: { id: 'S2', code: '贰', short: '连浪', name: '多米诺连环浪', desc: '漩涡溅射 3 道弹壁水刃，沿途斩鱼破瓷甲并引爆邻窝！' },
    S3: { id: 'S3', code: '叁', short: '黑洞', name: '滑行黑洞涡', desc: '漩涡延至 1.2 秒并沿划水方向滑行狂吸蓝鱼。' },
    S4: { id: 'S4', code: '肆', short: '柠檬', name: '强酸柠檬饵', desc: '河豚咬窝不炸场，反酸成 >_< 弹性刺球弹壁扫塘！' },
    S5: { id: 'S5', code: '伍', short: '永动', name: '残香永动核', desc: '单涡吞 ≥14 条鱼在涡心免费生 1 颗残香副窝（上限 2 阶）。' },
    S6: { id: 'S6', code: '陆', short: '双网', name: '双竹清浊网', desc: '划水长度 +35%，清浊双绝额外水位 -12% 且延长沸腾。' }
  };

  var ESSENCES = {
    E1: { id: 'E1', code: '精壹', short: '爆涡+', name: '金涡倍增·精粹', desc: '全塘爆涡与连吞倍率 +25%，漩涡吸域 +10%（可叠加）。' },
    E2: { id: 'E2', code: '精贰', short: '扩域+', name: '螺蛳扩域·精粹', desc: '螺蛳粉扩散与窝爆半径 +20%，副窝持续 +1.2 秒（可叠加）。' },
    E3: { id: 'E3', code: '精叁', short: '险沸+', name: '险沸狂澜·精粹', desc: '水位 ≥72% 险沸加成升至 ×1.8（再叠 +0.3）且蓄沸更快！' },
    E4: { id: 'E4', code: '精肆', short: '快勺+', name: '涌泉快勺·精粹', desc: '青花饭勺回填提速 +25%，捞活人额外降水 6%（可叠加）。' }
  };

  var RESONANCES = [
    { id: 'R_S4_S5', pair: ['S4', 'S5'], seal: '永弹', accent: '#b8d924', name: '酸辣永动弹球', desc: '强酸河豚弹跳翻倍、撞壁爆微型水波，每撞 4 鱼留残香副窝！' },
    { id: 'R_S2_S3', pair: ['S2', 'S3'], seal: '海啸', accent: '#24b8d9', name: '连环黑洞海啸', desc: '滑行黑洞途中与收尾迸发双倍弹壁水刃，斩鱼破甲势不可挡！' },
    { id: 'R_S1_S6', pair: ['S1', 'S6'], seal: '仙网', accent: '#e59a18', name: '清浊仙网', desc: '抄网吸附大幅放宽，清浊双绝返 1 勺并赐全塘活人金莲护盾！' },
    { id: 'R_S2_S5', pair: ['S2', 'S5'], seal: '连池', accent: '#2e9e90', name: '多米诺永动池', desc: '残香副窝直按 Lv.2 满汉规模生发，起爆自带二阶连环冲击！' },
    { id: 'R_S3_S6', pair: ['S3', 'S6'], seal: '龙卷', accent: '#d95326', name: '极速龙卷双绝', desc: '黑洞滑速 +40% 且吸域暴涨，捞活人续沸 +1.2 秒！' },
    { id: 'R_S1_S4', pair: ['S1', 'S4'], seal: '柠炮', accent: '#c43726', name: '暴论柠檬炮', desc: '强酸刺球超速狂飙、扫荡加宽，单发直破塘王两层瓷甲！' }
  ];

  var LOTUS_CORNERS = [
    { x: 26, y: 28, r: 29, phase: 0.2, hasBud: true },
    { x: 334, y: 30, r: 27, phase: 1.9, hasBud: false },
    { x: 28, y: 452, r: 30, phase: 3.4, hasBud: false },
    { x: 332, y: 450, r: 28, phase: 5.1, hasBud: true }
  ];

  // R4 校园/日常活人档案（每局洗牌不重复）
  var HUMAN_PERSONAS = [
    ['小组作业组长', '群里就我一个活人。'],
    ['赶早八的', '人到了，魂还在宿舍。'],
    ['写论文的', '致谢写完了，正文还没开始。'],
    ['食堂排队的', '排二十分钟，到我就剩青椒。'],
    ['戴耳机的', '没在放歌，就是不想说话。'],
    ['图书馆占座的', '位子给室友占的，他没来。'],
    ['背单词的', '背到第三遍 abandon 了。'],
    ['打印店老板', '又是你啊，还是双面？'],
    ['抢课的', '网页卡了，我也卡了。'],
    ['第一次离家的', '我妈问吃了没，我说吃了。'],
    ['隔壁床', '别开灯，我没睡，在想事。'],
    ['社团招新的', '学长是我，今年大五了。'],
    ['拿错外卖的', '谁点的？真香，对不起。'],
    ['修电脑的学长', '你先重启一下。'],
    ['寝室长', '所以垃圾到底谁倒？'],
    ['替人答到的', '点到我时，我喊了两声到。'],
    ['喂猫的', '不是我养的，是它自己来的。'],
    ['夜班保安大叔', '又翻墙？慢点。'],
    ['社恐', '你能先挂电话吗？'],
    ['毕业那天的', '再看一眼宿舍就走。'],
    ['最后走的', '灯是我关的。'],
    ['新生', '请问三教到底在哪？']
  ];
  var DRAGON_PERSONA = ['满月金龙 · 最后一条', '……你也是活人吧？'];

  // 三档 AI 味伪人冒泡话术（W1-2 说明书腔 / W3-4 营销号腔 / W5+ 滴水不漏空话）
  var AI_BOT_LINES = [
    [
      '作为一条鱼，我乐意解答',
      '以下是关于鱼塘的三点',
      '总的来说，值得期待',
      '时间管理有四个象限',
      '很高兴和您探讨鱼塘',
      '我是一条友好的鱼'
    ],
    [
      '活人感，狠狠拿捏住',
      '家人们，这塘绝绝子',
      '是活人呀宝，互关吗',
      '评论区扣 1 领取好运',
      '沉浸式摸鱼天花板来了',
      '谁懂啊，主打一个真诚'
    ],
    [
      '当然是活人啦，哈哈',
      '是的，我是真实的人',
      '味道可以，会再来',
      '一切都挺顺利的',
      '祝大家都开开心心',
      '生活需要一点仪式感'
    ]
  ];

  // 误捞伪人时的客服自动回复
  var AI_BOT_AUTOREPLY = [
    '已转人工，前方排队 999 位',
    '亲，在的呢～',
    '感谢投喂，已自动回复',
    '您好，请问有什么可以帮您',
    '哈哈哈说得太对了',
    '收到收到收到'
  ];

  // 伪人被白米钓出原形时的破防台词
  var AI_BOT_EXPOSE_LINES = [
    '别抓，我只是模型微调过',
    '哎呀，人设面具掉了',
    '系统提示：伪装已超时',
    '这白米太香，真没忍住'
  ];

  function shuffleArray(arr) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function distSq(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return dx * dx + dy * dy;
  }

  function segPointDistSq(ax, ay, bx, by, px, py) {
    var dx = bx - ax;
    var dy = by - ay;
    var len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) return distSq(ax, ay, px, py);
    var t = ((px - ax) * dx + (py - ay) * dy) / len2;
    t = clamp(t, 0, 1);
    var cx = ax + t * dx;
    var cy = ay + t * dy;
    return distSq(cx, cy, px, py);
  }

  function randRange(a, b) {
    return a + Math.random() * (b - a);
  }

  function CyberPondSim(onEvent) {
    this.onEvent = typeof onEvent === 'function' ? onEvent : function () {};
    this.POND_W = POND_W;
    this.POND_H = POND_H;
    this.SLIPS = SLIPS;
    this.ESSENCES = ESSENCES;
    this.RESONANCES = RESONANCES;
    this.MUTATORS = MUTATORS;
    this.LOTUS_CORNERS = LOTUS_CORNERS;

    this.mode = 'title';
    this.mutatorId = 'standard';
    this.bestScore = 0;
    this.tutorialDone = false;
    this.titleDemoTimer = 0;
    this.titleDemoCycle = 0;
    this.uid = 1;

    // Pre-allocated pools
    this.particles = [];
    for (var i = 0; i < 240; i++) {
      this.particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', kind: 'dot', rot: 0, vrot: 0 });
    }
    this.flyingProps = [];
    for (var j = 0; j < 34; j++) {
      this.flyingProps.push({ active: false, kind: 'mask', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, vrot: 0, life: 0, maxLife: 1, color: '#d8c27a' });
    }
    this.ripples = [];
    for (var k = 0; k < 64; k++) {
      this.ripples.push({ active: false, x: 0, y: 0, r: 4, maxR: 60, life: 0, maxLife: 0.7, color: 'rgba(247,251,255,0.55)', width: 1.8 });
    }
    this.floatingTexts = [];
    for (var f = 0; f < 36; f++) {
      this.floatingTexts.push({ active: false, x: 0, y: 0, vy: -32, text: '', color: '#fffdf4', life: 0, maxLife: 0.9, scale: 1, kind: 'text' });
    }

    this.resetWorld('title');
  }

  CyberPondSim.prototype.emit = function (name, payload) {
    this.onEvent(name, payload);
  };

  CyberPondSim.prototype.setMutator = function (id) {
    if (MUTATORS[id]) {
      this.mutatorId = id;
    } else {
      this.mutatorId = 'standard';
    }
    return this.MUTATORS[this.mutatorId];
  };

  CyberPondSim.prototype.getMutator = function () {
    return MUTATORS[this.mutatorId] || MUTATORS.standard;
  };

  CyberPondSim.prototype.hasCurrent = function () {
    if (this.mode !== 'playing') return false;
    var def = this.getWaveDef(this.wave);
    return !!(def && def.hasCurrent);
  };

  CyberPondSim.prototype.getCurrentForceAt = function (x, y) {
    if (!this.hasCurrent()) return { fx: 0, fy: 0 };
    var centerY = POND_H * 0.48 + Math.sin((x / POND_W) * Math.PI * 2 + this.time * 0.45) * 26;
    var dy = Math.abs(y - centerY);
    var halfW = 68;
    if (dy >= halfW) return { fx: 0, fy: 0 };
    var w = 0.5 * (1 + Math.cos(Math.PI * (dy / halfW)));
    var slope = Math.cos((x / POND_W) * Math.PI * 2 + this.time * 0.45) * 0.36;
    return {
      fx: 28 * w,
      fy: 28 * slope * w
    };
  };

  CyberPondSim.prototype.getWaveDef = function (waveNum) {
    if (waveNum <= WAVE_DEFS.length) {
      return WAVE_DEFS[waveNum - 1];
    }
    var extra = waveNum - 6;
    var isBoss = (extra % 3 === 0);
    var bossCycle = Math.floor(extra / 3);
    var isDisguisedBoss = isBoss && (bossCycle % 2 === 0);
    return {
      wave: waveNum,
      name: isDisguisedBoss
        ? ('伪装大塘王 · 第' + bossCycle + '返')
        : (isBoss ? ('无尽塘王 · 第' + bossCycle + '返') : ('无尽沸塘 · 第' + extra + '潮')),
      shortName: isDisguisedBoss
        ? ('伪塘王' + bossCycle)
        : (isBoss ? ('塘王' + bossCycle) : ('无尽' + extra)),
      duration: isBoss ? 26 : 22,
      minTime: 11,
      koiQuota: isBoss ? 1 : 3,
      bossArmor: isBoss ? Math.min(5, 3 + bossCycle) : 0,
      pickAfter: (waveNum >= 8 && waveNum % 2 === 0),
      pickMode: 'slip',
      spawnRate: Math.min(4.8, 3.55 + extra * 0.22),
      cap: Math.min(76, 62 + extra * 3),
      fatChance: Math.min(0.20, 0.14 + extra * 0.008),
      pufferChance: Math.min(0.20, 0.15 + extra * 0.006),
      fakeChance: Math.min(0.18, 0.13 + extra * 0.006),
      influencerChance: isBoss ? 0 : 0.08,
      hasCurrent: ((waveNum - 1) % 6 === 2),
      hasBoss: isBoss,
      hasDisguisedBoss: isDisguisedBoss
    };
  };

  CyberPondSim.prototype.resetWorld = function (targetMode) {
    this.mode = targetMode || 'title';
    this.time = 0;
    this.wave = 1;
    this.waveTime = 0;
    this.waveKoiRescued = 0;
    this.waveKoiSpawned = 0;
    this.waveFinishTimer = -1;
    this.waveFinishMax = WAVE_FINISH_CLIMAX_SEC;
    this.waveFakeGuaranteedDone = false;
    this.waveInfluencerGuaranteedDone = false;
    this.endlessMode = false;
    this.lastPlayerInputTime = 0;
    this.actionSeq = 0;
    this.activeActionId = 0;
    this.actionVortexCounts = {};
    this.fakeIntroShown = false;
    this.pendingFakeIntroId = 0;
    this.fakeToast = {
      timer: 0,
      maxTimer: 4.8,
      spotlightTimer: 0,
      spotlightMax: 0.65,
      targetId: 0
    };
    this.wasRiskBoil = false;
    this.guideGraceTimer = 0;
    this.waveGraceTimer = 0;
    this.hoverPond = { active: false, x: POND_W * 0.5, y: POND_H * 0.5 };
    this.titleDemoTimer = 0;
    this.titleDemoCycle = 0;
    this.guide = {
      enabled: !this.tutorialDone,
      baited: false,
      vortexed: false,
      rescued: false,
      fakeHintTimer: 0
    };

    this.score = 0;
    this.multiplier = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.flood = 0;
    this.safeLoad = 13.5;
    this.totalLoad = 0;

    this.scoops = MAX_SCOOPS;
    this.scoopTimer = 0;
    this.scoopStallTimer = 0;
    this.spamWindowUntil = 0;
    this.spamTapCount = 0;
    this.lastBlankSwipeTime = -99;
    this.ladleShake = 0;

    this.fever = 0;
    this.feverTimer = 0;
    this.swipeCooldown = 0;
    this.hitstopTimer = 0;
    this.moonRippleTimer = 0;
    this.moonRippleMax = 0.56;
    this.moonRippleX = POND_W * 0.5;
    this.moonRippleY = POND_H * 0.44;
    this.lotusShudderTimer = 0;
    this.lotusShudderMax = 0.65;
    this.bossArcCue = { timer: 0, maxTimer: 0.45, fromX: 0, fromY: 0, toX: 0, toY: 0 };
    this.shakeTimer = 0;
    this.shakeMag = 0;
    this.recoilX = 0;
    this.recoilY = 0;
    this.basketSplashTimer = 0;
    this.beatPulse = 0;
    this.heartbeatTimer = 0;
    this.rainTimer = 0;
    this.spawnTimer = 0;
    this.bannerText = '';
    this.bannerSub = '';
    this.bannerTimer = 0;

    this.entities = [];
    this.baits = [];
    this.vortices = [];
    this.shockwaves = [];
    this.waterBlades = [];
    this.bossSonicRings = [];
    this.stamps = [];
    this.rescuedKoi = [];
    this.rescuedPersonas = [];
    this.personaDeck = shuffleArray(HUMAN_PERSONAS);
    this.koiCoatCursor = 0;
    this.livePersonaBanner = { timer: 0, maxTimer: 2.8, role: '', line: '', isDragon: false };
    this.titleUserTapTimer = 0;

    this.ownedSlips = [];
    this.essenceLevels = { E1: 0, E2: 0, E3: 0, E4: 0 };
    this.ownedEssences = [];
    this.activeResonances = [];
    this.pendingPickOptions = [];
    this.pickRerollsLeft = 1;
    this.currentPickMode = 'slip';
    this.currentPickAllOwned = false;
    this.w1VortexCount = 0;
    this.aimChain = { active: false, targets: [], isDual: false, key: '' };
    this.dualHintCue = { shown: false, timer: 0, maxTimer: 1.35, baitId: 0, koiId: 0, bx: 0, by: 0, kx: 0, ky: 0 };

    this.stats = {
      koiRescued: 0,
      koiStartles: 0,
      blueCleared: 0,
      maxSwallow: 0,
      fakesExposed: 0,
      dualClears: 0,
      sonicCounters: 0,
      bladesCleared: 0,
      influencerJackpots: 0,
      riskBoilScore: 0,
      maxChain: 1,
      bossDefeated: false
    };
    this.bestHighlightScore = 0;
    this.pendingSnapshot = null;
    this.snapshotCaption = '沸塘实拍 · 现场存证';

    this.strokeTrail = [];
    this.strokeFadeTimer = 0;
    this.inputState = {
      active: false,
      mode: 'idle',
      isTouch: false,
      downX: 0,
      downY: 0,
      downTimeMs: 0,
      currX: 0,
      currY: 0,
      aimX: 0,
      aimY: 0,
      velX: 0,
      velY: -1,
      samples: [],
      strokePoints: [],
      strokeLen: 0,
      strokeVortexed: false,
      strokeRescued: false,
      strokeDualTriggered: false,
      strokeClearCd: false,
      strokeHitIds: {},
      strokeAnchor: null,
      lastAimLockKey: ''
    };

    this.cursor = {
      visible: false,
      x: POND_W * 0.5,
      y: POND_H * 0.52,
      dirX: 1,
      dirY: 0,
      keys: { up: false, down: false, left: false, right: false }
    };

    for (var i = 0; i < this.particles.length; i++) this.particles[i].active = false;
    for (var j = 0; j < this.flyingProps.length; j++) this.flyingProps[j].active = false;
    for (var k = 0; k < this.ripples.length; k++) this.ripples[k].active = false;
    for (var f = 0; f < this.floatingTexts.length; f++) this.floatingTexts[f].active = false;

    if (this.mode === 'title') {
      this._seedTitlePond();
    } else if (this.mode === 'playing') {
      this._startWave(1);
    }
  };

  CyberPondSim.prototype._seedTitlePond = function () {
    for (var i = 0; i < 6; i++) {
      this.spawnEntity('blue', randRange(44, POND_W - 44), randRange(48, 170));
    }
    for (var j = 0; j < 6; j++) {
      this.spawnEntity('blue', randRange(44, POND_W - 44), randRange(270, 415));
    }
    // 5 条不同国风花色柔性锦鲤在全屏画报大字间穿行（红白 / 大正三色 / 丹顶 / 昭和 / 山吹黄金）
    var spots = [
      [88, 126, 0.22],
      [268, 152, 2.85],
      [152, 226, -0.35],
      [246, 286, 2.45],
      [112, 332, 0.42]
    ];
    for (var k = 0; k < spots.length; k++) {
      var koi = this.spawnEntity('koi', spots[k][0], spots[k][1]);
      koi.angle = spots[k][2];
      koi.vx = Math.cos(koi.angle) * 44;
      koi.vy = Math.sin(koi.angle) * 44;
      koi.koiCoat = k;
      koi.koiSeed = (k + 1) * 173 + 29;
      for (var s = 0; s < koi.spine.length; s++) {
        koi.spine[s].x = koi.x - Math.cos(koi.angle) * s * 4.2;
        koi.spine[s].y = koi.y - Math.sin(koi.angle) * s * 4.2;
      }
    }
    this.titleDemoTimer = 0.85;
    this.titleDemoCycle = 0;
    this.titleUserTapTimer = 0;
    this.spawnRipple(180, 220, 88, 'rgba(247,251,255,0.35)', 1.5);
  };

  // 允许玩家在标题页直接点水丢把白米逗鱼玩
  CyberPondSim.prototype.titleTap = function (rawX, rawY) {
    if (this.mode !== 'title') return false;
    var x = clamp(rawX, 28, POND_W - 28);
    var y = clamp(rawY, 34, POND_H - 34);
    this.titleUserTapTimer = 3.2;
    this.titleDemoTimer = 0;
    if (this.baits.length >= 3) {
      this.baits[0].alive = false;
      this.baits.shift();
    }
    this._createBait(x, y, 1, 0, false, 0);
    this.spawnRipple(x, y, 56, 'rgba(255, 253, 244, 0.72)', 2.1);
    this.emit('titleBait', { x: x, y: y });
    return true;
  };

  CyberPondSim.prototype.startGame = function () {
    this.resetWorld('playing');
    this.emit('gameStart', { wave: 1 });
  };

  CyberPondSim.prototype.returnToTitle = function () {
    this.resetWorld('title');
  };

  CyberPondSim.prototype.enterEndless = function () {
    this.endlessMode = true;
    this.mode = 'playing';
    this.flood = Math.min(this.flood, 35);
    this.scoops = MAX_SCOOPS;
    this.scoopTimer = 0;
    this._startWave(7);
  };

  CyberPondSim.prototype._startWave = function (waveNum) {
    this.wave = waveNum;
    this.waveTime = 0;
    this.waveKoiRescued = 0;
    this.waveKoiSpawned = 0;
    this.waveFinishTimer = -1;
    this.waveFinishMax = WAVE_FINISH_CLIMAX_SEC;
    this.waveFakeGuaranteedDone = false;
    this.waveInfluencerGuaranteedDone = false;
    this.bossSonicRings = [];
    this.lastPlayerInputTime = this.time;
    var def = this.getWaveDef(waveNum);
    var mut = this.getMutator();
    this.safeLoad = waveNum <= 6 ? (12 + waveNum * 1.5) : Math.min(39, 21 + (waveNum - 6) * 0.75);

    this.bannerText = '第 ' + waveNum + ' 波 · ' + def.name;
    this.bannerSub = def.hasDisguisedBoss
      ? '旁丢白米拆穿伪装大塘王 · 再破瓷甲夺活人！'
      : (def.hasBoss
        ? (waveNum === 6 ? '涡波震碎扩音环 · 破三甲夺金龙' : '涡波震碎扩音环 · 破瓷甲夺活人')
        : (waveNum === 1 && this.guide && this.guide.enabled && this.mutatorId === 'standard'
          ? '①点空水丢米 → ②直线划过爆涡 → ③点金环捞活人'
          : (def.hasCurrent
            ? '荷风顺流漂带 · 上游打窝顺流聚鱼'
            : (waveNum === 5
              ? '提灯头目鱼聚众 · 爆涡抄底大捷！'
              : ('清塘目标：捞起 ' + def.koiQuota + ' 条真活人' + (mut.id !== 'standard' ? (' · ' + mut.name + mut.badge) : ''))))));
    this.bannerTimer = 1.6;

    if (waveNum >= 3 && this.guide && this.guide.enabled) {
      this.guide.enabled = false;
    }

    if (waveNum === 1) {
      var guided = this.guide && this.guide.enabled && this.mutatorId === 'standard';
      for (var i = 0; i < 10; i++) {
        var bx = guided ? randRange(150, 268) : randRange(54, POND_W - 54);
        var by = guided ? randRange(282, 362) : randRange(108, POND_H - 86);
        this.spawnEntity('blue', bx, by);
      }
      if (this.mutatorId === 'pinball') {
        this.spawnEntity('puffer', 120, 240);
        this.spawnEntity('puffer', POND_W - 110, 320);
      } else if (this.mutatorId === 'turbo') {
        this.flood = 46;
      }
      this.spawnEntity('koi', 88, 158);
      this.waveKoiSpawned = 1;
    } else {
      // Gentle wave transition breather: ease carried-over water & pause rise briefly
      var minFloor = this.mutatorId === 'turbo' ? 30 : 0;
      this.flood = Math.max(minFloor, this.flood - (this.mutatorId === 'turbo' ? 10 : 14));
      this.waveGraceTimer = this.mutatorId === 'turbo' ? 1.1 : 1.8;
      for (var pi = 0; pi < this.entities.length; pi++) {
        if (this.entities[pi].alive && this.entities[pi].type === 'puffer' && this.entities[pi].armTimer > 0) {
          this.entities[pi].armTimer = 0;
        }
      }
      if (def.hasBoss) {
        this._spawnBoss();
      } else {
        this._spawnKoiQuietCorner(false);
        this.waveKoiSpawned = 1;
      }
      var burst = def.hasBoss ? 6 : 5;
      for (var b = 0; b < burst; b++) {
        this._spawnEdgeBot(def);
      }
    }

    this.emit('waveStart', { wave: waveNum, name: def.name, hasBoss: !!def.hasBoss });
  };

  CyberPondSim.prototype.hasSlip = function (id) {
    return this.ownedSlips.indexOf(id) !== -1;
  };

  CyberPondSim.prototype.hasResonance = function (id) {
    return this.activeResonances.indexOf(id) !== -1;
  };

  CyberPondSim.prototype.getEssenceLevel = function (id) {
    return (this.essenceLevels && this.essenceLevels[id]) ? this.essenceLevels[id] : 0;
  };

  CyberPondSim.prototype.isRiskBoil = function () {
    return this.mode === 'playing' && this.flood >= 72;
  };

  CyberPondSim.prototype.getRiskBoilMult = function () {
    if (!this.isRiskBoil()) return 1.0;
    return Math.round((1.5 + 0.3 * this.getEssenceLevel('E3')) * 10) / 10;
  };

  CyberPondSim.prototype.getRiskBoilBaseMult = function () {
    return Math.round((1.5 + 0.3 * this.getEssenceLevel('E3')) * 10) / 10;
  };

  CyberPondSim.prototype._awardScore = function (rawPoints, opts) {
    opts = opts || {};
    var riskMult = this.getRiskBoilMult();
    var finishMult = (this.waveFinishTimer > 0 && opts.isSweep) ? 2.0 : 1.0;
    var vortexMult = opts.isVortex ? (1 + 0.25 * this.getEssenceLevel('E1')) : 1.0;
    var mutMult = this.getMutator().bonusMult || 1.0;
    var total = Math.round(rawPoints * riskMult * finishMult * vortexMult * mutMult);
    this.score += total;
    if (this.isRiskBoil()) {
      this.stats.riskBoilScore += total;
    }
    return total;
  };

  CyberPondSim.prototype._triggerWaveFinishClimax = function () {
    if (this.waveFinishTimer >= 0) return;
    this.waveFinishTimer = WAVE_FINISH_CLIMAX_SEC;
    this.waveFinishMax = WAVE_FINISH_CLIMAX_SEC;
    this.spawnRipple(POND_W * 0.5, POND_H * 0.5, 200, 'rgba(255, 214, 82, 0.88)', 3.4);
    this.emit('quotaReached', { wave: this.wave });
  };

  CyberPondSim.prototype.getResonanceDef = function (id) {
    for (var i = 0; i < RESONANCES.length; i++) {
      if (RESONANCES[i].id === id) return RESONANCES[i];
    }
    return null;
  };

  CyberPondSim.prototype._addRecoil = function (dirX, dirY, mag) {
    var len = Math.hypot(dirX, dirY) || 1;
    this.recoilX = clamp(this.recoilX + (dirX / len) * mag, -14, 14);
    this.recoilY = clamp(this.recoilY + (dirY / len) * mag, -14, 14);
  };

  CyberPondSim.prototype.spawnParticle = function (x, y, vx, vy, size, color, life, kind) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.color = color;
        p.life = life;
        p.maxLife = life;
        p.kind = kind || 'dot';
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = randRange(-10, 10);
        return p;
      }
    }
    return null;
  };

  CyberPondSim.prototype.spawnFlyingProp = function (kind, x, y, vx, vy, vz, color) {
    for (var i = 0; i < this.flyingProps.length; i++) {
      var fp = this.flyingProps[i];
      if (!fp.active) {
        fp.active = true;
        fp.kind = kind;
        fp.x = x;
        fp.y = y;
        fp.z = 6;
        fp.vx = vx;
        fp.vy = vy;
        fp.vz = vz;
        fp.rot = Math.random() * Math.PI * 2;
        fp.vrot = randRange(-14, 14);
        fp.life = 1.05;
        fp.maxLife = 1.05;
        fp.color = color || '#d6c178';
        return fp;
      }
    }
    return null;
  };

  CyberPondSim.prototype.spawnRipple = function (x, y, maxR, color, width) {
    for (var i = 0; i < this.ripples.length; i++) {
      var r = this.ripples[i];
      if (!r.active) {
        r.active = true;
        r.x = x;
        r.y = y;
        r.r = 4;
        r.maxR = maxR || 54;
        r.life = 0.65;
        r.maxLife = 0.65;
        r.color = color || 'rgba(247,251,255,0.5)';
        r.width = width || 1.8;
        return r;
      }
    }
    return null;
  };

  CyberPondSim.prototype.spawnFloatingText = function (x, y, text, color, scale, kind) {
    var k = kind || 'text';
    if (k === 'note') {
      for (var d = 0; d < this.floatingTexts.length; d++) {
        if (this.floatingTexts[d].active && this.floatingTexts[d].kind === 'note') {
          this.floatingTexts[d].active = false;
        }
      }
    }
    for (var i = 0; i < this.floatingTexts.length; i++) {
      var ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.kind = k;
        ft.x = k === 'note' ? clamp(x, 48, POND_W - 48) : clamp(x, 66, POND_W - 66);
        ft.y = k === 'note' ? clamp(y, 28, POND_H - 24) : clamp(y, 32, POND_H - 32);
        ft.vy = k === 'note' ? -18 : -34;
        ft.text = text;
        ft.color = color || '#fffdf4';
        ft.life = k === 'note' ? 0.68 : 0.92;
        ft.maxLife = ft.life;
        ft.scale = scale || (k === 'note' ? 0.78 : 1);
        return ft;
      }
    }
    return null;
  };

  CyberPondSim.prototype._inferStampCategory = function (text) {
    if (!text) return 'misc';
    if (text.indexOf('假') !== -1 || text.indexOf('现原形') !== -1) return 'fake';
    if (text.indexOf('连锁') !== -1) return 'chain';
    if (text.indexOf('黄金沸塘') !== -1) return 'fever';
    if (text.indexOf('抄底') !== -1) return 'jackpot';
    if (text.indexOf('清浊双绝') !== -1) return 'dual';
    if (text.indexOf('塘王') !== -1 || text.indexOf('破甲') !== -1 || text.indexOf('音浪') !== -1) return 'boss';
    if (text.indexOf('河豚') !== -1) return 'puffer';
    if (text.indexOf('共振') !== -1 || text.indexOf('精粹') !== -1) return 'pick';
    return 'misc';
  };

  CyberPondSim.prototype.spawnStamp = function (x, y, text, color, category) {
    var cat = category || this._inferStampCategory(text);
    var hasTopBanner = (this.bannerTimer > 0 || this.waveFinishTimer > 0);
    var lanes = hasTopBanner ? [116, 210, 306] : [88, 190, 294];
    var clampedX = clamp(x, 86, POND_W - 86);

    // Same-category dedupe/refresh: update existing lane in-place so repeated climax events never pile!
    for (var ex = 0; ex < this.stamps.length; ex++) {
      var prev = this.stamps[ex];
      if (prev.category === cat) {
        prev.text = text;
        prev.color = color || prev.color;
        prev.x = clampedX;
        prev.y = lanes[clamp(prev.lane, 0, lanes.length - 1)];
        prev.life = 1.05;
        prev.maxLife = 1.05;
        return;
      }
    }

    // Track currently occupied vertical lanes (0 = top, 1 = mid, 2 = lower)
    var used = [false, false, false];
    for (var i = 0; i < this.stamps.length; i++) {
      var ln = this.stamps[i].lane;
      if (ln >= 0 && ln < 3) used[ln] = true;
    }

    // Active Boss vertical position so stamps gently avoid overlapping the Boss center when another lane is open
    var bossY = -999;
    for (var bi = 0; bi < this.entities.length; bi++) {
      if (this.entities[bi].alive && this.entities[bi].type === 'boss') {
        bossY = this.entities[bi].y;
        break;
      }
    }

    var chosenLane = -1;
    var bestCost = 1e9;
    for (var l = 0; l < 3; l++) {
      if (used[l]) continue;
      var cost = Math.abs(lanes[l] - y);
      if (bossY > -500 && Math.abs(lanes[l] - bossY) < 54) {
        cost += 48;
      }
      if (cost < bestCost) {
        bestCost = cost;
        chosenLane = l;
      }
    }

    // If all 3 lanes are busy, evict the stamp with shortest remaining life and claim its lane cleanly!
    if (chosenLane === -1) {
      var oldestIdx = 0;
      for (var oi = 1; oi < this.stamps.length; oi++) {
        if (this.stamps[oi].life < this.stamps[oldestIdx].life) oldestIdx = oi;
      }
      chosenLane = (this.stamps[oldestIdx] && typeof this.stamps[oldestIdx].lane === 'number')
        ? this.stamps[oldestIdx].lane
        : 1;
      this.stamps.splice(oldestIdx, 1);
    }

    // Guard MAX_STAMPS cap strictly
    while (this.stamps.length >= MAX_STAMPS) {
      this.stamps.shift();
    }

    this.stamps.push({
      x: clampedX,
      y: lanes[chosenLane],
      lane: chosenLane,
      category: cat,
      text: text,
      color: color || '#c43726',
      rot: randRange(-0.14, 0.14),
      life: 1.05,
      maxLife: 1.05
    });
  };

  CyberPondSim.prototype.requestSnapshot = function (priority, x, y, caption, kind) {
    if (priority > this.bestHighlightScore) {
      this.bestHighlightScore = priority;
      this.snapshotCaption = caption;
      this.pendingSnapshot = { x: x, y: y, caption: caption, kind: kind || 'moment', delay: 0.03 };
    }
  };

  CyberPondSim.prototype._markPlayerInput = function (newAction) {
    this.lastPlayerInputTime = this.time;
    if (newAction) {
      this.actionSeq++;
      this.activeActionId = this.actionSeq;
      this.actionVortexCounts[this.activeActionId] = 0;
      var minKeep = this.actionSeq - 8;
      for (var k in this.actionVortexCounts) {
        if (Object.prototype.hasOwnProperty.call(this.actionVortexCounts, k) && Number(k) < minKeep) {
          delete this.actionVortexCounts[k];
        }
      }
    }
  };

  CyberPondSim.prototype._isPlayerIdle = function () {
    return this.mode === 'playing' && (this.time - this.lastPlayerInputTime) > PLAYER_IDLE_SEC;
  };

  CyberPondSim.prototype._consumeAutoVortexBudget = function (actionId) {
    if (!actionId || this._isPlayerIdle()) return false;
    var count = this.actionVortexCounts[actionId] || 0;
    if (count >= MAX_AUTO_VORTICES_PER_ACTION) return false;
    this.actionVortexCounts[actionId] = count + 1;
    return true;
  };

  CyberPondSim.prototype.spawnEntity = function (type, x, y, extra) {
    var ang = Math.random() * Math.PI * 2;
    var speed = 48;
    var radius = 9.5;
    var weight = 1.0;

    if (type === 'fat') {
      speed = 34;
      radius = 16;
      weight = 2.8;
    } else if (type === 'influencer') {
      speed = 44;
      radius = 17.5;
      weight = 2.2;
    } else if (type === 'puffer') {
      speed = 46;
      radius = 13.5;
      weight = 1.4;
    } else if (type === 'fake') {
      speed = 50;
      radius = 12.5;
      weight = 1.2;
    } else if (type === 'koi') {
      speed = 58;
      radius = 13;
      weight = 0;
    } else if (type === 'boss') {
      speed = 42;
      radius = 38;
      weight = 4.0;
    }

    var e = {
      id: this.uid++,
      type: type,
      x: x,
      y: y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      angle: ang,
      radius: radius,
      floodWeight: weight,
      phase: Math.random() * Math.PI * 2,
      alive: true,

      // Koi specific
      cleanSolo: true,
      diveTimer: 0,
      shieldTimer: 0,
      sweatPhase: 0,
      isDragonKoi: !!(extra && extra.isDragonKoi),
      koiCoat: (this.koiCoatCursor++) % 5,
      koiSeed: Math.floor(Math.random() * 90000) + 100,
      spine: [],

      // Puffer specific
      armTimer: 0,
      armBaitId: 0,
      pinballTimer: 0,
      sourMode: false,
      puffSquash: 0,
      pinballHits: 0,
      bounceCount: 0,
      maxBounces: 3,
      fromPlayer: false,
      fromAutoResidual: false,
      actionId: 0,
      echoDrops: 0,
      detonationsLeft: 0,

      // Influencer lantern-fish specific
      rallyRadius: 118,
      ralliedBy: 0,

      // Fake koi specific
      fakeState: 'disguised',
      stareTimer: 0,
      targetBaitId: 0,
      mockTimer: 0,
      say: '',
      sayTimer: 0,
      sayCooldown: randRange(1.0, 2.4),

      // Boss specific
      armor: 3,
      maxArmor: 3,
      hitCooldown: 0,
      megaphoneTimer: 2.8,
      telegraphTimer: 0,
      stunTimer: 0,
      hurtFlash: 0,
      vulnerable: false,
      isDisguisedBoss: false,
      disguised: false,
      summonTimer: 0,

      // Vortex pull & swarming state
      swallowBy: 0,
      swallowTimer: 0,
      vortexPull: 0,
      isSwarming: false
    };

    if (type === 'koi') {
      for (var s = 0; s < 11; s++) {
        e.spine.push({ x: x - Math.cos(ang) * s * 4.2, y: y - Math.sin(ang) * s * 4.2 });
      }
    }

    this.entities.push(e);

    // Staggered Wave 2+ Fake Koi debut: wait until wave banner clears, then trigger 0.65s golden spotlight + 1 crisp callout!
    if (type === 'fake' && this.mode === 'playing' && !this.fakeIntroShown) {
      this.fakeIntroShown = true;
      if (this.bannerTimer > 0) {
        this.pendingFakeIntroId = e.id;
      } else {
        this._activateFakeSpotlight(e.id);
      }
    }
    return e;
  };

  CyberPondSim.prototype._activateFakeSpotlight = function (targetId) {
    this.pendingFakeIntroId = 0;
    this.fakeToast.timer = 4.8;
    this.fakeToast.maxTimer = 4.8;
    this.fakeToast.spotlightTimer = 0.65;
    this.fakeToast.spotlightMax = 0.65;
    this.fakeToast.targetId = targetId;
    if (this.guide) {
      this.guide.fakeHintTimer = Math.max(this.guide.fakeHintTimer, 4.8);
    }
  };

  CyberPondSim.prototype._spawnEdgeBot = function (def) {
    var side = Math.floor(Math.random() * 4);
    var x = 18;
    var y = 18;
    if (side === 0) { x = randRange(30, POND_W - 30); y = 14; }
    else if (side === 1) { x = POND_W - 14; y = randRange(30, POND_H - 30); }
    else if (side === 2) { x = randRange(30, POND_W - 30); y = POND_H - 14; }
    else { x = 14; y = randRange(30, POND_H - 30); }

    var r = Math.random();
    var type = 'blue';
    var isPinballMut = this.mutatorId === 'pinball';
    var isBlindboxMut = this.mutatorId === 'blindbox';
    var fakeCh = def.fakeChance + (isBlindboxMut ? 0.12 : 0);
    var fakeCap = isBlindboxMut ? 3 : 2;
    var pufferCh = def.pufferChance + (isPinballMut ? 0.16 : 0);
    var pufferCap = isPinballMut ? 5 : 3;
    var infCh = def.influencerChance || 0;
    var allowFakeNow = isBlindboxMut ? (this.waveTime >= 0.8) : !(this.wave === 2 && this.waveTime < 2.0);

    if (infCh > 0 && r < infCh && this._countType('influencer') < 1) {
      type = 'influencer';
    } else if (allowFakeNow && r < infCh + fakeCh && this._countType('fake') < fakeCap) {
      type = 'fake';
    } else if (r < infCh + fakeCh + pufferCh && this._countType('puffer') < pufferCap) {
      type = 'puffer';
    } else if (r < infCh + fakeCh + pufferCh + def.fatChance && this._countType('fat') < 3) {
      type = 'fat';
    }

    var e = this.spawnEntity(type, x, y);
    var toCx = POND_W * 0.5 - x;
    var toCy = POND_H * 0.5 - y;
    var len = Math.hypot(toCx, toCy) || 1;
    e.vx = (toCx / len) * 56;
    e.vy = (toCy / len) * 56;
    e.angle = Math.atan2(e.vy, e.vx);
    return e;
  };

  CyberPondSim.prototype._spawnKoiQuietCorner = function (isDragon) {
    var bestX = 88;
    var bestY = 158;
    var bestScore = -1;
    // Strictly clear of top HUD, wave banner (y<=78), intro banner (y<=124), bottom seals & all 4 lotus pad centers!
    var spots = [
      { x: 88, y: 158 },
      { x: POND_W - 88, y: 158 },
      { x: 88, y: POND_H - 106 },
      { x: POND_W - 88, y: POND_H - 106 },
      { x: POND_W * 0.5, y: 164 },
      { x: POND_W * 0.5, y: POND_H - 112 },
      { x: 92, y: POND_H * 0.52 },
      { x: POND_W - 92, y: POND_H * 0.52 }
    ];
    for (var i = 0; i < spots.length; i++) {
      var minD2 = 1e9;
      for (var j = 0; j < this.entities.length; j++) {
        var en = this.entities[j];
        if (!en.alive || en.type === 'koi') continue;
        var d2 = distSq(spots[i].x, spots[i].y, en.x, en.y);
        if (d2 < minD2) minD2 = d2;
      }
      if (minD2 > bestScore) {
        bestScore = minD2;
        bestX = spots[i].x;
        bestY = spots[i].y;
      }
    }
    var koi = this.spawnEntity('koi', bestX, bestY, { isDragonKoi: !!isDragon });
    koi.shieldTimer = isDragon ? 4.5 : 1.0;
    this.spawnRipple(bestX, bestY, isDragon ? 72 : 44, 'rgba(255, 209, 71, 0.85)', isDragon ? 3.2 : 2.4);
    return koi;
  };

  CyberPondSim.prototype._spawnBoss = function () {
    var def = this.getWaveDef(this.wave);
    var armorCount = (def && def.bossArmor) ? def.bossArmor : 3;
    var isDisguised = !!(def && def.hasDisguisedBoss);
    var boss = this.spawnEntity('boss', POND_W * 0.5, 146);
    boss.armor = armorCount;
    boss.maxArmor = armorCount;
    boss.hitCooldown = 0;
    boss.megaphoneTimer = isDisguised ? 3.2 : 2.6;
    boss.isDisguisedBoss = isDisguised;
    boss.disguised = isDisguised;
    boss.summonTimer = isDisguised ? 5.2 : 0;
    this.spawnRipple(boss.x, boss.y, 110, isDisguised ? 'rgba(255, 209, 71, 0.85)' : 'rgba(61, 134, 255, 0.75)', 3);
    if (isDisguised) {
      // Summon 2 flanking mini-impostors immediately until disguise is blown!
      var f1 = this.spawnEntity('fake', clamp(boss.x - 74, 42, POND_W - 42), clamp(boss.y + 52, 108, POND_H - 64));
      var f2 = this.spawnEntity('fake', clamp(boss.x + 74, 42, POND_W - 42), clamp(boss.y + 52, 108, POND_H - 64));
      this.spawnRipple(f1.x, f1.y, 44, 'rgba(255, 209, 71, 0.72)', 2.0);
      this.spawnRipple(f2.x, f2.y, 44, 'rgba(255, 209, 71, 0.72)', 2.0);
      this.spawnStamp(POND_W * 0.5, 152, '伪装大塘王！', '#c98617', 'boss');
    } else {
      this.spawnStamp(POND_W * 0.5, 152, '塘王驾到！', '#2056c2', 'boss');
    }
    this.emit('bossArrive', { disguised: isDisguised });
    return boss;
  };

  CyberPondSim.prototype._countType = function (type) {
    var c = 0;
    for (var i = 0; i < this.entities.length; i++) {
      if (this.entities[i].alive && this.entities[i].type === type) c++;
    }
    return c;
  };

  CyberPondSim.prototype._countEchoBaits = function () {
    var c = 0;
    for (var i = 0; i < this.baits.length; i++) {
      if (this.baits[i].alive && this.baits[i].echoGen > 0) c++;
    }
    return c;
  };

  // ==================== UNIFIED INPUT FSM ====================

  CyberPondSim.prototype._computeThumbAim = function (x, y, isTouch, vx, vy) {
    if (!isTouch) return { x: x, y: y };
    var vlen = Math.hypot(vx, vy);
    var ux = vlen > 1e-3 ? vx / vlen : 0;
    var uy = vlen > 1e-3 ? vy / vlen : -1;
    var ox = 0.25 * ux;
    var oy = -0.75 + 0.25 * uy;
    var olen = Math.hypot(ox, oy) || 1;
    return {
      x: clamp(x + (ox / olen) * 28, 6, POND_W - 6),
      y: clamp(y + (oy / olen) * 28, 6, POND_H - 6)
    };
  };

  CyberPondSim.prototype.inputDown = function (x, y, nowMs, isTouch, forceSwipe) {
    if (this.mode !== 'playing') return;
    this._markPlayerInput(true);
    var st = this.inputState;
    st.active = true;
    st.mode = forceSwipe ? 'swiping' : 'pending';
    st.isTouch = !!isTouch;
    st.downX = x;
    st.downY = y;
    st.downTimeMs = nowMs;
    st.currX = x;
    st.currY = y;
    st.velX = 0;
    st.velY = -1;
    st.samples = [{ x: x, y: y, t: nowMs }];
    st.strokeLen = 0;
    st.strokeVortexed = false;
    st.strokeRescued = false;
    st.strokeDualTriggered = false;
    st.strokeClearCd = false;
    st.strokeHitIds = {};
    st.strokeAnchor = null;
    st.lastAimLockKey = '';
    this.aimChain.active = false;
    this.aimChain.targets = [];
    this.aimChain.isDual = false;
    this.aimChain.key = '';

    var aim = this._computeThumbAim(x, y, st.isTouch, 0, -1);
    st.aimX = aim.x;
    st.aimY = aim.y;
    st.strokePoints = [{ x: aim.x, y: aim.y }];

    if (forceSwipe) {
      this.strokeTrail = [{ x: aim.x, y: aim.y }];
      this.strokeFadeTimer = 0.32;
    }
  };

  CyberPondSim.prototype.inputMove = function (x, y, nowMs) {
    if (this.mode !== 'playing') return;
    var st = this.inputState;
    if (!st.active) return;

    var dxStep = x - st.currX;
    var dyStep = y - st.currY;
    st.currX = x;
    st.currY = y;

    st.samples.push({ x: x, y: y, t: nowMs });
    while (st.samples.length > 2 && nowMs - st.samples[0].t > 24) {
      st.samples.shift();
    }

    var oldest = st.samples[0];
    var dtSec = Math.max(0.008, (nowMs - oldest.t) / 1000);
    var rollingDist = Math.hypot(x - oldest.x, y - oldest.y);
    var rollingSpeed = rollingDist / dtSec;

    if (Math.hypot(dxStep, dyStep) > 1.5) {
      st.velX = st.velX * 0.55 + dxStep * 0.45;
      st.velY = st.velY * 0.55 + dyStep * 0.45;
    }

    var aim = this._computeThumbAim(x, y, st.isTouch, st.velX, st.velY);
    st.aimX = aim.x;
    st.aimY = aim.y;

    var totalDist = Math.hypot(x - st.downX, y - st.downY);

    if (st.mode === 'pending') {
      var nearAnyBait = this._findAnyBaitNear(st.downX, st.downY, 56);
      var enterSwipe =
        (nearAnyBait && totalDist >= 14) ||
        totalDist >= 26 ||
        (totalDist >= 12 && rollingSpeed >= 460);

      if (enterSwipe) {
        st.mode = 'swiping';
        var startAim = this._computeThumbAim(st.downX, st.downY, st.isTouch, st.velX, st.velY);
        st.strokePoints = [{ x: startAim.x, y: startAim.y }, { x: aim.x, y: aim.y }];
        st.strokeLen = Math.hypot(aim.x - startAim.x, aim.y - startAim.y);
        this.strokeTrail = [{ x: startAim.x, y: startAim.y }, { x: aim.x, y: aim.y }];
        this.strokeFadeTimer = 0.34;
        if (this.swipeCooldown <= 0) {
          this.emit('swipeStart', { speed: rollingSpeed });
          this._processStrokeSegment(startAim.x, startAim.y, aim.x, aim.y, rollingSpeed);
        }
      }
      if (totalDist >= 8) {
        this._updateAimChain(aim.x, aim.y);
      }
      return;
    }

    if (st.mode === 'swiping') {
      this._markPlayerInput(false);
      var maxLen = this.hasSlip('S6') ? 395 : 290;
      if (st.strokeLen >= maxLen) {
        this._updateAimChain(aim.x, aim.y);
        return;
      }
      var last = st.strokePoints[st.strokePoints.length - 1];
      var segLen = Math.hypot(aim.x - last.x, aim.y - last.y);
      if (segLen < 3) {
        this._updateAimChain(aim.x, aim.y);
        return;
      }

      var nx = aim.x;
      var ny = aim.y;
      if (st.strokeLen + segLen > maxLen) {
        var remain = maxLen - st.strokeLen;
        var ratio = remain / segLen;
        nx = last.x + (aim.x - last.x) * ratio;
        ny = last.y + (aim.y - last.y) * ratio;
        segLen = remain;
      }

      st.strokeLen += segLen;
      st.strokePoints.push({ x: nx, y: ny });
      this.strokeTrail.push({ x: nx, y: ny });
      if (this.strokeTrail.length > 26) this.strokeTrail.shift();
      this.strokeFadeTimer = 0.34;

      // Crisp splashing water droplets flying off the calligraphic blade edge
      if (segLen >= 8) {
        var sAng = Math.atan2(ny - last.y, nx - last.x);
        var perpA = sAng + (Math.random() < 0.5 ? Math.PI * 0.42 : -Math.PI * 0.42);
        var dSpd = randRange(55, 115);
        this.spawnParticle(
          nx,
          ny,
          Math.cos(perpA) * dSpd,
          Math.sin(perpA) * dSpd,
          randRange(1.8, 3.1),
          this.feverTimer > 0 ? '#fff2a6' : '#e6ffff',
          randRange(0.22, 0.34),
          'dot'
        );
      }

      if (this.swipeCooldown <= 0) {
        this._processStrokeSegment(last.x, last.y, nx, ny, rollingSpeed);
      }
      this._updateAimChain(nx, ny);
    }
  };

  CyberPondSim.prototype._updateAimChain = function (aimX, aimY) {
    var st = this.inputState;
    if (this.mode !== 'playing' || !st.active) {
      this.aimChain.active = false;
      this.aimChain.targets = [];
      this.aimChain.isDual = false;
      this.aimChain.key = '';
      return;
    }

    var startPt = (st.strokePoints && st.strokePoints.length > 0) ? st.strokePoints[0] : { x: st.downX, y: st.downY };
    var segStartX = st.strokeAnchor ? st.strokeAnchor.x : startPt.x;
    var segStartY = st.strokeAnchor ? st.strokeAnchor.y : startPt.y;

    var dirX = st.velX;
    var dirY = st.velY;
    var dLen = Math.hypot(dirX, dirY);
    if (dLen < 1.5) {
      dirX = aimX - startPt.x;
      dirY = aimY - startPt.y;
      dLen = Math.hypot(dirX, dirY);
    }
    if (dLen < 4) {
      this.aimChain.active = false;
      this.aimChain.targets = [];
      this.aimChain.isDual = false;
      this.aimChain.key = '';
      return;
    }
    var ux = dirX / dLen;
    var uy = dirY / dLen;
    var maxLen = this.hasSlip('S6') ? 395 : 290;
    var projLen = clamp(maxLen - st.strokeLen + 96, 130, 260);
    var rayEndX = clamp(aimX + ux * projLen, 10, POND_W - 10);
    var rayEndY = clamp(aimY + uy * projLen, 10, POND_H - 10);

    var matched = [];
    var seenIds = {};
    if (st.strokeAnchor) {
      matched.push({
        kind: st.strokeAnchor.kind,
        id: st.strokeAnchor.id,
        x: st.strokeAnchor.x,
        y: st.strokeAnchor.y,
        t: -1000
      });
      seenIds[st.strokeAnchor.id] = true;
    }

    var baitSnap2 = 48 * 48;
    for (var bi = 0; bi < this.baits.length; bi++) {
      var b = this.baits[bi];
      if (!b.alive || !(b.boiling || b.orbitCount >= 5)) continue;
      var bid = 'b' + b.id;
      if (seenIds[bid]) continue;
      var bd2 = Math.min(
        segPointDistSq(segStartX, segStartY, aimX, aimY, b.x, b.y),
        segPointDistSq(aimX, aimY, rayEndX, rayEndY, b.x, b.y)
      );
      if (bd2 <= baitSnap2) {
        var projT = (b.x - segStartX) * ux + (b.y - segStartY) * uy;
        if (projT >= -36) {
          seenIds[bid] = true;
          matched.push({ kind: 'bait', id: bid, x: b.x, y: b.y, t: projT });
        }
      }
    }

    var koiSnap = (this.hasResonance('R_S1_S6') ? 54 : 46);
    var koiSnap2 = koiSnap * koiSnap;
    for (var ki = 0; ki < this.entities.length; ki++) {
      var k = this.entities[ki];
      if (!k.alive || k.type !== 'koi' || k.diveTimer > 0) continue;
      if (!(k.cleanSolo || k.shieldTimer > 0)) continue;
      var kid = 'k' + k.id;
      if (seenIds[kid]) continue;
      var kd2 = Math.min(
        segPointDistSq(segStartX, segStartY, aimX, aimY, k.x, k.y),
        segPointDistSq(aimX, aimY, rayEndX, rayEndY, k.x, k.y)
      );
      if (kd2 <= koiSnap2) {
        var kProjT = (k.x - segStartX) * ux + (k.y - segStartY) * uy;
        if (kProjT >= -36) {
          seenIds[kid] = true;
          matched.push({ kind: 'koi', id: kid, x: k.x, y: k.y, t: kProjT });
        }
      }
    }

    if (matched.length >= 2) {
      matched.sort(function (a, b2) { return a.t - b2.t; });
      var list = matched.slice(0, 4);
      var hasBait = false;
      var hasKoi = false;
      var idArr = [];
      for (var m = 0; m < list.length; m++) {
        if (list[m].kind === 'bait') hasBait = true;
        if (list[m].kind === 'koi') hasKoi = true;
        idArr.push(list[m].id);
      }
      idArr.sort();
      var key = idArr.join('|');
      this.aimChain.active = true;
      this.aimChain.targets = list;
      this.aimChain.isDual = hasBait && hasKoi;
      this.aimChain.key = key;
      if (key !== st.lastAimLockKey) {
        st.lastAimLockKey = key;
        this.emit('aimLock', { count: list.length, isDual: this.aimChain.isDual, key: key });
      }
    } else {
      this.aimChain.active = false;
      this.aimChain.targets = [];
      this.aimChain.isDual = false;
      this.aimChain.key = '';
    }
  };

  CyberPondSim.prototype.inputUp = function (x, y, nowMs) {
    var st = this.inputState;
    if (!st.active) return;
    st.active = false;

    if (this.mode !== 'playing') {
      st.mode = 'idle';
      return;
    }

    this._markPlayerInput(false);

    if (st.mode === 'pending') {
      var dur = nowMs - st.downTimeMs;
      if (dur >= 320) {
        this.spawnRipple(clamp(x, 20, POND_W - 20), clamp(y, 20, POND_H - 20), 28, 'rgba(247,251,255,0.4)', 1.2);
      } else {
        this._executeTapAt(x, y);
      }
    } else if (st.mode === 'swiping') {
      var strokeHadEffect = !!(st.strokeVortexed || st.strokeRescued || Object.keys(st.strokeHitIds).length > 0);
      if (!strokeHadEffect) {
        if (this.time - this.lastBlankSwipeTime < 1.15 && !this._isTutorialWaterFrozen()) {
          this.flood = Math.min(100, this.flood + 3.2);
          this.scoopStallTimer = Math.max(this.scoopStallTimer, 0.45);
          this.spawnFloatingText(clamp(x, 32, POND_W - 32), clamp(y, 40, POND_H - 40), '空划搅浑！先撒米再划窝', '#e04a24', 0.92);
        }
        this.lastBlankSwipeTime = this.time;
      }
      if (this.swipeCooldown <= 0) {
        if (st.strokeClearCd) {
          this.swipeCooldown = 0;
        } else {
          this.swipeCooldown = this.feverTimer > 0 ? 0.08 : 0.35;
        }
      }
    }
    st.mode = 'idle';
    st.strokeAnchor = null;
    st.lastAimLockKey = '';
    this.aimChain.active = false;
    this.aimChain.targets = [];
    this.aimChain.isDual = false;
    this.aimChain.key = '';
  };

  CyberPondSim.prototype.inputCancel = function () {
    this.inputState.active = false;
    this.inputState.mode = 'idle';
    this.inputState.strokeAnchor = null;
    this.inputState.lastAimLockKey = '';
    this.aimChain.active = false;
    this.aimChain.targets = [];
    this.aimChain.isDual = false;
    this.aimChain.key = '';
  };

  CyberPondSim.prototype.triggerKeyboardTap = function () {
    if (this.mode !== 'playing') return;
    this._markPlayerInput(true);
    this.cursor.visible = true;
    this._executeTapAt(this.cursor.x, this.cursor.y);
  };

  CyberPondSim.prototype.triggerKeyboardSwipe = function () {
    if (this.mode !== 'playing') return;
    this._markPlayerInput(true);
    this.cursor.visible = true;
    if (this.swipeCooldown > 0) return;

    var len = this.hasSlip('S6') ? 215 : 165;
    var dx = this.cursor.dirX;
    var dy = this.cursor.dirY;
    var dlen = Math.hypot(dx, dy) || 1;
    dx /= dlen;
    dy /= dlen;

    var ax = clamp(this.cursor.x - dx * len * 0.48, 12, POND_W - 12);
    var ay = clamp(this.cursor.y - dy * len * 0.48, 12, POND_H - 12);
    var bx = clamp(this.cursor.x + dx * len * 0.52, 12, POND_W - 12);
    var by = clamp(this.cursor.y + dy * len * 0.52, 12, POND_H - 12);

    var st = this.inputState;
    st.strokeVortexed = false;
    st.strokeRescued = false;
    st.strokeDualTriggered = false;
    st.strokeClearCd = false;
    st.strokeHitIds = {};
    st.strokeAnchor = null;
    st.lastAimLockKey = '';
    this.aimChain.active = false;
    this.aimChain.targets = [];
    this.aimChain.isDual = false;
    this.aimChain.key = '';
    st.velX = dx * 650;
    st.velY = dy * 650;

    this.strokeTrail = [];
    for (var i = 0; i <= 6; i++) {
      var t = i / 6;
      var perp = Math.sin(t * Math.PI) * 14;
      this.strokeTrail.push({
        x: ax + (bx - ax) * t - dy * perp,
        y: ay + (by - ay) * t + dx * perp
      });
    }
    this.strokeFadeTimer = 0.36;
    this.emit('swipeStart', { speed: 740 });

    for (var d = 1; d < this.strokeTrail.length; d += 2) {
      var pt = this.strokeTrail[d];
      var dAng = Math.atan2(dy, dx) + (d % 4 === 1 ? 1.1 : -1.1);
      var dSpd = randRange(58, 118);
      this.spawnParticle(
        pt.x,
        pt.y,
        Math.cos(dAng) * dSpd,
        Math.sin(dAng) * dSpd,
        randRange(2.0, 3.3),
        this.feverTimer > 0 ? '#fff2a6' : '#e6ffff',
        randRange(0.24, 0.36),
        'dot'
      );
    }

    for (var s = 0; s < this.strokeTrail.length - 1; s++) {
      this._processStrokeSegment(
        this.strokeTrail[s].x,
        this.strokeTrail[s].y,
        this.strokeTrail[s + 1].x,
        this.strokeTrail[s + 1].y,
        740
      );
    }

    this.swipeCooldown = st.strokeClearCd ? 0 : (this.feverTimer > 0 ? 0.08 : 0.35);
  };

  CyberPondSim.prototype._findBoilingBaitNear = function (x, y, radius) {
    var r2 = radius * radius;
    var best = null;
    var bestD2 = r2;
    for (var i = 0; i < this.baits.length; i++) {
      var b = this.baits[i];
      if (!b.alive) continue;
      if (b.boiling || b.orbitCount >= 5) {
        var d2 = distSq(x, y, b.x, b.y);
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = b;
        }
      }
    }
    return best;
  };

  CyberPondSim.prototype._findAnyBaitNear = function (x, y, radius) {
    var r2 = radius * radius;
    var best = null;
    var bestD2 = r2;
    for (var i = 0; i < this.baits.length; i++) {
      var b = this.baits[i];
      if (!b.alive) continue;
      var d2 = distSq(x, y, b.x, b.y);
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = b;
      }
    }
    return best;
  };

  CyberPondSim.prototype._isTutorialWaterFrozen = function () {
    return this.mode === 'playing' && this.wave === 1 && this.waveTime < 12 && this.mutatorId === 'standard' && !!(this.guide && this.guide.enabled);
  };

  CyberPondSim.prototype._checkGuideComplete = function () {
    if (this.guide && this.guide.enabled && this.guide.baited && this.guide.vortexed && this.guide.rescued) {
      this.guide.enabled = false;
      this.tutorialDone = true;
      this.guideGraceTimer = 2.5;
      this.emit('guideComplete', {});
    }
  };

  CyberPondSim.prototype._koiDistSq = function (koi, x, y) {
    var d2 = distSq(x, y, koi.x, koi.y);
    if (koi.spine && koi.spine.length >= 3) {
      var midD2 = distSq(x, y, koi.spine[2].x, koi.spine[2].y);
      if (midD2 < d2) d2 = midD2;
    }
    return d2;
  };

  // Strict Koi magnet (~1.5x hitbox) + near-miss safe-splash zone so taps near a moving Koi NEVER toss rice bait!
  CyberPondSim.prototype._findKoiTapTarget = function (x, y) {
    var bestMagnet = null;
    var bestMagnetD2 = 1e9;
    var bestGuard = null;
    var bestGuardD2 = 1e9;
    var fairyNet = this.hasResonance('R_S1_S6');

    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (!e.alive || e.type !== 'koi' || e.diveTimer > 0) continue;
      var magnetR = (e.isDragonKoi || fairyNet) ? 46 : 38;
      var guardR = e.isDragonKoi ? 64 : 54;
      var d2 = this._koiDistSq(e, x, y);
      if (d2 <= magnetR * magnetR && d2 < bestMagnetD2) {
        bestMagnetD2 = d2;
        bestMagnet = e;
      } else if (d2 <= guardR * guardR && d2 < bestGuardD2) {
        bestGuardD2 = d2;
        bestGuard = e;
      }
    }

    if (bestMagnet) return { koi: bestMagnet, hit: 'magnet', d2: bestMagnetD2 };
    if (bestGuard) return { koi: bestGuard, hit: 'nearMiss', d2: bestGuardD2 };
    return null;
  };

  CyberPondSim.prototype._findDenseBotSwarm = function (x, y, radius, minCount) {
    var r2 = radius * radius;
    var cnt = 0;
    var sx = 0;
    var sy = 0;
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (!e.alive || e.swallowBy) continue;
      if (e.type === 'blue' || e.type === 'fat' || e.type === 'influencer' || (e.type === 'fake' && e.fakeState === 'unmasked')) {
        if (distSq(x, y, e.x, e.y) <= r2) {
          cnt++;
          sx += e.x;
          sy += e.y;
        }
      }
    }
    if (cnt >= minCount) {
      return { count: cnt, cx: sx / cnt, cy: sy / cnt };
    }
    return null;
  };

  CyberPondSim.prototype._findPufferNear = function (x, y, radius) {
    var r2 = radius * radius;
    var best = null;
    var bestD2 = r2;
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (!e.alive || e.type !== 'puffer' || e.pinballTimer > 0) continue;
      var d2 = distSq(x, y, e.x, e.y);
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  };

  CyberPondSim.prototype.classifyTapPreview = function (rawX, rawY) {
    var koiHit = this._findKoiTapTarget(rawX, rawY);
    if (koiHit && koiHit.hit === 'magnet') {
      return (koiHit.koi.cleanSolo || koiHit.koi.shieldTimer > 0) ? 'koi' : 'koi-crowded';
    }
    if (this._findBoilingBaitNear(rawX, rawY, 32)) return 'vortex';
    if (koiHit && koiHit.hit === 'nearMiss') return 'koi-guard';
    if (this._findPufferNear(rawX, rawY, 26)) return 'puffer';
    return 'water';
  };

  CyberPondSim.prototype._findDisguisedFakeNear = function (x, y, radius) {
    var r2 = radius * radius;
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (!e.alive || e.type !== 'fake') continue;
      if (e.fakeState === 'disguised' || e.fakeState === 'staring') {
        if (distSq(x, y, e.x, e.y) <= r2) return e;
      }
    }
    return null;
  };

  CyberPondSim.prototype._applyRapidSpamPenalty = function (x, y, reason) {
    if (this._isTutorialWaterFrozen()) return;
    this.flood = Math.min(100, this.flood + 3.8);
    this.scoopStallTimer = Math.max(this.scoopStallTimer, 0.55);
    this.combo = 0;
    this.ladleShake = 0.34;
    this.spawnRipple(x, y, 30, 'rgba(224, 74, 36, 0.72)', 2.0);
    this.spawnFloatingText(x, Math.max(36, y - 16), reason || '手抖惊塘！+3.8%水位', '#e04a24', 0.92);
  };

  CyberPondSim.prototype._executeTapAt = function (rawX, rawY) {
    var x = clamp(rawX, BAIT_MARGIN, POND_W - BAIT_MARGIN);
    var y = clamp(rawY, BAIT_MARGIN, POND_H - BAIT_MARGIN);

    // 高频盲点追踪（正常 1-2 秒策略落子完全不受影响；每秒 3-4 次乱点触发惊塘浊水与回填停滞）
    if (this.time <= this.spamWindowUntil) {
      this.spamTapCount++;
    } else {
      this.spamTapCount = 1;
    }
    this.spamWindowUntil = this.time + 0.72;

    // Priority 1a: Tap on disguised Fake Koi => misscoop penalty! (Must toss bait nearby to expose!)
    var fakeHit = this._findDisguisedFakeNear(rawX, rawY, 28);
    if (fakeHit) {
      this.combo = 0;
      this.flood = Math.min(100, this.flood + 7);
      this.scoopStallTimer = Math.max(this.scoopStallTimer, 0.5);
      fakeHit.fakeState = 'mocking';
      fakeHit.mockTimer = 1.65;
      fakeHit.say = pickOne(AI_BOT_AUTOREPLY);
      fakeHit.sayTimer = 1.8;
      fakeHit.vx = (fakeHit.x < POND_W * 0.5 ? 1 : -1) * 135;
      fakeHit.vy = -85;
      this.shakeTimer = 0.2;
      this.shakeMag = 4;
      this.spawnFloatingText(fakeHit.x, fakeHit.y - 18, '误捞假货！+7%水位', '#e04a24', 1.05);
      this.emit('fakeMisscoop', { reply: fakeHit.say });
      return;
    }

    // Priority 1b: Real Koi
    var koiHit = this._findKoiTapTarget(rawX, rawY);
    if (koiHit && koiHit.hit === 'magnet') {
      var targetKoi = koiHit.koi;
      if (targetKoi.cleanSolo || targetKoi.shieldTimer > 0) {
        if (koiHit.d2 > 14 * 14) {
          this.spawnRipple(clamp(rawX, 16, POND_W - 16), clamp(rawY, 16, POND_H - 16), 34, 'rgba(255, 218, 92, 0.78)', 2.0);
        }
        this.spamTapCount = 0;
        this._rescueKoi(targetKoi);
        return;
      }
      // Crowded Koi: startles & dives away with water anxiety penalty — must lure bots away with bait first!
      targetKoi.diveTimer = 2.0;
      targetKoi.vx = (targetKoi.x < POND_W * 0.5 ? 1 : -1) * 90;
      targetKoi.vy = -70;
      this.stats.koiStartles++;
      if (!this._isTutorialWaterFrozen()) {
        this.flood = Math.min(100, this.flood + 3.5);
      }
      this.spawnFloatingText(targetKoi.x, targetKoi.y - 22, '蓝鱼太挤吓跑了！先远处打窝', '#ff8e52', 0.96);
      this.spawnRipple(targetKoi.x, targetKoi.y, 38, 'rgba(255, 130, 72, 0.75)', 1.9);
      this.emit('koiStartle', {});
      return;
    }

    // Priority 2a: Tap strictly on already-boiling bait center => detonate vortex
    var boiling = this._findBoilingBaitNear(rawX, rawY, 32);
    if (boiling) {
      this.spamTapCount = 0;
      this._detonateBait(boiling, 1, 0, -1, false, {
        fromPlayer: true,
        dominoDepth: 0,
        actionId: this.activeActionId
      });
      return;
    }

    // Priority 2b: Tap directly on a Puffer => angers puffer (must SWIPE to launch puffer pinball!)
    var puffer = this._findPufferNear(rawX, rawY, 26);
    if (puffer) {
      this.combo = 0;
      if (!this._isTutorialWaterFrozen()) {
        this.flood = Math.min(100, this.flood + 5);
      }
      this.shakeTimer = 0.16;
      this.shakeMag = 3.5;
      this.spawnRipple(puffer.x, puffer.y, 44, 'rgba(224, 74, 36, 0.78)', 2.2);
      this.spawnFloatingText(puffer.x, puffer.y - 20, '别戳河豚！划水弹飞它 +5%水位', '#e04a24', 0.96);
      return;
    }

    // Priority 2c (Near-miss Koi safety zone): gentle splash unless spamming
    if (koiHit && koiHit.hit === 'nearMiss') {
      var sx = clamp(rawX, 18, POND_W - 18);
      var sy = clamp(rawY, 18, POND_H - 18);
      if (this.spamTapCount >= 3) {
        this._applyRapidSpamPenalty(sx, sy, '盲点惊鱼！+3.8%水位');
        return;
      }
      this.spawnRipple(sx, sy, 32, 'rgba(210, 248, 255, 0.78)', 2.0);
      for (var sp = 0; sp < 5; sp++) {
        var sa = (sp / 5) * Math.PI * 2 + Math.random() * 0.4;
        this.spawnParticle(sx, sy, Math.cos(sa) * randRange(24, 52), Math.sin(sa) * randRange(24, 52), 2.1, '#e6ffff', 0.28, 'dot');
      }
      this.spawnFloatingText(sx, sy - 14, '抄偏了 · 未耗米', '#d8f8ff', 0.78, 'note');
      return;
    }

    // Priority 3a: Tap on existing un-swarmed Lv.1 bait => upgrade to Lv.2 满汉大窝
    for (var i = 0; i < this.baits.length; i++) {
      var b = this.baits[i];
      if (b.alive && b.level === 1 && !b.boiling && b.orbitCount < 4 && distSq(rawX, rawY, b.x, b.y) <= 36 * 36) {
        if (this.scoops < 1) {
          this._applyRapidSpamPenalty(x, y, '空勺瞎戳！+3.8%水位');
          this.emit('ladleEmpty', {});
          return;
        }
        this.scoops--;
        b.level = 2;
        var upR = this.hasSlip('S1') ? 190 * 1.4 : 190;
        b.radius = upR * (1 + 0.20 * this.getEssenceLevel('E2'));
        b.life = 4.8 + 0.8 * this.getEssenceLevel('E2');
        b.maxLife = b.life;
        if (this.guide && this.guide.enabled) this.guide.baited = true;
        this.spawnRipple(b.x, b.y, 74, 'rgba(255, 214, 102, 0.85)', 2.8);
        this.spawnFloatingText(b.x, b.y - 14, '满汉大窝！', '#ffd147', 1.05);
        this.emit('baitDrop', { level: 2 });
        return;
      }
    }

    // Priority 3b: Drop fresh bait intentionally in open distant water (far from Real Koi!)
    if (this.scoops < 1) {
      this._applyRapidSpamPenalty(x, y, '空勺狂点惊塘！+3.8%水位');
      this.emit('ladleEmpty', {});
      return;
    }
    if (this.spamTapCount >= 3) {
      this._applyRapidSpamPenalty(x, y, '下勺太急搅浑水！先划窝清鱼');
      return;
    }

    this.scoops--;
    var isGold = this.feverTimer > 0;
    this._createBait(x, y, isGold ? 2 : 1, 0, isGold, 0, false, this.activeActionId);
    if (this.guide && this.guide.enabled) this.guide.baited = true;
    this.emit('baitDrop', { level: isGold ? 2 : 1, gold: isGold });
  };

  CyberPondSim.prototype._createBait = function (x, y, level, echoGen, isGold, pufferImmune, isAutoResidual, actionId) {
    var baseR = level >= 2 ? 190 : 135;
    if (this.hasSlip('S1')) baseR *= 1.4;
    baseR *= (1 + 0.20 * this.getEssenceLevel('E2'));
    var baseLife = level >= 2 ? 4.8 : 4.2;
    if (echoGen > 0) baseLife += 1.2 * this.getEssenceLevel('E2');
    var bait = {
      id: this.uid++,
      x: clamp(x, BAIT_MARGIN, POND_W - BAIT_MARGIN),
      y: clamp(y, BAIT_MARGIN, POND_H - BAIT_MARGIN),
      level: level,
      radius: baseR,
      life: baseLife,
      maxLife: baseLife,
      age: 0,
      orbitCount: 0,
      boiling: false,
      echoGen: echoGen || 0,
      isAutoResidual: !!(isAutoResidual || (echoGen > 0)),
      actionId: actionId || 0,
      isGold: !!isGold,
      pufferImmuneTimer: pufferImmune || 0,
      bubbleTimer: 0.4,
      bubbleSeq: 0,
      bubbles: [],
      alive: true
    };
    this.baits.push(bait);
    this.spawnRipple(
      bait.x,
      bait.y,
      level >= 2 ? 68 : 48,
      echoGen > 0 ? 'rgba(92, 236, 224, 0.85)' : (isGold ? 'rgba(255,214,102,0.8)' : 'rgba(255,253,244,0.75)'),
      2.2
    );
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      this.spawnParticle(bait.x, bait.y, Math.cos(a) * randRange(24, 58), Math.sin(a) * randRange(24, 58), 2.5, '#fffdf4', 0.35, 'grain');
    }
    return bait;
  };

  CyberPondSim.prototype._processStrokeSegment = function (ax, ay, bx, by, speed) {
    var st = this.inputState;
    var segDx = bx - ax;
    var segDy = by - ay;
    var segLen = Math.hypot(segDx, segDy) || 1;
    var dirX = segDx / segLen;
    var dirY = segDy / segLen;

    // 1. Check baits hit by swipe — crisp instant detonation on ANY live bait touched by a deliberate swipe!
    for (var i = 0; i < this.baits.length; i++) {
      var b = this.baits[i];
      if (!b.alive) continue;
      if (b.echoGen > 0 && b.age < 0.12) continue;
      if (segPointDistSq(ax, ay, bx, by, b.x, b.y) <= 42 * 42) {
        var initTier = (b.echoGen > 0 && this.hasResonance('R_S2_S5')) ? 2 : 1;
        if (!st.strokeAnchor) {
          st.strokeAnchor = { kind: 'bait', id: 'b' + b.id, x: b.x, y: b.y };
        }
        this._detonateBait(b, initTier, dirX, dirY, true, {
          fromPlayer: true,
          dominoDepth: 0,
          actionId: this.activeActionId
        });
        st.strokeVortexed = true;
        this._checkDualClear(b.x, b.y);
      }
    }

    // 2. Check entities hit by swipe (generous magnet hitbox for Koi head & body)
    var koiPickupPad = this.hasResonance('R_S1_S6') ? 44 : 34;
    for (var j = 0; j < this.entities.length; j++) {
      var e = this.entities[j];
      if (!e.alive || e.swallowBy) continue;
      if (st.strokeHitIds[e.id]) continue;

      if (e.type === 'koi') {
        if (e.diveTimer > 0) continue;
        var koiSegD2 = segPointDistSq(ax, ay, bx, by, e.x, e.y);
        if (e.spine && e.spine.length >= 3) {
          var midSegD2 = segPointDistSq(ax, ay, bx, by, e.spine[2].x, e.spine[2].y);
          if (midSegD2 < koiSegD2) koiSegD2 = midSegD2;
        }
        if (koiSegD2 <= koiPickupPad * koiPickupPad) {
          st.strokeHitIds[e.id] = true;
          if (e.cleanSolo || e.shieldTimer > 0) {
            if (!st.strokeAnchor) {
              st.strokeAnchor = { kind: 'koi', id: 'k' + e.id, x: e.x, y: e.y };
            }
            this._rescueKoi(e);
            st.strokeRescued = true;
            this._checkDualClear(e.x, e.y);
          } else {
            e.diveTimer = 2.2;
            e.vx = -dirY * 95;
            e.vy = dirX * 95;
            this.stats.koiStartles++;
            this.spawnFloatingText(e.x, e.y - 16, '溜了！', '#ff8e52', 1.0);
            this.spawnRipple(e.x, e.y, 40, 'rgba(255, 130, 72, 0.7)', 2.0);
            this.emit('koiStartle', {});
          }
        }
      } else if (e.type === 'fake' && (e.fakeState === 'disguised' || e.fakeState === 'staring')) {
        if (segPointDistSq(ax, ay, bx, by, e.x, e.y) <= 24 * 24) {
          st.strokeHitIds[e.id] = true;
          this.combo = 0;
          this.flood = Math.min(100, this.flood + 6);
          e.fakeState = 'mocking';
          e.mockTimer = 1.4;
          e.vx = dirX * 140;
          e.vy = dirY * 140;
          this.shakeTimer = 0.2;
          this.shakeMag = 4;
          this.spawnFloatingText(e.x, e.y - 18, '误捞假货！+6%水位', '#e04a24', 1.05);
          this.emit('fakeMisscoop', {});
        }
      } else if (e.type === 'puffer' && e.pinballTimer <= 0) {
        if (segPointDistSq(ax, ay, bx, by, e.x, e.y) <= 26 * 26) {
          st.strokeHitIds[e.id] = true;
          this._launchPufferPinball(e, dirX, dirY, this.hasSlip('S4'), {
            fromPlayer: true,
            fromAutoResidual: false,
            actionId: this.activeActionId
          });
        }
      } else if (e.type === 'boss') {
        if (segPointDistSq(ax, ay, bx, by, e.x, e.y) <= (e.radius + 10) * (e.radius + 10)) {
          st.strokeHitIds[e.id] = true;
          if (e.disguised) {
            this.spawnFloatingText(e.x, e.y - 44, '伪装大塘王！旁丢白米拆穿', '#ffd147', 0.96);
            this.emit('ceramicClang', {});
          } else if (e.armor > 0) {
            this.spawnFloatingText(e.x, e.y - 42, '瓷甲免疫！用涡波轰碎', '#90c8ff', 0.92);
            this._triggerBossArcCue(e);
            this.emit('ceramicClang', {});
            for (var sp = 0; sp < 6; sp++) {
              var ang = Math.random() * Math.PI * 2;
              this.spawnParticle(e.x + Math.cos(ang) * 30, e.y + Math.sin(ang) * 30, Math.cos(ang) * 90, Math.sin(ang) * 90, 2.5, '#f7fbff', 0.3, 'spark');
            }
          }
        }
      }
    }

    // 3. Removed free cluster-vortex bypass so players must actually bait -> swipe vortex to clear bots!
  };

  CyberPondSim.prototype._checkDualClear = function (x, y) {
    var st = this.inputState;
    if (st.strokeVortexed && st.strokeRescued && !st.strokeDualTriggered) {
      st.strokeDualTriggered = true;
      st.strokeClearCd = true;
      this.swipeCooldown = 0;
      this.stats.dualClears++;

      var extraFloodDrop = 10 + (this.hasSlip('S6') ? 12 : 0) + (this.hasResonance('R_S1_S6') ? 6 : 0);
      this.flood = Math.max(0, this.flood - extraFloodDrop);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this._addRecoil(st.velX, st.velY, 6.5);
      this._addFever(24);
      var bonus = this._awardScore(400 * this.multiplier, { isVortex: true });

      if (this.hasResonance('R_S1_S6')) {
        this.scoops = Math.min(MAX_SCOOPS, this.scoops + 1);
        for (var k = 0; k < this.entities.length; k++) {
          var koi = this.entities[k];
          if (koi.alive && koi.type === 'koi') {
            koi.shieldTimer = Math.max(koi.shieldTimer, 2.0);
            koi.diveTimer = 0;
            this.spawnRipple(koi.x, koi.y, 46, 'rgba(255, 224, 118, 0.85)', 2.4);
          }
        }
      }
      if (this.hasSlip('S6') && this.feverTimer > 0) {
        this.feverTimer = Math.min(8.5, this.feverTimer + 1.0);
      }

      this.spawnStamp(x, y, this.hasResonance('R_S1_S6') ? '仙网清浊双绝！' : '清浊双绝！', '#c43726');
      this.spawnFloatingText(x, y - 34, '+' + bonus + ' 冷却清零！', '#ffd147', 1.15);
      this.emit('dualClear', {});
    }
  };

  CyberPondSim.prototype._detonateBait = function (bait, chainTier, dirX, dirY, fromSwipe, opts) {
    if (!bait.alive) return;
    bait.alive = false;
    opts = opts || {};

    var lv = bait.level;
    var effectiveTier = chainTier;
    if (bait.echoGen > 0 && this.hasResonance('R_S2_S5')) {
      lv = 2;
      effectiveTier = Math.max(effectiveTier, 2);
    }

    var blastR = 92;
    if (lv >= 2) blastR *= 1.4;
    if (this.hasSlip('S2') && effectiveTier > 1) {
      blastR *= (1 + 0.25 * (effectiveTier - 1));
    }
    blastR *= (1 + 0.20 * this.getEssenceLevel('E2')) * (1 + 0.10 * this.getEssenceLevel('E1'));

    var fromPlayer = !!opts.fromPlayer;
    var dominoDepth = typeof opts.dominoDepth === 'number' ? opts.dominoDepth : 0;
    var isAutoResidual = !!(bait.isAutoResidual || opts.isAutoResidual);
    var actionId = opts.actionId || bait.actionId || (fromPlayer ? this.activeActionId : 0);

    this._spawnVortex(bait.x, bait.y, blastR, effectiveTier, dirX, dirY, bait.echoGen, bait.isGold || this.feverTimer > 0, {
      fromPlayer: fromPlayer,
      dominoDepth: dominoDepth,
      isAutoResidual: isAutoResidual,
      actionId: actionId
    });
    if (this.guide && this.guide.enabled) {
      this.guide.baited = true;
      this.guide.vortexed = true;
      this._checkGuideComplete();
    }
    if (effectiveTier >= 2 && fromPlayer) {
      this.inputState.strokeClearCd = true;
      this.swipeCooldown = 0;
    }
  };

  CyberPondSim.prototype._spawnVortex = function (x, y, radius, chainTier, dirX, dirY, echoGen, isGold, opts) {
    opts = opts || {};
    var slideMode = this.hasSlip('S3');
    var dur = slideMode ? 1.2 : 0.58;
    var slideSpeed = slideMode ? (this.hasResonance('R_S3_S6') ? 136 : 94) : 0;
    var dominoDepth = typeof opts.dominoDepth === 'number' ? opts.dominoDepth : 0;
    var isAutoResidual = !!(opts.isAutoResidual || (echoGen > 0));
    var fromPlayer = !!opts.fromPlayer;
    var actionId = opts.actionId || 0;

    var v = {
      id: this.uid++,
      x: x,
      y: y,
      vx: dirX * slideSpeed,
      vy: dirY * slideSpeed,
      radius: radius,
      chainTier: chainTier,
      dominoDepth: dominoDepth,
      isAutoResidual: isAutoResidual,
      fromPlayer: fromPlayer,
      actionId: actionId,
      life: dur,
      maxLife: dur,
      rot: 0,
      swallowCount: 0,
      echoGen: echoGen || 0,
      isGold: !!isGold,
      refundedScoop: false,
      echoSpawned: false,
      midBladesSpawned: false,
      snappedHighlight: false,
      hasTsunami: this.hasResonance('R_S2_S3'),
      hasCyclone: this.hasResonance('R_S3_S6'),
      alive: true
    };
    this.vortices.push(v);

    if (this.wave === 1 && fromPlayer) {
      this.w1VortexCount++;
    }
    this.stats.maxChain = Math.max(this.stats.maxChain, chainTier);
    this.shakeTimer = Math.max(this.shakeTimer, 0.18 + chainTier * 0.045);
    this.shakeMag = Math.max(this.shakeMag, 4.8 + chainTier * 2.4);
    this._addRecoil(dirX, dirY, 4.2 + chainTier * 2.2);

    if (chainTier >= 2) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.spawnStamp(x, y - 16, chainTier + '阶连锁大涡！', '#2056c2');
    }

    // Crisp splash foam crown bursting out from vortex ignition
    var crestCount = 8 + chainTier * 4;
    for (var fc = 0; fc < crestCount; fc++) {
      var fa = (fc / crestCount) * Math.PI * 2 + randRange(-0.15, 0.15);
      var fspd = randRange(70, 140 + chainTier * 30);
      this.spawnParticle(
        x + Math.cos(fa) * 14,
        y + Math.sin(fa) * 14,
        Math.cos(fa) * fspd,
        Math.sin(fa) * fspd,
        randRange(2.2, 4.2),
        isGold ? '#fff09a' : '#e6ffff',
        randRange(0.28, 0.48),
        'dot'
      );
    }

    this.spawnRipple(x, y, radius * 1.38, isGold ? 'rgba(255, 209, 71, 0.90)' : 'rgba(130, 245, 248, 0.90)', 3.6);
    this.emit('vortexBoom', { chainTier: chainTier, isGold: isGold, radius: radius });

    // Immediate Boss Sonic Spam Ring counter-shatter check at vortex detonation!
    this._checkSonicRingsAgainstCircle(x, y, radius * 1.05, 'vortex');

    // Expanding shockwave ring (with 1 bluestone wall elastic bounce)
    var swMaxR = this.hasSlip('S2') ? Math.max(220, radius * 1.95) : radius * 1.55;
    this.shockwaves.push({
      x: x,
      y: y,
      r: 16,
      maxR: swMaxR,
      speed: 370,
      chainTier: chainTier,
      dominoDepth: dominoDepth,
      isAutoResidual: isAutoResidual,
      fromPlayer: fromPlayer,
      actionId: actionId,
      isGold: !!isGold,
      isLimeWave: false,
      bounced: false,
      hitBossIds: {},
      hitPufferIds: {},
      alive: true
    });

    // S2 Domino Water Blades (3 wall-bouncing blades!)
    if (this.hasSlip('S2')) {
      this._spawnDominoBlades(x, y, chainTier, isGold, 3, {
        dominoDepth: dominoDepth,
        isAutoResidual: isAutoResidual,
        fromPlayer: fromPlayer,
        actionId: actionId
      });
    }
  };

  CyberPondSim.prototype._spawnDominoBlades = function (x, y, chainTier, isGold, count, opts) {
    opts = opts || {};
    var baseAng = Math.random() * Math.PI * 2;
    for (var i = 0; i < count; i++) {
      var a = baseAng + (i / count) * Math.PI * 2;
      this.waterBlades.push({
        x: x,
        y: y,
        vx: Math.cos(a) * 340,
        vy: Math.sin(a) * 340,
        bouncesLeft: 1,
        pierceLeft: 5,
        hitIds: {},
        life: 0.96,
        chainTier: chainTier,
        dominoDepth: typeof opts.dominoDepth === 'number' ? opts.dominoDepth : 0,
        isAutoResidual: !!opts.isAutoResidual,
        fromPlayer: !!opts.fromPlayer,
        actionId: opts.actionId || 0,
        isGold: !!isGold,
        isTsunami: this.hasResonance('R_S2_S3'),
        alive: true
      });
    }
  };

  CyberPondSim.prototype._rescueKoi = function (koi) {
    koi.alive = false;
    this.stats.koiRescued++;
    this.waveKoiRescued++;
    var riskBeforeDrop = this.isRiskBoil();
    var pts = this._awardScore((koi.isDragonKoi ? 2500 : 500) * (this.multiplier + 1));
    this.multiplier += 1;
    var extraDrop = 6 * this.getEssenceLevel('E4');
    this.flood = Math.max(0, this.flood - (18 + extraDrop));
    this.scoops = Math.min(MAX_SCOOPS, this.scoops + 1);
    this._addFever(this.hasResonance('R_S3_S6') ? 34 : 22);

    if (this.hasResonance('R_S3_S6') && this.feverTimer > 0) {
      this.feverTimer = Math.min(8.5, this.feverTimer + 1.2);
    }

    var persona = koi.isDragonKoi
      ? DRAGON_PERSONA
      : (this.personaDeck.length > 0 ? this.personaDeck.pop() : pickOne(HUMAN_PERSONAS));
    this.rescuedPersonas.push(persona);
    this.livePersonaBanner.role = persona[0];
    this.livePersonaBanner.line = persona[1];
    this.livePersonaBanner.isDragon = !!koi.isDragonKoi;
    this.livePersonaBanner.timer = this.livePersonaBanner.maxTimer;

    this.rescuedKoi.push({
      angle: Math.random() * Math.PI * 2,
      orbitR: randRange(12, 34),
      speed: randRange(0.7, 1.35) * (Math.random() < 0.5 ? 1 : -1),
      phase: Math.random() * Math.PI * 2,
      isDragon: !!koi.isDragonKoi,
      koiCoat: koi.koiCoat || 0,
      persona: persona
    });
    this.basketSplashTimer = 0.75;

    this.spawnRipple(koi.x, koi.y, 68, 'rgba(255, 209, 71, 0.92)', 3.0);
    var koiLbl = (koi.isDragonKoi ? '金龙活人！+' : '捞到活人！+') + pts + (riskBeforeDrop ? ' 险沸!' : '');
    this.spawnFloatingText(koi.x, koi.y - 18, koiLbl, '#ffd147', 1.15);
    for (var i = 0; i < 16; i++) {
      var a = (i / 16) * Math.PI * 2;
      this.spawnParticle(koi.x, koi.y, Math.cos(a) * randRange(45, 115), Math.sin(a) * randRange(45, 115), randRange(2.5, 4.8), i % 2 === 0 ? '#ffd147' : '#ff6b1a', 0.65, 'petal');
    }
    this.emit('koiRescue', { multiplier: this.multiplier, isDragon: !!koi.isDragonKoi, totalRescued: this.rescuedKoi.length, persona: persona });

    if (this.guide && this.guide.enabled) {
      this.guide.rescued = true;
      this._checkGuideComplete();
    }

    if (koi.isDragonKoi) {
      this.requestSnapshot(95, koi.x, koi.y, '满月封王 · 喜捞金龙活人！', 'victory');
      this._finishRun('victory');
      return;
    }

    // Immediately launch 1.35s joyful wave-finish climax the moment quota is met (zero minTime dead-air!)
    var def = this.getWaveDef(this.wave);
    if (!def.hasBoss && this.waveKoiRescued >= def.koiQuota) {
      this._triggerWaveFinishClimax();
    } else if (this.endlessMode && def.hasBoss && this._countType('boss') === 0 && this.waveKoiRescued >= 1) {
      this._triggerWaveFinishClimax();
    }
  };

  CyberPondSim.prototype._triggerBossArcCue = function (boss) {
    var bestX = clamp(boss.x + (boss.x < POND_W * 0.5 ? 92 : -92), 54, POND_W - 54);
    var bestY = clamp(boss.y + (boss.y < POND_H * 0.5 ? 84 : -84), 92, POND_H - 64);
    var bestD2 = 1e12;
    for (var i = 0; i < this.vortices.length; i++) {
      var v = this.vortices[i];
      if (!v.alive) continue;
      var d2 = distSq(boss.x, boss.y, v.x, v.y);
      if (d2 < bestD2) { bestD2 = d2; bestX = v.x; bestY = v.y; }
    }
    if (bestD2 === 1e12) {
      for (var j = 0; j < this.baits.length; j++) {
        var b = this.baits[j];
        if (!b.alive) continue;
        var bd2 = distSq(boss.x, boss.y, b.x, b.y);
        if (bd2 < bestD2) { bestD2 = bd2; bestX = b.x; bestY = b.y; }
      }
    }
    this.bossArcCue.timer = this.bossArcCue.maxTimer;
    this.bossArcCue.fromX = boss.x;
    this.bossArcCue.fromY = boss.y;
    this.bossArcCue.toX = bestX;
    this.bossArcCue.toY = bestY;
  };

  CyberPondSim.prototype._launchPufferPinball = function (puffer, dirX, dirY, sourMode, opts) {
    opts = opts || {};
    var len = Math.hypot(dirX, dirY) || 1;
    var idle = this._isPlayerIdle();
    var isCannon = sourMode && this.hasResonance('R_S1_S4');
    var isPerpetual = sourMode && this.hasResonance('R_S4_S5');
    var isPinballMut = this.mutatorId === 'pinball';
    var speed = (isCannon ? 520 : (isPerpetual ? 460 : (sourMode ? 420 : 390))) * (isPinballMut ? 1.15 : 1.0);
    puffer.vx = (dirX / len) * speed;
    puffer.vy = (dirY / len) * speed;
    puffer.armTimer = 0;
    puffer.puffSquash = 1.0;
    // Bounded lifetime & bounce count (base S4: 3 bounces/2.8s, R_S4_S5 2x: 6 bounces/4.2s, Pinball mutator +2 bounces!)
    puffer.pinballTimer = (idle ? 1.4 : (isPerpetual ? 4.2 : (sourMode ? 2.8 : 2.2))) + (isPinballMut && !idle ? 0.8 : 0);
    puffer.maxBounces = (idle ? 2 : (isPerpetual ? 6 : 3)) + (isPinballMut && !idle ? 2 : 0);
    puffer.sourMode = !!sourMode;
    puffer.pinballHits = 0;
    puffer.bounceCount = 0;
    puffer.fromPlayer = !!opts.fromPlayer && !idle;
    puffer.fromAutoResidual = !!opts.fromAutoResidual;
    puffer.actionId = opts.actionId || 0;
    puffer.echoDrops = 0;
    puffer.detonationsLeft = (!idle && !puffer.fromAutoResidual) ? 1 : 0;
    this.spawnFloatingText(
      puffer.x,
      puffer.y - 16,
      isCannon ? '暴论柠檬炮！' : (isPerpetual ? '永动酸弹 >_<' : (sourMode ? '酸到起飞 >_<' : '抽飞河豚！')),
      isCannon ? '#ff5938' : (sourMode ? '#d9f04d' : '#ffae52'),
      1.05
    );
    this.emit('pufferLaunch', { sour: !!sourMode, bounceIdx: 0 });
  };

  CyberPondSim.prototype._exposeFakeKoi = function (fake, bait) {
    fake.fakeState = 'unmasked';
    fake.type = 'blue';
    fake.floodWeight = 1.0;
    fake.radius = 10;
    this.stats.fakesExposed++;
    this._addFever(18);
    var isBlindbox = this.mutatorId === 'blindbox';
    var baseExposePts = isBlindbox ? 640 : 320;
    if (isBlindbox) {
      this.flood = Math.max(0, this.flood - 5);
    }
    var pts = this._awardScore(baseExposePts * this.multiplier);

    this.hitstopTimer = Math.max(this.hitstopTimer, 0.15);
    this.shakeTimer = Math.max(this.shakeTimer, 0.22);
    this.shakeMag = Math.max(this.shakeMag, 5.5);

    this.spawnFlyingProp('mask', fake.x, fake.y, randRange(-95, -45), randRange(-110, -55), 165, '#e2cc7b');
    this.spawnFlyingProp('paperclip', fake.x, fake.y, randRange(50, 105), randRange(-120, -60), 185, '#e8eef5');

    for (var i = 0; i < 18; i++) {
      var a = (i / 18) * Math.PI * 2 + randRange(-0.22, 0.22);
      var spd = randRange(65, 165);
      var col = i % 3 === 0 ? '#f6d56b' : (i % 3 === 1 ? '#e2c46c' : '#fff5cf');
      this.spawnParticle(fake.x, fake.y, Math.cos(a) * spd, Math.sin(a) * spd, randRange(3.2, 5.6), col, randRange(0.58, 0.96), 'foil');
    }

    fake.say = pickOne(AI_BOT_EXPOSE_LINES);
    fake.sayTimer = 1.4;
    this.spawnStamp(fake.x, fake.y - 12, '假的！', '#c43726');
    this.spawnFloatingText(fake.x, fake.y + 20, (isBlindbox ? '盲盒双倍赏！+' : '现原形！+') + pts, '#ffd147', 1.05);

    this.requestSnapshot(100, fake.x, fake.y, '破防实拍 · 「假的！」现原形', 'fake');
    this.emit('fakeExpose', {});

    if (this.fakeToast && this.fakeToast.timer > 0.7) {
      this.fakeToast.timer = 0.7;
      this.fakeToast.spotlightTimer = 0;
    }

    if (bait && bait.alive) {
      bait.orbitCount++;
    }
  };

  CyberPondSim.prototype._exposeDisguisedBoss = function (boss, bait) {
    if (!boss || !boss.alive || !boss.disguised) return false;
    boss.disguised = false;
    boss.summonTimer = 0;
    boss.stunTimer = Math.max(boss.stunTimer, 1.35);
    boss.hurtFlash = 0.55;
    boss.telegraphTimer = 0;
    boss.megaphoneTimer = Math.max(boss.megaphoneTimer, 3.2);

    this.stats.fakesExposed++;
    this._addFever(25);
    this.flood = Math.max(0, this.flood - 10);
    var pts = this._awardScore(1600 * this.multiplier);

    if (boss.armor > 0) {
      boss.armor = Math.max(0, boss.armor - 1);
      boss.hitCooldown = 0.45;
      if (boss.armor <= 0) boss.vulnerable = true;
    }

    this.hitstopTimer = Math.max(this.hitstopTimer, 0.16);
    this.shakeTimer = Math.max(this.shakeTimer, 0.34);
    this.shakeMag = Math.max(this.shakeMag, 8.2);
    this.moonRippleTimer = this.moonRippleMax;
    this.moonRippleX = boss.x;
    this.moonRippleY = boss.y;

    this.spawnFlyingProp('giantMask', boss.x, boss.y, randRange(-115, -55), randRange(-125, -65), 195, '#e8ce76');
    this.spawnFlyingProp('giantPaperclip', boss.x, boss.y, randRange(58, 120), randRange(-130, -68), 215, '#eef5fc');
    for (var s = 0; s < 8; s++) {
      var sa = (s / 8) * Math.PI * 2;
      this.spawnFlyingProp('porcelain', boss.x + Math.cos(sa) * 20, boss.y + Math.sin(sa) * 20, Math.cos(sa) * randRange(70, 145), Math.sin(sa) * randRange(70, 145), randRange(110, 175), s % 2 === 0 ? '#f7fbff' : '#2e72f5');
    }
    for (var i = 0; i < 24; i++) {
      var a = (i / 24) * Math.PI * 2 + randRange(-0.2, 0.2);
      var spd = randRange(75, 185);
      var col = i % 3 === 0 ? '#ffd866' : (i % 3 === 1 ? '#e2c46c' : '#fff7d4');
      this.spawnParticle(boss.x, boss.y, Math.cos(a) * spd, Math.sin(a) * spd, randRange(3.6, 6.2), col, randRange(0.65, 1.05), 'foil');
    }

    this.spawnRipple(boss.x, boss.y, 165, 'rgba(255, 214, 82, 0.94)', 4.2);
    this.spawnStamp(boss.x, boss.y - 18, '大塘王现原形！', '#c43726', 'fake');
    this.spawnFloatingText(boss.x, boss.y + 36, '识破伪装破1甲！+' + pts, '#ffd147', 1.16);
    this.requestSnapshot(105, boss.x, boss.y, '无尽奇观 · 「大塘王现原形！」', 'bossFake');
    this.emit('fakeExpose', { isBoss: true });

    if (bait && bait.alive) {
      bait.orbitCount += 2;
    }
    return true;
  };

  CyberPondSim.prototype._damageBossArmor = function (boss, amount, sourceX, sourceY) {
    if (!boss.alive || boss.armor <= 0 || boss.hitCooldown > 0) return false;
    boss.hitCooldown = 0.45;
    boss.armor = Math.max(0, boss.armor - amount);
    boss.hurtFlash = 0.42;
    boss.stunTimer = Math.max(boss.stunTimer, 0.85);
    // Dramatic 0.22s moonlight ripple hitstop + shuddering lotus-leaf shockwave!
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.22);
    this.moonRippleTimer = this.moonRippleMax;
    this.moonRippleX = boss.x;
    this.moonRippleY = boss.y;
    this.lotusShudderTimer = this.lotusShudderMax;
    this.shakeTimer = Math.max(this.shakeTimer, 0.34);
    this.shakeMag = Math.max(this.shakeMag, 8.6);
    var sx = (typeof sourceX === 'number' && isFinite(sourceX)) ? sourceX : boss.x;
    var sy = (typeof sourceY === 'number' && isFinite(sourceY)) ? sourceY : (boss.y + 40);
    this._addRecoil(boss.x - sx, boss.y - sy, 6.8 + amount * 1.4);

    // Dewdrop sprays shaken loose off all 4 corner lotus pads!
    for (var lc = 0; lc < LOTUS_CORNERS.length; lc++) {
      var pad = LOTUS_CORNERS[lc];
      this.spawnRipple(pad.x, pad.y, 44, 'rgba(218, 246, 255, 0.78)', 2.0);
      for (var dp = 0; dp < 3; dp++) {
        var da = Math.atan2(POND_H * 0.5 - pad.y, POND_W * 0.5 - pad.x) + randRange(-0.9, 0.9);
        this.spawnParticle(pad.x, pad.y, Math.cos(da) * randRange(36, 86), Math.sin(da) * randRange(36, 86), randRange(2.0, 3.2), '#e8fbff', 0.42, 'dot');
      }
    }

    this.spawnRipple(boss.x, boss.y, 148, 'rgba(232, 246, 255, 0.96)', 4.2);
    var shardCount = 12 + 4 * amount;
    for (var i = 0; i < shardCount; i++) {
      var a = Math.random() * Math.PI * 2;
      this.spawnFlyingProp('porcelain', boss.x + Math.cos(a) * 24, boss.y + Math.sin(a) * 24, Math.cos(a) * randRange(75, 160), Math.sin(a) * randRange(75, 160), randRange(120, 195), i % 2 === 0 ? '#f7fbff' : '#2e72f5');
    }
    for (var s = 0; s < 16; s++) {
      var sa = (s / 16) * Math.PI * 2 + randRange(-0.15, 0.15);
      this.spawnParticle(boss.x, boss.y, Math.cos(sa) * randRange(70, 165), Math.sin(sa) * randRange(70, 165), randRange(2.8, 4.8), s % 2 === 0 ? '#f7fbff' : '#65b4ff', 0.55, 'chip');
    }

    this.emit('bossArmorBreak', { remaining: boss.armor });
    var breakPts = this._awardScore(250 * amount * this.multiplier, { isVortex: true });

    if (boss.armor <= 0) {
      boss.vulnerable = true;
      boss.telegraphTimer = 0;
      this.spawnStamp(boss.x, boss.y - 20, '破甲！快吸爆它！', '#c43726');
      this.spawnFloatingText(boss.x, boss.y + 34, '碎甲全破！+' + breakPts, '#ffd147', 1.12);
      this.requestSnapshot(88, boss.x, boss.y, '青花瓷甲全碎 · 塘王破防！', 'boss');
    } else {
      this.spawnFloatingText(boss.x, boss.y - 40, '碎瓷破甲 -' + amount + ' +' + breakPts + '（余' + boss.armor + '层）', '#ffd147', 1.08);
    }
    return true;
  };

  CyberPondSim.prototype._checkSonicRingsAgainstCircle = function (cx, cy, radius, sourceKind) {
    for (var i = this.bossSonicRings.length - 1; i >= 0; i--) {
      var ring = this.bossSonicRings[i];
      if (!ring.alive) continue;
      var d = Math.hypot(cx - ring.x, cy - ring.y);
      // Intersects expanding ring perimeter if circle overlaps band [ring.r - 22, ring.r + 22]
      if (d + radius >= ring.r - 18 && Math.abs(d - ring.r) <= radius + 24) {
        this._shatterBossSonicRing(ring, cx, cy, sourceKind);
      }
    }
  };

  CyberPondSim.prototype._shatterBossSonicRing = function (ring, srcX, srcY, sourceKind) {
    if (!ring.alive) return;
    ring.alive = false;
    this.stats.sonicCounters++;
    var bonus = this._awardScore(600 * this.multiplier, { isVortex: true });
    this.flood = Math.max(0, this.flood - 8);
    this._addFever(22);

    this.spawnRipple(ring.x, ring.y, ring.r + 42, 'rgba(255, 224, 118, 0.92)', 3.6);
    for (var p = 0; p < 18; p++) {
      var a = (p / 18) * Math.PI * 2;
      var px = ring.x + Math.cos(a) * ring.r;
      var py = ring.y + Math.sin(a) * ring.r;
      this.spawnParticle(px, py, Math.cos(a) * randRange(50, 130), Math.sin(a) * randRange(50, 130), randRange(2.8, 4.6), p % 2 === 0 ? '#ffd147' : '#8bf3ff', 0.55, 'chip');
    }

    this.spawnStamp(srcX, srcY - 12, '震碎音浪！', '#c43726');
    this.spawnFloatingText(srcX, srcY + 18, '反制破甲！+' + bonus, '#ffd147', 1.12);
    this._addRecoil(ring.x - srcX, ring.y - srcY, 5.2);
    this.emit('bossSonicShatter', { source: sourceKind });
    this.requestSnapshot(92, ring.x, ring.y, '反杀扩音鲸 · 涡波震碎声浪！', 'boss');

    // Counter-stagger Boss and break 1 armor layer (strictly honoring 0.45s hitCooldown!)
    for (var i = 0; i < this.entities.length; i++) {
      var b = this.entities[i];
      if (b.alive && b.type === 'boss') {
        b.stunTimer = Math.max(b.stunTimer, 1.25);
        b.telegraphTimer = 0;
        b.megaphoneTimer = Math.max(b.megaphoneTimer, 3.6);
        this._damageBossArmor(b, 1, srcX, srcY);
        break;
      }
    }
  };

  CyberPondSim.prototype._addFever = function (amount) {
    if (this.feverTimer > 0) return;
    var mult = this.flood >= 72 ? (1.5 + 0.25 * this.getEssenceLevel('E3')) : 1.0;
    this.fever = Math.min(100, this.fever + amount * mult);
    if (this.fever >= 100) {
      this.fever = 100;
      this.feverTimer = 6.0;
      this.swipeCooldown = 0;
      this.scoops = MAX_SCOOPS;
      this.scoopTimer = 0;
      this.spawnStamp(POND_W * 0.5, POND_H * 0.42, '黄金沸塘！', '#c98617');
      this.spawnRipple(POND_W * 0.5, POND_H * 0.5, 220, 'rgba(255, 209, 71, 0.8)', 4);
      this.emit('feverStart', {});
    }
  };

  // ==================== BAMBOO SLIP PICK LOGIC ====================

  CyberPondSim.prototype._generateSlipPickOptions = function (modeKind, excludeIds) {
    this.pendingPickOptions = [];
    var excludeMap = {};
    if (excludeIds && excludeIds.length) {
      for (var ei0 = 0; ei0 < excludeIds.length; ei0++) {
        excludeMap[excludeIds[ei0]] = true;
      }
    }

    var unowned = [];
    var keys = Object.keys(SLIPS);
    for (var i = 0; i < keys.length; i++) {
      if (!this.hasSlip(keys[i])) unowned.push(keys[i]);
    }
    this.currentPickAllOwned = unowned.length === 0;

    function shuffleArr(arr) {
      for (var s = arr.length - 1; s > 0; s--) {
        var r = Math.floor(Math.random() * (s + 1));
        var tmp = arr[s];
        arr[s] = arr[r];
        arr[r] = tmp;
      }
    }

    var freshUnowned = [];
    var repeatUnowned = [];
    for (var f = 0; f < unowned.length; f++) {
      if (excludeMap[unowned[f]]) repeatUnowned.push(unowned[f]);
      else freshUnowned.push(unowned[f]);
    }
    shuffleArr(freshUnowned);
    shuffleArr(repeatUnowned);

    var picks = [];
    if (this.ownedSlips.length >= 1 && unowned.length > 0) {
      var freshRes = [];
      var allRes = [];
      for (var u = 0; u < unowned.length; u++) {
        var res = this._findResonanceForSlip(unowned[u]);
        if (res) {
          allRes.push(unowned[u]);
          if (!excludeMap[unowned[u]]) freshRes.push(unowned[u]);
        }
      }
      // Guarantee at least 1 unowned resonance-completing card (especially on W5 「决战竹签 · 三选一」!)
      var resPool = freshRes.length > 0 ? freshRes : allRes;
      if (resPool.length > 0) {
        var chosenRes = resPool[Math.floor(Math.random() * resPool.length)];
        picks.push(chosenRes);
      }
    }

    var orderedPool = freshUnowned.concat(repeatUnowned);
    for (var k = 0; k < orderedPool.length && picks.length < 3; k++) {
      if (picks.indexOf(orderedPool[k]) === -1) picks.push(orderedPool[k]);
    }

    shuffleArr(picks);
    // If all 3 slips matched previous order (e.g. W5 when exactly 3 unowned remain), rotate order so reroll feels responsive!
    if (excludeIds && excludeIds.length >= 2 && picks.length >= 2 && picks.join(',') === excludeIds.slice(0, picks.length).join(',')) {
      var firstPick = picks.shift();
      picks.push(firstPick);
    }

    for (var p = 0; p < picks.length; p++) {
      var id = picks[p];
      var syn = this._findResonanceForSlip(id);
      this.pendingPickOptions.push({
        slip: SLIPS[id],
        resonance: syn,
        isEssence: false
      });
    }

    // Once fewer than 3 bamboo slips remain (or all 6 owned in Endless), fill with high-impact 精粹升阶 cards!
    if (this.pendingPickOptions.length < 3) {
      var essKeys = Object.keys(ESSENCES);
      shuffleArr(essKeys);
      for (var ei = 0; ei < essKeys.length && this.pendingPickOptions.length < 3; ei++) {
        var eid = essKeys[ei];
        var nextLv = this.getEssenceLevel(eid) + 1;
        this.pendingPickOptions.push({
          slip: ESSENCES[eid],
          resonance: null,
          isEssence: true,
          nextLevel: nextLv
        });
      }
    }
  };

  CyberPondSim.prototype.canRerollPick = function () {
    return this.mode === 'pick'
      && this.pickRerollsLeft > 0
      && this.currentPickMode !== 'essence2'
      && !this.currentPickAllOwned;
  };

  CyberPondSim.prototype.rerollPick = function () {
    if (!this.canRerollPick()) return false;
    var prevIds = [];
    for (var i = 0; i < this.pendingPickOptions.length; i++) {
      var opt = this.pendingPickOptions[i];
      if (opt && !opt.isEssence && opt.slip) prevIds.push(opt.slip.id);
    }
    this.pickRerollsLeft--;
    this._generateSlipPickOptions(this.currentPickMode, prevIds);
    this.emit('pickReroll', {
      waveCompleted: this.wave,
      pickMode: this.currentPickMode,
      allSlipsOwned: this.currentPickAllOwned,
      options: this.pendingPickOptions,
      rerollsLeft: this.pickRerollsLeft,
      canReroll: this.canRerollPick()
    });
    return true;
  };

  CyberPondSim.prototype._openPickModal = function (pickMode) {
    var modeKind = pickMode || 'slip';
    this.currentPickMode = modeKind;
    this.currentPickAllOwned = false;
    this.pendingPickOptions = [];

    // W3 mid-run 「塘令精粹 · 二选一」 mini-draft!
    if (modeKind === 'essence2') {
      var essKeys2 = Object.keys(ESSENCES);
      for (var e2 = essKeys2.length - 1; e2 > 0; e2--) {
        var r2 = Math.floor(Math.random() * (e2 + 1));
        var tE = essKeys2[e2];
        essKeys2[e2] = essKeys2[r2];
        essKeys2[r2] = tE;
      }
      for (var idx2 = 0; idx2 < 2 && idx2 < essKeys2.length; idx2++) {
        var eid2 = essKeys2[idx2];
        this.pendingPickOptions.push({
          slip: ESSENCES[eid2],
          resonance: null,
          isEssence: true,
          nextLevel: this.getEssenceLevel(eid2) + 1
        });
      }
      this.mode = 'pick';
      this.inputCancel();
      this.emit('openPick', {
        waveCompleted: this.wave,
        pickMode: 'essence2',
        allSlipsOwned: false,
        rerollsLeft: this.pickRerollsLeft,
        canReroll: false,
        options: this.pendingPickOptions
      });
      return;
    }

    this._generateSlipPickOptions(modeKind, null);

    this.mode = 'pick';
    this.inputCancel();
    this.emit('openPick', {
      waveCompleted: this.wave,
      pickMode: modeKind,
      allSlipsOwned: this.currentPickAllOwned,
      rerollsLeft: this.pickRerollsLeft,
      canReroll: this.canRerollPick(),
      options: this.pendingPickOptions
    });
  };

  CyberPondSim.prototype._findResonanceForSlip = function (slipId) {
    for (var i = 0; i < RESONANCES.length; i++) {
      var res = RESONANCES[i];
      if (this.hasResonance(res.id)) continue;
      if (res.pair[0] === slipId && this.hasSlip(res.pair[1])) return res;
      if (res.pair[1] === slipId && this.hasSlip(res.pair[0])) return res;
    }
    return null;
  };

  CyberPondSim.prototype.chooseSlip = function (slipId) {
    if (this.mode !== 'pick') return false;

    if (ESSENCES[slipId]) {
      var ess = ESSENCES[slipId];
      this.essenceLevels[slipId] = this.getEssenceLevel(slipId) + 1;
      if (this.ownedEssences.indexOf(slipId) === -1) {
        this.ownedEssences.push(slipId);
      }
      this.pendingPickOptions = [];
      this.mode = 'playing';
      this._startWave(this.wave + 1);
      this.spawnStamp(POND_W * 0.5, 148, '精粹·' + ess.short + 'Lv.' + this.essenceLevels[slipId], '#c98617');
      this.emit('resonanceActivate', { resonance: null, slip: ess, isEssence: true, level: this.essenceLevels[slipId] });
      return true;
    }

    if (!SLIPS[slipId] || this.hasSlip(slipId)) return false;

    var triggeredRes = this._findResonanceForSlip(slipId);
    this.ownedSlips.push(slipId);
    if (triggeredRes) {
      this.activeResonances.push(triggeredRes.id);
    }

    this.pendingPickOptions = [];
    this.mode = 'playing';
    this._startWave(this.wave + 1);

    if (triggeredRes) {
      this.spawnStamp(POND_W * 0.5, 148, '共振·' + triggeredRes.name, '#c43726');
      this.emit('resonanceActivate', { resonance: triggeredRes, slip: SLIPS[slipId] });
    } else {
      this.emit('slipPick', { slip: SLIPS[slipId] });
    }
    return true;
  };

  // ==================== 3-STAR BOUNTY & COMEDIC RECEIPT EVALUATION ====================

  CyberPondSim.prototype.evaluateBounties = function (outcome) {
    var win = outcome === 'victory';
    var items = [
      { id: 'crown', label: '封王·破W6', title: '破塘王通关', earned: win },
      { id: 'whale', label: '鲸吞·连20', title: '单涡连吞≥20', earned: this.stats.maxSwallow >= 20 },
      { id: 'sight', label: '慧眼·识伪', title: '识破至少1条伪人鱼', earned: this.stats.fakesExposed >= 1 }
    ];
    var stars = 0;
    for (var i = 0; i < items.length; i++) {
      if (items[i].earned) stars++;
    }
    return { stars: stars, items: items };
  };

  CyberPondSim.prototype.evaluateRunTitle = function (outcome, stars) {
    if (outcome === 'victory' && stars >= 3) {
      return { title: '青瓷钓圣', sub: '三星满贯封王' };
    }
    if (this.stats.fakesExposed >= 3) {
      return { title: '伪人克星', sub: '火眼连拆假货' };
    }
    if (this.stats.riskBoilScore >= 2400) {
      return { title: '险沸赌神', sub: '绝境沸塘豪赌' };
    }
    if (this.stats.maxSwallow >= 15) {
      return { title: '黑洞清道夫', sub: '一涡鲸吞水军' };
    }
    if (this.stats.influencerJackpots >= 1) {
      return { title: '抄底大掌柜', sub: '端掉带货鱼群' };
    }
    if (this.stats.dualClears >= 2) {
      return { title: '清浊双绝手', sub: '一划清屏捞人' };
    }
    return { title: '清塘能手', sub: '青瓷水产存证' };
  };

  CyberPondSim.prototype.buildComedicCaption = function (outcome, stars) {
    if (outcome === 'victory') {
      if (stars >= 3) return '「三星满贯！塘王含泪退网，全池只剩真活人」';
      if (this.stats.sonicCounters >= 1) return '「一涡震碎扩音鲸，青瓷水产局清静如初」';
      if (this.stats.dualClears >= 2) return '「清浊双绝行云流水，水产局特授金牌抄手」';
      if (this.activeResonances.length >= 1) return '「双签共振沸满塘，人机蓝鱼连夜注销账号」';
      return '「满月封王收竿！这碗米饭喂得真值」';
    }
    if (this.stats.fakesExposed >= 1) return '「虽拆穿假货面具，奈何蓝鱼刷屏太卷」';
    if (this.stats.maxSwallow >= 20) return '「单涡鲸吞过廿条，只差半勺逆转满塘」';
    if (this.wave >= 6) return '「塘王扩音太吵人，下次先用漩涡震碎声环！」';
    if (this.wave <= 2) return '「水军蓝鱼来势凶，点水打窝再一划搅涡！」';
    return '「池满溢岸惜收竿，配成双签共振定能翻盘」';
  };

  CyberPondSim.prototype._finishRun = function (outcome) {
    this.mode = outcome;
    this.inputCancel();
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }
    var bounty = this.evaluateBounties(outcome);
    var honorTitle = this.evaluateRunTitle(outcome, bounty.stars);
    var quip = this.buildComedicCaption(outcome, bounty.stars);
    if (!this.pendingSnapshot && this.bestHighlightScore === 0) {
      this.pendingSnapshot = {
        x: POND_W * 0.5,
        y: POND_H * 0.5,
        caption: outcome === 'victory' ? '满月封王 · 全塘清平！' : '沸塘失守 · 满池蓝鱼现场',
        kind: outcome,
        delay: 0
      };
      this.snapshotCaption = this.pendingSnapshot.caption;
    }
    this.emit('gameEnd', {
      outcome: outcome,
      score: this.score,
      bestScore: this.bestScore,
      wave: this.wave,
      stats: this.stats,
      bounty: bounty,
      honorTitle: honorTitle,
      mutator: this.getMutator(),
      quip: quip,
      ownedSlips: this.ownedSlips.slice(),
      ownedEssences: this.ownedEssences.slice(),
      essenceLevels: {
        E1: this.getEssenceLevel('E1'),
        E2: this.getEssenceLevel('E2'),
        E3: this.getEssenceLevel('E3'),
        E4: this.getEssenceLevel('E4')
      },
      activeResonances: this.activeResonances.slice(),
      rescuedPersonas: this.rescuedPersonas.slice(),
      turAccuracy: this.turAccuracy ? this.turAccuracy() : 0,
      turWrong: this.tur ? this.tur.wrong : 0,
      turOneLook: this.tur ? this.tur.oneLook : 0,
      turLives: this.tur ? this.tur.lives : 0
    });
  };

  // ==================== MAIN SIMULATION TICK ====================

  CyberPondSim.prototype.step = function (rawDt) {
    var dt = Math.min(rawDt, 0.05);
    if (dt <= 0) return;

    if (this.mode === 'paused' || this.mode === 'pick') {
      return;
    }

    this.time += dt;

    if (this.mode === 'title') {
      this._stepTitleDemo(dt);
      return;
    }

    if (this.mode !== 'playing') {
      this._stepFx(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      if (this.moonRippleTimer > 0) this.moonRippleTimer = Math.max(0, this.moonRippleTimer - dt * 0.55);
      if (this.lotusShudderTimer > 0) this.lotusShudderTimer = Math.max(0, this.lotusShudderTimer - dt * 0.45);
      this._stepFlyingProps(dt * 0.25);
      return;
    }

    if (this.moonRippleTimer > 0) this.moonRippleTimer = Math.max(0, this.moonRippleTimer - dt);
    if (this.lotusShudderTimer > 0) this.lotusShudderTimer = Math.max(0, this.lotusShudderTimer - dt);
    if (this.bossArcCue && this.bossArcCue.timer > 0) {
      this.bossArcCue.timer = Math.max(0, this.bossArcCue.timer - dt);
    }

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.recoilX !== 0 || this.recoilY !== 0) {
      var rkDecay = Math.pow(0.0005, dt);
      this.recoilX *= rkDecay;
      this.recoilY *= rkDecay;
      if (Math.abs(this.recoilX) < 0.08) this.recoilX = 0;
      if (Math.abs(this.recoilY) < 0.08) this.recoilY = 0;
    }
    if (this.basketSplashTimer > 0) this.basketSplashTimer = Math.max(0, this.basketSplashTimer - dt);
    if (this.ladleShake > 0) this.ladleShake = Math.max(0, this.ladleShake - dt);
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.livePersonaBanner && this.livePersonaBanner.timer > 0) {
      this.livePersonaBanner.timer = Math.max(0, this.livePersonaBanner.timer - dt);
    }
    if (this.bannerTimer <= 0 && this.pendingFakeIntroId > 0) {
      this._activateFakeSpotlight(this.pendingFakeIntroId);
    }
    if (this.guideGraceTimer > 0) this.guideGraceTimer = Math.max(0, this.guideGraceTimer - dt);
    if (this.waveGraceTimer > 0) this.waveGraceTimer = Math.max(0, this.waveGraceTimer - dt);
    if (this.fakeToast && this.fakeToast.timer > 0) this.fakeToast.timer = Math.max(0, this.fakeToast.timer - dt);
    if (this.fakeToast && this.fakeToast.spotlightTimer > 0) this.fakeToast.spotlightTimer = Math.max(0, this.fakeToast.spotlightTimer - dt);
    if (this.guide && this.guide.fakeHintTimer > 0) this.guide.fakeHintTimer = Math.max(0, this.guide.fakeHintTimer - dt);
    if (this.swipeCooldown > 0) this.swipeCooldown = Math.max(0, this.swipeCooldown - dt);
    if (this.strokeFadeTimer > 0) {
      this.strokeFadeTimer = Math.max(0, this.strokeFadeTimer - dt);
      if (this.strokeFadeTimer <= 0) this.strokeTrail = [];
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    this._stepCursor(dt);

    // Scoop auto-refill (paused briefly when spamming empty ladle / blank swipes!)
    if (this.scoopStallTimer > 0) {
      this.scoopStallTimer = Math.max(0, this.scoopStallTimer - dt);
    } else if (this.scoops < MAX_SCOOPS) {
      var refillMul = (this.feverTimer > 0 ? 1.8 : 1.0) * (1 + 0.25 * this.getEssenceLevel('E4'));
      this.scoopTimer += dt * refillMul;
      if (this.scoopTimer >= SCOOP_REFILL_SEC) {
        this.scoopTimer -= SCOOP_REFILL_SEC;
        this.scoops++;
        this.emit('scoopRefill', { scoops: this.scoops });
      }
    } else {
      this.scoopTimer = 0;
    }

    if (this.feverTimer > 0) {
      this.feverTimer = Math.max(0, this.feverTimer - dt);
      this.fever = (this.feverTimer / 6.0) * 100;
      if (this.feverTimer <= 0) {
        this.fever = 0;
        this.emit('feverEnd', {});
      }
    }

    if (this.wave === 3) {
      this.rainTimer -= dt;
      if (this.rainTimer <= 0) {
        this.rainTimer = randRange(0.16, 0.36);
        this.spawnRipple(randRange(26, POND_W - 26), randRange(26, POND_H - 26), randRange(16, 30), 'rgba(225, 248, 250, 0.35)', 1.1);
      }
    }

    this._stepWaveSpawner(dt);
    this._stepBaits(dt);
    this._stepVortices(dt);
    this._stepShockwaves(dt);
    this._stepWaterBlades(dt);
    this._stepBossSonicRings(dt);
    this._stepEntities(dt);
    this._stepDualHintCue(dt);
    this._stepFx(dt);

    // Deterministic Flood Load Formula (strictly frozen during Wave 1 3-step tutorial & brief graces!)
    var load = 0;
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (e.alive && !e.swallowBy) load += e.floodWeight;
    }
    this.totalLoad = load;
    this.safeLoad = this.wave <= 6 ? (12 + this.wave * 1.5) : Math.min(39, 21 + (this.wave - 6) * 0.75);
    if (this._isTutorialWaterFrozen()) {
      this.flood = 0;
    } else if (this.waveFinishTimer >= 0) {
      // Freeze upward water surge during the celebratory 1.35s wave-finish climax!
      this.flood = Math.max(0, this.flood - 1.5 * dt);
    } else if (this.guideGraceTimer > 0 || this.waveGraceTimer > 0) {
      if (load <= this.safeLoad && !this._isPlayerIdle()) {
        this.flood = Math.max(0, this.flood - 1.2 * dt);
      }
    } else if (load > this.safeLoad) {
      var floodRate = this.mutatorId === 'turbo' ? 0.58 : 0.40;
      this.flood += (load - this.safeLoad) * floodRate * dt;
      if (this.wave === 1 && this.waveTime < 12 && this.mutatorId !== 'turbo') {
        this.flood = Math.min(this.flood, 55);
      }
    } else if (!this._isPlayerIdle()) {
      this.flood = Math.max(0, this.flood - 1.2 * dt);
    }

    var nowRiskBoil = this.flood >= 72;
    if (nowRiskBoil && !this.wasRiskBoil) {
      this.wasRiskBoil = true;
      this.emit('riskBoilEnter', { flood: this.flood, mult: this.getRiskBoilMult() });
    } else if (!nowRiskBoil && this.flood < 66) {
      this.wasRiskBoil = false;
    }

    if (this.flood >= 65) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = this.flood >= 88 ? 0.52 : 0.85;
        this.emit('heartbeat', { flood: this.flood });
      }
    } else {
      this.heartbeatTimer = 0.2;
    }

    if (this.flood >= 100) {
      this.flood = 100;
      this._finishRun('gameover');
      return;
    }

    var def = this.getWaveDef(this.wave);
    if (!def.hasBoss) {
      if (this.waveKoiRescued >= def.koiQuota && this.waveFinishTimer < 0) {
        this._triggerWaveFinishClimax();
      }
    } else if (this.endlessMode && this.wave > 6) {
      if (this._countType('boss') === 0) {
        if (this.waveKoiRescued >= 1 && this.waveFinishTimer < 0) {
          this._triggerWaveFinishClimax();
        } else if (this.waveKoiRescued < 1 && this._countType('koi') === 0) {
          this._spawnKoiQuietCorner(false);
        }
      }
    }

    if (this.waveFinishTimer >= 0) {
      this.waveFinishTimer -= dt;
      if (this.waveFinishTimer <= 0) {
        this.waveFinishTimer = -1;
        this.emit('waveClear', { wave: this.wave, pickAfter: !!def.pickAfter });
        if (def.pickAfter) {
          this._openPickModal(def.pickMode || 'slip');
        } else {
          this._startWave(this.wave + 1);
        }
      }
    }
  };

  CyberPondSim.prototype._stepTitleDemo = function (dt) {
    if (this.strokeFadeTimer > 0) {
      this.strokeFadeTimer = Math.max(0, this.strokeFadeTimer - dt);
      if (this.strokeFadeTimer <= 0) this.strokeTrail = [];
    }

    // Silent live attract loop around the calligraphic water title (yields smoothly when user taps water to feed!)
    if (this.titleUserTapTimer > 0) {
      this.titleUserTapTimer = Math.max(0, this.titleUserTapTimer - dt);
    } else {
      this.titleDemoTimer += dt;
      var isBottom = (this.titleDemoCycle % 2) === 0;
      var demoX = isBottom ? 238 : 122;
      var demoY = isBottom ? 318 : 112;

      if (this.titleDemoTimer >= 1.1 && this.titleDemoTimer < 2.65 && this.baits.length === 0 && this.vortices.length === 0) {
        this._createBait(demoX, demoY, 1, 0, false, 0);
      } else if (this.titleDemoTimer >= 2.65 && this.baits.length > 0) {
        var db = this.baits[0];
        db.alive = false;
        this.baits = [];
        this.strokeTrail = [];
        for (var si = 0; si <= 6; si++) {
          var st = si / 6;
          var sx = db.x - 58 + st * 116;
          var sy = db.y + 18 - st * 36 - Math.sin(st * Math.PI) * 12;
          this.strokeTrail.push({ x: sx, y: sy });
        }
        this.strokeFadeTimer = 0.38;
        this.vortices.push({
          id: this.uid++,
          x: db.x,
          y: db.y,
          vx: 0,
          vy: 0,
          radius: 76,
          chainTier: 1,
          life: 0.62,
          maxLife: 0.62,
          rot: 0,
          swallowCount: 0,
          echoGen: 0,
          isGold: false,
          refundedScoop: false,
          echoSpawned: false,
          midBladesSpawned: false,
          hasTsunami: false,
          hasCyclone: false,
          alive: true
        });
        this.spawnRipple(db.x, db.y, 102, 'rgba(130, 245, 248, 0.88)', 3.2);
        for (var fc = 0; fc < 10; fc++) {
          var fa = (fc / 10) * Math.PI * 2;
          this.spawnParticle(db.x + Math.cos(fa) * 12, db.y + Math.sin(fa) * 12, Math.cos(fa) * randRange(65, 125), Math.sin(fa) * randRange(65, 125), randRange(2.0, 3.6), '#e6ffff', 0.36, 'dot');
        }
      } else if (this.titleDemoTimer >= 4.8) {
        this.titleDemoTimer = 0;
        this.titleDemoCycle++;
      }
    }

    // Silent bait & vortex simulation for attract background (zero score/audio side effects)
    this._stepBaits(dt);
    for (var vi = this.vortices.length - 1; vi >= 0; vi--) {
      var v = this.vortices[vi];
      v.life -= dt;
      v.rot += dt * 14.0;
      var pullR = v.radius * 1.15;
      var pullR2 = pullR * pullR;
      for (var ei = 0; ei < this.entities.length; ei++) {
        var en = this.entities[ei];
        if (!en.alive || en.type !== 'blue') continue;
        var dx = v.x - en.x;
        var dy = v.y - en.y;
        var d2 = dx * dx + dy * dy;
        if (d2 <= pullR2) {
          var d = Math.sqrt(d2) || 1;
          en.vx = (dx / d) * 380 - (dy / d) * 180;
          en.vy = (dy / d) * 380 + (dx / d) * 180;
          en.swallowBy = v.id;
          en.vortexPull = clamp(1 - d / pullR, 0.14, 1.0);
          if (d < 20) {
            en.alive = false;
            this.spawnParticle(v.x, v.y, randRange(-70, 70), randRange(-70, 70), 2.8, '#3d86ff', 0.32, 'dot');
          }
        }
      }
      if (v.life <= 0) {
        this.vortices.splice(vi, 1);
      }
    }

    // Keep demo blue school replenished in top/bottom bands
    if (this._countType('blue') < 14 && this.vortices.length === 0) {
      var topBand = Math.random() < 0.5;
      var ex = Math.random() < 0.5 ? 16 : (POND_W - 16);
      var ey = topBand ? randRange(40, 92) : randRange(388, 442);
      var nb = this.spawnEntity('blue', ex, ey);
      nb.vx = (POND_W * 0.5 - ex) * 0.35;
      nb.vy = randRange(-14, 14);
      nb.angle = Math.atan2(nb.vy, nb.vx);
    }

    this._stepEntities(dt);
    this._stepFx(dt);
    if (Math.random() < dt * 0.7) {
      this.spawnRipple(randRange(40, POND_W - 40), randRange(40, POND_H - 40), randRange(24, 52), 'rgba(247,251,255,0.28)', 1.3);
    }
  };

  CyberPondSim.prototype._stepCursor = function (dt) {
    var k = this.cursor.keys;
    var mx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
    var my = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    if (mx !== 0 || my !== 0) {
      this._markPlayerInput(false);
      this.cursor.visible = true;
      var len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      this.cursor.x = clamp(this.cursor.x + mx * 320 * dt, 18, POND_W - 18);
      this.cursor.y = clamp(this.cursor.y + my * 320 * dt, 18, POND_H - 18);
      this.cursor.dirX = mx;
      this.cursor.dirY = my;
    }
  };

  CyberPondSim.prototype._stepWaveSpawner = function (dt) {
    this.waveTime += dt;
    var def = this.getWaveDef(this.wave);

    // Guarantee a readable Wave 2+ (or Wave 1+ in Blindbox mutator!) Fake Koi spawn in a clear safe zone!
    var needGuaranteedFake = (this.mutatorId === 'blindbox' && !def.hasBoss) || (this.wave === 2 || this.wave === 4 || this.wave === 5);
    if (needGuaranteedFake && !this.waveFakeGuaranteedDone && this.waveTime >= (this.mutatorId === 'blindbox' ? 1.6 : 2.2)) {
      this.waveFakeGuaranteedDone = true;
      if (this._countType('fake') === 0) {
        this.spawnEntity('fake', POND_W - 88, 162);
      }
    }

    // Guarantee a charismatic 「带货头目鱼」 (Lantern-Crest Influencer Fish) in W5 & Endless non-boss waves!
    if ((def.influencerChance || 0) > 0 && !this.waveInfluencerGuaranteedDone && this.waveTime >= 2.6) {
      this.waveInfluencerGuaranteedDone = true;
      if (this._countType('influencer') === 0) {
        var inf = this.spawnEntity('influencer', 74, POND_H * 0.44);
        inf.vx = 48;
        inf.vy = 12;
        inf.angle = Math.atan2(inf.vy, inf.vx);
        this.spawnRipple(inf.x, inf.y, 58, 'rgba(255, 208, 92, 0.85)', 2.4);
        this.spawnFloatingText(inf.x + 28, inf.y - 22, '带货头目入塘！', '#ffd147', 1.0);
      }
    }

    var tutFrozen = this._isTutorialWaterFrozen();
    var effectiveRate = tutFrozen ? 0.9 : def.spawnRate;
    var effectiveCap = tutFrozen ? 16 : def.cap;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 1 / effectiveRate;
      var currentBots = 0;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (e.alive && e.type !== 'koi' && e.type !== 'boss') currentBots++;
      }
      if (currentBots < effectiveCap) {
        this._spawnEdgeBot(def);
      }
    }

    if (!def.hasBoss && this.waveFinishTimer < 0) {
      var aliveKoi = this._countType('koi');
      var remainingNeeded = def.koiQuota - this.waveKoiRescued;
      if (remainingNeeded > 0 && aliveKoi === 0) {
        this._spawnKoiQuietCorner(false);
        this.waveKoiSpawned++;
      } else if (remainingNeeded > aliveKoi && this.waveTime > (def.duration * 0.45) && aliveKoi < 2) {
        this._spawnKoiQuietCorner(false);
        this.waveKoiSpawned++;
      }
    }
  };

  CyberPondSim.prototype._stepBaits = function (dt) {
    for (var i = this.baits.length - 1; i >= 0; i--) {
      var b = this.baits[i];
      if (!b.alive) {
        this.baits.splice(i, 1);
        continue;
      }
      b.age += dt;
      if (b.pufferImmuneTimer > 0) {
        b.pufferImmuneTimer = Math.max(0, b.pufferImmuneTimer - dt);
      }
      b.life -= dt;
      if (b.life <= 0) {
        b.alive = false;
        this.baits.splice(i, 1);
        continue;
      }

      // W3 荷风顺流漂带 gently drifts floating rice bait downstream (rewards upstream bait placement!)
      if (this.hasCurrent()) {
        var curF = this.getCurrentForceAt(b.x, b.y);
        if (curF.fx !== 0 || curF.fy !== 0) {
          b.x = clamp(b.x + curF.fx * dt * 0.85, BAIT_MARGIN, POND_W - BAIT_MARGIN);
          b.y = clamp(b.y + curF.fy * dt * 0.85, BAIT_MARGIN, POND_H - BAIT_MARGIN);
        }
      }

      var orbiters = 0;
      for (var j = 0; j < this.entities.length; j++) {
        var e = this.entities[j];
        if (!e.alive || e.swallowBy) continue;
        if (e.type === 'blue' || e.type === 'fat' || e.type === 'influencer' || e.type === 'puffer' || (e.type === 'fake' && e.fakeState === 'unmasked')) {
          if (distSq(e.x, e.y, b.x, b.y) <= 68 * 68) orbiters++;
        }
      }
      b.orbitCount = orbiters;
      var wasBoiling = b.boiling;
      b.boiling = orbiters >= 5;
      if (b.boiling && !wasBoiling) {
        this.spawnRipple(b.x, b.y, 64, 'rgba(255, 209, 71, 0.72)', 2.4);
      }

      if (b.boiling) {
        b.bubbleTimer -= dt;
        if (b.bubbleTimer <= 0 && b.bubbles.length < 3) {
          b.bubbleTimer = randRange(0.52, 0.90);
          var slot = (b.bubbleSeq || 0) % 3;
          b.bubbleSeq = (b.bubbleSeq || 0) + 1;
          var baseFan = slot === 0 ? -0.68 : (slot === 1 ? 0.68 : 0);
          var fanAng = -Math.PI * 0.5 + baseFan + randRange(-0.18, 0.18);
          var initOx = Math.cos(fanAng) * 16 + randRange(-3, 3);
          var initOy = Math.sin(fanAng) * 11 - 4;
          b.bubbles.push({
            text: Math.random() < 0.5 ? '+1' : '赞',
            ox: initOx,
            oy: initOy,
            vx: Math.cos(fanAng) * randRange(18, 28),
            vy: Math.sin(fanAng) * randRange(20, 28),
            life: 0.92,
            maxLife: 0.92
          });
        }
      }
      for (var k = b.bubbles.length - 1; k >= 0; k--) {
        var bub = b.bubbles[k];
        bub.ox += (bub.vx || 0) * dt;
        bub.oy += (bub.vy !== undefined ? bub.vy : -18) * dt;
        if (bub.vx) bub.vx *= Math.pow(0.28, dt);
        bub.life -= dt;
        if (bub.life <= 0) b.bubbles.splice(k, 1);
      }
    }
  };

  CyberPondSim.prototype._stepVortices = function (dt) {
    for (var i = this.vortices.length - 1; i >= 0; i--) {
      var v = this.vortices[i];
      if (!v.alive) {
        this.vortices.splice(i, 1);
        continue;
      }

      v.life -= dt;
      v.rot += dt * (v.hasCyclone ? 17.5 : 14.0);

      if (v.vx !== 0 || v.vy !== 0) {
        v.x += v.vx * dt;
        v.y += v.vy * dt;
        if (v.x < 34 || v.x > POND_W - 34) {
          v.x = clamp(v.x, 34, POND_W - 34);
          v.vx = -v.vx * 0.85;
        }
        if (v.y < 34 || v.y > POND_H - 34) {
          v.y = clamp(v.y, 34, POND_H - 34);
          v.vy = -v.vy * 0.85;
        }
      }

      // R_S2_S3 mid-slide extra blades!
      if (v.hasTsunami && !v.midBladesSpawned && v.life <= v.maxLife * 0.52) {
        v.midBladesSpawned = true;
        this._spawnDominoBlades(v.x, v.y, Math.min(3, v.chainTier + 1), v.isGold, 2, {
          dominoDepth: v.dominoDepth,
          isAutoResidual: v.isAutoResidual,
          fromPlayer: v.fromPlayer,
          actionId: v.actionId
        });
      }

      // Check active Boss Sonic Spam Rings against sliding/active vortex!
      if (this.bossSonicRings.length > 0) {
        this._checkSonicRingsAgainstCircle(v.x, v.y, v.radius * 0.85, 'vortex');
      }

      var pullMul = v.hasCyclone ? 1.32 : 1.15;
      var pullDistSq = (v.radius * pullMul) * (v.radius * pullMul);
      for (var j = 0; j < this.entities.length; j++) {
        var e = this.entities[j];
        if (!e.alive) continue;
        if (e.type === 'koi') continue;
        if (e.type === 'puffer' && e.pinballTimer > 0) continue;
        if (e.type === 'fake' && e.fakeState !== 'unmasked') continue;
        if (e.type === 'boss' && e.armor > 0) continue;

        var dx = v.x - e.x;
        var dy = v.y - e.y;
        var d2 = dx * dx + dy * dy;
        if (d2 <= pullDistSq) {
          var d = Math.sqrt(d2) || 1;
          var pull = e.type === 'boss' ? 290 : (v.hasCyclone ? 470 : 420);
          e.vx = (dx / d) * pull - (dy / d) * 195;
          e.vy = (dy / d) * pull + (dx / d) * 195;
          e.swallowBy = v.id;
          e.vortexPull = clamp(1 - d / (v.radius * pullMul), 0.14, 1.0);

          if (d < (e.type === 'boss' ? 48 : 22)) {
            this._swallowEntityIntoVortex(e, v);
          }
        }
      }

      if (v.life <= 0) {
        if (this.hasResonance('R_S2_S3')) {
          this._spawnDominoBlades(v.x, v.y, Math.min(3, v.chainTier + 1), v.isGold, 6, {
            dominoDepth: v.dominoDepth,
            isAutoResidual: v.isAutoResidual,
            fromPlayer: v.fromPlayer,
            actionId: v.actionId
          });
        }

        // S5 Residual bait: ONLY primary non-auto-residual vortices may spawn a secondary residual bait!
        if (
          this.hasSlip('S5') &&
          !v.echoSpawned &&
          !v.isAutoResidual &&
          v.echoGen === 0 &&
          v.swallowCount >= 14 &&
          !this._isPlayerIdle() &&
          this._countEchoBaits() < 2
        ) {
          v.echoSpawned = true;
          var echoLv = this.hasResonance('R_S2_S5') ? 2 : 1;
          this._createBait(v.x, v.y, echoLv, 1, false, 0.35, true, v.actionId);
          this.spawnFloatingText(v.x, v.y - 16, this.hasResonance('R_S2_S5') ? '满汉永动副窝！' : '残香永动窝！', '#9df5ec', 0.98);
        }

        if (v.swallowCount >= 15) {
          var prio = v.swallowCount * 3 + v.chainTier * 14;
          this.requestSnapshot(prio, v.x, v.y, v.swallowCount + '连吞 · 赛博沸塘大涡！', 'vortex');
        }

        v.alive = false;
        this.vortices.splice(i, 1);
      }
    }
  };

  CyberPondSim.prototype._swallowEntityIntoVortex = function (e, v) {
    e.alive = false;
    v.swallowCount++;
    this.stats.blueCleared++;
    this.stats.maxSwallow = Math.max(this.stats.maxSwallow, v.swallowCount);

    var passiveIdle = !v.fromPlayer && this._isPlayerIdle();
    if (!passiveIdle) {
      this.combo++;
      this.comboTimer = 2.6;

      var basePts = 30;
      if (e.type === 'fat') basePts = 95;
      else if (e.type === 'puffer') basePts = 75;
      else if (e.type === 'boss') basePts = 2200;

      var chainMult = 1 + (v.chainTier - 1) * 0.5;
      var gained = this._awardScore(basePts * this.multiplier * chainMult, { isVortex: true, isSweep: e.type !== 'boss' });
      this._addFever(e.type === 'fat' ? 2.4 : 0.95);
      if (this.waveFinishTimer > 0 && v.swallowCount % 3 === 1 && e.type !== 'boss') {
        this.spawnFloatingText(v.x + randRange(-14, 14), v.y - 18, '收网×2 +' + gained, '#ffe066', 0.94);
      }
    }

    if (e.type === 'influencer') {
      this._triggerInfluencerJackpot(e, v.x, v.y, v.chainTier);
    }

    this.emit('fishSwallow', { chainTier: v.chainTier, type: e.type, count: v.swallowCount });

    if ((v.swallowCount === 10 && !v.suction10) || (v.swallowCount === 20 && !v.suction20)) {
      if (v.swallowCount === 10) v.suction10 = true;
      if (v.swallowCount === 20) v.suction20 = true;
      this.emit('bigSwallow', { count: v.swallowCount, chainTier: v.chainTier });
    }

    var col = e.type === 'puffer' ? '#e04a24' : (e.type === 'influencer' ? '#ffd147' : '#3d86ff');
    for (var p = 0; p < 3; p++) {
      var a = Math.random() * Math.PI * 2;
      this.spawnParticle(v.x, v.y, Math.cos(a) * randRange(40, 105), Math.sin(a) * randRange(40, 105), randRange(2, 3.8), col, 0.35, 'dot');
    }

    if (v.swallowCount >= 12 && !v.snappedHighlight) {
      v.snappedHighlight = true;
      var livePrio = v.swallowCount * 3 + v.chainTier * 14;
      this.requestSnapshot(livePrio, v.x, v.y, v.swallowCount + '连吞 · 赛博沸塘大涡！', 'vortex');
      if (this.pendingSnapshot && this.pendingSnapshot.kind === 'vortex') {
        this.pendingSnapshot.delay = 0;
      }
    }

    if (v.swallowCount >= 20 && !v.refundedScoop && !passiveIdle) {
      v.refundedScoop = true;
      this.scoops = Math.min(MAX_SCOOPS, this.scoops + 1);
      this.spawnFloatingText(v.x, v.y - 24, '20连吞！返还1勺', '#ffd147', 1.12);
    }

    if (e.type === 'boss') {
      this.stats.bossDefeated = true;
      this.bossSonicRings = [];
      this.flood = Math.max(0, this.flood - 30);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
      this.shakeTimer = 0.45;
      this.shakeMag = 9;
      this.spawnStamp(v.x, v.y, '塘王爆浆！', '#2056c2');
      for (var k = 0; k < 22; k++) {
        var ang = (k / 22) * Math.PI * 2;
        this.spawnFlyingProp('porcelain', v.x, v.y, Math.cos(ang) * randRange(80, 170), Math.sin(ang) * randRange(80, 170), randRange(130, 210), k % 2 === 0 ? '#f7fbff' : '#2e72f5');
      }
      if (!this.endlessMode) {
        this._spawnKoiQuietCorner(true);
        this.bannerText = '金龙大活人现身！';
        this.bannerSub = '点或划过金龙大活人，即刻封王通关！';
        this.bannerTimer = 1.9;
      } else {
        this._spawnKoiQuietCorner(false);
      }
      this.emit('bossDefeat', {});
    }
  };

  CyberPondSim.prototype._triggerInfluencerJackpot = function (inf, srcX, srcY, chainTier) {
    this.stats.influencerJackpots++;
    var swept = 0;
    for (var i = 0; i < this.entities.length; i++) {
      var o = this.entities[i];
      if (!o.alive || o === inf || o.type !== 'blue') continue;
      if (distSq(inf.x, inf.y, o.x, o.y) <= 98 * 98) {
        o.alive = false;
        swept++;
        this.stats.blueCleared++;
        var ang = Math.atan2(o.y - inf.y, o.x - inf.x);
        this.spawnParticle(o.x, o.y, Math.cos(ang) * randRange(50, 115), Math.sin(ang) * randRange(50, 115), 3.0, '#ffd866', 0.45, 'dot');
        if (swept >= 8) break;
      }
    }
    var bonus = this._awardScore((650 + swept * 48) * this.multiplier, { isVortex: true, isSweep: true });
    this.flood = Math.max(0, this.flood - 10);
    this._addFever(26);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
    this.shakeTimer = Math.max(this.shakeTimer, 0.28);
    this.shakeMag = Math.max(this.shakeMag, 6.8);
    this.spawnRipple(srcX, srcY, 132, 'rgba(255, 209, 71, 0.94)', 3.8);
    for (var p = 0; p < 20; p++) {
      var pa = (p / 20) * Math.PI * 2 + randRange(-0.14, 0.14);
      var pspd = randRange(75, 165);
      this.spawnParticle(srcX, srcY, Math.cos(pa) * pspd, Math.sin(pa) * pspd, randRange(3.0, 5.2), p % 2 === 0 ? '#ffd147' : '#ff6b35', 0.65, p % 3 === 0 ? 'foil' : 'petal');
    }
    this.spawnStamp(srcX, srcY - 14, '抄底大捷！', '#c98617');
    this.spawnFloatingText(srcX, srcY + 20, '端掉带货鱼群 +' + bonus, '#ffe066', 1.12);
    this.requestSnapshot(86, srcX, srcY, '夜市抄底 · 端掉带货头目鱼！', 'jackpot');
    this.emit('influencerJackpot', { swept: swept, chainTier: chainTier || 1 });
  };

  CyberPondSim.prototype._stepShockwaves = function (dt) {
    for (var i = this.shockwaves.length - 1; i >= 0; i--) {
      var sw = this.shockwaves[i];
      if (!sw.alive) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      var prevR = sw.r;
      sw.r += sw.speed * dt;

      // Single bluestone edge elastic bounce reflection!
      if (!sw.bounced) {
        var bounceX = null;
        var bounceY = null;
        if (sw.x - sw.r <= 6) { bounceX = 8; bounceY = sw.y; }
        else if (sw.x + sw.r >= POND_W - 6) { bounceX = POND_W - 8; bounceY = sw.y; }
        else if (sw.y - sw.r <= 6) { bounceX = sw.x; bounceY = 8; }
        else if (sw.y + sw.r >= POND_H - 6) { bounceX = sw.x; bounceY = POND_H - 8; }

        if (bounceX !== null) {
          sw.bounced = true;
          this.spawnRipple(bounceX, bounceY, 72, 'rgba(170, 240, 242, 0.65)', 2.0);
          if (sw.chainTier < 3 && (sw.dominoDepth || 0) < MAX_DOMINO_DEPTH) {
            this.shockwaves.push({
              x: bounceX,
              y: bounceY,
              r: 10,
              maxR: 118,
              speed: 330,
              chainTier: sw.chainTier,
              dominoDepth: sw.dominoDepth || 0,
              isAutoResidual: !!sw.isAutoResidual,
              fromPlayer: !!sw.fromPlayer,
              actionId: sw.actionId || 0,
              isGold: sw.isGold,
              isLimeWave: sw.isLimeWave,
              bounced: true,
              hitBossIds: {},
              hitPufferIds: {},
              alive: true
            });
          }
        }
      }

      // Check sonic spam ring interception by shockwave crest!
      if (this.bossSonicRings.length > 0) {
        for (var sr = this.bossSonicRings.length - 1; sr >= 0; sr--) {
          var ring = this.bossSonicRings[sr];
          if (!ring.alive) continue;
          var rd = Math.hypot(sw.x - ring.x, sw.y - ring.y);
          if (rd <= sw.r + ring.r && rd + sw.r >= ring.r - 12 && rd + ring.r >= sw.r - 12) {
            this._shatterBossSonicRing(ring, sw.x, sw.y, 'shockwave');
          }
        }
      }

      // Trigger Domino chain on other baits (strict depth + per-action budget + non-idle + non-lime-wave!)
      if (!sw.isLimeWave && sw.chainTier < 3 && (sw.dominoDepth || 0) < MAX_DOMINO_DEPTH && !this._isPlayerIdle()) {
        for (var b = 0; b < this.baits.length; b++) {
          var bait = this.baits[b];
          if (!bait.alive || bait.pufferImmuneTimer > 0) continue;
          var bd = Math.hypot(bait.x - sw.x, bait.y - sw.y);
          if (bd <= sw.r + 14 && bd >= prevR - 22) {
            if (!this._consumeAutoVortexBudget(sw.actionId || bait.actionId)) break;
            var dx = (bait.x - sw.x) / (bd || 1);
            var dy = (bait.y - sw.y) / (bd || 1);
            this._detonateBait(bait, Math.min(3, sw.chainTier + 1), dx, dy, false, {
              fromPlayer: false,
              dominoDepth: (sw.dominoDepth || 0) + 1,
              isAutoResidual: !!(sw.isAutoResidual || bait.isAutoResidual),
              actionId: sw.actionId || bait.actionId
            });
          }
        }
      }

      // Entities touched by shockwave ring
      for (var eIdx = 0; eIdx < this.entities.length; eIdx++) {
        var en = this.entities[eIdx];
        if (!en.alive || en.swallowBy) continue;
        var ed = Math.hypot(en.x - sw.x, en.y - sw.y);
        if (ed <= sw.r + en.radius && ed >= prevR - 24) {
          var nx = (en.x - sw.x) / (ed || 1);
          var ny = (en.y - sw.y) / (ed || 1);

          if (en.type === 'koi') {
            en.vx = nx * 95;
            en.vy = ny * 95;
            en.shieldTimer = Math.max(en.shieldTimer, 1.2);
            en.diveTimer = 0;
          } else if (en.type === 'puffer' && !sw.hitPufferIds[en.id] && en.pinballTimer <= 0 && !sw.isLimeWave && !this._isPlayerIdle()) {
            sw.hitPufferIds[en.id] = true;
            this._launchPufferPinball(en, nx, ny, this.hasSlip('S4'), {
              fromPlayer: sw.fromPlayer,
              fromAutoResidual: !!sw.isAutoResidual,
              actionId: sw.actionId
            });
          } else if (en.type === 'boss' && !sw.hitBossIds[en.id] && en.armor > 0) {
            sw.hitBossIds[en.id] = true;
            var dmg = (sw.isGold || sw.chainTier >= 2) ? 2 : 1;
            this._damageBossArmor(en, dmg, sw.x, sw.y);
          } else if (sw.isLimeWave && (en.type === 'blue' || en.type === 'fat')) {
            // R_S4_S5 wall-bounce shockwave splashes bots caught in the mini-wave!
            en.alive = false;
            this.stats.blueCleared++;
            if (sw.fromPlayer || !this._isPlayerIdle()) {
              this._awardScore(45 * this.multiplier, { isVortex: true, isSweep: true });
              this._addFever(1.1);
            }
            this.emit('fishSwallow', { chainTier: 2, type: en.type, count: 1 });
            this.spawnParticle(en.x, en.y, nx * 80, ny * 80, 3.2, '#d9f04d', 0.35, 'dot');
          }
        }
      }

      if (sw.r >= sw.maxR) {
        sw.alive = false;
        this.shockwaves.splice(i, 1);
      }
    }
  };

  CyberPondSim.prototype._stepWaterBlades = function (dt) {
    for (var i = this.waterBlades.length - 1; i >= 0; i--) {
      var wb = this.waterBlades[i];
      if (!wb.alive) {
        this.waterBlades.splice(i, 1);
        continue;
      }
      wb.life -= dt;
      wb.x += wb.vx * dt;
      wb.y += wb.vy * dt;

      if (wb.x < 10 || wb.x > POND_W - 10) {
        if (wb.bouncesLeft > 0) {
          wb.bouncesLeft--;
          wb.x = clamp(wb.x, 10, POND_W - 10);
          wb.vx = -wb.vx;
          this.spawnRipple(wb.x, wb.y, 28, 'rgba(170,245,245,0.65)', 1.5);
        } else {
          wb.alive = false;
        }
      }
      if (wb.y < 10 || wb.y > POND_H - 10) {
        if (wb.bouncesLeft > 0) {
          wb.bouncesLeft--;
          wb.y = clamp(wb.y, 10, POND_H - 10);
          wb.vy = -wb.vy;
          this.spawnRipple(wb.x, wb.y, 28, 'rgba(170,245,245,0.65)', 1.5);
        } else {
          wb.alive = false;
        }
      }

      if (wb.alive) {
        // 1. Cleave blue/fat/unmasked bots & chip Boss porcelain armor!
        for (var eIdx = 0; eIdx < this.entities.length; eIdx++) {
          var en = this.entities[eIdx];
          if (!en.alive || en.swallowBy || wb.hitIds[en.id]) continue;
          if (en.type === 'blue' || en.type === 'fat' || en.type === 'influencer' || (en.type === 'fake' && en.fakeState === 'unmasked')) {
            var hitR = en.radius + 16;
            if (distSq(wb.x, wb.y, en.x, en.y) <= hitR * hitR) {
              wb.hitIds[en.id] = true;
              en.alive = false;
              this.stats.blueCleared++;
              this.stats.bladesCleared++;
              if (en.type === 'influencer') {
                this._triggerInfluencerJackpot(en, en.x, en.y, wb.chainTier);
              }
              var bPts = en.type === 'fat' ? 105 : 45;
              if (wb.fromPlayer || !this._isPlayerIdle()) {
                this._awardScore(bPts * this.multiplier * (1 + (wb.chainTier - 1) * 0.35), { isVortex: true, isSweep: true });
                this._addFever(en.type === 'fat' ? 2.0 : 1.1);
              }
              this.emit('fishSwallow', { chainTier: wb.chainTier, type: en.type, count: 1 });
              for (var p = 0; p < 3; p++) {
                var ang = Math.random() * Math.PI * 2;
                this.spawnParticle(en.x, en.y, Math.cos(ang) * 95, Math.sin(ang) * 95, 2.8, wb.isGold ? '#ffd147' : '#8bf3ff', 0.35, 'dot');
              }
              wb.pierceLeft--;
              if (wb.pierceLeft <= 0) {
                wb.alive = false;
                break;
              }
            }
          } else if (en.type === 'boss' && en.armor > 0) {
            var bossHitR = en.radius + 14;
            if (distSq(wb.x, wb.y, en.x, en.y) <= bossHitR * bossHitR) {
              wb.hitIds[en.id] = true;
              var bladeDmg = (wb.isTsunami && (wb.isGold || wb.chainTier >= 2)) ? 2 : 1;
              this._damageBossArmor(en, bladeDmg, wb.x, wb.y);
              this.spawnRipple(wb.x, wb.y, 40, 'rgba(168, 251, 255, 0.85)', 2.4);
              wb.alive = false;
              break;
            }
          }
        }
      }

      // 2. Shatter Boss Sonic Spam Rings on contact!
      if (wb.alive && this.bossSonicRings.length > 0) {
        this._checkSonicRingsAgainstCircle(wb.x, wb.y, 18, 'blade');
      }

      // 3. Detonate neighboring baits (strict depth + per-action budget + non-idle + pufferImmuneTimer!)
      if (wb.alive && wb.chainTier < 3 && (wb.dominoDepth || 0) < MAX_DOMINO_DEPTH && !this._isPlayerIdle()) {
        for (var b = 0; b < this.baits.length; b++) {
          var bait = this.baits[b];
          if (bait.alive && bait.pufferImmuneTimer <= 0 && distSq(wb.x, wb.y, bait.x, bait.y) <= 30 * 30) {
            if (this._consumeAutoVortexBudget(wb.actionId || bait.actionId)) {
              var sp = Math.hypot(wb.vx, wb.vy) || 1;
              this._detonateBait(bait, Math.min(3, wb.chainTier + 1), wb.vx / sp, wb.vy / sp, false, {
                fromPlayer: false,
                dominoDepth: (wb.dominoDepth || 0) + 1,
                isAutoResidual: !!(wb.isAutoResidual || bait.isAutoResidual),
                actionId: wb.actionId || bait.actionId
              });
            }
            wb.alive = false;
            break;
          }
        }
      }

      if (wb.life <= 0 || !wb.alive) {
        this.waterBlades.splice(i, 1);
      }
    }
  };

  CyberPondSim.prototype._stepBossSonicRings = function (dt) {
    for (var i = this.bossSonicRings.length - 1; i >= 0; i--) {
      var ring = this.bossSonicRings[i];
      if (!ring.alive) {
        this.bossSonicRings.splice(i, 1);
        continue;
      }
      ring.r += ring.speed * dt;
      ring.phase += dt * 4.5;

      if (ring.r >= ring.maxR) {
        ring.alive = false;
        this.flood = Math.min(100, this.flood + 3.5);
        this.spawnRipple(ring.x, ring.y, ring.maxR + 18, 'rgba(61, 134, 255, 0.65)', 2.6);
        for (var r = 0; r < ring.botCount; r++) {
          var a = (r / ring.botCount) * Math.PI * 2 + ring.phase;
          var bx = clamp(ring.x + Math.cos(a) * Math.min(ring.r * 0.72, 120), 18, POND_W - 18);
          var by = clamp(ring.y + Math.sin(a) * Math.min(ring.r * 0.72, 120), 18, POND_H - 18);
          var bot = this.spawnEntity('blue', bx, by);
          bot.vx = Math.cos(a) * 95;
          bot.vy = Math.sin(a) * 95;
        }
        this.bossSonicRings.splice(i, 1);
      }
    }
  };

  CyberPondSim.prototype._stepEntities = function (dt) {
    for (var i = this.entities.length - 1; i >= 0; i--) {
      var e = this.entities[i];
      if (!e.alive) {
        this.entities.splice(i, 1);
        continue;
      }

      e.phase += dt * 7.5;
      if (e.sayTimer > 0 && !(e.sayWait > 0)) {
        e.sayTimer = Math.max(0, e.sayTimer - dt);
      }

      if (e.swallowBy) {
        var stillVortex = false;
        for (var vi = 0; vi < this.vortices.length; vi++) {
          if (this.vortices[vi].id === e.swallowBy) {
            stillVortex = true;
            break;
          }
        }
        if (!stillVortex) {
          e.swallowBy = 0;
          e.vortexPull = 0;
        } else {
          e.x = clamp(e.x + e.vx * dt, 10, POND_W - 10);
          e.y = clamp(e.y + e.vy * dt, 10, POND_H - 10);
          e.angle = Math.atan2(e.vy, e.vx);
          continue;
        }
      }

      if (e.type === 'blue' || e.type === 'fat' || e.type === 'influencer') {
        this._stepBotFish(e, dt);
      } else if (e.type === 'koi') {
        this._stepRealKoi(e, dt);
      } else if (e.type === 'puffer') {
        this._stepPuffer(e, dt);
      } else if (e.type === 'fake') {
        this._stepFakeKoi(e, dt);
      } else if (e.type === 'boss') {
        this._stepBoss(e, dt);
      }
    }
  };

  CyberPondSim.prototype._findNearestBait = function (x, y, maxR) {
    var best = null;
    var bestD2 = maxR ? maxR * maxR : 1e12;
    for (var i = 0; i < this.baits.length; i++) {
      var b = this.baits[i];
      if (!b.alive) continue;
      var d2 = distSq(x, y, b.x, b.y);
      if (d2 <= b.radius * b.radius && d2 < bestD2) {
        bestD2 = d2;
        best = b;
      }
    }
    return best;
  };

  CyberPondSim.prototype._stepBotFish = function (e, dt) {
    var isInf = e.type === 'influencer';
    var maxSpd = isInf ? 48 : (e.type === 'fat' ? 54 : 88);
    var bait = this._findNearestBait(e.x, e.y);
    e.isSwarming = !!bait;
    e.ralliedBy = 0;

    if (bait) {
      var dx = bait.x - e.x;
      var dy = bait.y - e.y;
      var d = Math.hypot(dx, dy) || 1;
      var nx = dx / d;
      var ny = dy / d;
      var fatScale = (e.type === 'fat' || isInf) ? (bait.level >= 2 || this.hasSlip('S1') ? 1.35 : 0.45) : 1.0;

      var targetR = isInf ? 46 : (e.type === 'fat' ? 44 : 34);
      var radialPull = (d - targetR) * 4.5 * fatScale;
      var tangentSpd = ((e.type === 'fat' || isInf) ? 68 : 112) * fatScale;
      var desiredVx = nx * clamp(radialPull, -60, 145) - ny * tangentSpd;
      var desiredVy = ny * clamp(radialPull, -60, 145) + nx * tangentSpd;

      e.vx += (desiredVx - e.vx) * Math.min(1, dt * 6.5);
      e.vy += (desiredVy - e.vy) * Math.min(1, dt * 6.5);
    } else if (isInf) {
      // Charismatic lantern-crest patrol through mid-pond to rally a juicy bot swarm!
      var pt = this.time * 0.52 + e.id * 0.7;
      var tx = POND_W * 0.5 + Math.sin(pt) * 102;
      var ty = POND_H * 0.5 + Math.cos(pt * 0.85) * 115;
      var idX = tx - e.x;
      var idY = ty - e.y;
      var idL = Math.hypot(idX, idY) || 1;
      e.vx += ((idX / idL) * maxSpd - e.vx) * dt * 2.4;
      e.vy += ((idY / idL) * maxSpd - e.vy) * dt * 2.4;
    } else {
      // Check if rallied by a charismatic Lantern-Crest Influencer fish!
      var rallyLeader = null;
      if (e.type === 'blue') {
        var bestLD2 = 118 * 118;
        for (var ri = 0; ri < this.entities.length; ri++) {
          var cand = this.entities[ri];
          if (!cand.alive || cand.type !== 'influencer' || cand.swallowBy) continue;
          var ld2 = distSq(e.x, e.y, cand.x, cand.y);
          if (ld2 < bestLD2) {
            bestLD2 = ld2;
            rallyLeader = cand;
          }
        }
      }

      if (rallyLeader) {
        e.ralliedBy = rallyLeader.id;
        var rdx = rallyLeader.x - e.x;
        var rdy = rallyLeader.y - e.y;
        var rd = Math.hypot(rdx, rdy) || 1;
        var rnx = rdx / rd;
        var rny = rdy / rd;
        var orbitTarget = 38;
        var rPull = (rd - orbitTarget) * 3.8;
        var rTang = 78;
        var rvx = rnx * clamp(rPull, -48, 125) - rny * rTang;
        var rvy = rny * clamp(rPull, -48, 125) + rnx * rTang;
        e.vx += (rvx - e.vx) * Math.min(1, dt * 5.2);
        e.vy += (rvy - e.vy) * Math.min(1, dt * 5.2);
      } else {
        var wanderAng = e.angle + Math.sin(e.phase * 0.35 + e.id) * 1.1 * dt;
        e.vx += (Math.cos(wanderAng) * (maxSpd * 0.72) - e.vx) * dt * 2.2;
        e.vy += (Math.sin(wanderAng) * (maxSpd * 0.72) - e.vy) * dt * 2.2;
      }
    }

    for (var j = 0; j < this.entities.length; j++) {
      var o = this.entities[j];
      if (o === e || !o.alive || o.type === 'koi' || o.type === 'boss') continue;
      var sx = e.x - o.x;
      var sy = e.y - o.y;
      var sd2 = sx * sx + sy * sy;
      var minD = e.radius + o.radius + 3;
      if (sd2 > 0.1 && sd2 < minD * minD) {
        var sd = Math.sqrt(sd2);
        var push = (minD - sd) * 3.8;
        e.vx += (sx / sd) * push * dt * 14;
        e.vy += (sy / sd) * push * dt * 14;
      }
    }

    var spd = Math.hypot(e.vx, e.vy);
    var limit = bait ? maxSpd * 1.35 : maxSpd;
    if (spd > limit) {
      e.vx = (e.vx / spd) * limit;
      e.vy = (e.vy / spd) * limit;
    }

    if (this.hasCurrent()) {
      var cf = this.getCurrentForceAt(e.x, e.y);
      e.x += (e.vx + cf.fx * 0.72) * dt;
      e.y += (e.vy + cf.fy * 0.72) * dt;
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    this._bounceBounds(e, e.radius + 6);
    e.angle = Math.atan2(e.vy, e.vx);
  };

  CyberPondSim.prototype._stepRealKoi = function (e, dt) {
    if (e.diveTimer > 0) e.diveTimer = Math.max(0, e.diveTimer - dt);
    if (e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
    e.sweatPhase += dt * 6;

    var crowdCount = 0;
    var repX = 0;
    var repY = 0;

    for (var i = 0; i < this.entities.length; i++) {
      var o = this.entities[i];
      if (!o.alive || o === e || o.type === 'koi') continue;
      var dx = e.x - o.x;
      var dy = e.y - o.y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= 54 * 54) crowdCount++;
      if (d2 > 1 && d2 < 130 * 130) {
        var d = Math.sqrt(d2);
        var w = (130 - d) / 130;
        repX += (dx / d) * w * 165;
        repY += (dy / d) * w * 165;
      }
    }

    var baitRepMul = this.hasSlip('S1') ? 2.1 : 1.15;
    for (var b = 0; b < this.baits.length; b++) {
      var bt = this.baits[b];
      if (!bt.alive) continue;
      var bdx = e.x - bt.x;
      var bdy = e.y - bt.y;
      var bd2 = bdx * bdx + bdy * bdy;
      if (bd2 > 1 && bd2 < 165 * 165) {
        var bd = Math.sqrt(bd2);
        var bw = (165 - bd) / 165;
        repX += (bdx / bd) * bw * 130 * baitRepMul;
        repY += (bdy / bd) * bw * 130 * baitRepMul;
      }
    }

    e.cleanSolo = (crowdCount <= 1) && (e.diveTimer <= 0);

    var edgeMargin = 46;
    if (Math.hypot(repX, repY) > 28) {
      if (e.x < edgeMargin && repX < 0) {
        repY += (e.y < POND_H * 0.5 ? 1 : -1) * 145;
        repX = Math.max(repX, 30);
      } else if (e.x > POND_W - edgeMargin && repX > 0) {
        repY += (e.y < POND_H * 0.5 ? 1 : -1) * 145;
        repX = Math.min(repX, -30);
      }
      if (e.y < edgeMargin && repY < 0) {
        repX += (e.x < POND_W * 0.5 ? 1 : -1) * 145;
        repY = Math.max(repY, 30);
      } else if (e.y > POND_H - edgeMargin && repY > 0) {
        repX += (e.x < POND_W * 0.5 ? 1 : -1) * 145;
        repY = Math.min(repY, -30);
      }
    }

    var nearLotus = LOTUS_CORNERS[e.id % LOTUS_CORNERS.length];
    var anchorX = nearLotus.x < POND_W * 0.5 ? 88 : (POND_W - 88);
    var anchorY = nearLotus.y < POND_H * 0.5 ? 156 : (POND_H - 104);
    var lx = anchorX - e.x;
    var ly = anchorY - e.y;

    // Soft-repel Koi away from all 4 corner lily pad centers so it NEVER hides under leaves!
    for (var lc = 0; lc < LOTUS_CORNERS.length; lc++) {
      var pad = LOTUS_CORNERS[lc];
      var pdx = e.x - pad.x;
      var pdy = e.y - pad.y;
      var minClear = pad.r + 34;
      var pd2 = pdx * pdx + pdy * pdy;
      if (pd2 > 0.5 && pd2 < minClear * minClear) {
        var pd = Math.sqrt(pd2);
        var pw = (minClear - pd) / minClear;
        repX += (pdx / pd) * pw * 185;
        repY += (pdy / pd) * pw * 185;
      }
    }

    var desiredVx = repX + lx * 0.32 + Math.cos(e.phase * 0.4) * 26;
    var desiredVy = repY + ly * 0.32 + Math.sin(e.phase * 0.4) * 26;
    var maxSpd = e.diveTimer > 0 ? 115 : (e.cleanSolo ? 68 : 98);
    var dSpd = Math.hypot(desiredVx, desiredVy);
    if (dSpd > maxSpd) {
      desiredVx = (desiredVx / dSpd) * maxSpd;
      desiredVy = (desiredVy / dSpd) * maxSpd;
    }

    e.vx += (desiredVx - e.vx) * Math.min(1, dt * 4.2);
    e.vy += (desiredVy - e.vy) * Math.min(1, dt * 4.2);
    if (this.hasCurrent()) {
      var kcf = this.getCurrentForceAt(e.x, e.y);
      e.x += (e.vx + kcf.fx * 0.30) * dt;
      e.y += (e.vy + kcf.fy * 0.30) * dt;
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    // Keep Real Koi clear of top wave banner during gameplay, while gliding freely over calligraphic title art!
    var minKoiY = this.mode === 'title' ? 42 : 94;
    var maxKoiY = this.mode === 'title' ? (POND_H - 96) : (POND_H - 52);
    if (e.x < 36) { e.x = 36; e.vx = Math.abs(e.vx); }
    else if (e.x > POND_W - 36) { e.x = POND_W - 36; e.vx = -Math.abs(e.vx); }
    if (e.y < minKoiY) { e.y = minKoiY; e.vy = Math.abs(e.vy); }
    else if (e.y > maxKoiY) { e.y = maxKoiY; e.vy = -Math.abs(e.vy); }
    e.angle = Math.atan2(e.vy, e.vx);

    if (e.spine.length > 0) {
      var spacing = 4.2;
      e.spine[0].x = e.x;
      e.spine[0].y = e.y;
      if (e.spine.length > 1) {
        var followK = Math.min(1, dt * 18);
        e.spine[1].x += (e.x - Math.cos(e.angle) * spacing - e.spine[1].x) * followK;
        e.spine[1].y += (e.y - Math.sin(e.angle) * spacing - e.spine[1].y) * followK;
      }
      for (var s = 1; s < e.spine.length; s++) {
        var prev = e.spine[s - 1];
        var seg = e.spine[s];
        var sdx = seg.x - prev.x;
        var sdy = seg.y - prev.y;
        var slen = Math.hypot(sdx, sdy) || 1;
        seg.x = prev.x + (sdx / slen) * spacing;
        seg.y = prev.y + (sdy / slen) * spacing;
      }
    }
  };

  CyberPondSim.prototype._stepPuffer = function (e, dt) {
    if (e.puffSquash > 0) {
      e.puffSquash = Math.max(0, e.puffSquash - dt * 2.6);
    }
    if (e.pinballTimer > 0) {
      e.pinballTimer -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      var bounced = false;
      if (e.x < 16 || e.x > POND_W - 16) {
        e.x = clamp(e.x, 16, POND_W - 16);
        e.vx = -e.vx;
        bounced = true;
      }
      if (e.y < 16 || e.y > POND_H - 16) {
        e.y = clamp(e.y, 16, POND_H - 16);
        e.vy = -e.vy;
        bounced = true;
      }
      if (bounced) {
        e.bounceCount++;
        e.puffSquash = 1.0;
        this.spawnRipple(e.x, e.y, 48, e.sourMode ? 'rgba(217, 240, 77, 0.85)' : 'rgba(255, 174, 82, 0.75)', 2.4);
        this.emit('pufferBounce', { bounceIdx: e.bounceCount, sour: e.sourMode });

        // R_S4_S5 wall-bounce mini shockwave (non-recursive splash only, disabled when idle!)
        if (e.sourMode && this.hasResonance('R_S4_S5') && !this._isPlayerIdle()) {
          this.shockwaves.push({
            x: e.x,
            y: e.y,
            r: 10,
            maxR: 115,
            speed: 390,
            chainTier: 2,
            dominoDepth: MAX_DOMINO_DEPTH,
            isAutoResidual: true,
            fromPlayer: !!e.fromPlayer,
            actionId: e.actionId || 0,
            isGold: false,
            isLimeWave: true,
            bounced: true,
            hitBossIds: {},
            hitPufferIds: {},
            alive: true
          });
        }

        if (e.bounceCount >= (e.maxBounces || 3)) {
          e.pinballTimer = 0;
        }
      }

      // Check Boss Sonic Spam Ring shatter by pinball puffer!
      if (this.bossSonicRings.length > 0) {
        this._checkSonicRingsAgainstCircle(e.x, e.y, e.radius + 10, 'puffer');
      }

      var isCannon = e.sourMode && this.hasResonance('R_S1_S4');
      var hitPad = isCannon ? 14 : 4;
      for (var i = 0; i < this.entities.length; i++) {
        var o = this.entities[i];
        if (!o.alive || o === e || o.type === 'koi') continue;
        var hitRad = e.radius + o.radius + hitPad;
        if (distSq(e.x, e.y, o.x, o.y) <= hitRad * hitRad) {
          if (o.type === 'boss') {
            if (o.armor > 0) {
              var dmg = isCannon ? 2 : 1;
              if (this._damageBossArmor(o, dmg, e.x, e.y)) {
                e.vx = -e.vx;
                e.vy = -e.vy;
              }
            }
          } else if (o.type === 'blue' || o.type === 'fat' || o.type === 'influencer' || o.type === 'fake') {
            o.alive = false;
            e.pinballHits++;
            e.puffSquash = Math.max(e.puffSquash, 0.72);
            this.stats.blueCleared++;
            if (o.type === 'influencer') {
              this._triggerInfluencerJackpot(o, o.x, o.y, 2);
            }
            if (e.fromPlayer || !this._isPlayerIdle()) {
              this._awardScore(55 * this.multiplier, { isSweep: true });
              this._addFever(1.5);
            }
            this.emit('fishSwallow', { chainTier: 2, type: o.type, count: e.pinballHits });
            for (var p = 0; p < 4; p++) {
              var a = Math.random() * Math.PI * 2;
              this.spawnParticle(o.x, o.y, Math.cos(a) * 90, Math.sin(a) * 90, 3, isCannon ? '#ff8b4d' : '#3d86ff', 0.35, 'dot');
            }
            // R_S4_S5 Resonance: max 1 auto-residual bait per player-triggered sour puffer (never recursive / never idle!)
            if (
              e.sourMode &&
              this.hasResonance('R_S4_S5') &&
              !e.fromAutoResidual &&
              !this._isPlayerIdle() &&
              e.echoDrops < 1 &&
              e.pinballHits % 4 === 0 &&
              this._countEchoBaits() < 2
            ) {
              e.echoDrops++;
              var echoLv = this.hasResonance('R_S2_S5') ? 2 : 1;
              this._createBait(e.x, e.y, echoLv, 1, false, 0.35, true, e.actionId);
              this.spawnFloatingText(e.x, e.y - 16, '酸辣副窝！', '#d9f04d', 0.96);
            }
          }
        }
      }

      // Detonate baits (strictly bounded per launch & non-idle so R_S4_S5 NEVER self-chains infinitely!)
      if (e.detonationsLeft > 0 && !this._isPlayerIdle()) {
        for (var b = 0; b < this.baits.length; b++) {
          var bt = this.baits[b];
          if (bt.alive && bt.pufferImmuneTimer <= 0 && distSq(e.x, e.y, bt.x, bt.y) <= 28 * 28) {
            if (this._consumeAutoVortexBudget(e.actionId || bt.actionId)) {
              e.detonationsLeft--;
              var sp = Math.hypot(e.vx, e.vy) || 1;
              this._detonateBait(bt, 2, e.vx / sp, e.vy / sp, false, {
                fromPlayer: false,
                dominoDepth: 1,
                isAutoResidual: !!(e.fromAutoResidual || bt.isAutoResidual),
                actionId: e.actionId || bt.actionId
              });
              break;
            }
          }
        }
      }

      e.angle = Math.atan2(e.vy, e.vx);
      if (e.pinballTimer <= 0) {
        e.alive = false;
        this.spawnRipple(e.x, e.y, 52, 'rgba(217, 240, 77, 0.7)', 2.4);
      }
      return;
    }

    if (e.armTimer > 0) {
      e.armTimer -= dt;
      e.vx *= 0.9;
      e.vy *= 0.9;
      if (e.armTimer <= 0) {
        e.alive = false;
        this.flood = Math.min(100, this.flood + 14);
        this.shakeTimer = 0.28;
        this.shakeMag = 7.5;
        this.spawnRipple(e.x, e.y, 115, 'rgba(224, 74, 36, 0.9)', 3.6);
        this.spawnStamp(e.x, e.y, '河豚炸塘！', '#e04a24');
        this.spawnFloatingText(e.x, e.y + 22, '+14% 水位', '#ff7b52', 1.1);
        this.emit('pufferBoom', {});

        for (var bi = 0; bi < this.baits.length; bi++) {
          if (this.baits[bi].id === e.armBaitId) this.baits[bi].alive = false;
        }
        for (var ei = 0; ei < this.entities.length; ei++) {
          var en = this.entities[ei];
          if (!en.alive || en === e) continue;
          var d = Math.hypot(en.x - e.x, en.y - e.y) || 1;
          if (d < 130) {
            en.vx += ((en.x - e.x) / d) * 240;
            en.vy += ((en.y - e.y) / d) * 240;
          }
        }
        for (var sp = 0; sp < 14; sp++) {
          var a2 = (sp / 14) * Math.PI * 2;
          this.spawnParticle(e.x, e.y, Math.cos(a2) * randRange(65, 145), Math.sin(a2) * randRange(65, 145), 3.6, sp % 2 === 0 ? '#e04a24' : '#1b2224', 0.55, 'spark');
        }
      }
      return;
    }

    var bait = this._findNearestBait(e.x, e.y);
    if (bait) {
      var dx = bait.x - e.x;
      var dy = bait.y - e.y;
      var dist = Math.hypot(dx, dy) || 1;
      e.vx += ((dx / dist) * 76 - e.vx) * dt * 4.5;
      e.vy += ((dy / dist) * 76 - e.vy) * dt * 4.5;
      if (dist <= 26) {
        if (this.hasSlip('S4') && !this._isPlayerIdle()) {
          var ang = Math.atan2(dy, dx) + Math.PI * 0.72;
          this._launchPufferPinball(e, Math.cos(ang), Math.sin(ang), true, {
            fromPlayer: !bait.isAutoResidual,
            fromAutoResidual: !!bait.isAutoResidual,
            actionId: bait.actionId
          });
        } else {
          e.armTimer = 0.65;
          e.armBaitId = bait.id;
          e.puffSquash = 1.0;
          this.emit('pufferArm', {});
        }
      }
    } else {
      var wa = e.angle + Math.sin(e.phase * 0.4) * 1.2 * dt;
      e.vx += (Math.cos(wa) * 48 - e.vx) * dt * 2.5;
      e.vy += (Math.sin(wa) * 48 - e.vy) * dt * 2.5;
    }

    if (this.hasCurrent()) {
      var pcf = this.getCurrentForceAt(e.x, e.y);
      e.x += (e.vx + pcf.fx * 0.65) * dt;
      e.y += (e.vy + pcf.fy * 0.65) * dt;
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    this._bounceBounds(e, 18);
    e.angle = Math.atan2(e.vy, e.vx);
  };

  CyberPondSim.prototype._stepFakeKoi = function (e, dt) {
    if (e.fakeState === 'mocking') {
      e.mockTimer -= dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      this._bounceBounds(e, 18);
      e.angle = Math.atan2(e.vy, e.vx);
      if (e.mockTimer <= 0) e.fakeState = 'disguised';
      return;
    }

    if (e.fakeState === 'disguised') {
      // 三档 AI 味定期露馅气泡（首次伪人教学框在场时暂缓、同屏最多 1 条自动开口且不复读）
      var suppressChatter = (this.fakeToast && this.fakeToast.timer > 0) || (this.guide && this.guide.enabled && !this.guide.baited);
      if (e.sayTimer <= 0 && this.mode === 'playing' && !suppressChatter) {
        e.sayCooldown = (e.sayCooldown || 2.0) - dt;
        if (e.sayCooldown <= 0) {
          var speakingNow = 0;
          var usedLines = {};
          for (var si = 0; si < this.entities.length; si++) {
            var se = this.entities[si];
            if (se.alive && se !== e && se.sayTimer > 0 && se.say) {
              if (se.fakeState === 'disguised') speakingNow++;
              usedLines[se.say] = true;
            }
          }
          if (speakingNow >= 1) {
            e.sayCooldown = randRange(1.2, 2.2);
          } else {
            var tier = this.wave <= 2 ? 0 : (this.wave <= 4 ? 1 : 2);
            var pool = AI_BOT_LINES[tier];
            var avail = [];
            for (var pi = 0; pi < pool.length; pi++) {
              if (!usedLines[pool[pi]]) avail.push(pool[pi]);
            }
            e.say = pickOne(avail.length > 0 ? avail : pool);
            e.sayTimer = 2.35;
            e.sayCooldown = randRange(3.6, 5.4);
            this.emit('fakeChatter', { tier: tier });
          }
        }
      }
      var seenBait = this._findNearestBait(e.x, e.y, 170);
      if (seenBait) {
        e.fakeState = 'staring';
        e.stareTimer = 0.18;
        e.targetBaitId = seenBait.id;
        e.vx = 0;
        e.vy = 0;
        e.angle = Math.atan2(seenBait.y - e.y, seenBait.x - e.x);
        return;
      }

      var repX = 0;
      var repY = 0;
      for (var i = 0; i < this.entities.length; i++) {
        var o = this.entities[i];
        if (!o.alive || o === e) continue;
        var d2 = distSq(e.x, e.y, o.x, o.y);
        if (d2 > 1 && d2 < 95 * 95) {
          var d = Math.sqrt(d2);
          repX += ((e.x - o.x) / d) * 65;
          repY += ((e.y - o.y) / d) * 65;
        }
      }
      var wa = e.angle + Math.sin(e.phase * 0.5) * 0.8 * dt;
      e.vx += (Math.cos(wa) * 52 + repX - e.vx) * dt * 3;
      e.vy += (Math.sin(wa) * 52 + repY - e.vy) * dt * 3;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < 30) { e.x = 30; e.vx = Math.abs(e.vx); }
      else if (e.x > POND_W - 30) { e.x = POND_W - 30; e.vx = -Math.abs(e.vx); }
      if (e.y < 92) { e.y = 92; e.vy = Math.abs(e.vy); }
      else if (e.y > POND_H - 46) { e.y = POND_H - 46; e.vy = -Math.abs(e.vy); }
      e.angle = Math.atan2(e.vy, e.vx);
      return;
    }

    if (e.fakeState === 'staring') {
      e.stareTimer -= dt;
      if (e.stareTimer <= 0) {
        e.fakeState = 'rushing';
      }
      return;
    }

    if (e.fakeState === 'rushing') {
      var target = null;
      for (var b = 0; b < this.baits.length; b++) {
        if (this.baits[b].alive && this.baits[b].id === e.targetBaitId) {
          target = this.baits[b];
          break;
        }
      }
      if (!target) target = this._findNearestBait(e.x, e.y, 220);
      if (!target) {
        e.fakeState = 'disguised';
        return;
      }
      var dx = target.x - e.x;
      var dy = target.y - e.y;
      var dist = Math.hypot(dx, dy) || 1;
      e.vx = (dx / dist) * 185;
      e.vy = (dy / dist) * 185;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.angle = Math.atan2(e.vy, e.vx);

      if (dist < 26) {
        this._exposeFakeKoi(e, target);
      }
    }
  };

  CyberPondSim.prototype._stepDualHintCue = function (dt) {
    var cue = this.dualHintCue;
    if (!cue) return;
    if (this.stats.dualClears > 0) {
      cue.shown = true;
      cue.timer = 0;
      return;
    }
    if (cue.timer > 0) {
      cue.timer = Math.max(0, cue.timer - dt);
      var bLive = null;
      var kLive = null;
      for (var bi = 0; bi < this.baits.length; bi++) {
        if (this.baits[bi].alive && this.baits[bi].id === cue.baitId) { bLive = this.baits[bi]; break; }
      }
      for (var ki = 0; ki < this.entities.length; ki++) {
        var ke = this.entities[ki];
        if (ke.alive && ke.type === 'koi' && ke.id === cue.koiId && ke.diveTimer <= 0 && (ke.cleanSolo || ke.shieldTimer > 0)) {
          kLive = ke;
          break;
        }
      }
      if (bLive && kLive) {
        cue.bx = bLive.x;
        cue.by = bLive.y;
        cue.kx = kLive.x;
        cue.ky = kLive.y;
      } else {
        cue.timer = Math.min(cue.timer, 0.14);
      }
      return;
    }
    if (this.wave === 1 && this.w1VortexCount >= 1 && !cue.shown && this.waveFinishTimer < 0) {
      var bestPair = null;
      var bestD2 = 250 * 250;
      for (var i = 0; i < this.baits.length; i++) {
        var b = this.baits[i];
        if (!b.alive || !(b.boiling || b.orbitCount >= 5)) continue;
        for (var j = 0; j < this.entities.length; j++) {
          var k = this.entities[j];
          if (!k.alive || k.type !== 'koi' || k.diveTimer > 0) continue;
          if (!(k.cleanSolo || k.shieldTimer > 0)) continue;
          var d2 = distSq(b.x, b.y, k.x, k.y);
          if (d2 <= bestD2) {
            bestD2 = d2;
            bestPair = { b: b, k: k };
          }
        }
      }
      if (bestPair) {
        cue.shown = true;
        cue.timer = 1.35;
        cue.maxTimer = 1.35;
        cue.baitId = bestPair.b.id;
        cue.koiId = bestPair.k.id;
        cue.bx = bestPair.b.x;
        cue.by = bestPair.b.y;
        cue.kx = bestPair.k.x;
        cue.ky = bestPair.k.y;
      }
    }
  };

  CyberPondSim.prototype._stepBoss = function (e, dt) {
    if (e.hurtFlash > 0) e.hurtFlash = Math.max(0, e.hurtFlash - dt);
    if (e.hitCooldown > 0) e.hitCooldown = Math.max(0, e.hitCooldown - dt);
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.vx *= 0.92;
      e.vy *= 0.92;
      e.x = clamp(e.x + e.vx * dt, 48, POND_W - 48);
      e.y = clamp(e.y + e.vy * dt, 58, POND_H - 58);
      return;
    }

    // Endless W12+ Disguised Pond-King («伪装大塘王»): blows disguise on nearby white rice bait & summons 2 mini-impostors until exposed!
    if (e.disguised) {
      var nearRice = this._findNearestBait(e.x, e.y, 160);
      if (nearRice) {
        this._exposeDisguisedBoss(e, nearRice);
        return;
      }
      e.summonTimer -= dt;
      if (e.summonTimer <= 0) {
        e.summonTimer = 5.4;
        var need = Math.max(0, 2 - this._countType('fake'));
        for (var si = 0; si < need; si++) {
          var side = si === 0 ? -1 : 1;
          var fx = clamp(e.x + side * 66, 36, POND_W - 36);
          var fy = clamp(e.y + 42, 98, POND_H - 54);
          var nf = this.spawnEntity('fake', fx, fy);
          this.spawnRipple(nf.x, nf.y, 42, 'rgba(255, 209, 71, 0.72)', 2.0);
        }
        if (need > 0) {
          this.spawnFloatingText(e.x, e.y - 48, '伪塘王召伪人 · 丢白米验真！', '#ffd147', 0.94);
        }
      }
    }

    var t = this.time * 0.55;
    var tx = POND_W * 0.5 + Math.sin(t) * 105;
    var ty = POND_H * 0.44 + Math.sin(t * 2) * 95;
    var dx = tx - e.x;
    var dy = ty - e.y;
    e.vx += (dx * 1.4 - e.vx) * dt * 2.2;
    e.vy += (dy * 1.4 - e.vy) * dt * 2.2;
    e.x = clamp(e.x + e.vx * dt, 48, POND_W - 48);
    e.y = clamp(e.y + e.vy * dt, 58, POND_H - 58);
    if (Math.hypot(e.vx, e.vy) > 4) {
      e.angle = Math.atan2(e.vy, e.vx);
    }

    // Brass Megaphone launches Shatterable Expanding Sonic Spam Ring (paced & capped for Endless W9+!)
    if (e.armor > 0) {
      var endlessExtra = Math.max(0, this.wave - 6);
      if (e.telegraphTimer > 0) {
        e.telegraphTimer -= dt;
        if (e.telegraphTimer <= 0) {
          if (this.bossSonicRings.length < 2) {
            this.bossSonicRings.push({
              id: this.uid++,
              bossId: e.id,
              x: e.x,
              y: e.y,
              r: 40,
              maxR: 168,
              speed: Math.min(110, 92 + endlessExtra * 3),
              botCount: Math.min(6, 5 + (endlessExtra >= 6 ? 1 : 0)),
              phase: this.time,
              alive: true
            });
            this.spawnRipple(e.x, e.y, 96, 'rgba(61, 134, 255, 0.85)', 3.2);
            this.spawnFloatingText(e.x, e.y - 44, '漩涡震碎声环破甲！', '#8bf3ff', 0.92);
            this.emit('bossMegaphone', {});
          }
          e.megaphoneTimer = Math.max(3.5, 4.4 - Math.min(0.9, endlessExtra * 0.15));
        }
      } else {
        e.megaphoneTimer -= dt;
        if (e.megaphoneTimer <= 0) {
          e.telegraphTimer = 0.78;
        }
      }
    }
  };

  CyberPondSim.prototype._bounceBounds = function (e, pad) {
    if (e.x < pad) { e.x = pad; e.vx = Math.abs(e.vx); }
    else if (e.x > POND_W - pad) { e.x = POND_W - pad; e.vx = -Math.abs(e.vx); }
    if (e.y < pad) { e.y = pad; e.vy = Math.abs(e.vy); }
    else if (e.y > POND_H - pad) { e.y = POND_H - pad; e.vy = -Math.abs(e.vy); }
  };

  CyberPondSim.prototype._stepFlyingProps = function (dt) {
    for (var i = 0; i < this.flyingProps.length; i++) {
      var fp = this.flyingProps[i];
      if (!fp.active) continue;
      fp.life -= dt;
      if (fp.life <= 0) {
        fp.active = false;
        continue;
      }
      fp.x += fp.vx * dt;
      fp.y += fp.vy * dt;
      fp.z += fp.vz * dt;
      fp.vz -= 440 * dt;
      if (fp.z < 0) {
        fp.z = 0;
        fp.vz = -fp.vz * 0.35;
        fp.vx *= 0.65;
        fp.vy *= 0.65;
      }
      fp.rot += fp.vrot * dt;
    }
  };

  CyberPondSim.prototype._stepFx = function (dt) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.rot += p.vrot * dt;
    }

    this._stepFlyingProps(dt);

    for (var r = 0; r < this.ripples.length; r++) {
      var rp = this.ripples[r];
      if (!rp.active) continue;
      rp.life -= dt;
      if (rp.life <= 0) {
        rp.active = false;
        continue;
      }
      var prog = 1 - rp.life / rp.maxLife;
      rp.r = 4 + (rp.maxR - 4) * (1 - (1 - prog) * (1 - prog));
    }

    for (var f = 0; f < this.floatingTexts.length; f++) {
      var ft = this.floatingTexts[f];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.95;
    }

    for (var s = this.stamps.length - 1; s >= 0; s--) {
      this.stamps[s].life -= dt;
      if (this.stamps[s].life <= 0) this.stamps.splice(s, 1);
    }

    for (var rk = 0; rk < this.rescuedKoi.length; rk++) {
      var k = this.rescuedKoi[rk];
      k.angle += k.speed * dt;
      k.phase += dt * 7;
    }
  };

  root.CyberPondSim = CyberPondSim;
})(typeof window !== 'undefined' ? window : globalThis);

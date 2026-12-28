/* 五塘图灵鉴真核心模块：保留青瓷爆涡清蓝鱼爽感与竹签共振，
 * 同时将「捞活人」升级为真·图灵辨认（眼力 3 格 + 捞错洗牌 + 水痕轨迹 + 开口说话）。 */
(function (root) {
  'use strict';

  var Sim = root.CyberPondSim;
  if (!Sim) return;

  var W = 360;
  var H = 480;
  var TAU = Math.PI * 2;

  var CFG = {
    TAP_R: 28,
    LIVES: 3,
    WRONG_FLOOD: 12,
    RIGHT_FLOOD: 12,
    FLEE_R: 132,
    SPEED: 50,
    SCOOP_CD: 0.50
  };

  // 第 4/5 塘「开口说话」话题库：bot[0] 说明书腔 / bot[1] 营销号腔 / bot[2] 滴水不漏空话
  var TALK_TOPICS = [
    {
      q: '食堂怎么样？',
      real: ['二楼阿姨手又抖了', '没吃，睡过了', '青椒炒青椒'],
      bot: [
        ['食堂是校园重要组成部分', '作为一条鱼，我乐意解答', '以下是关于食堂的三点', '总的来说，值得期待'],
        ['家人们，食堂绝绝子', '谁懂啊，好吃到跺脚', '食堂天花板，已三连', '宝子们冲就完事了'],
        ['挺好吃的，推荐试试', '还不错，各有特色', '菜品丰富，价格合适', '味道可以，会再来']
      ]
    },
    {
      q: '昨晚几点睡的？',
      real: ['没睡，在抢课', '三点，然后又饿了', '躺下十二点，后来不知道'],
      bot: [
        ['睡眠对健康非常重要', '建议每天睡够八小时', '作为一条鱼，我不用睡', '早睡早起有三大好处'],
        ['熬夜党集合啦宝子们', '早睡自律，狠狠拿捏', '睡眠自由，谁懂啊', '这一觉真的会谢'],
        ['睡得挺早，状态很好', '差不多正常时间睡的', '最近作息比较规律', '休息得不错，谢谢关心']
      ]
    },
    {
      q: '作业写了吗？',
      real: ['什么作业？', '写了名字', '在等组长发我'],
      bot: [
        ['按时完成作业是好习惯', '我可以帮你列个提纲', '写作业分为以下三步', '很高兴和你聊作业'],
        ['作业搭子在哪里', '写完啦，奖励自己', '学习人狠狠共鸣了', '卷起来，家人们'],
        ['写完了，收获很大', '差不多了，难度适中', '正在写，进展顺利', '按计划完成中']
      ]
    },
    {
      q: '周末干嘛去？',
      real: ['洗衣机里还有衣服', '睡到被自己饿醒', '看室友打游戏'],
      bot: [
        ['周末可以放松身心', '为您推荐五个好去处', '合理安排时间很重要', '祝您周末愉快'],
        ['周末搭子，滴滴', '氛围感周末安排上', '说走就走，太会玩了', '出片圣地，码住'],
        ['打算出去走走，放松下', '和朋友聚聚，挺期待', '看看书，充实自己', '安排了一些活动']
      ]
    },
    {
      q: '这雨啥时候停？',
      real: ['我伞又被人拿了', '鞋湿了，就一只', '不知道，我在水里'],
      bot: [
        ['降雨是一种自然现象', '建议关注天气预报', '雨的形成有多种原因', '出门请记得带伞'],
        ['雨天氛围感拉满', '下雨天和奶茶更配哦', '听雨，治愈了谁', '雨天出片，速冲'],
        ['应该快停了，别担心', '下雨也挺舒服的', '雨天适合在家休息', '过一会儿就好了']
      ]
    },
    {
      q: '你是活人吗？',
      real: ['你先说你是不是', '上完早八就不是了', '？'],
      bot: [
        ['我是一条友好的鱼', '作为一条鱼，没有情绪', '这是个有趣的问题', '很抱歉，我无法回答'],
        ['活人感，狠狠拿捏住', '是活人呀宝，互关吗', '活人一枚，已三连', '活人感天花板来了'],
        ['当然是活人啦，哈哈', '是的，我是真实的人', '肯定是啊，怎么了', '哈哈，当然是真人']
      ]
    },
    {
      q: '最近忙什么？',
      real: ['在找我的饭卡', '在等一个人回消息', '忙着不想论文'],
      bot: [
        ['我一直在为您服务', '忙碌是一种生活态度', '我可以帮你规划时间', '时间管理有四个象限'],
        ['忙着变美，忙着发光', '沉浸式忙碌的一天', '主打一个充实', '搞事业，冲呀'],
        ['比较忙，但很充实', '忙学习，也忙生活', '在提升自己，加油', '一切都挺顺利的']
      ]
    },
    {
      q: '有啥想说的？',
      real: ['妈，生活费……发错了', '空调遥控器在谁那', '没有。真没有。'],
      bot: [
        ['感谢您的提问', '希望我的回答有帮助', '沟通是心灵的桥梁', '请问还有其他问题吗'],
        ['点点关注不迷路', '看到这条的都会好运', '评论区集合啦', '扣 1 领取好运'],
        ['祝大家都开开心心', '每天都是新的一天', '生活需要仪式感', '希望一切都好']
      ]
    }
  ];

  var BOT_AUTOREPLY = [
    '已转人工，前方排队 999 位',
    '亲，在的呢～',
    '感谢投喂，已自动回复',
    '您好，请问有什么可以帮您',
    '哈哈哈说得太对了',
    '收到收到收到'
  ];

  var LOOP_PATHS = [
    function (p) { return [Math.sin(p) * 1.22, Math.sin(p * 2) * 0.62]; },
    function (p) { return [Math.cos(p) * 1.12, Math.sin(p) * 0.68]; },
    function (p) { var r = 0.90 + 0.24 * Math.cos(3 * p); return [Math.cos(p) * r, Math.sin(p) * r]; }
  ];

  // 五塘十二轮递进曲线（兼顾爆涡清蓝鱼节奏与竹签过塘奖励）
  var TUR_WAVES = [
    {
      wave: 1, shortName: '一塘·抢米', name: '见米就抢',
      tip: '假鱼见米就抢，真活人嫌吵会躲',
      moodIndex: 0, pickAfter: true, pickMode: 'slip',
      spawnRate: 1.45, cap: 24,
      batches: [
        { bots: ['grab', 'grab'], trail: 2.6 },
        { bots: ['grab', 'grab', 'grab'], trail: 2.4 }
      ]
    },
    {
      wave: 2, shortName: '二塘·同步', name: '复制粘贴',
      tip: '假鱼共用一个脑子，水痕走平行线',
      moodIndex: 1, pickAfter: true, pickMode: 'slip',
      spawnRate: 1.68, cap: 28,
      batches: [
        { bots: ['sync', 'sync', 'sync'], trail: 5.0, twin: true },
        { bots: ['sync', 'sync', 'sync'], trail: 3.8 },
        { bots: ['sync', 'sync', 'sync', 'sync'], trail: 2.2, sly: true }
      ]
    },
    {
      wave: 3, shortName: '三塘·绕圈', name: '循环播放',
      tip: '假鱼永远绕同一圈，看水痕画闭环',
      moodIndex: 2, pickAfter: true, pickMode: 'slip',
      spawnRate: 1.80, cap: 30,
      batches: [
        { bots: ['loop', 'loop'], trail: 6.4 },
        { bots: ['loop', 'loop', 'loop'], trail: 3.8, sly: true }
      ]
    },
    {
      wave: 4, shortName: '四塘·说话', name: '开口说话',
      tip: '丢米抛话题：AI什么都懂，活人只顾自己',
      moodIndex: 4, pickAfter: true, pickMode: 'finalResonance',
      spawnRate: 1.55, cap: 26,
      batches: [
        { bots: ['talk', 'talk'], trail: 1.6, tier: 0 },
        { bots: ['talk', 'talk', 'talk'], trail: 1.6, tier: 1 },
        { bots: ['talk', 'talk', 'talk'], trail: 1.6, tier: 2 }
      ]
    },
    {
      wave: 5, shortName: '五塘·满月', name: '都说自己是活人',
      tip: '五塘终试无提示，借月色与水痕鉴真',
      moodIndex: 5, pickAfter: false, pickMode: 'slip',
      spawnRate: 1.95, cap: 32,
      batches: [
        { bots: ['grab', 'sync', 'sync', 'loop'], trail: 2.4 },
        { bots: ['sync', 'sync', 'loop', 'talk'], trail: 2.0, sly: true, tier: 2, isFinale: true }
      ]
    }
  ];

  // 适配图灵清塘的四枚真实有效塘令
  var TUR_MUTATORS = {
    standard: { id: 'standard', name: '常规鉴真', short: '常规', bonusMult: 1.0, badge: '标准', desc: '五塘十二轮 · 眼力三格 · 水痕循序收紧' },
    pinball: { id: 'pinball', name: '疾水清流', short: '疾流', bonusMult: 1.2, badge: '+20%', desc: '蓝鱼增涌 +30% · 爆涡吸域加大 · 得分+20%' },
    blindbox: { id: 'blindbox', name: '高手鉴人', short: '高手', bonusMult: 1.25, badge: '+25%', desc: '眼力仅两格 · 水痕减半 · 假鱼更狡猾 · 得分+25%' },
    turbo: { id: 'turbo', name: '极速险沸', short: '险沸', bonusMult: 1.3, badge: '+30%', desc: '初始水位高企 · 边控险沸边辨活人 · 得分+30%' }
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(arr) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }
  function turnDelta(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }
  function wrap(name, fn) {
    var orig = Sim.prototype[name];
    Sim.prototype[name] = fn(orig);
  }

  // ---------- 初始化与塘令 ----------
  wrap('setMutator', function () {
    return function (id) {
      this.MUTATORS = TUR_MUTATORS;
      this.mutatorId = TUR_MUTATORS[id] ? id : 'standard';
      return TUR_MUTATORS[this.mutatorId];
    };
  });

  Sim.prototype.getMutator = function () {
    return TUR_MUTATORS[this.mutatorId] || TUR_MUTATORS.standard;
  };

  wrap('resetWorld', function (orig) {
    return function (mode) {
      this.MUTATORS = TUR_MUTATORS;
      var hard = this.mutatorId === 'blindbox';
      var maxLives = hard ? 2 : CFG.LIVES;
      this.tur = {
        hard: hard,
        lives: maxLives,
        maxLives: maxLives,
        batch: 0,
        phase: 'idle',
        timer: 0,
        scoopCd: 0,
        right: 0,
        wrong: 0,
        probes: 0,
        batchProbes: 0,
        batchWrong: 0,
        oneLook: 0,
        trailLife: 2.6,
        tier: -1,
        sly: false,
        topic: '',
        topicTimer: 0,
        sync: { a: rnd(0, TAU), v: CFG.SPEED, t: 0, look: 0, dart: 0, x: 0, y: 0, seen: 0 },
        talks: shuffle(TALK_TOPICS),
        guide: 'probe',
        guideT: 0,
        swept: false,
        learnt: !!(this.turLearnt || this.tutorialDone)
      };
      orig.call(this, mode);
      if (this.guide) this.guide.enabled = false;
    };
  });

  Sim.prototype.getWaveDef = function (n) {
    var idx = clamp(n, 1, TUR_WAVES.length) - 1;
    var w = TUR_WAVES[idx];
    var isFast = this.mutatorId === 'pinball';
    return {
      wave: w.wave,
      name: w.name,
      shortName: w.shortName,
      tip: w.tip,
      moodIndex: w.moodIndex,
      koiQuota: w.batches.length,
      duration: 32,
      minTime: 0,
      pickAfter: w.pickAfter,
      pickMode: w.pickMode,
      spawnRate: w.spawnRate * (isFast ? 1.28 : 1.0),
      cap: Math.round(w.cap * (isFast ? 1.25 : 1.0)),
      fatChance: w.wave >= 3 ? 0.08 : 0,
      pufferChance: 0,
      fakeChance: 0,
      influencerChance: 0,
      hasCurrent: false,
      hasBoss: false
    };
  };

  Sim.prototype._isTutorialWaterFrozen = function () {
    return this.mode === 'playing' && this.wave === 1 && this.tur && this.tur.right === 0 && !this.tur.hard && !this.tur.learnt;
  };

  Sim.prototype._stepDualHintCue = function () {};

  Sim.prototype._startWave = function (n) {
    if (n > TUR_WAVES.length) {
      this._finishRun('victory');
      return;
    }
    var def = this.getWaveDef(n);
    var tur = this.tur;
    if (n > 1) {
      tur.lives = Math.min(tur.maxLives, tur.lives + 1);
    }
    this.wave = n;
    this.waveTime = 0;
    this.waveKoiRescued = 0;
    this.waveKoiSpawned = 0;
    this.waveFinishTimer = -1;
    this.lastPlayerInputTime = this.time;
    this.waveGraceTimer = n === 1 ? 0 : 1.5;

    if (n === 1 && this.mutatorId === 'turbo') {
      this.flood = 38;
    } else {
      this.flood = Math.max(this.mutatorId === 'turbo' ? 18 : 0, this.flood - (this.mutatorId === 'turbo' ? 8 : 12));
    }

    this.bannerText = '第 ' + n + ' 塘 · ' + def.name;
    this.bannerSub = def.tip;
    this.bannerTimer = n === 1 ? 1.6 : 2.2;
    tur.batch = 0;
    tur.topic = '';
    tur.topicTimer = 0;

    // 清理上一塘可能残留的嫌疑鱼实体，确保每塘阵容纯净
    for (var ci = this.entities.length - 1; ci >= 0; ci--) {
      if (this.entities[ci].suspect) this.entities.splice(ci, 1);
    }

    // 保留上一塘尚未清理的部分蓝鱼，首塘注入基础蓝鱼群营造打窝动感
    if (n === 1) {
      for (var i = 0; i < 8; i++) {
        this.spawnEntity('blue', rnd(48, W - 48), rnd(120, H - 72));
      }
    }

    this._turSpawnBatch();
    this.emit('waveStart', { wave: n, name: def.name, hasBoss: false });
  };

  // ---------- 嫌疑锦鲤布阵 ----------
  function buildSlots(isTalk) {
    var s = [];
    var rows = isTalk ? 3 : 3;
    var cols = isTalk ? 2 : 3;
    var xStart = isTalk ? 98 : 78;
    var xStep = isTalk ? 164 : 102;
    var yStart = 148;
    var yStep = 104;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        s.push({ x: xStart + c * xStep + rnd(-10, 10), y: yStart + r * yStep + rnd(-10, 10) });
      }
    }
    return shuffle(s);
  }

  Sim.prototype._suspects = function () {
    var out = [];
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (e.alive && e.suspect) out.push(e);
    }
    return out;
  };

  Sim.prototype._turSpawnBatch = function () {
    var wDef = TUR_WAVES[clamp(this.wave, 1, TUR_WAVES.length) - 1];
    var tur = this.tur;
    var bDef = wDef.batches[Math.min(tur.batch, wDef.batches.length - 1)];

    tur.trailLife = bDef.trail * (tur.hard ? 0.55 : 1.0);
    tur.tier = bDef.tier === undefined ? -1 : (tur.hard ? 2 : bDef.tier);
    tur.sly = !!(bDef.sly || (tur.hard && this.wave >= 2));
    tur.isFinale = !!bDef.isFinale;
    tur.topic = '';
    tur.topicTimer = 0;

    var kinds = ['real'].concat(bDef.bots);
    var slots = buildSlots(tur.tier >= 0);
    var twinCoat = Math.floor(rnd(0, 5));
    var twinSeed = Math.floor(rnd(1000, 89000));
    var twinMode = !!(bDef.twin && !tur.hard);
    var coats = shuffle([0, 1, 2, 3, 4]);

    for (var i = 0; i < kinds.length; i++) {
      var pt = slots[i % slots.length];
      var kind = kinds[i];
      var e = this.spawnEntity('koi', pt.x, pt.y, { isDragonKoi: false });
      e.suspect = true;
      e.turKind = kind;
      e.isRealHuman = (kind === 'real');
      e.koiCoat = (twinMode && kind !== 'real') ? twinCoat : coats[i % coats.length];
      e.koiSeed = (twinMode && kind !== 'real') ? twinSeed : (Math.floor(rnd(1000, 89000)));
      if (twinMode && kind === 'real' && e.koiCoat === twinCoat) {
        e.koiCoat = (twinCoat + 1) % 5;
      }

      e.home = { x: pt.x, y: pt.y };
      e.loopIdx = i % LOOP_PATHS.length;
      e.loopPhi = rnd(0, TAU);
      e.loopHold = 0;
      e.loopDir = Math.random() < 0.5 ? 1 : -1;
      e.loopDart = 0;
      e.loopDx = 0;
      e.loopDy = 0;

      e.wander = rnd(0, TAU);
      e.wanderT = rnd(0.35, 1.5);
      e.rest = 0;
      e.fleeT = 0;
      e.fleeWait = -1;
      e.sub = 0.65;
      e.tvx = 0;
      e.tvy = 0;
      e.trail = [];
      e.trailT = 0;
      e.say = '';
      e.sayTimer = 0;
      e.sayWait = 0;

      if (kind === 'loop') {
        var lp = LOOP_PATHS[e.loopIdx](e.loopPhi);
        e.x = clamp(e.home.x + lp[0] * 34 * e.loopDir, 40, W - 40);
        e.y = clamp(e.home.y + lp[1] * 34, 112, H - 62);
      }
      for (var s = 0; s < e.spine.length; s++) {
        e.spine[s].x = e.x - Math.cos(e.angle) * s * 4.2;
        e.spine[s].y = e.y - Math.sin(e.angle) * s * 4.2;
      }
    }

    this.entities = shuffle(this.entities);
    tur.sync.look = 0;
    tur.sync.dart = 0;
    tur.sync.t = 0;
    tur.phase = 'live';
    tur.batchProbes = 0;
    tur.batchWrong = 0;
  };

  Sim.prototype._stepWaveSpawner = function (dt) {
    var def = this.getWaveDef(this.wave);
    var tur = this.tur;
    this.waveTime += dt;
    if (tur.scoopCd > 0) tur.scoopCd = Math.max(0, tur.scoopCd - dt);
    if (tur.topicTimer > 0) tur.topicTimer = Math.max(0, tur.topicTimer - dt);
    tur.guideT += dt;

    if (tur.phase === 'reveal') {
      tur.timer -= dt;
      if (tur.timer <= 0) {
        tur.phase = 'idle';
        tur.batch++;
        if (this.waveKoiRescued < def.koiQuota) {
          this._turSpawnBatch();
        }
      }
    }

    this._stepSyncBrain(dt);

    // 蓝鱼水军持续刷屏构成水位压力：逼玩家用白米聚拢 + 直线爆涡清屏降水！
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 1 / def.spawnRate;
      var maxBots = this._isTutorialWaterFrozen() ? 10 : def.cap;
      if (this._countType('blue') + this._countType('fat') < maxBots) {
        this._spawnEdgeBot(def);
      }
    }
  };

  // ---------- 行为引擎：一塘抢米 / 二塘同步 / 三塘绕圈 / 四塘开口 / 五塘混编 ----------
  Sim.prototype._stepSyncBrain = function (dt) {
    var tur = this.tur;
    var s = tur.sync;
    var group = [];
    for (var i = 0; i < this.entities.length; i++) {
      var e = this.entities[i];
      if (e.alive && e.suspect && e.turKind === 'sync' && !(e.sub > 0)) group.push(e);
    }
    if (!group.length) return;

    if (s.look > 0) {
      s.look = Math.max(0, s.look - dt);
      s.v = 0;
      return;
    }
    if (s.dart > 0) {
      s.dart = Math.max(0, s.dart - dt);
      s.v = 115;
    } else {
      s.v += (CFG.SPEED - s.v) * Math.min(1, dt * 4);
    }

    s.t -= dt;
    if (s.t <= 0 && s.dart <= 0) {
      s.t = 1.45;
      s.a += rnd(-1.45, 1.45);
    }

    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var j = 0; j < group.length; j++) {
      x0 = Math.min(x0, group[j].x);
      x1 = Math.max(x1, group[j].x);
      y0 = Math.min(y0, group[j].y);
      y1 = Math.max(y1, group[j].y);
    }
    var cx = Math.cos(s.a);
    var cy = Math.sin(s.a);
    if ((x0 < 44 && cx < 0) || (x1 > W - 44 && cx > 0)) cx = -cx;
    if ((y0 < 108 && cy < 0) || (y1 > H - 64 && cy > 0)) cy = -cy;
    s.a = Math.atan2(cy, cx);
  };

  function wanderVel(e, dt) {
    if (e.rest > 0) {
      e.rest -= dt;
      return { x: Math.cos(e.wander) * 6, y: Math.sin(e.wander) * 6 };
    }
    e.wanderT -= dt;
    if (e.wanderT <= 0) {
      e.wanderT = rnd(0.55, 2.2);
      e.wander += rnd(-1.55, 1.55);
      if (Math.random() < 0.28) e.rest = rnd(0.25, 0.85);
    }
    if (e.x < 54) e.wander = rnd(-0.85, 0.85);
    else if (e.x > W - 54) e.wander = Math.PI + rnd(-0.85, 0.85);
    if (e.y < 118) e.wander = Math.PI * 0.5 + rnd(-0.85, 0.85);
    else if (e.y > H - 72) e.wander = -Math.PI * 0.5 + rnd(-0.85, 0.85);
    return { x: Math.cos(e.wander) * CFG.SPEED, y: Math.sin(e.wander) * CFG.SPEED };
  }

  wrap('_stepRealKoi', function (orig) {
    return function (e, dt) {
      if (!e.suspect) return orig.call(this, e, dt);
      var tur = this.tur;
      var v = { x: 0, y: 0 };
      var quick = 3.6;
      var face = null;
      var i, b, dx, dy, d;

      e.cleanSolo = true;
      e.shieldTimer = 0;

      // 气泡延迟出现（机器人 0.38s 秒回，活人 0.72~1.02s 略停顿再答）
      if (e.sayWait > 0) {
        e.sayWait = Math.max(0, e.sayWait - dt);
      }
      var talking = tur.tier >= 0 && e.sayTimer > 0 && e.sayWait <= 0;

      if (e.sub > 0) {
        e.sub = Math.max(0, e.sub - dt);
        v.x = (e.home.x - e.x) * 4.2;
        v.y = (e.home.y - e.y) * 4.2;
        quick = 14;
        e.trail = [];
        if (e.sub <= 0) {
          this.spawnRipple(e.x, e.y, 34, 'rgba(230,252,255,0.7)', 2.0);
          e.tvx = 0;
          e.tvy = 0;
        }
      } else if (e.turKind === 'grab') {
        b = this._findNearestBait(e.x, e.y, 210);
        if (b && b.age > 0.25) {
          dx = b.x - e.x;
          dy = b.y - e.y;
          d = Math.hypot(dx, dy) || 1;
          v.x = (dx / d) * 168;
          v.y = (dy / d) * 168;
          quick = 8.5;
          if (d < 22) {
            this._turUnmask(e, true);
            return;
          }
        } else {
          v = wanderVel(e, dt);
        }
      } else if (e.turKind === 'sync') {
        var sb = tur.sync;
        if (sb.look > 0) {
          face = Math.atan2(sb.y - e.y, sb.x - e.x);
          v.x = 0;
          v.y = 0;
          quick = 18;
        } else {
          v.x = Math.cos(sb.a) * sb.v;
          v.y = Math.sin(sb.a) * sb.v;
          quick = 24;
        }
      } else if (e.turKind === 'loop') {
        var fn = LOOP_PATHS[e.loopIdx % LOOP_PATHS.length];
        var R = 34;
        if (e.loopHold > 0) {
          e.loopHold = Math.max(0, e.loopHold - dt);
        } else {
          var p0 = fn(e.loopPhi);
          var p1 = fn(e.loopPhi + 0.02);
          var per = (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 0.02) * R;
          e.loopPhi += (CFG.SPEED * dt) / Math.max(18, per);
          if (e.loopPhi >= TAU) {
            e.loopPhi -= TAU;
            e.loopHold = 0.40;
          }
        }
        var curL = fn(e.loopPhi);
        var dartK = 0;
        if (e.loopDart > 0) {
          e.loopDart = Math.max(0, e.loopDart - dt);
          dartK = Math.sin(clamp(1 - e.loopDart / 1.4, 0, 1) * Math.PI);
        }
        var tx = clamp(e.home.x + curL[0] * R * e.loopDir + e.loopDx * dartK, 36, W - 36);
        var ty = clamp(e.home.y + curL[1] * R + e.loopDy * dartK, 102, H - 56);
        v.x = (tx - e.x) * 8.5;
        v.y = (ty - e.y) * 8.5;
        quick = 14;
      } else if (e.turKind === 'talk' || (tur.tier >= 0 && this.wave === 4)) {
        if (talking) {
          v.x = Math.cos(e.angle) * 6;
          v.y = Math.sin(e.angle) * 6;
          quick = 6;
        } else {
          v = wanderVel(e, dt);
          v.x *= 0.72;
          v.y *= 0.72;
        }
      } else {
        // 真活人：闲逛、偶尔走神、丢米嫌吵会扭身游开
        var fx = 0, fy = 0, near = false;
        for (i = 0; i < this.baits.length; i++) {
          b = this.baits[i];
          if (!b.alive) continue;
          dx = e.x - b.x;
          dy = e.y - b.y;
          d = Math.hypot(dx, dy) || 1;
          if (d < CFG.FLEE_R + (e.fleeT > 0 ? 22 : 0) && b.age < 2.5) {
            near = true;
            fx += dx / d;
            fy += dy / d;
          }
        }
        if (near && e.fleeWait === -1) e.fleeWait = rnd(0.11, 0.30);
        if (e.fleeWait > 0) e.fleeWait = Math.max(0, e.fleeWait - dt);
        if (near && e.fleeWait === 0) {
          e.fleeT = 0.45;
          if ((e.x < 46 && fx < 0) || (e.x > W - 46 && fx > 0)) { fx *= 0.1; fy = (fy || 1) >= 0 ? 1 : -1; }
          if ((e.y < 112 && fy < 0) || (e.y > H - 64 && fy > 0)) { fy *= 0.1; fx = (fx || 1) >= 0 ? 1 : -1; }
          e.wander = Math.atan2(fy, fx);
          e.wanderT = 0.65;
          e.rest = 0;
          v.x = Math.cos(e.wander) * 112;
          v.y = Math.sin(e.wander) * 112;
          quick = 8.5;
        } else {
          if (!near) {
            e.fleeWait = -1;
            e.fleeT = Math.max(0, e.fleeT - dt);
          }
          v = wanderVel(e, dt);
        }
      }

      // 防贴脸重叠：所有游动嫌疑鱼之间保留柔和间隔（sync 仅微避让，不破坏同步姿态）
      if (!(e.sub > 0)) {
        var gap = tur.tier >= 0 ? 84 : 52;
        var sepWeight = e.turKind === 'sync' ? 0.65 : 2.0;
        for (i = 0; i < this.entities.length; i++) {
          var o = this.entities[i];
          if (o === e || !o.alive || !o.suspect || o.sub > 0) continue;
          dx = e.x - o.x;
          dy = e.y - o.y;
          d = Math.hypot(dx, dy) || 1;
          if (d < gap) {
            v.x += (dx / d) * (gap - d) * sepWeight;
            v.y += (dy / d) * (gap - d) * sepWeight;
          }
        }
      }

      var k = Math.min(1, dt * quick);
      e.tvx += (v.x - e.tvx) * k;
      e.tvy += (v.y - e.tvy) * k;
      e.x = clamp(e.x + e.tvx * dt, 30, W - 30);
      e.y = clamp(e.y + e.tvy * dt, 98, H - 52);
      e.vx = e.tvx;
      e.vy = e.tvy;
      e.diveTimer = e.sub > 0 ? e.sub : 0;

      var spMag = Math.hypot(e.tvx, e.tvy);
      var want = face !== null ? face : (spMag > 4 ? Math.atan2(e.tvy, e.tvx) : e.angle);
      e.angle += turnDelta(e.angle, want) * Math.min(1, dt * 11);

      // 11 节柔性脊柱平滑牵引
      var sp = e.spine;
      if (sp && sp.length > 0) {
        var spacing = 4.2;
        sp[0].x = e.x;
        sp[0].y = e.y;
        if (sp.length > 1) {
          var fk = Math.min(1, dt * 16);
          sp[1].x += (e.x - Math.cos(e.angle) * spacing - sp[1].x) * fk;
          sp[1].y += (e.y - Math.sin(e.angle) * spacing - sp[1].y) * fk;
        }
        for (i = 1; i < sp.length; i++) {
          var prev = sp[i - 1];
          var seg = sp[i];
          dx = seg.x - prev.x;
          dy = seg.y - prev.y;
          d = Math.hypot(dx, dy) || 1;
          seg.x = prev.x + (dx / d) * spacing;
          seg.y = prev.y + (dy / d) * spacing;
        }
      }

      // 记录水面游动水痕（第 2、3 塘的核心视觉线索，逐轮变短提升难度）
      if (!(e.sub > 0) && sp && sp.length >= 6) {
        e.trailT -= dt;
        if (e.trailT <= 0) {
          e.trailT = 0.075;
          e.trail.push({ x: sp[5].x, y: sp[5].y, t: 0 });
        }
        for (i = e.trail.length - 1; i >= 0; i--) {
          e.trail[i].t += dt;
          if (e.trail[i].t > tur.trailLife + 0.1) e.trail.splice(i, 1);
        }
        while (e.trail.length > 96) e.trail.shift();
      }
    };
  });

  // ---------- 开口说话（丢米抛校园话题） ----------
  Sim.prototype._turAskTopic = function () {
    var tur = this.tur;
    if (tur.tier < 0) return;
    var topic = tur.talks.shift();
    tur.talks.push(topic);
    tur.topic = topic.q;
    tur.topicTimer = 4.4;

    var botPool = shuffle(topic.bot[clamp(tur.tier, 0, 2)]);
    var bi = 0;
    var suspects = this._suspects();
    for (var i = 0; i < suspects.length; i++) {
      var f = suspects[i];
      if (f.sub > 0) continue;
      f.say = f.isRealHuman ? pick(topic.real) : botPool[bi++ % botPool.length];
      f.sayTimer = 4.2;
      f.sayWait = f.isRealHuman ? rnd(0.68, 0.98) : 0.36;
    }
    this.emit('turTalk', { q: topic.q, tier: tur.tier });
  };

  // ---------- 揭穿 / 捞对 / 捞错 ----------
  Sim.prototype._turUnmask = function (e, byRice) {
    e.type = 'blue';
    e.suspect = false;
    e.floodWeight = 1.0;
    e.radius = 10;
    e.trail = [];
    this.stats.fakesExposed++;
    this.spawnFlyingProp('mask', e.x, e.y, rnd(-95, -45), rnd(-110, -55), 165, '#e2cc7b');
    this.spawnFlyingProp('paperclip', e.x, e.y, rnd(50, 105), rnd(-120, -60), 185, '#e8eef5');
    this.spawnFloatingText(e.x, e.y - 18, '假的！', '#ffd147', 1.05);
    if (byRice) {
      this._awardScore(140 * this.multiplier);
      this._addFever(8);
      this.emit('fakeExpose', {});
      if (this.tur.guide === 'watch') {
        this.tur.guide = 'scoop';
        this.tur.guideT = 0;
      }
    }
  };

  Sim.prototype._turScoop = function (e) {
    var tur = this.tur;
    var self = this;
    if (tur.scoopCd > 0 || tur.phase !== 'live') return;
    tur.scoopCd = CFG.SCOOP_CD;

    if (e.isRealHuman) {
      var clean = tur.batchWrong === 0;
      var oneLook = clean && tur.batchProbes <= 1;
      e.alive = false;
      e.suspect = false;
      e.trail = [];
      tur.right++;
      tur.guide = 'done';
      tur.phase = 'reveal';
      tur.timer = 1.45;
      tur.topic = '';
      tur.topicTimer = 0;
      this.turLearnt = true;
      this.tutorialDone = true;

      this.stats.koiRescued++;
      this.waveKoiRescued++;
      if (oneLook) tur.oneLook++;

      var pts = this._awardScore((520 + (oneLook ? 280 : 0)) * this.multiplier);
      this.multiplier++;
      var extraDrop = 5 * this.getEssenceLevel('E4');
      this.flood = Math.max(0, this.flood - (CFG.RIGHT_FLOOD + extraDrop));
      this.scoops = Math.min(3, this.scoops + 1);
      this._addFever(22);

      // 校园活人档案（最后一塘最后一轮压轴彩蛋）
      var isLastBatch = (this.wave === TUR_WAVES.length && tur.batch >= TUR_WAVES[this.wave - 1].batches.length - 1);
      var persona = isLastBatch
        ? ['满月金龙 · 最后一条', '……你也是活人吧？']
        : (this.personaDeck && this.personaDeck.length > 0 ? this.personaDeck.pop() : ['最后走的', '灯是我关的。']);
      this.rescuedPersonas.push(persona);
      this.livePersonaBanner.role = persona[0];
      this.livePersonaBanner.line = persona[1];
      this.livePersonaBanner.isDragon = isLastBatch;
      this.livePersonaBanner.timer = this.livePersonaBanner.maxTimer;

      this.rescuedKoi.push({
        angle: rnd(0, TAU),
        orbitR: rnd(12, 34),
        speed: rnd(0.7, 1.35) * (Math.random() < 0.5 ? 1 : -1),
        phase: rnd(0, TAU),
        isDragon: isLastBatch,
        koiCoat: e.koiCoat || 0,
        persona: persona
      });
      this.basketSplashTimer = 0.75;

      this.spawnRipple(e.x, e.y, 78, 'rgba(255, 209, 71, 0.92)', 3.0);
      for (var i = 0; i < 18; i++) {
        var a = (i / 18) * TAU;
        this.spawnParticle(e.x, e.y, Math.cos(a) * rnd(45, 115), Math.sin(a) * rnd(45, 115), rnd(2.5, 4.8), i % 2 ? '#ff6b1a' : '#ffd147', 0.65, 'petal');
      }
      this.spawnFloatingText(e.x, e.y - 20, (oneLook ? '一眼识人！+' : '捞到活人！+') + pts, '#ffd147', 1.18);

      var fakes = this._suspects();
      if (fakes.length) {
        this.spawnStamp(W * 0.5, 132, '剩下全是假的！', '#c43726');
      }
      this.requestSnapshot(65 + this.wave * 6, e.x, e.y, '活人验明正身 · ' + persona[0], 'fake');
      for (var fi = 0; fi < fakes.length; fi++) {
        fakes[fi].sayTimer = 0;
        self._turUnmask(fakes[fi], false);
      }
      this.emit('koiRescue', { multiplier: this.multiplier, isDragon: isLastBatch, totalRescued: this.rescuedKoi.length, persona: persona });
      this.emit('guideComplete', {});

      var def = this.getWaveDef(this.wave);
      if (this.waveKoiRescued >= def.koiQuota) {
        this._triggerWaveFinishClimax();
      }
    } else {
      var practice = this._isTutorialWaterFrozen();
      tur.wrong++;
      tur.batchWrong++;
      if (!practice) tur.lives--;
      this.multiplier = 1;
      this.combo = 0;
      this.flood = Math.min(100, this.flood + CFG.WRONG_FLOOD);
      this.shakeTimer = 0.24;
      this.shakeMag = 5.2;

      var reply = pick(BOT_AUTOREPLY);
      e.say = reply;
      e.sayTimer = 1.9;
      e.sayWait = 0;

      this.spawnStamp(clamp(e.x, 82, W - 82), e.y - 12, '捞到机器人', '#2056c2');
      this.spawnFloatingText(
        clamp(e.x, 102, W - 102),
        e.y + 34,
        practice ? '首轮练习不扣眼力，看谁躲米' : '眼力 -1 · 全体下潜洗牌',
        '#ff8e52',
        1.0
      );
      this.requestSnapshot(90, e.x, e.y, '看走眼现场：这位是机器人', 'fake');
      this.emit('fakeMisscoop', { reply: reply });

      // 全体嫌疑锦鲤下潜换位洗牌，彻底封死逐个穷举
      var newSlots = buildSlots(tur.tier >= 0);
      var subs = this._suspects();
      for (var si = 0; si < subs.length; si++) {
        subs[si].home = newSlots[si % newSlots.length];
        subs[si].sub = 0.92;
        subs[si].fleeWait = -1;
        subs[si].trail = [];
        if (subs[si] !== e) subs[si].sayTimer = 0;
      }
      if (tur.guide === 'scoop') {
        tur.guide = 'probe';
        tur.guideT = 0;
      }
      if (tur.lives <= 0) {
        this._finishRun('gameover');
      }
    }
  };

  // ---------- 输入接管：点锦鲤鉴真、点空水丢米（一米两用）、直线划水只清蓝鱼 ----------
  Sim.prototype._turAt = function (x, y) {
    var best = null;
    var bd = CFG.TAP_R * CFG.TAP_R;
    var subs = this._suspects();
    for (var i = 0; i < subs.length; i++) {
      var e = subs[i];
      if (e.sub > 0) continue;
      var d = this._koiDistSq(e, x, y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  };

  Sim.prototype.classifyTapPreview = function (x, y) {
    if (this._turAt(x, y)) return 'koi';
    return this._findBoilingBaitNear(x, y, 40) ? 'vortex' : 'water';
  };

  // 把划水触发阈值适度抬到 22px，避免手机端轻点锦鲤时手抖误划，或轻划时误点扣眼力
  wrap('inputMove', function (orig) {
    return function (x, y, nowMs) {
      if (this.mode !== 'playing') return orig.call(this, x, y, nowMs);
      var st = this.inputState;
      if (st.mode === 'pending') {
        var dist = Math.hypot(x - st.startX, y - st.startY);
        if (dist < 22) {
          st.lastX = x;
          st.lastY = y;
          return;
        }
      }
      return orig.call(this, x, y, nowMs);
    };
  });

  Sim.prototype._executeTapAt = function (rawX, rawY) {
    var x = clamp(rawX, 26, W - 26);
    var y = clamp(rawY, 26, H - 26);

    var target = this._turAt(rawX, rawY);
    if (target) {
      this._turScoop(target);
      return;
    }

    var hot = this._findBoilingBaitNear(rawX, rawY, 40);
    if (hot) {
      this.tur.swept = true;
      this._detonateBait(hot, 1, 0, -1, false, { fromPlayer: true, dominoDepth: 0, actionId: this.activeActionId });
      return;
    }

    if (this.scoops < 1) {
      this.ladleShake = 0.34;
      this.emit('ladleEmpty', {});
      return;
    }

    this.scoops--;
    var tur = this.tur;
    tur.probes++;
    tur.batchProbes++;
    if (tur.guide === 'probe') {
      tur.guide = 'watch';
      tur.guideT = 0;
    }

    var gold = this.feverTimer > 0;
    this._createBait(x, y, gold ? 2 : 1, 0, gold, 0, false, this.activeActionId);

    // 同步反应：二代齐刷刷扭头（或狡猾微躲），三代狡猾态假装躲米，四/五塘抛话题开口
    var sb = tur.sync;
    if (tur.tier >= 0) {
      sb.look = 2.6;
      sb.x = x;
      sb.y = y;
    } else if (tur.sly) {
      sb.dart = 0.58;
      sb.a = rnd(0, TAU);
    } else {
      sb.look = 0.92;
      sb.x = x;
      sb.y = y;
    }

    var subs = this._suspects();
    for (var i = 0; i < subs.length; i++) {
      var f = subs[i];
      f.fleeWait = -1;
      if (f.turKind === 'loop' && tur.sly && f.loopDart <= 0) {
        var ang = Math.atan2(f.y - y, f.x - x);
        f.loopDart = 1.4;
        f.loopDx = Math.cos(ang) * 44;
        f.loopDy = Math.sin(ang) * 44;
      }
    }

    this.emit('baitDrop', { level: gold ? 2 : 1, gold: gold });
    if (tur.tier >= 0 && tur.phase === 'live') {
      this._turAskTopic();
    }
  };

  // 划水与预瞄链严格只对蓝鱼与米窝生效，绝不伤害、绝不暴露任何嫌疑锦鲤
  wrap('_processStrokeSegment', function (orig) {
    return function (ax, ay, bx, by, speed) {
      var hit = this.inputState.strokeHitIds;
      var subs = this._suspects();
      for (var i = 0; i < subs.length; i++) hit[subs[i].id] = true;
      orig.call(this, ax, ay, bx, by, speed);
      if (this.inputState.strokeVortexed) this.tur.swept = true;
    };
  });

  wrap('_updateAimChain', function (orig) {
    return function (x, y) {
      var subs = this._suspects();
      for (var i = 0; i < subs.length; i++) subs[i].cleanSolo = false;
      orig.call(this, x, y);
      for (var j = 0; j < subs.length; j++) subs[j].cleanSolo = true;
    };
  });

  // 键盘空格：优先捞准星下的锦鲤，否则丢米；K 键直划清蓝鱼
  Sim.prototype.triggerKeyboardTap = function () {
    if (this.mode !== 'playing') return;
    this._markPlayerInput(false);
    this.cursor.visible = true;
    this.activeActionId = ++this.actionSeq;
    this._executeTapAt(this.cursor.x, this.cursor.y);
  };

  // ---------- 结算统计：活人辨别率 ----------
  Sim.prototype.turAccuracy = function () {
    var tur = this.tur;
    if (!tur) return 0;
    var total = tur.right + tur.wrong;
    return total > 0 ? Math.round((tur.right / total) * 100) : 0;
  };

  Sim.prototype.evaluateBounties = function (outcome) {
    var tur = this.tur || { wrong: 0, oneLook: 0 };
    var items = [
      { id: 'crown', label: '清醒到底·破五塘', earned: outcome === 'victory' },
      { id: 'whale', label: '慧眼零失误', earned: outcome === 'victory' && tur.wrong === 0 },
      { id: 'sight', label: '一眼识人×3', earned: tur.oneLook >= 3 }
    ];
    var stars = 0;
    for (var i = 0; i < items.length; i++) if (items[i].earned) stars++;
    return { items: items, stars: stars };
  };

  Sim.prototype.evaluateRunTitle = function () {
    var acc = this.turAccuracy();
    if (acc === 100 && this.tur && this.tur.right >= 6) return { title: '人类鉴定师', sub: '零失误满塘识真' };
    if (acc >= 85) return { title: '图灵考官', sub: '火眼金睛辨人机' };
    if (acc >= 68) return { title: '半个明白人', sub: '偶尔被水军带偏' };
    if (acc >= 45) return { title: '半信半疑', sub: '差一点认错知己' };
    return { title: '被机器人拿捏', sub: '满塘全是自动回复' };
  };

  Sim.prototype.buildComedicCaption = function (outcome) {
    var tur = this.tur || { right: 0, wrong: 0 };
    if (!tur.right && !tur.wrong) return '「满塘蓝鱼刷屏，还没来得及看清谁是活人」';
    if (outcome === 'victory') {
      return tur.wrong === 0
        ? '「五塘捞完，一次都没看走眼，满池皆明！」'
        : ('「五塘通关！有 ' + tur.wrong + ' 个机器人差点成了你的知己」');
    }
    return tur.lives <= 0
      ? ('「倒在第 ' + this.wave + ' 塘：把 ' + tur.wrong + ' 个机器人当成了活人」')
      : ('「第 ' + this.wave + ' 塘蓝鱼刷屏溢塘，记得丢米一划爆涡清屏！」');
  };

  // ---------- 渲染适配：水痕、提问横幅、引导气泡（不压鱼）、取消嫌疑鱼金环 ----------
  if (root.CyberPondRender) {
    var R = root.CyberPondRender.prototype;

    var origUpdateMood = R._updateMood;
    R._updateMood = function (wave, dt) {
      var wDef = TUR_WAVES[clamp(wave || 1, 1, TUR_WAVES.length) - 1];
      var mappedWave = wDef ? (wDef.moodIndex + 1) : wave;
      return origUpdateMood.call(this, mappedWave, dt);
    };

    var origDrawEntities = R._drawEntities;
    R._drawEntities = function (ctx, sim) {
      if (sim && sim.mode === 'playing' && sim.tur) {
        this._drawSuspectTrails(ctx, sim);
      }
      return origDrawEntities.call(this, ctx, sim);
    };

    R._drawSuspectTrails = function (ctx, sim) {
      var life = (sim.tur && sim.tur.trailLife) || 2.5;
      var buckets = 6;
      ctx.save();
      ctx.strokeStyle = '#e8fffc';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = 0; i < sim.entities.length; i++) {
        var f = sim.entities[i];
        if (!f.alive || !f.suspect || f.sub > 0 || !f.trail || f.trail.length < 2) continue;
        var pts = f.trail;
        for (var b = 0; b < buckets; b++) {
          var opened = false;
          ctx.beginPath();
          for (var k = 1; k < pts.length; k++) {
            var bi = Math.floor((pts[k].t / life) * buckets);
            if (bi !== b) continue;
            if (!opened) {
              ctx.moveTo(pts[k - 1].x, pts[k - 1].y);
              opened = true;
            }
            ctx.quadraticCurveTo(
              pts[k - 1].x,
              pts[k - 1].y,
              (pts[k].x + pts[k - 1].x) * 0.5,
              (pts[k].y + pts[k - 1].y) * 0.5
            );
            ctx.lineTo(pts[k].x, pts[k].y);
          }
          if (!opened) continue;
          ctx.globalAlpha = 0.44 * (1 - (b + 0.5) / buckets);
          ctx.lineWidth = Math.max(1.1, 2.7 - b * 0.28);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    var origDrawRealKoi = R._drawRealKoi;
    R._drawRealKoi = function (ctx, e, t, lotusCorners, sim) {
      if (e && e.suspect) {
        // 嫌疑锦鲤不画金环与惊恐汗珠，所有外观完全一致，仅下潜洗牌时半透明
        var savedMode = sim ? sim.mode : 'playing';
        var savedDive = e.diveTimer;
        if (sim) sim.mode = 'title';
        if (e.sub > 0) e.diveTimer = 1;
        origDrawRealKoi.call(this, ctx, e, t, lotusCorners, sim);
        if (sim) sim.mode = savedMode;
        e.diveTimer = savedDive;
        return;
      }
      return origDrawRealKoi.call(this, ctx, e, t, lotusCorners, sim);
    };

    var origDrawSpeechBubbles = R._drawSpeechBubbles;
    R._drawSpeechBubbles = function (ctx, sim, dt) {
      // 隐藏还在 sayWait 延迟期内的气泡（让活人比机器人慢半拍开口！）
      var saved = [];
      if (sim && sim.entities) {
        for (var i = 0; i < sim.entities.length; i++) {
          var e = sim.entities[i];
          if (e.alive && e.sayTimer > 0 && e.sayWait > 0) {
            saved.push([e, e.sayTimer]);
            e.sayTimer = 0;
          }
        }
      }
      origDrawSpeechBubbles.call(this, ctx, sim, dt);
      for (var j = 0; j < saved.length; j++) {
        saved[j][0].sayTimer = saved[j][1];
      }

      // 第 4/5 塘底部提问横条（清晰展示刚丢出去的话题，绝不遮鱼）
      if (sim && sim.mode === 'playing' && sim.tur && sim.tur.topic && sim.tur.topicTimer > 0) {
        var a = clamp(sim.tur.topicTimer * 2.5, 0, 1) * clamp((4.4 - sim.tur.topicTimer) * 4, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(10, 38, 44, 0.86)';
        ctx.strokeStyle = 'rgba(253, 246, 234, 0.72)';
        ctx.lineWidth = 1.5;
        var bw = 200;
        var bh = 30;
        var bx = (W - bw) * 0.5;
        var by = H - 44;
        ctx.beginPath();
        ctx.moveTo(bx + 15, by);
        ctx.arcTo(bx + bw, by, bx + bw, by + bh, 15);
        ctx.arcTo(bx + bw, by + bh, bx, by + bh, 15);
        ctx.arcTo(bx, by + bh, bx, by, 15);
        ctx.arcTo(bx, by, bx + bw, by, 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fdf6ea';
        ctx.font = '900 15px "PondSong", "Songti SC", "Noto Serif SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('问：「' + sim.tur.topic + '」', W * 0.5, by + bh * 0.5 + 0.5);
        ctx.restore();
      }
    };

    R._drawOnboardingGuide = function (ctx, sim) {
      if (!sim || sim.mode !== 'playing' || !sim.tur || sim.bannerTimer > 0) return;
      if (sim.livePersonaBanner && sim.livePersonaBanner.timer > 0.2) return;
      var py = 64;
      var tur = sim.tur;
      var t = sim.time || 0;
      if (tur.guide !== 'done' && !tur.learnt) {
        var subs = sim._suspects();
        if (!subs.length) return;
        if (tur.guide === 'probe') {
          var cx = W * 0.5;
          var cy = H * 0.54;
          for (var k = 0; k < 5; k++) {
            if (sim._turAt(cx, cy)) { cx += 18; cy += 22; }
          }
          cx = clamp(cx, 88, W - 88);
          cy = clamp(cy, 170, H - 90);
          var p = (t * 1.45) % 1;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 253, 244, ' + (0.88 * (1 - p)).toFixed(3) + ')';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy, 12 + p * 28, 0, TAU);
          ctx.stroke();
          ctx.restore();
          this._drawInkCursor(ctx, cx + 6, cy + 5, Math.max(0, Math.sin(t * 5.2)), -0.28);
          this._drawGuidePill(ctx, W * 0.5, py, '① 满塘锦鲤只有一条活人：点空水丢米试试', '#2056c2', 'none');
        } else if (tur.guide === 'watch') {
          this._drawGuidePill(ctx, W * 0.5, py, '② 抢米的是机器人，嫌吵躲开的是活人', '#1b6d75', 'none');
          if (tur.guideT > 5.5) { tur.guide = 'probe'; tur.guideT = 0; }
        } else if (tur.guide === 'scoop') {
          this._drawGuidePill(ctx, W * 0.5, py, '③ 认出躲开的那条了？点它捞起！', '#c45616', 'none');
        }
      } else if (!tur.swept && sim.flood > 16) {
        this._drawGuidePill(ctx, W * 0.5, py, '蓝鱼刷屏涨水：丢米聚拢，直线一划爆涡清屏', '#c43726', 'none');
      } else if (sim.wave === 4 && tur.batch === 0 && tur.batchProbes === 0) {
        this._drawGuidePill(ctx, W * 0.5, py, '丢把米抛出话题，听谁像活人', '#1b6d75', 'none');
      }
    };
  }

  root.CYBER_TURING = { CFG: CFG, WAVES: TUR_WAVES, MUTATORS: TUR_MUTATORS };
})(typeof window !== 'undefined' ? window : globalThis);

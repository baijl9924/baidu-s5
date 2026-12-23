(function (root) {
  'use strict';

  var BOARD_SIZE = 11;
  var START = { r: 5, c: 5 };
  var BLITZ_SECONDS = 30;

  var CELL_EMPTY = 0;
  var CELL_WALL = 1;

  // 4 Distinct Campus Solid Ice-Block Barriers (player-placed solid walls, unmistakable from dark preset rocks & translucent traps!)
  var BARRIER_STICKERS = [
    { id: 'math', label: '高数', full: '高数冰障', bg: '#bae6fd', rim: '#f59e0b', tag: '#2563eb', accent: '#fde047', ink: '#0f172a' },
    { id: 'dorm', label: '宿管', full: '宿管冰障', bg: '#bae6fd', rim: '#f59e0b', tag: '#ef4444', accent: '#fef08a', ink: '#0f172a' },
    { id: 'dot',  label: '门禁', full: '刷卡门禁', bg: '#bae6fd', rim: '#f59e0b', tag: '#0284c7', accent: '#e0f2fe', ink: '#0f172a' },
    { id: 'am8',  label: '早八', full: '早八闹钟', bg: '#bae6fd', rim: '#f59e0b', tag: '#0ea5e9', accent: '#fef08a', ink: '#0f172a' }
  ];

  var SPECIAL_META = {
    freeze: {
      id: 'freeze',
      name: '校园网断连',
      shortLabel: '断网',
      desc: '踩中后原地转圈卡顿，下回合冻结不能移动（一次性，未逃脱即充能 +1）',
      bg: '#38bdf8',
      border: '#0369a1'
    },
    slip: {
      id: 'slip',
      name: '食堂阿姨手抖',
      shortLabel: '手抖',
      desc: '踩中后脚滑，随机颠到相邻 1 个空闲格（一次性，未逃脱即充能 +1）',
      bg: '#ff8c42',
      border: '#c2410c'
    },
    portal: {
      id: 'portal',
      name: '如何呢传送门',
      shortLabel: '传送',
      desc: '成对漩涡，踏入 A 门立刻从 B 门走出（一次性，可直接拍路障焊死并充能）',
      bg: '#a855f7',
      border: '#581c87'
    },
    decoy: {
      id: 'decoy',
      name: '纸板假校门',
      shortLabel: '假门',
      desc: '玩家主动竖起的纸板出口牌：引诱 2 格内主角一头撞上，向内弹退 1 格并晕眩 1 回合（双封 +1）',
      bg: '#fde047',
      border: '#854d0e'
    }
  };

  var SKINS = [
    {
      id: 'penguin',
      name: '高雅企鹅',
      badge: '默认',
      tag: '西装墨镜企鹅舞',
      teaser: '“西装一穿，抓得住我算你赢！”',
      primary: '#1f2937',
      secondary: '#ffffff',
      accent: '#ef4444'
    },
    {
      id: 'suanniao',
      name: '蒜鸟',
      badge: '免费',
      tag: '圆滚大蒜萌芽跳',
      teaser: '“蒜鸟蒜鸟，早八莫抓我咯～”',
      primary: '#fef9c3',
      secondary: '#4ade80',
      accent: '#fb923c'
    },
    {
      id: 'hajimi',
      name: '抽象橘猫',
      badge: '免费',
      tag: '长颈魔性摇摆猫',
      teaser: '“喵呜摇摆！校园橘猫拦不住！”',
      primary: '#fdba74',
      secondary: '#fff7ed',
      accent: '#f43f5e'
    }
  ];

  // Solver-Curated Strictly Monotonic Campaign Levels (Pure Base Rules 100% Solvable under deriveTurnSeed!)
  // Verified Base Optimal Steps: L1=8, L2=10, L3=12, L4=13, L5=15
  var CAMPAIGN_LEVELS = [
    {
      id: 1,
      name: '早八点名·热身封锁',
      shortName: '第1关',
      subtitle: '15 块固定巨石 + 黄金环断网减速，先卡外围练手！',
      tip: '提示：先卡外围出口，别贴脸追，隔格逼它踩「断网」！',
      seed: 11055,
      wallCount: 15,
      aiDepth: 1,
      parSteps: 12,
      specialSpec: { freeze: 2, slip: 0, portalPairs: 0 }
    },
    {
      id: 2,
      name: '食堂抢饭·手抖迷阵',
      shortName: '第2关',
      subtitle: '13 块路障 + 黄金环双倍手抖，2步深算 AI 上线！',
      tip: '提示：截断远端咽喉，给「宿管双封」充能！',
      seed: 21006,
      wallCount: 13,
      aiDepth: 2,
      parSteps: 12,
      specialSpec: { freeze: 1, slip: 2, portalPairs: 0 }
    },
    {
      id: 3,
      name: '如何呢传送门·时空封堵',
      shortName: '第3关',
      subtitle: '12 块路障 + 成对传送门，小心被它闪现偷家！',
      tip: '提示：拍障焊死传送门，立刻给双封充能+1！',
      seed: 31012,
      wallCount: 12,
      aiDepth: 2,
      parSteps: 13,
      specialSpec: { freeze: 1, slip: 1, portalPairs: 1 }
    },
    {
      id: 4,
      name: '宿管突击查寝·四面楚歌',
      shortName: '第4关',
      subtitle: '11 块路障 + 狡猾割点走位，专挑最宽阔缺口钻！',
      tip: '提示：隔格织弧网，攒满2格开「双封」合龙！',
      seed: 41047,
      wallCount: 11,
      aiDepth: 2,
      parSteps: 15,
      specialSpec: { freeze: 1, slip: 1, portalPairs: 1 }
    },
    {
      id: 5,
      name: '终极逃课总冠军·绝境围剿',
      shortName: '第5关',
      subtitle: '仅 10 块初始路障 + 全地形黄金环拉满，拿下早八终局！',
      tip: '提示：诱踩断网+宿管双封，打出三连封锁！',
      seed: 51154,
      wallCount: 10,
      aiDepth: 2,
      parSteps: 17,
      specialSpec: { freeze: 2, slip: 1, portalPairs: 1 }
    }
  ];

  var MOOD_META = {
    CHILL: { label: '从容摇摆', color: '#10b981', bg: '#d1fae5' },
    COCKY: { label: '嚣张冲线', color: '#f43f5e', bg: '#ffe4e6' },
    SWEAT: { label: '汗流浃背', color: '#f59e0b', bg: '#fef3c7' },
    PANIC: { label: '红温破防', color: '#ef4444', bg: '#fee2e2' },
    TRAPPED: { label: '滑跪老实', color: '#8b5cf6', bg: '#ede9fe' },
    ESCAPED: { label: '逃课成功', color: '#ec4899', bg: '#fce7f3' }
  };

  // 100% Orthogonal 3-Skin Comedy Scripts (STRICT <= 14 full-width chars -> ZERO ellipsis on 375x667!)
  var MOOD_QUIPS = {
    penguin: {
      CHILL: [
        '从从容容，游刃有余，告辞！',
        '西装笔挺，校门我先走一步～',
        '高雅永不过时，路障拦不住！',
        '墨镜不摘，体面溜出校门！'
      ],
      COCKY: [
        '校门红毯在脚边，拦不住我！',
        '最后两步！考勤追不上西装！',
        '墨镜擦亮，潇洒走出校门！',
        '礼貌挥手，下堂早八再见！'
      ],
      SWEAT: [
        '棋盘基础，你这封路不基础！',
        '嘶…领结勒脖子，汗流浃背了！',
        '喂，给体面绅士留条路行不？',
        '有点东西，但绅士绝不慌张！'
      ],
      PANIC: [
        '我要验牌！总卡我咽喉干嘛？',
        '匆匆忙忙连滚带爬！西装皱了！',
        '红温啦！谁把校门全焊死了？',
        '墨镜都要震掉了，这圈太密！'
      ],
      TRAPPED: [
        '体面碎一地…这就占第一排！',
        '高雅人士滑跪，早八算我一个！',
        '举白旗！别拍高数了，我听课！'
      ],
      ESCAPED: [
        '如何呢，又能怎？绝不早起！',
        '双层墨镜一戴，回宿舍补觉！',
        '从从容容出校门，再见了您！'
      ]
    },
    suanniao: {
      CHILL: [
        '蒜鸟蒜鸟，都不容易，借过咯～',
        '圆滚滚也能飘移，莫拦我咯！',
        '头上发芽开花，早八莫搞咯～',
        '和气生财，给蒜鸟让条缝嘛！'
      ],
      COCKY: [
        '校门口到咯！蒜鸟先飞为敬！',
        '差一步咯，放蒜鸟回寝晒太阳！',
        '嫩芽迎风晃，这堂早八拜拜！',
        '莫追咯，蒜鸟半只脚出校啦！'
      ],
      SWEAT: [
        '莫堵咯！蒜鸟脑门冒油汗啦！',
        '这手隔格围堵，对圆鸟不友好！',
        '商量一下，撤块路障行不喂？',
        '蒜皮发抖咯，今天这么认真抓！'
      ],
      PANIC: [
        '莫搞咯！蒜鸟急成烤大蒜啦！',
        '救命喂！蒜皮都要颠掉两层！',
        '笼子越缩越小，要闷熟咯喂！',
        '头顶绿芽都蔫了，留口活气！'
      ],
      TRAPPED: [
        '蒜鸟认栽咯！乖乖坐前排听课！',
        '和气认输！变乖巧蒜头签到！',
        '服气咯！收起小翅膀记笔记！'
      ],
      ESCAPED: [
        '蒜鸟展翅溜号！都不容易先撤～',
        '圆滚出校门咯，早八明天见！',
        '莫生气莫生气，下盘再抓蒜鸟！'
      ]
    },
    hajimi: {
      CHILL: [
        '橘猫摇摆！踩猫步溜出校门～',
        '长脖一晃，高数全靠边站喵！',
        '校园橘猫巡逻～长脖甩起来！',
        '猫步丝滑溜号，早八关我啥事！'
      ],
      COCKY: [
        '喵哈哈！校门在眼前，小鱼干！',
        '长脖一伸就出界，回猫窝咯！',
        '橘猫冲线！宿管都看傻了喵！',
        '拜拜早八！橘猫飞檐走壁！'
      ],
      SWEAT: [
        '哈气预警！这手封路有点东西！',
        '长脖扭不过来，别拿宿管挡！',
        '尾巴炸毛！给猫留条猫洞嘛！',
        '再围我可要原地打滚抗议喵！'
      ],
      PANIC: [
        '嘶哈嘶哈！猫猫炸成蒲公英！',
        '出口全没了！救救长颈猫猫喵！',
        '哈气拉满！别拿闹钟堆我脸！',
        '猫步迈不开啦！全是墙啊喵！'
      ],
      TRAPPED: [
        '翻肚皮认输喵！给猫条就听课！',
        '炸毛服软！乖巧端坐第一排！',
        '不哈气了喵，老实交作业去！'
      ],
      ESCAPED: [
        '橘猫大胜！丝滑越狱回猫窝～',
        '长脖冲出校门，小鱼干真香！',
        '噢耶！猫猫无敌，早八再见！'
      ]
    }
  };

  var SKIN_EVENT_QUIPS = {
    penguin: {
      freeze: ['校园网404！绅士原地转圈！', '信号全灰！这破网配不上西装！'],
      slip: ['阿姨手一抖，墨镜差点颠飞！', '谁泼紫菜汤！高雅皮鞋打滑！'],
      portal: ['如何呢传送门！绅士闪现换台！', '空间折叠！以为我还在原地？'],
      portalSealed: ['可恶！竟敢焊死贵宾通道！', '传送门被封！这很不体面！'],
      undoQuip: ['动用后悔药？绅士强烈抗议！'],
      doubleSeal: ['叫宿管二连封？太不体面了！'],
      chokeCut: ['嘶！这一步卡在我咽喉上了！'],
      autoSweepQuip: ['慢着！领结没整怎么合拢了！'],
      decoy: ['这校门竟是纸板画的？！有辱斯文！', '墨镜都撞歪了！谁立的假校门牌？！']
    },
    suanniao: {
      freeze: ['校园网断咯！蒜鸟转圈加载！', '信号全灭！卡成静态表情包！'],
      slip: ['阿姨抖勺太猛，圆蒜颠飞咯！', '哎哟脚滑！差点滚成蒜泥咯！'],
      portal: ['嗖的一下！蒜鸟钻漩涡瞬移！', '换门冒头，抓不到圆蒜鸟吧～'],
      portalSealed: ['莫焊死嘛，蒜鸟指望这小门！', '传送门没咯，蒜鸟好委屈喂！'],
      undoQuip: ['都用后悔药咯，放蒜鸟一马！'],
      doubleSeal: ['连拍两块！不给蒜鸟面子喂！'],
      chokeCut: ['哎哟喂，一格把大路截断咯！'],
      autoSweepQuip: ['莫急莫急，笼子缩太快了喂！'],
      decoy: ['哎哟喂！蒜鸟一头撞纸板校门咯！', '假校门骗圆蒜！脑壳嗡嗡响喂！']
    },
    hajimi: {
      freeze: ['断网了喵！橘猫原地宕机！', '信号0格！长脖猫变雕塑啦！'],
      slip: ['嘶哈！大勺一抖，猫猫打滑！', '肉垫打滑！颠到隔壁格了喵！'],
      portal: ['橘猫瞬移！穿过漩涡闪现啦！', '喵哈哈！猫猫学会量子传送！'],
      portalSealed: ['嘶哈！把猫洞传送门焊死啦！', '暗道被堵！猫猫炸毛抗议喵！'],
      undoQuip: ['哈气！竟用后悔药倒流时间！'],
      doubleSeal: ['嘶哈！宿管二连拍猫毛炸啦！'],
      chokeCut: ['喵呜！隔格卡位断了猫路！'],
      autoSweepQuip: ['救命喵！包围圈多米诺合拢！'],
      decoy: ['喵呜！这校门是塑料喷绘！撞晕啦！', '哈气！纸板假校门把猫弹回来了喵！']
    }
  };

  var EVENT_QUIPS = {
    sealedAlert: '可达出口归零！自动围捕拿下！',
    edgeDanger: '脚尖踩上绝杀线！快看【撤回】救场！',
    edgeDangerNoUndo: '已踏校门线且无撤回！点【重开】马上反杀！',
    timeoutLoss: '30秒倒计时归零！逃课主角溜走了！',
    doubleSealReady: '双封充能满！点【双封就绪】连拍2块！',
    doubleSealHalf: '双封 1/2 生效！主角罚站，再拍1块！',
    decoyArmed: '假校门已备！点内圈空绿格立牌（高亮2格引诱圈）！'
  };

  var SKIN_RESULT_TITLES = {
    penguin: {
      win3: '围堵宗师·校园门神',
      win2: '西装克星·稳健收网',
      win1: '早八抓捕手·体面拿下',
      campaignClear: '高校围堵大满贯·高雅老实',
      loseEscape: '早八逃犯·高雅溜号',
      loseTimeout: '超时放跑·燕尾服溜了'
    },
    suanniao: {
      win3: '烤蒜宗师·校园门神',
      win2: '劝架克星·稳健抓鸟',
      win1: '早八抓捕手·极限按住',
      campaignClear: '高校围堵大满贯·蒜鸟老实',
      loseEscape: '圆滚溜号·蒜鸟飞出校门',
      loseTimeout: '超时放跑·蒜鸟展翅溜了'
    },
    hajimi: {
      win3: '撸猫宗师·校园门神',
      win2: '橘猫克星·稳健装袋',
      win1: '早八抓捕手·制服炸毛猫',
      campaignClear: '高校围堵大满贯·橘猫乖',
      loseEscape: '丝滑越狱·橘猫回猫窝',
      loseTimeout: '超时放跑·长脖猫闪现了'
    }
  };

  var BROADCAST_QUIPS = {
    win: { tag: '校园广播', quip: '早八老实证已盖章签发！', tip: '可存战报海报发群晒图，或继续冲满星！' },
    lose: { tag: '教务警报', quip: '早八在逃通缉令全校发布！', tip: '0.1 秒马上反杀，别让它溜回宿舍补觉！' }
  };

  // 8 Honest Persistent Campus Achievements (Saved via SafeStore, displayed in Settings Album!)
  var ACHIEVEMENTS = [
    { id: 'first_catch',     title: '早八门神', desc: '首次围堵成功',       tone: 'gold' },
    { id: 'perfect_3star',   title: '零悔宗师', desc: '零撤回拿3星',        tone: 'mint' },
    { id: 'double_seal_win', title: '宿管连封', desc: '用宿管双封取胜',     tone: 'amber' },
    { id: 'portal_welder',   title: '时空焊工', desc: '焊死传送门取胜',     tone: 'violet' },
    { id: 'trap_master',     title: '食堂诱捕', desc: '单局诱捕≥2次胜',     tone: 'sky' },
    { id: 'three_skins',     title: '三栖克星', desc: '3款皮肤各抓1次',     tone: 'pink' },
    { id: 'blitz_3',         title: '极速三连', desc: '30秒极速3连胜',      tone: 'coral' },
    { id: 'all_15_stars',    title: '满星毕业', desc: '5关围剿15/15星',     tone: 'gold' }
  ];

  var S5Data = {
    BOARD_SIZE: BOARD_SIZE,
    START: START,
    BLITZ_SECONDS: BLITZ_SECONDS,
    CELL_EMPTY: CELL_EMPTY,
    CELL_WALL: CELL_WALL,
    BARRIER_STICKERS: BARRIER_STICKERS,
    SPECIAL_META: SPECIAL_META,
    SKINS: SKINS,
    CAMPAIGN_LEVELS: CAMPAIGN_LEVELS,
    MOOD_META: MOOD_META,
    MOOD_QUIPS: MOOD_QUIPS,
    SKIN_EVENT_QUIPS: SKIN_EVENT_QUIPS,
    EVENT_QUIPS: EVENT_QUIPS,
    SKIN_RESULT_TITLES: SKIN_RESULT_TITLES,
    BROADCAST_QUIPS: BROADCAST_QUIPS,
    ACHIEVEMENTS: ACHIEVEMENTS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Data;
  }
  if (root) {
    root.S5Data = S5Data;
  }
})(typeof window !== 'undefined' ? window : globalThis);

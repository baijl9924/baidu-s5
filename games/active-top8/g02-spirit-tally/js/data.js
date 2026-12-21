/* Spirit Tally - Game Data, Rules, Hand Evaluator & Talismans (ES5 Strict) */
(function (global) {
  'use strict';

  var SUIT_ORDER = ['zhuque', 'xuanwu', 'baihu', 'qinglong'];

  var SUITS = {
    zhuque: {
      id: 'zhuque',
      name: '朱雀',
      shortName: '朱',
      color: '#ef4747',
      dark: '#7f1a1a',
      glow: 'rgba(239, 71, 71, 0.42)',
      crest: 'flame'
    },
    xuanwu: {
      id: 'xuanwu',
      name: '玄武',
      shortName: '玄',
      color: '#34b3d4',
      dark: '#104c5e',
      glow: 'rgba(52, 179, 212, 0.42)',
      crest: 'wave'
    },
    baihu: {
      id: 'baihu',
      name: '白虎',
      shortName: '白',
      color: '#f5b93b',
      dark: '#754f07',
      glow: 'rgba(245, 185, 59, 0.42)',
      crest: 'fang'
    },
    qinglong: {
      id: 'qinglong',
      name: '青龙',
      shortName: '青',
      color: '#39c983',
      dark: '#115233',
      glow: 'rgba(57, 201, 131, 0.42)',
      crest: 'jade'
    }
  };

  var JADES = {
    gold: {
      id: 'gold',
      name: '鎏金',
      badge: '金',
      desc: '计分时 +35 筹码',
      color: '#f6cb5a',
      border: '#e5b75a',
      bg: 'rgba(246, 203, 90, 0.22)'
    },
    blood: {
      id: 'blood',
      name: '血玉',
      badge: '血',
      desc: '计分时 ×1.5 倍率',
      color: '#ff5266',
      border: '#e83a4f',
      bg: 'rgba(255, 82, 102, 0.22)'
    },
    glass: {
      id: 'glass',
      name: '琉璃',
      badge: '璃',
      desc: '计分时重新触发 1 次',
      color: '#5de8ff',
      border: '#42cde8',
      bg: 'rgba(93, 232, 255, 0.22)'
    },
    iron: {
      id: 'iron',
      name: '玄铁',
      badge: '铁',
      desc: '留在手中每枚 +5 倍率',
      color: '#b8c7d4',
      border: '#768999',
      bg: 'rgba(130, 152, 170, 0.24)'
    }
  };

  var JADE_RANDOM_LIST = ['gold', 'blood', 'glass'];
  var JADE_ALL_LIST = ['gold', 'blood', 'glass', 'iron'];

  var HAND_TYPES = [
    {
      id: 'straight_flush',
      name: '清龙顺',
      shortDesc: '同花色五连顺',
      baseChips: 120,
      baseMult: 9,
      upChips: 45,
      upMult: 4,
      order: 9
    },
    {
      id: 'four_kind',
      name: '四喜',
      shortDesc: '四枚同点数',
      baseChips: 80,
      baseMult: 7,
      upChips: 35,
      upMult: 3,
      order: 8
    },
    {
      id: 'full_house',
      name: '满堂红',
      shortDesc: '三条加一对',
      baseChips: 60,
      baseMult: 5,
      upChips: 35,
      upMult: 3,
      order: 7
    },
    {
      id: 'flush',
      name: '清一色',
      shortDesc: '五枚同花色',
      baseChips: 50,
      baseMult: 4,
      upChips: 30,
      upMult: 3,
      order: 6
    },
    {
      id: 'straight',
      name: '五连顺',
      shortDesc: '五枚连续点数',
      baseChips: 45,
      baseMult: 4,
      upChips: 30,
      upMult: 3,
      order: 5
    },
    {
      id: 'three_kind',
      name: '三条',
      shortDesc: '三枚同点数',
      baseChips: 40,
      baseMult: 3,
      upChips: 25,
      upMult: 2,
      order: 4
    },
    {
      id: 'two_pair',
      name: '两对',
      shortDesc: '两组对子',
      baseChips: 30,
      baseMult: 3,
      upChips: 20,
      upMult: 2,
      order: 3
    },
    {
      id: 'pair',
      name: '对子',
      shortDesc: '两枚同点数',
      baseChips: 20,
      baseMult: 2,
      upChips: 15,
      upMult: 2,
      order: 2
    },
    {
      id: 'high_card',
      name: '单筹',
      shortDesc: '取最高点数单牌',
      baseChips: 10,
      baseMult: 1,
      upChips: 15,
      upMult: 2,
      order: 1
    }
  ];

  var HAND_MAP = {};
  (function () {
    var i;
    for (i = 0; i < HAND_TYPES.length; i++) {
      HAND_MAP[HAND_TYPES[i].id] = HAND_TYPES[i];
    }
  })();

  var STAGES = [
    {
      stage: 1,
      title: '青铜初试',
      dealer: '铜算童子',
      target: 350,
      reward: 6,
      ruleId: 'none',
      ruleShort: '无负向约束，畅快起手',
      ruleFull: '首重试炼无特殊限制，选 1–5 枚玉骨牌落筹叠倍击穿门槛。',
      taunt: '客官初临算案，先落一筹试手！',
      fateQuote: '咦？客官竟动了天机骰改牌！',
      shock: '咦？这手玉牌叠倍竟如此利落！',
      broken: '铜算已破，诸位庄主在里间候驾！',
      winLine: '筹码尚浅，再去磨磨牌型吧！',
      plays: 4,
      rerolls: 3,
      aura: 2
    },
    {
      stage: 2,
      title: '断朱雀',
      dealer: '赤翎庄主',
      target: 750,
      reward: 7,
      ruleId: 'cut_zhuque',
      ruleShort: '首朱雀不计筹但 +2倍',
      ruleFull: '每手首个计分的朱雀牌不计点数筹码，但直接使倍率 +2。',
      taunt: '朱雀翎火在此断筹，且看你如何破！',
      fateQuote: '借骰改象避我雀火？且看能否成势！',
      shock: '借我断雀之势反叠倍，好胆色！',
      broken: '赤翎折翼……这局算你算透了！',
      winLine: '朱雀火灭，你的筹局也该歇了。',
      plays: 4,
      rerolls: 3,
      aura: 2
    },
    {
      stage: 3,
      title: '机枢锁筹',
      dealer: '机枢掌柜',
      target: 1500,
      reward: 8,
      ruleId: 'lock_reroll',
      ruleShort: '重掷 -1，基础倍率 ×1.2',
      ruleFull: '本重重掷次数减少 1 次（仅 2 次），但每手牌型基础倍率自动 ×1.2。',
      taunt: '机枢少掷一次，倍率自高，敢赌否？',
      fateQuote: '铁盘锁掷，竟被你一骰撬开生门！',
      shock: '咔嗒——算盘齿轮竟被你撑得发烫！',
      broken: '机枢卡死！这手牌算得比铁盘还准！',
      winLine: '少一掷便乱了阵脚，算筹归柜！',
      plays: 4,
      rerolls: 2,
      aura: 2
    },
    {
      stage: 4,
      title: '五筹满局',
      dealer: '玉衡坊主',
      target: 3000,
      reward: 9,
      ruleId: 'five_or_pair',
      ruleShort: '须出满5张或2张对子',
      ruleFull: '本重每次落筹必须恰好出满 5 张玉牌，或恰好打出 2 张同点数对子。',
      taunt: '玉衡案上只认五筹满局，或双玉成对！',
      fateQuote: '在玉衡案上擅改牌骨，倒有几分算计。',
      shock: '满案玉光齐鸣，坊中许久未见此手！',
      broken: '好个满局通杀，玉衡牌坊甘拜下风！',
      winLine: '残筹散牌难登玉衡，请回吧客官。',
      plays: 4,
      rerolls: 3,
      aura: 2
    },
    {
      stage: 5,
      title: '玄铁壁',
      dealer: '镇岳玄铁翁',
      target: 6200,
      reward: 11,
      ruleId: 'iron_wall',
      ruleShort: '高门槛，首手后赠 +1灵气',
      ruleFull: '筹码门槛大幅飙升；但本重首次落筹结算完成后必赠 +1 点天机灵气。',
      taunt: '玄铁高壁在前，赠你一缕灵气破之！',
      fateQuote: '好一记天机改命，老夫这铁壁接下了！',
      shock: '铿锵震岳！老夫这铁壁竟现裂纹！',
      broken: '玄铁崩解……后生可畏，去见天算王！',
      winLine: '蚍蜉撼铁壁，筹分还差火候呐。',
      plays: 4,
      rerolls: 3,
      aura: 2
    },
    {
      stage: 6,
      title: '九霄封象',
      dealer: '九霄天算王',
      target: 12000,
      reward: 15,
      ruleId: 'seal_top_suit',
      ruleShort: '每手禁用本手最多花色下一手',
      ruleFull: '每打出一手后，本手占比最多的花色在下一手将被封印（仍可成牌型但不计分）。',
      taunt: '盛象必封，九霄棋局岂容一色独霸！',
      fateQuote: '区区一骰，也敢篡改九霄牌骨？',
      shock: '逆象改命竟能破封？天算漏此一着！',
      broken: '九霄算盘碎矣……今日你为天算至尊！',
      winLine: '万象皆入吾彀，再修灵符阵势来战！',
      plays: 4,
      rerolls: 3,
      aura: 2
    }
  ];

  var ENDLESS_RULES = [
    {
      title: '赤煞局',
      dealer: '赤煞天官',
      ruleId: 'cut_zhuque',
      ruleShort: '首朱雀不计筹但 +2倍',
      taunt: '无尽赤煞临案，且看你的灵符有多烈！',
      fateQuote: '赤煞劫中擅改牌象，好胆魄！',
      shock: '劫火反被你借势叠倍，惊人！',
      broken: '赤煞暂退，下一劫更险！',
      winLine: '赤煞封案，无尽天算止于此劫。'
    },
    {
      title: '锁机局',
      dealer: '锁机星君',
      ruleId: 'lock_reroll',
      ruleShort: '重掷 -1，基础倍率 ×1.2',
      taunt: '少一掷换星君加倍，可敢一搏？',
      fateQuote: '以天机骰破我星机锁筹，果然老练！',
      shock: '星机险些被你这手筹分冲垮！',
      broken: '锁机已破，算力通天！',
      winLine: '重掷既尽，星机合拢。'
    },
    {
      title: '满局阵',
      dealer: '满局天尊',
      ruleId: 'five_or_pair',
      ruleShort: '须出满5张或2张对子',
      taunt: '非五筹满阵、非双玉成对者莫入！',
      fateQuote: '借骰补齐满阵，算计颇深！',
      shock: '满阵连响，天尊案几亦为之一震！',
      broken: '好手满局，请赴下劫！',
      winLine: '牌阵未满，惜败无尽。'
    },
    {
      title: '玄壁阵',
      dealer: '玄壁斗神',
      ruleId: 'iron_wall',
      ruleShort: '极限壁垒，首手赠 +1灵气',
      taunt: '亿万玄铁铸高垒，赠灵气任你轰击！',
      fateQuote: '天机改命震铁壁，来得好！',
      shock: '这般叠倍狂潮，玄壁亦难久守！',
      broken: '玄壁洞穿！果然有至尊气象！',
      winLine: '壁垒犹在，筹分已竭。'
    },
    {
      title: '封象劫',
      dealer: '九霄太虚王',
      ruleId: 'seal_top_suit',
      ruleShort: '每手禁用本手最多花色下一手',
      taunt: '太虚轮转封盛象，莫令一色断后路！',
      fateQuote: '区区一骰，也敢逆改太虚牌骨？',
      shock: '封印之下竟犹能逆转天算！',
      broken: '太虚亦为你让道，且看你能走多远！',
      winLine: '四象俱封，且待来日再登九霄。'
    }
  ];

  var STAGE_WHISPERS = {
    1: '盲玉匠：「初出铜算堂，便入九霄六重楼。上楼赤翎执火断雀，听牌声莫被火气迷了眼。」',
    2: '盲玉匠：「老朽昔年亦是楼中算客，三楼机枢铁盘少一掷却自生倍势，稳心方见机巧。」',
    3: '盲玉匠：「四楼玉衡坊立规极严，非五筹满案或双玉成对不入账，留一缕灵气改命最稳。」',
    4: '盲玉匠：「五楼玄铁翁守门三十年，壁厚如岳却肯赠客灵气——他也在等能登顶之人。」',
    5: '盲玉匠：「老朽这双目，便是当年直视六楼九霄金算盘所盲。盛象必封，切莫孤注一色！」',
    endless: '盲玉匠：「金算盘已裂，九霄之外尚有太虚无尽劫。老朽压箱玉筹，愿陪客官再算一程。」'
  };

  var SHOP_WHISPERS = [
    '盲玉匠：「听玉声便知成色——鎏金添筹，血玉裂倍，琉璃再鸣。」',
    '盲玉匠：「莫轻玄铁沉重，留于掌中亦能稳镇倍率。」',
    '盲玉匠：「天机骰改一牌，足令残局化作清龙满堂。」',
    '盲玉匠：「玄铁镜映右邻，置位差一寸，筹分差千里。」',
    '盲玉匠：「星宿卷长留牌骨，牌型愈精，后手愈有千钧之势。」',
    '盲玉匠：「九霄楼中灯火不灭，懂舍旧换新者，方闻牌骨清响。」'
  ];

  function getStageConfig(stageNum) {
    if (stageNum <= STAGES.length) {
      var s = STAGES[stageNum - 1];
      return {
        stage: s.stage,
        title: s.title,
        dealer: s.dealer,
        target: s.target,
        reward: s.reward,
        ruleId: s.ruleId,
        ruleShort: s.ruleShort,
        ruleFull: s.ruleFull,
        taunt: s.taunt,
        fateQuote: s.fateQuote,
        shock: s.shock,
        broken: s.broken,
        winLine: s.winLine,
        plays: s.plays,
        rerolls: s.rerolls,
        aura: s.aura,
        endless: false
      };
    }
    var extra = stageNum - 6;
    var pick = ENDLESS_RULES[(extra - 1) % ENDLESS_RULES.length];
    var target = Math.round(12000 * Math.pow(1.72, extra) / 100) * 100;
    return {
      stage: stageNum,
      title: pick.title,
      dealer: pick.dealer,
      target: target,
      reward: 12 + Math.min(8, extra * 2),
      ruleId: pick.ruleId,
      ruleShort: pick.ruleShort,
      ruleFull: pick.ruleShort + '（无尽天算模式第 ' + extra + ' 劫）',
      taunt: pick.taunt,
      fateQuote: pick.fateQuote,
      shock: pick.shock,
      broken: pick.broken,
      winLine: pick.winLine,
      plays: 4,
      rerolls: pick.ruleId === 'lock_reroll' ? 2 : 3,
      aura: 2,
      endless: true
    };
  }

  /* 18 Transformative Talismans */
  var TALISMANS = [
    {
      id: 'chiyan',
      name: '赤焰符',
      glyph: '焰',
      tag: '+倍',
      rarity: 'common',
      cost: 4,
      accent: '#ef4747',
      desc: '每枚计分朱雀牌 +4倍',
      lore: '朱雀余烬，触牌生炽'
    },
    {
      id: 'xuanshui',
      name: '玄水符',
      glyph: '水',
      tag: '+筹',
      rarity: 'common',
      cost: 4,
      accent: '#34b3d4',
      desc: '每枚计分玄武牌 +30筹',
      lore: '玄冥滴露，聚水成筹'
    },
    {
      id: 'baihuxiao',
      name: '白虎啸',
      glyph: '虎',
      tag: '+倍',
      rarity: 'common',
      cost: 4,
      accent: '#f5b93b',
      desc: '每枚计分白虎牌 +4倍',
      lore: '庚金虎啸，裂帛增锋'
    },
    {
      id: 'qinglongyin',
      name: '青龙吟',
      glyph: '龙',
      tag: '+筹',
      rarity: 'common',
      cost: 4,
      accent: '#39c983',
      desc: '每枚计分青龙牌 +30筹',
      lore: '苍龙游案，润玉生辉'
    },
    {
      id: 'shuangsheng',
      name: '双生符',
      glyph: '双',
      tag: '重触',
      rarity: 'rare',
      cost: 6,
      accent: '#5de8ff',
      desc: '每手首张计分牌重触 1 次',
      lore: '一影双形，余响再鸣'
    },
    {
      id: 'suanpangui',
      name: '算盘鬼',
      glyph: '算',
      tag: '+倍',
      rarity: 'common',
      cost: 5,
      accent: '#e5b75a',
      desc: '每剩余 1 次重掷 +6倍',
      lore: '残珠不拨，暗算天机'
    },
    {
      id: 'pofu',
      name: '破釜符',
      glyph: '破',
      tag: '×倍',
      rarity: 'legend',
      cost: 7,
      accent: '#ff5266',
      desc: '本重最后 1 手落筹时总倍率 ×3',
      lore: '绝境孤掷，背水三倍'
    },
    {
      id: 'xuantiejing',
      name: '玄铁镜',
      glyph: '镜',
      tag: '复制',
      rarity: 'legend',
      cost: 8,
      accent: '#c4d8e8',
      desc: '复制紧邻右侧灵符的触发效果',
      lore: '寒镜映邻，借法成双'
    },
    {
      id: 'lianshun',
      name: '连顺符',
      glyph: '连',
      tag: '+倍',
      rarity: 'common',
      cost: 5,
      accent: '#39c983',
      desc: '五连顺/清龙顺 +50筹、+14倍',
      lore: '五筹贯索，势如破竹'
    },
    {
      id: 'qingyisezun',
      name: '清一色尊',
      glyph: '尊',
      tag: '×倍',
      rarity: 'rare',
      cost: 6,
      accent: '#f6cb5a',
      desc: '五张同花色牌型总倍率 ×2.2',
      lore: '万象归一，独尊其宗'
    },
    {
      id: 'yujiangyin',
      name: '玉匠印',
      glyph: '玉',
      tag: '×倍',
      rarity: 'rare',
      cost: 6,
      accent: '#5de8ff',
      desc: '牌库每枚玉质牌使倍率 +0.15×',
      lore: '匠心琢骨，满库生光'
    },
    {
      id: 'gunxueqiu',
      name: '滚雪球',
      glyph: '雪',
      tag: '成长',
      rarity: 'rare',
      cost: 5,
      accent: '#7cd4f5',
      desc: '初始 +4倍，持此符过关 +4倍',
      lore: '微霜积厚，越局逾锋'
    },
    {
      id: 'chengshuang',
      name: '成双印',
      glyph: '对',
      tag: '+倍',
      rarity: 'common',
      cost: 4,
      accent: '#f59f42',
      desc: '对子/两对/满堂红/四喜 +8倍',
      lore: '佳偶成双，福禄相叠'
    },
    {
      id: 'qimen',
      name: '奇门符',
      glyph: '奇',
      tag: '+筹倍',
      rarity: 'common',
      cost: 5,
      accent: '#b987ff',
      desc: '计分奇数牌(1/3/5/7/9) +22筹 +2倍',
      lore: '奇门遁甲，单数藏锋'
    },
    {
      id: 'jubaopen',
      name: '聚宝盆',
      glyph: '宝',
      tag: '+倍钱',
      rarity: 'rare',
      cost: 5,
      accent: '#f6cb5a',
      desc: '每持1钱+1倍(限20)，过关+2钱',
      lore: '铜钱生威，富可敌庄'
    },
    {
      id: 'lingquan',
      name: '灵泉符',
      glyph: '泉',
      tag: '灵气',
      rarity: 'rare',
      cost: 5,
      accent: '#6ae0b6',
      desc: '每重 +1灵气；本重改命每次 +4倍',
      lore: '泉涌灵台，改命愈盛'
    },
    {
      id: 'huntianyi',
      name: '浑天仪',
      glyph: '浑',
      tag: '全计',
      rarity: 'rare',
      cost: 6,
      accent: '#e5b75a',
      desc: '打出玉牌全部计分，且 +45筹',
      lore: '浑天囊括，无一虚筹'
    },
    {
      id: 'tiansuan',
      name: '天算星盘',
      glyph: '星',
      tag: '×倍',
      rarity: 'legend',
      cost: 8,
      accent: '#c48bff',
      desc: '计分含 3 种以上花色时倍率 ×2.5',
      lore: '三象交辉，星盘定鼎'
    },
    {
      id: 'xuleifu',
      name: '蓄雷符',
      glyph: '雷',
      tag: '蓄雷',
      rarity: 'rare',
      cost: 5,
      accent: '#ffd866',
      desc: '本重每重掷1次，总倍率永久 +0.35×',
      lore: '弃旧蓄雷，一落破霄'
    },
    {
      id: 'ranyuyin',
      name: '染玉印',
      glyph: '染',
      tag: '染玉',
      rarity: 'rare',
      cost: 6,
      accent: '#5de8ff',
      desc: '清一色/清龙顺 +40筹，且首牌临时琉璃重触',
      lore: '同象染玉，清响重鸣'
    },
    {
      id: 'wuxinglian',
      name: '连环顺符',
      glyph: '环',
      tag: '阶×',
      rarity: 'rare',
      cost: 6,
      accent: '#4be39c',
      desc: '五连顺/清龙顺每含1枚≥6点牌，总倍 ×1.25',
      lore: '高位连环，阶乘破阵'
    },
    {
      id: 'dujieyin',
      name: '誓劫金印',
      glyph: '誓',
      tag: '誓×2',
      rarity: 'legend',
      cost: 7,
      accent: '#ff6e6e',
      desc: '立誓破局时总倍 ×2.0；未立誓时 +10倍',
      lore: '血誓为引，翻倍定鼎'
    }
  ];

  var TALISMAN_MAP = {};
  (function () {
    var i;
    for (i = 0; i < TALISMANS.length; i++) {
      TALISMAN_MAP[TALISMANS[i].id] = TALISMANS[i];
    }
  })();

  /* 6 Star Constellation Upgrade Scrolls */
  var SCROLLS = [
    {
      id: 'tianshu',
      name: '天枢升阶卷',
      glyph: '枢',
      cost: 4,
      hands: ['pair', 'two_pair'],
      desc: '「对子」+15筹、+2倍；「两对」+20筹、+2倍'
    },
    {
      id: 'tianxuan',
      name: '天璇升阶卷',
      glyph: '璇',
      cost: 4,
      hands: ['three_kind', 'four_kind'],
      desc: '「三条」+25筹、+2倍；「四喜」+35筹、+3倍'
    },
    {
      id: 'tianji',
      name: '天玑升阶卷',
      glyph: '玑',
      cost: 4,
      hands: ['straight'],
      desc: '「五连顺」永久 +30筹、+3倍'
    },
    {
      id: 'tianquan',
      name: '天权升阶卷',
      glyph: '权',
      cost: 4,
      hands: ['flush'],
      desc: '「清一色」永久 +30筹、+3倍'
    },
    {
      id: 'yuheng',
      name: '玉衡升阶卷',
      glyph: '衡',
      cost: 4,
      hands: ['full_house'],
      desc: '「满堂红」永久 +35筹、+3倍'
    },
    {
      id: 'yaoguang',
      name: '摇光升阶卷',
      glyph: '光',
      cost: 4,
      hands: ['straight_flush', 'high_card'],
      desc: '「清龙顺」+45筹、+4倍；「单筹」+15筹、+2倍'
    }
  ];

  function createInitialHandLevels() {
    var lv = {};
    var i;
    for (i = 0; i < HAND_TYPES.length; i++) {
      lv[HAND_TYPES[i].id] = 1;
    }
    return lv;
  }

  function getHandStats(typeId, handLevels) {
    var def = HAND_MAP[typeId] || HAND_MAP.high_card;
    var level = (handLevels && handLevels[typeId]) ? handLevels[typeId] : 1;
    return {
      id: def.id,
      name: def.name,
      level: level,
      baseChips: def.baseChips + (level - 1) * def.upChips,
      baseMult: def.baseMult + (level - 1) * def.upMult
    };
  }

  function createStarterDeck() {
    var deck = [];
    var uid = 1;
    var s, r;
    for (s = 0; s < SUIT_ORDER.length; s++) {
      for (r = 1; r <= 9; r++) {
        deck.push({
          uid: uid++,
          suit: SUIT_ORDER[s],
          rank: r,
          jade: null
        });
      }
    }
    /* Seed 3 starter jade tiles for instant delight */
    var picks = pickDistinctIndices(deck.length, 3);
    deck[picks[0]].jade = 'gold';
    deck[picks[1]].jade = 'blood';
    deck[picks[2]].jade = 'glass';
    return deck;
  }

  function pickDistinctIndices(total, count) {
    var pool = [];
    var i, idx, out = [];
    for (i = 0; i < total; i++) {
      pool.push(i);
    }
    for (i = 0; i < count && pool.length > 0; i++) {
      idx = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  function shuffleArray(arr) {
    var copy = arr.slice();
    var i, j, tmp;
    for (i = copy.length - 1; i > 0; i--) {
      j = Math.floor(Math.random() * (i + 1));
      tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function getTileBaseChips(rank) {
    return rank * 3;
  }

  function hasEffectiveTalisman(talismans, targetId) {
    var i;
    if (!talismans) {
      return false;
    }
    for (i = 0; i < talismans.length; i++) {
      if (talismans[i].id === targetId) {
        return true;
      }
    }
    return false;
  }

  function evaluateHand(tiles, handLevels, talismans, stageConfig) {
    if (!tiles || tiles.length === 0) {
      return null;
    }

    var n = tiles.length;
    var rankMap = {};
    var suitMap = {};
    var i, t, r;
    for (i = 0; i < n; i++) {
      t = tiles[i];
      if (!rankMap[t.rank]) {
        rankMap[t.rank] = [];
      }
      rankMap[t.rank].push(t);
      if (!suitMap[t.suit]) {
        suitMap[t.suit] = [];
      }
      suitMap[t.suit].push(t);
    }

    var groups = [];
    var rankKeys = [];
    for (r in rankMap) {
      if (rankMap.hasOwnProperty(r)) {
        var rNum = parseInt(r, 10);
        rankKeys.push(rNum);
        groups.push({ rank: rNum, tiles: rankMap[r] });
      }
    }
    groups.sort(function (a, b) {
      if (b.tiles.length !== a.tiles.length) {
        return b.tiles.length - a.tiles.length;
      }
      return b.rank - a.rank;
    });
    rankKeys.sort(function (a, b) { return a - b; });

    var isFlush = (n === 5 && Object.keys(suitMap).length === 1);
    var isStraight = false;
    if (n === 5 && rankKeys.length === 5) {
      if (rankKeys[4] - rankKeys[0] === 4) {
        isStraight = true;
      }
    }

    var typeId = 'high_card';
    var scoringTiles = [];
    var isFiveKind = false;

    if (isFlush && isStraight) {
      typeId = 'straight_flush';
      scoringTiles = tiles.slice();
    } else if (groups[0].tiles.length >= 4) {
      typeId = 'four_kind';
      scoringTiles = groups[0].tiles.slice();
      if (groups[0].tiles.length >= 5) {
        isFiveKind = true;
      }
    } else if (n === 5 && groups.length === 2 && groups[0].tiles.length === 3 && groups[1].tiles.length === 2) {
      typeId = 'full_house';
      scoringTiles = tiles.slice();
    } else if (isFlush) {
      typeId = 'flush';
      scoringTiles = tiles.slice();
    } else if (isStraight) {
      typeId = 'straight';
      scoringTiles = tiles.slice();
    } else if (groups[0].tiles.length === 3) {
      typeId = 'three_kind';
      scoringTiles = groups[0].tiles.slice();
    } else if (groups.length >= 2 && groups[0].tiles.length === 2 && groups[1].tiles.length === 2) {
      typeId = 'two_pair';
      scoringTiles = groups[0].tiles.concat(groups[1].tiles);
    } else if (groups[0].tiles.length === 2) {
      typeId = 'pair';
      scoringTiles = groups[0].tiles.slice();
    } else {
      typeId = 'high_card';
      var highest = tiles[0];
      for (i = 1; i < n; i++) {
        if (tiles[i].rank > highest.rank) {
          highest = tiles[i];
        }
      }
      scoringTiles = [highest];
    }

    /* Huntianyi makes all played tiles score */
    var allScore = hasEffectiveTalisman(talismans, 'huntianyi');
    var scoringUidMap = {};
    if (allScore) {
      for (i = 0; i < tiles.length; i++) {
        scoringUidMap[tiles[i].uid] = true;
      }
    } else {
      for (i = 0; i < scoringTiles.length; i++) {
        scoringUidMap[scoringTiles[i].uid] = true;
      }
    }

    var stats = getHandStats(typeId, handLevels);
    var baseChips = stats.baseChips;
    var baseMult = stats.baseMult;
    if (isFiveKind) {
      var fkDef = HAND_MAP.four_kind;
      baseChips = 140 + (stats.level - 1) * fkDef.upChips;
      baseMult = 10 + (stats.level - 1) * fkDef.upMult;
    }
    if (stageConfig && stageConfig.ruleId === 'lock_reroll') {
      baseMult = Math.round(baseMult * 12) / 10;
    }

    var ruleValid = true;
    var ruleWarning = '';
    if (stageConfig && stageConfig.ruleId === 'five_or_pair') {
      var isTwoPairOnly = (n === 2 && typeId === 'pair');
      if (n !== 5 && !isTwoPairOnly) {
        ruleValid = false;
        ruleWarning = '五筹满局：须出满5张或2张对子';
      }
    }

    return {
      typeId: typeId,
      name: isFiveKind ? '五福同筹' : stats.name,
      isFiveKind: isFiveKind,
      isFlush: isFlush,
      level: stats.level,
      baseChips: baseChips,
      baseMult: baseMult,
      scoringUidMap: scoringUidMap,
      ruleValid: ruleValid,
      ruleWarning: ruleWarning
    };
  }

  function resolveTalismanEffectId(talismans, idx) {
    var cur = talismans[idx];
    if (!cur) {
      return null;
    }
    if (cur.id === 'xuantiejing') {
      if (idx + 1 < talismans.length && talismans[idx + 1].id !== 'xuantiejing') {
        return talismans[idx + 1].id;
      }
      return null;
    }
    return cur.id;
  }

  function countDeckJades(deck) {
    var count = 0;
    var i;
    for (i = 0; i < deck.length; i++) {
      if (deck[i].jade) {
        count++;
      }
    }
    return count;
  }

  function previewHandResonance(tiles, handLevels, talismans, stageConfig, stateSnap, heldTiles) {
    var evalRes = evaluateHand(tiles, handLevels, talismans, stageConfig);
    var slotFlags = [];
    var i, tIdx;
    for (tIdx = 0; tIdx < (talismans ? talismans.length : 0); tIdx++) {
      slotFlags.push(false);
    }
    if (!evalRes || !evalRes.ruleValid) {
      return { total: -1, chips: 0, mult: 0, resonanceCount: 0, slotFlags: slotFlags };
    }
    var chips = evalRes.baseChips;
    var mult = evalRes.baseMult;
    var sealedSuit = stateSnap ? stateSnap.sealedSuit : null;
    var firstZhuqueCut = false;
    var firstTileSeen = false;
    var scoredSuits = {};
    var isFlushHand = (evalRes.isFlush || evalRes.typeId === 'flush' || evalRes.typeId === 'straight_flush');
    var isStraightHand = (evalRes.typeId === 'straight' || evalRes.typeId === 'straight_flush');
    var highRankCount = 0;
    var j, tile, triggers, effId;

    for (i = 0; i < tiles.length; i++) {
      tile = tiles[i];
      if (!evalRes.scoringUidMap[tile.uid]) {
        continue;
      }
      if (sealedSuit && tile.suit === sealedSuit) {
        continue;
      }
      scoredSuits[tile.suit] = true;
      if (tile.rank >= 6) {
        highRankCount++;
      }
      triggers = 1;
      if (tile.jade === 'glass') {
        triggers += 1;
      }
      if (!firstTileSeen) {
        firstTileSeen = true;
        for (tIdx = 0; tIdx < talismans.length; tIdx++) {
          effId = resolveTalismanEffectId(talismans, tIdx);
          if (effId === 'shuangsheng') {
            triggers += 1;
            slotFlags[tIdx] = true;
          } else if (effId === 'ranyuyin' && isFlushHand) {
            triggers += 1;
            slotFlags[tIdx] = true;
          }
        }
      }
      for (j = 0; j < triggers; j++) {
        if (stageConfig && stageConfig.ruleId === 'cut_zhuque' && tile.suit === 'zhuque' && !firstZhuqueCut) {
          firstZhuqueCut = true;
          mult = Math.round((mult + 2) * 10) / 10;
        } else {
          chips += getTileBaseChips(tile.rank);
        }
        if (tile.jade === 'gold') {
          chips += 35;
        } else if (tile.jade === 'blood') {
          mult = Math.round(mult * 15) / 10;
        }
        for (tIdx = 0; tIdx < talismans.length; tIdx++) {
          effId = resolveTalismanEffectId(talismans, tIdx);
          if (effId === 'chiyan' && tile.suit === 'zhuque') {
            mult = Math.round((mult + 4) * 10) / 10;
            slotFlags[tIdx] = true;
          } else if (effId === 'xuanshui' && tile.suit === 'xuanwu') {
            chips += 30;
            slotFlags[tIdx] = true;
          } else if (effId === 'baihuxiao' && tile.suit === 'baihu') {
            mult = Math.round((mult + 4) * 10) / 10;
            slotFlags[tIdx] = true;
          } else if (effId === 'qinglongyin' && tile.suit === 'qinglong') {
            chips += 30;
            slotFlags[tIdx] = true;
          } else if (effId === 'qimen' && (tile.rank % 2 === 1)) {
            chips += 22;
            mult = Math.round((mult + 2) * 10) / 10;
            slotFlags[tIdx] = true;
          }
        }
      }
    }

    if (heldTiles && heldTiles.length > 0) {
      for (i = 0; i < heldTiles.length; i++) {
        if (heldTiles[i].jade === 'iron') {
          mult = Math.round((mult + 5) * 10) / 10;
        }
      }
    }

    var suitCount = Object.keys(scoredSuits).length;
    var rerollsLeft = stateSnap ? stateSnap.rerollsLeft : 0;
    var rerollsUsed = stateSnap ? (stateSnap.stageRerollsUsed || 0) : 0;
    var playsLeft = stateSnap ? stateSnap.playsLeft : 2;
    var coins = stateSnap ? stateSnap.coins : 0;
    var jadeCount = stateSnap ? stateSnap.deckJadeCount : 3;
    var snowballMult = stateSnap ? stateSnap.snowballMult : 4;
    var diceUsed = stateSnap ? stateSnap.stageDiceUsed : 0;
    var oathActive = !!(stateSnap && stateSnap.oathActive);

    for (tIdx = 0; tIdx < talismans.length; tIdx++) {
      effId = resolveTalismanEffectId(talismans, tIdx);
      if (effId === 'suanpangui' && rerollsLeft > 0) {
        mult = Math.round((mult + rerollsLeft * 6) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'pofu' && playsLeft === 1) {
        mult = Math.round(mult * 3 * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'lianshun' && isStraightHand) {
        chips += 50;
        mult = Math.round((mult + 14) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'qingyisezun' && isFlushHand) {
        mult = Math.round(mult * 2.2 * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'yujiangyin' && jadeCount > 0) {
        var yMul = Math.round((1 + jadeCount * 0.15) * 100) / 100;
        mult = Math.round(mult * yMul * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'gunxueqiu') {
        mult = Math.round((mult + snowballMult) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'chengshuang' && (evalRes.typeId === 'pair' || evalRes.typeId === 'two_pair' || evalRes.typeId === 'full_house' || evalRes.typeId === 'four_kind')) {
        mult = Math.round((mult + 8) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'jubaopen' && coins > 0) {
        mult = Math.round((mult + Math.min(20, coins)) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'lingquan' && diceUsed > 0) {
        mult = Math.round((mult + diceUsed * 4) * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'huntianyi') {
        chips += 45;
        slotFlags[tIdx] = true;
      } else if (effId === 'tiansuan' && suitCount >= 3) {
        mult = Math.round(mult * 2.5 * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'xuleifu' && rerollsUsed > 0) {
        var xMul = Math.round((1 + rerollsUsed * 0.35) * 100) / 100;
        mult = Math.round(mult * xMul * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'ranyuyin' && isFlushHand) {
        chips += 40;
        slotFlags[tIdx] = true;
      } else if (effId === 'wuxinglian' && isStraightHand && highRankCount > 0) {
        var wMul = Math.round(Math.pow(1.25, highRankCount) * 100) / 100;
        mult = Math.round(mult * wMul * 10) / 10;
        slotFlags[tIdx] = true;
      } else if (effId === 'dujieyin') {
        if (oathActive) {
          mult = Math.round(mult * 2 * 10) / 10;
        } else {
          mult = Math.round((mult + 10) * 10) / 10;
        }
        slotFlags[tIdx] = true;
      }
    }

    var resCount = 0;
    for (tIdx = 0; tIdx < slotFlags.length; tIdx++) {
      if (slotFlags[tIdx]) resCount++;
    }
    return {
      total: Math.round(chips * mult),
      chips: chips,
      mult: mult,
      resonanceCount: resCount,
      slotFlags: slotFlags
    };
  }

  function estimateHandScore(tiles, handLevels, talismans, stageConfig, stateSnap, heldTiles) {
    return previewHandResonance(tiles, handLevels, talismans, stageConfig, stateSnap, heldTiles).total;
  }

  function findBestSelection(hand, handLevels, talismans, stageConfig, stateSnap) {
    var n = hand.length;
    var bestMask = 0;
    var bestScore = -1;
    var bestBits = 99;
    var bestWastedJades = 99;
    var bestWastedRank = 999;
    var bestPreview = null;
    var bestEval = null;
    var limit = 1 << n;
    var mask, sub, held, i, bits, preview, evalRes, sc, wastedJades, wastedRank, better;

    for (mask = 1; mask < limit; mask++) {
      bits = 0;
      sub = [];
      held = [];
      for (i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          bits++;
          if (bits > 5) {
            break;
          }
          sub.push(hand[i]);
        } else {
          held.push(hand[i]);
        }
      }
      if (bits === 0 || bits > 5) {
        continue;
      }
      evalRes = evaluateHand(sub, handLevels, talismans, stageConfig);
      if (!evalRes || !evalRes.ruleValid) {
        continue;
      }
      preview = previewHandResonance(sub, handLevels, talismans, stageConfig, stateSnap, held);
      sc = preview ? preview.total : -1;
      if (sc < 0) {
        continue;
      }

      wastedJades = 0;
      wastedRank = 0;
      for (i = 0; i < sub.length; i++) {
        if (!evalRes.scoringUidMap[sub[i].uid]) {
          if (sub[i].jade) {
            wastedJades++;
          }
          wastedRank += sub[i].rank;
        }
      }

      better = false;
      if (sc > bestScore) {
        better = true;
      } else if (sc === bestScore) {
        if (bits < bestBits) {
          better = true;
        } else if (bits === bestBits && wastedJades < bestWastedJades) {
          better = true;
        } else if (bits === bestBits && wastedJades === bestWastedJades && wastedRank < bestWastedRank) {
          better = true;
        }
      }

      if (better) {
        bestScore = sc;
        bestMask = mask;
        bestBits = bits;
        bestWastedJades = wastedJades;
        bestWastedRank = wastedRank;
        bestPreview = preview;
        bestEval = evalRes;
      }
    }

    var selectedUids = [];
    for (i = 0; i < n; i++) {
      if (bestMask & (1 << i)) {
        selectedUids.push(hand[i].uid);
      }
    }
    return {
      uids: selectedUids,
      estimatedScore: bestScore,
      chips: bestPreview ? bestPreview.chips : 0,
      mult: bestPreview ? bestPreview.mult : 0,
      resonanceCount: bestPreview ? bestPreview.resonanceCount : 0,
      handName: bestEval ? bestEval.name : ''
    };
  }

  function getDominantSuit(hand, excludeUid, excludeSuit, sealedSuit) {
    var counts = { zhuque: 0, xuanwu: 0, baihu: 0, qinglong: 0 };
    var i;
    for (i = 0; i < hand.length; i++) {
      if (hand[i].uid === excludeUid) {
        continue;
      }
      if (excludeSuit && hand[i].suit === excludeSuit) {
        continue;
      }
      if (sealedSuit && hand[i].suit === sealedSuit) {
        continue;
      }
      counts[hand[i].suit] = (counts[hand[i].suit] || 0) + 1;
    }
    var bestSuit = null;
    var bestVal = 0;
    for (i = 0; i < SUIT_ORDER.length; i++) {
      var sid = SUIT_ORDER[i];
      if ((excludeSuit && sid === excludeSuit) || (sealedSuit && sid === sealedSuit)) {
        continue;
      }
      if (counts[sid] > bestVal) {
        bestVal = counts[sid];
        bestSuit = sid;
      }
    }
    return bestSuit;
  }

  global.SpiritData = {
    SUIT_ORDER: SUIT_ORDER,
    SUITS: SUITS,
    JADES: JADES,
    JADE_RANDOM_LIST: JADE_RANDOM_LIST,
    JADE_ALL_LIST: JADE_ALL_LIST,
    HAND_TYPES: HAND_TYPES,
    HAND_MAP: HAND_MAP,
    STAGES: STAGES,
    STAGE_WHISPERS: STAGE_WHISPERS,
    SHOP_WHISPERS: SHOP_WHISPERS,
    TALISMANS: TALISMANS,
    TALISMAN_MAP: TALISMAN_MAP,
    SCROLLS: SCROLLS,
    getStageConfig: getStageConfig,
    createInitialHandLevels: createInitialHandLevels,
    getHandStats: getHandStats,
    createStarterDeck: createStarterDeck,
    pickDistinctIndices: pickDistinctIndices,
    shuffleArray: shuffleArray,
    getTileBaseChips: getTileBaseChips,
    evaluateHand: evaluateHand,
    resolveTalismanEffectId: resolveTalismanEffectId,
    countDeckJades: countDeckJades,
    previewHandResonance: previewHandResonance,
    estimateHandScore: estimateHandScore,
    findBestSelection: findBestSelection,
    getDominantSuit: getDominantSuit
  };
})(window);

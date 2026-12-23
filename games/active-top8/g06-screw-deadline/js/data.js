(function (global) {
  'use strict';

  var STAGE = {
    W: 360,
    H: 520,
    RESERVE_Y: 6,
    RESERVE_H: 24,
    BOX_Y: 35,
    BOX_H: 66,
    BOX_W: 102,
    BOX_GAP: 11,
    BOX_START_X: 16,
    STAGING_Y: 110,
    STAGING_H: 42,
    STAGING_MAX: 5,
    MAX_RUSH_DEBT: 2,
    DIRECTOR_RESCUE_MAX: 1,
    BOARD_X: 14,
    BOARD_Y: 160,
    BOARD_W: 332,
    BOARD_H: 348,
    SCREW_R: 11.5,
    TOUCH_OFFSET_Y: -2,
    TOUCH_EXTRA_R: 7
  };

  var COLOR_KEYS = ['coral', 'cyan', 'lemon', 'violet', 'emerald'];

  var COLORS = {
    coral: {
      key: 'coral',
      name: '珊瑚红',
      main: '#FF4D5E',
      dark: '#B51A30',
      light: '#FFA8B0',
      boxBg: '#FFE5E8',
      acrylic: 'rgba(255, 78, 98, 0.78)',
      acrylicEdge: 'rgba(255, 210, 216, 0.94)',
      acrylicDark: 'rgba(168, 22, 44, 0.92)',
      mark: 'cross'
    },
    cyan: {
      key: 'cyan',
      name: '电光青',
      main: '#00B4D8',
      dark: '#006A86',
      light: '#92EEFF',
      boxBg: '#DEF9FF',
      acrylic: 'rgba(8, 182, 220, 0.76)',
      acrylicEdge: 'rgba(198, 248, 255, 0.94)',
      acrylicDark: 'rgba(0, 102, 132, 0.92)',
      mark: 'slot'
    },
    lemon: {
      key: 'lemon',
      name: '柠檬黄',
      main: '#F5AD00',
      dark: '#9E6200',
      light: '#FFE57F',
      boxBg: '#FFF4CC',
      acrylic: 'rgba(248, 184, 20, 0.80)',
      acrylicEdge: 'rgba(255, 246, 198, 0.96)',
      acrylicDark: 'rgba(166, 104, 0, 0.92)',
      mark: 'triangle'
    },
    violet: {
      key: 'violet',
      name: '葡萄紫',
      main: '#8B5CF6',
      dark: '#4E22B2',
      light: '#D3C0FF',
      boxBg: '#EFE7FF',
      acrylic: 'rgba(140, 94, 246, 0.76)',
      acrylicEdge: 'rgba(228, 216, 255, 0.94)',
      acrylicDark: 'rgba(78, 34, 178, 0.92)',
      mark: 'diamond'
    },
    emerald: {
      key: 'emerald',
      name: '薄荷绿',
      main: '#10B981',
      dark: '#066F4B',
      light: '#8EF4D0',
      boxBg: '#D9FAEE',
      acrylic: 'rgba(18, 188, 130, 0.76)',
      acrylicEdge: 'rgba(196, 252, 232, 0.94)',
      acrylicDark: 'rgba(6, 112, 76, 0.92)',
      mark: 'circle'
    }
  };

  // Pure campus-deadline theme pools (0 workplace jargon leak)
  var LEVEL_LABELS = [
    ['早八点名', '闹钟贪睡', '课表打卡', '冲教学楼', '签到码', '咖啡续命'],
    ['体测1000米', '引体向上', '肺活量', '50米冲刺', '坐位体前屈', '仰卧起坐', '体测免测单', '操场打卡'],
    ['小组背锅', '已读不回', 'PPT谁做', '组长画饼', '终稿v9', '摸鱼划水', '上台答辩', '临时改稿', '凌晨合稿', '甩锅群聊'],
    ['论文盲审', '查重38%', '导师催稿', '格式崩了', '参考文献', '致谢空白', '降重通宵', '数据重跑', '盲审大修', '图表重绘', '目录乱码', '摘要重写'],
    ['延毕红牌', '学分审计', '毕业答辩', '高数重修', '毕设终稿', '导师签字', '教务排队', '挂科预警', '宿舍断电', '校园网崩', '选课卡死', '补考冲刺', '顺利拿证', '学位核验']
  ];

  // Dedicated 28-item Endless campus deadline pool
  var ENDLESS_LABELS = [
    '实验报告', '查寝突击', '四六级冲刺', '期末通宵',
    '综测加分', '保研面试', '奖学金答辩', '实习证明',
    '晚自习打卡', '抢图书馆座', '校园跑2km', '素拓学时',
    '重修缴费', '缓考申请', '教务崩了', '选修凑学分',
    '二课学分', '实训周报', '机房排队', '编译报错',
    '开题答辩', '中期检查', '外文翻译', '实习日志',
    '退课截止', '绩点保卫战', '体测补测', '离校手续'
  ];

  var ENDLESS_WAVES = [
    { name: '期末周突袭', subtitle: '异形板加码，三大机关齐上阵！' },
    { name: '综测修罗场', subtitle: '先拆钥匙主钉，借暂存孔破局！' },
    { name: '保研拉锯战', subtitle: '掀板揭开盲审，算准封箱破封条！' },
    { name: '补考大逃杀', subtitle: '五层压板互咬，稳住暂存别爆仓！' },
    { name: '答辩总清算', subtitle: '巧用单钉垂摆，打出连环封箱！' },
    { name: '离校极限周', subtitle: '毕业倒计时，把最后一块死线板拆空！' }
  ];

  // 5 Authored Shaped Industrial Blueprints (exact progressive mechanic introduction)
  var LEVELS = [
    {
      index: 0,
      id: 'lv1',
      name: '早八热身',
      subtitle: '先拧亮金环同色钉，10秒首箱封合！',
      seed: 202601,
      layers: 2,
      plateCount: 4,
      screwCount: 12,
      colorCount: 3,
      layerPlates: [2, 2],
      plateScrews: [3, 3, 3, 3],
      shapePlan: ['rect', 'rect', 'disc', 'bar'],
      mechanics: { blind: 0, chains: 0, seals: [] },
      occTarget: [0.28, 0.48]
    },
    {
      index: 1,
      id: 'lv2',
      name: '体测大逃杀',
      subtitle: '新机关：掀开上层板，揭开盲审?钉！',
      seed: 202602,
      layers: 3,
      plateCount: 7,
      screwCount: 21,
      colorCount: 4,
      layerPlates: [2, 3, 2],
      plateScrews: [3, 3, 3, 3, 3, 3, 3],
      shapePlan: ['rect', 'rect', 'lbracket', 'lbracket', 'bar', 'disc', 'bar'],
      mechanics: { blind: 3, chains: 0, seals: [] },
      occTarget: [0.40, 0.58]
    },
    {
      index: 2,
      id: 'lv3',
      name: '小组全员背锅',
      subtitle: '新机关：先拆钥匙主钉，崩断甩锅链！',
      seed: 202603,
      layers: 4,
      plateCount: 9,
      screwCount: 30,
      colorCount: 4,
      layerPlates: [2, 2, 3, 2],
      plateScrews: [4, 4, 3, 4, 3, 3, 3, 3, 3],
      shapePlan: ['rect', 'rect', 'lbracket', 'lbracket', 'tplate', 'tplate', 'bar', 'hex', 'bar'],
      mechanics: { blind: 2, chains: 2, seals: [] },
      occTarget: [0.40, 0.58]
    },
    {
      index: 3,
      id: 'lv4',
      name: '论文盲审夜',
      subtitle: '新机关：每封1箱震裂红漆导师封条！',
      seed: 202604,
      layers: 4,
      plateCount: 11,
      screwCount: 36,
      colorCount: 5,
      layerPlates: [3, 3, 3, 2],
      plateScrews: [4, 3, 4, 3, 3, 4, 3, 3, 3, 3, 3],
      shapePlan: ['rect', 'rect', 'rect', 'lbracket', 'lbracket', 'tplate', 'hex', 'hex', 'bar', 'disc', 'tplate'],
      mechanics: { blind: 3, chains: 1, seals: [1, 1, 2] },
      occTarget: [0.40, 0.58]
    },
    {
      index: 4,
      id: 'lv5',
      name: '终极延毕危机',
      subtitle: '五层异形巨塔！盲审+锁链+封条齐发！',
      seed: 202605,
      layers: 5,
      plateCount: 13,
      screwCount: 45,
      colorCount: 5,
      layerPlates: [3, 3, 3, 2, 2],
      plateScrews: [4, 4, 4, 4, 4, 3, 4, 4, 3, 3, 3, 3, 2],
      shapePlan: ['rect', 'rect', 'rect', 'lbracket', 'lbracket', 'bar', 'tplate', 'tplate', 'hex', 'disc', 'lbracket', 'hex', 'bar'],
      mechanics: { blind: 4, chains: 2, seals: [1, 2, 3] },
      occTarget: [0.40, 0.58]
    }
  ];

  var PROPS_META = {
    openBox3: {
      key: 'openBox3',
      title: '加打一孔',
      shortDesc: '开第3盒',
      fullDesc: '解锁第3个彩色工具盒并自动吸附同色暂存螺丝',
      hotkey: '1'
    },
    packBox1: {
      key: 'packBox1',
      title: '强拆封箱',
      shortDesc: '秒包1号盒',
      fullDesc: '优先从托盘与暂存抽同色螺丝封满1号盒，必要时电钻穿板强拆',
      hotkey: '2'
    },
    clearStaging: {
      key: 'clearStaging',
      title: '清空孔位',
      shortDesc: '移入托盘',
      fullDesc: '把全部暂存螺丝（含5/5急救态）平移到VIP应急托盘，瞬间回满空间',
      hotkey: '3'
    }
  };

  var QUIPS = {
    start: [
      '工坊就位，把今日死线一颗颗拧成废铁！',
      '拧下3颗同色螺丝自动封箱，满绩交卷就看这波！',
      '先找亮金环匹配钉下手，连环拆板最解压！'
    ],
    pack: [
      '咔哒扣盖！这科死线稳稳结课！',
      '干脆利落，又一箱同色螺丝完美入库！',
      '手速稳得像电动批头，继续拆下一块！',
      '封箱落袋，死线进度条又短了一截！'
    ],
    combo: [
      '连锁封箱！暂存孔自动清空，节奏拉满了！',
      '连击起飞！手速快过抢选修课！',
      '满绩狂飙！死线板根本招架不住！',
      '一气呵成连封带拆，考神附体了吧！'
    ],
    hinge: [
      '只剩一颗孤钉，板子一摆底下全露馅了！',
      '单钉垂摆让路，下层压住的宝藏解锁！',
      '铰链松动晃起来了，趁势把底钉端掉！'
    ],
    fall: [
      '咣当！又一块死线亚克力板彻底结课！',
      '螺丝清零，板子原地报废坠落！',
      '清脆拆飞！这门作业彻底划掉！'
    ],
    pressure: [
      '差1颗凑满箱！先借暂存孔掀开上层压板抠出来！',
      '差1颗满箱！最后那颗压在板底，算准顺序掀开它！',
      '连封手感火热？导演藏了颗压轴板底钉等你撬出来！'
    ],
    combo_feed: [
      '好箱到位！场上现成同色钉直接连收一波！',
      '配盒顺手得很，抓住机会打一波连环封箱！'
    ],
    blind_reveal: [
      '嘶啦！盲审封条撕开，底牌颜色彻底曝光！',
      '盲审出分了！这颗隐藏螺丝终于露出真色！',
      '掀板就出分，盲审底牌总算看清了！'
    ],
    chain_break: [
      '咔嘣！钥匙主钉一拔，甩锅黄铜链应声崩断！',
      '锁链碎裂！被绑住的螺丝原地自由可拧！',
      '斩断甩锅链！这波跨板解套太帅了！'
    ],
    chain_locked: [
      '被黄铜锁链拉住了！先拧金色闪烁的钥匙主钉！',
      '甩锅链正绷着呢，拔掉另一端的钥匙主钉就能松绑！',
      '锁链纹丝不动，先去拆那颗带徽章的钥匙主钉！'
    ],
    seal_crack: [
      '咔嚓！封箱震波裂开了一层红漆导师封条！',
      '红漆封条出现裂纹，再封几箱就能彻底震碎！',
      '导师红印松动了，继续封箱把它震爆！'
    ],
    seal_shatter: [
      '咔嚓震碎！导师红漆封条全清，这颗直接能拧！',
      '破封大吉！红漆封条碎一地，这颗关键钉归你了！',
      '封箱震碎红漆印，底牌通道全线打通！'
    ],
    seal_locked: [
      '这颗盖着红漆导师封条，每封1箱自动裂开1层！',
      '先凑满顶部工具盒封箱，用震波把红漆封条震碎！',
      '红漆封条硬扛住了，去封箱就能顺手解开它！'
    ],
    warning: [
      '警报！仅剩最后1个暂存孔，先凑满箱或备好道具！',
      '4/5 红线拉响！别乱点异色钉，准备清空孔位！',
      '暂存槽快顶到头了，看看能不能开第3盒泄压！'
    ],
    rescue_window: [
      '爆仓急救 · 任选道具清槽或重开',
      '5/5 爆仓急救 · 任选高亮道具清槽或重开'
    ],
    rescue_saved: [
      '绝境急救成功！暂存孔松绑，继续把死线拧爆！',
      '稳住了！差点延毕的一局被你硬生生救回来！'
    ],
    stuck: [
      '暂存孔有点挤，优先盯住带亮金环的匹配钉！',
      '先拆只剩2颗钉的上层板，掀开底牌就能解套！'
    ],
    prop_openBox3: [
      '加打一孔！3盒并行收钉，操作空间瞬间翻倍！',
      '第3工具盒上线，暂存孔立马松了一大口气！'
    ],
    prop_packBox1: [
      '电钻出击！1号工具盒强拆秒封！',
      '强拆封箱完成，顺手把压板也震松了！'
    ],
    prop_clearStaging: [
      '暂存孔全部托管进VIP托盘，原地满血复活！',
      '5孔瞬间清空，赶在死线前抢救成功！'
    ],
    locked: [
      '这颗被上层板压着呢，先拧掉金色闪烁的顶层钉！',
      '先拆上面那块红框压板，底下的螺丝就能拿到了！'
    ],
    win: [
      '全部死线清空！提前满绩交卷！',
      '一块板都没剩，今天全校你交卷最快！',
      '漂亮交卷！下一门死线已经在催了！'
    ],
    lose: [
      '暂存5孔全部塞满且道具耗尽，0.1秒重开再拧！',
      '这波节奏稍微卡住，换个拆板顺序绝对稳过！'
    ],
    fever_overdrive: [
      '⚡ 狂暴过载启动！6.5秒双倍得分 + 封箱磁吸清暂存！',
      '⚡ 电动批头超频！得分 ×2，封箱直接把暂存钉吸空！'
    ],
    fever_magnet: [
      '⚡ 磁吸过载生效！暂存孔螺丝被直接吸走泄压！',
      '⚡ 过载磁吸清仓！手速不停继续连封！'
    ],
    rush_spawn: [
      '⚡ 导师加急金盒！限时封箱立奖 +250分 +补道具，超时记死线债！',
      '⚡ 加急单空降！准时封箱赚大奖，超时将锁1格暂存孔！'
    ],
    rush_win: [
      '⚡ 加急金盒准时交差！+250分并补发道具充能！',
      '⚡ 导师点赞！加急单秒封，额外道具已入账！'
    ],
    rush_expire: [
      '💥 死线债！过载清零，红印锁槽 -1 格！',
      '💥 加急超时！锁 1 格槽，封金盒清债！'
    ],
    rush_debt_clear: [
      '⚡ 死线债清偿！暂存红印解除，槽位重新开放！',
      '⚡ 加急准时交卷！成功清债，暂存槽满血恢复！'
    ],
    lose_rescue_exhausted: [
      '本关救场次数已用尽(0/1)，暂存爆仓！0.1秒重开再战！',
      '本关救场机会已用完，换个拆板顺序绝对稳过！'
    ]
  };

  var LEVEL_CLEAR_REMARKS = [
    '闹钟刚响第二遍，早八签到板已经被你拧成了废铁。',
    '1000米免测单到手，盲审底牌全揭，体测当场满分结课！',
    '甩锅黄铜链一根不留，全组PPT你一个人拧出了答辩特等奖。',
    '导师红漆封条震得稀碎，查重稳过，今晚终于能关灯睡觉！',
    '五层延毕巨塔原地清空！学位证到手，全校死线正式毕业！'
  ];

  var DIRECTOR_STATUS = {
    RESCUE: 'AI导演：配盒支援中',
    FLOW: 'AI导演：心流控局中',
    COMBO: 'AI导演：连击喂球中',
    FEVER: '⚡ 狂暴过载：×2得分 + 磁吸清仓',
    DEBT: '⚠ 死线债生效：封金盒清债',
    CHALLENGE: 'AI导演：层叠施压中',
    CRISIS: '主管救场：点道具自救',
    CLEAR: 'AI导演：满绩收工'
  };

  // Calibrated 7-tier campus progression aligned with real Lv1->Lv5 cumulative score (~9600-13200) -> Endless (20000+)
  var TITLES = [
    { minScore: 0, title: '早八实习拧手' },
    { minScore: 800, title: '早八满勤拧手' },
    { minScore: 2200, title: '体测操场拆解员' },
    { minScore: 4200, title: '小组反甩锅大师' },
    { minScore: 6600, title: '论文盲审破封王' },
    { minScore: 9600, title: '满绩死线粉碎机' },
    { minScore: 20000, title: '无尽工坊传奇院士' }
  ];

  function getTitleProgress(score) {
    var curIdx = 0;
    for (var i = 0; i < TITLES.length; i++) {
      if (score >= TITLES[i].minScore) curIdx = i;
    }
    var cur = TITLES[curIdx];
    var next = curIdx + 1 < TITLES.length ? TITLES[curIdx + 1] : null;
    if (!next) {
      return {
        currentTitle: cur.title,
        nextTitle: null,
        diff: 0,
        pct: 100
      };
    }
    var span = Math.max(1, next.minScore - cur.minScore);
    var pct = Math.max(0, Math.min(100, Math.round(((score - cur.minScore) / span) * 100)));
    return {
      currentTitle: cur.title,
      nextTitle: next.title,
      diff: Math.max(0, next.minScore - score),
      pct: pct
    };
  }

  function evaluateTranscript(stats) {
    var s = stats || {};
    var isWin = !!s.isWin;
    var propsUsed = s.propsUsed || 0;
    var peakStaging = s.peakStaging || 0;
    var maxCombo = s.maxCombo || 0;
    var lvIdx = s.levelIndex || 0;
    var boxesPacked = s.boxesPacked || 0;
    var totalBoxes = s.totalBoxes || 1;

    var gpaNum = '0.0';
    var gpaTag = '延毕预警';
    var gpaClass = 'gpa-fail';
    if (isWin) {
      if (propsUsed === 0) {
        gpaNum = '4.0';
        gpaTag = '满绩结课';
        gpaClass = 'gpa-40';
      } else if (propsUsed === 1) {
        gpaNum = '3.7';
        gpaTag = '优等结课';
        gpaClass = 'gpa-37';
      } else {
        gpaNum = '3.3';
        gpaTag = '顺利结课';
        gpaClass = 'gpa-33';
      }
    }

    var stamps = [];
    if (isWin) {
      if (propsUsed === 0) stamps.push({ text: '裸考满绩', tone: 'gold' });
      if (s.rushCleared > 0 && stamps.length < 3) stamps.push({ text: '加急达人', tone: 'gold' });
      if (s.feverCount > 0 && stamps.length < 3) stamps.push({ text: '过载狂飙', tone: 'amber' });
      if (peakStaging <= 1 && stamps.length < 3) stamps.push({ text: '空仓洁癖', tone: 'teal' });
      if (s.rescueSaved && stamps.length < 3) stamps.push({ text: '绝境翻盘', tone: 'crimson' });
      if (maxCombo >= 2 && stamps.length < 3) stamps.push({ text: '连封 ×' + maxCombo, tone: 'amber' });
      if (stamps.length === 0) stamps.push({ text: '死线压哨过', tone: 'amber' });
    } else {
      if (boxesPacked >= Math.max(1, totalBoxes - 2)) {
        stamps.push({ text: '差点交卷', tone: 'amber' });
      } else {
        stamps.push({ text: '暂存爆仓', tone: 'crimson' });
      }
      if (maxCombo >= 2) stamps.push({ text: '连封 ×' + maxCombo, tone: 'amber' });
    }
    if (stamps.length > 3) stamps = stamps.slice(0, 3);

    var remark;
    if (isWin) {
      if (lvIdx >= 0 && lvIdx < LEVEL_CLEAR_REMARKS.length) {
        remark = LEVEL_CLEAR_REMARKS[lvIdx];
      } else {
        var eNum = lvIdx - LEVELS.length + 1;
        remark = '第 #' + eNum + ' 轮极限死线全清空，教务系统已为你单开荣誉栏！';
      }
    } else {
      remark = s.rescueExhausted
        ? '本关主管救场已用尽(0/1)！控制暂存与死线债，重开立刻翻盘！'
        : (boxesPacked >= Math.max(1, totalBoxes - 2)
          ? '就差最后临门一脚！换个掀板顺序，这科稳拿满绩！'
          : '暂存孔塞满啦！先清顶层关键钉，0.1秒重开翻盘！');
    }

    return {
      gpaNum: gpaNum,
      gpaTag: gpaTag,
      gpaClass: gpaClass,
      stamps: stamps,
      remark: remark,
      titleProgress: getTitleProgress(s.score || 0)
    };
  }

  var S5Data = {
    STAGE: STAGE,
    COLOR_KEYS: COLOR_KEYS,
    COLORS: COLORS,
    LEVEL_LABELS: LEVEL_LABELS,
    ENDLESS_LABELS: ENDLESS_LABELS,
    ENDLESS_WAVES: ENDLESS_WAVES,
    DEADLINE_LABELS: ENDLESS_LABELS,
    LEVELS: LEVELS,
    PROPS_META: PROPS_META,
    QUIPS: QUIPS,
    LEVEL_CLEAR_REMARKS: LEVEL_CLEAR_REMARKS,
    DIRECTOR_STATUS: DIRECTOR_STATUS,
    TITLES: TITLES,
    getLabelsForLevel: function (levelIndex) {
      if (levelIndex >= 0 && levelIndex < LEVEL_LABELS.length) {
        return LEVEL_LABELS[levelIndex];
      }
      return ENDLESS_LABELS;
    },
    getTitleForScore: function (score) {
      return getTitleProgress(score).currentTitle;
    },
    getTitleProgress: getTitleProgress,
    evaluateTranscript: evaluateTranscript
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Data;
  }
  if (global) {
    global.S5Data = S5Data;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));

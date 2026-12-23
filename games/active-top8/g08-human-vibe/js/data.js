/* Static offline UTF-8 game data for 《活人感大作战：今天也要装正常》 (04-human-vibe).
 * Zero external URLs, zero platform/competitor/3P brand names.
 * ES5/ES2017 compatible.
 */
(function (root) {
  'use strict';

  var ACTS = [
    {
      id: 'early8_sprint',
      index: 0,
      badge: 'ACT 01',
      timeLabel: '07:55',
      title: '早八极速滑铲！',
      slamCue: '左右狂搓！',
      shortHint: '交替踩左右脚 · 点上方跨水坑',
      keyHint: 'A/D 交替奔跑 · 空格跳水坑',
      ghostLabel: '交替狂踩 L / R · 点上方跨水坑',
      duration: 10.0,
      accent: '#FF5A5F',
      accentSoft: '#FFE0E2',
      bgTint: '#FFF4DE',
      goalText: '冲进卷帘门',
      winRemark: '丝滑压哨进门！全班起立鼓掌！',
      winRemarks: [
        '丝滑压哨进门！全班起立鼓掌！',
        '卷帘门擦着书包落地，点名刚好叫到你！',
        '早八百米冲刺破校史，鞋底都跑冒烟了！'
      ],
      tumbleWinRemark: '连滚带爬居然也赶上了点名！',
      failRemark: '卷帘门咚一声拍脸上，早八体面碎一地！',
      failRemarks: [
        '卷帘门咚一声拍脸上，早八体面碎一地！',
        '迟到三秒被门卫大爷同情地递了张纸巾！'
      ]
    },
    {
      id: 'class_scroll',
      index: 1,
      badge: 'ACT 02',
      timeLabel: '09:40',
      title: '高数课装听讲',
      slamCue: '回头快松手！',
      shortHint: '按住偷刷热梗 · 黄红警报秒松手',
      keyHint: '按住空格/鼠标偷刷 · 警报亮秒松手',
      ghostLabel: '按住偷刷 · 绿安全 / 黄红秒松手',
      duration: 11.0,
      accent: '#2ED8A3',
      accentSoft: '#D7FAEE',
      bgTint: '#F4FBE8',
      goalText: '摸鱼达标别被抓',
      winRemark: '丝血切回记笔记！影坛欠你一座小金人！',
      winRemarks: [
        '丝血切回记笔记！影坛欠你一座小金人！',
        '老师刚转头你笔尖就落纸，演技堪比老戏骨！',
        '整节课笑到憋出内伤，硬是一声没露馅！'
      ],
      timidFailRemark: '装得太乖了！一节课愣是没刷够热梗！',
      failRemark: '社死大红脸！粉笔头精准命中天灵盖！',
      failRemarks: [
        '社死大红脸！粉笔头精准命中天灵盖！',
        '全班六十双眼睛齐刷刷回头看你手机屏！'
      ]
    },
    {
      id: 'meme_slingshot',
      index: 2,
      badge: 'ACT 03',
      timeLabel: '12:15',
      title: '夺命连环问',
      slamCue: '拉弓嘴炮轰爆！',
      shortHint: '向后拉弓松手 · 或向上快划发射',
      keyHint: '后拉/上划发射 · ←/→瞄准 · 空格蓄力射',
      ghostLabel: '向后拉松手 / 向上快划发射',
      duration: 12.0,
      accent: '#3A86FF',
      accentSoft: '#DCEAFF',
      bgTint: '#F0F7FF',
      goalText: '怼碎 4 个提问',
      winRemark: '嘴炮连环暴击！饭桌瞬间鸦雀无声！',
      winRemarks: [
        '嘴炮连环暴击！饭桌瞬间鸦雀无声！',
        '已读乱回四连击，二舅端起茶杯陷入沉思！',
        '优雅发疯震慑全场，亲戚改口夸你气色好！'
      ],
      failRemark: '没怼回去，晚上躲被窝复盘三小时！',
      failRemarks: [
        '没怼回去，晚上躲被窝复盘三小时！',
        '当时嘴笨没接住，半夜两点猛拍大腿想出神回复！'
      ]
    },
    {
      id: 'canteen_ladle',
      index: 3,
      badge: 'ACT 04',
      timeLabel: '12:48',
      title: '食堂阿姨手抖',
      slamCue: '稳接大肉避青椒！',
      shortHint: '左右拖餐盘接 8 块肉 · 躲青椒香菜',
      keyHint: '拖动餐盘 · 或 A/D / ←/→ 移动',
      ghostLabel: '左右拖餐盘接肉 · 躲开青椒香菜',
      duration: 11.0,
      accent: '#FF9F1C',
      accentSoft: '#FFECCF',
      bgTint: '#FFF6E3',
      goalText: '接住 8 块大肉',
      winRemark: '满盘大肉拿下！阿姨破防直接加肘子！',
      winRemarks: [
        '满盘大肉拿下！阿姨破防直接加肘子！',
        '不锈钢盘堆成红烧肉小山，后面同学看馋哭了！',
        '精准避开每一根香菜，这手速值得食堂办年卡！'
      ],
      failRemark: '一盘全是香菜青椒，泪水滴进紫菜汤！',
      failRemarks: [
        '一盘全是香菜青椒，泪水滴进紫菜汤！',
        '阿姨铁勺一抖，大肉飞走只剩青椒跟你大眼瞪小眼！'
      ]
    },
    {
      id: 'blame_pong',
      index: 4,
      badge: 'ACT 05',
      timeLabel: '15:20',
      title: '小组作业踢皮球',
      slamCue: '把锅狠狠弹回去！',
      shortHint: '滑挡板把黑锅弹给队友 · 快划出旋球',
      keyHint: '拖动挡板 · 或 A/D / ←/→ 移动',
      ghostLabel: '左右滑挡板 · 把黑锅弹回队友',
      duration: 11.0,
      accent: '#FF5CA8',
      accentSoft: '#FFDDEE',
      bgTint: '#FFF1F7',
      goalText: '甩锅命中 4 次',
      winRemark: '究极甩锅王！划水队友含泪认领 PPT！',
      winRemarks: [
        '究极甩锅王！划水队友含泪认领 PPT！',
        '一记香蕉旋球正中靶心，隐身队友秒回“收到”！',
        '分工表当场签字画押，今晚终于不用单刷！'
      ],
      failRemark: '黑锅全扣自己头上了，今晚通宵单刷！',
      failRemarks: [
        '黑锅全扣自己头上了，今晚通宵单刷！',
        '群里安静得像墓地，文档最后修改人只有你！'
      ]
    },
    {
      id: 'feed_peel',
      index: 5,
      badge: 'ACT 06',
      timeLabel: '20:30',
      title: '精修动态赛博对账',
      slamCue: '顺箭头向外撕！',
      shortHint: '按贴纸箭头向外扯撕 · 曝光真实宿舍',
      keyHint: '向外拖拽贴纸 · 或连按空格扯开',
      ghostLabel: '顺贴纸箭头向外扯撕！',
      duration: 10.5,
      accent: '#9B5DE5',
      accentSoft: '#EEDFFF',
      bgTint: '#F9F2FF',
      goalText: '撕下虚荣贴纸',
      winRemark: '刺啦全撕光！桶面配报错才是真活人！',
      winRemarks: [
        '刺啦全撕光！桶面配报错才是真活人！',
        '999+ 虚荣赞秒变 3 个真朋友，反而松了口气！',
        '精修滤镜碎满地，宿舍蓝床单笑翻评论区！'
      ],
      failRemark: '滤镜纹丝不动，精致人设成功续命！',
      failRemarks: [
        '滤镜纹丝不动，精致人设成功续命！',
        '十级美颜死守底线，没人知道你正蹲着啃辣条！'
      ]
    },
    {
      id: 'ddl_fourth_wall',
      index: 6,
      badge: 'ACT 07',
      timeLabel: '23:59',
      title: '99.9% 卡死 DDL',
      slamCue: '死机了！自己破局！',
      shortHint: '提交键灰了？别按套路出牌！',
      keyHint: '提交键灰了？别按套路出牌！',
      ghostLabel: '提交键灰了？到处拖一拖 / 敲一敲！',
      duration: 13.0,
      accent: '#FF3D5A',
      accentSoft: '#FFD9DF',
      bgTint: '#FFF3F0',
      goalText: '打破 99.9% 死局',
      winDragRemark: '硬生生把 99.9% 拽穿弹窗！物理外挂！',
      winClockRemark: '居然把截止时间撬成 99:59！时空骇客！',
      winSmashRemark: '八拳干碎进度玻璃管！绿液狂飙冲线！',
      failRemark: '眼睁睁卡死在 99.9%，至少截图留了证！',
      failRemarks: [
        '眼睁睁卡死在 99.9%，至少截图留了证！',
        '转圈转到零点整，连报错弹窗都替你沉默了！'
      ]
    },
    {
      id: 'inner_peace',
      index: 7,
      badge: 'ACT 08',
      timeLabel: '01:30',
      title: '深夜内耗退散！',
      slamCue: '狂点撑爆金泡泡！',
      shortHint: '顶住焦虑啃咬 · 狂点吹爆「爱你老己」',
      keyHint: '连点泡泡 · 或狂按空格充气清场',
      ghostLabel: '狂点 / 空格 · 撑满目标环 100%！',
      duration: 10.0,
      accent: '#FFD93D',
      accentSoft: '#FFF3B8',
      bgTint: '#FFF9DF',
      goalText: '撑爆「爱你老己！」',
      winRemark: '轰隆清场！所有焦虑炸飞，奶茶火锅走起！',
      winRemarks: [
        '轰隆清场！所有焦虑炸飞，奶茶火锅走起！',
        '内耗怪连夜打包逃跑，全糖加冰立刻安排！',
        '凌晨一点半原地和解，老己今天已经够棒了！'
      ],
      failRemark: '内耗差点得逞，好在天亮又能重新开演！',
      failRemarks: [
        '内耗差点得逞，好在天亮又能重新开演！',
        '翻来覆去数到三百只羊，决定明天先睡个回笼觉！'
      ]
    }
  ];

  var MEME_AMMO = [
    '我身材很曼妙',
    '做完你的做你的',
    '如何呢又能怎',
    '已读乱回中',
    '关你啥事呀',
    '下次一定哈'
  ];

  var MEME_HIT_WORDS = ['怼翻!', '闭嘴!', '破防!', '秒杀!'];

  var QUESTIONS = [
    { text: '绩点多少？', color: '#FF5A5F' },
    { text: '显胖吗？', color: '#FF9F1C' },
    { text: '论文写完没？', color: '#9B5DE5' },
    { text: '找着对象没？', color: '#FF5CA8' },
    { text: '毕业去哪？', color: '#3A86FF' }
  ];

  var TEAMMATES = [
    { id: 'ppt', name: 'PPT划水怪', task: '做PPT', color: '#FF9F1C', x: 86, y: 204 },
    { id: 'code', name: '代码隐身人', task: '写代码', color: '#3A86FF', x: 210, y: 184 },
    { id: 'talk', name: '演讲失踪侠', task: '上台讲', color: '#9B5DE5', x: 334, y: 204 }
  ];

  var STICKERS = [
    { id: 'beauty', label: '十级美颜', truth: '原相机黑眼圈', color: '#FF5CA8', x: 146, y: 282, rot: -0.12 },
    { id: 'beach', label: '假装海边', truth: '宿舍蓝色床单', color: '#3A86FF', x: 274, y: 286, rot: 0.11 },
    { id: 'early', label: '凌晨自律', truth: '卡死报错弹窗', color: '#2ED8A3', x: 210, y: 374, rot: -0.05 },
    { id: 'noodle', label: 'P掉泡面', truth: '红烧桶面加蛋', color: '#FF9F1C', x: 146, y: 460, rot: 0.13 },
    { id: 'calm', label: '情绪稳定', truth: '边啃辣条边哭', color: '#FFD93D', x: 274, y: 458, rot: -0.10 }
  ];

  var ANXIETY_DEMONS = [
    { id: 'rumination', label: '精神内耗', color: '#2D2A4A', startX: 54, startY: 370 },
    { id: 'early8', label: '明早早八', color: '#4A2545', startX: 366, startY: 370 },
    { id: 'compare', label: '比较焦虑', color: '#243447', startX: 210, startY: 196 }
  ];

  var ENDINGS = [
    {
      id: 'relaxed_god',
      badge: '结局 01 / 04',
      stamp: '真神认证',
      stampLines: ['真神', '认证'],
      title: '《从从容容 · 松弛感真神》',
      shortTitle: '松弛感真神',
      desc: '面子没丢、魂也没丢！早八踩点滑铲、高数丝血演戏、深夜照样不内耗，连食堂阿姨都忍不住多抖两块肉给你。',
      clue: '线索：既保住体面，又活出鲜活自我',
      accent: '#2ED8A3',
      bg: '#E8FFF6',
      portraitAsset: 'ending_01',
      defaultD: 80,
      defaultV: 84
    },
    {
      id: 'meme_master',
      badge: '结局 02 / 04',
      stamp: '活人嘴替',
      stampLines: ['活人', '嘴替'],
      title: '《抽象大师 · 活人嘴替》',
      shortTitle: '活人嘴替',
      desc: '体面是什么？能配夜宵吃吗！你用最坦荡的发疯和最精准的嘴炮活出满分鲜活灵魂，舍友全票推举你当互联网嘴替。',
      clue: '线索：放下偶像包袱，把发疯与活人浓度拉爆',
      accent: '#FF5A5F',
      bg: '#FFEFEF',
      portraitAsset: 'ending_02',
      defaultD: 38,
      defaultV: 88
    },
    {
      id: 'npc_oscar',
      badge: '结局 03 / 04',
      stamp: '影帝认证',
      stampLines: ['影帝', '认证'],
      title: '《精致人机 · 满级影帝》',
      shortTitle: '满级影帝',
      desc: '表面情绪稳定、笔记工整、精修滤镜纹丝不动，结果内心戏狂飙八十集！今晚别演了，撕掉滤镜去炫顿真宵夜。',
      clue: '线索：全程稳稳装乖保体面（别撕第六幕精修滤镜！）',
      accent: '#3A86FF',
      bg: '#EEF5FF',
      portraitAsset: 'ending_03',
      defaultD: 86,
      defaultV: 42
    },
    {
      id: 'hotpot_escape',
      badge: '结局 04 / 04',
      stamp: '润去吃锅',
      stampLines: ['润去', '吃锅'],
      title: '《硬撑幸存者 · 润去吃火锅》',
      shortTitle: '润去吃火锅',
      desc: '体面和电量双双亮红灯，但你还是硬扛到了凌晨一点半！把 KPI 扣给地球自转，立刻整杯全糖波霸配滚烫红油小火锅！',
      clue: '线索：体面与活人双双见底，彻底放飞开吃',
      accent: '#FFD93D',
      bg: '#FFF8DC',
      portraitAsset: 'ending_04',
      defaultD: 34,
      defaultV: 36
    }
  ];

  var SECRETS = [
    {
      id: 'bar_breaker',
      label: '物理外挂',
      desc: '硬拽 99.9% 黄色滑块冲破死机弹窗边框',
      clue: '线索：别死戳提交键，进度条右端小黄头在发抖…'
    },
    {
      id: 'clock_hacker',
      label: '时空骇客',
      desc: '徒手把顶部倒计时牌往上撬高改写截止时间',
      clue: '线索：死机窗上方倒计时牌的两颗螺丝松了？'
    },
    {
      id: 'glass_smasher',
      label: '暴力美学',
      desc: '连敲八拳干碎卡死的玻璃进度管让绿液冲线',
      clue: '线索：卡死的玻璃进度管，连敲几下其实很脆…'
    }
  ];

  var ENDLESS_RANKS = [
    { minWins: 0,  tier: 'C',   name: '见习活人',   stampLines: ['C 级', '见习'], accent: '#9AA5B4' },
    { minWins: 4,  tier: 'B',   name: '早八铁人',   stampLines: ['B 级', '铁人'], accent: '#3A86FF' },
    { minWins: 8,  tier: 'A',   name: '抗压达人',   stampLines: ['A 级', '抗压'], accent: '#2ED8A3' },
    { minWins: 12, tier: 'S',   name: '摸鱼宗师',   stampLines: ['S 级', '宗师'], accent: '#FF9F1C' },
    { minWins: 16, tier: 'SS',  name: '赛博永动机', stampLines: ['SS级', '永动'], accent: '#FF5A5F' },
    { minWins: 24, tier: 'SSS', name: '超频活人神', stampLines: ['SSS', '活神'],  accent: '#9B5DE5' }
  ];

  function resolveEndlessRank(wins) {
    var w = Math.max(0, Math.floor(Number(wins) || 0));
    var idx = 0;
    for (var i = 0; i < ENDLESS_RANKS.length; i++) {
      if (w >= ENDLESS_RANKS[i].minWins) idx = i;
    }
    var cur = ENDLESS_RANKS[idx];
    var next = idx + 1 < ENDLESS_RANKS.length ? ENDLESS_RANKS[idx + 1] : null;
    return {
      tier: cur.tier,
      name: cur.name,
      stampLines: cur.stampLines,
      accent: cur.accent,
      nextName: next ? (next.tier + ' · ' + next.name) : null,
      needForNext: next ? Math.max(0, next.minWins - w) : 0
    };
  }

  var MOCK_BUTTON_LINES = [
    '急也没用，彻底卡死啦',
    '再戳一百下也是 99.9%',
    '别老戳我，进度条右头抖得怪急的…',
    '这破玻璃进度条看着挺脆？',
    '悄悄说：上面那块表螺丝松了…',
    '求你了！拽一下那个小黄头吧！',
    '屏幕里啥都能动，就我最老实！'
  ];

  /* Multi-variant non-AI-slop sharp human comedy pools */
  var RUN_QUIPS = {
    clock_hacker: [
      '连截止时间都敢徒手往上撬，系统后台正在连夜给你写检讨。',
      '别人赶 DDL 靠冰美式续命，你直接把表盘撬成了弹性工作制。',
      '时空管理局发来贺电：建议明天顺手把早八也拨到中午十二点。'
    ],
    bar_breaker: [
      '进度条卡 99.9% 怎么了？纯靠手劲帮它硬塞完最后 0.1%！',
      '这哪是交论文，这是用物理引擎给死机弹窗做心肺复苏。',
      '程序员看了沉默，产品经理看了当场想请你去当测试总监。'
    ],
    glass_smasher: [
      '没什么卡顿是八拳解决不了的；如果还有，说明挥拳还不够快。',
      '别人对死机束手无策，你直接把进度管敲成了翠绿碎冰冰。',
      '玻璃管遗言：我当时害怕极了，就卡了一秒就被物理超度。'
    ],
    highCombo: [
      '反应快得像开了二倍速，今天全宿舍的松弛指标靠你拉平。',
      '这连击手速连食堂阿姨看了都得抖三勺大肉以示敬意。',
      '丝滑通关零卡壳，建议把你的早八生存指南挂校园二手群。'
    ],
    relaxed_god: [
      '体面没碎、精神没崩，舍友怀疑你偷偷开了松弛感外挂。',
      '早八踩点、高数丝血、深夜不内耗，当代大学生全能六边形。',
      '情绪稳得像块定海神针，建议直接竞选本栋宿舍精神领袖。'
    ],
    meme_master: [
      '体面当场下班，嘴炮火力全开，评论区没你开麦大家都不习惯。',
      '发疯发得坦坦荡荡，连亲戚都连夜改口夸你性格真爽朗。',
      '装正常是不可能装正常的，毕竟鲜活发疯比憋出内伤划算多了。'
    ],
    npc_oscar: [
      '表面乖巧记笔记、滤镜稳如泰山，金奖评委连夜给你补发小金人。',
      '全天保持礼貌微笑零破防，建议回宿舍赶紧把嘴角放下来歇歇。',
      '精修动态一尘不染，但桌底那桶红烧泡面已经替你举手投降。'
    ],
    tumbleKing: [
      '早八一路摔出残影也照样冲线，这股硬核生命力谁看了不迷糊。',
      '水坑全踩满还能连滚带爬赶点名，洗衣机见了你都甘拜下风。',
      '虽然姿势极其抽象，但活人浓度已经实打实冲破天花板！'
    ],
    hotpot_escape: [
      '体面和电量一起红灯？没事，红油锅底一开所有焦虑自动延期。',
      '今天演得够累了，把锅扣给地球自转，咱先炫两盘肥牛毛肚再说。',
      '装正常装到电量归零，立刻点杯全糖加冰给自己发张精神抚恤金。'
    ]
  };

  function buildPosterChallenge(rec) {
    if (!rec) return '60 秒测测你的体面与活人坐标，敢不敢来比一把？';
    if (rec.isGrandMaster) {
      return '7/7 全图鉴活人宗师在此 · 谁敢来接这份 60 秒战书？';
    }
    var d = Math.round(Number(rec.decency) || 50);
    var v = Math.round(Number(rec.vibe) || 50);
    if (rec.mode === 'endless') {
      var rk = resolveEndlessRank(rec.wins || 0);
      return '无尽狂飙冲破 ' + (rec.wins || 0) + ' 幕（' + rk.tier + '级·' + rk.name + '）· 敢比比谁先手软？';
    }
    var sec = String(rec.secretText || '');
    if (sec.indexOf('时空骇客') !== -1) {
      return '我把 DDL 撬成了 99:59 · 你的第 7 幕还在干等 99.9%？';
    }
    if (sec.indexOf('物理外挂') !== -1 || sec.indexOf('暴力美学') !== -1) {
      return '徒手破局 99.9% 死机窗 · 你能找出第 7 幕几种野路子？';
    }
    var eid = rec.ending && rec.ending.id;
    if (eid === 'relaxed_god') {
      return '体面 ' + d + ' × 活人 ' + v + ' 拿下松弛真神 · 测测你是真松弛还是硬装？';
    }
    if (eid === 'meme_master') {
      return '活人浓度 ' + v + '% 野生嘴替出炉 · 舍友速来对照谁更抽象！';
    }
    if (eid === 'npc_oscar') {
      return '体面 ' + d + ' 稳拿影帝 · 看看你的滤镜能比我多撑几幕？';
    }
    return '双红灯润去吃锅 · 速测今晚谁请全糖波霸配红油锅！';
  }

  var MUTATORS = [
    {
      id: 'standard',
      shortLabel: '标准日',
      label: '标准摸鱼日',
      tagline: '60秒连闯八幕校园反套路快反应，测活人感',
      speedMult: 1.0,
      durMult: 1.0,
      feverChargeMult: 1.0,
      scoreMult: 1.0,
      startFever: 0,
      stuntWindowMult: 1.0,
      shieldStuntNeed: 0,
      accent: '#2ED8A3'
    },
    {
      id: 'iced_coffee',
      shortLabel: '☕续命',
      label: '冰美式续命',
      tagline: '词条生效：极限判定宽 +25% · 狂热充能 ×1.35 · 开局自带热身',
      speedMult: 1.02,
      durMult: 1.0,
      feverChargeMult: 1.35,
      scoreMult: 1.15,
      startFever: 25,
      stuntWindowMult: 1.25,
      shieldStuntNeed: 0,
      accent: '#FF9F1C'
    },
    {
      id: 'monday_rush',
      shortLabel: '⚡狂飙',
      label: '周一早高峰',
      tagline: '词条生效：全局提速 1.16× · 得分 ×1.5 · 开局预热 48% 狂热',
      speedMult: 1.16,
      durMult: 1.0,
      feverChargeMult: 1.25,
      scoreMult: 1.5,
      startFever: 48,
      stuntWindowMult: 1.08,
      shieldStuntNeed: 0,
      accent: '#FF5A5F'
    },
    {
      id: 'boss_behind',
      shortLabel: '🎭硬核',
      label: '导师在背后',
      tagline: '词条生效：限时 -12% 极限压迫 · 得分 ×1.65 · 每2次骚操作送盾',
      speedMult: 1.06,
      durMult: 0.88,
      feverChargeMult: 1.3,
      scoreMult: 1.65,
      startFever: 30,
      stuntWindowMult: 1.0,
      shieldStuntNeed: 2,
      accent: '#9B5DE5'
    }
  ];

  function getMutatorById(id) {
    for (var i = 0; i < MUTATORS.length; i++) {
      if (MUTATORS[i].id === id) return MUTATORS[i];
    }
    return MUTATORS[0];
  }

  var FEVER_DANMAKU = {
    stunt: [
      '这波操作建议申遗！',
      '活人浓度直接拉爆！',
      '金奖评委连夜起身鼓掌',
      '丝滑得像涂了黄油！',
      '舍友：你管这叫装正常？',
      '手速已超纲，请交出秘籍'
    ],
    fever: [
      '★ MAX 活人狂热！影帝附体！',
      '★ 狂热 ×3！体面急救盾已就位！',
      '★ 全场尖叫！这才是真活人！'
    ],
    shield: [
      '体面盾救场！差点就社死了',
      '演得滴水不漏！没人看见！',
      '假装无事发生，继续装正常！'
    ]
  };

  var api = {
    ACTS: ACTS,
    MUTATORS: MUTATORS,
    getMutatorById: getMutatorById,
    FEVER_DANMAKU: FEVER_DANMAKU,
    MEME_AMMO: MEME_AMMO,
    MEME_HIT_WORDS: MEME_HIT_WORDS,
    QUESTIONS: QUESTIONS,
    TEAMMATES: TEAMMATES,
    STICKERS: STICKERS,
    ANXIETY_DEMONS: ANXIETY_DEMONS,
    ENDINGS: ENDINGS,
    SECRETS: SECRETS,
    ENDLESS_RANKS: ENDLESS_RANKS,
    resolveEndlessRank: resolveEndlessRank,
    buildPosterChallenge: buildPosterChallenge,
    MOCK_BUTTON_LINES: MOCK_BUTTON_LINES,
    RUN_QUIPS: RUN_QUIPS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.VibeData = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

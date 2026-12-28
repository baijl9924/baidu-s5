(function (global) {
  'use strict';

  // 逻辑坐标采用 450 x 800（精确 9:16 竖屏基准）
  // 所有地面敌人脚底偏移为 18px，因此出生 y 精准落在对应平台 y - 18，彻底杜绝悬空！
  // 场景互动道具：lantern（朱砂油灯，悬空坐标 y） / jar（玄墨陶坛，稳坐平台表面 y = pl.y）
  var CHAPTERS = [
    {
      id: 1,
      seal: '壹',
      name: '第一折 · 寒竹初试',
      shortName: '第一折',
      hint: '划三刀围敌触发「三痕成阵」，命中续滞空，红光勿硬撞。',
      story: '夜雨初歇，山门古印失窃。信使提刃踏入幽篁竹径。',
      palette: { top: '#efe7d6', mid: '#e7dcc5', bottom: '#d6c8ad', mist: 'rgba(60,72,82,0.10)', rain: 0.18 },
      platforms: [
        { x: 38, y: 650, w: 374 },
        { x: 52, y: 495, w: 130 },
        { x: 268, y: 495, w: 130 },
        { x: 155, y: 345, w: 140 }
      ],
      playerStart: { x: 225, y: 634 },
      waveProps: [
        [
          { type: 'lantern', x: 225, y: 424 },
          { type: 'jar', x: 338, y: 650 }
        ],
        [
          { type: 'jar', x: 225, y: 345 },
          { type: 'lantern', x: 225, y: 544 }
        ]
      ],
      waves: [
        [
          { type: 'footman', x: 117, y: 477 },
          { type: 'footman', x: 333, y: 477 },
          { type: 'footman', x: 225, y: 327 }
        ],
        [
          { type: 'footman', x: 117, y: 477 },
          { type: 'footman', x: 333, y: 477 },
          { type: 'footman', x: 225, y: 327 },
          { type: 'footman', x: 118, y: 632 },
          { type: 'footman', x: 342, y: 632 }
        ]
      ]
    },
    {
      id: 2,
      seal: '贰',
      name: '第二折 · 飞矢惊鸿',
      shortName: '第二折',
      hint: '箭入金圈闪亮时轻点或迎箭划斩弹反，下滑高台可落刃。',
      story: '林间机弩响动，竹梢悬着淬墨劲箭。',
      palette: { top: '#f1e5cd', mid: '#e6d4b5', bottom: '#d4bd98', mist: 'rgba(130,90,45,0.10)', rain: 0.25 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 45, y: 450, w: 140 },
        { x: 265, y: 450, w: 140 },
        { x: 155, y: 285, w: 140 }
      ],
      playerStart: { x: 225, y: 644 },
      waveProps: [
        [
          { type: 'lantern', x: 156, y: 390 },
          { type: 'jar', x: 225, y: 285 }
        ],
        [
          { type: 'lantern', x: 296, y: 390 },
          { type: 'jar', x: 225, y: 660 }
        ]
      ],
      waves: [
        [
          { type: 'archer', x: 108, y: 432 },
          { type: 'archer', x: 342, y: 432 },
          { type: 'footman', x: 200, y: 267 },
          { type: 'footman', x: 250, y: 267 }
        ],
        [
          { type: 'archer', x: 108, y: 432 },
          { type: 'archer', x: 342, y: 432 },
          { type: 'footman', x: 204, y: 267 },
          { type: 'footman', x: 246, y: 267 },
          { type: 'footman', x: 115, y: 642 },
          { type: 'footman', x: 335, y: 642 }
        ]
      ]
    },
    {
      id: 3,
      seal: '叁',
      name: '第三折 · 回响破阵',
      shortName: '第三折',
      hint: '再斩命中唤醒旧痕，两道交叉绽放墨莲。',
      story: '断崖雾起，石灯浮于云海之上，唯有一息连斩可渡。',
      palette: { top: '#eadbc8', mid: '#dfc5a8', bottom: '#c9a684', mist: 'rgba(165,78,52,0.12)', rain: 0.35 },
      platforms: [
        { x: 35, y: 660, w: 150 },
        { x: 265, y: 660, w: 150 },
        { x: 145, y: 500, w: 160 },
        { x: 45, y: 340, w: 130 },
        { x: 275, y: 340, w: 130 }
      ],
      playerStart: { x: 110, y: 644 },
      waveProps: [
        [
          { type: 'lantern', x: 225, y: 432 },
          { type: 'lantern', x: 152, y: 292 }
        ],
        [
          { type: 'jar', x: 225, y: 500 },
          { type: 'lantern', x: 308, y: 292 }
        ]
      ],
      waves: [
        [
          { type: 'footman', x: 204, y: 482 },
          { type: 'footman', x: 246, y: 482 },
          { type: 'archer', x: 108, y: 322 },
          { type: 'archer', x: 340, y: 322 },
          { type: 'footman', x: 340, y: 642 }
        ],
        [
          { type: 'footman', x: 92, y: 322 },
          { type: 'footman', x: 134, y: 322 },
          { type: 'footman', x: 340, y: 322 },
          { type: 'footman', x: 315, y: 642 },
          { type: 'archer', x: 365, y: 642 },
          { type: 'archer', x: 225, y: 482 }
        ]
      ]
    },
    {
      id: 4,
      seal: '肆',
      name: '第四折 · 红伞铁傀',
      shortName: '第四折',
      hint: '绕背破伞，弹反追踪墨符可一击反杀咒师！',
      story: '朱伞立于廊下，半空悬着结印道袍咒师，墨符悄然巡猎。',
      palette: { top: '#e7d7cb', mid: '#d8beb2', bottom: '#be9c8e', mist: 'rgba(150,48,40,0.14)', rain: 0.45 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 80, y: 485, w: 290 },
        { x: 140, y: 310, w: 170 }
      ],
      playerStart: { x: 225, y: 644 },
      waveProps: [
        [
          { type: 'jar', x: 158, y: 485 },
          { type: 'lantern', x: 292, y: 416 }
        ],
        [
          { type: 'jar', x: 225, y: 485 },
          { type: 'lantern', x: 225, y: 248 }
        ]
      ],
      waves: [
        [
          { type: 'umbrella', x: 225, y: 467 },
          { type: 'sorcerer', x: 332, y: 256 },
          { type: 'footman', x: 112, y: 642 }
        ],
        [
          { type: 'umbrella', x: 142, y: 467 },
          { type: 'umbrella', x: 310, y: 467 },
          { type: 'sorcerer', x: 225, y: 215 },
          { type: 'archer', x: 100, y: 642 },
          { type: 'archer', x: 350, y: 642 },
          { type: 'footman', x: 254, y: 292 }
        ]
      ]
    },
    {
      id: 5,
      seal: '伍',
      name: '第五折 · 雨夜竹桥',
      shortName: '第五折',
      hint: '红圈收窄瞬点反杀，或抢先斩落刺客。',
      story: '骤雨拍打悬索竹桥，暗处传来折扇合拢的轻响。',
      palette: { top: '#d8dde2', mid: '#c4cdd6', bottom: '#9ea9b5', mist: 'rgba(32,48,66,0.18)', rain: 0.85 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 40, y: 490, w: 155 },
        { x: 255, y: 490, w: 155 },
        { x: 120, y: 325, w: 210 }
      ],
      playerStart: { x: 225, y: 644 },
      waveProps: [
        [
          { type: 'lantern', x: 225, y: 420 },
          { type: 'jar', x: 158, y: 490 }
        ],
        [
          { type: 'jar', x: 225, y: 325 },
          { type: 'lantern', x: 322, y: 426 }
        ]
      ],
      waves: [
        [
          { type: 'assassin', x: 168, y: 307 },
          { type: 'assassin', x: 282, y: 307 },
          { type: 'archer', x: 85, y: 472 },
          { type: 'footman', x: 127, y: 472 },
          { type: 'archer', x: 345, y: 472 }
        ],
        [
          { type: 'assassin', x: 112, y: 472 },
          { type: 'assassin', x: 340, y: 472 },
          { type: 'umbrella', x: 225, y: 307 },
          { type: 'sorcerer', x: 225, y: 208 },
          { type: 'footman', x: 345, y: 642 }
        ]
      ]
    },
    {
      id: 6,
      seal: '陆',
      name: '第六折 · 双影合围',
      shortName: '第六折',
      hint: '借飞矢与陶坛破伞，交错旧痕引爆墨莲。',
      story: '山门石阶近在眼前，大将麾下精锐列阵合围。',
      palette: { top: '#dcd3cc', mid: '#c7b8b0', bottom: '#a5928a', mist: 'rgba(65,35,38,0.16)', rain: 0.65 },
      platforms: [
        { x: 30, y: 665, w: 390 },
        { x: 40, y: 505, w: 140 },
        { x: 270, y: 505, w: 140 },
        { x: 150, y: 360, w: 150 },
        { x: 55, y: 245, w: 118 },
        { x: 277, y: 245, w: 118 }
      ],
      playerStart: { x: 225, y: 649 },
      waveProps: [
        [
          { type: 'jar', x: 148, y: 505 },
          { type: 'lantern', x: 225, y: 294 }
        ],
        [
          { type: 'lantern', x: 148, y: 438 },
          { type: 'jar', x: 302, y: 505 }
        ]
      ],
      waves: [
        [
          { type: 'umbrella', x: 110, y: 487 },
          { type: 'umbrella', x: 340, y: 487 },
          { type: 'assassin', x: 225, y: 342 },
          { type: 'sorcerer', x: 225, y: 210 },
          { type: 'archer', x: 94, y: 227 },
          { type: 'archer', x: 336, y: 227 }
        ],
        [
          { type: 'assassin', x: 225, y: 342 },
          { type: 'assassin', x: 114, y: 227 },
          { type: 'umbrella', x: 336, y: 227 },
          { type: 'umbrella', x: 110, y: 487 },
          { type: 'sorcerer', x: 118, y: 356 },
          { type: 'footman', x: 340, y: 647 },
          { type: 'archer', x: 340, y: 487 }
        ]
      ]
    },
    {
      id: 7,
      seal: '柒',
      name: '第七折 · 残墨大将',
      shortName: '终折',
      hint: '弹回金箭逐层碎甲，划「三痕成阵」罩住大将一击全破墨铠！',
      story: '山巅残亭，残墨大将手按朱砂古印，剑气搅动漫天雨云。',
      palette: { top: '#ead7c5', mid: '#dab99f', bottom: '#bc8e73', mist: 'rgba(180,58,38,0.16)', rain: 0.72 },
      isBoss: true,
      platforms: [
        { x: 25, y: 665, w: 400 },
        { x: 45, y: 500, w: 125 },
        { x: 280, y: 500, w: 125 },
        { x: 165, y: 350, w: 120 }
      ],
      playerStart: { x: 225, y: 649 },
      waveProps: [
        [
          { type: 'lantern', x: 108, y: 436 },
          { type: 'jar', x: 342, y: 500 }
        ]
      ],
      waves: [
        [
          { type: 'boss', x: 225, y: 268 }
        ]
      ]
    }
  ];

  // 四套交替竹台地形（每 3 波轮换，含各自严格贴台的敌兵位与油灯/陶坛机关）
  var ENDLESS_ARENAS = [
    {
      id: 'six_decks',
      name: '幽篁六台',
      symmetric: true,
      chapterVisualIdx: 4,
      playerStart: { x: 225, y: 649 },
      platforms: [
        { x: 25, y: 665, w: 400 },
        { x: 40, y: 495, w: 145 },
        { x: 265, y: 495, w: 145 },
        { x: 145, y: 340, w: 160 },
        { x: 52, y: 235, w: 110 },
        { x: 288, y: 235, w: 110 }
      ],
      slots: [
        [91, 477], [133, 477], [338, 477], [225, 322],
        [106, 217], [344, 217], [335, 647], [115, 647]
      ],
      swarmSlots: [
        [91, 477], [133, 477], [317, 477], [359, 477],
        [198, 322], [252, 322], [106, 217], [344, 217],
        [108, 647], [342, 647], [225, 322], [112, 477]
      ],
      props: [
        { type: 'lantern', x: 225, y: 422 },
        { type: 'jar', x: 152, y: 495 }
      ]
    },
    {
      id: 'twin_cliff',
      name: '断崖双桥',
      symmetric: true,
      chapterVisualIdx: 2,
      playerStart: { x: 108, y: 649 },
      platforms: [
        { x: 24, y: 665, w: 162 },
        { x: 264, y: 665, w: 162 },
        { x: 115, y: 505, w: 220 },
        { x: 35, y: 348, w: 132 },
        { x: 283, y: 348, w: 132 },
        { x: 162, y: 228, w: 126 }
      ],
      slots: [
        [192, 487], [258, 487], [346, 330], [104, 330],
        [225, 210], [345, 647], [105, 647], [225, 487]
      ],
      swarmSlots: [
        [152, 487], [225, 487], [298, 487], [100, 330],
        [350, 330], [202, 210], [248, 210], [102, 647],
        [348, 647], [132, 647], [318, 647], [225, 210]
      ],
      props: [
        { type: 'jar', x: 225, y: 505 },
        { type: 'lantern', x: 225, y: 356 }
      ]
    },
    {
      id: 'bamboo_steps',
      name: '竹林斜阶',
      symmetric: false,
      chapterVisualIdx: 1,
      playerStart: { x: 225, y: 649 },
      platforms: [
        { x: 30, y: 665, w: 390 },
        { x: 36, y: 525, w: 168 },
        { x: 242, y: 425, w: 172 },
        { x: 46, y: 308, w: 168 },
        { x: 256, y: 225, w: 154 }
      ],
      slots: [
        [96, 507], [148, 507], [328, 407], [130, 290],
        [334, 207], [286, 407], [340, 647], [112, 647]
      ],
      swarmSlots: [
        [82, 507], [156, 507], [286, 407], [364, 407],
        [94, 290], [166, 290], [298, 207], [368, 207],
        [110, 647], [225, 647], [340, 647], [328, 407]
      ],
      props: [
        { type: 'lantern', x: 222, y: 468 },
        { type: 'jar', x: 164, y: 308 }
      ]
    },
    {
      id: 'cloud_pavilions',
      name: '云海三阁',
      symmetric: true,
      chapterVisualIdx: 5,
      playerStart: { x: 225, y: 649 },
      platforms: [
        { x: 25, y: 665, w: 400 },
        { x: 68, y: 485, w: 314 },
        { x: 38, y: 315, w: 158 },
        { x: 254, y: 315, w: 158 }
      ],
      slots: [
        [152, 467], [298, 467], [116, 297], [334, 297],
        [225, 467], [118, 647], [332, 647], [168, 297]
      ],
      swarmSlots: [
        [112, 467], [186, 467], [264, 467], [338, 467],
        [86, 297], [154, 297], [296, 297], [364, 297],
        [110, 647], [340, 647], [225, 467], [225, 647]
      ],
      props: [
        { type: 'jar', x: 225, y: 485 },
        { type: 'lantern', x: 225, y: 332 }
      ]
    }
  ];

  var ENDLESS_PLATFORMS = ENDLESS_ARENAS[0].platforms;

  // 角色编组（与当前地形的 slots 映射，自动匹配各套交替竹台地形）
  var FORMATIONS = [
    { name: '双雁', hint: '先斩并肩双影，劈灯连锁清场。',
      roles: ['f', 'f', 'a', 'f', 'a', 's', 'f', 'u'] },
    { name: '弦月', hint: '双弩交叉，迎箭划斩或轻点反杀。',
      roles: ['a', 'a', 'f', 'f', 'u', 'f', 's', 'a'] },
    { name: '伞门', hint: '破伞小心红光反撩，趁破绽弹反！',
      roles: ['u', 'a', 'f', 'f', 'c', 'u', 'f', 's'] },
    { name: '追风', hint: '墨符咒师与刺客夹击，弹反墨符一击诛邪！',
      roles: ['s', 'f', 'c', 'a', 'f', 's', 'a', 'u'] },
    { name: '叠影', hint: '从两翼切入，借陶坛与弹符破阵！',
      roles: ['a', 'u', 's', 'c', 'f', 'f', 'a', 'u'] },
    { name: '夜袭', hint: '双影咒师合围，三痕成阵清场！',
      roles: ['s', 's', 'u', 'c', 'f', 'f', 'a', 'u'] }
  ];

  // 修罗无尽「天象血契」2 选 1 风险对赌竹签（每 4 波破阵由玩家主动择契，生效 4 波）
  var ENDLESS_BLOOD_OATHS = [
    {
      id: 'lantern_feast',
      char: '焰',
      badge: '灯火狂宴',
      school: '爆场连破',
      short: '双倍油灯 · 敌速+12% · 赏分×1.35',
      bannerHint: '血契「灯火狂宴」：满场双倍油灯，敌速 +12%，赏分 ×1.35！',
      rewardTag: '赏分 ×1.35',
      riskTag: '敌速 +12%',
      deltas: ['满场双倍油灯', '破灯赏分 ×1.5', '赏分 ×1.35'],
      riskNote: '代价：敌阵出招提速 +12%',
      desc: '每波额外悬挂两盏爆燃朱灯，劈灯连锁清阵；代价为敌阵整体提速 12%',
      extraLanterns: true,
      enemyPaceMult: 1.12,
      propScoreMult: 1.5,
      scoreMult: 1.35
    },
    {
      id: 'parry_bounty',
      char: '绝',
      badge: '绝影悬赏',
      school: '弹反破绽',
      short: '弹反×2分 · 破绽伤+30% · 箭速+12%',
      bannerHint: '血契「绝影悬赏」：弹反得分 ×2，破绽增伤 +30%，箭速 +12%！',
      rewardTag: '弹反 ×2分',
      riskTag: '箭速 +12%',
      deltas: ['弹反得分 ×2', '破绽增伤 +30%', '总赏分 ×1.25'],
      riskNote: '代价：敌方飞矢与墨符疾速 +12%',
      desc: '精准弹反与反符赏金翻倍，居合破绽斩额外 +30% 伤害与得分；敌箭提速 12%',
      parryScoreMult: 2.0,
      flawDamageMult: 1.3,
      arrowSpeedMult: 1.12,
      scoreMult: 1.25
    },
    {
      id: 'ink_frenzy',
      char: '疾',
      badge: '墨潮疾斩',
      school: '极限连斩',
      short: '全赏分×1.5 · 斩敌回神 · 敌速+15%',
      bannerHint: '血契「墨潮疾斩」：敌势提速 +15%，全斩杀赏分 ×1.5！',
      rewardTag: '赏分 ×1.5',
      riskTag: '敌速 +15%',
      deltas: ['全场赏分 ×1.5', '斩敌多回 15% 凝神'],
      riskNote: '代价：敌阵凌厉提速 +15%',
      desc: '敌阵步步紧逼出招更迅，但每次斩敌额外回 15% 凝神且全场斩杀赏分 ×1.5',
      enemyPaceMult: 1.15,
      focusOnKillBonus: 0.15,
      scoreMult: 1.5
    },
    {
      id: 'tri_feast',
      char: '狱',
      badge: '墨狱封赏',
      school: '织痕结阵',
      short: '结阵/墨莲×2分 · 剑痕+1s · 敌速+10%',
      bannerHint: '血契「墨狱封赏」：剑痕存留 +1s，墨莲与三痕封杀赏金翻倍！',
      rewardTag: '结阵 ×2分',
      riskTag: '敌/箭 +10%',
      deltas: ['墨莲/三痕 ×2分', '剑痕存留 +1.0s', '总赏分 ×1.3'],
      riskNote: '代价：敌势与箭速各 +10%',
      desc: '回响剑痕延长至 4.2 秒更易画三角结阵，墨莲与三痕封杀翻倍赏分；敌阵微提速',
      lotusScoreMult: 2.0,
      trailLifeBonus: 1.0,
      enemyPaceMult: 1.10,
      arrowSpeedMult: 1.10,
      scoreMult: 1.30
    }
  ];

  // 每次 2 选 1 抽取两枚风格对比鲜明的血契（首轮必呈「灯火狂宴」vs「绝影悬赏」）
  function getBloodOathChoices(roundIdx, excludeId) {
    var pairs = [
      ['lantern_feast', 'parry_bounty'],
      ['ink_frenzy', 'tri_feast'],
      ['lantern_feast', 'tri_feast'],
      ['parry_bounty', 'ink_frenzy']
    ];
    var pairIds = pairs[Math.max(0, roundIdx || 0) % pairs.length];
    var out = [];
    for (var i = 0; i < pairIds.length; i++) {
      for (var j = 0; j < ENDLESS_BLOOD_OATHS.length; j++) {
        if (ENDLESS_BLOOD_OATHS[j].id === pairIds[i]) {
          out.push(ENDLESS_BLOOD_OATHS[j]);
          break;
        }
      }
    }
    if (excludeId && out.length === 2 && (out[0].id === excludeId || out[1].id === excludeId)) {
      var alt = [];
      for (var k = 0; k < ENDLESS_BLOOD_OATHS.length; k++) {
        if (ENDLESS_BLOOD_OATHS[k].id !== excludeId) alt.push(ENDLESS_BLOOD_OATHS[k]);
      }
      if (alt.length >= 2) return [alt[0], alt[alt.length - 1]];
    }
    return out;
  }

  function getEndlessArena(wave) {
    var cw = ((wave - 1) % 20) + 1;
    if (cw === 10) return ENDLESS_ARENAS[3];
    if (cw === 20) return ENDLESS_ARENAS[0];
    var block = Math.floor((wave - 1) / 3);
    return ENDLESS_ARENAS[block % ENDLESS_ARENAS.length];
  }

  function formationFor(wave) {
    var cycleWave = ((wave - 1) % 20) + 1;
    if (cycleWave >= 7 && cycleWave <= 9) {
      return { name: '墨潮涌阵', hint: '脆皮步卒分批涌入，一口气冲击百连斩！' };
    }
    if (cycleWave === 10) {
      return { name: '精英首领', hint: '残墨影将现身！弹反金箭与居合红光破甲！' };
    }
    if (cycleWave >= 11 && cycleWave <= 14) {
      return cycleWave % 2 === 1
        ? { name: '雷雨惊天', hint: '雷雨天象降落天雷剑柱，留神脚下红线与精英围攻！' }
        : { name: '血月疾风', hint: '血月疾风提速敌阵，盯紧刺客影步反杀！' };
    }
    if (cycleWave === 15) {
      return { name: '剑意暴走', hint: '十秒无限慢镜剑意全开，二十敌潮疯狂收割！' };
    }
    if (cycleWave === 20) {
      return { name: '残墨大将·极', hint: '强化残墨大将降临！破三阶墨铠证道修罗！' };
    }
    return FORMATIONS[(wave - 1) % FORMATIONS.length];
  }

  function buildSwarmList(arena, total, mirror, extraMix) {
    var out = [];
    var swSlots = arena.swarmSlots;
    for (var i = 0; i < total; i++) {
      var pt = swSlots[(i * 5 + (mirror ? 3 : 0)) % swSlots.length];
      var kind = 'footman';
      if (extraMix) {
        if (i % 7 === 4) kind = 'archer';
        else if (i % 9 === 6) kind = 'assassin';
        else if (i % 10 === 5) kind = 'sorcerer';
        else if (i % 11 === 8) kind = 'umbrella';
      } else if (i % 8 === 7) {
        kind = 'archer';
      }
      var sx = mirror ? 450 - pt[0] : pt[0];
      var sy = kind === 'sorcerer' ? Math.max(195, pt[1] - 42) : pt[1];
      out.push({ type: kind, x: sx, y: sy });
    }
    return out;
  }

  function buildFormationWave(arena, roles, count, mirror, cw) {
    var types = { f: 'footman', a: 'archer', u: 'umbrella', s: 'assassin', c: 'sorcerer' };
    var out = [];
    var maxN = Math.min(count, roles.length, arena.slots.length);
    for (var i = 0; i < maxN; i++) {
      var k = (roles[i] === 'u' || roles[i] === 'c') && cw === 1 ? 'f' : roles[i];
      var pt = arena.slots[i];
      var tName = types[k] || 'footman';
      out.push({
        type: tName,
        x: mirror ? 450 - pt[0] : pt[0],
        y: tName === 'sorcerer' ? Math.max(195, pt[1] - 42) : pt[1]
      });
    }
    return out;
  }

  function cloneProps(props, mirror) {
    if (!props || !props.length) return [];
    var out = [];
    for (var i = 0; i < props.length; i++) {
      out.push({
        type: props[i].type,
        x: mirror ? 450 - props[i].x : props[i].x,
        y: props[i].y
      });
    }
    return out;
  }

  function getEndlessWavePlan(wave, activeOath) {
    var cycle = Math.floor((wave - 1) / 20);
    var cw = ((wave - 1) % 20) + 1;
    var arena = getEndlessArena(wave);
    var mirror = arena.symmetric && Math.random() < 0.5;
    var info = formationFor(wave);
    var waveProps = cloneProps(arena.props, mirror);
    var bloodOath = activeOath || null;
    if (bloodOath && bloodOath.extraLanterns) {
      waveProps.push({ type: 'lantern', x: 118, y: 382 });
      waveProps.push({ type: 'lantern', x: 332, y: 382 });
    }

    function attachOath(planObj) {
      if (bloodOath) {
        planObj.bloodOath = bloodOath;
        if (wave % 4 === 1 && wave > 1) {
          planObj.hint = bloodOath.bannerHint;
        }
      }
      return planObj;
    }

    // 第 1~3 波：快速热身，享受连续击杀
    if (cw <= 3) {
      var p1 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var n1 = Math.min(6, 4 + cw - 1 + cycle);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        props: waveProps,
        initial: buildFormationWave(arena, p1.roles, n1, mirror, cw),
        reinforcements: []
      });
    }

    // 第 4~6 波：精英混战，考验红伞反撩、墨符咒师与刺客弹反
    if (cw <= 6) {
      var p2 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var n2 = Math.min(7, 5 + (cw - 4) + cycle);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        props: waveProps,
        initial: buildFormationWave(arena, p2.roles, n2, mirror, cw),
        reinforcements: []
      });
    }

    // 第 7~9 波：流式墨潮（场上保持 5~6 只清晰可读，分批补刷总计 14~18 只脆皮步卒，制造百连斩机会！）
    if (cw <= 9) {
      var totalSwarm = 14 + (cw - 7) * 2 + Math.min(4, cycle * 2);
      var allSwarm = buildSwarmList(arena, totalSwarm, mirror, false);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        props: waveProps,
        initial: allSwarm.slice(0, 5),
        reinforcements: allSwarm.slice(5)
      });
    }

    // 第 10 波：精英首领战（残墨影将 12 血 + 1 侧翼影刃）
    if (cw === 10) {
      var sidePt = arena.slots[2];
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: 'storm',
        surgeBonus: 0,
        isBossWave: true,
        props: waveProps,
        initial: [
          { type: 'boss', x: 225, y: 245, bossVariant: 'elite', hpOverride: 12 + cycle * 4 },
          { type: 'assassin', x: mirror ? 450 - sidePt[0] : sidePt[0], y: sidePt[1] }
        ],
        reinforcements: []
      });
    }

    // 第 11~14 波：特殊天象（雷雨惊天 / 血月疾风）+ 强化精英混编
    if (cw <= 14) {
      var weather = cw % 2 === 1 ? 'thunder' : 'bloodwind';
      var p3 = FORMATIONS[(cw + 1) % FORMATIONS.length];
      var init3 = buildFormationWave(arena, p3.roles, 6, mirror, cw);
      var extra3 = buildSwarmList(arena, 4 + cycle * 2, arena.symmetric && !mirror, true);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: weather,
        surgeBonus: 0,
        props: waveProps,
        initial: init3,
        reinforcements: extra3
      });
    }

    // 第 15 波：剑意暴走！10 秒无限慢镜 + 20 敌潮疯狂收割
    if (cw === 15) {
      var feast = buildSwarmList(arena, 20 + cycle * 4, mirror, true);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: 'surge',
        surgeBonus: 10,
        props: waveProps,
        initial: feast.slice(0, 6),
        reinforcements: feast.slice(6)
      });
    }

    // 第 16~19 波：诸影合围（天象 + 高密精英流式波）
    if (cw <= 19) {
      var w4 = cw % 2 === 0 ? 'thunder' : 'bloodwind';
      var p4 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var init4 = buildFormationWave(arena, p4.roles, 6, mirror, cw);
      var extra4 = buildSwarmList(arena, 6 + (cw - 16) * 2 + cycle * 2, arena.symmetric && !mirror, true);
      return attachOath({
        arena: arena,
        name: info.name,
        hint: info.hint,
        weather: w4,
        surgeBonus: 0,
        props: waveProps,
        initial: init4,
        reinforcements: extra4
      });
    }

    // 第 20 波：强化残墨大将·极（22 血三阶狂暴首领）
    return attachOath({
      arena: arena,
      name: info.name,
      hint: info.hint,
      weather: 'thunder',
      surgeBonus: 0,
      isBossWave: true,
      props: waveProps,
      initial: [
        { type: 'boss', x: 225, y: 250, bossVariant: 'mega', hpOverride: 22 + cycle * 6 }
      ],
      reinforcements: []
    });
  }

  function generateEndlessWave(wave) {
    return getEndlessWavePlan(wave).initial;
  }

  global.BladeLevels = {
    CHAPTERS: CHAPTERS,
    ENDLESS_PLATFORMS: ENDLESS_PLATFORMS,
    ENDLESS_ARENAS: ENDLESS_ARENAS,
    ENDLESS_BLOOD_OATHS: ENDLESS_BLOOD_OATHS,
    getBloodOathChoices: getBloodOathChoices,
    getEndlessArena: getEndlessArena,
    formationFor: formationFor,
    getEndlessWavePlan: getEndlessWavePlan,
    generateEndlessWave: generateEndlessWave
  };
})(window);

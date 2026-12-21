(function (global) {
  'use strict';

  // 逻辑坐标采用 450 x 800（精确 9:16 竖屏基准）
  // 所有地面敌人脚底偏移为 18px，因此出生 y 精准落在对应平台 y - 18，彻底杜绝悬空！
  var CHAPTERS = [
    {
      id: 1,
      seal: '壹',
      name: '第一折 · 寒竹初试',
      shortName: '第一折',
      hint: '上划双斩，1.8 秒内再斩或弹反，三阶出剑气！',
      story: '夜雨初歇，山门古印失窃。信使提刃踏入幽篁竹径。',
      palette: { top: '#efe7d6', mid: '#e7dcc5', bottom: '#d6c8ad', mist: 'rgba(60,72,82,0.10)', rain: 0.18 },
      platforms: [
        { x: 38, y: 650, w: 374 },
        { x: 85, y: 470, w: 280 }
      ],
      playerStart: { x: 225, y: 634 },
      waves: [
        [
          { type: 'footman', x: 205, y: 452 },
          { type: 'footman', x: 247, y: 452 },
          { type: 'footman', x: 115, y: 452 }
        ],
        [
          { type: 'footman', x: 310, y: 452 },
          { type: 'footman', x: 118, y: 632 },
          { type: 'footman', x: 173, y: 632 },
          { type: 'footman', x: 342, y: 632 }
        ]
      ]
    },
    {
      id: 2,
      seal: '贰',
      name: '第二折 · 飞矢惊鸿',
      shortName: '第二折',
      hint: '轻点或迎斩弹回飞箭，三阶剑气还能劈断侧箭。',
      story: '林间机弩响动，竹梢悬着淬墨劲箭。',
      palette: { top: '#f1e5cd', mid: '#e6d4b5', bottom: '#d4bd98', mist: 'rgba(130,90,45,0.10)', rain: 0.25 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 45, y: 450, w: 140 },
        { x: 265, y: 450, w: 140 },
        { x: 155, y: 285, w: 140 }
      ],
      playerStart: { x: 225, y: 644 },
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
      hint: '再斩命中，剑痕会补刀。两道交叉绽放墨莲。',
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
      hint: '向上纵斩或绕背破伞，红光反撩时轻点弹反！',
      story: '朱伞立于廊下，伞骨皆以寒铁铸成，寻常直劈难伤分毫。',
      palette: { top: '#e7d7cb', mid: '#d8beb2', bottom: '#be9c8e', mist: 'rgba(150,48,40,0.14)', rain: 0.45 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 80, y: 485, w: 290 },
        { x: 140, y: 310, w: 170 }
      ],
      playerStart: { x: 225, y: 644 },
      waves: [
        [
          { type: 'umbrella', x: 225, y: 467 },
          { type: 'archer', x: 225, y: 292 },
          { type: 'footman', x: 112, y: 642 }
        ],
        [
          { type: 'umbrella', x: 142, y: 467 },
          { type: 'umbrella', x: 310, y: 467 },
          { type: 'archer', x: 100, y: 642 },
          { type: 'archer', x: 350, y: 642 },
          { type: 'footman', x: 196, y: 292 },
          { type: 'footman', x: 254, y: 292 }
        ]
      ]
    },
    {
      id: 5,
      seal: '伍',
      name: '第五折 · 雨夜竹桥',
      shortName: '第五折',
      hint: '红线收窄时轻点反杀，或抢先斩落刺客。',
      story: '骤雨拍打悬索竹桥，暗处传来折扇合拢的轻响。',
      palette: { top: '#d8dde2', mid: '#c4cdd6', bottom: '#9ea9b5', mist: 'rgba(32,48,66,0.18)', rain: 0.85 },
      platforms: [
        { x: 30, y: 660, w: 390 },
        { x: 40, y: 490, w: 155 },
        { x: 255, y: 490, w: 155 },
        { x: 120, y: 325, w: 210 }
      ],
      playerStart: { x: 225, y: 644 },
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
          { type: 'footman', x: 175, y: 307 },
          { type: 'footman', x: 345, y: 642 }
        ]
      ]
    },
    {
      id: 6,
      seal: '陆',
      name: '第六折 · 双影合围',
      shortName: '第六折',
      hint: '借飞矢破伞，穿过旧痕引爆墨莲。',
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
      waves: [
        [
          { type: 'umbrella', x: 110, y: 487 },
          { type: 'umbrella', x: 340, y: 487 },
          { type: 'assassin', x: 225, y: 342 },
          { type: 'archer', x: 94, y: 227 },
          { type: 'footman', x: 136, y: 227 },
          { type: 'archer', x: 336, y: 227 }
        ],
        [
          { type: 'assassin', x: 225, y: 342 },
          { type: 'assassin', x: 114, y: 227 },
          { type: 'umbrella', x: 336, y: 227 },
          { type: 'umbrella', x: 110, y: 487 },
          { type: 'footman', x: 340, y: 647 },
          { type: 'footman', x: 112, y: 647 },
          { type: 'archer', x: 340, y: 487 }
        ]
      ]
    },
    {
      id: 7,
      seal: '柒',
      name: '第七折 · 残墨大将',
      shortName: '终折',
      hint: '弹回金箭碎甲，趁墨铠破裂连续划斩。',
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
      waves: [
        [
          { type: 'boss', x: 225, y: 268 }
        ]
      ]
    }
  ];

  var ENDLESS_PLATFORMS = [
    { x: 25, y: 665, w: 400 },
    { x: 40, y: 495, w: 145 },
    { x: 265, y: 495, w: 145 },
    { x: 145, y: 340, w: 160 },
    { x: 52, y: 235, w: 110 },
    { x: 288, y: 235, w: 110 }
  ];

  // 三波一组。阵型内先给切入点，再把难点放到另一层，镜像轮换。
  var FORMATIONS = [
    { name: '双雁', hint: '先斩并肩双影，再追上层。',
      slots: [['f',91,477],['f',133,477],['a',338,477],['f',225,322],['a',106,217],['s',344,217],['f',335,647],['u',115,647]] },
    { name: '弦月', hint: '双弩交叉，迎箭划斩或轻点反杀。',
      slots: [['a',108,477],['a',342,477],['f',204,322],['f',246,322],['u',115,647],['f',106,217],['s',344,217],['a',335,647]] },
    { name: '伞门', hint: '破伞小心红光反撩，趁破绽弹反！',
      slots: [['u',112,477],['a',106,217],['f',317,477],['f',359,477],['a',344,217],['u',225,322],['f',335,647],['s',115,647]] },
    { name: '追风', hint: '刺客受击会影步反袭，盯紧红圈轻点弹反。',
      slots: [['s',225,322],['f',91,477],['f',133,477],['a',338,477],['f',106,217],['s',344,217],['a',335,647],['u',115,647]] },
    { name: '叠影', hint: '从两翼切入，防备伞傀反撩与箭阵。',
      slots: [['a',106,217],['u',225,322],['s',344,217],['f',112,477],['f',318,477],['f',360,477],['a',115,647],['u',335,647]] },
    { name: '夜袭', hint: '双影合围，破阵再起凝神剑意。',
      slots: [['s',106,217],['s',344,217],['u',338,477],['a',225,322],['f',91,477],['f',133,477],['a',335,647],['u',115,647]] }
  ];

  var SWARM_SLOTS = [
    [91, 477], [133, 477], [317, 477], [359, 477],
    [198, 322], [252, 322], [106, 217], [344, 217],
    [108, 647], [342, 647], [225, 322], [112, 477]
  ];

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
        : { name: '血月疾风', hint: '血月疾风提速敌阵，盯紧刺客影步轻点反杀！' };
    }
    if (cycleWave === 15) {
      return { name: '剑意暴走', hint: '十秒无限慢镜剑意全开，二十敌潮疯狂收割！' };
    }
    if (cycleWave === 20) {
      return { name: '残墨大将·极', hint: '强化残墨大将降临！破三阶墨铠证道修罗！' };
    }
    return FORMATIONS[(wave - 1) % FORMATIONS.length];
  }

  function buildSwarmList(total, mirror, extraMix) {
    var out = [];
    for (var i = 0; i < total; i++) {
      var pt = SWARM_SLOTS[(i * 5 + (mirror ? 3 : 0)) % SWARM_SLOTS.length];
      var kind = 'footman';
      if (extraMix) {
        if (i % 7 === 4) kind = 'archer';
        else if (i % 9 === 6) kind = 'assassin';
        else if (i % 11 === 8) kind = 'umbrella';
      } else if (i % 8 === 7) {
        kind = 'archer';
      }
      var sx = mirror ? 450 - pt[0] : pt[0];
      out.push({ type: kind, x: sx, y: pt[1] });
    }
    return out;
  }

  function getEndlessWavePlan(wave) {
    var cycle = Math.floor((wave - 1) / 20);
    var cw = ((wave - 1) % 20) + 1;
    var mirror = Math.random() < 0.5;
    var types = { f: 'footman', a: 'archer', u: 'umbrella', s: 'assassin' };
    var info = formationFor(wave);

    // 第 1~3 波：快速热身，享受连续击杀
    if (cw <= 3) {
      var p1 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var n1 = Math.min(6, 4 + cw - 1 + cycle);
      return {
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        initial: p1.slots.slice(0, n1).map(function (s) {
          var k = s[0] === 'u' && cw === 1 ? 'f' : s[0];
          return { type: types[k], x: mirror ? 450 - s[1] : s[1], y: s[2] };
        }),
        reinforcements: []
      };
    }

    // 第 4~6 波：精英混战，考验红伞反撩与刺客弹反
    if (cw <= 6) {
      var p2 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var n2 = Math.min(7, 5 + (cw - 4) + cycle);
      return {
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        initial: p2.slots.slice(0, n2).map(function (s) {
          return { type: types[s[0]], x: mirror ? 450 - s[1] : s[1], y: s[2] };
        }),
        reinforcements: []
      };
    }

    // 第 7~9 波：流式墨潮（场上保持 5~6 只清晰可读，分批补刷总计 14~18 只脆皮步卒，制造百连斩机会！）
    if (cw <= 9) {
      var totalSwarm = 14 + (cw - 7) * 2 + Math.min(4, cycle * 2);
      var allSwarm = buildSwarmList(totalSwarm, mirror, false);
      return {
        name: info.name,
        hint: info.hint,
        weather: 'normal',
        surgeBonus: 0,
        initial: allSwarm.slice(0, 5),
        reinforcements: allSwarm.slice(5)
      };
    }

    // 第 10 波：精英首领战（残墨影将 12 血 + 1 侧翼影刃）
    if (cw === 10) {
      return {
        name: info.name,
        hint: info.hint,
        weather: 'storm',
        surgeBonus: 0,
        isBossWave: true,
        initial: [
          { type: 'boss', x: 225, y: 255, bossVariant: 'elite', hpOverride: 12 + cycle * 4 },
          { type: 'assassin', x: mirror ? 106 : 344, y: 217 }
        ],
        reinforcements: []
      };
    }

    // 第 11~14 波：特殊天象（雷雨惊天 / 血月疾风）+ 强化精英混编
    if (cw <= 14) {
      var weather = cw % 2 === 1 ? 'thunder' : 'bloodwind';
      var p3 = FORMATIONS[(cw + 1) % FORMATIONS.length];
      var init3 = p3.slots.slice(0, 6).map(function (s) {
        return { type: types[s[0]], x: mirror ? 450 - s[1] : s[1], y: s[2] };
      });
      var extra3 = buildSwarmList(4 + cycle * 2, !mirror, true);
      return {
        name: info.name,
        hint: info.hint,
        weather: weather,
        surgeBonus: 0,
        initial: init3,
        reinforcements: extra3
      };
    }

    // 第 15 波：剑意暴走！10 秒无限慢镜 + 20 敌潮疯狂收割
    if (cw === 15) {
      var feast = buildSwarmList(20 + cycle * 4, mirror, true);
      return {
        name: info.name,
        hint: info.hint,
        weather: 'surge',
        surgeBonus: 10,
        initial: feast.slice(0, 6),
        reinforcements: feast.slice(6)
      };
    }

    // 第 16~19 波：诸影合围（天象 + 高密精英流式波）
    if (cw <= 19) {
      var w4 = cw % 2 === 0 ? 'thunder' : 'bloodwind';
      var p4 = FORMATIONS[(cw - 1) % FORMATIONS.length];
      var init4 = p4.slots.slice(0, 6).map(function (s) {
        return { type: types[s[0]], x: mirror ? 450 - s[1] : s[1], y: s[2] };
      });
      var extra4 = buildSwarmList(6 + (cw - 16) * 2 + cycle * 2, !mirror, true);
      return {
        name: info.name,
        hint: info.hint,
        weather: w4,
        surgeBonus: 0,
        initial: init4,
        reinforcements: extra4
      };
    }

    // 第 20 波：强化残墨大将·极（22 血三阶狂暴首领）
    return {
      name: info.name,
      hint: info.hint,
      weather: 'thunder',
      surgeBonus: 0,
      isBossWave: true,
      initial: [
        { type: 'boss', x: 225, y: 250, bossVariant: 'mega', hpOverride: 22 + cycle * 6 }
      ],
      reinforcements: []
    };
  }

  function generateEndlessWave(wave) {
    return getEndlessWavePlan(wave).initial;
  }

  global.BladeLevels = {
    CHAPTERS: CHAPTERS,
    ENDLESS_PLATFORMS: ENDLESS_PLATFORMS,
    formationFor: formationFor,
    getEndlessWavePlan: getEndlessWavePlan,
    generateEndlessWave: generateEndlessWave
  };
})(window);

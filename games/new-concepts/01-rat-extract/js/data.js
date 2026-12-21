(function (global) {
  'use strict';

  // 14 件原创热梗战利品（含异形占格、四阶稀有度、邻格羁绊标签与幽默短评）
  var LOOT_ITEMS = [
    // === 大红 RED（爆率稀有，全屏金红特效） ===
    {
      id: 'heart_gpa',
      name: '满绩免考之心',
      shortName: '免考心',
      rarity: 'red',
      value: 6800,
      weight: 0.4,
      shape: [[1]],
      tags: ['red', 'artisan'],
      color: '#d92626',
      accent: '#ffd86b',
      icon: 'diamond',
      desc: '1×1 传世神格！立刻塞进裤兜安全箱，稳到不烧心。'
    },
    {
      id: 'cry_horse',
      name: '原厂缝反哭哭马',
      shortName: '哭哭马',
      rarity: 'red',
      value: 5800,
      weight: 1.6,
      shape: [
        [1, 1],
        [1, 1]
      ],
      tags: ['red', 'comfort', 'weird'],
      color: '#d92b3a',
      accent: '#ffcf6e',
      icon: 'horse',
      desc: '嘴角缝反的委屈限量版，当代打工人精神图腾。'
    },
    {
      id: 'big_water',
      name: '10L大水教父桶',
      shortName: '大水桶',
      rarity: 'red',
      value: 7600,
      weight: 3.2,
      shape: [
        [1, 1],
        [1, 1],
        [1, 1]
      ],
      tags: ['red', 'liquid', 'weird'],
      color: '#c92a2a',
      accent: '#74c0fc',
      icon: 'jug',
      desc: '强者只喝大水！占 6 格且死沉，背上必连滚带爬。'
    },
    {
      id: 'gold_keycap',
      name: '老艺术家手搓金键',
      shortName: '手搓金键',
      rarity: 'red',
      value: 5200,
      weight: 1.0,
      shape: [[1, 1]],
      tags: ['red', 'artisan'],
      color: '#cf2b2b',
      accent: '#ffe066',
      icon: 'keycap',
      desc: '拒绝机械批量，纯手工抛光，摸起来格外有温度。'
    },

    // === 紫品 EPIC ===
    {
      id: 'goods_badge',
      name: '绝版吃谷徽章盘',
      shortName: '绝版谷子',
      rarity: 'epic',
      value: 2900,
      weight: 1.1,
      shape: [
        [1, 0],
        [1, 1]
      ],
      tags: ['weird', 'artisan'],
      color: '#7c3aed',
      accent: '#f5d0fe',
      icon: 'badge',
      desc: 'L 形珍藏铁皮徽章，放在基础货旁边立马显得不基础。'
    },
    {
      id: 'safe_bento',
      name: '不烧心现炒盒饭',
      shortName: '不烧心饭',
      rarity: 'epic',
      value: 2500,
      weight: 1.2,
      shape: [[1, 1]],
      tags: ['basic', 'comfort'],
      color: '#6d28d9',
      accent: '#fde68a',
      icon: 'bento',
      desc: '贵是贵点，但吃着不烧心，还能帮奇葩大红凑羁绊。'
    },
    {
      id: 'salary_watch',
      name: '问薪无愧机械表',
      shortName: '问薪表',
      rarity: 'epic',
      value: 2300,
      weight: 0.9,
      shape: [[1], [1]],
      tags: ['artisan'],
      color: '#7e22ce',
      accent: '#e9d5ff',
      icon: 'watch',
      desc: '每一声滴答都在提醒：拿多少钱干多少活。'
    },

    // === 蓝品 RARE ===
    {
      id: 'possum_charm',
      name: '精神负鼠挂件',
      shortName: '精神负鼠',
      rarity: 'rare',
      value: 1250,
      weight: 0.4,
      shape: [[1]],
      tags: ['comfort', 'weird'],
      color: '#1d6fa5',
      accent: '#bae6fd',
      icon: 'possum',
      desc: '虽然没挣大钱，起码累着了。1×1 极易塞进边角。'
    },
    {
      id: 'basic_tee',
      name: '基础款白T恤',
      shortName: '基础白T',
      rarity: 'rare',
      value: 980,
      weight: 0.7,
      shape: [[1, 1]],
      tags: ['basic'],
      color: '#2563eb',
      accent: '#dbeafe',
      icon: 'shirt',
      desc: '单看很基础，但只要贴着大红或奇葩品就立刻不基础！'
    },
    {
      id: 'ginger_shampoo',
      name: '防脱体面洗发水',
      shortName: '防脱洗发',
      rarity: 'rare',
      value: 1180,
      weight: 0.9,
      shape: [[1], [1]],
      tags: ['liquid', 'basic'],
      color: '#0284c7',
      accent: '#e0f2fe',
      icon: 'bottle',
      desc: '深夜卷王的最后倔强，与奇葩品相邻也能触发增值。'
    },
    {
      id: 'coupon_meal',
      name: '九块九拼好饭券',
      shortName: '拼好饭券',
      rarity: 'rare',
      value: 860,
      weight: 0.2,
      shape: [[1]],
      tags: ['basic'],
      color: '#0369a1',
      accent: '#fef08a',
      icon: 'ticket',
      desc: '1×1 轻量基础件，性价比之王，填缝攒羁绊神器。'
    },

    // === 白品 COMMON（含整活负羁绊陷阱！） ===
    {
      id: 'loofah_soup',
      name: '下火丝瓜汤',
      shortName: '丝瓜汤',
      rarity: 'common',
      value: 380,
      weight: 0.8,
      shape: [[1]],
      tags: ['toxic', 'liquid'],
      color: '#4d7c4f',
      accent: '#dcfce7',
      icon: 'soup',
      desc: '无效安慰警告！放谁旁边谁降价 15%，快扔掉腾格！'
    },
    {
      id: 'meeting_notes',
      name: '废话复盘纪要',
      shortName: '废话纪要',
      rarity: 'common',
      value: 320,
      weight: 0.7,
      shape: [[1, 1]],
      tags: ['basic'],
      color: '#64748b',
      accent: '#e2e8f0',
      icon: 'paper',
      desc: '赋能抓手颗粒度，白占两格，摸到好货第一个丢它。'
    },
    {
      id: 'plastic_bag',
      name: '从容手提塑料袋',
      shortName: '塑料袋',
      rarity: 'common',
      value: 240,
      weight: 0.2,
      shape: [[1]],
      tags: ['basic'],
      color: '#78716c',
      accent: '#f5f5f4',
      icon: 'bag',
      desc: '来都来了顺手揣兜，凑「基础但不基础」也能发微光。'
    }
  ];

  var LOOT_BY_ID = Object.create(null);
  for (var i = 0; i < LOOT_ITEMS.length; i++) {
    LOOT_BY_ID[LOOT_ITEMS[i].id] = LOOT_ITEMS[i];
  }

  var RARITY_META = {
    common: { label: '白品', bg: '#ede9df', border: '#57534e', text: '#44403c', badge: '#78716c' },
    rare: { label: '蓝品', bg: '#e3f1fc', border: '#1d6fa5', text: '#0c4a6e', badge: '#1d6fa5' },
    epic: { label: '紫品', bg: '#f1e7fe', border: '#6d28d9', text: '#4c1d95', badge: '#7c3aed' },
    red: { label: '大红', bg: '#ffe3e3', border: '#c92a2a', text: '#991b1b', badge: '#d92626' }
  };

  // 背包邻格羁绊规则
  var SYNERGY_RULES = [
    {
      id: 'basic_not_basic',
      name: '基础，但不基础',
      bonus: 0.35,
      color: '#d97706',
      test: function (a, b) {
        var aBasic = a.tags.indexOf('basic') >= 0;
        var bBasic = b.tags.indexOf('basic') >= 0;
        var aSpecial = a.tags.indexOf('weird') >= 0 || a.tags.indexOf('red') >= 0;
        var bSpecial = b.tags.indexOf('weird') >= 0 || b.tags.indexOf('red') >= 0;
        return (aBasic && bSpecial) || (bBasic && aSpecial);
      }
    },
    {
      id: 'artisan_craft',
      name: '手搓老艺术家',
      bonus: 0.30,
      color: '#b91c1c',
      test: function (a, b) {
        return a.tags.indexOf('artisan') >= 0 && b.tags.indexOf('artisan') >= 0;
      }
    },
    {
      id: 'emotional_value',
      name: '情绪价值拉满',
      bonus: 0.25,
      color: '#7c3aed',
      test: function (a, b) {
        return a.tags.indexOf('comfort') >= 0 && b.tags.indexOf('comfort') >= 0;
      }
    },
    {
      id: 'loofah_debuff',
      name: '喝丝瓜汤降价',
      bonus: -0.15,
      color: '#15803d',
      test: function (a, b) {
        var aTox = a.tags.indexOf('toxic') >= 0;
        var bTox = b.tags.indexOf('toxic') >= 0;
        return (aTox && !bTox) || (bTox && !aTox);
      }
    }
  ];

  // 藏身处局外升级（赚到的摸金资产直接升级）
  var UPGRADES = [
    {
      id: 'bag',
      name: '战术大背包',
      desc: '扩容摸金格子，塞下大水桶与哭哭马',
      levels: [
        { label: '3×4 (12格)', cols: 4, rows: 3, cost: 0 },
        { label: '4×4 (16格)', cols: 4, rows: 4, cost: 6500 },
        { label: '4×5 (20格)', cols: 5, rows: 4, cost: 16000 }
      ]
    },
    {
      id: 'bait',
      name: '顶级打窝料',
      desc: '增加每局打窝份数与诱饵吸引范围',
      levels: [
        { label: '2份 · 范围205', count: 2, radius: 205, cost: 0 },
        { label: '3份 · 范围250', count: 3, radius: 250, cost: 5000 },
        { label: '4份 · 范围295', count: 4, radius: 295, cost: 13000 }
      ]
    },
    {
      id: 'glove',
      name: '手搓摸金手套',
      desc: '大幅加快保险箱转圈显形速度',
      levels: [
        { label: '基础搜速', speedMult: 1.0, cost: 0 },
        { label: '搜速 +30%', speedMult: 1.3, cost: 4800 },
        { label: '搜速 +65%', speedMult: 1.65, cost: 12000 }
      ]
    },
    {
      id: 'shoes',
      name: '曼妙疾跑鞋',
      desc: '提升连滚带爬耐力与擦边闪避加速',
      levels: [
        { label: '基础耐力', staminaMax: 100, speedBonus: 0, cost: 0 },
        { label: '耐力 +35%', staminaMax: 135, speedBonus: 14, cost: 5500 },
        { label: '耐力 +70%', staminaMax: 170, speedBonus: 28, cost: 14500 }
      ]
    }
  ];

  // 按箱子等级抽取战利品
  var TIER_WEIGHTS = {
    desk: { common: 44, rare: 38, epic: 14, red: 4 },
    locker: { common: 24, rare: 40, epic: 26, red: 10 },
    safe: { common: 6, rare: 22, epic: 36, red: 36 }
  };

  function rollLootForCrate(tier, mapRedBoost) {
    var w = TIER_WEIGHTS[tier] || TIER_WEIGHTS.desk;
    var count = tier === 'safe' ? 3 : (tier === 'locker' ? 3 : 2);
    var res = [];
    var hasGuaranteedRed = tier === 'safe' && Math.random() < (0.58 + (mapRedBoost || 0));

    for (var k = 0; k < count; k++) {
      var rarity = 'common';
      if (k === count - 1 && hasGuaranteedRed) {
        rarity = 'red';
      } else {
        var rBoost = Math.round((mapRedBoost || 0) * 100);
        var redW = w.red + rBoost;
        var total = w.common + w.rare + w.epic + redW;
        var roll = Math.random() * total;
        if (roll < w.common) rarity = 'common';
        else if (roll < w.common + w.rare) rarity = 'rare';
        else if (roll < w.common + w.rare + w.epic) rarity = 'epic';
        else rarity = 'red';
      }
      var pool = [];
      for (var i = 0; i < LOOT_ITEMS.length; i++) {
        if (LOOT_ITEMS[i].rarity === rarity) pool.push(LOOT_ITEMS[i]);
      }
      var pick = pool[Math.floor(Math.random() * pool.length)] || LOOT_ITEMS[0];
      res.push({
        uid: 'it_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 100000) + '_' + k,
        itemId: pick.id,
        revealed: false
      });
    }
    return res;
  }

  // 结算搞笑称号
  function getRunVerdict(success, totalValue, hadRed, dodges, usedHighGate) {
    if (!success) {
      if (totalValue > 0) {
        return {
          title: '蒜鸟蒜鸟 · 安全箱立大功',
          sub: '人虽然被巡逻抓了，好在裤兜安全箱死死保住了核心家当！'
        };
      }
      return {
        title: '俺不中嘞 · 痛失满包',
        sub: '连滚带爬还是慢了半拍，领了 15% 摸金险，下把打窝再战！'
      };
    }
    if (hadRed && usedHighGate) {
      return {
        title: '鼠鼠之神 · 从容带大红！',
        sub: '顶着六套压力强闯加码闸，这一把纯属降维打击！'
      };
    }
    if (hadRed) {
      return {
        title: '满载大红 · 吃着不烧心',
        sub: '稳稳把大红运回藏身处，今晚可以宣布早睡了。'
      };
    }
    if (dodges >= 2) {
      return {
        title: '身材很曼妙 · 丝滑撤离',
        sub: '手电筒都照不着你的边角，巡逻怪原地怀疑人生。'
      };
    }
    if (totalValue >= 5500) {
      return {
        title: '理包老艺术家 · 盈利颇丰',
        sub: '靠邻格羁绊硬生生把杂货摆出大红身价，稳！'
      };
    }
    return {
      title: '见好就收 · 不烧心撤离',
      sub: '保住小命带回货款，下次再去深处保险柜搏一把！'
    };
  }

  global.RatData = {
    LOOT_ITEMS: LOOT_ITEMS,
    LOOT_BY_ID: LOOT_BY_ID,
    RARITY_META: RARITY_META,
    SYNERGY_RULES: SYNERGY_RULES,
    UPGRADES: UPGRADES,
    rollLootForCrate: rollLootForCrate,
    getRunVerdict: getRunVerdict
  };
})(window);

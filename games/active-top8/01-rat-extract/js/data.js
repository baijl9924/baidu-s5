(function (global) {
  'use strict';

  // 单场景「深夜教务大楼」三档真难度配置（移速/视野/监控/慢镜压缩逐级加压，装备升级体感拉满）
  var DIFFICULTIES = [
    {
      id: 'chill',
      name: '摸鱼局',
      tag: '3巡逻·1监控 · ×1.0',
      badge: '从容入门',
      timeLimit: 90,
      hp: 3,
      hitInvuln: 1.4,
      spawnGrace: 15,
      valueMult: 1.0,
      redBoost: 0.06,
      guardCount: 3,
      cameraCount: 1,
      guardSpeedMult: 0.88,
      visionMult: 0.96,
      alertRateMult: 0.88,
      bagTimeScale: 0.30,
      activeSafes: 1
    },
    {
      id: 'normal',
      name: '常规局',
      tag: '4巡逻·2监控 · ×1.5',
      badge: '高张力推荐',
      timeLimit: 80,
      hp: 3,
      hitInvuln: 1.25,
      spawnGrace: 12,
      valueMult: 1.5,
      redBoost: 0.16,
      guardCount: 4,
      cameraCount: 2,
      guardSpeedMult: 1.02,
      visionMult: 1.04,
      alertRateMult: 1.12,
      bagTimeScale: 0.42,
      activeSafes: 2
    },
    {
      id: 'hell',
      name: '修罗局',
      tag: '5巡逻·3监控 · ×2.2',
      badge: '生死爆大红',
      timeLimit: 70,
      hp: 2,
      hitInvuln: 1.2,
      spawnGrace: 8,
      valueMult: 2.2,
      redBoost: 0.30,
      guardCount: 5,
      cameraCount: 3,
      guardSpeedMult: 1.18,
      visionMult: 1.12,
      alertRateMult: 1.35,
      bagTimeScale: 0.54,
      activeSafes: 3
    }
  ];

  // 14 件原创热梗战利品（含异形占格、四阶稀有度、邻格羁绊标签）
  var LOOT_ITEMS = [
    // === 大红 RED ===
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
      weight: 1.5,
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
      value: 7800,
      weight: 2.8,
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
      value: 5400,
      weight: 0.9,
      shape: [[1, 1]],
      tags: ['red', 'artisan'],
      color: '#cf2b2b',
      accent: '#ffe066',
      icon: 'keycap',
      desc: '纯手工抛光 2×1 大红，升满安全箱后也能锁进裤兜！'
    },

    // === 紫品 EPIC ===
    {
      id: 'goods_badge',
      name: '绝版吃谷徽章盘',
      shortName: '绝版谷子',
      rarity: 'epic',
      value: 2900,
      weight: 1.0,
      shape: [
        [1, 0],
        [1, 1]
      ],
      tags: ['weird', 'artisan'],
      color: '#7c3aed',
      accent: '#f5d0fe',
      icon: 'badge',
      desc: 'L 形珍藏铁皮徽章，放基础货旁立刻显得不基础。'
    },
    {
      id: 'safe_bento',
      name: '不烧心现炒盒饭',
      shortName: '不烧心饭',
      rarity: 'epic',
      value: 2500,
      weight: 1.1,
      shape: [[1, 1]],
      tags: ['basic', 'comfort'],
      color: '#6d28d9',
      accent: '#fde68a',
      icon: 'bento',
      desc: '贵是贵点，但吃着不烧心，还能帮奇葩大红凑 +35% 羁绊。'
    },
    {
      id: 'salary_watch',
      name: '问薪无愧机械表',
      shortName: '问薪表',
      rarity: 'epic',
      value: 2350,
      weight: 0.8,
      shape: [[1], [1]],
      tags: ['artisan'],
      color: '#7e22ce',
      accent: '#e9d5ff',
      icon: 'watch',
      desc: '贴着其他手搓藏品触发「手搓老艺术家 +30%」。'
    },

    // === 蓝品 RARE ===
    {
      id: 'possum_charm',
      name: '精神负鼠挂件',
      shortName: '精神负鼠',
      rarity: 'rare',
      value: 1300,
      weight: 0.35,
      shape: [[1]],
      tags: ['comfort', 'weird'],
      color: '#1d6fa5',
      accent: '#bae6fd',
      icon: 'possum',
      desc: '虽然没暴富，起码累着了。1×1 极易塞边角凑羁绊。'
    },
    {
      id: 'basic_tee',
      name: '基础款白T恤',
      shortName: '基础白T',
      rarity: 'rare',
      value: 1050,
      weight: 0.6,
      shape: [[1, 1]],
      tags: ['basic'],
      color: '#2563eb',
      accent: '#dbeafe',
      icon: 'shirt',
      desc: '本身基础，贴着大红或奇葩品立马「基础但不基础 +35%」！'
    },
    {
      id: 'ginger_shampoo',
      name: '防脱体面洗发水',
      shortName: '防脱洗发',
      rarity: 'rare',
      value: 1200,
      weight: 0.8,
      shape: [[1], [1]],
      tags: ['liquid', 'basic'],
      color: '#0284c7',
      accent: '#e0f2fe',
      icon: 'bottle',
      desc: '深夜卷王的最后倔强，与奇葩品相邻也能触发增值。'
    },
    {
      id: 'coupon_meal',
      name: '九块九特价外卖券',
      shortName: '特价外卖券',
      rarity: 'rare',
      value: 920,
      weight: 0.2,
      shape: [[1]],
      tags: ['basic'],
      color: '#0369a1',
      accent: '#fef08a',
      icon: 'ticket',
      desc: '1×1 轻量基础件，贴在大红旁就是低成本倍增神器。'
    },

    // === 白品 COMMON ===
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
      desc: '无效安慰警告！贴谁谁降价 15%，快扔掉腾格！'
    },
    {
      id: 'meeting_notes',
      name: '废话复盘纪要',
      shortName: '废话纪要',
      rarity: 'common',
      value: 340,
      weight: 0.6,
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
      value: 260,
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

  // 5 项高爽感局外装备升级（第一把出来就能买起首升，体感肉眼可见变强）
  var UPGRADES = [
    {
      id: 'bag',
      name: '战术大背包',
      desc: '扩容摸金格子，轻松装下大水桶与哭哭马',
      levels: [
        { label: '3×4 (12格)', cols: 4, rows: 3, cost: 0 },
        { label: '4×4 (16格)', cols: 4, rows: 4, cost: 2600 },
        { label: '4×5 (20格)', cols: 5, rows: 4, cost: 7200 },
        { label: '5×5 (25格)', cols: 5, rows: 5, cost: 16500 }
      ]
    },
    {
      id: 'safe',
      name: '钛合金裤兜安全箱',
      desc: '阵亡回收 60%（成功撤离拿全额），升至 2 格可锁住手搓金键或双 1×1',
      levels: [
        { label: '1×1 单格', capacity: 1, cost: 0 },
        { label: '2×1 双格', capacity: 2, cost: 4200 },
        { label: '2×2 四格神箱', capacity: 4, cost: 13800 }
      ]
    },
    {
      id: 'shoes',
      name: '曼妙疾跑鞋',
      desc: '全面提升移速、耐力上限与滑步爆发冷却',
      levels: [
        { label: '帆布鞋', walkBonus: 0, sprintBonus: 0, staminaMax: 100, dashCd: 2.2, cost: 0 },
        { label: '气垫跑鞋', walkBonus: 16, sprintBonus: 26, staminaMax: 135, dashCd: 1.75, cost: 1800 },
        { label: '碳板飞毛腿', walkBonus: 32, sprintBonus: 52, staminaMax: 175, dashCd: 1.35, cost: 5800 }
      ]
    },
    {
      id: 'glove',
      name: '磁吸手搓手套',
      desc: '大幅提速开箱转圈，且扩大自动摸箱范围',
      levels: [
        { label: '裸手摸箱', speedMult: 1.0, reachBonus: 0, cost: 0 },
        { label: '防滑手套 +35%', speedMult: 1.35, reachBonus: 10, cost: 2000 },
        { label: '神偷磁吸 +80%', speedMult: 1.80, reachBonus: 22, cost: 6200 }
      ]
    },
    {
      id: 'bait',
      name: '顶级打窝外卖',
      desc: '增加每局打窝份数、香味范围与巡逻贪吃时间',
      levels: [
        { label: '2份 · 范围220', count: 2, radius: 220, stunSec: 5.5, cost: 0 },
        { label: '3份 · 范围275', count: 3, radius: 275, stunSec: 6.8, cost: 2200 },
        { label: '4份 · 全场真香', count: 4, radius: 340, stunSec: 8.2, cost: 6800 }
      ]
    }
  ];

  var TIER_WEIGHTS = {
    desk: { common: 40, rare: 40, epic: 15, red: 5 },
    locker: { common: 20, rare: 40, epic: 28, red: 12 },
    safe: { common: 4, rare: 18, epic: 36, red: 42 }
  };

  function rollLootForCrate(tier, redBoost) {
    var w = TIER_WEIGHTS[tier] || TIER_WEIGHTS.desk;
    var count = tier === 'safe' ? 3 : (tier === 'locker' ? 3 : 2);
    var res = [];
    var hasGuaranteedRed = tier === 'safe' && Math.random() < (0.64 + (redBoost || 0));

    for (var k = 0; k < count; k++) {
      var rarity = 'common';
      if (k === count - 1 && hasGuaranteedRed) {
        rarity = 'red';
      } else {
        var rBoost = Math.round((redBoost || 0) * 100);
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

  function getRunVerdict(success, totalValue, hadRed, dodges, usedHighGate, safeValue, lostBagValue) {
    if (!success) {
      var savedVal = typeof safeValue === 'number' ? safeValue : 0;
      var lostVal = typeof lostBagValue === 'number' ? lostBagValue : 0;
      if (savedVal > 0) {
        return {
          title: '蒜鸟蒜鸟 · 安全箱立大功',
          sub: '虽然被巡逻抓了，好在裤兜安全箱按 60% 回收保住了核心家当！成功撤离可拿全额倍率！'
        };
      }
      if (lostVal > 0) {
        return {
          title: '俺不中嘞 · 痛失满包',
          sub: '已按遗失背包货值赔付 20% 安慰险！下局先把值钱货锁进裤兜，沿绿色箭头稳健撤离！'
        };
      }
      return {
        title: '两手空空 · 空包无理赔',
        sub: '空手翻车无法触发摸金险！先搜刮附近箱子，再沿绿色箭头稳健撤离！'
      };
    }
    if (hadRed && usedHighGate) {
      return {
        title: '鼠鼠之神 · 从容带大红！',
        sub: '顶着六套压力强闯教务加码闸，这把属于降维打击！'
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
        sub: '靠邻格羁绊把货值翻出花，快去升级装备冲高难！'
      };
    }
    return {
      title: '见好就收 · 不烧心撤离',
      sub: '保住小命带回货款，升级装备再去深处金库搏一把！'
    };
  }

  global.RatData = {
    DIFFICULTIES: DIFFICULTIES,
    LOOT_ITEMS: LOOT_ITEMS,
    LOOT_BY_ID: LOOT_BY_ID,
    RARITY_META: RARITY_META,
    SYNERGY_RULES: SYNERGY_RULES,
    UPGRADES: UPGRADES,
    rollLootForCrate: rollLootForCrate,
    getRunVerdict: getRunVerdict
  };
})(window);

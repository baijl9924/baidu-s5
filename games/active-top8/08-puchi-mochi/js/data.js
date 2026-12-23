(function (global) {
  'use strict';

  var STORAGE_KEY = 'puchi_mochi_save_v1';

  // 安全存储降级：权限全关或隐私模式下自动退回内存 Map
  var memoryStore = {};
  function getSafeStorage() {
    try {
      var ls = global.localStorage;
      if (!ls) throw new Error('no-ls');
      var probe = '__puchi_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return {
        get: function (k) {
          try { return ls.getItem(k); } catch (e) { return memoryStore[k] || null; }
        },
        set: function (k, v) {
          memoryStore[k] = String(v);
          try { ls.setItem(k, String(v)); } catch (e) {}
        }
      };
    } catch (err) {
      return {
        get: function (k) { return Object.prototype.hasOwnProperty.call(memoryStore, k) ? memoryStore[k] : null; },
        set: function (k, v) { memoryStore[k] = String(v); }
      };
    }
  }

  var safeStorage = getSafeStorage();

  function loadSaveData() {
    var fallback = { bestScore: 0, unlocked: {}, charredCount: 0, plays: 0 };
    try {
      var raw = safeStorage.get(STORAGE_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return fallback;
      return {
        bestScore: Number(parsed.bestScore) || 0,
        unlocked: (parsed.unlocked && typeof parsed.unlocked === 'object') ? parsed.unlocked : {},
        charredCount: Number(parsed.charredCount) || 0,
        plays: Number(parsed.plays) || 0
      };
    } catch (e) {
      return fallback;
    }
  }

  function writeSaveData(data) {
    try {
      safeStorage.set(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  // 五阶焦糖色谱（规范硬约束）
  var BAKE_STOPS = [
    { t: 0.00, r: 252, g: 248, b: 240, hex: '#FCF8F0' },
    { t: 0.32, r: 242, g: 210, b: 155, hex: '#F2D29B' },
    { t: 0.62, r: 226, g: 163, b: 75,  hex: '#E2A34B' },
    { t: 0.80, r: 185, g: 101, b: 35,  hex: '#B96523' },
    { t: 1.00, r: 58,  g: 36,  b: 28,  hex: '#3A241C' }
  ];

  var _rgbBuf = [252, 248, 240];
  function sampleBakeRgb(v) {
    var val = v < 0 ? 0 : (v > 1 ? 1 : v);
    for (var i = 0; i < BAKE_STOPS.length - 1; i++) {
      var a = BAKE_STOPS[i];
      var b = BAKE_STOPS[i + 1];
      if (val <= b.t) {
        var f = (val - a.t) / Math.max(1e-5, b.t - a.t);
        _rgbBuf[0] = Math.round(a.r + (b.r - a.r) * f);
        _rgbBuf[1] = Math.round(a.g + (b.g - a.g) * f);
        _rgbBuf[2] = Math.round(a.b + (b.b - a.b) * f);
        return _rgbBuf;
      }
    }
    var last = BAKE_STOPS[BAKE_STOPS.length - 1];
    _rgbBuf[0] = last.r;
    _rgbBuf[1] = last.g;
    _rgbBuf[2] = last.b;
    return _rgbBuf;
  }

  function sampleBakeHex(v) {
    var rgb = sampleBakeRgb(v);
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  // 5 种单馅
  var INGREDIENTS = [
    {
      id: 'butter',
      key: '1',
      name: '黄油',
      shortName: '黄油',
      color: '#F5CB5C',
      rimColor: '#C98F24',
      swirlColor: 'rgba(246, 203, 84, 0.72)',
      desc: '滑溜飘移 · 匀热加速',
      noteHz: 587.33
    },
    {
      id: 'cheese',
      key: '2',
      name: '芝士',
      shortName: '芝士',
      color: '#FCE38A',
      rimColor: '#D6A43C',
      swirlColor: 'rgba(255, 226, 122, 0.78)',
      desc: '拉丝上限 2.85R · 超长金丝 +35',
      noteHz: 659.25
    },
    {
      id: 'matcha',
      key: '3',
      name: '抹茶',
      shortName: '抹茶',
      color: '#5E9648',
      rimColor: '#37612A',
      swirlColor: 'rgba(84, 146, 66, 0.68)',
      desc: '焦化减缓 35% · 禅意稳火',
      noteHz: 783.99
    },
    {
      id: 'azuki',
      key: '4',
      name: '红豆糖',
      shortName: '红豆',
      color: '#7A2E2B',
      rimColor: '#4A1816',
      swirlColor: 'rgba(130, 48, 42, 0.72)',
      desc: '多泡脆壳翻倍 · 焦化加速',
      noteHz: 880.00
    },
    {
      id: 'wasabi',
      key: '5',
      name: '芥末',
      shortName: '芥末',
      color: '#8CC63F',
      rimColor: '#568520',
      swirlColor: 'rgba(132, 196, 62, 0.74)',
      desc: '彩蛋喷汽火箭 · 自动空翻匀焦',
      noteHz: 987.77
    }
  ];

  // 4 组跨馅化学反应
  var ALCHEMY_COMBOS = [
    {
      id: 'caramel_lava',
      pair: ['butter', 'azuki'],
      name: '焦糖熔岩酥',
      tag: '黄油 × 红豆黑糖',
      desc: '高速溜冰 + 镜面脆壳高频爆泡',
      color: '#C75B23',
      swirlA: 'rgba(245, 198, 72, 0.78)',
      swirlB: 'rgba(138, 46, 36, 0.78)',
      bonusScore: 340
    },
    {
      id: 'jade_pull',
      pair: ['cheese', 'matcha'],
      name: '翡翠拉丝瀑',
      tag: '芝士 × 抹茶',
      desc: '超级柔韧耐烤 + 金黄翻面连击翻倍',
      color: '#4D9459',
      swirlA: 'rgba(90, 158, 76, 0.76)',
      swirlB: 'rgba(255, 232, 140, 0.78)',
      bonusScore: 320
    },
    {
      id: 'cloud_souffle',
      pair: ['butter', 'cheese'],
      name: '云朵舒芙蕾',
      tag: '黄油 × 芝士',
      desc: '蒸汽内压膨大 20% + 落地弹跳连震',
      color: '#F2C15A',
      swirlA: 'rgba(255, 240, 178, 0.82)',
      swirlB: 'rgba(235, 172, 58, 0.72)',
      bonusScore: 300
    },
    {
      id: 'spark_cyclone',
      pair: ['azuki', 'wasabi'],
      name: '烟火旋风团',
      tag: '红豆黑糖 × 芥末',
      desc: '双段蒸汽炫技空翻 + 全周匀焦 +8%',
      color: '#A14628',
      swirlA: 'rgba(148, 206, 66, 0.76)',
      swirlB: 'rgba(138, 44, 38, 0.78)',
      bonusScore: 360
    }
  ];

  // 10 款具名手作图鉴（原味 + 5 单馅 + 4 炼金）+ 烤糊喜剧印章
  var RECIPES = [
    { id: 'classic_gold', name: '原味金黄糯团', hint: '不封馅烤至匀金出炉', color: '#E2A34B', type: 'base' },
    { id: 'butter',       name: '焦香黄油滑团', hint: '封入黄油流心出炉', color: '#F5CB5C', type: 'single' },
    { id: 'cheese',       name: '拉丝乳金芝团', hint: '封入芝士流心出炉', color: '#FCE38A', type: 'single' },
    { id: 'matcha',       name: '宇治禅茶玉团', hint: '封入抹茶大理石纹出炉', color: '#5E9648', type: 'single' },
    { id: 'azuki',        name: '黑糖蜜豆脆团', hint: '封入红豆黑糖出炉', color: '#7A2E2B', type: 'single' },
    { id: 'wasabi',       name: '青芥喷汽顽团', hint: '封入彩蛋芥末出炉', color: '#8CC63F', type: 'single' },
    { id: 'caramel_lava', name: '焦糖熔岩酥',   hint: '隐藏炼金：黄油 + 红豆黑糖', color: '#C75B23', type: 'alchemy' },
    { id: 'jade_pull',    name: '翡翠拉丝瀑',   hint: '隐藏炼金：芝士 + 抹茶', color: '#4D9459', type: 'alchemy' },
    { id: 'cloud_souffle',name: '云朵舒芙蕾',   hint: '隐藏炼金：黄油 + 芝士', color: '#F2C15A', type: 'alchemy' },
    { id: 'spark_cyclone',name: '烟火旋风团',   hint: '隐藏炼金：红豆黑糖 + 芥末', color: '#A14628', type: 'alchemy' }
  ];

  var CHARRED_STAMP = {
    id: 'charred_coal',
    name: '焦糖小煤球',
    tag: '喜剧印章 · 贪火烤糊啦',
    color: '#3A241C'
  };

  // 三幕光影剧场定义
  var ACTS = [
    {
      index: 0,
      start: 0,
      end: 25,
      name: '午后斜阳',
      dotColor: '#E5A93C',
      ambientHex: '#FFF3D4'
    },
    {
      index: 1,
      start: 25,
      end: 65,
      name: '暮橙旺炭',
      dotColor: '#E57A3C',
      ambientHex: '#F4B07A'
    },
    {
      index: 2,
      start: 65,
      end: 90,
      name: '提灯红烬',
      dotColor: '#D64227',
      ambientHex: '#FFCB77'
    }
  ];

  function findAlchemyCombo(sealedList) {
    if (!sealedList || sealedList.length < 2) return null;
    for (var i = 0; i < ALCHEMY_COMBOS.length; i++) {
      var c = ALCHEMY_COMBOS[i];
      if (sealedList.indexOf(c.pair[0]) !== -1 && sealedList.indexOf(c.pair[1]) !== -1) {
        return c;
      }
    }
    return null;
  }

  function isAlchemyPartner(ingId, sealedList, hasCombo) {
    if (hasCombo || !sealedList || sealedList.length === 0) return false;
    if (sealedList.indexOf(ingId) !== -1) return false;
    for (var i = 0; i < ALCHEMY_COMBOS.length; i++) {
      var pair = ALCHEMY_COMBOS[i].pair;
      if (pair[0] === ingId && sealedList.indexOf(pair[1]) !== -1) return true;
      if (pair[1] === ingId && sealedList.indexOf(pair[0]) !== -1) return true;
    }
    return false;
  }

  function getAlchemyPartners(ingId) {
    var out = [];
    for (var i = 0; i < ALCHEMY_COMBOS.length; i++) {
      var pair = ALCHEMY_COMBOS[i].pair;
      if (pair[0] === ingId) out.push(getIngredientById(pair[1]));
      else if (pair[1] === ingId) out.push(getIngredientById(pair[0]));
    }
    return out;
  }

  function getIngredientById(id) {
    for (var i = 0; i < INGREDIENTS.length; i++) {
      if (INGREDIENTS[i].id === id) return INGREDIENTS[i];
    }
    return INGREDIENTS[0];
  }

  function getRecipeById(id) {
    for (var i = 0; i < RECIPES.length; i++) {
      if (RECIPES[i].id === id) return RECIPES[i];
    }
    return RECIPES[0];
  }

  // 实时拍铃倍率计算（规范第 4 节：0.72-0.78 且正反差值小飙至 x1.85-x2.20；>0.84 跌至 x0.65）
  function computeBellMultiplier(avgTop, avgBot, maxBake) {
    var mean = (avgTop + avgBot) * 0.5;
    var diff = Math.abs(avgTop - avgBot);
    if (mean >= 0.84 || maxBake >= 0.93) {
      return 0.65;
    }
    if (mean < 0.22) {
      return Number((0.80 + (mean / 0.22) * 0.20).toFixed(2));
    }
    var baseMult;
    if (mean >= 0.72 && mean <= 0.78) {
      var centerPeak = 1.0 - Math.abs(mean - 0.75) / 0.03;
      var evenBonus = Math.max(0, 1.0 - diff / 0.14);
      baseMult = 1.85 + 0.25 * evenBonus + 0.10 * centerPeak;
      // 单面过焦而另一面偏生时扣回倍率，保证双面匀金才享满额金带倍率
      if (diff > 0.14) {
        baseMult -= Math.min(0.65, (diff - 0.14) * 2.5);
      }
    } else if (mean < 0.72) {
      var progress = Math.max(0, Math.min(1, (mean - 0.22) / 0.50));
      var curved = progress * progress * (3 - 2 * progress);
      var evenness = Math.max(0, 1.0 - diff * 2.2);
      baseMult = 1.00 + curved * (0.62 + 0.22 * evenness);
    } else {
      // 0.78 - 0.84 过火下滑段
      var over = (mean - 0.78) / 0.06;
      baseMult = 1.80 - over * 0.95;
    }
    return Math.max(0.65, Math.min(2.20, Number(baseMult.toFixed(2))));
  }

  // 双面匀金基础分（0..420，焦糊保底 40，生团最低 20）
  function computeRoastQuality(avgTop, avgBot, maxBake, isCharred) {
    if (isCharred) return 40;
    var mean = (avgTop + avgBot) * 0.5;
    var diff = Math.abs(avgTop - avgBot);
    var prox = Math.max(0, 1 - Math.abs(mean - 0.75) * 2.1);
    var even = Math.max(0, 1 - diff * 3.0);
    // 生团阶段均匀度按已烤进度缩放，避免开局 0%/0% 误拿满额匀金分
    var cookWeight = Math.min(1, mean / 0.45);
    return Math.max(20, Math.round(20 + prox * 260 + even * 140 * cookWeight));
  }

  // 主动拍铃出炉奖励（确保在琥珀金带主动拍铃显著高于被动超时）
  function computeBellServeBonus(avgTop, avgBot, isCharred, byBell) {
    if (!byBell || isCharred) return 0;
    var mean = (avgTop + avgBot) * 0.5;
    var diff = Math.abs(avgTop - avgBot);
    if (mean >= 0.72 && mean <= 0.78 && diff <= 0.12) return 240;
    if (mean >= 0.68 && mean <= 0.80 && diff <= 0.16) return 160;
    if (mean >= 0.50 && mean <= 0.82) return 80;
    return 0;
  }

  global.MochiData = {
    TOTAL_TIME: 90,
    ACT2_START: 25,
    ACT3_START: 65,
    BAKE_STOPS: BAKE_STOPS,
    INGREDIENTS: INGREDIENTS,
    ALCHEMY_COMBOS: ALCHEMY_COMBOS,
    RECIPES: RECIPES,
    CHARRED_STAMP: CHARRED_STAMP,
    ACTS: ACTS,
    getSafeStorage: getSafeStorage,
    loadSaveData: loadSaveData,
    writeSaveData: writeSaveData,
    sampleBakeRgb: sampleBakeRgb,
    sampleBakeHex: sampleBakeHex,
    findAlchemyCombo: findAlchemyCombo,
    isAlchemyPartner: isAlchemyPartner,
    getAlchemyPartners: getAlchemyPartners,
    getIngredientById: getIngredientById,
    getRecipeById: getRecipeById,
    computeBellMultiplier: computeBellMultiplier,
    computeRoastQuality: computeRoastQuality,
    computeBellServeBonus: computeBellServeBonus
  };
})(window);

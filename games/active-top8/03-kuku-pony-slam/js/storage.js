(function (global) {
  'use strict';

  var STORAGE_KEY = 'kuku_pony_slam_r2_v4_profile';

  // Safe localStorage wrapper with automatic in-memory Map fallback (zero errors when storage denied)
  function getSafeStorage() {
    var mem = new Map();
    var nativeOk = false;
    try {
      var probeKey = '__kuku_storage_probe__';
      if (global.localStorage) {
        global.localStorage.setItem(probeKey, '1');
        global.localStorage.removeItem(probeKey);
        nativeOk = true;
      }
    } catch (_) {
      nativeOk = false;
    }

    return {
      getItem: function (key) {
        if (nativeOk) {
          try {
            return global.localStorage.getItem(key);
          } catch (_) {
            nativeOk = false;
          }
        }
        return mem.has(key) ? mem.get(key) : null;
      },
      setItem: function (key, val) {
        var str = String(val);
        mem.set(key, str);
        if (nativeOk) {
          try {
            global.localStorage.setItem(key, str);
          } catch (_) {
            nativeOk = false;
          }
        }
      },
      removeItem: function (key) {
        mem.delete(key);
        if (nativeOk) {
          try {
            global.localStorage.removeItem(key);
          } catch (_) {
            nativeOk = false;
          }
        }
      }
    };
  }

  var safeStore = getSafeStorage();

  // 6 Unlockable Pure-Visual Handcrafted Felt Colorways
  var FELT_SKINS = [
    {
      id: 'vermilion',
      name: '朱红原版',
      bodyLight: '#EE5245',
      body: '#D83A2E',
      bodyDark: '#A9231B',
      ear: '#D83A2E',
      earInner: '#F7CFA8',
      muzzle: '#FAF0DC',
      mane: '#E58D2D',
      maneMid: '#F1A63E',
      stitch: 'rgba(250, 240, 220, 0.80)',
      cheek: 'rgba(255, 198, 178, 0.54)',
      swatch: '#D83A2E',
      swatchRim: '#F1A63E',
      unlockDesc: '默认开工配发',
      checkUnlock: function () { return true; }
    },
    {
      id: 'persimmon',
      name: '柿子福马',
      bodyLight: '#F78648',
      body: '#E3662A',
      bodyDark: '#B34313',
      ear: '#E3662A',
      earInner: '#FAD4A6',
      muzzle: '#FFF3DC',
      mane: '#7C3818',
      maneMid: '#A14D24',
      stitch: 'rgba(255, 245, 225, 0.84)',
      cheek: 'rgba(255, 184, 130, 0.58)',
      swatch: '#E3662A',
      swatchRim: '#FFE0A3',
      unlockDesc: '累计砸红心翻脸 6 次解锁',
      checkUnlock: function (profile) { return profile.totalSmiles >= 6; },
      gapText: function (profile) {
        var left = Math.max(0, 6 - profile.totalSmiles);
        return left > 0 ? '再砸红心翻脸 ' + left + ' 次解锁【柿子福马】' : '';
      }
    },
    {
      id: 'celadon',
      name: '青瓷绣马',
      bodyLight: '#50AD89',
      body: '#378E6C',
      bodyDark: '#216148',
      ear: '#378E6C',
      earInner: '#BCE3CE',
      muzzle: '#F7F1E1',
      mane: '#DDA832',
      maneMid: '#F5C95A',
      stitch: 'rgba(247, 241, 225, 0.84)',
      cheek: 'rgba(245, 165, 148, 0.52)',
      swatch: '#378E6C',
      swatchRim: '#F5C95A',
      unlockDesc: '单局冲上 12 层解锁',
      checkUnlock: function (profile) { return profile.bestFloor >= 12; },
      gapText: function (profile, runFloor) {
        var left = Math.max(0, 12 - Math.max(profile.bestFloor, runFloor || 0));
        return left > 0 ? '再冲 ' + left + ' 层解锁【青瓷绣马】' : '';
      }
    },
    {
      id: 'peach',
      name: '桃粉绒马',
      bodyLight: '#F28DA4',
      body: '#DC6B86',
      bodyDark: '#AD425C',
      ear: '#DC6B86',
      earInner: '#FDD1DC',
      muzzle: '#FFF5EB',
      mane: '#C77A42',
      maneMid: '#E3975C',
      stitch: 'rgba(255, 245, 236, 0.86)',
      cheek: 'rgba(255, 190, 206, 0.60)',
      swatch: '#DC6B86',
      swatchRim: '#FFF2E6',
      unlockDesc: '单局倍率达 ×4 解锁',
      checkUnlock: function (profile) { return profile.bestComboMult >= 4; },
      gapText: function (profile) {
        return profile.bestComboMult < 4 ? '单局砸出 ×4 倍率解锁【桃粉绒马】' : '';
      }
    },
    {
      id: 'indigo',
      name: '靛蓝粗布',
      bodyLight: '#5279BA',
      body: '#365A98',
      bodyDark: '#203B6B',
      ear: '#365A98',
      earInner: '#B0C6EA',
      muzzle: '#FBF3E4',
      mane: '#D85E47',
      maneMid: '#F07C64',
      stitch: 'rgba(248, 240, 222, 0.86)',
      cheek: 'rgba(246, 162, 148, 0.54)',
      swatch: '#365A98',
      swatchRim: '#F07C64',
      unlockDesc: '单局冲上 24 层解锁',
      checkUnlock: function (profile) { return profile.bestFloor >= 24; },
      gapText: function (profile, runFloor) {
        var left = Math.max(0, 24 - Math.max(profile.bestFloor, runFloor || 0));
        return left > 0 ? '再冲 ' + left + ' 层解锁【靛蓝粗布】' : '';
      }
    },
    {
      id: 'goldbrocade',
      name: '鎏金宫锦',
      bodyLight: '#C9303C',
      body: '#A31F29',
      bodyDark: '#6E1018',
      ear: '#A31F29',
      earInner: '#F6CC7F',
      muzzle: '#FFF3D1',
      mane: '#E3A42B',
      maneMid: '#FFD46B',
      stitch: 'rgba(255, 226, 138, 0.92)',
      cheek: 'rgba(252, 162, 138, 0.56)',
      swatch: '#A31F29',
      swatchRim: '#FFD46B',
      unlockDesc: '单局 42 层或 6000 分解锁',
      checkUnlock: function (profile) { return profile.bestFloor >= 42 || profile.bestScore >= 6000; },
      gapText: function (profile, runFloor, runScore) {
        var bestF = Math.max(profile.bestFloor, runFloor || 0);
        var bestS = Math.max(profile.bestScore, runScore || 0);
        if (bestF >= 42 || bestS >= 6000) return '';
        var leftFloors = Math.max(0, 42 - bestF);
        var leftScore = Math.max(0, 6000 - bestS);
        var floorProgress = bestF / 42;
        var scoreProgress = bestS / 6000;
        if (scoreProgress > floorProgress && leftScore > 0) {
          return '距绝版【鎏金宫锦】只差 ' + leftScore + ' 分';
        }
        return '距绝版【鎏金宫锦】只差 ' + leftFloors + ' 层';
      }
    }
  ];

  // 8-Tier Factory Quality-Inspection Red Stamps
  var QUALITY_STAMPS = [
    { floor: 0, label: '待返工', sub: '嘴还反着呢' },
    { floor: 6, label: '初版萌马', sub: '刚上流水线' },
    { floor: 12, label: '车间红人', sub: '剪过红绸带' },
    { floor: 20, label: '笑裂线头', sub: '把嘴砸翻天' },
    { floor: 30, label: '金针特供', sub: '老板亲自盯' },
    { floor: 42, label: '义乌爆单', sub: '全网求返单' },
    { floor: 56, label: '绝版福马', sub: '缝反变国宝' },
    { floor: 75, label: '传世镇店', sub: '工坊老祖宗' }
  ];

  // Offline deterministic local YYYY-MM-DD key & 32-bit FNV-1a date seed + Mulberry32 PRNG
  function getLocalDateKey(dateObj) {
    var d = dateObj || new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (day < 10 ? '0' + day : String(day));
  }

  function hashDateSeed(dateKey) {
    var str = 'KUKU-DAILY-' + String(dateKey || getLocalDateKey());
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul ? Math.imul(h, 16777619) : ((h * 16777619) | 0);
    }
    h = h >>> 0;
    return h === 0 ? 0x13579bdf : h;
  }

  function createSeededRng(seed) {
    var a = (seed >>> 0) || 0x6d2b79f5;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : (((t ^ (t >>> 15)) * (t | 1)) | 0);
      t ^= t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : (((t ^ (t >>> 7)) * (t | 61)) | 0));
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createDefaultProfile() {
    return {
      bestFloor: 0,
      bestScore: 0,
      bestComboMult: 1,
      totalSmiles: 0,
      totalGames: 0,
      muted: false,
      activeSkin: 'vermilion',
      unlockedSkins: ['vermilion'],
      tutorialDone: false,
      aimGuideLearned: false,
      totalOrdersCompleted: 0,
      dailyRecord: {
        date: getLocalDateKey(),
        bestScore: 0,
        bestFloor: 0,
        runs: 0
      }
    };
  }

  function loadProfile() {
    var def = createDefaultProfile();
    try {
      var raw = safeStore.getItem(STORAGE_KEY);
      if (!raw) {
        // Gracefully migrate legacy R1 best keys if present
        var legScore = parseInt(safeStore.getItem('kuku_best_score') || '0', 10) || 0;
        var legFloor = parseInt(safeStore.getItem('kuku_best_floor') || '0', 10) || 0;
        var legMute = safeStore.getItem('kuku_muted') === '1';
        def.bestScore = Math.max(0, legScore);
        def.bestFloor = Math.max(0, legFloor);
        def.muted = legMute;
        evaluateUnlocks(def);
        return def;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      def.bestFloor = Math.max(0, Number(parsed.bestFloor) || 0);
      def.bestScore = Math.max(0, Number(parsed.bestScore) || 0);
      def.bestComboMult = Math.max(1, Number(parsed.bestComboMult) || 1);
      def.totalSmiles = Math.max(0, Number(parsed.totalSmiles) || 0);
      def.totalGames = Math.max(0, Number(parsed.totalGames) || 0);
      def.muted = Boolean(parsed.muted);
      def.tutorialDone = Boolean(parsed.tutorialDone);
      def.aimGuideLearned = Boolean(parsed.aimGuideLearned);
      def.totalOrdersCompleted = Math.max(0, Number(parsed.totalOrdersCompleted) || 0);

      var todayKey = getLocalDateKey();
      if (parsed.dailyRecord && typeof parsed.dailyRecord === 'object' && parsed.dailyRecord.date === todayKey) {
        def.dailyRecord = {
          date: todayKey,
          bestScore: Math.max(0, Number(parsed.dailyRecord.bestScore) || 0),
          bestFloor: Math.max(0, Number(parsed.dailyRecord.bestFloor) || 0),
          runs: Math.max(0, Number(parsed.dailyRecord.runs) || 0)
        };
      } else {
        def.dailyRecord = { date: todayKey, bestScore: 0, bestFloor: 0, runs: 0 };
      }

      if (Array.isArray(parsed.unlockedSkins)) {
        var validIds = {};
        for (var i = 0; i < FELT_SKINS.length; i++) validIds[FELT_SKINS[i].id] = true;
        var list = ['vermilion'];
        for (var j = 0; j < parsed.unlockedSkins.length; j++) {
          var sid = parsed.unlockedSkins[j];
          if (validIds[sid] && list.indexOf(sid) === -1) list.push(sid);
        }
        def.unlockedSkins = list;
      }
      if (typeof parsed.activeSkin === 'string' && def.unlockedSkins.indexOf(parsed.activeSkin) !== -1) {
        def.activeSkin = parsed.activeSkin;
      }
    } catch (_) {
      return def;
    }
    evaluateUnlocks(def);
    return def;
  }

  function saveProfile(profile) {
    try {
      safeStore.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (_) {
      // Graceful in-memory fallback
    }
  }

  function getSkinById(id) {
    for (var i = 0; i < FELT_SKINS.length; i++) {
      if (FELT_SKINS[i].id === id) return FELT_SKINS[i];
    }
    return FELT_SKINS[0];
  }

  function evaluateUnlocks(profile) {
    var newlyUnlocked = [];
    for (var i = 0; i < FELT_SKINS.length; i++) {
      var skin = FELT_SKINS[i];
      if (profile.unlockedSkins.indexOf(skin.id) === -1 && skin.checkUnlock(profile)) {
        profile.unlockedSkins.push(skin.id);
        newlyUnlocked.push(skin);
      }
    }
    return newlyUnlocked;
  }

  function getStampForFloor(floor) {
    var stamp = QUALITY_STAMPS[0];
    for (var i = 0; i < QUALITY_STAMPS.length; i++) {
      if (floor >= QUALITY_STAMPS[i].floor) {
        stamp = QUALITY_STAMPS[i];
      }
    }
    return stamp;
  }

  function getNextStampForFloor(floor) {
    for (var i = 0; i < QUALITY_STAMPS.length; i++) {
      if (QUALITY_STAMPS[i].floor > floor) {
        return QUALITY_STAMPS[i];
      }
    }
    return null;
  }

  function ensureTodayDailyRecord(profile) {
    var todayKey = getLocalDateKey();
    if (!profile.dailyRecord || profile.dailyRecord.date !== todayKey) {
      profile.dailyRecord = { date: todayKey, bestScore: 0, bestFloor: 0, runs: 0 };
    }
    return profile.dailyRecord;
  }

  function recordDailyRun(profile, runFloor, runScore) {
    var rec = ensureTodayDailyRecord(profile);
    var prevScore = rec.bestScore;
    var prevFloor = rec.bestFloor;
    rec.runs += 1;
    var beatDailyFloor = runFloor > prevFloor && runFloor > 0;
    var beatDailyScore = runScore > prevScore && runScore > 0;
    if (beatDailyFloor) rec.bestFloor = runFloor;
    if (beatDailyScore) rec.bestScore = runScore;
    return {
      record: rec,
      beatDailyFloor: beatDailyFloor,
      beatDailyScore: beatDailyScore
    };
  }

  // Concise 1-line Title-Screen Next-Unlock Progress Hook (closest felt colorway or red stamp)
  function getTitleProgressHook(profile) {
    var p = profile || createDefaultProfile();
    var unlocked = p.unlockedSkins || ['vermilion'];
    var nextStamp = getNextStampForFloor(p.bestFloor || 0);

    // 1. Check early 6-flip Persimmon skin vs 6F first red stamp
    if (unlocked.indexOf('persimmon') === -1) {
      var leftS = Math.max(1, 6 - (p.totalSmiles || 0));
      return {
        text: '距【柿子福马】还差 ' + leftS + ' 次翻脸',
        ratio: Math.min(0.98, Math.max(0, (p.totalSmiles || 0) / 6))
      };
    }
    if (nextStamp && nextStamp.floor <= 6) {
      var leftF0 = Math.max(1, nextStamp.floor - (p.bestFloor || 0));
      return {
        text: '距【' + nextStamp.label + '】红章还差 ' + leftF0 + ' 层',
        ratio: Math.min(0.98, Math.max(0, (p.bestFloor || 0) / nextStamp.floor))
      };
    }
    if (unlocked.indexOf('celadon') === -1) {
      var leftC = Math.max(1, 12 - (p.bestFloor || 0));
      return {
        text: '距【青瓷绣马】还差 ' + leftC + ' 层',
        ratio: Math.min(0.98, Math.max(0, (p.bestFloor || 0) / 12))
      };
    }
    if (unlocked.indexOf('peach') === -1) {
      return {
        text: '单局砸出 ×4 倍率解锁【桃粉绒马】',
        ratio: Math.min(0.95, Math.max(0, ((p.bestComboMult || 1) - 1) / 3))
      };
    }
    if (unlocked.indexOf('indigo') === -1) {
      var leftI = Math.max(1, 24 - (p.bestFloor || 0));
      return {
        text: '距【靛蓝粗布】还差 ' + leftI + ' 层',
        ratio: Math.min(0.98, Math.max(0, (p.bestFloor || 0) / 24))
      };
    }
    if (unlocked.indexOf('goldbrocade') === -1) {
      var fProg = Math.min(1, (p.bestFloor || 0) / 42);
      var sProg = Math.min(1, (p.bestScore || 0) / 6000);
      if (sProg > fProg) {
        return {
          text: '距【鎏金宫锦】还差 ' + Math.max(1, 6000 - (p.bestScore || 0)) + ' 分',
          ratio: Math.min(0.98, sProg)
        };
      }
      return {
        text: '距【鎏金宫锦】还差 ' + Math.max(1, 42 - (p.bestFloor || 0)) + ' 层',
        ratio: Math.min(0.98, fProg)
      };
    }
    if (nextStamp) {
      var leftN = Math.max(1, nextStamp.floor - (p.bestFloor || 0));
      return {
        text: '距【' + nextStamp.label + '】红章还差 ' + leftN + ' 层',
        ratio: Math.min(0.98, Math.max(0, (p.bestFloor || 0) / nextStamp.floor))
      };
    }
    return {
      text: '全花色红章已集齐 · 冲榜破纪录!',
      ratio: 1
    };
  }

  // Dynamic 1-3 Red-Gold Wax-Seal Highlight Medals for Settlement Receipt
  function buildHighlightMedals(tel, peakFloor, runScore, maxSmileChain, isDaily) {
    tel = tel || {};
    var medals = [];
    if ((tel.ribbonOrdersMatched || 0) >= 1) {
      medals.push({ id: 'order_sniper', icon: '爆', label: '爆单神裁', tier: 'gold' });
    }
    if ((tel.goldRingsPassed || 0) >= 1) {
      medals.push({ id: 'ring_master', icon: '环', label: '穿环大师', tier: 'gold' });
    }
    if ((tel.goldenNeedleHits || 0) >= 1) {
      medals.push({ id: 'needle_king', icon: '穿', label: '金针穿心王', tier: 'gold' });
    }
    if ((tel.hotNeedleHits || 0) >= 2) {
      medals.push({ id: 'hot_needle', icon: '热', label: '热针快手', tier: 'crimson' });
    }
    if ((tel.bumperHits || 0) >= 2) {
      medals.push({ id: 'bumper_ace', icon: '扣', label: '铜扣弹射王', tier: 'brass' });
    }
    if ((maxSmileChain || 0) >= 3 || (tel.frenzyCount || 0) >= 1) {
      medals.push({ id: 'smile_streak', icon: '针', label: '缝线暴走', tier: 'crimson' });
    }
    if ((tel.ordersCompleted || 0) >= 2) {
      medals.push({ id: 'order_swift', icon: '急', label: '急件神速', tier: 'crimson' });
    }
    if ((tel.pincushionBanks || 0) >= 1 || (tel.bankedTotal || 0) >= 600) {
      medals.push({ id: 'cushion_keeper', icon: '枕', label: '软枕守财', tier: 'brass' });
    }
    if ((tel.aimSquashLaunches || 0) >= 2) {
      medals.push({ id: 'aim_pro', icon: '镜', label: '慢镜拐弯王', tier: 'brass' });
    }
    if ((tel.cardboardSmashes || 0) >= 2) {
      medals.push({ id: 'box_buster', icon: '纸', label: '纸板拆迁王', tier: 'brass' });
    }
    if ((peakFloor || 0) >= 12) {
      medals.push({ id: 'ribbon_hero', icon: '绸', label: '剪彩红人', tier: 'crimson' });
    }
    if ((tel.ordersCompleted || 0) >= 1) {
      medals.push({ id: 'order_done', icon: '单', label: '急件达标', tier: 'brass' });
    }
    if ((tel.bankedCount || 0) >= 1) {
      medals.push({ id: 'safe_bank', icon: '袋', label: '稳妥落袋', tier: 'brass' });
    }
    if (isDaily && (peakFloor || 0) >= 6) {
      medals.push({ id: 'daily_challenger', icon: '今', label: '今日急单客', tier: 'gold' });
    }

    if (medals.length === 0) {
      if ((tel.totalSlams || 0) >= 1) {
        medals.push({ id: 'first_smile', icon: '萌', label: '初试翻脸', tier: 'crimson' });
      } else {
        medals.push({ id: 'fresh_start', icon: '工', label: '开工见喜', tier: 'brass' });
      }
    }
    return medals.slice(0, 3);
  }

  // Run-Telemetry-Driven Factory QC Comedy Recaps (pure artisan humor, zero crude slang)
  function buildTelemetryRecap(tel, runFloor, runScore) {
    tel = tel || {};
    if ((tel.ribbonOrdersMatched || 0) >= 2) {
      return '连中 ' + tel.ribbonOrdersMatched + ' 道红绸客单！老板娘拍案叫绝：哭笑收放自如，加急爆单全给你包了！';
    }
    if ((tel.ribbonOrdersMatched || 0) === 1) {
      return '精准控脸对上红绸急单！客人举着错版反嘴小马狂夸：越委屈越可爱，赶紧再缝一车！';
    }
    if ((tel.goldRingsPassed || 0) >= 1) {
      return '老板抽检现场凌空飞穿 ' + tel.goldRingsPassed + ' 枚金绣环！在途倍率直冲云霄，全车间起立鼓掌！';
    }
    // CRITICAL: check tel.bankedCount === 0 (NOT score === 0, since floor bonus adds score before banking!)
    if (tel.bankedCount === 0 && tel.totalSlams >= 2) {
      return '连砸 ' + tel.totalSlams + ' 下居然一次没落袋！倍率冲到 ×3 时松手轻落，稳稳存分还能补软枕！';
    }
    if ((tel.bumperHits || 0) >= 2) {
      return '空中连撞 ' + tel.bumperHits + ' 回黄铜大纽扣，叮咚弹射炸满屏金线轴，直接玩成工坊弹珠台！';
    }
    if ((tel.hotNeedleHits || 0) >= 3) {
      return '趁热针未冷连轰 ' + tel.hotNeedleHits + ' 发灼热追击，手速比电动平缝机还快三拍！';
    }
    if (tel.seesawWipeouts >= 2 || (tel.seesawWipeouts >= 1 && tel.deathCause === 'fall_seesaw')) {
      return '黄铜裁缝尺翘得比跷跷板还欢，小马空中劈叉劈出残影，质检员笑到盖歪红章！';
    }
    if (tel.silkSkids >= 2 || (tel.silkSkids >= 1 && tel.deathCause === 'fall_silk')) {
      return '珠光丝绸滑得像打了蜡！小马呲溜滑出工作台，记得空中点砸用金针一口咬停！';
    }
    if (tel.cardboardSmashes >= 3) {
      return '单局徒手砸爆 ' + tel.cardboardSmashes + ' 张瓦楞纸板！老板以为缝纫车间混进了拆迁队！';
    }
    if (tel.steamBlasts >= 2) {
      return '连吃 ' + tel.steamBlasts + ' 发黄铜蒸汽熨斗助推，反嘴小马正式封号「车间蒸汽特快」！';
    }
    if (tel.overloads >= 1) {
      return '拉弹太猛把缝线崩到原地大喘气！这手劲比义乌老师傅的脚踏缝纫机还足！';
    }
    if (tel.frenzyCount >= 2) {
      return '连开 ' + tel.frenzyCount + ' 次缝线暴走狂潮，委屈脸和开心脸切得比川剧变脸还丝滑！';
    }
    if (tel.cushionSaves >= 2) {
      return '托底软棉枕硬生生兜住你 ' + tel.cushionSaves + ' 条马命，棉絮满天飞还在往上窜！';
    }
    if (tel.goldenNeedleHits >= 2) {
      return '单局轰出 ' + tel.goldenNeedleHits + ' 发过载【金针穿心】，丝绸纸板统统钉穿，车间老师傅集体起立鼓掌！';
    }
    if (tel.ordersCompleted >= 3) {
      return '一口气盖满 ' + tel.ordersCompleted + ' 张车间加急质检单，这出货效率直接评上本月义乌模范标兵！';
    }
    if (tel.bullseyes >= 4) {
      return '精准砸中 ' + tel.bullseyes + ' 发红心正中靶眼！缝纫机压脚都没你落点准，老师傅直呼内行！';
    }
    if (tel.silkLocks >= 2) {
      return '在滑溜丝绸上连下 ' + tel.silkLocks + ' 记金针咬停，这针脚比苏绣师傅还工整！';
    }
    if (tel.aimSquashLaunches >= 3) {
      return '熟练使出 ' + tel.aimSquashLaunches + ' 次触底慢镜选向，每一发抛物线都像拿裁缝尺量过！';
    }
    if (tel.wallBoosts >= 2) {
      return '借胡桃木金丝弹边连蹬 ' + tel.wallBoosts + ' 脚冲天，反嘴小马直接变身车间飞檐走壁侠！';
    }
    if (tel.lostUnbanked >= 500) {
      return '痛失 ' + tel.lostUnbanked + ' 分在途倍率，心在滴血！下把攒到 ×3 就找黄软枕先落袋！';
    }
    if (tel.smileFlips >= 3 || runFloor >= 12) {
      var multTxt = (tel.bestComboMult || 1) % 1 === 0 ? String(tel.bestComboMult || 1) : (tel.bestComboMult || 1).toFixed(1);
      if ((tel.smileFlips || 0) >= 1) {
        return '把反嘴小马哭笑翻转了 ' + tel.smileFlips + ' 回，最高挂出 ×' + multTxt + ' 牛皮吊牌，冲红绸前记得看客单要哭还是笑！';
      }
      return '一路轻落稳扎稳打冲上 ' + runFloor + ' 层，稳如老裁缝走暗线，下把试着空中点砸冲高倍！';
    }
    if (tel.totalSlams >= 1) {
      return '红心每砸一次都会翻转哭笑脸！12 层红绸客人点名要委屈哭脸，算好次数冲过去直接爆单！';
    }
    return '客人偏偏爱买委屈错版脸！起跳后点屏砸红心翻转哭笑，按红绸客单精准出货！';
  }

  // Prioritized Next-Milestone Gap Hook motivating immediate "One More Run" (concise, zero 1-char widows!)
  function buildNextGoalHook(profile, runFloor, runScore, newlyUnlocked, beatFloorRecord, beatScoreRecord) {
    if (newlyUnlocked && newlyUnlocked.length > 0) {
      return '新解锁【' + newlyUnlocked[0].name + '】，点下方色点换装！';
    }
    if ((beatFloorRecord || beatScoreRecord) && runFloor >= 6) {
      var recPrefix = (beatFloorRecord && beatScoreRecord)
        ? '刷新双纪录！'
        : (beatFloorRecord ? ('刷新纪录 ' + runFloor + ' 层！') : '刷新最高分！');
      var nextAfterPb = getNextStampForFloor(runFloor);
      if (nextAfterPb) {
        var gapPb = nextAfterPb.floor - runFloor;
        return recPrefix + '再冲 ' + gapPb + ' 层拿【' + nextAfterPb.label + '】红章';
      }
      return recPrefix + '敢冲破 ' + (runFloor + 10) + ' 层留名荣誉墙吗？';
    }
    // Tantalizingly close to personal best floor (<= 4F)
    if (profile.bestFloor >= 6 && runFloor < profile.bestFloor && (profile.bestFloor - runFloor) <= 4) {
      return '距个人纪录只差 ' + (profile.bestFloor - runFloor) + ' 层，再来一局！';
    }
    // Tantalizingly close to personal best score (<= 600 pts)
    if (profile.bestScore >= 400 && runScore < profile.bestScore && (profile.bestScore - runScore) <= 600) {
      return '距破最高分只差 ' + (profile.bestScore - runScore) + ' 分，稳落反超！';
    }
    // Close to next red stamp (<= 5F)
    var nextStamp = getNextStampForFloor(runFloor);
    if (nextStamp && (nextStamp.floor - runFloor) <= 5) {
      return '再冲 ' + (nextStamp.floor - runFloor) + ' 层解锁【' + nextStamp.label + '】红章';
    }
    // Closest locked felt colorway unlock gap
    for (var i = 1; i < FELT_SKINS.length; i++) {
      var skin = FELT_SKINS[i];
      if (profile.unlockedSkins.indexOf(skin.id) === -1 && skin.gapText) {
        var gapStr = skin.gapText(profile, runFloor, runScore);
        if (gapStr) return gapStr;
      }
    }
    // Next 12F red ribbon or stamp
    var nextRib = Math.ceil((runFloor + 1) / 12) * 12;
    if (nextStamp && nextStamp.floor <= nextRib) {
      return '再冲 ' + (nextStamp.floor - runFloor) + ' 层夺【' + nextStamp.label + '】红章';
    }
    return '再冲 ' + (nextRib - runFloor) + ' 层剪红绸，免费挑改件！';
  }

  global.KukuStorage = {
    getSafeStorage: getSafeStorage,
    getLocalDateKey: getLocalDateKey,
    hashDateSeed: hashDateSeed,
    createSeededRng: createSeededRng,
    FELT_SKINS: FELT_SKINS,
    QUALITY_STAMPS: QUALITY_STAMPS,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    ensureTodayDailyRecord: ensureTodayDailyRecord,
    recordDailyRun: recordDailyRun,
    getSkinById: getSkinById,
    evaluateUnlocks: evaluateUnlocks,
    getStampForFloor: getStampForFloor,
    getNextStampForFloor: getNextStampForFloor,
    getTitleProgressHook: getTitleProgressHook,
    buildHighlightMedals: buildHighlightMedals,
    buildTelemetryRecap: buildTelemetryRecap,
    buildNextGoalHook: buildNextGoalHook
  };
})(window);

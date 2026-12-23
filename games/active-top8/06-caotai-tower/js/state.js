(function (global) {
  'use strict';

  const Caotai = global.Caotai || (global.Caotai = {});

  const MATERIALS = {
    STOOL: {
      id: 'STOOL',
      name: '红塑料凳',
      shortName: '红凳',
      slamHint: '压实减振 · 稳塔易洒茶',
      w: 104,
      h: 34,
      mass: 1.00,
      windFactor: 1.00,
      baseScore: 100,
    },
    BRICK: {
      id: 'BRICK',
      name: '多孔红砖',
      shortName: '红砖',
      slamHint: '重砖压秤 · 稳塔易洒茶',
      w: 96,
      h: 30,
      mass: 2.20,
      windFactor: 0.35,
      baseScore: 120,
    },
    TAPE: {
      id: 'TAPE',
      name: '封箱黄胶带',
      shortName: '胶带',
      slamHint: '胶带重拍焊稳 · 不锁倍',
      w: 88,
      h: 28,
      mass: 0.85,
      windFactor: 1.05,
      baseScore: 100,
    },
    SPRING: {
      id: 'SPRING',
      name: '复古弹簧垫',
      shortName: '弹簧',
      slamHint: '弹簧重拍校直 · 不锁倍',
      w: 92,
      h: 32,
      mass: 1.15,
      windFactor: 0.90,
      baseScore: 100,
    },
  };

  const FACADE_STYLES = [
    'BAROQUE_IVORY',
    'MIST_GALLERY',
    'CHAMPAGNE_CURTAIN',
    'TRAVERTINE_CLOUD',
  ];

  const FACADE_NAMES = {
    BAROQUE_IVORY: '象牙巴洛克阁',
    MIST_GALLERY: '雾白美术馆',
    CHAMPAGNE_CURTAIN: '香槟玻璃幕',
    TRAVERTINE_CLOUD: '云端暖玉轩',
  };

  const MILESTONES = [
    { meters: 15, text: '突破 15m · 网红样板间竣工!' },
    { meters: 30, text: '突破 30m · 天台顶奢地标!' },
    { meters: 50, text: '突破 50m · 都市云端奇迹!' },
    { meters: 80, text: '突破 80m · 平流层草台封神!' },
  ];

  const INITIAL_SEQUENCE = ['STOOL', 'BRICK', 'TAPE'];
  const BAG_TEMPLATE = [
    'STOOL', 'STOOL', 'STOOL',
    'BRICK', 'BRICK',
    'TAPE', 'TAPE',
    'SPRING',
  ];

  const CN_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

  function toFloorName(n) {
    const v = Math.max(1, Math.floor(n));
    if (v <= 10) return (CN_NUMS[v] || String(v)) + '楼';
    if (v < 20) return '十' + CN_NUMS[v - 10] + '楼';
    const tens = Math.floor(v / 10);
    const ones = v % 10;
    if (v < 100) return CN_NUMS[tens] + '十' + (ones ? CN_NUMS[ones] : '') + '楼';
    return v + '楼';
  }

  function toTierBadge(n) {
    const v = Math.max(1, Math.floor(n));
    if (v <= 10) return (CN_NUMS[v] || String(v)) + '层';
    if (v < 20) return '十' + CN_NUMS[v - 10] + '层';
    return v + '层';
  }

  // Single-point resilient browser storage wrapper (gracefully degrades to memory when blocked)
  const STORE_KEY = 'ct_atelier_records';

  function createSafeStorage() {
    const mem = new Map();
    let nativeStore = null;
    try {
      const storeRef = global.localStorage;
      if (storeRef) {
        const probeKey = '__ct_store_probe__';
        storeRef.setItem(probeKey, '1');
        storeRef.removeItem(probeKey);
        nativeStore = storeRef;
      }
    } catch (_) {
      nativeStore = null;
    }

    function readRaw(key) {
      if (nativeStore) {
        try {
          const val = nativeStore.getItem(key);
          if (val !== null && val !== undefined) return val;
        } catch (_) {}
      }
      return mem.has(key) ? mem.get(key) : null;
    }

    function writeRaw(key, val) {
      const str = String(val);
      mem.set(key, str);
      if (!nativeStore) return false;
      try {
        nativeStore.setItem(key, str);
        return true;
      } catch (_) {
        return false;
      }
    }

    return {
      loadRecord() {
        const defaults = { bestScore: 0, bestHeight: 0, muted: false, runCount: 0, hasSealedOnce: false };
        const raw = readRaw(STORE_KEY);
        if (!raw) return defaults;
        try {
          const obj = JSON.parse(raw);
          if (!obj || typeof obj !== 'object') return defaults;
          return {
            bestScore: Math.max(0, parseInt(obj.bestScore, 10) || 0),
            bestHeight: Math.max(0, parseFloat(obj.bestHeight) || 0),
            muted: !!obj.muted,
            runCount: Math.max(0, parseInt(obj.runCount, 10) || 0),
            hasSealedOnce: !!obj.hasSealedOnce,
          };
        } catch (_) {
          return defaults;
        }
      },
      saveRecord(rec) {
        try {
          return writeRaw(STORE_KEY, JSON.stringify({
            bestScore: Math.max(0, Math.round(rec.bestScore || 0)),
            bestHeight: Math.max(0, Math.round((rec.bestHeight || 0) * 10) / 10),
            muted: !!rec.muted,
            runCount: Math.max(0, Math.round(rec.runCount || 0)),
            hasSealedOnce: !!rec.hasSealedOnce,
          }));
        } catch (_) {
          return false;
        }
      },
    };
  }

  const storage = createSafeStorage();

  function getGreedMultiplier(g) {
    if (g <= 1) return 1;
    if (g <= 5) return Math.pow(2, g - 1);
    return Math.min(32, 16 + 4 * (g - 5));
  }

  function calcSealPreview(bareLayers, greedTier, allCentered, isTilted) {
    if (!bareLayers || bareLayers.length === 0) return 0;
    let sumBase = 0;
    for (let i = 0; i < bareLayers.length; i++) {
      const m = MATERIALS[bareLayers[i].type];
      sumBase += m ? m.baseScore : 100;
    }
    const mult = getGreedMultiplier(greedTier);
    const bonus = allCentered && bareLayers.length >= 3 ? 1.2 : 1.0;
    const raw = Math.round(sumBase * mult * bonus);
    return isTilted ? Math.round(raw * 0.7) : raw;
  }

  function formatYen(val) {
    const n = Math.max(0, Math.round(val || 0));
    return '¥' + n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function createBagDeck() {
    let fixedIdx = 0;
    let bag = [];

    function refillBag() {
      bag = shuffleArray(BAG_TEMPLATE.slice());
    }

    function drawRaw() {
      if (fixedIdx < INITIAL_SEQUENCE.length) {
        return INITIAL_SEQUENCE[fixedIdx++];
      }
      if (bag.length === 0) refillBag();
      return bag.shift();
    }

    let currentNext = drawRaw();

    return {
      reset() {
        fixedIdx = 0;
        bag = [];
        currentNext = drawRaw();
      },
      peek() {
        return currentNext;
      },
      // Crisis anti-deadlock protection aligned strictly with 8.5 deg panic entry
      applyCrisisProtection(absThetaDeg) {
        if (absThetaDeg < 8.5) return;
        if (currentNext === 'BRICK' || currentNext === 'SPRING') return;
        if (fixedIdx < INITIAL_SEQUENCE.length) return;
        if (bag.length === 0) refillBag();
        let idx = bag.indexOf('BRICK');
        if (idx < 0) idx = bag.indexOf('SPRING');
        if (idx >= 0) {
          const savior = bag[idx];
          bag[idx] = currentNext;
          currentNext = savior;
        }
      },
      take(absThetaDeg) {
        this.applyCrisisProtection(absThetaDeg || 0);
        const out = currentNext;
        currentNext = drawRaw();
        return out;
      },
    };
  }

  function createGameState() {
    const saved = storage.loadRecord();
    const deck = createBagDeck();

    const state = {
      phase: 'title', // 'title' | 'playing' | 'paused' | 'gameover'
      score: 0,
      bestScore: saved.bestScore,
      bestHeight: saved.bestHeight,
      isNewBest: false,
      muted: saved.muted,
      runCount: saved.runCount,
      runSerial: Math.max(1, saved.runCount),
      hasSealedOnce: !!saved.hasSealedOnce,
      tiltedSealCount: 0,

      // Push-your-luck economy
      greedTier: 0,
      slamLocked: false,
      segmentAllCentered: true,
      consecutiveCentered: 0,
      steam: 2,
      gentleDropHalf: 0,
      teaTemp: 100,
      rescueCount: 0,
      rescueCooldown: 0,
      spilledTeaCount: 0,
      highestMultiplier: 1,
      totalPiecesPlaced: 0,
      totalStoolsPlaced: 0,

      // Archives, milestones & monotonic peak height
      sealedTiers: [],
      bareLayers: [],
      collapsedSnapshot: [],
      sealedTotalH: 0,
      peakHeightMeters: 0,
      nextMilestoneIdx: 0,
      culpritLayerIndex: -1,
      runDuration: 0,

      // Failure & diagnosis context
      gameOverReason: null, // 'collapse' | 'tea_cold'
      lastActionTag: 'gentle',
      lastCollapseWindLevel: 0,

      // Deck
      deck,
      currentPieceType: 'STOOL',
      nextPieceType: 'BRICK',
    };

    function persistRecord() {
      storage.saveRecord({
        bestScore: state.bestScore,
        bestHeight: state.bestHeight,
        muted: state.muted,
        runCount: state.runCount,
        hasSealedOnce: state.hasSealedOnce,
      });
    }

    state.markFirstSealDone = function markFirstSealDone() {
      if (!this.hasSealedOnce) {
        this.hasSealedOnce = true;
        persistRecord();
      }
    };

    state.resetRun = function resetRun(countThisRun) {
      this.score = 0;
      this.isNewBest = false;
      this.greedTier = 0;
      this.slamLocked = false;
      this.segmentAllCentered = true;
      this.consecutiveCentered = 0;
      this.steam = 2;
      this.gentleDropHalf = 0;
      this.teaTemp = 100;
      this.rescueCount = 0;
      this.rescueCooldown = 0;
      this.spilledTeaCount = 0;
      this.highestMultiplier = 1;
      this.totalPiecesPlaced = 0;
      this.totalStoolsPlaced = 0;
      this.tiltedSealCount = 0;
      this.sealedTiers.length = 0;
      this.bareLayers.length = 0;
      this.collapsedSnapshot.length = 0;
      this.sealedTotalH = 0;
      this.peakHeightMeters = 0;
      this.nextMilestoneIdx = 0;
      this.culpritLayerIndex = -1;
      this.runDuration = 0;
      this.gameOverReason = null;
      this.lastActionTag = 'gentle';
      this.lastCollapseWindLevel = 0;

      if (countThisRun) {
        this.runCount += 1;
        this.runSerial = this.runCount;
        persistRecord();
      }

      this.deck.reset();
      this.currentPieceType = this.deck.take(0);
      this.nextPieceType = this.deck.peek();
    };

    state.recordPeakHeight = function recordPeakHeight(heightMeters) {
      const rounded = Math.round(Math.max(0, heightMeters || 0) * 10) / 10;
      if (rounded > this.peakHeightMeters) {
        this.peakHeightMeters = rounded;
      }
      return this.peakHeightMeters;
    };

    state.consumeMilestone = function consumeMilestone() {
      if (this.nextMilestoneIdx < MILESTONES.length) {
        const ms = MILESTONES[this.nextMilestoneIdx];
        if (this.peakHeightMeters >= ms.meters) {
          this.nextMilestoneIdx += 1;
          return ms;
        }
      }
      return null;
    };

    state.saveBestIfNeeded = function saveBestIfNeeded(heightMeters) {
      const finalPeak = this.recordPeakHeight(heightMeters !== undefined ? heightMeters : this.peakHeightMeters);
      let updated = false;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.isNewBest = true;
        updated = true;
      }
      if (finalPeak > this.bestHeight) {
        this.bestHeight = finalPeak;
        updated = true;
      }
      if (updated) {
        persistRecord();
      }
      return updated;
    };

    state.setMuted = function setMuted(val) {
      this.muted = !!val;
      persistRecord();
    };

    state.getStoolRatio = function getStoolRatio() {
      if (this.totalPiecesPlaced <= 0) return 0;
      return Math.round((this.totalStoolsPlaced / this.totalPiecesPlaced) * 100);
    };

    state.generateAccidentReport = function generateAccidentReport() {
      const F = this.sealedTiers.length;
      const bare = this.collapsedSnapshot.length > 0 ? this.collapsedSnapshot : this.bareLayers;
      const activeFloor = toFloorName(F + 1);
      const stoolPct = this.getStoolRatio();
      const mult = getGreedMultiplier(this.greedTier);

      let stamp = '特级草台';
      if (this.gameOverReason === 'tea_cold') {
        stamp = '茶凉撤资';
      } else if (this.score >= 25000 || this.peakHeightMeters >= 45 || (this.highestMultiplier >= 16 && F >= 4)) {
        stamp = '云端奇迹草台';
      } else if (this.rescueCount >= 2) {
        stamp = '极限接杯大师';
      } else if (this.highestMultiplier >= 16) {
        stamp = '刀尖贪心巨擘';
      } else if (stoolPct >= 50 && F >= 3) {
        stamp = '高含凳顶奢';
      } else if (F >= 5) {
        stamp = '高危顶奢';
      } else if (F === 0) {
        stamp = '未封顶草台';
      }

      // Pinpoint worst eccentric bare layer ("最歪功臣")
      let worst = null;
      let worstIdx = -1;
      let worstScore = -1;
      let worstAbs = 0;
      for (let i = 0; i < bare.length; i++) {
        const ax = Math.abs(bare[i].localX);
        const sc = ax + (bare[i].welded ? 0 : 8);
        if (sc > worstScore) {
          worstScore = sc;
          worstAbs = ax;
          worst = bare[i];
          worstIdx = i;
        }
      }
      this.culpritLayerIndex = worstIdx;
      const skewDist = Math.max(4, Math.round(worstAbs));

      let verdictMain = '';
      let verdictSub = '';

      if (this.gameOverReason === 'tea_cold') {
        if (F === 0) {
          verdictMain = '茶盏彻底凉透，连一楼顶奢墙纸都还没来得及贴。';
          verdictSub = '甲方等热茶等到冰镇，工地现场直接封账撤资。';
        } else if (bare.length >= 3) {
          verdictMain = '茶凉撤资，拖着' + activeFloor + bare.length + '层裸凳连夜剪彩封账。';
          verdictSub = stoolPct >= 40
            ? '外墙凡尔赛，内芯含凳量高达 ' + stoolPct + '%，已封楼层全额结清。'
            : '甲方等茶等到凉透，已封顶的 ' + F + ' 座顶奢外立面全额入账。';
        } else {
          verdictMain = '茶凉撤资，连夜给' + toFloorName(F) + '剪彩封账，见好就收。';
          verdictSub = stoolPct >= 40
            ? '外墙凡尔赛，内芯含凳量高达 ' + stoolPct + '%，已封楼层全额结清。'
            : '已封顶的 ' + F + ' 座顶奢外立面全额入账，体面收摊。';
        }
      } else {
        let mentionedSpillInMain = false;

        if (bare.length >= 4 && mult >= 8) {
          verdictMain = activeFloor + '裸叠 ' + bare.length + ' 层贪×' + mult + ' 翻车（偏心 ' + skewDist + ' 厘米），差一步按封顶。';
        } else if (this.lastActionTag === 'slam_spill') {
          mentionedSpillInMain = true;
          verdictMain = activeFloor + '稳塔硬拍把茶震洒，反手把整段草台拍翻。';
        } else if (worst && worst.type === 'STOOL' && !worst.welded) {
          verdictMain = activeFloor + '红塑料凳没粘稳（偏心 ' + skewDist + ' 厘米），整段塌方。';
        } else if (worst && worst.type === 'BRICK') {
          verdictMain = activeFloor + '多孔红砖重心压偏 ' + skewDist + ' 厘米，把下层草台直接撬翻。';
        } else if (worst && worst.type === 'TAPE' && !worst.welded) {
          verdictMain = activeFloor + '封箱黄胶带忘重拍焊死，高空横风吹散了架。';
        } else if (worst && worst.type === 'SPRING') {
          verdictMain = activeFloor + '复古弹簧垫偏心 ' + skewDist + ' 厘米，把半截草台直接弹歪。';
        } else if (this.lastCollapseWindLevel >= 2) {
          verdictMain = activeFloor + '遇 ' + this.lastCollapseWindLevel + ' 级横风失衡，大理石墙纸当场抖落露馅。';
        } else {
          verdictMain = activeFloor + '裸叠草台重心越界，主理人茶盏飞向云端。';
        }

        if (this.spilledTeaCount >= 2 && !mentionedSpillInMain) {
          verdictSub = '顺便把甲方热茶震洒了 ' + this.spilledTeaCount + ' 回，茶水费另算。';
        } else if (this.spilledTeaCount >= 2 && mentionedSpillInMain) {
          verdictSub = '茶几早已积成小池，甲方要求茶水费从尾款里单扣。';
        } else if (this.rescueCount >= 2) {
          verdictSub = '曾凌空单手接回青花茶盏 ' + this.rescueCount + ' 回，气定神闲。';
        } else if (this.rescueCount === 1) {
          verdictSub = '曾极限单手接回青花茶盏一次，奈何草台地基太过叛逆。';
        } else if (stoolPct >= 40) {
          verdictSub = '外墙凡尔赛，内芯含凳量高达 ' + stoolPct + '%，全靠胶带硬撑体面。';
        } else if (worst && worstAbs >= 12) {
          verdictSub = '最歪功臣为' + activeFloor + '第' + (worstIdx + 1) + '层，堪称力学叛徒。';
        } else if (this.spilledTeaCount === 1 && !mentionedSpillInMain) {
          verdictSub = '顺便把甲方热茶震洒过一回，主理人袖口至今未干。';
        } else {
          verdictSub = '表面云端顶奢大理石，撕开墙角全是红塑料凳。';
        }
      }

      const serialCode = 2600 + Math.max(1, this.runSerial);

      return {
        stamp,
        verdictMain,
        verdictSub,
        stoolPct,
        worstIdx,
        serial: '№' + serialCode,
      };
    };

    state.resetRun(false);
    return state;
  }

  Caotai.MATERIALS = MATERIALS;
  Caotai.FACADE_STYLES = FACADE_STYLES;
  Caotai.FACADE_NAMES = FACADE_NAMES;
  Caotai.MILESTONES = MILESTONES;
  Caotai.toTierBadge = toTierBadge;
  Caotai.toFloorName = toFloorName;
  Caotai.getGreedMultiplier = getGreedMultiplier;
  Caotai.calcSealPreview = calcSealPreview;
  Caotai.formatYen = formatYen;
  Caotai.createGameState = createGameState;
})(window);

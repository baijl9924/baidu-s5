(function (global) {
  'use strict';

  var W = 450;
  var H = 800;
  var CX = 225;
  var CY = 365;
  var VESSEL_R = 96;
  var STORAGE_KEY = 'kintsugi_mender_save_v2';

  var canvas = document.getElementById('craft-canvas');
  var ctx = canvas.getContext('2d');
  var titleSpacer = document.querySelector('.title-bowl-spacer');

  var ui = {
    hudBar: document.getElementById('hud-bar'),
    hudNight: document.getElementById('hud-night'),
    hudSteps: document.getElementById('hud-steps'),
    craftBanner: document.getElementById('craft-banner'),
    craftItemName: document.getElementById('craft-item-name'),
    craftProgressBar: document.getElementById('craft-progress-bar'),
    craftInstruction: document.getElementById('craft-instruction'),
    storyDock: document.getElementById('story-dock'),
    storySpeaker: document.getElementById('story-speaker'),
    storyMood: document.getElementById('story-mood'),
    storyLine: document.getElementById('story-line'),
    storyActions: document.getElementById('story-actions'),
    screenTitle: document.getElementById('screen-title'),
    screenShelf: document.getElementById('screen-shelf'),
    screenEnding: document.getElementById('screen-ending'),
    titleShelfNote: document.getElementById('title-shelf-note'),
    shelfSub: document.getElementById('shelf-sub'),
    shelfGrid: document.getElementById('shelf-grid'),
    tabRelics: document.getElementById('tab-relics'),
    tabEndings: document.getElementById('tab-endings'),
    endingBadge: document.getElementById('ending-badge'),
    endingTitle: document.getElementById('ending-heading'),
    endingProse: document.getElementById('ending-prose'),
    endingRelicsRow: document.getElementById('ending-relics-row'),
    btnMute: document.getElementById('btn-mute'),
    btnTitleMute: document.getElementById('btn-title-mute')
  };

  var saveData = { shelf: {}, endings: [] };
  var activeShelfTab = 'relics';

  function loadSave() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (p.shelf && typeof p.shelf === 'object') saveData.shelf = p.shelf;
          if (Array.isArray(p.endings)) saveData.endings = p.endings;
        }
      }
    } catch (e) {}
    refreshShelfNote();
  }
  function persistSave() {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData)); } catch (e) {}
  }
  function refreshShelfNote() {
    var count = Object.keys(saveData.shelf).length;
    ui.titleShelfNote.textContent = '已陈列器物：' + count + ' / 5 件 · 终章结局：' + saveData.endings.length + ' / 3';
  }

  // 缓存画布尺寸与封面青瓷碗视窗中心，杜绝每帧 getBoundingClientRect() 强制回流
  var viewMap = {
    cssW: 450,
    cssH: 800,
    left: 0,
    top: 0,
    scale: 1,
    offX: 0,
    offY: 0,
    dpr: 1,
    titleBowlY: 326
  };

  function syncCanvasMetrics() {
    var rect = canvas.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var tw = Math.max(1, Math.round(rect.width * dpr));
    var th = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    var scale = Math.min(rect.width / W, rect.height / H);
    var offX = (rect.width - W * scale) * 0.5;
    var offY = (rect.height - H * scale) * 0.5;

    viewMap.cssW = rect.width;
    viewMap.cssH = rect.height;
    viewMap.left = rect.left;
    viewMap.top = rect.top;
    viewMap.scale = scale;
    viewMap.offX = offX;
    viewMap.offY = offY;
    viewMap.dpr = dpr;

    if (titleSpacer && !ui.screenTitle.classList.contains('hidden')) {
      var sr = titleSpacer.getBoundingClientRect();
      if (sr.height > 20) {
        var centerCssY = (sr.top + sr.height * 0.5) - rect.top;
        viewMap.titleBowlY = Math.max(210, Math.min(440, (centerCssY - offY) / scale));
      }
    }
  }

  var state = {
    mode: 'title', // title | intro | dust | dust_done | jigsaw | jigsaw_done | gold | choice | epilogue | ending
    nightIdx: 0,
    warmth: 0,
    lastChoiceWander: false,
    singleReplayMode: false,
    replayReturnTo: 'title',
    finishId: 'gold',
    runFinishes: [],
    keepsakes: [],
    toneCounts: { warm: 0, serene: 0, vivid: 0 },
    realTime: 0,
    watchRewound: false,
    watchTickingAudio: false,
    watchTickAccum: 0,
    // 匠心统计（用于终章「金缮匠心题跋」）
    craftMetrics: {
      dustSteps: 0,
      goldStrokes: 0,
      goldDist: 0,
      directSnaps: 0
    },
    // 工序1：拂尘
    dustNodes: [],
    dustCleared: 0,
    lastBrushX: -999,
    lastBrushY: -999,
    lastBrushTime: 0,
    // 工序2：不规则锯齿碎瓷
    shards: [],
    dragShard: null,
    selectedShard: null,
    // 工序3：共享中心汇点 + 有机辐射裂纹节点
    hubNode: { x: CX, y: CY, filled: false },
    crackPaths: [],
    cracksTotal: 0,
    cracksFilled: 0,
    lastGoldX: -999,
    lastGoldY: -999,
    particles: [],
    pointerDown: false,
    pointerX: CX,
    pointerY: CY
  };

  function currentNight() {
    return global.KintsugiData.NIGHTS[state.nightIdx];
  }
  function currentFinish() {
    return global.KintsugiData.FINISHES[state.finishId] || global.KintsugiData.FINISHES.gold;
  }

  function fillTemplate(str) {
    var f = currentFinish();
    return String(str || '')
      .replace(/\{vein\}/g, f.veinWord)
      .replace(/\{powder\}/g, f.powderWord)
      .replace(/\{keepsakes\}/g, state.keepsakes.length ? state.keepsakes.join('、') : '四位夜客留下的谢礼');
  }

  function setStepHighlight(stepIdx) {
    var dots = ui.hudSteps.querySelectorAll('.step-dot');
    for (var i = 0; i < dots.length; i++) {
      dots[i].classList.remove('active', 'done');
      if (i < stepIdx) dots[i].classList.add('done');
      else if (i === stepIdx) dots[i].classList.add('active');
    }
  }

  function spawnSparkles(x, y, count, color) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 22 + Math.random() * 76;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        r: 1.4 + Math.random() * 2.6,
        color: color,
        life: 0.42 + Math.random() * 0.42,
        maxLife: 0.84
      });
    }
  }

  // 每夜专属防断字裂纹基准角（保证所有器物铭文完整落在下方大扇区，绝不被裂纹腰斩！）
  function getBaseAngles(count) {
    if (count === 3) {
      // -90°, +30°, +150° -> 下方扇区 +30°..+150° 完整留给「岁岁安暖」
      return [-Math.PI * 0.5, Math.PI / 6, Math.PI * 5 / 6];
    }
    if (count === 4) {
      // -135°, -45°, +45°, +135° -> 下方扇区 +45°..+135° 完整留给「雨巷四重奏」「十点十分见」
      return [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
    }
    // 5片：-90°, -18°, +54°, +126°, +198° -> 下方扇区 +54°..+126° 完整留给「画己所爱」「心暖即归处」
    return [-Math.PI * 0.5, -Math.PI * 0.1, Math.PI * 0.3, Math.PI * 0.7, Math.PI * 1.1];
  }

  // 顺时针对应各自目标象限的安全停靠槽位（彻底远离中央 r=96 光环与顶栏/对话卡）
  function getDockPositions(count) {
    if (count === 3) {
      return [
        { x: 354, y: 242 }, // 右上扇区
        { x: 225, y: 516 }, // 下方扇区（顶部顶点 466 > 光环底 461，彻底无重叠！）
        { x: 96, y: 242 }   // 左上扇区
      ];
    }
    if (count === 4) {
      return [
        { x: 96, y: 230 },  // 顺时针 TL
        { x: 354, y: 230 }, // TR
        { x: 354, y: 506 }, // BR
        { x: 96, y: 506 }   // BL
      ];
    }
    return [
      { x: 364, y: 234 }, // 右上
      { x: 358, y: 508 }, // 右下
      { x: 225, y: 516 }, // 正下（与中央光环保持清晰呼吸间距）
      { x: 92, y: 508 },  // 左下
      { x: 86, y: 234 }   // 左上
    ];
  }

  // 生成每夜专属的不规则锯齿裂纹与碎瓷
  function initNightGeometry() {
    var n = currentNight();
    var count = n.shardCount || 4;

    state.dustNodes = [];
    state.dustCleared = 0;
    state.lastBrushX = -999;
    state.lastBrushY = -999;
    state.lastBrushTime = 0;
    for (var r = 0; r < 22; r++) {
      var ang = (r / 22) * Math.PI * 2 + (r % 3) * 0.25;
      var rad = (r % 3 === 0) ? 22 : ((r % 3 === 1) ? 52 : 78);
      state.dustNodes.push({
        x: CX + Math.cos(ang) * rad,
        y: CY + Math.sin(ang) * rad,
        r: 25 + (r % 2) * 5,
        alpha: 0.92,
        cleared: false
      });
    }

    var baseAngles = getBaseAngles(count);
    var crackJags = [];
    for (var c = 0; c < count; c++) {
      var a = baseAngles[c];
      var pts = [];
      var perp = a + Math.PI * 0.5;
      for (var s = 0; s <= 6; s++) {
        var frac = s / 6;
        // 控制微曲折振幅在 5.5px 内，保持有机手感同时绝对不侵犯铭文区
        var wob = (s === 0 || s === 6) ? 0 : Math.sin(frac * Math.PI * 2 + c * 1.7 + n.id) * 5.5;
        pts.push({
          dx: Math.cos(a) * (frac * VESSEL_R) + Math.cos(perp) * wob,
          dy: Math.sin(a) * (frac * VESSEL_R) + Math.sin(perp) * wob
        });
      }
      crackJags.push(pts);
    }

    var docks = getDockPositions(count);
    state.shards = [];
    for (var i = 0; i < count; i++) {
      var nextI = (i + 1) % count;
      var a1 = baseAngles[i];
      var a2 = baseAngles[nextI];
      if (a2 <= a1) a2 += Math.PI * 2;
      var midA = (a1 + a2) * 0.5;

      var centDx = Math.cos(midA) * (VESSEL_R * 0.52);
      var centDy = Math.sin(midA) * (VESSEL_R * 0.52);

      var poly = [];
      var j1 = crackJags[i];
      for (var p1 = 0; p1 < j1.length; p1++) poly.push({ x: j1[p1].dx, y: j1[p1].dy });
      var arcSteps = 8;
      for (var as = 1; as < arcSteps; as++) {
        var aa = a1 + (as / arcSteps) * (a2 - a1);
        poly.push({ x: Math.cos(aa) * VESSEL_R, y: Math.sin(aa) * VESSEL_R });
      }
      var j2 = crackJags[nextI];
      for (var p2 = j2.length - 1; p2 >= 0; p2--) poly.push({ x: j2[p2].dx, y: j2[p2].dy });

      state.shards.push({
        id: i,
        poly: poly,
        centDx: centDx,
        centDy: centDy,
        homeCx: docks[i].x,
        homeCy: docks[i].y,
        cx: docks[i].x,
        cy: docks[i].y,
        targetCx: CX + centDx,
        targetCy: CY + centDy,
        placed: false,
        scale: 1
      });
    }

    state.dragShard = null;
    state.selectedShard = null;

    // 共享中心汇点只计一次，每条放射裂纹从 s = 1..6 开始，彻底消除圆心重复计数！
    state.hubNode = { x: CX, y: CY, filled: false };
    state.crackPaths = [];
    state.cracksTotal = 1;
    state.cracksFilled = 0;
    state.lastGoldX = -999;
    state.lastGoldY = -999;
    for (var k = 0; k < crackJags.length; k++) {
      var arr = [];
      for (var m = 1; m < crackJags[k].length; m++) {
        arr.push({
          x: CX + crackJags[k][m].dx,
          y: CY + crackJags[k][m].dy,
          filled: false
        });
        state.cracksTotal++;
      }
      state.crackPaths.push(arr);
    }
  }

  function startNight(idx) {
    state.nightIdx = idx;
    state.finishId = 'gold';
    state.watchTickingAudio = false;
    initNightGeometry();
    var n = currentNight();
    ui.hudNight.textContent = n.nightLabel;
    ui.craftItemName.textContent = n.relicName;
    ui.craftProgressBar.style.width = '0%';
    ui.hudBar.classList.remove('hidden');
    ui.craftBanner.classList.remove('hidden');
    ui.storyDock.classList.remove('hidden');
    enterIntroPhase();
  }

  function clearActionsLayout() {
    ui.storyActions.classList.remove('finish-row');
    ui.storyActions.innerHTML = '';
  }

  function enterIntroPhase() {
    state.mode = 'intro';
    setStepHighlight(0);
    var n = currentNight();
    ui.craftInstruction.textContent = '倾听夜客心事，准备接下这件待修旧物';
    ui.storySpeaker.textContent = n.guest;
    ui.storyMood.textContent = n.mood;
    ui.storyLine.textContent = fillTemplate(n.introLine);
    clearActionsLayout();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn primary';
    btn.textContent = '接过旧物 · 开始第一步【拂尘】';
    btn.addEventListener('click', enterDustPhase);
    ui.storyActions.appendChild(btn);
  }

  function enterDustPhase() {
    state.mode = 'dust';
    setStepHighlight(0);
    ui.craftProgressBar.style.width = '0%';
    ui.craftInstruction.textContent = '用手指或鼠标轻拭器物表面，拂去浮尘显露铭文';
    ui.storySpeaker.textContent = '工序一 · 拂尘辨纹';
    ui.storyMood.textContent = '进度 0%';
    ui.storyLine.textContent = '软毛竹刷沾着微凉夜露，缓缓扫开旧物表面经年的茶渍与微尘。';
    clearActionsLayout();
  }

  function enterDustDonePhase() {
    state.mode = 'dust_done';
    var n = currentNight();
    global.CraftAudio.playCompleteChord();
    spawnSparkles(CX, CY, 22, '#ffe18f');
    ui.craftProgressBar.style.width = '100%';
    ui.craftInstruction.textContent = '浮尘散尽，旧铭文已显露于器底';
    ui.storySpeaker.textContent = '铭文显现';
    ui.storyMood.textContent = n.inscription;
    ui.storyLine.textContent = n.dustRevealLine;
    clearActionsLayout();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn primary';
    btn.textContent = '记住铭文 · 进入【磁吸拼瓷】';
    btn.addEventListener('click', enterJigsawPhase);
    ui.storyActions.appendChild(btn);
  }

  function enterJigsawPhase() {
    state.mode = 'jigsaw';
    setStepHighlight(1);
    ui.craftProgressBar.style.width = '0%';
    ui.craftInstruction.textContent = '拖动（或点击）四周 ' + state.shards.length + ' 片碎瓷，磁吸拼回中央光环';
    ui.storySpeaker.textContent = '工序二 · 磁吸拼瓷';
    ui.storyMood.textContent = '已拼合 0/' + state.shards.length + ' 片';
    ui.storyLine.textContent = '沿着不规则的锯齿断口，把散落的碎片一一送回原位。';
    clearActionsLayout();
  }

  function enterJigsawDonePhase() {
    state.mode = 'jigsaw_done';
    var n = currentNight();
    ui.craftProgressBar.style.width = '100%';
    ui.craftInstruction.textContent = '碎瓷已严丝合缝，细读夜客心声后准备描漆';
    ui.storySpeaker.textContent = n.guest;
    ui.storyMood.textContent = '拼合完成';
    ui.storyLine.textContent = n.shardLines[n.shardLines.length - 1];
    clearActionsLayout();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dock-btn primary';
    btn.textContent = '严丝合缝 · 挑选漆粉【描漆入缝】';
    btn.addEventListener('click', enterGoldPhase);
    ui.storyActions.appendChild(btn);
  }

  function enterGoldPhase() {
    state.mode = 'gold';
    setStepHighlight(2);
    ui.craftProgressBar.style.width = '0%';
    ui.craftInstruction.textContent = '先选漆粉材质，再顺着发光裂纹慢慢涂抹入缝！';
    ui.storySpeaker.textContent = '工序三 · 涂漆入缝';
    ui.storyMood.textContent = '当前材质：' + currentFinish().name;
    ui.storyLine.textContent = '三种漆粉将改变器物最终纹饰与客人的感悟：鎏金温热、素银克制、朱漆明朗。';
    renderFinishButtons();
  }

  function renderFinishButtons() {
    clearActionsLayout();
    ui.storyActions.classList.add('finish-row');
    var keys = ['gold', 'silver', 'vermilion'];
    for (var i = 0; i < keys.length; i++) {
      (function (fid) {
        var f = global.KintsugiData.FINISHES[fid];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dock-btn' + (state.finishId === fid ? ' primary' : '');
        b.innerHTML = '<span class="finish-dot" style="background:' + f.color + ';box-shadow:0 0 6px ' + f.glow + ';"></span>' + f.name;
        b.addEventListener('click', function () {
          state.finishId = fid;
          global.CraftAudio.playPorcelainSnap(3);
          ui.storyMood.textContent = '当前材质：' + f.name;
          renderFinishButtons();
        });
        ui.storyActions.appendChild(b);
      })(keys[i]);
    }
  }

  function enterChoicePhase() {
    state.mode = 'choice';
    setStepHighlight(3);
    var fin = currentFinish();
    global.CraftAudio.playCompleteChord();
    spawnSparkles(CX, CY, 34, fin.color);

    var n = currentNight();
    ui.craftProgressBar.style.width = '100%';
    ui.craftInstruction.textContent = n.relicName + ' 已借【' + fin.name + '】焕然重生';
    ui.storySpeaker.textContent = '工序四 · 交还寄语';
    ui.storyMood.textContent = n.guest;
    ui.storyLine.textContent = fillTemplate(n.goldTemplate) + ' 交还旧物时，你想对' + n.guest + '说什么？';

    clearActionsLayout();
    for (var i = 0; i < n.choices.length; i++) {
      (function (idx) {
        var ch = n.choices[idx];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dock-btn equal-choice';
        btn.textContent = fillTemplate(ch.labelTemplate);
        btn.addEventListener('click', function () {
          selectHeartChoice(idx);
        });
        ui.storyActions.appendChild(btn);
      })(i);
    }
  }

  function selectHeartChoice(choiceIdx) {
    var n = currentNight();
    var ch = n.choices[choiceIdx];
    var fin = currentFinish();
    if (ch.playTick) state.watchTickingAudio = true;

    // 单夜重温隔离保护：仅更新永久陈列架材质与回信，绝不污染五夜主周目暖意与终章归宿！
    if (!state.singleReplayMode) {
      state.warmth += ch.warmth;
      state.toneCounts[fin.tone] = (state.toneCounts[fin.tone] || 0) + 1;
      if (ch.keepsake && state.nightIdx < 4) state.keepsakes.push(ch.keepsake);
      if (ch.playTick) state.watchRewound = true;
      if (state.nightIdx === 4) state.lastChoiceWander = (choiceIdx === 1);
      state.runFinishes.push({ name: n.relicName, finish: fin.name, color: fin.color });
    }

    var letterText = fillTemplate(ch.letterTemplate);
    saveData.shelf[n.id] = {
      finish: fin.name,
      color: fin.color,
      baseColor: n.baseColor,
      rimColor: n.rimColor,
      shape: n.shape,
      letter: letterText
    };
    persistSave();
    refreshShelfNote();

    state.mode = 'epilogue';
    ui.storySpeaker.textContent = n.guest;
    ui.storyMood.textContent = state.singleReplayMode ? '单夜重温完毕' : '心结已解';
    ui.storyLine.textContent = fillTemplate(ch.replyTemplate);
    clearActionsLayout();

    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'dock-btn primary';
    if (state.singleReplayMode) {
      nextBtn.textContent = '重温完毕 · 返回旧物陈列架';
      nextBtn.addEventListener('click', function () {
        global.CraftAudio.playPorcelainSnap(5);
        state.watchTickingAudio = false;
        state.singleReplayMode = false;
        if (state.replayReturnTo === 'ending') {
          state.mode = 'ending';
          ui.screenEnding.classList.remove('hidden');
        } else {
          ui.hudBar.classList.add('hidden');
          ui.craftBanner.classList.add('hidden');
          ui.storyDock.classList.add('hidden');
          state.mode = 'title';
          ui.screenTitle.classList.remove('hidden');
          syncCanvasMetrics();
        }
        openShelf('relics');
      });
    } else {
      nextBtn.textContent = state.nightIdx < 4 ? '送别夜客 · 迎下一夜雨客' : '合上旧物簿 · 查看五夜终章';
      nextBtn.addEventListener('click', function () {
        global.CraftAudio.playPorcelainSnap(5);
        if (state.nightIdx < 4) {
          startNight(state.nightIdx + 1);
        } else {
          showFinalEnding();
        }
      });
    }
    ui.storyActions.appendChild(nextBtn);
  }

  // AI「金缮匠心题跋」：依据本轮真实漆粉审美、运笔绵密度与寄语倾向生成专属结语印记
  function buildCraftInscription(endKey) {
    var w = state.toneCounts.warm || 0;
    var s = state.toneCounts.serene || 0;
    var v = state.toneCounts.vivid || 0;
    var distinct = (w > 0 ? 1 : 0) + (s > 0 ? 1 : 0) + (v > 0 ? 1 : 0);

    var paletteTitle = '三漆兼修派';
    if (distinct === 1) {
      paletteTitle = w > 0 ? '纯金守暖派' : (s > 0 ? '素银清雅派' : '朱漆明朗派');
    } else if (distinct === 3) {
      paletteTitle = '三漆兼修派';
    } else if (w >= s && w >= v) {
      paletteTitle = '温润鎏金派';
    } else if (s >= w && s >= v) {
      paletteTitle = '克制素银派';
    } else {
      paletteTitle = '热烈朱漆派';
    }

    var strokeStyle = state.craftMetrics.goldStrokes >= 35
      ? '细拂慢描、不急不躁'
      : '运笔利落、一气呵成';

    var heartNote = endKey === 'wandering_craft'
      ? '携艺行远、处处点灯'
      : (state.warmth >= 9 ? '以暖语渡人、点石成金' : '以留白惜物、静待花开');

    return '✦ 金缮匠心题跋：本轮五夜修缮呈【' + paletteTitle + '】风骨，手泽' + strokeStyle + '，处事' + heartNote + '。';
  }

  function showFinalEnding() {
    state.mode = 'ending';
    state.watchTickingAudio = false;
    var endKey = 'river_of_light';
    if (state.lastChoiceWander) endKey = 'wandering_craft';
    else if (state.warmth >= 9) endKey = 'golden_hall';

    if (saveData.endings.indexOf(endKey) === -1) {
      saveData.endings.push(endKey);
      persistSave();
      refreshShelfNote();
    }

    var dominantTone = 'warm';
    if (state.toneCounts.serene > state.toneCounts.warm && state.toneCounts.serene >= state.toneCounts.vivid) dominantTone = 'serene';
    else if (state.toneCounts.vivid > state.toneCounts.warm) dominantTone = 'vivid';
    var toneSummary = dominantTone === 'serene' ? '克制清雅的素银纹' : (dominantTone === 'vivid' ? '明朗热烈的朱漆纹' : '温热发亮的鎏金纹');
    var watchText = state.watchRewound
      ? '陈师傅的怀表再度滴答作响'
      : '陈师傅的怀表静静守在十点十分的江风里';

    var end = global.KintsugiData.ENDINGS[endKey];
    ui.endingBadge.textContent = end.badge + '（已解锁 ' + saveData.endings.length + '/3）';
    ui.endingTitle.textContent = end.title;
    ui.endingProse.textContent = end.prose
      .replace(/\{toneSummary\}/g, toneSummary)
      .replace(/\{watchEnding\}/g, watchText);

    // 渲染或更新「金缮匠心题跋」
    var stampEl = document.getElementById('ending-craft-stamp');
    if (!stampEl) {
      stampEl = document.createElement('div');
      stampEl.id = 'ending-craft-stamp';
      stampEl.className = 'ending-craft-stamp';
      ui.endingRelicsRow.parentNode.insertBefore(stampEl, ui.endingRelicsRow);
    }
    stampEl.textContent = buildCraftInscription(endKey);

    var tags = '';
    for (var i = 0; i < state.runFinishes.length; i++) {
      tags += '<span class="ending-relic-tag">' + state.runFinishes[i].name + ' · ' + state.runFinishes[i].finish + '</span>';
    }
    ui.endingRelicsRow.innerHTML = tags;
    ui.screenEnding.classList.remove('hidden');
    global.CraftAudio.playCompleteChord();
  }

  // ==================== 等比坐标逆变换 & 精准触控交互 ====================
  function toLogical(clientX, clientY) {
    var cssX = clientX - viewMap.left;
    var cssY = clientY - viewMap.top;
    return {
      x: (cssX - viewMap.offX) / viewMap.scale,
      y: (cssY - viewMap.offY) / viewMap.scale
    };
  }

  function applyDustBrush(px, py, forceStep) {
    var nowMs = performance.now();
    if (!forceStep) {
      var dist = Math.hypot(px - state.lastBrushX, py - state.lastBrushY);
      if (dist < 6 && nowMs - state.lastBrushTime < 45) return;
    }
    state.lastBrushX = px;
    state.lastBrushY = py;
    state.lastBrushTime = nowMs;

    var hitAny = false;
    for (var i = 0; i < state.dustNodes.length; i++) {
      var d = state.dustNodes[i];
      if (!d.cleared && Math.hypot(px - d.x, py - d.y) <= d.r + 22) {
        d.alpha -= 0.42;
        hitAny = true;
        if (d.alpha <= 0.14) {
          d.cleared = true;
          d.alpha = 0;
          state.dustCleared += 1;
          spawnSparkles(d.x, d.y, 4, '#f0e2c8');
        }
      }
    }
    if (hitAny) {
      state.craftMetrics.dustSteps += 1;
      global.CraftAudio.playBrushSwish();
      var pct = Math.min(100, Math.round((state.dustCleared / state.dustNodes.length) * 100));
      ui.craftProgressBar.style.width = pct + '%';
      ui.storyMood.textContent = '进度 ' + pct + '%';
      if (state.dustCleared >= Math.ceil(state.dustNodes.length * 0.82)) {
        for (var j = 0; j < state.dustNodes.length; j++) {
          state.dustNodes[j].cleared = true;
          state.dustNodes[j].alpha = 0;
        }
        state.dustCleared = state.dustNodes.length;
        enterDustDonePhase();
      }
    }
  }

  function snapShardHome(sh) {
    sh.cx = sh.targetCx;
    sh.cy = sh.targetCy;
    sh.placed = true;
    sh.scale = 1.16;
    state.craftMetrics.directSnaps += 1;
    var placedCount = 0;
    for (var i = 0; i < state.shards.length; i++) if (state.shards[i].placed) placedCount++;

    global.CraftAudio.playPorcelainSnap(placedCount - 1);
    spawnSparkles(sh.targetCx, sh.targetCy, 16, '#ffe18f');

    var n = currentNight();
    var pct = Math.round((placedCount / state.shards.length) * 100);
    ui.craftProgressBar.style.width = pct + '%';
    ui.storySpeaker.textContent = n.guest;
    ui.storyMood.textContent = '已拼合 ' + placedCount + '/' + state.shards.length + ' 片';
    ui.storyLine.textContent = n.shardLines[Math.min(n.shardLines.length - 1, placedCount - 1)];

    if (placedCount >= state.shards.length) {
      enterJigsawDonePhase();
    }
  }

  function applyGoldTrace(px, py) {
    var added = false;
    var fin = currentFinish();
    if (state.lastGoldX > -500) {
      var stepD = Math.hypot(px - state.lastGoldX, py - state.lastGoldY);
      if (stepD < 120) state.craftMetrics.goldDist += stepD;
    }
    state.lastGoldX = px;
    state.lastGoldY = py;

    if (!state.hubNode.filled && Math.hypot(px - state.hubNode.x, py - state.hubNode.y) <= 26) {
      state.hubNode.filled = true;
      state.cracksFilled += 1;
      added = true;
      spawnSparkles(state.hubNode.x, state.hubNode.y, 5, fin.color);
    }

    for (var p = 0; p < state.crackPaths.length; p++) {
      var path = state.crackPaths[p];
      for (var i = 0; i < path.length; i++) {
        var cn = path[i];
        if (!cn.filled && Math.hypot(px - cn.x, py - cn.y) <= 26) {
          cn.filled = true;
          state.cracksFilled += 1;
          added = true;
          spawnSparkles(cn.x, cn.y, 4, fin.color);
        }
      }
    }
    if (added) {
      state.craftMetrics.goldStrokes += 1;
      var ratio = state.cracksFilled / Math.max(1, state.cracksTotal);
      global.CraftAudio.playGoldTrace(ratio);
      var pct = Math.min(100, Math.round(ratio * 100));
      ui.craftProgressBar.style.width = pct + '%';
      if (state.cracksFilled >= Math.ceil(state.cracksTotal * 0.88)) {
        state.hubNode.filled = true;
        for (var q = 0; q < state.crackPaths.length; q++) {
          for (var j = 0; j < state.crackPaths[q].length; j++) state.crackPaths[q][j].filled = true;
        }
        state.cracksFilled = state.cracksTotal;
        enterChoicePhase();
      }
    }
  }

  canvas.addEventListener('pointerdown', function (e) {
    global.CraftAudio.ensure();
    syncCanvasMetrics();
    var pt = toLogical(e.clientX, e.clientY);
    state.pointerDown = true;
    state.pointerX = pt.x;
    state.pointerY = pt.y;

    if (state.mode === 'dust') {
      applyDustBrush(pt.x, pt.y, true);
    } else if (state.mode === 'jigsaw') {
      for (var i = state.shards.length - 1; i >= 0; i--) {
        var sh = state.shards[i];
        if (!sh.placed && Math.hypot(pt.x - sh.cx, pt.y - sh.cy) <= 56) {
          state.dragShard = sh;
          state.selectedShard = sh;
          sh.scale = 1.09;
          try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
          return;
        }
      }
      if (state.selectedShard && !state.selectedShard.placed && Math.hypot(pt.x - CX, pt.y - CY) <= 105) {
        snapShardHome(state.selectedShard);
        state.selectedShard = null;
      }
    } else if (state.mode === 'gold') {
      state.lastGoldX = pt.x;
      state.lastGoldY = pt.y;
      applyGoldTrace(pt.x, pt.y);
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    var pt = toLogical(e.clientX, e.clientY);
    state.pointerX = pt.x;
    state.pointerY = pt.y;
    if (!state.pointerDown) return;

    if (state.mode === 'dust') {
      applyDustBrush(pt.x, pt.y, false);
    } else if (state.mode === 'jigsaw' && state.dragShard) {
      state.dragShard.cx = pt.x;
      state.dragShard.cy = pt.y;
      if (Math.hypot(state.dragShard.cx - state.dragShard.targetCx, state.dragShard.cy - state.dragShard.targetCy) <= 46) {
        var s = state.dragShard;
        state.dragShard = null;
        state.selectedShard = null;
        snapShardHome(s);
      }
    } else if (state.mode === 'gold') {
      applyGoldTrace(pt.x, pt.y);
    }
  });

  function endPointer() {
    state.pointerDown = false;
    state.lastGoldX = -999;
    state.lastGoldY = -999;
    if (state.dragShard) {
      if (Math.hypot(state.dragShard.cx - state.dragShard.targetCx, state.dragShard.cy - state.dragShard.targetCy) <= 68) {
        snapShardHome(state.dragShard);
        state.selectedShard = null;
      }
      state.dragShard = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // 键盘无障碍与弹层焦点守卫
  global.addEventListener('keydown', function (e) {
    if (e.code === 'Escape') {
      if (!ui.screenShelf.classList.contains('hidden')) {
        ui.screenShelf.classList.add('hidden');
      }
      return;
    }

    // 弹层开启或按钮正处于焦点时，不拦截空格/回车给画布！
    var modalOpen = !ui.screenShelf.classList.contains('hidden') || !ui.screenEnding.classList.contains('hidden');
    if (modalOpen) return;
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;

    if (e.code === 'Space' || e.code === 'Enter') {
      if (state.mode === 'dust') {
        e.preventDefault();
        for (var i = 0; i < state.dustNodes.length; i++) {
          if (!state.dustNodes[i].cleared) {
            applyDustBrush(state.dustNodes[i].x, state.dustNodes[i].y, true);
            applyDustBrush(state.dustNodes[i].x, state.dustNodes[i].y, true);
            break;
          }
        }
      } else if (state.mode === 'dust_done') {
        e.preventDefault();
        enterJigsawPhase();
      } else if (state.mode === 'jigsaw') {
        e.preventDefault();
        for (var s = 0; s < state.shards.length; s++) {
          if (!state.shards[s].placed) { snapShardHome(state.shards[s]); break; }
        }
      } else if (state.mode === 'jigsaw_done') {
        e.preventDefault();
        enterGoldPhase();
      } else if (state.mode === 'gold') {
        e.preventDefault();
        var count = 0;
        if (!state.hubNode.filled) {
          applyGoldTrace(state.hubNode.x, state.hubNode.y);
          count++;
        }
        for (var p = 0; p < state.crackPaths.length && count < 3; p++) {
          for (var c = 0; c < state.crackPaths[p].length && count < 3; c++) {
            if (!state.crackPaths[p][c].filled) {
              applyGoldTrace(state.crackPaths[p][c].x, state.crackPaths[p][c].y);
              count++;
            }
          }
        }
      }
    }
  });

  // ==================== 清晰等比渲染 ====================
  function render(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.scale(viewMap.dpr, viewMap.dpr);
    ctx.translate(viewMap.offX, viewMap.offY);
    ctx.scale(viewMap.scale, viewMap.scale);

    var lampY = state.mode === 'title' ? viewMap.titleBowlY : CY;
    var lamp = ctx.createRadialGradient(CX, lampY, 16, CX, lampY, 168);
    lamp.addColorStop(0, 'rgba(255, 224, 162, 0.22)');
    lamp.addColorStop(0.65, 'rgba(231, 188, 84, 0.06)');
    lamp.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(CX, lampY, 168, 0, Math.PI * 2);
    ctx.fill();

    if (state.mode === 'title') {
      drawTitleBowlShowcase();
    } else {
      drawWorkbenchRelic(dt);
    }

    drawParticles(dt);
    ctx.restore();
  }

  function drawTitleBowlShowcase() {
    var y = viewMap.titleBowlY + Math.sin(state.realTime * 1.8) * 3.5;
    ctx.save();
    ctx.translate(CX, y);
    ctx.scale(0.8, 0.8);
    drawWholeVessel(global.KintsugiData.NIGHTS[0], 1.0, 0);
    ctx.strokeStyle = '#f3ca63';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(243, 202, 99, 0.65)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(-20, -38, -10, -94);
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(36, 12, 94, 8);
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(-16, 40, -6, 92);
    ctx.stroke();
    ctx.restore();
  }

  // 器物外部配件（紫砂壶嘴与弯柄、怀表黄铜挂环与表冠）：独立于圆盘裁切，拼瓷期显示金虚影，合拢后完整显现！
  function drawVesselExterior(night, ghostOnly) {
    if (night.shape !== 'teapot' && night.shape !== 'watch') return;
    ctx.save();
    if (ghostOnly) {
      ctx.strokeStyle = 'rgba(231, 188, 84, 0.44)';
      ctx.fillStyle = 'rgba(231, 188, 84, 0.14)';
      ctx.setLineDash([5, 4]);
    }
    if (night.shape === 'teapot') {
      if (!ghostOnly) ctx.strokeStyle = '#a44932';
      ctx.lineWidth = ghostOnly ? 3 : 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-VESSEL_R + 8, -4);
      ctx.quadraticCurveTo(-VESSEL_R - 18, -10, -VESSEL_R - 26, -20);
      ctx.stroke();

      if (!ghostOnly) ctx.strokeStyle = '#c4654a';
      ctx.lineWidth = ghostOnly ? 3 : 10;
      ctx.beginPath();
      ctx.arc(VESSEL_R + 10, 0, 22, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
    } else if (night.shape === 'watch') {
      if (!ghostOnly) ctx.strokeStyle = '#d9ab50';
      ctx.lineWidth = ghostOnly ? 2.5 : 4.5;
      ctx.beginPath();
      ctx.arc(0, -VESSEL_R - 15, 13, 0, Math.PI * 2);
      ctx.stroke();
      if (ghostOnly) {
        ctx.strokeRect(-7, -VESSEL_R - 8, 14, 10);
      } else {
        ctx.fillStyle = '#e7bc54';
        ctx.fillRect(-7, -VESSEL_R - 8, 14, 10);
      }
    }
    ctx.restore();
  }

  // inscriptionAlpha: 0..1（拂尘期随清洁度平滑显现，拼合与描金期满亮度呈现）
  function drawWholeVessel(night, alpha, inscriptionAlpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    // 柔和落影
    ctx.fillStyle = 'rgba(12, 8, 5, 0.38)';
    ctx.beginPath();
    ctx.arc(4, 10, VESSEL_R + 4, 0, Math.PI * 2);
    ctx.fill();

    // 器物主釉面
    var grad = ctx.createRadialGradient(-28, -28, 10, 0, 0, VESSEL_R + 4);
    grad.addColorStop(0, night.rimColor);
    grad.addColorStop(0.55, night.baseColor);
    grad.addColorStop(1, '#1d2423');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, VESSEL_R, 0, Math.PI * 2);
    ctx.fill();

    // 5 种器物各具匠心纹饰
    if (night.shape === 'bowl') {
      ctx.strokeStyle = 'rgba(255, 250, 238, 0.48)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, VESSEL_R - 6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(24, 52, 46, 0.16)';
      ctx.lineWidth = 1;
      for (var cr = 0; cr < 7; cr++) {
        var ca = cr * 0.9;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ca) * 32, Math.sin(ca) * 32);
        ctx.lineTo(Math.cos(ca + 0.35) * 78, Math.sin(ca + 0.35) * 78);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(42, 74, 68, 0.24)';
      ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    } else if (night.shape === 'vinyl') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
      ctx.lineWidth = 1.3;
      for (var r = 38; r <= 88; r += 7.5) {
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.arc(0, 0, VESSEL_R - 2, -0.7, -0.2); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.arc(0, 0, VESSEL_R - 2, 2.4, 2.9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ba4236';
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 232, 185, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#f5eee2';
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    } else if (night.shape === 'watch') {
      ctx.strokeStyle = '#d4a348';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, VESSEL_R - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#3a5d93';
      ctx.lineWidth = 2;
      for (var t = 0; t < 12; t++) {
        var ta = (t / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * 72, Math.sin(ta) * 72);
        ctx.lineTo(Math.cos(ta) * 82, Math.sin(ta) * 82);
        ctx.stroke();
      }
      ctx.strokeStyle = '#263954';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-32, -20); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(42, -26); ctx.stroke();
      if (state.watchTickingAudio) {
        var secAng = state.realTime * 1.4 - Math.PI * 0.5;
        ctx.strokeStyle = '#c84b36';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(secAng) * 66, Math.sin(secAng) * 66); ctx.stroke();
      }
    } else if (night.shape === 'teapot') {
      ctx.strokeStyle = 'rgba(255, 224, 190, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#8b3b27';
      ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,185,0.45)';
      ctx.beginPath(); ctx.arc(-4, -4, 4, 0, Math.PI * 2); ctx.fill();
    } else if (night.shape === 'jade') {
      ctx.strokeStyle = 'rgba(245, 255, 248, 0.58)';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(0, 0, VESSEL_R - 8, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(231, 188, 84, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#2d2119';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e7bc54';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    }

    // 真实手写/篆书铭文：严密落在无裂纹的下方整块扇区，绝不被裂纹切分！
    if (inscriptionAlpha > 0.01 && night.inscriptionShort) {
      ctx.save();
      ctx.globalAlpha = alpha * inscriptionAlpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var insY = 48;
      var fontSize = 12.5;
      var fillC = 'rgba(255, 247, 224, 0.88)';
      if (night.shape === 'vinyl') {
        insY = 56;
        fontSize = 11.5;
        fillC = 'rgba(255, 236, 194, 0.9)';
      } else if (night.shape === 'watch') {
        insY = 52;
        fontSize = 11.5;
        fillC = 'rgba(34, 56, 92, 0.84)';
      } else if (night.shape === 'teapot') {
        insY = 58;
        fontSize = 12;
        fillC = 'rgba(255, 238, 206, 0.88)';
      } else if (night.shape === 'jade') {
        insY = 70;
        fontSize = 10.5;
        fillC = 'rgba(255, 249, 228, 0.92)';
      }
      ctx.font = '700 ' + fontSize + 'px "Songti SC", "STSong", "PingFang SC", serif';
      ctx.fillStyle = fillC;
      ctx.fillText(night.inscriptionShort, 0, insY);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLacquerBead(pt, fin) {
    ctx.save();
    ctx.shadowColor = fin.glow;
    ctx.shadowBlur = 9;
    ctx.fillStyle = fin.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = fin.highlight;
    ctx.beginPath();
    ctx.arc(pt.x - 1, pt.y - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCraftToolCursor(kind, x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'brush') {
      // 软毛竹刷光标
      ctx.strokeStyle = 'rgba(255, 232, 180, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-0.55);
      ctx.fillStyle = '#d7b57c';
      ctx.fillRect(6, -3.5, 26, 7);
      ctx.fillStyle = '#f5e8cc';
      ctx.beginPath();
      ctx.ellipse(2, 0, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'lacquer') {
      // 金缮细漆笔尖光标
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.rotate(-0.6);
      ctx.fillStyle = '#3a2318';
      ctx.fillRect(7, -2.5, 26, 5);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(8, -3);
      ctx.lineTo(8, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWorkbenchRelic(dt) {
    var night = currentNight();
    var fin = currentFinish();

    if (state.mode === 'intro' || state.mode === 'dust' || state.mode === 'dust_done') {
      var insAlpha = 0;
      if (state.mode === 'dust') {
        var frac = state.dustCleared / Math.max(1, state.dustNodes.length);
        insAlpha = Math.min(1, 0.14 + frac * 0.9);
      } else if (state.mode === 'dust_done') {
        insAlpha = 1;
      }

      ctx.save();
      ctx.translate(CX, CY);
      drawVesselExterior(night, false);
      drawWholeVessel(night, 1.0, insAlpha);
      ctx.strokeStyle = 'rgba(22, 15, 11, 0.85)';
      ctx.lineWidth = 2.6;
      drawSmoothCrackPaths();
      ctx.restore();

      for (var i = 0; i < state.dustNodes.length; i++) {
        var d = state.dustNodes[i];
        if (d.cleared || d.alpha <= 0.02) continue;
        var g = ctx.createRadialGradient(d.x, d.y, 2, d.x, d.y, d.r);
        g.addColorStop(0, 'rgba(138, 120, 98, ' + (d.alpha * 0.82).toFixed(2) + ')');
        g.addColorStop(1, 'rgba(138, 120, 98, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (state.mode === 'dust' && state.pointerDown) {
        drawCraftToolCursor('brush', state.pointerX, state.pointerY, '#f5e8cc');
      }
    } else if (state.mode === 'jigsaw' || state.mode === 'jigsaw_done') {
      ctx.save();
      ctx.translate(CX, CY);
      // 紫砂壶嘴柄/怀表冠环在拼瓷期显示金虚影，合拢后完整显现！
      drawVesselExterior(night, state.mode === 'jigsaw');

      ctx.strokeStyle = 'rgba(231, 188, 84, 0.52)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, VESSEL_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 拖拽或选中某片碎瓷时，在中央光环内柔和点亮其精确目标扇区槽位！
      var activeSh = state.dragShard || state.selectedShard;
      if (state.mode === 'jigsaw' && activeSh && !activeSh.placed) {
        var glowA = 0.16 + 0.08 * Math.sin(state.realTime * 6);
        ctx.fillStyle = 'rgba(243, 202, 99, ' + glowA.toFixed(2) + ')';
        ctx.strokeStyle = 'rgba(255, 225, 143, 0.78)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(activeSh.poly[0].x, activeSh.poly[0].y);
        for (var hp = 1; hp < activeSh.poly.length; hp++) ctx.lineTo(activeSh.poly[hp].x, activeSh.poly[hp].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      // 绘制顺序：先绘已归位碎瓷，再绘停靠碎瓷，最后绘正在拖动的碎瓷（保证浮于最顶层！）
      var drawOrder = [];
      for (var s1 = 0; s1 < state.shards.length; s1++) if (state.shards[s1].placed) drawOrder.push(state.shards[s1]);
      for (var s2 = 0; s2 < state.shards.length; s2++) if (!state.shards[s2].placed && state.shards[s2] !== state.dragShard) drawOrder.push(state.shards[s2]);
      if (state.dragShard) drawOrder.push(state.dragShard);

      var springK = 1 - Math.exp(-13 * dt);
      for (var s = 0; s < drawOrder.length; s++) {
        var sh = drawOrder[s];
        sh.scale += (1 - sh.scale) * (1 - Math.exp(-12 * dt));
        // 松手未达磁吸距离时，丝滑弹回原停靠槽，绝不凌乱堆叠在画布中央！
        if (!sh.placed && sh !== state.dragShard) {
          sh.cx += (sh.homeCx - sh.cx) * springK;
          sh.cy += (sh.homeCy - sh.cy) * springK;
        }

        ctx.save();
        ctx.translate(sh.cx, sh.cy);
        ctx.scale(sh.scale, sh.scale);
        ctx.translate(-sh.centDx, -sh.centDy);

        ctx.beginPath();
        ctx.moveTo(sh.poly[0].x, sh.poly[0].y);
        for (var p = 1; p < sh.poly.length; p++) ctx.lineTo(sh.poly[p].x, sh.poly[p].y);
        ctx.closePath();
        ctx.clip();
        drawWholeVessel(night, 1.0, 1.0);
        ctx.restore();

        ctx.save();
        ctx.translate(sh.cx, sh.cy);
        ctx.scale(sh.scale, sh.scale);
        ctx.translate(-sh.centDx, -sh.centDy);
        ctx.strokeStyle = sh.placed
          ? 'rgba(24, 16, 12, 0.72)'
          : (state.selectedShard === sh ? '#ffe18f' : 'rgba(245, 238, 226, 0.85)');
        ctx.lineWidth = state.selectedShard === sh ? 3 : 1.8;
        ctx.beginPath();
        ctx.moveTo(sh.poly[0].x, sh.poly[0].y);
        for (var q = 1; q < sh.poly.length; q++) ctx.lineTo(sh.poly[q].x, sh.poly[q].y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // 工序3（有机贝塞尔描漆）& 工序4（流光竣工）
      ctx.save();
      ctx.translate(CX, CY);
      drawVesselExterior(night, false);
      drawWholeVessel(night, 1.0, 1.0);

      var pulse = 0.5 + 0.5 * Math.sin(state.realTime * 4.5);
      ctx.strokeStyle = state.mode === 'gold'
        ? 'rgba(255, 235, 185, ' + (0.28 + pulse * 0.34).toFixed(2) + ')'
        : 'rgba(22, 15, 11, 0.55)';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      drawSmoothCrackPaths();
      ctx.restore();

      // 有机流光贝塞尔漆纹（含共享中心汇点 + 单点漆珠即点即现，零“有声无色”！）
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var hubConnected = false;
      for (var k = 0; k < state.crackPaths.length; k++) {
        var fullArr = [state.hubNode].concat(state.crackPaths[k]);
        if (state.hubNode.filled && state.crackPaths[k].length > 0 && state.crackPaths[k][0].filled) {
          hubConnected = true;
        }
        var seg = [];
        for (var idx = 0; idx < fullArr.length; idx++) {
          if (fullArr[idx].filled) {
            seg.push(fullArr[idx]);
          } else {
            if (seg.length >= 2) strokeOrganicVein(seg, fin);
            else if (seg.length === 1 && seg[0] !== state.hubNode) drawLacquerBead(seg[0], fin);
            seg = [];
          }
        }
        if (seg.length >= 2) strokeOrganicVein(seg, fin);
        else if (seg.length === 1 && seg[0] !== state.hubNode) drawLacquerBead(seg[0], fin);
      }
      if (state.hubNode.filled && !hubConnected) {
        drawLacquerBead(state.hubNode, fin);
      }
      ctx.restore();

      // 描金引导微光点
      if (state.mode === 'gold') {
        if (!state.hubNode.filled) {
          ctx.fillStyle = 'rgba(255, 235, 180, ' + (0.45 + pulse * 0.45).toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(state.hubNode.x, state.hubNode.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        for (var gp = 0; gp < state.crackPaths.length; gp++) {
          var gArr = state.crackPaths[gp];
          for (var gi = 0; gi < gArr.length; gi += 2) {
            if (gArr[gi].filled) continue;
            ctx.fillStyle = 'rgba(255, 235, 180, ' + (0.35 + pulse * 0.45).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(gArr[gi].x, gArr[gi].y, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (state.pointerDown) {
          drawCraftToolCursor('lacquer', state.pointerX, state.pointerY, fin.color);
        }
      }
    }
  }

  function strokeOrganicVein(pts, fin) {
    ctx.save();
    ctx.shadowColor = fin.glow;
    ctx.shadowBlur = (state.mode === 'choice' || state.mode === 'epilogue') ? 14 : 7;
    ctx.strokeStyle = fin.color;
    ctx.lineWidth = 4.6;
    traceQuadratic(pts, false);
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = fin.highlight;
    ctx.lineWidth = 1.6;
    traceQuadratic(pts, false);
    ctx.stroke();
    ctx.restore();
  }

  function drawSmoothCrackPaths() {
    for (var k = 0; k < state.crackPaths.length; k++) {
      var full = [state.hubNode].concat(state.crackPaths[k]);
      traceQuadratic(full, true);
      ctx.stroke();
    }
  }

  function traceQuadratic(pts, relativeToCenter) {
    if (pts.length < 2) return;
    var ox = relativeToCenter ? -CX : 0;
    var oy = relativeToCenter ? -CY : 0;
    ctx.beginPath();
    ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
    for (var i = 1; i < pts.length - 1; i++) {
      var mx = (pts[i].x + pts[i + 1].x) * 0.5 + ox;
      var my = (pts[i].y + pts[i + 1].y) * 0.5 + oy;
      ctx.quadraticCurveTo(pts[i].x + ox, pts[i].y + oy, mx, my);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last.x + ox, last.y + oy);
  }

  function drawParticles(dt) {
    for (var i = state.particles.length - 1; i >= 0; i--) {
      var p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) { state.particles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ==================== 旧物陈列架 & 终章结局双页签 ====================
  function drawMiniRelicCanvas(cvs, night, veinColor) {
    var mctx = cvs.getContext('2d');
    mctx.clearRect(0, 0, 44, 44);
    mctx.save();
    mctx.translate(22, 22);
    var grad = mctx.createRadialGradient(-6, -6, 2, 0, 0, 18);
    grad.addColorStop(0, night.rimColor);
    grad.addColorStop(0.6, night.baseColor);
    grad.addColorStop(1, '#1d2423');
    mctx.fillStyle = grad;
    mctx.beginPath();
    mctx.arc(0, 0, 17, 0, Math.PI * 2);
    mctx.fill();

    if (night.shape === 'vinyl') {
      mctx.fillStyle = '#ba4236';
      mctx.beginPath(); mctx.arc(0, 0, 6, 0, Math.PI * 2); mctx.fill();
    } else if (night.shape === 'jade') {
      mctx.fillStyle = '#2d2119';
      mctx.beginPath(); mctx.arc(0, 0, 5, 0, Math.PI * 2); mctx.fill();
    }

    // 描绘玩家亲选的漆纹配色
    var angles = getBaseAngles(night.shardCount || 4);
    mctx.strokeStyle = veinColor || '#f3ca63';
    mctx.lineWidth = 1.8;
    mctx.lineCap = 'round';
    for (var i = 0; i < angles.length; i++) {
      mctx.beginPath();
      mctx.moveTo(0, 0);
      mctx.lineTo(Math.cos(angles[i]) * 16.5, Math.sin(angles[i]) * 16.5);
      mctx.stroke();
    }
    mctx.restore();
  }

  function renderShelfTab() {
    ui.tabRelics.classList.toggle('active', activeShelfTab === 'relics');
    ui.tabRelics.setAttribute('aria-selected', activeShelfTab === 'relics' ? 'true' : 'false');
    ui.tabEndings.classList.toggle('active', activeShelfTab === 'endings');
    ui.tabEndings.setAttribute('aria-selected', activeShelfTab === 'endings' ? 'true' : 'false');

    ui.shelfGrid.innerHTML = '';

    if (activeShelfTab === 'relics') {
      ui.shelfSub.textContent = '每一道漆纹，都是裂痕重新生长出的光。点击已修旧物可随时重温该夜。';
      var nights = global.KintsugiData.NIGHTS;
      for (var i = 0; i < nights.length; i++) {
        (function (n) {
          var rec = saveData.shelf[n.id];
          var item = document.createElement('div');
          item.className = 'shelf-item' + (rec ? ' done' : '');

          if (rec) {
            var mini = document.createElement('canvas');
            mini.width = 44;
            mini.height = 44;
            mini.className = 'shelf-thumb';
            mini.style.borderColor = rec.color || '#e7bc54';
            drawMiniRelicCanvas(mini, n, rec.color);
            item.appendChild(mini);
          } else {
            var ph = document.createElement('div');
            ph.className = 'shelf-thumb';
            ph.style.background = 'rgba(255,255,255,0.06)';
            ph.style.color = 'rgba(255,255,255,0.35)';
            ph.textContent = '？';
            item.appendChild(ph);
          }

          var info = document.createElement('div');
          var title = document.createElement('strong');
          title.textContent = n.relicName + (rec ? ' · 【' + rec.finish + '】' : ' · 待修补');
          var desc = document.createElement('p');
          desc.textContent = rec ? rec.letter : '推门迎客后，亲手完成拂尘、拼瓷与描漆即可陈列于此。';
          info.appendChild(title);
          info.appendChild(desc);

          if (rec) {
            var replayBtn = document.createElement('button');
            replayBtn.type = 'button';
            replayBtn.className = 'shelf-replay-btn';
            replayBtn.textContent = '重温此夜';
            replayBtn.addEventListener('click', function () {
              global.CraftAudio.ensure();
              state.singleReplayMode = true;
              state.replayReturnTo = !ui.screenEnding.classList.contains('hidden') ? 'ending' : 'title';
              ui.screenShelf.classList.add('hidden');
              ui.screenTitle.classList.add('hidden');
              ui.screenEnding.classList.add('hidden');
              startNight(n.id);
            });
            info.appendChild(replayBtn);
          }

          item.appendChild(info);
          ui.shelfGrid.appendChild(item);
        })(nights[i]);
      }
    } else {
      ui.shelfSub.textContent = '五夜共设三种终章归宿，你的每一次暖语抉择与终章去留都将改写尾声。';
      var order = ['golden_hall', 'river_of_light', 'wandering_craft'];
      for (var e = 0; e < order.length; e++) {
        var key = order[e];
        var end = global.KintsugiData.ENDINGS[key];
        var unlocked = saveData.endings.indexOf(key) !== -1;
        var card = document.createElement('div');
        card.className = 'shelf-item' + (unlocked ? ' done' : '');

        var icon = document.createElement('div');
        icon.className = 'shelf-thumb';
        icon.style.background = unlocked ? 'rgba(231, 188, 84, 0.22)' : 'rgba(255,255,255,0.06)';
        icon.style.color = unlocked ? '#ffe18f' : 'rgba(255,255,255,0.35)';
        icon.textContent = unlocked ? '✦' : '锁';
        card.appendChild(icon);

        var body = document.createElement('div');
        var h = document.createElement('strong');
        h.textContent = unlocked ? (end.title + ' · ' + end.badge) : ('未解锁终章 · ' + end.badge);
        var p = document.createElement('p');
        p.textContent = unlocked
          ? end.prose.replace(/\{toneSummary\}/g, '专属漆纹').replace(/\{watchEnding\}/g, '老怀表留下了属于它的时光')
          : ('解锁线索：' + end.hint);
        body.appendChild(h);
        body.appendChild(p);
        card.appendChild(body);
        ui.shelfGrid.appendChild(card);
      }
    }
  }

  function openShelf(defaultTab) {
    activeShelfTab = defaultTab === 'endings' ? 'endings' : 'relics';
    renderShelfTab();
    ui.screenShelf.classList.remove('hidden');
  }

  function updateMuteUI() {
    var m = global.CraftAudio.muted;
    ui.btnMute.textContent = m ? '静' : '音';
    ui.btnTitleMute.textContent = m ? '音效：关' : '音效：开';
  }
  function toggleMute() {
    global.CraftAudio.setMuted(!global.CraftAudio.muted);
    if (!global.CraftAudio.muted) global.CraftAudio.ensure();
    updateMuteUI();
  }

  function startNewShop() {
    global.CraftAudio.ensure();
    state.singleReplayMode = false;
    state.replayReturnTo = 'title';
    state.warmth = 0;
    state.lastChoiceWander = false;
    state.watchRewound = false;
    state.watchTickingAudio = false;
    state.runFinishes = [];
    state.keepsakes = [];
    state.toneCounts = { warm: 0, serene: 0, vivid: 0 };
    state.craftMetrics = { dustSteps: 0, goldStrokes: 0, goldDist: 0, directSnaps: 0 };
    ui.screenTitle.classList.add('hidden');
    ui.screenEnding.classList.add('hidden');
    startNight(0);
  }

  document.getElementById('btn-start-shop').addEventListener('click', startNewShop);
  document.getElementById('btn-restart-shop').addEventListener('click', startNewShop);
  document.getElementById('btn-shelf').addEventListener('click', function () { openShelf('relics'); });
  document.getElementById('btn-title-shelf').addEventListener('click', function () { openShelf('relics'); });
  document.getElementById('btn-end-shelf').addEventListener('click', function () { openShelf('relics'); });
  ui.tabRelics.addEventListener('click', function () { activeShelfTab = 'relics'; renderShelfTab(); });
  ui.tabEndings.addEventListener('click', function () { activeShelfTab = 'endings'; renderShelfTab(); });
  document.getElementById('btn-close-shelf').addEventListener('click', function () {
    ui.screenShelf.classList.add('hidden');
  });
  document.getElementById('btn-end-title').addEventListener('click', function () {
    ui.screenEnding.classList.add('hidden');
    ui.hudBar.classList.add('hidden');
    ui.craftBanner.classList.add('hidden');
    ui.storyDock.classList.add('hidden');
    state.mode = 'title';
    ui.screenTitle.classList.remove('hidden');
    syncCanvasMetrics();
  });
  ui.btnMute.addEventListener('click', toggleMute);
  ui.btnTitleMute.addEventListener('click', toggleMute);

  global.addEventListener('resize', syncCanvasMetrics);
  if (typeof global.ResizeObserver === 'function') {
    var ro = new global.ResizeObserver(function () { syncCanvasMetrics(); });
    ro.observe(canvas);
  }

  var lastTime = performance.now();
  var rafId = 0;
  var bgSuspended = false;

  function stopLoop() {
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function startLoop() {
    if (!rafId && !bgSuspended && !document.hidden) {
      lastTime = performance.now();
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function loop(now) {
    rafId = 0;
    if (bgSuspended || document.hidden) return;
    var dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    state.realTime += dt;
    if (state.watchTickingAudio) {
      state.watchTickAccum += dt;
      if (state.watchTickAccum >= 1.0) {
        state.watchTickAccum = 0;
        global.CraftAudio.playWatchTick();
      }
    }
    render(dt);
    if (!bgSuspended && !document.hidden) {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  function onBgPause() {
    bgSuspended = true;
    stopLoop();
  }
  function onFgResume() {
    if (document.hidden) return;
    bgSuspended = false;
    startLoop();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) onBgPause();
    else onFgResume();
  });
  global.addEventListener('pagehide', onBgPause);
  global.addEventListener('blur', onBgPause);
  global.addEventListener('pageshow', onFgResume);
  global.addEventListener('focus', onFgResume);

  loadSave();
  updateMuteUI();
  syncCanvasMetrics();
  startLoop();
})(window);

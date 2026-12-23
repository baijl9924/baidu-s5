(function (global) {
  'use strict';

  var Data = global.MochiData;
  var Audio = global.MochiAudio;
  var Renderer = global.MochiRenderer;
  var Baker = global.MochiBaker;

  // DOM 句柄缓存（初始化一次性读取，主循环零回流）
  var dom = {
    stage: document.getElementById('stage'),
    canvas: document.getElementById('game-canvas'),
    hudActDot: document.getElementById('hud-act-dot'),
    hudActName: document.getElementById('hud-act-name'),
    hudTimer: document.getElementById('hud-timer'),
    chipTop: document.getElementById('chip-top'),
    chipBot: document.getElementById('chip-bot'),
    swatchTop: document.getElementById('swatch-top'),
    swatchBot: document.getElementById('swatch-bot'),
    barTop: document.getElementById('bar-top'),
    barBot: document.getElementById('bar-bot'),
    pctTop: document.getElementById('pct-top'),
    pctBot: document.getElementById('pct-bot'),
    hudScore: document.getElementById('hud-score'),
    btnMute: document.getElementById('btn-mute'),
    btnPause: document.getElementById('btn-pause'),
    overlayTitle: document.getElementById('overlay-title'),
    btnStart: document.getElementById('btn-start'),
    btnOpenDex: document.getElementById('btn-open-dex'),
    titleDexCount: document.getElementById('title-dex-count'),
    overlayPause: document.getElementById('overlay-pause'),
    btnResume: document.getElementById('btn-resume'),
    btnPauseRestart: document.getElementById('btn-pause-restart'),
    overlayResult: document.getElementById('overlay-result'),
    resultDishCanvas: document.getElementById('result-dish-canvas'),
    resGrade: document.getElementById('res-grade'),
    resRecipeName: document.getElementById('res-recipe-name'),
    resRecipeTag: document.getElementById('res-recipe-tag'),
    resScore: document.getElementById('res-score'),
    resMult: document.getElementById('res-mult'),
    teleGolden: document.getElementById('tele-golden'),
    teleAlchemy: document.getElementById('tele-alchemy'),
    teleStretch: document.getElementById('tele-stretch'),
    teleBond: document.getElementById('tele-bond'),
    resFormula: document.getElementById('res-formula'),
    resComment: document.getElementById('res-comment'),
    resDexCount: document.getElementById('res-dex-count'),
    resNextGoal: document.getElementById('res-next-goal'),
    btnResultDex: document.getElementById('btn-result-dex'),
    btnRestart: document.getElementById('btn-restart'),
    overlayDex: document.getElementById('overlay-dex'),
    dexGrid: document.getElementById('dex-grid'),
    dexFoot: document.getElementById('dex-foot'),
    btnCloseDex: document.getElementById('btn-close-dex')
  };

  var ctx = dom.canvas.getContext('2d', { alpha: false });
  var physics = new global.MochiPhysics();
  var saveData = Data.loadSaveData();

  // 舞台尺寸缓存（仅在 init/resize 更新）
  var stageRect = { left: 0, top: 0, width: 390, height: 844, dpr: 1 };
  var layout = Renderer.computeLayout(390, 844);

  // 全局游戏状态（第三幕采用单一 usedEndgameChoice 互斥锁）
  var state = {
    mode: 'title',
    elapsedSec: 0,
    titleSec: 0,
    actIndex: 0,
    score: 0,
    scoreBreakdown: { alchemy: 0, stretch: 0, bond: 0 },
    bondEarned: 0,
    comboFlips: 0,
    flipCooldown: 0,
    milestone3Awarded: false,
    milestone5Awarded: false,
    lastFanSootheAt: -10,
    lastPokeAt: -10,
    lastCooldownTipAt: -10,
    lastKneadScoreAt: -10,
    lastKneadTipAt: -10,
    usedEndgameChoice: null, // null | 'nori' | 'kinako'
    kinakoFlashTimer: 0,
    act3BannerTimer: 0,
    goldFlameTimer: 0,
    sealGuideTimer: 0,
    sealGuidePhase: 0, // 0=inactive, 1=drag-to-bubble, 2=pull-to-seal
    sealGuideShown: false,
    selectedIngredient: null,
    physics: physics,
    dragIngredient: null,
    dexReturnMode: 'title'
  };

  // 单指指针手势状态（强制 pointerId 隔离）
  var pointer = {
    activeId: null,
    kind: null,
    phase: 'pending', // 'pending' | 'slide' | 'knead' | 'stretch' | 'cold_resist'
    isTouch: false,
    downTime: 0,
    startX: 0,
    startY: 0,
    startLocalX: 0,
    startLocalY: 0,
    lastX: 0,
    lastY: 0,
    lastStepDx: 0,
    lastStepDy: 0,
    dirChanges: 0,
    pathLen: 0,
    kneadAcc: 0,
    startDistLocal: 0,
    snapGraceTimer: 0,
    ingId: null,
    hoverTimer: 0,
    teaseReady: false
  };

  var keysDown = {};
  var rafId = 0;
  var lastFrameMs = 0;
  var hudSyncAcc = 0;
  var lastTimerDisplay = -1;
  var lastActDisplay = -1;
  var lastScoreDisplay = -1;
  var lastSwatchTop = '';
  var lastSwatchBot = '';
  var lastPctTop = -1;
  var lastPctBot = -1;

  // 统一记分入口：局内 HUD 分 = 封馅炼金 + 蓬松拉丝 + 亲密安抚，杜绝结算对不上账
  function addScore(bucket, pts) {
    var v = Math.round(pts || 0);
    if (v <= 0) return 0;
    if (Object.prototype.hasOwnProperty.call(state.scoreBreakdown, bucket)) {
      state.scoreBreakdown[bucket] += v;
    }
    state.score = state.scoreBreakdown.alchemy + state.scoreBreakdown.stretch + state.scoreBreakdown.bond;
    return v;
  }

  // 零 GC 复用坐标转换缓冲区
  var _tmpStagePt = { x: 0, y: 0 };
  var _tmpLocalPt = { x: 0, y: 0 };
  var _tmpOutStagePt = { x: 0, y: 0 };

  // 移除 Math.max(320, ...) 硬下限钳制，确保任何超矮/超窄屏绝对 1:1 零形变
  function resizeStage() {
    var rect = dom.stage.getBoundingClientRect();
    var cssW = Math.max(1, rect.width || global.innerWidth || 390);
    var cssH = Math.max(1, rect.height || global.innerHeight || 844);
    var dpr = Math.min(global.devicePixelRatio || 1, 2);

    var devW = Math.max(1, Math.round(cssW * dpr));
    var devH = Math.max(1, Math.round(cssH * dpr));

    stageRect.left = rect.left || 0;
    stageRect.top = rect.top || 0;
    stageRect.width = cssW;
    stageRect.height = cssH;
    stageRect.dpr = dpr;

    dom.canvas.width = devW;
    dom.canvas.height = devH;
    ctx.setTransform(devW / cssW, 0, 0, devH / cssH, 0, 0);

    layout = Renderer.computeLayout(cssW, cssH);
    Baker.bakeForViewport(cssW, cssH, devW, devH, dpr, layout.grillX, layout.grillY, layout.grillR);
  }

  function clientToStage(clientX, clientY) {
    _tmpStagePt.x = clientX - stageRect.left;
    _tmpStagePt.y = clientY - stageRect.top;
    return _tmpStagePt;
  }

  function stageToGrillLocal(sx, sy) {
    _tmpLocalPt.x = (sx - layout.grillX) / layout.scale;
    _tmpLocalPt.y = (sy - layout.grillY) / layout.scale;
    return _tmpLocalPt;
  }

  function grillLocalToStage(lx, ly) {
    _tmpOutStagePt.x = layout.grillX + lx * layout.scale;
    _tmpOutStagePt.y = layout.grillY + ly * layout.scale;
    return _tmpOutStagePt;
  }

  function updateDexCountsUI() {
    var count = 0;
    for (var i = 0; i < Data.RECIPES.length; i++) {
      if (saveData.unlocked[Data.RECIPES[i].id]) count++;
    }
    if (dom.titleDexCount) dom.titleDexCount.textContent = String(count);
    if (dom.resDexCount) dom.resDexCount.textContent = String(count);
  }

  function renderDexGrid() {
    if (!dom.dexGrid) return;
    dom.dexGrid.innerHTML = '';
    var unlockedNum = 0;
    for (var i = 0; i < Data.RECIPES.length; i++) {
      var rec = Data.RECIPES[i];
      var unlocked = !!saveData.unlocked[rec.id];
      if (unlocked) unlockedNum++;
      var card = document.createElement('div');
      card.className = 'dex-item' + (unlocked ? ' is-unlocked' : '');
      var top = document.createElement('div');
      top.className = 'dex-item-top';
      var dot = document.createElement('span');
      dot.className = 'dex-dot';
      dot.style.background = unlocked ? rec.color : '#CBBBA4';
      var name = document.createElement('span');
      name.className = 'dex-name';
      name.textContent = unlocked ? rec.name : (rec.type === 'alchemy' ? '??? 隐藏双馅炼金' : '??? 未解锁手作');
      top.appendChild(dot);
      top.appendChild(name);
      var hint = document.createElement('div');
      hint.className = 'dex-hint';
      hint.textContent = rec.hint;
      card.appendChild(top);
      card.appendChild(hint);
      dom.dexGrid.appendChild(card);
    }
    if (dom.dexFoot) {
      var coalNote = saveData.charredCount > 0 ? (' · 已收集喜剧印章「焦糖小煤球」×' + saveData.charredCount) : '';
      dom.dexFoot.textContent = '已解锁 ' + unlockedNum + '/10 款手作图鉴' + coalNote;
    }
  }

  function syncHud(force) {
    var rem = Math.max(0, Math.ceil(Data.TOTAL_TIME - state.elapsedSec));
    if (force || rem !== lastTimerDisplay) {
      lastTimerDisplay = rem;
      dom.hudTimer.textContent = rem + 's';
    }
    if (force || state.actIndex !== lastActDisplay) {
      lastActDisplay = state.actIndex;
      var act = Data.ACTS[state.actIndex] || Data.ACTS[0];
      dom.hudActName.textContent = act.name;
      dom.hudActDot.style.background = act.dotColor;
    }
    var scoreInt = Math.round(state.score);
    if (force || scoreInt !== lastScoreDisplay) {
      lastScoreDisplay = scoreInt;
      dom.hudScore.textContent = String(scoreInt);
    }
    var swTop = Data.sampleBakeHex(physics.avgBakeTop);
    if (force || swTop !== lastSwatchTop) {
      lastSwatchTop = swTop;
      dom.swatchTop.style.background = swTop;
      if (dom.barTop) dom.barTop.style.background = physics.avgBakeTop >= 0.84 ? '#5D3022' : (physics.avgBakeTop >= 0.72 && physics.avgBakeTop <= 0.78 ? '#E8A01E' : swTop);
    }
    var swBot = Data.sampleBakeHex(physics.avgBakeBot);
    if (force || swBot !== lastSwatchBot) {
      lastSwatchBot = swBot;
      dom.swatchBot.style.background = swBot;
      if (dom.barBot) dom.barBot.style.background = physics.avgBakeBot >= 0.84 ? '#5D3022' : (physics.avgBakeBot >= 0.72 && physics.avgBakeBot <= 0.78 ? '#E8A01E' : swBot);
    }
    var pTop = Math.max(0, Math.min(100, Math.round(physics.avgBakeTop * 100)));
    if (force || pTop !== lastPctTop) {
      lastPctTop = pTop;
      if (dom.pctTop) dom.pctTop.textContent = pTop + '%';
      if (dom.barTop) dom.barTop.style.width = pTop + '%';
      if (dom.chipTop) {
        dom.chipTop.classList.toggle('is-golden', pTop >= 72 && pTop <= 78);
        dom.chipTop.classList.toggle('is-hot', pTop >= 80);
      }
    }
    var pBot = Math.max(0, Math.min(100, Math.round(physics.avgBakeBot * 100)));
    if (force || pBot !== lastPctBot) {
      lastPctBot = pBot;
      if (dom.pctBot) dom.pctBot.textContent = pBot + '%';
      if (dom.barBot) dom.barBot.style.width = pBot + '%';
      if (dom.chipBot) {
        dom.chipBot.classList.toggle('is-golden', pBot >= 72 && pBot <= 78);
        dom.chipBot.classList.toggle('is-hot', pBot >= 80);
      }
    }
  }

  function showOnlyOverlay(target) {
    dom.overlayTitle.classList.toggle('is-hidden', target !== 'title');
    dom.overlayPause.classList.toggle('is-hidden', target !== 'pause');
    dom.overlayResult.classList.toggle('is-hidden', target !== 'result');
    dom.overlayDex.classList.toggle('is-hidden', target !== 'dex');
  }

  function resetPointerState() {
    if (pointer.phase === 'stretch') {
      physics.stretchActive = false;
      Audio.stopStretchSound();
    }
    pointer.activeId = null;
    pointer.kind = null;
    pointer.phase = 'pending';
    pointer.lastStepDx = 0;
    pointer.lastStepDy = 0;
    pointer.dirChanges = 0;
    pointer.pathLen = 0;
    pointer.kneadAcc = 0;
    pointer.snapGraceTimer = 0;
    pointer.ingId = null;
    pointer.hoverTimer = 0;
    pointer.teaseReady = false;
    state.dragIngredient = null;
    physics.craveTimer = 0;
  }

  function startNewRound() {
    Audio.unlock();
    resetPointerState();
    keysDown = {};

    physics.reset();
    Renderer.clearEffects();

    state.mode = 'playing';
    state.elapsedSec = 0;
    state.actIndex = 0;
    state.score = 0;
    state.scoreBreakdown.alchemy = 0;
    state.scoreBreakdown.stretch = 0;
    state.scoreBreakdown.bond = 0;
    state.bondEarned = 0;
    state.comboFlips = 0;
    state.flipCooldown = 0;
    state.milestone3Awarded = false;
    state.milestone5Awarded = false;
    state.lastFanSootheAt = -10;
    state.lastPokeAt = -10;
    state.lastCooldownTipAt = -10;
    state.lastKneadScoreAt = -10;
    state.lastKneadTipAt = -10;
    state.usedEndgameChoice = null;
    state.kinakoFlashTimer = 0;
    state.act3BannerTimer = 0;
    state.goldFlameTimer = 0;
    state.sealGuideTimer = 0;
    state.sealGuidePhase = 0;
    state.sealGuideShown = false;
    state.selectedIngredient = null;
    state.dragIngredient = null;

    Audio.resetForNewRound();
    Audio.startMusic();
    Audio.setGameContext(0, physics.firePower, physics.sealed);

    showOnlyOverlay(null);
    syncHud(true);
    ensureRafRunning();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    resetPointerState();
    state.mode = 'paused';
    Audio.pauseForMenu();
    showOnlyOverlay('pause');
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    Audio.unlock();
    state.mode = 'playing';
    showOnlyOverlay(null);
    lastFrameMs = 0;
    Audio.resumeFromMenu();
    ensureRafRunning();
  }

  function handleSealedFillings(newlySealed) {
    if (!newlySealed || newlySealed.length === 0) return;
    state.sealGuideTimer = 0;
    state.sealGuidePhase = 0;
    var stagePos = grillLocalToStage(physics.cx, physics.cy - 28);
    var triggeredCombo = null;
    var foundCombo = Data.findAlchemyCombo(physics.sealed);
    if (foundCombo && (!physics.alchemyCombo || physics.alchemyCombo.id !== foundCombo.id)) {
      physics.alchemyCombo = foundCombo;
      triggeredCombo = foundCombo;
    }

    if (triggeredCombo) {
      addScore('alchemy', triggeredCombo.bonusScore);
      Audio.playAlchemyChord(true);
      Audio.playVoice('cheer');
      physics.setMood('cheer', 1.45);
      Renderer.spawnSparkleBurst(stagePos.x, stagePos.y, 18, triggeredCombo.color);
      Renderer.spawnFloater('炼金合炼 · ' + triggeredCombo.name + ' +' + triggeredCombo.bonusScore, stagePos.x, stagePos.y - 16, '#B83B2A');

      // 烟火旋风团（红豆黑糖 + 芥末）：立即升级本次翻面为真双段连续空翻 + 二段全周匀焦 +0.08！
      if (triggeredCombo.id === 'spark_cyclone') {
        physics.upgradeToDualStageCyclone();
        Renderer.spawnSteamBurst(stagePos.x, stagePos.y + 10, 14);
      }
    } else {
      var ing = Data.getIngredientById(newlySealed[0]);
      addScore('alchemy', 140);
      Audio.playAlchemyChord(false);
      Audio.playVoice('cheer');
      physics.setMood('cheer', 1.25);
      Renderer.spawnSparkleBurst(stagePos.x, stagePos.y, 12, ing.color);
      Renderer.spawnFloater('封馅流心 · ' + ing.name + ' +140', stagePos.x, stagePos.y - 12, '#8A4812');

      if (ing.id === 'wasabi') {
        for (var w = 0; w < physics.N; w++) {
          if (physics.bakeFront[w] < 0.76) physics.bakeFront[w] = Math.min(0.76, physics.bakeFront[w] + 0.06);
          if (physics.bakeBack[w] < 0.76) physics.bakeBack[w] = Math.min(0.76, physics.bakeBack[w] + 0.06);
        }
        Renderer.spawnSteamBurst(stagePos.x, stagePos.y + 18, 12);
        Renderer.spawnFloater('芥末火箭匀焦！', stagePos.x, stagePos.y - 34, '#4B7C1B');
      }
    }
    Audio.setGameContext(state.actIndex, physics.firePower, physics.sealed);
  }

  // 键鼠/触屏统一翻面结算：1.15s 冷却 + 真实烤制进度门槛（>= 3.2% 底面增焦才计翻面分与连击），彻底堵死 F 键白嫖刷分
  function executeFlip(isGold, isRocket, isCheeseLong) {
    var hasLocked = physics.hasLockedBubble();
    if (!hasLocked && state.flipCooldown > 0) {
      Audio.playSquish(0.24);
      if (state.elapsedSec - state.lastCooldownTipAt > 0.9) {
        state.lastCooldownTipAt = state.elapsedSec;
        var cp = grillLocalToStage(physics.cx, physics.cy - 26);
        Renderer.spawnFloater('烤一会再翻 · 底面受热上色才计分', cp.x, cp.y, '#8B5020');
      }
      return false;
    }

    var bakeGain = physics.bakeSinceFlip;
    var hasCookProgress = bakeGain >= 0.032;
    var scoredGold = !!(isGold && hasCookProgress);
    var rocketBoost = isRocket || physics.hasFilling('wasabi');
    var res = physics.triggerFlip(scoredGold, rocketBoost, false);
    if (!res || !res.ok) return false;

    state.flipCooldown = 1.15;
    var stagePos = grillLocalToStage(physics.cx, physics.cy - 20);
    Audio.playFlipWhoosh(scoredGold || rocketBoost || isCheeseLong || hasLocked);

    var sealedNow = !!(res.newlySealed && res.newlySealed.length > 0);
    if (hasCookProgress) {
      var jadeDouble = (physics.alchemyCombo && physics.alchemyCombo.id === 'jade_pull') ? 2 : 1;
      if (isGold) {
        state.comboFlips += 1;
        Renderer.comboPop = 1.0;
        var pts = (72 + Math.min(3, state.comboFlips) * 12) * jadeDouble;
        addScore('stretch', pts);
        Renderer.spawnSparkleBurst(stagePos.x, stagePos.y, 10);
        Renderer.spawnFloater((jadeDouble > 1 ? '翡翠连翻 ×2 +' : '黄金甩翻 +') + pts, stagePos.x, stagePos.y - 14, '#B96523');
        Audio.playVoice('cheer');
        physics.setMood('cheer', 0.9);

        // 金丝连翻 ×3 / ×5 真实里程碑正反馈（每炉各限触发 1 次，防止故意断连刷里程碑）
        if (state.comboFlips === 3 && !state.milestone3Awarded) {
          state.milestone3Awarded = true;
          addScore('stretch', 60);
          var mBub = physics.spawnMilestoneBubble();
          if (mBub) {
            var mbPos = grillLocalToStage(mBub.wx, mBub.wy);
            Renderer.spawnSparkleBurst(mbPos.x, mbPos.y, 10, '#FFE47A');
          }
          Renderer.spawnFloater('金丝×3里程碑！金泡浮出 +60', stagePos.x, stagePos.y - 38, '#A65210');
        } else if (state.comboFlips === 5 && !state.milestone5Awarded) {
          state.milestone5Awarded = true;
          addScore('stretch', 120);
          state.goldFlameTimer = 2.6;
          Audio.playAlchemyChord(true);
          Renderer.spawnSparkleBurst(layout.grillX, layout.grillY, 20, '#FFE47A');
          Renderer.spawnFloater('金丝×5炉火喝彩！全炉金焰 +120', stagePos.x, stagePos.y - 38, '#B83B2A');
        }
      } else {
        // 鼠标/触屏轻甩翻面同样对齐高额烤制得分，拉平键鼠差距
        var quickPts = 72 * jadeDouble;
        addScore('stretch', quickPts);
        Renderer.spawnSparkleBurst(stagePos.x, stagePos.y, 6);
        Renderer.spawnFloater('匀烤翻面 +' + quickPts, stagePos.x, stagePos.y - 12, '#8F4D12');
        Audio.playVoice('giggle');
      }

      // 芝士超长丝（>= 2.0R）松手翻面专属爆发分与金芒
      if (isCheeseLong) {
        addScore('stretch', 35);
        Renderer.spawnSparkleBurst(stagePos.x, stagePos.y - 6, 14, '#FFE47A');
        Renderer.spawnFloater('超长芝士金丝 +35', stagePos.x, stagePos.y - 32, '#B96523');
      }
    } else if (!sealedNow) {
      Renderer.spawnFloater('底面未烤上色 · 稍候再翻更有分', stagePos.x, stagePos.y - 10, '#7A5434');
    }

    if (sealedNow) {
      handleSealedFillings(res.newlySealed);
    }
    syncHud(true);
    return true;
  }

  function triggerFanAction() {
    if (state.mode !== 'playing') return;
    var res = physics.applyFan();
    Renderer.fanSwing = 1.0;
    Audio.playFanWhoosh(true);
    var p = grillLocalToStage(physics.cx, physics.cy);
    Renderer.spawnSteamBurst(p.x, p.y, res.soothedBubbles > 0 ? 8 : 6);
    var fanBonus = 0;
    if ((res.wasHot || res.soothedBubbles > 0) && state.elapsedSec - state.lastFanSootheAt >= 2.0 && state.bondEarned < 180) {
      state.lastFanSootheAt = state.elapsedSec;
      fanBonus = Math.min(8, 180 - state.bondEarned);
      state.bondEarned += fanBonus;
      addScore('bond', fanBonus);
    }
    var fanMsg = res.soothedBubbles > 0
      ? ('拍扇降温 · 护泡稳火' + (fanBonus > 0 ? ' +' + fanBonus : '！'))
      : ('拍扇降温 · 炭火转柔' + (fanBonus > 0 ? ' +' + fanBonus : '！'));
    Renderer.spawnFloater(
      fanMsg,
      layout.fan.x + 14,
      layout.fan.y - layout.fan.r - 12,
      '#2B6E8C',
      true
    );
    Audio.setGameContext(state.actIndex, physics.firePower, physics.sealed);
  }

  // 第三幕真正「单局二选一」互斥收口（含点已锁钮清晰反馈 + 豆粉救火前后倍率跃升比对）
  function triggerFinisher(kind) {
    if (state.mode !== 'playing' || state.elapsedSec < Data.ACT3_START) return;
    var p = grillLocalToStage(physics.cx, physics.cy);
    if (state.usedEndgameChoice !== null) {
      Audio.playSquish(0.24);
      var msg = state.usedEndgameChoice === kind
        ? '本炉收口已生效！快拍黄铜铃出炉'
        : ('本炉二选一已定：' + (state.usedEndgameChoice === 'nori' ? '海苔锁焦' : '黄豆粉雨'));
      Renderer.spawnFloater(msg, p.x, p.y - 36, '#7A5434');
      return;
    }

    if (kind === 'nori') {
      state.usedEndgameChoice = 'nori';
      physics.applyNoriBib();
      Audio.playFinisher('nori');
      Audio.playVoice('cheer');
      addScore('alchemy', 90);
      Renderer.spawnSparkleBurst(p.x, p.y, 12, '#62B070');
      Renderer.spawnSparkleBurst(layout.bell.x, layout.bell.y, 8, '#62B070');
      Renderer.spawnFloater('海苔围兜已系 · 5秒锁焦稳倍率 +90', p.x, p.y - 42, '#245834');
    } else if (kind === 'kinako') {
      state.usedEndgameChoice = 'kinako';
      var multBefore = Data.computeBellMultiplier(physics.avgBakeTop, physics.avgBakeBot, physics.maxBake);
      var rescued = physics.applyKinakoRescue();
      var multAfter = Data.computeBellMultiplier(physics.avgBakeTop, physics.avgBakeBot, physics.maxBake);
      state.kinakoFlashTimer = 2.4;
      Renderer.bellBounce = 1.0;
      Audio.playFinisher('kinako');
      Audio.playVoice('cheer');
      addScore('alchemy', 90 + rescued * 4);
      Renderer.spawnKinakoRain(p.x, p.y, physics.R0 * layout.scale);
      Renderer.spawnSparkleBurst(layout.bell.x, layout.bell.y, 16, '#FFE47A');
      var kText = rescued > 0
        ? (multAfter > multBefore + 0.01
          ? ('豆粉救火！倍率 ×' + multBefore.toFixed(2) + ' 跃升 ×' + multAfter.toFixed(2))
          : ('豆粉救火回拉 76% · 稳住 ×' + multAfter.toFixed(2)))
        : '香甜黄豆粉雨 +90';
      Renderer.spawnFloater(kText, p.x, p.y - 42, '#9A6318');
      syncHud(true);
    }
  }

  function lockBubbleWithFeedback(bub, ing, teaseReady) {
    var bPos = physics.getBubbleWorldPos(bub);
    var sp = grillLocalToStage(bPos.x, bPos.y);
    Audio.playLockChime(ing.noteHz);
    Audio.playVoice('cheer');
    Renderer.spawnSparkleBurst(sp.x, sp.y, 12, ing.color);
    var teaseBonus = teaseReady ? 35 : 0;
    if (teaseBonus > 0) {
      addScore('bond', teaseBonus);
      physics.teaseBonusCount += 1;
    }
    if (physics.sealed.length === 0) {
      state.sealGuideShown = true;
      state.sealGuidePhase = 2;
      state.sealGuideTimer = 4.2;
    }
    var lockMsg = teaseBonus > 0
      ? ('馋嘴锁泡 +' + teaseBonus + '！点泡或翻面封馅')
      : (layout.showKeyHints ? '锁泡成功！点泡 / 上拉 / F 封馅' : '锁泡成功！点锁泡或上拉翻面封馅');
    Renderer.spawnFloater(lockMsg, sp.x, sp.y - 24, '#B83B2A');
  }

  function triggerQuickIngredient(index) {
    if (state.mode !== 'playing') return;
    var ing = Data.INGREDIENTS[index];
    if (!ing) return;
    Audio.unlock();
    var openBub = physics.findBestOpenBubble();
    if (openBub) {
      if (physics.hasFilling(ing.id)) {
        var dupPos = grillLocalToStage(physics.cx, physics.cy - 28);
        Audio.playSquish(0.32);
        Renderer.spawnFloater('已封过' + ing.name + '！换配对馅料可触发炼金', dupPos.x, dupPos.y, '#8A4812');
        return;
      }
      var bPos = physics.getBubbleWorldPos(openBub);
      var locked = physics.tryLockBubbleWithIngredient(bPos.x, bPos.y, ing.id);
      if (locked) {
        state.selectedIngredient = null;
        lockBubbleWithFeedback(locked, ing, false);
        return;
      }
    }
    var cp = grillLocalToStage(physics.cx, physics.cy);
    if (physics.surfaceSprinkled.indexOf(ing.id) === -1) {
      physics.surfaceSprinkled.push(ing.id);
      addScore('alchemy', 35);
      Audio.playSquish(0.7);
      Audio.playVoice('crave');
      physics.setMood('cheer', 0.8);
      Renderer.spawnSparkleBurst(cp.x, cp.y, 6, ing.color);
      Renderer.spawnFloater('轻撒' + ing.name + ' +35（等鼓泡投馅可封流心）', cp.x, cp.y - 34, '#7E4A16');
    } else {
      Audio.playSquish(0.35);
      Renderer.spawnFloater('表层已有' + ing.name + ' · 等鼓泡冒出再投馅封心', cp.x, cp.y - 34, '#7A5434');
    }
  }

  // 直觉化百分制复玩点拨（杜绝原始小数与 375x667 孤字换行，单馅精准点名可配对食材）
  function buildReplayTip(isCharred, mult, meanBake, diffBake, alchemyPts, bondPts) {
    if (isCharred) {
      return '炭火过旺啦！下炉烤到 72%–78% 琥珀金带拍铃，或第三幕撒豆粉抢救。';
    }
    if (meanBake < 0.56) {
      return '本炉偏嫩，双面烤到 72%–78% 琥珀金带拍铃，倍率最高飙升两倍多！';
    }
    if (diffBake > 0.14) {
      return '正反火候差偏大，多用拎边拉丝勤翻面，双面匀金分还能大涨一截！';
    }
    if (physics.sealed.length === 0) {
      return '试试把馅料拖入（或点选点入）鼓泡并翻面封馅，封入双馅可解锁隐藏炼金！';
    }
    if (!physics.alchemyCombo && physics.sealed.length > 0) {
      var firstId = physics.sealed[physics.sealed.length - 1];
      var firstIng = Data.getIngredientById(firstId);
      var partners = Data.getAlchemyPartners(firstId);
      var pNames = [];
      for (var i = 0; i < partners.length; i++) pNames.push(partners[i].name);
      return '已封' + firstIng.name + '！下炉再封入【' + pNames.join(' / ') + '】即可合炼隐藏双馅！';
    }
    if (physics.goldenFlips < 2) {
      return '拎边拉到黄金拉丝带再松手可叠金丝连翻，芝士拉出超长丝再加 35 分！';
    }
    if (bondPts < 70) {
      return '多来回揉抚糯叽，或把馅料悬停嘴边逗馋，亲密安抚与风味分更亮眼！';
    }
    return mult >= 1.85
      ? '火候与炼金手艺俱佳！快翻手账点亮剩下的隐藏双馅秘方吧！'
      : '四维发挥很均衡！下炉卡准 75% 黄金极值拍铃，冲击更高 S+ 评级！';
  }

  // 下一炉紧凑推荐解锁目标
  function buildNextGoal() {
    if (!physics.alchemyCombo && physics.sealed.length > 0) {
      var sid = physics.sealed[physics.sealed.length - 1];
      for (var c = 0; c < Data.ALCHEMY_COMBOS.length; c++) {
        var combo = Data.ALCHEMY_COMBOS[c];
        if (!saveData.unlocked[combo.id] && combo.pair.indexOf(sid) !== -1) {
          var otherId = combo.pair[0] === sid ? combo.pair[1] : combo.pair[0];
          var aName = Data.getIngredientById(sid).name;
          var bName = Data.getIngredientById(otherId).name;
          return '下一炉推荐：封入【' + aName + ' + ' + bName + '】解锁「' + combo.name + '」';
        }
      }
    }
    for (var i = 0; i < Data.RECIPES.length; i++) {
      var rec = Data.RECIPES[i];
      if (!saveData.unlocked[rec.id]) {
        return '下一炉推荐：解锁「' + rec.name + '」（' + rec.hint.replace('隐藏炼金：', '') + '）';
      }
    }
    return '10/10 全图鉴达成！冲击 75% 黄金极值 + 金丝×5 刷新最高分';
  }

  function finishRound(byBell) {
    if (state.mode !== 'playing') return;
    resetPointerState();
    Renderer.clearEffects();
    state.mode = 'result';
    Renderer.bellBounce = 1.0;
    Audio.playBrassBell();
    Audio.stopMusic();

    var avgTop = physics.avgBakeTop;
    var avgBot = physics.avgBakeBot;
    var meanBake = (avgTop + avgBot) * 0.5;
    var diffBake = Math.abs(avgTop - avgBot);
    var rawMult = Data.computeBellMultiplier(avgTop, avgBot, physics.maxBake);
    var isCharred = meanBake >= 0.84 || physics.maxBake >= 0.93;
    // 主动拍铃享受完整金带倍率 + 出炉加分；被动超时倍率封顶 ×1.35 且无出炉奖，杜绝挂机胜过拍铃
    var mult = byBell ? rawMult : Math.min(rawMult, 1.35);
    var bellServeBonus = Data.computeBellServeBonus(avgTop, avgBot, isCharred, byBell);

    var roastQuality = Data.computeRoastQuality(avgTop, avgBot, physics.maxBake, isCharred);
    var goldenQuality = roastQuality + bellServeBonus;
    var alchemyPts = Math.round(state.scoreBreakdown.alchemy);
    var stretchPts = Math.round(state.scoreBreakdown.stretch);
    var bondPts = Math.round(state.scoreBreakdown.bond);

    // 严格公开透明对账：四维分项之和 × 最终倍率 === 总分（精确到个位，零隐藏项）
    var subtotal = goldenQuality + alchemyPts + stretchPts + bondPts;
    var finalScore = Math.round(subtotal * mult);

    var isRaw = meanBake < 0.50 || Math.min(avgTop, avgBot) < 0.38;
    var inGoldZone = !isCharred && meanBake >= 0.68 && meanBake <= 0.80 && diffBake <= 0.14;
    var inPrimeGold = !isCharred && meanBake >= 0.72 && meanBake <= 0.78 && diffBake <= 0.12;

    var grade = 'C';
    if (isCharred) {
      grade = finalScore >= 950 ? 'B' : 'C';
    } else if (isRaw) {
      // 未烤熟团子绝不给 A/S 评级，防止生团刷分混进高评
      grade = finalScore >= 650 ? 'B' : 'C';
    } else if (inPrimeGold && byBell && physics.sealed.length >= 2 && finalScore >= 1900) {
      grade = 'S+';
    } else if (inGoldZone && physics.sealed.length >= 1 && finalScore >= 1350) {
      grade = 'S';
    } else if (meanBake >= 0.54 && meanBake <= 0.82 && finalScore >= 820) {
      grade = 'A';
    } else if (finalScore >= 420) {
      grade = 'B';
    }

    var unlockedId = 'classic_gold';
    if (physics.alchemyCombo) {
      unlockedId = physics.alchemyCombo.id;
    } else if (physics.sealed.length > 0) {
      unlockedId = physics.sealed[physics.sealed.length - 1];
    }

    var recObj = Data.getRecipeById(unlockedId);
    var isNewUnlock = false;
    if (!isCharred) {
      if (!saveData.unlocked[unlockedId]) {
        saveData.unlocked[unlockedId] = true;
        isNewUnlock = true;
      }
    } else {
      saveData.charredCount = (saveData.charredCount || 0) + 1;
    }
    saveData.plays = (saveData.plays || 0) + 1;
    if (finalScore > saveData.bestScore) saveData.bestScore = finalScore;
    Data.writeSaveData(saveData);
    updateDexCountsUI();

    dom.resGrade.textContent = grade;
    dom.resRecipeName.textContent = isCharred ? Data.CHARRED_STAMP.name : recObj.name;
    dom.resRecipeTag.textContent = isCharred
      ? Data.CHARRED_STAMP.tag
      : (isNewUnlock ? '新解锁手作图鉴！' : (physics.alchemyCombo ? physics.alchemyCombo.tag : '和果子屋匠心出炉'));
    dom.resScore.textContent = String(finalScore);
    dom.resMult.textContent = '×' + mult.toFixed(2);
    dom.teleGolden.textContent = String(goldenQuality);
    dom.teleAlchemy.textContent = String(alchemyPts);
    dom.teleStretch.textContent = String(stretchPts);
    dom.teleBond.textContent = String(bondPts);
    if (dom.resFormula) {
      var extraNote = bellServeBonus > 0
        ? ('（含拍铃出炉 +' + bellServeBonus + '）')
        : (!byBell && rawMult > 1.35 ? '（超时封顶 ×1.35 · 主动拍铃更高）' : (!byBell ? '（超时自动出炉 · 拍铃享出炉加分）' : ''));
      dom.resFormula.textContent = '四维合计 ' + subtotal + ' × ' + mult.toFixed(2) + ' = ' + finalScore + extraNote;
    }

    var tip = buildReplayTip(isCharred, mult, meanBake, diffBake, alchemyPts, bondPts);
    if (isCharred) {
      dom.resComment.textContent = '糯叽卷起耳朵冒出小黑烟！' + tip;
    } else if (byBell && mult >= 1.85) {
      dom.resComment.textContent = '绝妙拍铃落入 72–78% 琥珀金带！' + tip;
    } else if (!byBell) {
      dom.resComment.textContent = '时间到自动出炉啦！下炉烤进 72–78% 琥珀金带主动拍铃得分更高。' + tip;
    } else {
      dom.resComment.textContent = tip;
    }
    if (dom.resNextGoal) {
      dom.resNextGoal.textContent = buildNextGoal();
    }

    if (isCharred) Audio.playVoice('charred');
    else if (meanBake < 0.38) Audio.playVoice('giggle');
    else Audio.playVoice('cheer');

    Renderer.renderResultDish(dom.resultDishCanvas, physics, isCharred, Baker);
    showOnlyOverlay('result');
  }

  // ===================== 指针输入（单指零误触 + 动态外缘拎边 + 冷硬抗阻） =====================
  function pointInCircle(px, py, cx, cy, r) {
    var dx = px - cx;
    var dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  }

  function pointInRect(px, py, rect) {
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
  }

  function onPointerDown(e) {
    Audio.unlock();
    var pt = clientToStage(e.clientX, e.clientY);

    // 首屏轻戳露出的打盹糯叽：立即睁眼嘟嘴晃耳软弹互动（不启动倒计时）
    if (state.mode === 'title') {
      var tLocal = stageToGrillLocal(pt.x, pt.y);
      if (Math.hypot(tLocal.x - physics.cx, tLocal.y - physics.cy) <= physics.R0 * 1.25) {
        physics.pokeAt(tLocal.x, tLocal.y, 10, 'puff');
        Audio.playSquish(0.5);
        Audio.playVoice('puff');
      }
      return;
    }

    if (state.mode !== 'playing') return;
    if (pointer.activeId !== null) return;

    // 1. 黄铜出炉铃
    if (pointInCircle(pt.x, pt.y, layout.bell.x, layout.bell.y, layout.bell.r + 14)) {
      finishRound(true);
      return;
    }

    // 2. 竹骨纸扇
    if (pointInCircle(pt.x, pt.y, layout.fan.x, layout.fan.y, layout.fan.r + 12)) {
      triggerFanAction();
      return;
    }

    // 3. 第三幕海苔/豆粉严格二选一木签（已锁状态点击也给清晰提示反馈）
    if (state.elapsedSec >= Data.ACT3_START) {
      if (pointInRect(pt.x, pt.y, layout.finisherNori)) {
        triggerFinisher('nori');
        return;
      }
      if (pointInRect(pt.x, pt.y, layout.finisherKinako)) {
        triggerFinisher('kinako');
        return;
      }
    }

    // 4. 5 只粗陶配料碟（支持拖拽入泡 OR 轻点选中再点鼓泡）
    for (var i = 0; i < layout.dishes.length; i++) {
      var d = layout.dishes[i];
      if (pointInCircle(pt.x, pt.y, d.x, d.y, d.r + 12)) {
        pointer.activeId = e.pointerId;
        pointer.kind = 'ingredient';
        pointer.isTouch = e.pointerType === 'touch';
        pointer.downTime = performance.now();
        pointer.startX = pt.x;
        pointer.startY = pt.y;
        pointer.lastX = pt.x;
        pointer.lastY = pt.y;
        pointer.pathLen = 0;
        pointer.ingId = d.id;
        pointer.hoverTimer = 0;
        pointer.teaseReady = false;
        state.dragIngredient = {
          ingId: d.id,
          x: pt.x,
          y: pt.y,
          isTouch: pointer.isTouch,
          hoverTimer: 0,
          snapBubble: null
        };
        try { dom.canvas.setPointerCapture(e.pointerId); } catch (err) {}
        Audio.playSquish(0.35);
        return;
      }
    }

    // 5. 烤网与糯叽本体手势
    var local = stageToGrillLocal(pt.x, pt.y);
    var distMochi = Math.hypot(local.x - physics.cx, local.y - physics.cy);
    var distGrill = Math.hypot(local.x, local.y);
    if (distGrill <= physics.grillRadius * 1.25 || distMochi <= physics.R0 * 1.35) {
      pointer.activeId = e.pointerId;
      pointer.kind = 'mochi';
      pointer.phase = 'pending';
      pointer.isTouch = e.pointerType === 'touch';
      pointer.downTime = performance.now();
      pointer.startX = pt.x;
      pointer.startY = pt.y;
      pointer.startLocalX = local.x;
      pointer.startLocalY = local.y;
      pointer.lastX = pt.x;
      pointer.lastY = pt.y;
      pointer.lastStepDx = 0;
      pointer.lastStepDy = 0;
      pointer.dirChanges = 0;
      pointer.pathLen = 0;
      pointer.snapGraceTimer = 0;
      pointer.startDistLocal = distMochi;
      if (distMochi <= physics.R0 * 1.25 && physics.mood === 'sleepy') {
        physics.blinkDur = 0;
        physics.setMood('giggle', 0.9);
      }
      try { dom.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
  }

  function onPointerMove(e) {
    if (state.mode !== 'playing') return;
    var pt = clientToStage(e.clientX, e.clientY);

    var lookLocal = stageToGrillLocal(pt.x, pt.y);
    var ldx = lookLocal.x - physics.cx;
    var ldy = lookLocal.y - physics.cy;
    var lLen = Math.hypot(ldx, ldy) || 1;
    physics.targetLookX = Math.max(-1, Math.min(1, ldx / Math.max(40, lLen)));
    physics.targetLookY = Math.max(-1, Math.min(1, ldy / Math.max(40, lLen)));

    if (pointer.activeId !== e.pointerId) return;

    if (pointer.kind === 'ingredient' && state.dragIngredient) {
      pointer.pathLen += Math.hypot(pt.x - pointer.lastX, pt.y - pointer.lastY);
      pointer.lastX = pt.x;
      pointer.lastY = pt.y;
      state.dragIngredient.x = pt.x;
      state.dragIngredient.y = pt.y;
      var dragY = pt.y - (pointer.isTouch ? 34 : 8);
      var dragLocal = stageToGrillLocal(pt.x, dragY);
      state.dragIngredient.snapBubble = physics.findSnapBubble(dragLocal.x, dragLocal.y);
      return;
    }

    if (pointer.kind !== 'mochi' || physics.flipActive) return;

    var stepDx = pt.x - pointer.lastX;
    var stepDy = pt.y - pointer.lastY;
    var stepDist = Math.hypot(stepDx, stepDy);
    if (stepDist >= 2.2) {
      if (pointer.lastStepDx !== 0 || pointer.lastStepDy !== 0) {
        if (stepDx * pointer.lastStepDx + stepDy * pointer.lastStepDy < -2.5) {
          pointer.dirChanges += 1;
        }
      }
      pointer.lastStepDx = stepDx;
      pointer.lastStepDy = stepDy;
    }
    pointer.pathLen += stepDist;
    pointer.lastX = pt.x;
    pointer.lastY = pt.y;

    var netDx = pt.x - pointer.startX;
    var netDy = pt.y - pointer.startY;
    var netDist = Math.hypot(netDx, netDy);
    var dyUp = pointer.startY - pt.y;
    var local = stageToGrillLocal(pt.x, pt.y);

    if (pointer.phase === 'pending') {
      // 任意团子区域上拉即可拎边抻丝（移除内圈死区，避免中心上拉把团子拖向边缘）
      var inLiftZone = pointer.startDistLocal <= 1.38 * physics.R0;
      if (inLiftZone && dyUp > 18 && (dyUp / Math.max(1, netDist)) > 0.56) {
        if (physics.softness < 0.24 && !physics.hasLockedBubble()) {
          pointer.phase = 'cold_resist';
          physics.triggerColdResist(pointer.startLocalX, pointer.startLocalY, local.x, local.y);
          Audio.playSquish(0.24);
          Audio.playVoice('puff');
          var spCold = grillLocalToStage(physics.cx, physics.cy - 36);
          Renderer.spawnFloater('还冷硬扯不动！先贴炭烤暖或揉软', spCold.x, spCold.y, '#8B5020');
          return;
        }
        pointer.phase = 'stretch';
        pointer.snapGraceTimer = 0;
        physics.beginStretch(pointer.startLocalX, pointer.startLocalY, local.x, local.y);
        Audio.playVoice('stretch');
      } else if (pointer.startDistLocal <= 1.25 * physics.R0 && ((pointer.dirChanges >= 1 && pointer.pathLen >= 16) || (pointer.pathLen >= 24 && netDist <= 0.72 * pointer.pathLen))) {
        // 往复/画圈轻揉立即进入安抚降温态，顺带安抚过热鼓泡
        pointer.phase = 'knead';
        pointer.kneadAcc = 0;
        physics.applyKnead(local.x, local.y, Math.max(10, stepDist));
        Audio.playVoice('giggle');
      } else if (pointer.startDistLocal <= 1.10 * physics.R0 && netDist > 30 && netDist > 0.76 * pointer.pathLen) {
        pointer.phase = 'slide';
      } else if (pointer.startDistLocal > 1.10 * physics.R0 && netDist > 20) {
        pointer.phase = 'slide';
      }
    }

    if (pointer.phase === 'cold_resist') {
      var cdx = local.x - physics.cx;
      var cdy = local.y - physics.cy;
      var cLen = Math.hypot(cdx, cdy) || 1;
      physics.coldResistDirX = cdx / cLen;
      physics.coldResistDirY = cdy / cLen;
      return;
    }

    if (pointer.phase === 'slide') {
      // 若在团子附近折返轻揉，即时切入安抚态不误推边缘
      if (pointer.startDistLocal <= 1.22 * physics.R0 && pointer.dirChanges >= 1 && netDist < 0.65 * pointer.pathLen) {
        pointer.phase = 'knead';
        pointer.kneadAcc = 0;
        physics.applyKnead(local.x, local.y, Math.max(10, stepDist));
        Audio.playVoice('giggle');
      } else {
        physics.slideTo(local.x, local.y);
      }
    } else if (pointer.phase === 'knead') {
      var kRes = physics.applyKnead(local.x, local.y, stepDist);
      pointer.kneadAcc += stepDist;
      if (pointer.kneadAcc >= 38 && state.elapsedSec - state.lastKneadScoreAt >= 0.35) {
        pointer.kneadAcc = 0;
        state.lastKneadScoreAt = state.elapsedSec;
        var kp = grillLocalToStage(physics.cx, physics.cy - 18);
        Audio.playSquish(0.45);
        Renderer.spawnHeartBurst(kp.x, kp.y, 3);
        var bGain = 0;
        if (state.bondEarned < 180) {
          bGain = Math.min(12, 180 - state.bondEarned);
          state.bondEarned += bGain;
          addScore('bond', bGain);
        }
        if (state.elapsedSec - state.lastKneadTipAt >= 1.45) {
          state.lastKneadTipAt = state.elapsedSec;
          var kTip = kRes.soothedBubble
            ? ('轻揉安抚 · 护住过热泡' + (bGain > 0 ? ' +' + bGain : ''))
            : (kRes.cooledHot
              ? ('轻揉降温 · 糯叽舒坦了' + (bGain > 0 ? ' +' + bGain : ''))
              : ('亲密安抚 ♥' + (bGain > 0 ? ' +' + bGain : '')));
          Renderer.spawnFloater(kTip, kp.x, kp.y - 16, '#C24A68');
        }
      }
    } else if (pointer.phase === 'stretch') {
      // 校准拉丝张力映射：键鼠/触屏上拉 52-135 炉内单位稳稳落入 1.35R-2.15R 黄金拉丝区
      var dLocalX = local.x - pointer.startLocalX;
      var dLocalY = Math.min(0, local.y - pointer.startLocalY);
      var dragLocal = Math.hypot(dLocalX, dLocalY);
      var ratio = Math.max(1.0, 1.0 + Math.max(0, dragLocal - 12) / 112);

      var dirX = local.x - physics.cx;
      var dirY = Math.min(-18, local.y - physics.cy);
      var dirLen = Math.hypot(dirX, dirY) || 1;
      var visualPullDist = physics.R0 * (0.96 + (ratio - 1.0) * 0.92);
      physics.stretchPullX = physics.cx + (dirX / dirLen) * visualPullDist;
      physics.stretchPullY = physics.cy + (dirY / dirLen) * visualPullDist;
      physics.stretchRatio = ratio;
      if (ratio > physics.peakStretch) physics.peakStretch = ratio;

      var limit = physics.getStretchBreakLimit();
      var normRatio = (ratio - 1.0) / Math.max(0.5, limit - 1.0);
      var isDanger = ratio > limit * 0.88;
      var isGold = physics.isStretchInGoldenBand(ratio);
      Audio.updateStretchSound(normRatio, isDanger, isGold);

      if (ratio <= limit) {
        pointer.snapGraceTimer = 0;
      }
    }
  }

  function onPointerUpOrCancel(e, isCancel) {
    if (pointer.activeId !== e.pointerId) return;
    try { dom.canvas.releasePointerCapture(e.pointerId); } catch (err) {}

    if (isCancel || state.mode !== 'playing') {
      resetPointerState();
      return;
    }

    var pt = clientToStage(e.clientX, e.clientY);

    if (pointer.kind === 'ingredient' && state.dragIngredient) {
      var ing = Data.getIngredientById(pointer.ingId);
      var heldIngMs = performance.now() - pointer.downTime;
      // 轻点配料碟：切换「选中馅料」态，随后直接点击鼓泡即可一键锁泡
      if (pointer.pathLen < 14 && heldIngMs < 360) {
        if (state.selectedIngredient === ing.id) {
          state.selectedIngredient = null;
        } else {
          state.selectedIngredient = ing.id;
          Audio.playLockChime(ing.noteHz);
          var hasOpen = !!physics.findBestOpenBubble();
          var selPos = grillLocalToStage(physics.cx, physics.cy - 28);
          Renderer.spawnFloater(
            hasOpen ? ('已选' + ing.name + ' · 点击闪光鼓泡立即锁泡！') : ('已选' + ing.name + ' · 等鼓泡出现点击锁泡'),
            selPos.x,
            selPos.y,
            '#8A4812'
          );
        }
        resetPointerState();
        return;
      }

      state.selectedIngredient = null;
      var dropY = pt.y - (pointer.isTouch ? 34 : 8);
      var dropLocal = stageToGrillLocal(pt.x, dropY);
      var snapTarget = physics.findSnapBubble(dropLocal.x, dropLocal.y);

      if (snapTarget && physics.hasFilling(ing.id)) {
        Audio.playSquish(0.32);
        var dupSp = grillLocalToStage(physics.cx, physics.cy - 28);
        Renderer.spawnFloater('已封过' + ing.name + '！换配对馅料可触发炼金', dupSp.x, dupSp.y, '#8A4812');
        resetPointerState();
        return;
      }

      var lockedBub = physics.tryLockBubbleWithIngredient(dropLocal.x, dropLocal.y, ing.id);

      if (lockedBub) {
        lockBubbleWithFeedback(lockedBub, ing, pointer.teaseReady);
      } else if (Math.hypot(dropLocal.x - physics.cx, dropLocal.y - physics.cy) <= physics.R0 * 1.32) {
        var cp = grillLocalToStage(dropLocal.x, dropLocal.y);
        if (physics.surfaceSprinkled.indexOf(ing.id) === -1) {
          physics.surfaceSprinkled.push(ing.id);
          addScore('alchemy', 35);
          if (pointer.teaseReady) {
            addScore('bond', 25);
            physics.teaseBonusCount += 1;
          }
          var totalPts = 35 + (pointer.teaseReady ? 25 : 0);
          Audio.playSquish(0.65);
          Audio.playVoice('crave');
          physics.setMood('cheer', 0.85);
          Renderer.spawnSparkleBurst(cp.x, cp.y, 7, ing.color);
          Renderer.spawnFloater(ing.name + '表层增香 +' + totalPts + '（入鼓泡可封流心）', cp.x, cp.y - 22, '#8A4812');
        } else {
          Audio.playSquish(0.35);
          Renderer.spawnFloater('表层已有' + ing.name + ' · 等鼓泡再投可封流心', cp.x, cp.y - 22, '#7A5434');
        }
      }
      resetPointerState();
      return;
    }

    if (pointer.kind === 'mochi') {
      var local = stageToGrillLocal(pt.x, pt.y);
      var heldMs = performance.now() - pointer.downTime;

      if (pointer.phase === 'cold_resist') {
        physics.coldResistTimer = 0;
        Audio.playSquish(0.32);
        physics.pokeAt(physics.cx, physics.cy - 6, 7);
      } else if (pointer.phase === 'pending' && heldMs < 260 && pointer.pathLen < 16) {
        // 1) 若已点选馅料，直接点鼓泡（宽容磁吸半径）立即锁泡！
        if (state.selectedIngredient) {
          var selIng = Data.getIngredientById(state.selectedIngredient);
          var tapSnap = physics.findSnapBubble(local.x, local.y);
          if (tapSnap) {
            if (physics.hasFilling(selIng.id)) {
              Audio.playSquish(0.32);
              var dp = grillLocalToStage(physics.cx, physics.cy - 28);
              Renderer.spawnFloater('已封过' + selIng.name + '！换配对馅料可触发炼金', dp.x, dp.y, '#8A4812');
            } else {
              var tapLocked = physics.tryLockBubbleWithIngredient(local.x, local.y, selIng.id);
              if (tapLocked) {
                state.selectedIngredient = null;
                lockBubbleWithFeedback(tapLocked, selIng, false);
              }
            }
            resetPointerState();
            return;
          } else if (Math.hypot(local.x - physics.cx, local.y - physics.cy) <= physics.R0 * 1.32) {
            var wp = grillLocalToStage(physics.cx, physics.cy - 28);
            Audio.playSquish(0.35);
            Renderer.spawnFloater('鼓泡还没冒出，稍等或轻揉烤暖再点泡投馅', wp.x, wp.y, '#7A5434');
            resetPointerState();
            return;
          }
        }

        // 2) 直接点击已锁鼓泡：立即翻面封馅流心，零操作门槛！
        var tappedLocked = physics.findLockedBubbleAt(local.x, local.y);
        if (tappedLocked) {
          executeFlip(true, false, false);
          resetPointerState();
          return;
        }

        // 3) 戳破过热未锁鼓泡
        var popped = physics.tryPopBubbleAt(local.x, local.y);
        if (popped && popped.popped) {
          var popPos = grillLocalToStage(popped.x, popped.y);
          Audio.playBubblePop();
          Audio.playVoice('giggle');
          var popPts = (physics.hasFilling('azuki') || (physics.alchemyCombo && physics.alchemyCombo.id === 'caramel_lava')) ? 90 : 45;
          addScore('stretch', popPts);
          Renderer.spawnSteamBurst(popPos.x, popPos.y, 10);
          Renderer.spawnFloater('噗嗤！降过热 +' + popPts, popPos.x, popPos.y - 18, '#B85A1E');
        } else if (Math.hypot(local.x - physics.cx, local.y - physics.cy) <= physics.R0 * 1.24) {
          physics.pokeAt(local.x, local.y, 12, 'giggle');
          Audio.playSquish(0.6);
          Audio.playVoice('giggle');
          physics.intimacy = Math.min(100, physics.intimacy + 2.5);
          var pokePos = grillLocalToStage(local.x, local.y - 14);
          Renderer.spawnHeartBurst(pokePos.x, pokePos.y, 2);
          if (state.elapsedSec - state.lastPokeAt >= 0.45 && state.bondEarned < 180) {
            state.lastPokeAt = state.elapsedSec;
            var pGain = Math.min(10, 180 - state.bondEarned);
            state.bondEarned += pGain;
            addScore('bond', pGain);
          }
        }
      } else if (pointer.phase === 'stretch') {
        Audio.stopStretchSound();
        var ratio = physics.stretchRatio;
        var dyUpRel = pointer.startY - pt.y;
        physics.stretchActive = false;
        physics.stretchRatio = 1.0;
        if (ratio >= physics.getGoldenStretchMin()) {
          // 动态绑定上限（常态 1.35..2.15R / 芝士 1.35..2.52R；芝士 >= 2.0R 额外触发超长金丝 +35）
          var isGold = physics.isStretchInGoldenBand(ratio);
          var isCheeseLong = physics.hasFilling('cheese') && ratio >= 2.0;
          executeFlip(isGold, false, isCheeseLong);
        } else if (ratio >= 1.12 || dyUpRel >= 32 || physics.hasLockedBubble()) {
          // 短促上甩也能稳稳翻面（并封入锁泡），绝不静默失效
          executeFlip(false, false, false);
        } else {
          Audio.playSquish(0.5);
          physics.pokeAt(physics.cx, physics.cy - 10, 8, 'puff');
          var hintPos = grillLocalToStage(physics.cx, physics.cy - 28);
          Renderer.spawnFloater('再多往上拉一点就能翻面！', hintPos.x, hintPos.y, '#7A5434');
        }
      }
      resetPointerState();
    }
  }

  // ===================== 桌面键鼠完整映射 =====================
  function onKeyDown(e) {
    var code = e.code;
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') {
      e.preventDefault();
    }

    if (e.repeat) return;
    keysDown[code] = true;

    if (code === 'KeyM') {
      Audio.unlock();
      var muted = Audio.toggleMute();
      dom.btnMute.textContent = muted ? '静' : '音';
      dom.btnMute.classList.toggle('is-muted', muted);
      return;
    }

    if (code === 'KeyP' || code === 'Escape') {
      if (!dom.overlayDex.classList.contains('is-hidden')) {
        showOnlyOverlay(state.dexReturnMode === 'result' ? 'result' : 'title');
        return;
      }
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
      return;
    }

    if (code === 'KeyR') {
      if (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'result') {
        startNewRound();
      }
      return;
    }

    if (code === 'Enter') {
      if (state.mode === 'title' || state.mode === 'result') {
        startNewRound();
      } else if (state.mode === 'playing') {
        finishRound(true);
      }
      return;
    }

    if (state.mode !== 'playing') return;

    if (code === 'Space') {
      triggerFanAction();
    } else if (code === 'KeyF') {
      if (physics.softness < 0.24 && !physics.hasLockedBubble()) {
        physics.triggerColdResist(physics.cx, physics.cy - physics.R0, physics.cx, physics.cy - physics.R0 - 20);
        Audio.playSquish(0.24);
        Audio.playVoice('puff');
        var p = grillLocalToStage(physics.cx, physics.cy - 34);
        Renderer.spawnFloater('还冷硬扯不动！先烤暖再翻面', p.x, p.y, '#8B5020');
      } else {
        executeFlip(true, false, false);
      }
    } else if (code === 'Digit1') {
      triggerQuickIngredient(0);
    } else if (code === 'Digit2') {
      triggerQuickIngredient(1);
    } else if (code === 'Digit3') {
      triggerQuickIngredient(2);
    } else if (code === 'Digit4') {
      triggerQuickIngredient(3);
    } else if (code === 'Digit5') {
      triggerQuickIngredient(4);
    } else if (code === 'KeyQ') {
      triggerFinisher('nori');
    } else if (code === 'KeyE') {
      triggerFinisher('kinako');
    }
  }

  function onKeyUp(e) {
    keysDown[e.code] = false;
  }

  // ===================== 主循环（固定步长上限 + 零 GC） =====================
  var physCallbacks = {
    onLand: function (lx, ly) {
      Audio.playLandThump();
      var p = grillLocalToStage(lx, ly + 10);
      Renderer.spawnSteamBurst(p.x, p.y, 5);
    },
    onRocketStage2: function (lx, ly) {
      Audio.playFlipWhoosh(true);
      Audio.playVoice('cheer');
      var p = grillLocalToStage(lx, ly - 16);
      Renderer.spawnSteamBurst(p.x, p.y, 12);
      Renderer.spawnSparkleBurst(p.x, p.y, 12, '#FFE47A');
      Renderer.spawnFloater('二段烟火旋风！全周匀焦 +8%', p.x, p.y - 24, '#B83B2A');
    },
    onColdResistSnap: function () {
      Audio.playSquish(0.32);
      if (pointer.phase === 'cold_resist') {
        resetPointerState();
      }
    },
    onBubbleSpawn: function (isFirstGuideBub) {
      Audio.playBubbleRise();
      if ((isFirstGuideBub || !state.sealGuideShown) && physics.sealed.length === 0 && state.sealGuidePhase === 0) {
        state.sealGuideShown = true;
        state.sealGuidePhase = 1;
        state.sealGuideTimer = 6.0;
      }
    },
    onBubbleAutoBurst: function (lx, ly) {
      var p = grillLocalToStage(lx, ly);
      Renderer.spawnSteamBurst(p.x, p.y, 7);
      Audio.playBubblePop();
    },
    onPanic: function () {
      Audio.playVoice('panic');
    },
    onSleepy: function () {
      Audio.playVoice('sleepy');
    },
    onSleepyPurr: function () {
      Audio.playVoice('sleepy');
    }
  };

  function tick(nowMs) {
    rafId = global.requestAnimationFrame(tick);
    if (!lastFrameMs) {
      lastFrameMs = nowMs;
    }
    var rawDt = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
    lastFrameMs = nowMs;

    if (state.mode === 'playing') {
      state.elapsedSec += rawDt;
      if (state.flipCooldown > 0) {
        state.flipCooldown = Math.max(0, state.flipCooldown - rawDt);
      }
      if (state.kinakoFlashTimer > 0) {
        state.kinakoFlashTimer = Math.max(0, state.kinakoFlashTimer - rawDt);
      }
      if (state.act3BannerTimer > 0) {
        state.act3BannerTimer = Math.max(0, state.act3BannerTimer - rawDt);
      }
      if (state.goldFlameTimer > 0) {
        state.goldFlameTimer = Math.max(0, state.goldFlameTimer - rawDt);
      }
      if (state.sealGuideTimer > 0) {
        if (!(state.sealGuidePhase === 1 && state.dragIngredient)) {
          state.sealGuideTimer = Math.max(0, state.sealGuideTimer - rawDt);
        }
        if (state.sealGuideTimer <= 0 || physics.sealed.length > 0) {
          state.sealGuideTimer = 0;
          state.sealGuidePhase = 0;
        }
      }

      // 拉丝超限 ~0.085s 松手宽限缓冲：给玩家极限松手翻面的爽感机会
      if (pointer.phase === 'stretch' && physics.stretchActive) {
        var curLimit = physics.getStretchBreakLimit();
        if (physics.stretchRatio > curLimit) {
          pointer.snapGraceTimer += rawDt;
          if (pointer.snapGraceTimer >= 0.085) {
            physics.stretchActive = false;
            physics.stretchRatio = 1.0;
            Audio.stopStretchSound();
            Audio.playSnap();
            Audio.playVoice('stretch');
            physics.setMood('stretch', 1.25);
            physics.pokeAt(physics.cx, physics.cy - 18, 15, 'stretch');
            var bp = grillLocalToStage(physics.cx, physics.cy - 28);
            Renderer.spawnFloater('啪叽！拉过头弹回去啦', bp.x, bp.y, '#B83B2A');
            resetPointerState();
          }
        }
      }

      if (state.elapsedSec >= Data.TOTAL_TIME) {
        state.elapsedSec = Data.TOTAL_TIME;
        finishRound(false);
        Renderer.render(ctx, state, layout, Baker);
        return;
      }

      var nextAct = state.elapsedSec < Data.ACT2_START ? 0 : (state.elapsedSec < Data.ACT3_START ? 1 : 2);
      if (nextAct !== state.actIndex) {
        state.actIndex = nextAct;
        if (nextAct === 2) {
          state.act3BannerTimer = 0.95;
        } else {
          Renderer.spawnFloater(
            '第二幕 · 暮橙旺炭！',
            layout.grillX,
            layout.grillY - layout.grillR - 14,
            '#B83B2A'
          );
        }
        Audio.setGameContext(state.actIndex, physics.firePower, physics.sealed);
        syncHud(true);
      }

      var mvX = (keysDown.ArrowRight || keysDown.KeyD ? 1 : 0) - (keysDown.ArrowLeft || keysDown.KeyA ? 1 : 0);
      var mvY = (keysDown.ArrowDown || keysDown.KeyS ? 1 : 0) - (keysDown.ArrowUp || keysDown.KeyW ? 1 : 0);
      if (mvX !== 0 || mvY !== 0) {
        physics.nudge(mvX * 210, mvY * 210, rawDt);
      }

      // 逗弄喂料悬停 0.5s 触发馋嘴期待态
      if (pointer.kind === 'ingredient' && state.dragIngredient) {
        var hoverY = state.dragIngredient.y - (pointer.isTouch ? 34 : 8);
        var hLocal = stageToGrillLocal(state.dragIngredient.x, hoverY);
        var distToFace = Math.hypot(hLocal.x - physics.cx, hLocal.y - physics.cy);
        if (distToFace <= physics.R0 * 1.32) {
          pointer.hoverTimer += rawDt;
          state.dragIngredient.hoverTimer = pointer.hoverTimer;
          physics.craveTimer = pointer.hoverTimer;
          if (!pointer.teaseReady && pointer.hoverTimer >= 0.5) {
            pointer.teaseReady = true;
            physics.setMood('crave', 1.1);
            Audio.playVoice('crave');
            var mp = grillLocalToStage(physics.cx, physics.cy - 34);
            Renderer.spawnFloater('糯叽馋嘴啦！入泡风味加成', mp.x, mp.y, '#C2591D');
          }
        } else {
          pointer.hoverTimer = Math.max(0, pointer.hoverTimer - rawDt * 2);
          state.dragIngredient.hoverTimer = pointer.hoverTimer;
          physics.craveTimer = pointer.hoverTimer;
        }
      }

      physics.step(rawDt, state.elapsedSec, state.actIndex, physCallbacks);
      Renderer.updateEffects(rawDt);

      hudSyncAcc += rawDt;
      if (hudSyncAcc >= 0.12) {
        hudSyncAcc = 0;
        syncHud(false);
        Audio.setGameContext(state.actIndex, physics.firePower, physics.sealed);
      }
    } else if (state.mode === 'title') {
      state.titleSec += rawDt;
      physics.stepTitleIdle(rawDt, state.titleSec);
    }

    Renderer.render(ctx, state, layout, Baker);
  }

  function ensureRafRunning() {
    if (!rafId) {
      lastFrameMs = 0;
      rafId = global.requestAnimationFrame(tick);
    }
  }

  function stopRafLoop() {
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameMs = 0;
  }

  // ===================== 三重后台静默生命周期 =====================
  function handleBackgroundSuspend() {
    keysDown = {};
    resetPointerState();
    stopRafLoop();
    if (state.mode === 'playing') {
      pauseGame();
    }
    Audio.suspendBackground();
  }

  function handleForegroundResume() {
    if (document.hidden) return;
    ensureRafRunning();
    Audio.resumeForeground();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) handleBackgroundSuspend();
    else handleForegroundResume();
  });
  global.addEventListener('pagehide', handleBackgroundSuspend);
  global.addEventListener('blur', handleBackgroundSuspend);
  global.addEventListener('pageshow', handleForegroundResume);
  global.addEventListener('focus', handleForegroundResume);

  // ===================== UI 按钮与事件绑定 =====================
  dom.btnStart.addEventListener('click', function () {
    startNewRound();
  });

  dom.btnMute.addEventListener('click', function () {
    Audio.unlock();
    var muted = Audio.toggleMute();
    dom.btnMute.textContent = muted ? '静' : '音';
    dom.btnMute.classList.toggle('is-muted', muted);
  });

  dom.btnPause.addEventListener('click', function () {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
  });

  dom.btnResume.addEventListener('click', function () {
    resumeGame();
  });

  dom.btnPauseRestart.addEventListener('click', function () {
    startNewRound();
  });

  dom.btnRestart.addEventListener('click', function () {
    startNewRound();
  });

  dom.btnOpenDex.addEventListener('click', function () {
    state.dexReturnMode = 'title';
    renderDexGrid();
    showOnlyOverlay('dex');
  });

  dom.btnResultDex.addEventListener('click', function () {
    state.dexReturnMode = 'result';
    renderDexGrid();
    showOnlyOverlay('dex');
  });

  dom.btnCloseDex.addEventListener('click', function () {
    showOnlyOverlay(state.dexReturnMode === 'result' ? 'result' : 'title');
  });

  dom.canvas.addEventListener('pointerdown', onPointerDown);
  dom.canvas.addEventListener('pointermove', onPointerMove);
  dom.canvas.addEventListener('pointerup', function (e) { onPointerUpOrCancel(e, false); });
  dom.canvas.addEventListener('pointercancel', function (e) { onPointerUpOrCancel(e, true); });
  global.addEventListener('keydown', onKeyDown);
  global.addEventListener('keyup', onKeyUp);

  global.addEventListener('resize', resizeStage);
  global.addEventListener('orientationchange', resizeStage);
  if (typeof global.ResizeObserver === 'function') {
    var ro = new global.ResizeObserver(function () { resizeStage(); });
    ro.observe(dom.stage);
  }

  // 启动初始化
  resizeStage();
  updateDexCountsUI();
  syncHud(true);
  showOnlyOverlay('title');
  ensureRafRunning();
})(window);

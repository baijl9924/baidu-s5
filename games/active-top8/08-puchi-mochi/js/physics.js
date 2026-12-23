(function (global) {
  'use strict';

  var RING_N = 24;
  var SUBSTEPS = 6;
  var BASE_R = 54;
  var MAX_BUBBLES = 8;

  function MochiPhysics() {
    this.N = RING_N;
    this.R0 = BASE_R;
    this.grillRadius = 114;

    // 24 环节点 + 1 中心核（全预分配定长数组，零 GC）
    this.x = new Float64Array(RING_N);
    this.y = new Float64Array(RING_N);
    this.ox = new Float64Array(RING_N);
    this.oy = new Float64Array(RING_N);
    this.gradX = new Float64Array(RING_N);
    this.gradY = new Float64Array(RING_N);

    // 正反双面逐节点焦度与局部温度
    this.bakeFront = new Float32Array(RING_N);
    this.bakeBack = new Float32Array(RING_N);
    this.temp = new Float32Array(RING_N);

    // 中心核（烤网局部坐标系，(0,0) 为七轮炭炉中心）
    this.cx = 0;
    this.cy = 0;
    this.ocx = 0;
    this.ocy = 0;

    // 实时软体锚点（随 24 节点实时更新，双耳/五官/短手/短尾绝不被白面团吞没，零分配）
    this.meshMeanX = 0;
    this.meshMeanY = 0;
    this.prevMeshMeanX = 0;
    this.prevMeshMeanY = 0;
    this.faceX = 0;
    this.faceY = 0;
    this.bodyTilt = 0;
    this.earLX = -30;
    this.earLY = -34;
    this.earLAngBase = -0.34;
    this.earRX = 30;
    this.earRY = -34;
    this.earRAngBase = 0.34;
    this.pawLX = -36;
    this.pawLY = 14;
    this.pawRX = 36;
    this.pawRY = 14;
    this.tailX = 48;
    this.tailY = 12;

    // 正反朝向（false=正面萌脸朝上, true=圆肚朝上）
    this.showingBack = false;

    // 2.5D 立体翻面状态机（支持单段翻面 & 烟火旋风真双段空翻）
    this.flipActive = false;
    this.flipTime = 0;
    this.flipDuration = 0.42;
    this.flipStages = 1;
    this.flipStage2Fired = false;
    this.flipSwapStage = 0;
    this.flipSwapped = false;
    this.flipHeight = 0;
    this.flipPeakH = 88;
    this.flipScaleY = 1;
    this.flipSideH = 0;
    this.flipDir = 1;
    this.flipSpinBonus = false;
    this.landBounceT = 0;
    this.landBounceDur = 0.14;
    this.extraBounces = 0;

    // 炭火热源（3 个游移炭芯，轨道自然约束在炉膛内，免去每帧圆形 clip 开销）
    this.embers = [
      { angle: 0.4, dist: 32, speed: 0.42, phase: 0.0, radius: 44, strength: 1.0, x: 0, y: 0 },
      { angle: 2.5, dist: 36, speed: -0.34, phase: 1.7, radius: 40, strength: 0.88, x: 0, y: 0 },
      { angle: 4.6, dist: 20, speed: 0.56, phase: 3.1, radius: 38, strength: 0.82, x: 0, y: 0 }
    ];
    this.firePower = 0.62;
    this.noriLockTimer = 0;
    this.bakeSinceFlip = 0;

    // 鼓泡定长池（含预分配世界坐标，渲染零对象创建）
    this.bubbles = [];
    for (var b = 0; b < MAX_BUBBLES; b++) {
      this.bubbles.push({
        active: false,
        nodeIdx: 0,
        localR: 0.52,
        angleOff: 0,
        radius: 0,
        maxRadius: 15,
        growthRate: 4.5,
        heat: 0,
        locked: false,
        lockedOnce: false,
        lockTimer: 0,
        lockMax: 3.2,
        pendingIngredient: null,
        wx: 0,
        wy: 0
      });
    }
    this.bubbleCooldown = 3.5;
    this.firstBubbleSpawned = false;
    this._tmpPos = { x: 0, y: 0 };

    // 封馅状态与物理改写标记
    this.sealed = [];
    this.surfaceSprinkled = [];
    this.alchemyCombo = null;
    this.hasNoriBib = false;
    this.kinakoAmount = 0;

    // 动态外缘抻丝状态 & 烤网黏连基点
    this.stretchActive = false;
    this.stretchAnchorIdx = 18;
    this.stretchPullX = 0;
    this.stretchPullY = 0;
    this.stretchRatio = 1.0;
    this.stretchLift = 0;
    this.stretchBaseX = 0;
    this.stretchBaseY = 0;
    this.stretchDirX = 0;
    this.stretchDirY = -1;

    // 第一幕冷硬抗阻状态（0.25s 弹性扯不动 + 鼓腮抖耳）
    this.coldResistTimer = 0;
    this.coldResistIdx = 18;
    this.coldResistDirX = 0;
    this.coldResistDirY = -1;
    this.coldResistPhase = 0;

    // 软体次级动画状态（焦糖双耳、小翘尾、豆眼视线、8 态表情与余韵）
    this.earL = { ang: 0, vel: 0 };
    this.earR = { ang: 0, vel: 0 };
    this.tailPhase = 0;
    this.lookX = 0;
    this.lookY = 0;
    this.targetLookX = 0;
    this.targetLookY = 0;
    this.blinkTimer = 2.6;
    this.blinkDur = 0;
    this.mood = 'sleepy';
    this.moodTimer = 0;
    this.sweatIntensity = 0;
    this.intimacy = 0;
    this.craveTimer = 0;
    this.sleepyPurrTimer = 2.0;

    // 本局统计遥测
    this.avgBakeTop = 0;
    this.avgBakeBot = 0;
    this.maxBake = 0;
    this.softness = 0.06;
    this.goldenFlips = 0;
    this.totalFlips = 0;
    this.poppedBubbles = 0;
    this.sootheTicks = 0;
    this.peakStretch = 1.0;
    this.teaseBonusCount = 0;

    this.reset();
  }

  MochiPhysics.prototype.reset = function () {
    this.cx = 0;
    this.cy = 6;
    this.ocx = this.cx;
    this.ocy = this.cy;
    this.showingBack = false;

    for (var i = 0; i < RING_N; i++) {
      var a = (i / RING_N) * Math.PI * 2;
      this.x[i] = this.cx + Math.cos(a) * this.R0;
      this.y[i] = this.cy + Math.sin(a) * this.R0 * 0.94;
      this.ox[i] = this.x[i];
      this.oy[i] = this.y[i];
      this.bakeFront[i] = 0;
      this.bakeBack[i] = 0;
      this.temp[i] = 0.08;
    }

    this.flipActive = false;
    this.flipTime = 0;
    this.flipDuration = 0.42;
    this.flipStages = 1;
    this.flipStage2Fired = false;
    this.flipSwapStage = 0;
    this.flipSwapped = false;
    this.flipHeight = 0;
    this.flipScaleY = 1;
    this.flipSideH = 0;
    this.flipSpinBonus = false;
    this.landBounceT = 0;
    this.extraBounces = 0;

    this.firePower = 0.62;
    this.noriLockTimer = 0;
    this.bakeSinceFlip = 0;
    this.bubbleCooldown = 3.5;
    this.firstBubbleSpawned = false;
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      bub.active = false;
      bub.locked = false;
      bub.lockedOnce = false;
      bub.lockTimer = 0;
      bub.pendingIngredient = null;
      bub.radius = 0;
      bub.wx = 0;
      bub.wy = 0;
    }

    this.sealed.length = 0;
    this.surfaceSprinkled.length = 0;
    this.alchemyCombo = null;
    this.hasNoriBib = false;
    this.kinakoAmount = 0;

    this.stretchActive = false;
    this.stretchAnchorIdx = 18;
    this.stretchRatio = 1.0;
    this.stretchLift = 0;
    this.stretchBaseX = this.cx;
    this.stretchBaseY = this.cy + this.R0 * 0.45;
    this.stretchDirX = 0;
    this.stretchDirY = -1;

    this.coldResistTimer = 0;
    this.coldResistIdx = 18;
    this.coldResistDirX = 0;
    this.coldResistDirY = -1;
    this.coldResistPhase = 0;

    this.earL.ang = 0; this.earL.vel = 0;
    this.earR.ang = 0; this.earR.vel = 0;
    this.tailPhase = 0;
    this.lookX = 0; this.lookY = 0;
    this.targetLookX = 0; this.targetLookY = 0;
    this.blinkTimer = 2.4;
    this.blinkDur = 0;
    this.mood = 'sleepy';
    this.moodTimer = 0;
    this.sweatIntensity = 0;
    this.intimacy = 0;
    this.craveTimer = 0;
    this.sleepyPurrTimer = 2.0;

    this.avgBakeTop = 0;
    this.avgBakeBot = 0;
    this.maxBake = 0;
    this.softness = 0.06;
    this.goldenFlips = 0;
    this.totalFlips = 0;
    this.poppedBubbles = 0;
    this.sootheTicks = 0;
    this.peakStretch = 1.0;
    this.teaseBonusCount = 0;

    this.meshMeanX = this.cx;
    this.meshMeanY = this.cy;
    this.prevMeshMeanX = this.cx;
    this.prevMeshMeanY = this.cy;
    this._updateBodyAnchors(0.016, true);
  };

  MochiPhysics.prototype.hasFilling = function (id) {
    return this.sealed.indexOf(id) !== -1;
  };

  // 崩断阈值：常态 2.45R，芝士 2.85R（使 110-170px 单指上拉稳落 1.35R-2.10R 黄金拉丝区）
  MochiPhysics.prototype.getStretchBreakLimit = function () {
    return this.hasFilling('cheese') ? 2.85 : 2.45;
  };

  // 黄金翻面区间动态绑定最大拉丝上限（常态 1.35R-2.15R / 芝士 1.35R-2.52R）
  MochiPhysics.prototype.getGoldenStretchMin = function () {
    return 1.35;
  };

  MochiPhysics.prototype.getGoldenStretchMax = function () {
    return this.hasFilling('cheese') ? 2.52 : 2.15;
  };

  MochiPhysics.prototype.isStretchInGoldenBand = function (ratio) {
    var r = ratio !== undefined ? ratio : this.stretchRatio;
    return r >= 1.35 && r <= this.getGoldenStretchMax();
  };

  // 动态查找距指针落点最近的外环节点（支持左/右/上任意外缘拎边抻丝）
  MochiPhysics.prototype.findNearestRingNode = function (lx, ly) {
    var bestIdx = 18;
    var bestD2 = Infinity;
    for (var i = 0; i < RING_N; i++) {
      var dx = this.x[i] - lx;
      var dy = this.y[i] - ly;
      var d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  MochiPhysics.prototype.beginStretch = function (startLocalX, startLocalY, curLocalX, curLocalY) {
    var bestIdx = this.findNearestRingNode(startLocalX, startLocalY);
    this.stretchActive = true;
    this.stretchAnchorIdx = bestIdx;
    this.stretchPullX = curLocalX;
    this.stretchPullY = curLocalY;
    this.stretchRatio = 1.0;

    // 记录烤网下缘黏连锚点（与拎起边略对称偏下，形成清晰可见的烤网↔软体下腹拉丝窗口）
    var oppIdx = (bestIdx + (RING_N >> 1)) % RING_N;
    this.stretchBaseX = this.cx * 0.65 + this.x[oppIdx] * 0.35;
    this.stretchBaseY = this.cy + this.R0 * 0.42;

    var dx = curLocalX - this.cx;
    var dy = curLocalY - this.cy;
    var len = Math.hypot(dx, dy) || 1;
    this.stretchDirX = dx / len;
    this.stretchDirY = dy / len;
    this.setMood('stretch', 0.85);
    return bestIdx;
  };

  // 第一幕冷硬期 0.26s 弹性扯不动抗阻 + 鼓腮抖耳反馈
  MochiPhysics.prototype.triggerColdResist = function (startLocalX, startLocalY, curLocalX, curLocalY) {
    this.coldResistIdx = this.findNearestRingNode(startLocalX, startLocalY);
    var dx = curLocalX - this.cx;
    var dy = curLocalY - this.cy;
    var len = Math.hypot(dx, dy) || 1;
    this.coldResistDirX = dx / len;
    this.coldResistDirY = dy / len;
    this.coldResistTimer = 0.26;
    this.coldResistPhase = 0;
    this.setMood('puff', 1.05);
    this.earL.vel -= 11;
    this.earR.vel += 11;
  };

  MochiPhysics.prototype.setMood = function (mood, holdSec) {
    this.mood = mood;
    this.moodTimer = Math.max(holdSec || 0.9, 0.6);
  };

  MochiPhysics.prototype.getVisibleBakeArray = function () {
    return this.showingBack ? this.bakeBack : this.bakeFront;
  };

  MochiPhysics.prototype.getBottomBakeArray = function () {
    return this.showingBack ? this.bakeFront : this.bakeBack;
  };

  MochiPhysics.prototype.syncBubbleWorldPos = function (bub) {
    var idx = bub.nodeIdx % RING_N;
    var nx = this.x[idx];
    var ny = this.y[idx];
    bub.wx = this.cx + (nx - this.cx) * bub.localR;
    bub.wy = this.cy + (ny - this.cy) * bub.localR;
    return bub;
  };

  MochiPhysics.prototype.getBubbleWorldPos = function (bub) {
    this.syncBubbleWorldPos(bub);
    this._tmpPos.x = bub.wx;
    this._tmpPos.y = bub.wy;
    return this._tmpPos;
  };

  // 局部轻戳凹陷：立即清眨眼并唤醒鲜活情绪，绝不在戳揉后仍闭眼打盹
  MochiPhysics.prototype.pokeAt = function (lx, ly, strength, wakeMood) {
    var power = strength || 11;
    for (var i = 0; i < RING_N; i++) {
      var dx = this.x[i] - lx;
      var dy = this.y[i] - ly;
      var d = Math.hypot(dx, dy);
      if (d < 46) {
        var f = (1 - d / 46) * power;
        var toCx = this.cx - this.x[i];
        var toCy = this.cy - this.y[i];
        var len = Math.hypot(toCx, toCy) || 1;
        this.x[i] += (toCx / len) * f;
        this.y[i] += (toCy / len) * f;
      }
    }
    this.blinkDur = 0;
    this.blinkTimer = Math.max(this.blinkTimer, 2.0);
    if (wakeMood) {
      this.setMood(wakeMood, 1.15);
    } else if (this.mood === 'sleepy') {
      this.setMood('puff', 1.15);
    }
    this.earL.vel -= 8.5;
    this.earR.vel += 8.5;
  };

  // 严格钳位糯叽与全部软体节点在烤网安全范围内（绝不悬空越出炉沿）
  MochiPhysics.prototype.clampToGrill = function () {
    var N = RING_N;
    var maxCenterDist = this.grillRadius - this.R0 * 0.96;
    var cDist = Math.hypot(this.cx, this.cy);
    if (cDist > maxCenterDist && cDist > 1e-4) {
      var shiftX = (this.cx / cDist) * maxCenterDist - this.cx;
      var shiftY = (this.cy / cDist) * maxCenterDist - this.cy;
      this.cx += shiftX;
      this.cy += shiftY;
      this.ocx += shiftX;
      this.ocy += shiftY;
      for (var i = 0; i < N; i++) {
        this.x[i] += shiftX;
        this.y[i] += shiftY;
        this.ox[i] += shiftX;
        this.oy[i] += shiftY;
      }
    }
    if (!this.stretchActive) {
      var nodeMaxDist = this.grillRadius * 1.02;
      for (var j = 0; j < N; j++) {
        var nd = Math.hypot(this.x[j], this.y[j]);
        if (nd > nodeMaxDist && nd > 1e-4) {
          var scale = nodeMaxDist / nd;
          var nx = this.x[j] * scale;
          var ny = this.y[j] * scale;
          this.ox[j] += nx - this.x[j];
          this.oy[j] += ny - this.y[j];
          this.x[j] = nx;
          this.y[j] = ny;
        }
      }
    }
  };

  // 贴网平移躲炭（与 _solveSoftBody 共用同一严格烤网内钳位）
  MochiPhysics.prototype.slideTo = function (targetX, targetY) {
    if (this.flipActive) return;
    var maxDist = this.grillRadius - this.R0 * 0.96;
    var dist = Math.hypot(targetX, targetY);
    if (dist > maxDist && dist > 1e-4) {
      targetX = (targetX / dist) * maxDist;
      targetY = (targetY / dist) * maxDist;
    }
    var slip = (this.hasFilling('butter') || (this.alchemyCombo && this.alchemyCombo.id === 'caramel_lava')) ? 0.42 : 0.28;
    var dx = (targetX - this.cx) * slip;
    var dy = (targetY - this.cy) * slip;
    this.cx += dx;
    this.cy += dy;
    for (var i = 0; i < RING_N; i++) {
      this.x[i] += dx * 0.90;
      this.y[i] += dy * 0.90;
    }
    this.clampToGrill();
    this.earL.vel -= dx * 0.45;
    this.earR.vel -= dx * 0.45;
  };

  // 键盘移动推力
  MochiPhysics.prototype.nudge = function (vx, vy, dt) {
    if (this.flipActive) return;
    var boost = this.hasFilling('butter') ? 1.48 : 1.0;
    this.slideTo(this.cx + vx * boost * dt, this.cy + vy * boost * dt);
  };

  // 揉抚安抚（降温 + 护过热鼓泡 + 增柔 + 亲密度 + 立即唤醒睁眼偷笑）
  MochiPhysics.prototype.applyKnead = function (lx, ly, speed) {
    var cool = Math.min(0.075, Math.max(0.012, speed * 0.0018));
    var cooledHot = this.sweatIntensity > 0.20 || this.mood === 'panic';
    for (var i = 0; i < RING_N; i++) {
      if (this.temp[i] > 0.65) cooledHot = true;
      this.temp[i] = Math.max(0.18, this.temp[i] - cool * 0.72);
      var dx = this.x[i] - lx;
      var dy = this.y[i] - ly;
      var d = Math.hypot(dx, dy);
      if (d < 48 && d > 1) {
        this.x[i] += (dx / d) * 1.45;
        this.y[i] += (dy / d) * 1.45;
      }
    }
    // 柔抚顺带安抚过热膨胀的未锁鼓泡，防止提前爆裂
    var soothedBubble = false;
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (bub.active && !bub.locked && bub.radius > bub.maxRadius * 0.42) {
        bub.radius = Math.max(bub.maxRadius * 0.40, bub.radius - 0.68);
        bub.growthRate = Math.max(0.85, bub.growthRate * 0.96);
        soothedBubble = true;
      }
    }
    this.softness = Math.min(1.0, this.softness + 0.030);
    this.sweatIntensity = Math.max(0, this.sweatIntensity - 0.22);
    this.intimacy = Math.min(100, this.intimacy + 1.8);
    this.sootheTicks += 1;
    this.blinkDur = 0;
    this.blinkTimer = Math.max(this.blinkTimer, 2.0);
    if (this.mood !== 'giggle' || this.moodTimer < 0.65) {
      this.setMood('giggle', 1.25);
    }
    this.earL.vel += (Math.random() - 0.5) * 5.2;
    this.earR.vel += (Math.random() - 0.5) * 5.2;
    return { soothedBubble: soothedBubble, cooledHot: cooledHot };
  };

  // 发起 2.5D 立体翻面（0.42s 单段 / 0.86s 烟火旋风真双段空翻）
  MochiPhysics.prototype.triggerFlip = function (isGold, isRocket, extraBounce) {
    if (this.flipActive) return false;
    var isCyclone = !!(this.alchemyCombo && this.alchemyCombo.id === 'spark_cyclone');
    this.flipActive = true;
    this.flipTime = 0;
    this.flipStages = isCyclone ? 2 : 1;
    this.flipStage2Fired = false;
    this.flipSwapStage = 0;
    this.flipDuration = isCyclone ? 0.86 : (isRocket ? 0.48 : 0.42);
    this.flipSwapped = false;
    this.flipDir = Math.random() < 0.5 ? 1 : -1;
    this.flipSpinBonus = !!(isRocket || isCyclone);
    var cheeseBoost = this.hasFilling('cheese') ? 1.32 : 1.0;
    this.flipPeakH = (isCyclone ? 122 : (isRocket ? 115 : (isGold ? 96 : 76))) * cheeseBoost;
    this.extraBounces = extraBounce ? 2 : (this.alchemyCombo && this.alchemyCombo.id === 'cloud_souffle' ? 2 : 0);
    this.stretchActive = false;
    this.coldResistTimer = 0;
    this.bakeSinceFlip = 0;
    this.totalFlips += 1;
    if (isGold) this.goldenFlips += 1;

    // 翻面时把所有处于 2.8s 锁泡保护窗的配料立即封馅流心！
    var newlySealed = [];
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (bub.active && bub.locked && bub.pendingIngredient) {
        var ingId = bub.pendingIngredient;
        if (this.sealed.indexOf(ingId) === -1) {
          this.sealed.push(ingId);
          newlySealed.push(ingId);
        }
        bub.active = false;
        bub.locked = false;
        bub.pendingIngredient = null;
      } else if (bub.active && !bub.locked) {
        bub.radius *= 0.65;
      }
    }

    // 芥末喷汽单段匀焦福利（带 bake < 0.76 保护，绝不侵占豆粉救火定位）
    if (isRocket && !isCyclone) {
      for (var i = 0; i < RING_N; i++) {
        if (this.bakeFront[i] < 0.76) this.bakeFront[i] = Math.min(0.76, this.bakeFront[i] + 0.06);
        if (this.bakeBack[i] < 0.76) this.bakeBack[i] = Math.min(0.76, this.bakeBack[i] + 0.06);
      }
    }

    this.earL.vel -= 10;
    this.earR.vel += 10;
    return { ok: true, newlySealed: newlySealed };
  };

  // 合炼「烟火旋风团」瞬间把当前腾空升级为真双段连续空翻
  MochiPhysics.prototype.upgradeToDualStageCyclone = function () {
    if (!this.flipActive) return;
    this.flipStages = 2;
    this.flipDuration = 0.88;
    this.flipPeakH = 128;
    this.flipSpinBonus = true;
    this.flipStage2Fired = false;
  };

  // 查找宽容磁吸范围内的可锁鼓泡（命中半径放大至 ~1.6x，让鼠标/触屏投馅稳稳吸附）
  MochiPhysics.prototype.findSnapBubble = function (lx, ly) {
    var best = null;
    var bestDist = Infinity;
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (!bub.active || bub.locked || bub.lockedOnce) continue;
      this.syncBubbleWorldPos(bub);
      var hitR = Math.max(68, bub.radius * 1.6 + 38);
      var d = Math.hypot(bub.wx - lx, bub.wy - ly);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
        best = bub;
      }
    }
    return best;
  };

  MochiPhysics.prototype.hasLockedBubble = function () {
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (bub.active && bub.locked && bub.pendingIngredient) return true;
    }
    return false;
  };

  MochiPhysics.prototype.findLockedBubbleAt = function (lx, ly) {
    var best = null;
    var bestDist = Infinity;
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (!bub.active || !bub.locked || !bub.pendingIngredient) continue;
      this.syncBubbleWorldPos(bub);
      var hitR = Math.max(54, bub.radius * 1.6 + 26);
      var d = Math.hypot(bub.wx - lx, bub.wy - ly);
      if (d <= hitR && d < bestDist) {
        bestDist = d;
        best = bub;
      }
    }
    return best;
  };

  // 将配料投入未破鼓泡：宽容磁吸命中 + 4.2s 锁泡保护窗（每泡限 1 次）
  MochiPhysics.prototype.tryLockBubbleWithIngredient = function (lx, ly, ingId) {
    var best = this.findSnapBubble(lx, ly);
    if (!best) return null;
    best.locked = true;
    best.lockedOnce = true;
    best.lockTimer = 4.2;
    best.lockMax = 4.2;
    best.pendingIngredient = ingId;
    // 锁泡后确保团子立刻进入可翻温软态，绝不被冷硬抗阻卡住封馅
    this.softness = Math.max(this.softness, 0.28);
    this.setMood('cheer', 1.0);
    return best;
  };

  MochiPhysics.prototype.findBestOpenBubble = function () {
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (bub.active && !bub.locked && !bub.lockedOnce) return bub;
    }
    return null;
  };

  // 金丝连翻 ×3 里程碑：立即冒出 1 枚饱满锁泡金泡供投馅封心
  MochiPhysics.prototype.spawnMilestoneBubble = function () {
    for (var s = 0; s < MAX_BUBBLES; s++) {
      var slot = this.bubbles[s];
      if (!slot.active) {
        slot.active = true;
        slot.nodeIdx = Math.floor(Math.random() * RING_N);
        slot.localR = 0.46 + Math.random() * 0.20;
        slot.radius = 8.5;
        slot.maxRadius = 19.5;
        slot.growthRate = 1.9;
        slot.locked = false;
        slot.lockedOnce = false;
        slot.lockTimer = 0;
        slot.pendingIngredient = null;
        this.syncBubbleWorldPos(slot);
        return slot;
      }
    }
    return null;
  };

  // 戳破鼓泡：降局部过热 25%
  MochiPhysics.prototype.tryPopBubbleAt = function (lx, ly) {
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (!bub.active || bub.locked) continue;
      this.syncBubbleWorldPos(bub);
      var d = Math.hypot(bub.wx - lx, bub.wy - ly);
      if (d <= Math.max(30, bub.radius * 1.5 + 14)) {
        bub.active = false;
        this.poppedBubbles += 1;
        var centerIdx = bub.nodeIdx;
        for (var k = -3; k <= 3; k++) {
          var idx = (centerIdx + k + RING_N) % RING_N;
          this.temp[idx] = Math.max(0.18, this.temp[idx] * 0.75);
        }
        this.pokeAt(bub.wx, bub.wy, 9);
        this.setMood('giggle', 0.85);
        return { popped: true, x: bub.wx, y: bub.wy, radius: bub.radius };
      }
    }
    return null;
  };

  // 第三幕收口：海苔围兜（5 秒锁死焦化）或 黄豆粉雨（0.78-0.88 危焦即时回拉至 0.76）
  MochiPhysics.prototype.applyNoriBib = function () {
    this.hasNoriBib = true;
    this.noriLockTimer = 5.0;
    this.setMood('cheer', 1.3);
  };

  MochiPhysics.prototype.applyKinakoRescue = function () {
    this.kinakoAmount = 1.0;
    var rescued = 0;
    for (var i = 0; i < RING_N; i++) {
      if (this.bakeFront[i] >= 0.78 && this.bakeFront[i] <= 0.88) {
        this.bakeFront[i] = 0.76;
        rescued++;
      }
      if (this.bakeBack[i] >= 0.78 && this.bakeBack[i] <= 0.88) {
        this.bakeBack[i] = 0.76;
        rescued++;
      }
      this.temp[i] = Math.min(this.temp[i], 0.56);
    }
    // 立即重算均焦与最大焦度，让黄铜铃倍率当帧金光跳回 ×2.0+
    var topArr = this.getVisibleBakeArray();
    var botArr = this.getBottomBakeArray();
    var sumTop = 0, sumBot = 0, maxB = 0;
    for (var j = 0; j < RING_N; j++) {
      sumTop += topArr[j];
      sumBot += botArr[j];
      if (topArr[j] > maxB) maxB = topArr[j];
      if (botArr[j] > maxB) maxB = botArr[j];
    }
    this.avgBakeTop = sumTop / RING_N;
    this.avgBakeBot = sumBot / RING_N;
    this.maxBake = maxB;
    this.setMood('cheer', 1.25);
    return rescued;
  };

  // 竹纸扇控火：统一为「拍扇降温 · 稳火护泡」（文案与物理效果 100% 一致）
  MochiPhysics.prototype.applyFan = function () {
    var wasHot = this.firePower >= 0.64 || this.avgBakeBot >= 0.62 || this.sweatIntensity > 0.2;
    this.firePower = Math.max(0.32, this.firePower - 0.22);
    for (var i = 0; i < RING_N; i++) {
      this.temp[i] = Math.max(0.18, this.temp[i] - 0.14);
    }
    this.sweatIntensity = Math.max(0, this.sweatIntensity - 0.48);
    // 顺带为过热鼓泡降温减速，延长投馅锁泡时间窗
    var soothedBubbles = 0;
    for (var b = 0; b < MAX_BUBBLES; b++) {
      var bub = this.bubbles[b];
      if (bub.active && !bub.locked) {
        bub.radius = Math.max(6.5, bub.radius - 3.6);
        bub.growthRate = Math.max(0.85, bub.growthRate * 0.78);
        soothedBubbles++;
      }
    }
    if (this.mood === 'panic') {
      this.setMood('giggle', 1.0);
    }
    this.earL.vel -= 7;
    this.earR.vel += 7;
    return { cooling: true, firePower: this.firePower, soothedBubbles: soothedBubbles, wasHot: wasHot };
  };

  // 首屏打盹活体呼吸（零焦化、零计时，打开 1 秒即活）
  MochiPhysics.prototype.stepTitleIdle = function (rawDt, idleTime) {
    var dt = Math.min(rawDt, 1 / 30);
    if (dt <= 0) return;

    // 温和炭芯微动
    for (var e = 0; e < this.embers.length; e++) {
      var em = this.embers[e];
      em.angle += em.speed * 0.35 * dt;
      var rad = em.dist + Math.sin(idleTime * 0.8 + em.phase) * 12;
      em.x = Math.cos(em.angle) * rad;
      em.y = Math.sin(em.angle) * rad * 0.84;
    }

    // 柔和呼吸软体脉动
    var breath = 1.0 + Math.sin(idleTime * 2.1) * 0.032;
    var breathY = 1.0 - Math.sin(idleTime * 2.1) * 0.024;
    for (var i = 0; i < RING_N; i++) {
      var a = (i / RING_N) * Math.PI * 2;
      var gx = this.cx + Math.cos(a) * this.R0 * breath;
      var gy = this.cy + Math.sin(a) * this.R0 * 0.94 * breathY;
      this.x[i] += (gx - this.x[i]) * Math.min(1, dt * 8);
      this.y[i] += (gy - this.y[i]) * Math.min(1, dt * 8);
      this.ox[i] = this.x[i];
      this.oy[i] = this.y[i];
    }

    this.tailPhase += dt * 2.6;
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkDur = 0.14;
      this.blinkTimer = 2.8;
    }
    if (this.blinkDur > 0) this.blinkDur = Math.max(0, this.blinkDur - dt);

    var earTargetL = -0.14 + Math.sin(idleTime * 2.1) * 0.06;
    var earTargetR = 0.14 - Math.sin(idleTime * 2.1) * 0.06;
    this.earL.vel += ((earTargetL - this.earL.ang) * 52 - this.earL.vel * 6.5) * dt;
    this.earL.ang += this.earL.vel * dt;
    this.earR.vel += ((earTargetR - this.earR.ang) * 52 - this.earR.vel * 6.5) * dt;
    this.earR.ang += this.earR.vel * dt;

    // 首屏轻戳后的唤醒计时回落（让首屏戳糯叽也能立刻睁眼嘟嘴再慢慢打盹）
    if (this.moodTimer > 0) {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
      if (this.moodTimer === 0) this.mood = 'sleepy';
    }

    this._updateBodyAnchors(dt, false);
  };

  // 固定步长主更新（dt <= 1/30，拆 6 子步）
  MochiPhysics.prototype.step = function (rawDt, elapsedSec, actIndex, callbacks) {
    var dt = Math.min(rawDt, 1 / 30);
    if (dt <= 0) return;

    // 1. 游移炭芯更新
    var actSpeed = actIndex === 0 ? 0.65 : (actIndex === 1 ? 1.0 : 1.32);
    for (var e = 0; e < this.embers.length; e++) {
      var em = this.embers[e];
      em.angle += em.speed * actSpeed * dt;
      var rad = em.dist + Math.sin(elapsedSec * 0.9 + em.phase) * 12;
      em.x = Math.cos(em.angle) * rad;
      em.y = Math.sin(em.angle) * rad * 0.84;
    }

    // 炭火自然回归基准，海苔 5s 锁焦倒计时
    var targetFire = actIndex === 0 ? 0.62 : (actIndex === 1 ? 0.78 : 0.94);
    this.firePower += (targetFire - this.firePower) * dt * 0.18;
    if (this.noriLockTimer > 0) {
      this.noriLockTimer = Math.max(0, this.noriLockTimer - dt);
    }

    // 冷硬抗阻计时更新
    if (this.coldResistTimer > 0) {
      this.coldResistTimer = Math.max(0, this.coldResistTimer - dt);
      this.coldResistPhase += dt * 66;
      if (this.coldResistTimer === 0) {
        // 弹性回弹收尾
        this.earL.vel += 9;
        this.earR.vel -= 9;
        if (callbacks && callbacks.onColdResistSnap) {
          callbacks.onColdResistSnap();
        }
      }
    }

    // 拉丝抬升窗口平滑过渡（拎起时软体明显离网，让下方 5-6 根油润黏连奶丝 100% 清晰可见！）
    var targetLift = (this.stretchActive && !this.flipActive)
      ? Math.min(48, Math.max(0, (this.stretchRatio - 1.02) * 38))
      : 0;
    this.stretchLift += (targetLift - this.stretchLift) * Math.min(1, dt * 16);
    if (this.stretchLift < 0.05 && !this.stretchActive) this.stretchLift = 0;

    // 2. 2.5D 立体翻面动画更新（含烟火旋风真双段连续空翻）
    if (this.flipActive) {
      this.flipTime += dt;
      var p = Math.min(1, this.flipTime / this.flipDuration);

      if (this.flipStages === 2) {
        // 真两段连续空翻：一段 180° 腾空 + 空中蒸汽火箭二段 360° 炫技空翻（共 3 次正反翻转，落回另一面继续匀烤）
        if (p < 0.48) {
          var s1 = p / 0.48;
          var th1 = s1 * Math.PI;
          this.flipHeight = Math.sin(th1) * this.flipPeakH * 0.88;
          this.flipScaleY = Math.max(0.16, Math.abs(Math.cos(th1)));
          this.flipSideH = 19 * Math.sin(th1);
          if (this.flipSwapStage < 1 && s1 >= 0.5) {
            this.flipSwapStage = 1;
            this.showingBack = !this.showingBack;
          }
        } else {
          if (!this.flipStage2Fired) {
            this.flipStage2Fired = true;
            // 二段空中火箭匀焦 +0.08（带 bake < 0.76 保护，绝不侵占豆粉救火定位）
            for (var rk = 0; rk < RING_N; rk++) {
              if (this.bakeFront[rk] < 0.76) this.bakeFront[rk] = Math.min(0.76, this.bakeFront[rk] + 0.08);
              if (this.bakeBack[rk] < 0.76) this.bakeBack[rk] = Math.min(0.76, this.bakeBack[rk] + 0.08);
            }
            this.earL.vel -= 14;
            this.earR.vel += 14;
            if (callbacks && callbacks.onRocketStage2) {
              callbacks.onRocketStage2(this.cx, this.cy);
            }
          }
          var s2 = (p - 0.48) / 0.52;
          var th2 = s2 * Math.PI;
          // 二段更高腾空 + 快速双翻（2π 旋转）
          this.flipHeight = 16 + Math.sin(th2) * this.flipPeakH * 1.06;
          this.flipScaleY = Math.max(0.16, Math.abs(Math.cos(s2 * Math.PI * 2)));
          this.flipSideH = 20 * Math.abs(Math.sin(s2 * Math.PI * 2));
          if (this.flipSwapStage < 2 && s2 >= 0.25) {
            this.flipSwapStage = 2;
            this.showingBack = !this.showingBack;
          }
          if (this.flipSwapStage < 3 && s2 >= 0.75) {
            this.flipSwapStage = 3;
            this.showingBack = !this.showingBack;
          }
        }
      } else {
        var theta = p * Math.PI;
        this.flipHeight = Math.sin(theta) * this.flipPeakH;
        this.flipScaleY = Math.max(0.18, Math.abs(Math.cos(theta)));
        this.flipSideH = 18 * Math.sin(theta);

        if (!this.flipSwapped && p >= 0.5) {
          this.flipSwapped = true;
          this.showingBack = !this.showingBack;
        }
      }

      if (p >= 1) {
        this.flipActive = false;
        this.flipStages = 1;
        this.flipHeight = 0;
        this.flipScaleY = 1;
        this.flipSideH = 0;
        this.landBounceT = this.landBounceDur;
        this.earL.vel -= 13;
        this.earR.vel += 13;
        if (callbacks && callbacks.onLand) callbacks.onLand(this.cx, this.cy);
      }
    } else if (this.landBounceT > 0) {
      this.landBounceT = Math.max(0, this.landBounceT - dt);
      if (this.landBounceT === 0 && this.extraBounces > 0) {
        this.extraBounces -= 1;
        this.landBounceT = this.landBounceDur * 0.72;
        if (callbacks && callbacks.onLand) callbacks.onLand(this.cx, this.cy);
      }
    }

    // 3. 热量传导与底面焦化
    var botArr = this.getBottomBakeArray();
    var topArr = this.getVisibleBakeArray();
    var sumTemp = 0;
    var sumTop = 0;
    var sumBot = 0;
    var maxB = 0;
    var maxNodeTemp = 0;

    var matchaSlow = this.hasFilling('matcha') ? 0.65 : 1.0;
    var azukiFast = this.hasFilling('azuki') ? 1.24 : 1.0;
    var butterEven = this.hasFilling('butter') ? 1.12 : 1.0;
    var actHeatMul = actIndex === 0 ? 0.92 : (actIndex === 1 ? 1.18 : 1.38);
    var deltaBakeSum = 0;

    for (var i = 0; i < RING_N; i++) {
      var localHeat = 0.20 * this.firePower;
      if (!this.flipActive) {
        for (var m = 0; m < this.embers.length; m++) {
          var emb = this.embers[m];
          var d2 = (this.x[i] - emb.x) * (this.x[i] - emb.x) + (this.y[i] - emb.y) * (this.y[i] - emb.y);
          var inf = Math.exp(-d2 / (2 * emb.radius * emb.radius));
          localHeat += inf * emb.strength * this.firePower * 0.92;
        }
      }
      var frozenByLock = false;
      for (var lb = 0; lb < MAX_BUBBLES; lb++) {
        var bu = this.bubbles[lb];
        if (bu.active && bu.locked) {
          var diffIdx = Math.abs(i - bu.nodeIdx);
          if (diffIdx <= 3 || diffIdx >= RING_N - 3) {
            frozenByLock = true;
            break;
          }
        }
      }

      if (!frozenByLock) {
        var targetT = Math.min(1.0, localHeat * actHeatMul);
        var rate = targetT > this.temp[i] ? 0.66 : 0.26;
        this.temp[i] += (targetT - this.temp[i]) * Math.min(1, dt * rate);

        if (!this.flipActive && this.noriLockTimer <= 0 && this.temp[i] > 0.24) {
          var bakeRate = (this.temp[i] - 0.20) * 0.0365 * actHeatMul * matchaSlow * azukiFast * butterEven;
          var prevB = botArr[i];
          botArr[i] = Math.min(1.0, prevB + bakeRate * dt);
          deltaBakeSum += (botArr[i] - prevB);
        }
      }

      sumTemp += this.temp[i];
      sumTop += topArr[i];
      sumBot += botArr[i];
      if (topArr[i] > maxB) maxB = topArr[i];
      if (botArr[i] > maxB) maxB = botArr[i];
      if (this.temp[i] > maxNodeTemp) maxNodeTemp = this.temp[i];
    }
    if (deltaBakeSum > 0) {
      this.bakeSinceFlip += deltaBakeSum / RING_N;
    }

    // 邻接热扩散（黄油匀热更强）
    var diffK = this.hasFilling('butter') ? 0.14 : 0.06;
    for (var di = 0; di < RING_N; di++) {
      var prev = (di + RING_N - 1) % RING_N;
      var next = (di + 1) % RING_N;
      var avgN = (botArr[prev] + botArr[next]) * 0.5;
      botArr[di] += (avgN - botArr[di]) * diffK * dt;
    }

    var avgTemp = sumTemp / RING_N;
    this.avgBakeTop = sumTop / RING_N;
    this.avgBakeBot = sumBot / RING_N;
    this.maxBake = maxB;
    // 冷硬期持续约 2.5-3.5s（贴炭烤暖或揉抚后平滑转为温软可拉丝，手感层次分明）
    var targetSoft = Math.min(1.0, Math.max(0, (avgTemp - 0.15) * 1.48 + (this.avgBakeTop + this.avgBakeBot) * 0.95));
    if (targetSoft > this.softness) {
      this.softness += (targetSoft - this.softness) * Math.min(1, dt * 0.72);
    }

    // 4. 鼓泡生长与锁泡窗口更新
    this._updateBubbles(dt, avgTemp, actIndex, callbacks, elapsedSec);

    // 5. 6 子步 PBD/Verlet 软体网格解算 + 实时软体锚点同步
    this._solveSoftBody(dt, avgTemp);
    // 首屏轻戳后的唤醒计时回落（让首屏戳糯叽也能立刻睁眼嘟嘴再慢慢打盹）
    if (this.moodTimer > 0) {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
      if (this.moodTimer === 0) this.mood = 'sleepy';
    }

    this._updateBodyAnchors(dt, false);

    // 6. 次级弹簧动画（双耳、短尾、视线、眨眼、8 态表情）
    this._updateCharacterLife(dt, elapsedSec, maxNodeTemp, callbacks);
  };

  MochiPhysics.prototype._updateBubbles = function (dt, avgTemp, actIndex, callbacks, elapsedSec) {
    var azukiMul = (this.hasFilling('azuki') || (this.alchemyCombo && this.alchemyCombo.id === 'caramel_lava')) ? 1.55 : 1.0;
    this.bubbleCooldown -= dt * azukiMul * (actIndex === 0 ? 0.82 : 1.15);

    var activeCount = 0;
    var hasUnlocked = false;
    for (var i = 0; i < MAX_BUBBLES; i++) {
      var b = this.bubbles[i];
      if (!b.active) continue;
      activeCount++;
      this.syncBubbleWorldPos(b);
      if (b.locked) {
        b.lockTimer -= dt;
        if (b.lockTimer <= 0) {
          b.locked = false;
          b.pendingIngredient = null;
          b.active = false;
        }
        continue;
      }
      hasUnlocked = true;
      var localT = this.temp[b.nodeIdx];
      b.radius += b.growthRate * (0.45 + localT * 0.85) * dt;
      if (b.radius >= b.maxRadius) {
        b.active = false;
        var bot = this.getBottomBakeArray();
        bot[b.nodeIdx] = Math.min(1.0, bot[b.nodeIdx] + 0.04);
        if (callbacks && callbacks.onBubbleAutoBurst) {
          callbacks.onBubbleAutoBurst(b.wx, b.wy);
        }
      }
    }

    // 首泡稳稳在约 4.0~4.5 秒冒出，确保开局引导及时触发且宽容易封
    var readyForFirst = !this.firstBubbleSpawned && (elapsedSec || 0) >= 4.0;
    var readyForNormal = this.firstBubbleSpawned && this.bubbleCooldown <= 0 && (avgTemp > 0.24 || this.softness > 0.24);
    if (!this.flipActive && activeCount < 3 && (readyForFirst || readyForNormal)) {
      var hotIdx = Math.floor(Math.random() * RING_N);
      var bestT = -1;
      for (var k = 0; k < 6; k++) {
        var cand = Math.floor(Math.random() * RING_N);
        if (this.temp[cand] > bestT) {
          bestT = this.temp[cand];
          hotIdx = cand;
        }
      }
      for (var s = 0; s < MAX_BUBBLES; s++) {
        var slot = this.bubbles[s];
        if (!slot.active) {
          var isFirstGuideBub = !this.firstBubbleSpawned && this.sealed.length === 0;
          this.firstBubbleSpawned = true;
          slot.active = true;
          slot.nodeIdx = isFirstGuideBub ? 20 : hotIdx;
          slot.localR = isFirstGuideBub ? 0.44 : (0.42 + Math.random() * 0.26);
          slot.radius = isFirstGuideBub ? 8.0 : 5.5;
          slot.maxRadius = isFirstGuideBub ? 22.0 : (17.5 + Math.random() * 4.5);
          slot.growthRate = isFirstGuideBub ? 1.05 : (2.0 + Math.random() * 1.0);
          slot.locked = false;
          slot.lockedOnce = false;
          slot.lockTimer = 0;
          slot.lockMax = 4.2;
          slot.pendingIngredient = null;
          this.syncBubbleWorldPos(slot);
          this.bubbleCooldown = 2.6 + Math.random() * 1.6;
          if (!hasUnlocked && this.mood !== 'panic' && this.mood !== 'cheer') {
            this.setMood('puff', 0.85);
          }
          if (callbacks && callbacks.onBubbleSpawn) callbacks.onBubbleSpawn(isFirstGuideBub);
          break;
        }
      }
    }
  };

  MochiPhysics.prototype._solveSoftBody = function (dt, avgTemp) {
    var subDt = dt / SUBSTEPS;
    var N = RING_N;
    var R0 = this.R0;

    // 刚度随温度从冷硬 1.0*k0 降至软糯 0.38*k0（手感对比更鲜明！）
    var tempNorm = Math.max(0, Math.min(1, this.softness));
    var kStiff = 1.0 - 0.62 * tempNorm;
    var edgeStiff = 0.32 + 0.32 * kStiff;
    var bendStiff = 0.13 + 0.23 * kStiff;

    // 蒸汽内压随烤温抬升（云朵舒芙蕾 +20%）
    var souffleBoost = (this.alchemyCombo && this.alchemyCombo.id === 'cloud_souffle') ? 1.20 : 1.0;
    var puffScale = (1.0 + avgTemp * 0.10 + (this.avgBakeTop + this.avgBakeBot) * 0.05) * Math.sqrt(souffleBoost);
    var targetArea = Math.PI * R0 * R0 * 0.94 * puffScale * puffScale;
    var restEdge = 2 * R0 * Math.sin(Math.PI / N) * puffScale;
    var restBend = 2 * R0 * Math.sin((2 * Math.PI) / N) * puffScale;
    var minRadius = 0.44 * R0;

    var isSlippery = this.hasFilling('butter') || (this.alchemyCombo && this.alchemyCombo.id === 'caramel_lava');
    var damping = isSlippery ? 0.955 : 0.912;

    // 预计算拉伸方向向量（支持左/右/上任意外缘斜上拎边）
    var pullUx = 0, pullUy = -1, pullTx = 1, pullTy = 0;
    if (this.stretchActive && !this.flipActive) {
      var pdx = this.stretchPullX - this.cx;
      var pdy = this.stretchPullY - this.cy;
      var pLen = Math.hypot(pdx, pdy) || 1;
      pullUx = pdx / pLen;
      pullUy = pdy / pLen;
      pullTx = -pullUy;
      pullTy = pullUx;
      this.stretchDirX = pullUx;
      this.stretchDirY = pullUy;
    }

    var maxStretchR = R0 * (this.hasFilling('cheese') ? 2.95 : 2.55);
    var stepAng = (Math.PI * 2) / N;
    var maxAngDev = stepAng * 0.44;

    for (var s = 0; s < SUBSTEPS; s++) {
      // Verlet 积分 + 软体归心弹性
      for (var i = 0; i < N; i++) {
        var vx = (this.x[i] - this.ox[i]) * damping;
        var vy = (this.y[i] - this.oy[i]) * damping;
        this.ox[i] = this.x[i];
        this.oy[i] = this.y[i];
        this.x[i] += vx;
        this.y[i] += vy;

        var ang = i * stepAng;
        var goalX = this.cx + Math.cos(ang) * R0 * puffScale;
        var goalY = this.cy + Math.sin(ang) * R0 * 0.94 * puffScale;
        var homeK = (0.042 + 0.058 * kStiff) * (subDt * 60);
        if (this.stretchActive) homeK *= 0.62;
        var clampK = homeK > 0.22 ? 0.22 : homeK;
        this.x[i] += (goalX - this.x[i]) * clampK;
        this.y[i] += (goalY - this.y[i]) * clampK;
      }

      // 动态外缘拎边抻丝（沿任意拉拽方向拉起抓点邻域，同时对侧略黏烤网）
      if (this.stretchActive && !this.flipActive) {
        var anchor = this.stretchAnchorIdx;
        for (var k = -4; k <= 4; k++) {
          var idx = (anchor + k + N) % N;
          var w = Math.exp(-(k * k) / 4.8);
          var tx = this.stretchPullX + pullTx * (k * 6.4) - pullUx * (Math.abs(k) * 3.4);
          var ty = this.stretchPullY + pullTy * (k * 6.4) - pullUy * (Math.abs(k) * 3.4);
          this.x[idx] += (tx - this.x[idx]) * 0.40 * w;
          this.y[idx] += (ty - this.y[idx]) * 0.40 * w;
        }
        // 对侧烤网柔顺宽幅微黏连，保持饱满圆润的麻薯下腹弧线（绝不捏出尖角）
        var oppAnchor = (anchor + (N >> 1)) % N;
        var stickX = this.cx - pullUx * R0 * 0.50;
        var stickY = this.cy - pullUy * R0 * 0.48;
        for (var ok = -3; ok <= 3; ok++) {
          var oidx = (oppAnchor + ok + N) % N;
          var ow = Math.exp(-(ok * ok) / 9.5);
          var otx = stickX + pullTx * (ok * 12.0);
          var oty = stickY + pullTy * (ok * 12.0);
          this.x[oidx] += (otx - this.x[oidx]) * 0.045 * ow;
          this.y[oidx] += (oty - this.y[oidx]) * 0.045 * ow;
        }
      } else if (this.coldResistTimer > 0 && !this.flipActive) {
        // 第一幕冷硬期：0.26s 弹性扯不动抗阻微颤（绝不静默拖走）
        var cIdx = this.coldResistIdx;
        var quiver = Math.sin(this.coldResistPhase) * 2.6;
        var resistPull = 9.5 * (this.coldResistTimer / 0.26);
        for (var ck = -2; ck <= 2; ck++) {
          var ci = (cIdx + ck + N) % N;
          var cw = Math.exp(-(ck * ck) / 2.2);
          var ca = ci * stepAng;
          var cGoalX = this.cx + Math.cos(ca) * R0 + this.coldResistDirX * resistPull + (-this.coldResistDirY) * quiver;
          var cGoalY = this.cy + Math.sin(ca) * R0 * 0.94 + this.coldResistDirY * resistPull + this.coldResistDirX * quiver;
          this.x[ci] += (cGoalX - this.x[ci]) * 0.32 * cw;
          this.y[ci] += (cGoalY - this.y[ci]) * 0.32 * cw;
        }
      }

      // 约束 1：边长弹性约束
      for (var e = 0; e < N; e++) {
        var eNext = (e + 1) % N;
        var dx = this.x[eNext] - this.x[e];
        var dy = this.y[eNext] - this.y[e];
        var d = Math.hypot(dx, dy) || 1e-5;
        var diff = (d - restEdge) / d;
        var corr = diff * 0.5 * edgeStiff;
        this.x[e] += dx * corr;
        this.y[e] += dy * corr;
        this.x[eNext] -= dx * corr;
        this.y[eNext] -= dy * corr;
      }

      // 约束 1b：隔点弯曲弹性约束
      for (var b = 0; b < N; b++) {
        var bNext = (b + 2) % N;
        var bdx = this.x[bNext] - this.x[b];
        var bdy = this.y[bNext] - this.y[b];
        var bd = Math.hypot(bdx, bdy) || 1e-5;
        var bdiff = (bd - restBend) / bd;
        var bcorr = bdiff * 0.5 * bendStiff;
        this.x[b] += bdx * bcorr;
        this.y[b] += bdy * bcorr;
        this.x[bNext] -= bdx * bcorr;
        this.y[bNext] -= bdy * bcorr;
      }

      // 约束 2：闭合有向面积梯度硬投影（带单子步最大位移钳位，防 NaN/自交）
      var area2 = 0;
      var sumGradSq = 0;
      for (var a = 0; a < N; a++) {
        var aPrev = (a + N - 1) % N;
        var aNext = (a + 1) % N;
        area2 += this.x[a] * this.y[aNext] - this.x[aNext] * this.y[a];
        var gx = 0.5 * (this.y[aNext] - this.y[aPrev]);
        var gy = 0.5 * (this.x[aPrev] - this.x[aNext]);
        this.gradX[a] = gx;
        this.gradY[a] = gy;
        sumGradSq += gx * gx + gy * gy;
      }
      var curArea = area2 * 0.5;
      var lambda = (targetArea - curArea) / (sumGradSq + 1e-6);
      var maxCorr = 5.5;
      for (var p = 0; p < N; p++) {
        var px = lambda * this.gradX[p];
        var py = lambda * this.gradY[p];
        var pm = Math.hypot(px, py);
        if (pm > maxCorr) {
          px = (px / pm) * maxCorr;
          py = (py / pm) * maxCorr;
        }
        if (isFinite(px) && isFinite(py)) {
          this.x[p] += px;
          this.y[p] += py;
        }
      }

      // 重算质心（非抻丝且非冷硬抗阻时耦合中心核）
      var sumX = 0, sumY = 0;
      for (var c = 0; c < N; c++) {
        sumX += this.x[c];
        sumY += this.y[c];
      }
      var meanX = sumX / N;
      var meanY = sumY / N;
      if (!this.stretchActive && this.coldResistTimer <= 0) {
        this.cx += (meanX - this.cx) * 0.22;
        this.cy += (meanY - this.cy) * 0.22;
      }

      // 约束 3：最小质心半径 + 极角单调序钳位（杜绝 2.65R 极限拉丝折叠自交）
      for (var r = 0; r < N; r++) {
        var rx = this.x[r] - this.cx;
        var ry = this.y[r] - this.cy;
        var rad = Math.hypot(rx, ry);
        var baseAng = r * stepAng;

        if (!isFinite(rad) || rad < 1e-4) {
          this.x[r] = this.cx + Math.cos(baseAng) * minRadius;
          this.y[r] = this.cy + Math.sin(baseAng) * minRadius;
          continue;
        }
        var clampedR = rad < minRadius ? minRadius : (rad > maxStretchR ? maxStretchR : rad);
        var curAng = Math.atan2(ry, rx);
        var delta = curAng - baseAng;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        if (delta > maxAngDev) delta = maxAngDev;
        if (delta < -maxAngDev) delta = -maxAngDev;

        var finalAng = baseAng + delta;
        this.x[r] = this.cx + Math.cos(finalAng) * clampedR;
        this.y[r] = this.cy + Math.sin(finalAng) * clampedR;
      }
    }

    // 约束中心核与全部环节点严守烤网内，杜绝悬空越界
    this.clampToGrill();
  };

  // 实时计算双耳、五官、短手、短尾的软体随动锚点（绝不被拉伸白面团吞没！）
  MochiPhysics.prototype._updateBodyAnchors = function (dt, instant) {
    var N = RING_N;
    var sumX = 0, sumY = 0;
    for (var i = 0; i < N; i++) {
      sumX += this.x[i];
      sumY += this.y[i];
    }
    var meanX = sumX / N;
    var meanY = sumY / N;

    // 质心加速度驱动双耳惯性甩动
    if (!instant && dt > 0) {
      var mvx = (meanX - this.prevMeshMeanX) / Math.max(0.008, dt);
      var mvy = (meanY - this.prevMeshMeanY) / Math.max(0.008, dt);
      var clampedVx = Math.max(-240, Math.min(240, mvx));
      var clampedVy = Math.max(-240, Math.min(240, mvy));
      this.earL.vel += (-clampedVx * 0.018 + clampedVy * 0.012) * dt * 18;
      this.earR.vel += (-clampedVx * 0.018 - clampedVy * 0.012) * dt * 18;
    }
    this.prevMeshMeanX = meanX;
    this.prevMeshMeanY = meanY;
    this.meshMeanX = meanX;
    this.meshMeanY = meanY;

    // 软体顶弧参考点（节点 17, 18, 19 平均）与质心加权，确保五官永远居于最饱满可视区
    var topX = (this.x[17] + this.x[18] + this.x[19]) / 3;
    var topY = (this.y[17] + this.y[18] + this.y[19]) / 3;
    var targetFaceX = this.stretchActive ? (meanX * 0.72 + topX * 0.28) : (this.cx * 0.42 + meanX * 0.58);
    var targetFaceY = this.stretchActive ? (meanY * 0.64 + topY * 0.36 + this.R0 * 0.24) : (this.cy * 0.42 + meanY * 0.58);

    // 焦糖双耳紧贴活体轮廓节点 15（左上 -135°）与节点 21（右上 -45°），并沿外法线微外凸
    var lNodeX = (this.x[14] * 0.2 + this.x[15] * 0.6 + this.x[16] * 0.2);
    var lNodeY = (this.y[14] * 0.2 + this.y[15] * 0.6 + this.y[16] * 0.2);
    var rNodeX = (this.x[20] * 0.2 + this.x[21] * 0.6 + this.x[22] * 0.2);
    var rNodeY = (this.y[20] * 0.2 + this.y[21] * 0.6 + this.y[22] * 0.2);

    // 耳根沿外缘方向外推 5.5px（拉丝态额外外推 3px），彻底杜绝极限拉丝被白团子吞没
    var ldx = lNodeX - meanX;
    var ldy = lNodeY - meanY;
    var lLen = Math.hypot(ldx, ldy) || 1;
    var rdx = rNodeX - meanX;
    var rdy = rNodeY - meanY;
    var rLen = Math.hypot(rdx, rdy) || 1;
    var earPush = this.stretchActive ? 8.0 : 5.0;

    var targetEarLX = lNodeX + (ldx / lLen) * earPush;
    var targetEarLY = lNodeY + (ldy / lLen) * earPush;
    var targetEarRX = rNodeX + (rdx / rLen) * earPush;
    var targetEarRY = rNodeY + (rdy / rLen) * earPush;

    // 根据局部轮廓外法线自然倾斜双耳
    var lOutAng = Math.atan2(ldy, ldx) + Math.PI * 0.5;
    var rOutAng = Math.atan2(rdy, rdx) + Math.PI * 0.5;
    while (lOutAng > Math.PI) lOutAng -= Math.PI * 2;
    while (lOutAng < -Math.PI) lOutAng += Math.PI * 2;
    while (rOutAng > Math.PI) rOutAng -= Math.PI * 2;
    while (rOutAng < -Math.PI) rOutAng += Math.PI * 2;
    var targetEarLAng = Math.max(-0.95, Math.min(0.15, lOutAng * 0.72));
    var targetEarRAng = Math.max(-0.15, Math.min(0.95, rOutAng * 0.72));

    // 小短手与翘尾跟随左右外环节点（节点 10-11、节点 1-2）
    var targetPawLX = this.x[10] * 0.45 + this.x[11] * 0.55;
    var targetPawLY = this.y[10] * 0.45 + this.y[11] * 0.55;
    var targetPawRX = this.x[1] * 0.55 + this.x[2] * 0.45;
    var targetPawRY = this.y[1] * 0.55 + this.y[2] * 0.45;
    var targetTailX = this.x[1] * 0.85 + this.x[0] * 0.15;
    var targetTailY = this.y[1] * 0.85 + this.y[0] * 0.15;

    // 面部微倾角（随左右拉扯偏转）
    var targetTilt = Math.max(-0.28, Math.min(0.28, (topX - meanX) / (this.R0 * 1.45)));

    var follow = instant ? 1.0 : Math.min(1.0, dt * 22);
    this.faceX += (targetFaceX - this.faceX) * follow;
    this.faceY += (targetFaceY - this.faceY) * follow;
    this.bodyTilt += (targetTilt - this.bodyTilt) * follow;
    this.earLX += (targetEarLX - this.earLX) * follow;
    this.earLY += (targetEarLY - this.earLY) * follow;
    this.earRX += (targetEarRX - this.earRX) * follow;
    this.earRY += (targetEarRY - this.earRY) * follow;
    this.earLAngBase += (targetEarLAng - this.earLAngBase) * follow;
    this.earRAngBase += (targetEarRAng - this.earRAngBase) * follow;
    this.pawLX += (targetPawLX - this.pawLX) * follow;
    this.pawLY += (targetPawLY - this.pawLY) * follow;
    this.pawRX += (targetPawRX - this.pawRX) * follow;
    this.pawRY += (targetPawRY - this.pawRY) * follow;
    this.tailX += (targetTailX - this.tailX) * follow;
    this.tailY += (targetTailY - this.tailY) * follow;
  };

  MochiPhysics.prototype._updateCharacterLife = function (dt, elapsedSec, maxNodeTemp, callbacks) {
    this.lookX += (this.targetLookX - this.lookX) * Math.min(1, dt * 11);
    this.lookY += (this.targetLookY - this.lookY) * Math.min(1, dt * 11);

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkDur = 0.13;
      this.blinkTimer = 2.2 + Math.random() * 2.8;
    }
    if (this.blinkDur > 0) {
      this.blinkDur = Math.max(0, this.blinkDur - dt);
    }

    var tailSpeed = this.mood === 'cheer' ? 11 : (this.mood === 'panic' ? 15 : (this.mood === 'crave' ? 9 : 3.4));
    this.tailPhase += dt * tailSpeed;

    // 焦糖琥珀双耳次级弹簧摆动（冷硬抗阻期加入高频俏皮抖耳）
    var earTargetL = 0;
    var earTargetR = 0;
    if (this.coldResistTimer > 0) {
      var shiver = Math.sin(this.coldResistPhase * 1.15) * 0.26;
      earTargetL = -0.32 + shiver;
      earTargetR = 0.32 - shiver;
    } else if (this.mood === 'panic') {
      earTargetL = -0.52; earTargetR = 0.52;
    } else if (this.mood === 'charred') {
      earTargetL = -0.70; earTargetR = 0.70;
    } else if (this.mood === 'cheer' || this.mood === 'crave') {
      earTargetL = 0.24; earTargetR = -0.24;
    } else if (this.mood === 'stretch') {
      earTargetL = 0.16 + Math.sin(elapsedSec * 22) * 0.08;
      earTargetR = -0.16 - Math.sin(elapsedSec * 22) * 0.08;
    } else if (this.mood === 'giggle') {
      earTargetL = Math.sin(elapsedSec * 18) * 0.24;
      earTargetR = -earTargetL;
    } else if (this.mood === 'sleepy') {
      earTargetL = -0.18 + Math.sin(elapsedSec * 1.8) * 0.05;
      earTargetR = 0.18 - Math.sin(elapsedSec * 1.8) * 0.05;
    }
    var kEar = 74;
    var cEar = 6.8;
    this.earL.vel += ((earTargetL - this.earL.ang) * kEar - this.earL.vel * cEar) * dt;
    this.earL.ang += this.earL.vel * dt;
    this.earR.vel += ((earTargetR - this.earR.ang) * kEar - this.earR.vel * cEar) * dt;
    this.earR.ang += this.earR.vel * dt;

    if (this.moodTimer > 0) {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
    }

    var hotDanger = ((maxNodeTemp > 0.86 && this.avgBakeBot > 0.25) && !this.flipActive && this.noriLockTimer <= 0) || this.avgBakeBot > 0.74;
    if (hotDanger) {
      this.sweatIntensity = Math.min(1, this.sweatIntensity + dt * 1.4);
    } else {
      this.sweatIntensity = Math.max(0, this.sweatIntensity - dt * 0.9);
    }

    // 周期触发第 8 态 sleepy 暖息呼噜，确保 8/8 角色声线在实机稳定必响
    if (this.mood === 'sleepy' && !this.stretchActive && !this.flipActive) {
      this.sleepyPurrTimer -= dt;
      if (this.sleepyPurrTimer <= 0) {
        this.sleepyPurrTimer = 6.2;
        if (callbacks && callbacks.onSleepy) callbacks.onSleepy();
        else if (callbacks && callbacks.onSleepyPurr) callbacks.onSleepyPurr();
      }
    }

    if (this.moodTimer <= 0) {
      if (this.stretchActive) {
        this.mood = 'stretch';
      } else if (this.maxBake >= 0.85) {
        this.mood = 'charred';
      } else if (hotDanger) {
        if (this.mood !== 'panic' && callbacks && callbacks.onPanic) callbacks.onPanic();
        this.mood = 'panic';
      } else if (this.craveTimer >= 0.5) {
        this.mood = 'crave';
      } else if (this.avgBakeTop < 0.12 && this.avgBakeBot < 0.14) {
        this.mood = 'sleepy';
      } else {
        this.mood = 'giggle';
      }
    }
  };

  global.MochiPhysics = MochiPhysics;
})(window);

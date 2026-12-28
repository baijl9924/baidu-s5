(function (global) {
  'use strict';

  var SHAFT_W = 420;
  var WALL_PAD = 14;
  var CARDBOARD_REPAIR_S = 2.75;
  var STAMP_WORDS = ['笑!', '旺!', '绝版!', '大吉!'];

  var PATCHES = [
    {
      id: 'gold_edge',
      icon: '金',
      name: '金丝弹边',
      desc: '撞壁不泄速，折返额外 +240 上升推力'
    },
    {
      id: 'anti_slip',
      icon: '锚',
      name: '防滑回针',
      desc: '免疫丝绸打滑，裁缝尺跷跷板抗翻 +60%'
    },
    {
      id: 'wide_bull',
      icon: '心',
      name: '加宽红心',
      desc: '全部红心加宽 28%，砸中震波吸金线轴'
    },
    {
      id: 'thick_cushion',
      icon: '枕',
      name: '加厚棉垫',
      desc: '即补 +1 软枕扩至3层，轻落落袋 +30%'
    },
    {
      id: 'magic_needle',
      icon: '针',
      name: '回弹神针',
      desc: '3连砸慢镜延至 420ms，救场保60%倍率'
    },
    {
      id: 'golden_needle',
      icon: '穿',
      name: '金针引线',
      desc: '过载红区提前开启，金针穿心暴击翻倍'
    },
    {
      id: 'fluff_bounce',
      icon: '云',
      name: '云棉保底',
      desc: '擦边保连给满额高弹，即落袋 +60 安全分'
    },
    {
      id: 'double_stitch',
      icon: '绣',
      name: '双线绣花',
      desc: '3连暴走每次砸红心，额外抛3枚金线轴'
    }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function KukuLevel() {
    this.platforms = [];
    this.threads = [];
    this.ribbons = [];
    this.bumpers = [];
    this.goldRings = [];
    this.maxGeneratedFloor = 0;
    this.lastY = 0;
    this.lastX = SHAFT_W * 0.5;
    this.prevLastX = SHAFT_W * 0.5;
    this.lastType = 'ironing';
    this.nextPincushionFloor = 4;
    this._rngState = 104729;
  }

  KukuLevel.prototype._rand = function () {
    this._rngState = (this._rngState * 1664525 + 1013904223) | 0;
    return ((this._rngState >>> 8) & 0xffffff) / 16777216;
  };

  KukuLevel.prototype.reset = function (seed) {
    this.platforms.length = 0;
    this.threads.length = 0;
    this.ribbons.length = 0;
    this.bumpers.length = 0;
    this.goldRings.length = 0;
    this.maxGeneratedFloor = 0;
    this.lastY = 0;
    this.lastX = SHAFT_W * 0.5;
    this.prevLastX = SHAFT_W * 0.5;
    this.lastType = 'ironing';
    this.nextPincushionFloor = 4;
    var baseSeed = (seed !== undefined && seed !== null) ? (seed >>> 0) : ((Date.now() & 0x7fffffff) >>> 0);
    this._rngState = (baseSeed ^ 0x5a17) | 0;
    if (this._rngState === 0) this._rngState = 104729;

    // Floor 0: wide starting tailor ironing board
    this.platforms.push({
      floor: 0,
      type: 'ironing',
      x: SHAFT_W * 0.5,
      baseX: SHAFT_W * 0.5,
      y: 0,
      w: 250,
      h: 18,
      bullW: 54,
      vx: 0,
      moveAmp: 0,
      moveSpeed: 0,
      movePhase: 0,
      angle: 0,
      angVel: 0,
      collapseTimer: -1,
      collapsed: false,
      broken: false,
      repairTimer: -1,
      repairAnim: 0,
      mendedCount: 0,
      silkLocked: false,
      silkLockX: 0,
      steamPhase: 0,
      steamActive: false,
      steamWarn: false,
      stampText: '',
      stampX: 0,
      stampRot: 0,
      bounceOffset: 0,
      bounceVel: 0,
      fluffAnim: 0,
      isCarnival: false,
      goldenReinforced: false
    });

    this.ensureUpToFloor(28);
  };

  function isCarnivalFloor(floor) {
    return floor > 12 && ((floor - 1) % 12) < 3;
  }

  KukuLevel.prototype._pickPlatformType = function (floor) {
    // First-30-second high-density workshop contraption showcase (guaranteed early landmarks!)
    if (floor === 3) return 'cardboard';
    if (floor === 4) {
      this.nextPincushionFloor = 10;
      return 'pincushion';
    }
    if (floor === 5) return 'seesaw';
    if (floor === 8) return 'silk';
    if (floor === 11) return 'mover';
    if (floor === 12) return 'ironing';
    // Move steam debut from 15F -> 16F so 15F (12F Carnival finale) is a guaranteed warm pincushion for safe K2 banking!
    if (floor === 16) return 'steam';

    // 12F / 24F / 36F+ 3-floor Golden Button Carnival wave (festive welcoming decks!)
    if (isCarnivalFloor(floor)) {
      var cStep = (floor - 1) % 12; // 0, 1, 2
      if (cStep === 2) {
        this.nextPincushionFloor = Math.max(this.nextPincushionFloor, floor + 5);
        return 'pincushion';
      }
      return 'ironing';
    }

    // Milestone 12F floor is always a reliable welcoming ironing board
    if (floor % 12 === 0) {
      return 'ironing';
    }

    // Guaranteed warm-yellow pincushion every 5-7 floors
    if (floor >= this.nextPincushionFloor) {
      this.nextPincushionFloor = floor + 5 + Math.floor(this._rand() * 3); // 5, 6, or 7
      return 'pincushion';
    }

    var pool = ['ironing', 'ironing'];
    if (floor >= 3 && this.lastType !== 'cardboard') {
      pool.push('cardboard', 'cardboard');
    }
    if (floor >= 5 && !(floor <= 10 && this.lastType === 'seesaw')) {
      pool.push('seesaw', 'seesaw');
    }
    if (floor >= 8) {
      pool.push('silk', 'silk');
    }
    if (floor >= 11) {
      pool.push('mover', 'mover');
    }
    if (floor >= 15) {
      pool.push('steam', 'steam');
    }

    var chosen = pool[Math.floor(this._rand() * pool.length)];
    // Hard invariant: never 2 consecutive cardboards
    if (chosen === 'cardboard' && this.lastType === 'cardboard') {
      chosen = 'ironing';
    }
    return chosen;
  };

  KukuLevel.prototype.ensureUpToFloor = function (targetFloor) {
    while (this.maxGeneratedFloor < targetFloor) {
      this._spawnNextFloor();
    }
  };

  KukuLevel.prototype._spawnNextFloor = function () {
    var floor = this.maxGeneratedFloor + 1;
    var carnival = isCarnivalFloor(floor);
    // Invariant 1: Δy in [104, 114] on Golden Carnival waves, [110, 128] normal (mean 118, < 0.66 * H_80)
    var dy = carnival ? (104 + this._rand() * 10) : (110 + this._rand() * 18);
    var y = this.lastY - dy;

    var type = this._pickPlatformType(floor);

    // Invariant 3: smooth width shrink clamping at w_min = 82 (bullW >= 30) after floor 60
    var progress = clamp(floor / 60, 0, 1);
    var baseW = 148 - progress * 66; // 148 -> 82
    var w = Math.max(82, Math.round(baseW));
    if (type === 'pincushion') {
      w = Math.max(120, Math.round(baseW + 24));
    } else if (type === 'seesaw') {
      w = Math.max(108, Math.round(baseW + 12));
    } else if (type === 'steam') {
      w = Math.max(96, Math.round(baseW + 4));
    }
    if (carnival) {
      w = Math.max(w, Math.round(baseW + 16));
    }

    var bullW = Math.max(30, Math.round(48 - progress * 18)); // 48 -> 30
    if (carnival) {
      bullW = Math.min(Math.round(w * 0.72), Math.round(bullW * 1.35));
    }

    // Invariant 1: x in [78, 342], |Δx| <= 198, and zero overlap into walnut wood rails
    var railSafeMin = Math.max(78, WALL_PAD + Math.ceil(w * 0.5) + 4);
    var railSafeMax = Math.min(342, SHAFT_W - WALL_PAD - Math.ceil(w * 0.5) - 4);
    var minX = Math.max(railSafeMin, this.lastX - 190);
    var maxX = Math.min(railSafeMax, this.lastX + 190);
    if (type === 'mover') {
      minX = Math.max(115, minX);
      maxX = Math.min(305, maxX);
    }

    var x = minX + this._rand() * Math.max(1, maxX - minX);
    // Avoid vertical stacking (prevents blind straight-up max-pull bypass)
    var minHorizStep = floor <= 8 ? 82 : 76;
    if (Math.abs(x - this.lastX) < minHorizStep) {
      var shift = minHorizStep + 10 + this._rand() * 54;
      if (this.lastX >= SHAFT_W * 0.5) {
        x = Math.max(minX, this.lastX - shift);
      } else {
        x = Math.min(maxX, this.lastX + shift);
      }
    }
    // Also discourage exact 2-floor alternating alignment right over prevLastX
    if (floor >= 2 && Math.abs(x - this.prevLastX) < 38) {
      var altDir = x >= SHAFT_W * 0.5 ? -1 : 1;
      var candX = clamp(x + altDir * 48, minX, maxX);
      if (Math.abs(candX - this.lastX) >= 64) {
        x = candX;
      }
    }
    x = clamp(x, railSafeMin, railSafeMax);
    if (Math.abs(x - this.lastX) > 198) {
      x = clamp(this.lastX + (x > this.lastX ? 198 : -198), railSafeMin, railSafeMax);
    }

    var moveAmp = 0;
    var moveSpeed = 0;
    var movePhase = this._rand() * Math.PI * 2;
    if (type === 'mover') {
      var halfSpace = Math.min(x - (WALL_PAD + w * 0.5 + 8), (SHAFT_W - WALL_PAD - w * 0.5 - 8) - x);
      moveAmp = clamp(Math.min(72, halfSpace), 30, 72);
      moveSpeed = 1.28 + Math.min(0.95, floor * 0.015);
    }

    var plat = {
      floor: floor,
      type: type,
      x: x,
      baseX: x,
      y: y,
      w: w,
      h: type === 'pincushion' ? 22 : (type === 'seesaw' ? 14 : 18),
      bullW: bullW,
      vx: 0,
      moveAmp: moveAmp,
      moveSpeed: moveSpeed,
      movePhase: movePhase,
      angle: 0,
      angVel: 0,
      collapseTimer: -1,
      collapsed: false,
      broken: false,
      repairTimer: -1,
      repairAnim: 0,
      mendedCount: 0,
      silkLocked: false,
      silkLockX: 0,
      steamPhase: this._rand() * 2.4,
      steamActive: false,
      steamWarn: false,
      stampText: '',
      stampX: 0,
      stampRot: 0,
      bounceOffset: 0,
      bounceVel: 0,
      fluffAnim: 0,
      isCarnival: carnival,
      goldenReinforced: false
    };

    this.platforms.push(plat);

    // 12F / 24F / 36F Golden Button Carnival wave: dense 3-spool golden arc on every carnival floor!
    if (carnival) {
      for (var cs = 0; cs < 3; cs++) {
        var frac = (cs + 1) / 4; // 0.25, 0.50, 0.75
        var arcX = clamp(this.lastX + (x - this.lastX) * frac + Math.sin(frac * Math.PI) * (cs === 1 ? 0 : (x >= this.lastX ? -12 : 12)), 48, SHAFT_W - 48);
        var arcY = y + dy * (1 - frac) - Math.sin(frac * Math.PI) * 18;
        this.threads.push({
          x: arcX,
          y: arcY,
          baseY: arcY,
          phase: this._rand() * Math.PI * 2 + cs * 0.9,
          collected: false,
          floor: floor,
          isGoldCarnival: true
        });
      }
    } else if (floor >= 2 && (floor % 20 !== 0) && this._rand() < 0.48) {
      // Spawn enticing golden embroidery thread spool along jump arc (~48% chance; keep 20F/40F Gold Ring center clear!)
      var midX = clamp((this.lastX + x) * 0.5 + (this._rand() - 0.5) * 44, 52, SHAFT_W - 52);
      var midY = y + dy * 0.44;
      this.threads.push({
        x: midX,
        y: midY,
        baseY: midY,
        phase: this._rand() * Math.PI * 2,
        collected: false,
        floor: floor,
        isGoldCarnival: false
      });
    }

    // Every 12 floors: red silk ribbon milestone banner with customer expression order!
    // 12F ALWAYS requests iconic upside-down cry face (︵); 24F requests smile (◡); 36F+ strongly favors cry (68%)!
    if (floor % 12 === 0) {
      var wantSmile = floor === 12 ? false : (floor === 24 ? true : (this._rand() < 0.32));
      this.ribbons.push({
        floor: floor,
        y: y - 24,
        wantSmile: wantSmile,
        torn: false,
        tearAnim: 0
      });
    }

    // Every 20 floors (20F, 40F, 60F...): Boss Inspection Rotating Golden Embroidery Ring ("老板抽检 · 金绣环"!)
    if (floor > 0 && floor % 20 === 0) {
      var ringX = clamp((this.lastX + x) * 0.5, 96, SHAFT_W - 96);
      var ringY = y + dy * 0.55;
      this.goldRings.push({
        x: ringX,
        y: ringY,
        floor: floor,
        rx: 34,
        ry: 20,
        phase: this._rand() * Math.PI * 2,
        passed: false,
        burstAnim: 0
      });
    } else if (floor >= 18) {
      // 18F+ Embossed Brass Giant Button Bumpers (guaranteed debut at 18F; 1-2 mid-air bumpers after!)
      var bumperCount = 0;
      if (floor === 18) {
        bumperCount = 1;
      } else if (carnival) {
        bumperCount = this._rand() < 0.52 ? 1 : 0;
      } else if (this._rand() < 0.62) {
        bumperCount = (floor >= 22 && this._rand() < 0.48) ? 2 : 1;
      }

      if (bumperCount === 1) {
        var bMidX = (this.lastX + x) * 0.5;
        var flankDir = bMidX >= SHAFT_W * 0.5 ? -1 : 1;
        var bX = clamp(bMidX + flankDir * (28 + this._rand() * 44), WALL_PAD + 44, SHAFT_W - WALL_PAD - 44);
        var bY = y + dy * 0.50;
        this.bumpers.push({
          x: bX,
          y: bY,
          r: 16,
          floor: floor,
          hitCooldown: 0,
          hitCount: 0,
          pulse: 0,
          spinPhase: this._rand() * Math.PI * 2,
          spoolsDropped: false
        });
      } else if (bumperCount === 2) {
        var leftBx = clamp(WALL_PAD + 56 + this._rand() * 76, WALL_PAD + 44, SHAFT_W * 0.5 - 48);
        var rightBx = clamp(SHAFT_W * 0.5 + 48 + this._rand() * 76, SHAFT_W * 0.5 + 48, SHAFT_W - WALL_PAD - 44);
        var midBy = y + dy * 0.50;
        this.bumpers.push({
          x: leftBx,
          y: midBy - 9,
          r: 16,
          floor: floor,
          hitCooldown: 0,
          hitCount: 0,
          pulse: 0,
          spinPhase: this._rand() * Math.PI * 2,
          spoolsDropped: false
        });
        this.bumpers.push({
          x: rightBx,
          y: midBy + 9,
          r: 16,
          floor: floor,
          hitCooldown: 0,
          hitCount: 0,
          pulse: 0,
          spinPhase: this._rand() * Math.PI * 2 + 1.4,
          spoolsDropped: false
        });
      }
    }

    this.maxGeneratedFloor = floor;
    this.lastY = y;
    this.prevLastX = this.lastX;
    this.lastX = x;
    this.lastType = type;
  };

  KukuLevel.prototype.stampPlatform = function (plat, hitX, comboIdx, customWord) {
    if (!plat) return;
    var word = customWord || STAMP_WORDS[Math.min(STAMP_WORDS.length - 1, Math.floor((comboIdx || 0) / 2))];
    plat.stampText = word;
    plat.stampX = clamp(hitX - plat.x, -plat.w * 0.34, plat.w * 0.34);
    plat.stampRot = ((plat.floor * 17) % 11 - 5) * 0.035;
    plat.bounceVel = 155;
  };

  // Spawn 3 bonus golden embroidery spools along an inviting fan (for "双线绣花" double_stitch patch in Frenzy!)
  KukuLevel.prototype.spawnBonusSpools = function (cx, cy, floor) {
    var offsets = [
      { dx: -36, dy: -36 },
      { dx: 0,   dy: -68 },
      { dx: 36,  dy: -36 }
    ];
    for (var i = 0; i < offsets.length; i++) {
      var sx = clamp(cx + offsets[i].dx, WALL_PAD + 28, SHAFT_W - WALL_PAD - 28);
      var sy = cy + offsets[i].dy;
      this.threads.push({
        x: sx,
        y: sy,
        baseY: sy,
        phase: i * 1.1,
        collected: false,
        floor: floor || 0,
        isGoldCarnival: true
      });
    }
  };

  // Spawn 2 collectible golden embroidery spools popped cleanly from an 18F+ Brass Button Bumper hit!
  KukuLevel.prototype.spawnBumperSpools = function (bx, by, floor) {
    var offsets = [
      { dx: -36, dy: -42 },
      { dx: 36,  dy: -42 }
    ];
    for (var i = 0; i < offsets.length; i++) {
      var sx = clamp(bx + offsets[i].dx, WALL_PAD + 28, SHAFT_W - WALL_PAD - 28);
      var sy = by + offsets[i].dy;
      this.threads.push({
        x: sx,
        y: sy,
        baseY: sy,
        phase: i * 1.5,
        collected: false,
        floor: floor || 18,
        isGoldCarnival: true
      });
    }
  };

  KukuLevel.prototype.triggerPincushionFluff = function (plat) {
    if (!plat) return;
    plat.bounceVel = Math.max(plat.bounceVel, 215);
    plat.fluffAnim = 1.0;
  };

  KukuLevel.prototype.breakCardboard = function (plat, isCollapse) {
    if (!plat || plat.type !== 'cardboard') return;
    if (isCollapse) {
      plat.collapsed = true;
    } else {
      plat.broken = true;
    }
    plat.collapseTimer = -1;
    plat.repairTimer = CARDBOARD_REPAIR_S;
    plat.repairAnim = 0;
  };

  KukuLevel.prototype.repairAllCardboards = function () {
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      if (p.type === 'cardboard' && (p.broken || p.collapsed)) {
        p.broken = false;
        p.collapsed = false;
        p.collapseTimer = -1;
        p.repairTimer = -1;
        p.repairAnim = 1.0;
        p.bounceOffset = 0;
        p.bounceVel = -145;
        p.mendedCount += 1;
      }
    }
  };

  KukuLevel.prototype.update = function (simDt, realDt, pruneBelowY, onCardboardCollapse, onCardboardRepair) {
    var sdt = simDt || 0;
    var rdt = realDt || 0;

    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      if (p.broken || p.collapsed) {
        // Broken/collapsed corrugated cardboard automatically re-stitches after 2.75s (prevents 2-floor soft-locks!)
        if (p.type === 'cardboard') {
          if (p.repairTimer < 0) {
            p.repairTimer = CARDBOARD_REPAIR_S;
          }
          p.repairTimer -= sdt;
          if (p.repairTimer <= 0) {
            p.broken = false;
            p.collapsed = false;
            p.collapseTimer = -1;
            p.repairTimer = -1;
            p.repairAnim = 1.0;
            p.bounceOffset = 0;
            p.bounceVel = -145;
            p.mendedCount += 1;
            if (onCardboardRepair) onCardboardRepair(p);
          }
        }
        continue;
      }

      // Tactile vertical spring recoil when slammed or landed on
      if (Math.abs(p.bounceOffset) > 0.05 || Math.abs(p.bounceVel) > 0.05) {
        var bAcc = -320 * p.bounceOffset - 18 * p.bounceVel;
        p.bounceVel += bAcc * rdt;
        p.bounceOffset = clamp(p.bounceOffset + p.bounceVel * rdt, -6, 12);
      } else {
        p.bounceOffset = 0;
        p.bounceVel = 0;
      }

      if (p.fluffAnim > 0) {
        p.fluffAnim = Math.max(0, p.fluffAnim - rdt * 2.1);
      }
      if (p.repairAnim > 0) {
        p.repairAnim = Math.max(0, p.repairAnim - rdt * 2.8);
      }

      // Sliding sewing presser foot platform
      if (p.type === 'mover' && p.moveAmp > 0) {
        var prevX = p.x;
        p.movePhase += p.moveSpeed * sdt;
        p.x = p.baseX + Math.sin(p.movePhase) * p.moveAmp;
        p.vx = sdt > 0.0005 ? (p.x - prevX) / sdt : 0;
      } else {
        p.vx = 0;
      }

      // Seesaw brass ruler restoring angular spring
      if (p.type === 'seesaw') {
        var angAcc = -18 * p.angle - 3.6 * p.angVel;
        p.angVel += angAcc * sdt;
        p.angle = clamp(p.angle + p.angVel * sdt, -0.58, 0.58);
      }

      // Corrugated cardboard soft-step collapse countdown -> auto-stitches back after 2.75s
      if (p.type === 'cardboard' && p.collapseTimer >= 0) {
        p.collapseTimer -= sdt;
        if (p.collapseTimer <= 0) {
          this.breakCardboard(p, true);
          if (onCardboardCollapse) onCardboardCollapse(p);
        }
      }

      // Steam iron 2.4s pressure cycle (always smooth in sim time)
      if (p.type === 'steam') {
        p.steamPhase = (p.steamPhase + sdt) % 2.4;
        p.steamWarn = p.steamPhase >= 1.50 && p.steamPhase < 1.85;
        p.steamActive = p.steamPhase >= 1.85;
      }
    }

    // Bobbing golden embroidery spools
    for (var j = 0; j < this.threads.length; j++) {
      var th = this.threads[j];
      if (!th.collected) {
        th.phase += rdt * 3.4;
        th.y = th.baseY + Math.sin(th.phase) * 4.5;
      }
    }

    // Milestone ribbons tear animation
    for (var r = 0; r < this.ribbons.length; r++) {
      var rb = this.ribbons[r];
      if (rb.torn && rb.tearAnim < 1) {
        rb.tearAnim = Math.min(1, rb.tearAnim + rdt * 2.2);
      }
    }

    // 18F+ Brass Giant Button Bumpers recoil & gleam
    for (var bi = 0; bi < this.bumpers.length; bi++) {
      var bm = this.bumpers[bi];
      bm.spinPhase += rdt * 2.6;
      if (bm.hitCooldown > 0) bm.hitCooldown = Math.max(0, bm.hitCooldown - rdt);
      if (bm.pulse > 0) bm.pulse = Math.max(0, bm.pulse - rdt * 2.8);
    }

    // 20F / 40F Boss Inspection Golden Embroidery Rings spin & dissolve
    for (var gi = 0; gi < this.goldRings.length; gi++) {
      var gr = this.goldRings[gi];
      gr.phase += rdt * 2.5;
      if (gr.passed && gr.burstAnim > 0) {
        gr.burstAnim = Math.max(0, gr.burstAnim - rdt * 1.9);
      }
    }

    // Prune far-below elements for long endless runs (keep recent buffer cleanly)
    if (pruneBelowY !== undefined) {
      while (this.platforms.length > 0 && this.platforms[0].y > pruneBelowY + 420) {
        this.platforms.shift();
      }
      while (this.threads.length > 0 && (this.threads[0].collected || this.threads[0].baseY > pruneBelowY + 420)) {
        this.threads.shift();
      }
      while (this.bumpers.length > 0 && this.bumpers[0].y > pruneBelowY + 420) {
        this.bumpers.shift();
      }
      while (this.goldRings.length > 0 && (this.goldRings[0].y > pruneBelowY + 420 || (this.goldRings[0].passed && this.goldRings[0].burstAnim <= 0))) {
        this.goldRings.shift();
      }
    }
  };

  KukuLevel.prototype.getSurfaceYAt = function (plat, x) {
    var baseY = plat.y + plat.bounceOffset;
    if (plat.type === 'seesaw' && Math.abs(plat.angle) > 0.001) {
      return baseY + Math.tan(plat.angle) * (x - plat.x);
    }
    return baseY;
  };

  KukuLevel.prototype.getBullseyeWidth = function (plat, hasWideBull, openingBoost) {
    var mult = (hasWideBull ? 1.28 : 1.0) * (openingBoost ? 1.5 : 1.0);
    var cap = Math.max(plat.bullW, Math.round(plat.w * 0.78));
    return Math.min(plat.bullW * mult, cap);
  };

  // --- Rich Tactile Tailor Workshop Platform Rendering ---
  KukuLevel.prototype.draw = function (ctx, textures, camY, viewH, hasWideBull, highestSlammedFloor, beatPhase, viewScale, boostFloorLimit) {
    var topLim = camY - 120;
    var botLim = camY + viewH + 120;
    var scale = viewScale || 1;
    var boostLimit = boostFloorLimit || 0;
    var beatPulse = (beatPhase !== undefined && beatPhase !== null && beatPhase >= 0)
      ? Math.pow(Math.max(0, 1 - beatPhase * 3.0), 2)
      : 0;

    // 1. Draw 12F Red Silk Milestone Ribbons (fade cleanly across top HUD 64..84px!)
    for (var r = 0; r < this.ribbons.length; r++) {
      var rb = this.ribbons[r];
      if (rb.y < topLim || rb.y > botLim) continue;
      this._drawRibbon(ctx, rb, camY, scale);
    }

    // 2. Draw Platforms (including ghost sewing-stitch regeneration preview for broken cardboard!)
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      if (p.y < topLim || p.y > botLim) continue;
      if (p.broken || p.collapsed) {
        if (p.type === 'cardboard' && p.repairTimer > 0) {
          var repairProg = clamp(1 - p.repairTimer / CARDBOARD_REPAIR_S, 0, 1);
          this._drawCardboardRepairing(ctx, p, repairProg);
        }
        continue;
      }
      var openBoost = p.floor >= 1 && p.floor <= boostLimit;
      this._drawPlatform(ctx, textures, p, hasWideBull, highestSlammedFloor, beatPulse, camY, scale, openBoost);
    }

    // 3. Draw 18F+ Embossed Brass Giant Button Bumpers
    for (var b = 0; b < this.bumpers.length; b++) {
      var bm = this.bumpers[b];
      if (bm.y < topLim || bm.y > botLim) continue;
      this._drawBrassBumper(ctx, textures, bm, beatPulse);
    }

    // 4. Draw 20F / 40F Boss Inspection Rotating Golden Embroidery Rings
    for (var g = 0; g < this.goldRings.length; g++) {
      var gr = this.goldRings[g];
      if (gr.passed && gr.burstAnim <= 0) continue;
      if (gr.y < topLim || gr.y > botLim) continue;
      this._drawGoldRing(ctx, textures, gr, camY, scale);
    }

    // 5. Draw Golden Embroidery Thread Spools
    for (var j = 0; j < this.threads.length; j++) {
      var th = this.threads[j];
      if (th.collected) continue;
      if (th.y < topLim || th.y > botLim) continue;
      this._drawThreadSpool(ctx, textures, th);
    }
  };

  KukuLevel.prototype._drawRibbon = function (ctx, rb, camY, scale) {
    var screenY = (rb.y - (camY || 0)) * (scale || 1);
    if (screenY < 60) return;
    var hudFade = screenY < 86 ? Math.max(0, Math.min(1, (screenY - 60) / 26)) : 1;
    ctx.save();
    ctx.globalAlpha = hudFade;
    if (!rb.torn) {
      // Stretched festive red silk ribbon across shaft
      ctx.fillStyle = '#D83A2E';
      ctx.fillRect(WALL_PAD, rb.y - 7, SHAFT_W - WALL_PAD * 2, 14);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, rb.y - 4);
      ctx.lineTo(SHAFT_W - WALL_PAD, rb.y - 4);
      ctx.moveTo(WALL_PAD, rb.y + 4);
      ctx.lineTo(SHAFT_W - WALL_PAD, rb.y + 4);
      ctx.stroke();

      // Center satin customer-order badge (clearly calls out CRY ︵ vs SMILE ◡ order!)
      var wantCry = !rb.wantSmile;
      var badgeW = 148;
      ctx.fillStyle = wantCry ? '#EAF7FF' : '#FFF6E0';
      ctx.strokeStyle = wantCry ? '#1F6D99' : '#241612';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(SHAFT_W * 0.5 - badgeW * 0.5, rb.y - 12, badgeW, 24, 6) : ctx.rect(SHAFT_W * 0.5 - badgeW * 0.5, rb.y - 12, badgeW, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = wantCry ? '#12537A' : '#B82118';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var ribTxt = rb.floor + '层客单 · ' + (wantCry ? '点名要哭脸 ︵' : '点名要笑脸 ◡');
      ctx.fillText(ribTxt, SHAFT_W * 0.5, rb.y + 0.5);
    } else if (rb.tearAnim < 1) {
      // Two halves fluttering aside after tearing
      var t = rb.tearAnim;
      var drop = t * 54;
      var span = (SHAFT_W * 0.5 - WALL_PAD) * (1 - t * 0.35);
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#D83A2E';
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, rb.y - 6);
      ctx.quadraticCurveTo(WALL_PAD + span * 0.5, rb.y + drop * 0.4, WALL_PAD + span, rb.y + drop);
      ctx.lineTo(WALL_PAD + span, rb.y + drop + 12);
      ctx.quadraticCurveTo(WALL_PAD + span * 0.5, rb.y + drop * 0.4 + 12, WALL_PAD, rb.y + 6);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(SHAFT_W - WALL_PAD, rb.y - 6);
      ctx.quadraticCurveTo(SHAFT_W - WALL_PAD - span * 0.5, rb.y + drop * 0.4, SHAFT_W - WALL_PAD - span, rb.y + drop);
      ctx.lineTo(SHAFT_W - WALL_PAD - span, rb.y + drop + 12);
      ctx.quadraticCurveTo(SHAFT_W - WALL_PAD - span * 0.5, rb.y + drop * 0.4 + 12, SHAFT_W - WALL_PAD, rb.y + 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  KukuLevel.prototype._drawCardboardRepairing = function (ctx, p, prog) {
    var hw = p.w * 0.5;
    var readyPulse = prog > 0.84 ? (0.5 + 0.5 * Math.sin(prog * Math.PI * 18)) : 0;
    var fillW = p.w * prog;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 1. Faint dashed blueprint outline (clearly non-solid while sewing back together!)
    ctx.fillStyle = 'rgba(217, 167, 106, ' + (0.14 + 0.14 * prog).toFixed(3) + ')';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 3) : ctx.rect(-hw, 0, p.w, p.h);
    ctx.fill();

    // 2. Progressive left-to-right stitched kraft fill + corrugated inner flutes
    if (fillW > 2) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-hw, -1, fillW, p.h + 2);
      ctx.clip();

      ctx.fillStyle = 'rgba(217, 167, 106, ' + (0.28 + 0.44 * prog).toFixed(3) + ')';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 3) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();

      ctx.strokeStyle = 'rgba(122, 77, 34, ' + (0.25 + 0.42 * prog).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (var wx = -hw + 5; wx < hw - 5; wx += 8) {
        ctx.moveTo(wx, 14);
        ctx.lineTo(wx + 4, 6.5);
        ctx.lineTo(wx + 8, 14);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 3. Dashed tailor-chalk perimeter outline (warms to bright gold just before snapping solid)
    if (ctx.setLineDash) ctx.setLineDash([5, 4]);
    ctx.strokeStyle = readyPulse > 0.05
      ? ('rgba(255, 224, 130, ' + (0.70 + 0.28 * readyPulse).toFixed(3) + ')')
      : ('rgba(250, 240, 220, ' + (0.42 + 0.34 * prog).toFixed(3) + ')');
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 3) : ctx.rect(-hw, 0, p.w, p.h);
    ctx.stroke();
    if (ctx.setLineDash) ctx.setLineDash([]);

    // 4. Advancing golden backstitch seam + bobbing tiny tailor needle
    var seamStart = -hw + 5;
    var seamEnd = seamStart + Math.max(0, (p.w - 10) * prog);
    if (seamEnd > seamStart + 2) {
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (var sx = seamStart; sx < seamEnd - 2; sx += 10) {
        ctx.moveTo(sx, 9);
        ctx.lineTo(Math.min(seamEnd, sx + 6), 9);
      }
      ctx.stroke();
    }

    // Tiny golden-eyed silver sewing needle bobbing cleanly along the active stitch frontier
    var needleBob = Math.sin(prog * Math.PI * 16) * 4.5;
    var nx = seamEnd;
    var ny = 7 - Math.abs(needleBob);
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nx, ny + 4);
    ctx.lineTo(nx + 7, ny - 8);
    ctx.stroke();
    ctx.fillStyle = '#FFD166';
    ctx.beginPath();
    ctx.arc(nx + 7.5, ny - 8.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  KukuLevel.prototype._drawPlatform = function (ctx, textures, p, hasWideBull, highestSlammedFloor, beatPulse, camY, viewScale, openBoost) {
    var py = p.y + p.bounceOffset;
    var hw = p.w * 0.5;
    var bullW = this.getBullseyeWidth(p, hasWideBull, openBoost);
    var alreadySlammed = p.floor <= highestSlammedFloor && p.floor > 0;

    // Mover twin brass rails across shaft
    if (p.type === 'mover') {
      ctx.strokeStyle = 'rgba(226, 180, 78, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(WALL_PAD, py + 7);
      ctx.lineTo(SHAFT_W - WALL_PAD, py + 7);
      ctx.moveTo(WALL_PAD, py + 13);
      ctx.lineTo(SHAFT_W - WALL_PAD, py + 13);
      ctx.stroke();
    }

    // Steam iron billowing jet column (drawn behind platform deck)
    if (p.type === 'steam') {
      if (p.steamActive) {
        var jetH = 110;
        var g = ctx.createLinearGradient(p.x, py, p.x, py - jetH);
        g.addColorStop(0, 'rgba(255, 252, 245, 0.88)');
        g.addColorStop(0.55, 'rgba(226, 242, 248, 0.45)');
        g.addColorStop(1, 'rgba(226, 242, 248, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x - p.w * 0.34, py - jetH, p.w * 0.68, jetH);
        // Rising white steam puffs
        ctx.fillStyle = 'rgba(255, 252, 245, 0.72)';
        for (var s = 0; s < 4; s++) {
          var frac = ((p.steamPhase * 4.5 + s * 0.25) % 1);
          var sy = py - frac * jetH;
          var sx = p.x + Math.sin(frac * 9 + s * 2) * (p.w * 0.22);
          ctx.beginPath();
          ctx.arc(sx, sy, 8 + frac * 10, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (p.steamWarn) {
        // Pre-eruption white hiss wisps
        ctx.fillStyle = 'rgba(255, 245, 220, 0.55)';
        for (var w2 = -1; w2 <= 1; w2++) {
          var wy = py - 8 - ((p.steamPhase * 30 + w2 * 7) % 16);
          ctx.beginPath();
          ctx.arc(p.x + w2 * 18, wy, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.save();
    ctx.translate(p.x, py);
    if (p.type === 'seesaw') {
      ctx.rotate(p.angle);
    }
    if (p.type === 'cardboard' && p.collapseTimer >= 0) {
      ctx.translate((Math.sin(p.collapseTimer * 65)) * 2.5, 0);
    }
    if (p.type === 'cardboard' && p.repairAnim > 0) {
      var rPop = Math.sin(p.repairAnim * Math.PI);
      ctx.translate(0, p.h * 0.5);
      ctx.scale(1 + rPop * 0.11, 1 - rPop * 0.14);
      ctx.translate(0, -p.h * 0.5);
    }

    // Rich two-layer soft offset drop shadow onto green cutting mat (Yoshi's Crafted World tactile elevation!)
    ctx.fillStyle = 'rgba(7, 15, 11, 0.22)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-hw + 5, 8, p.w, p.h + 2, 6) : ctx.rect(-hw + 5, 8, p.w, p.h + 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(10, 18, 14, 0.36)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-hw + 2.5, 4.5, p.w, p.h + 1, 5) : ctx.rect(-hw + 2.5, 4.5, p.w, p.h + 1);
    ctx.fill();

    if (p.type === 'ironing') {
      // 3D beveled birch-wood underside edge lip + warm wooden board (#DFB887) + cream linen top (#F4E9D2)
      ctx.fillStyle = '#AD814F';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 8, p.w - 2, p.h - 4, 5) : ctx.rect(-hw + 1, 8, p.w - 2, p.h - 4);
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#DFB887';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 5, p.w, p.h - 5, 5) : ctx.rect(-hw, 5, p.w, p.h - 5);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Padded cream linen fabric cover with top specular sheen & hand-sewn blanket edge stitches
      ctx.fillStyle = p.isCarnival ? '#FFF5DC' : '#F4E9D2';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, 10.5, 5) : ctx.rect(-hw, 0, p.w, 10.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 248, 0.55)';
      ctx.fillRect(-hw + 6, 1.5, p.w - 12, 2);

      // Handcrafted fabric blanket-stitch pips along side thickness seam
      ctx.strokeStyle = p.isCarnival ? 'rgba(216, 152, 28, 0.85)' : 'rgba(196, 86, 62, 0.62)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (var stx = -hw + 9; stx <= hw - 13; stx += 12) {
        ctx.moveTo(stx, 7.6);
        ctx.lineTo(stx + 6, 7.6);
      }
      ctx.stroke();

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse, p.isCarnival);
    } else if (p.type === 'pincushion') {
      // Cozy warm yellow pincushion (#F2C55C) with 3D quilted bolster side-band + fluffy cotton recoil + red tassels
      ctx.save();
      if (p.fluffAnim > 0) {
        var puff = Math.sin(p.fluffAnim * Math.PI * 2.5) * p.fluffAnim;
        ctx.translate(0, p.h * 0.5);
        ctx.scale(1 + puff * 0.13, 1 - puff * 0.18);
        ctx.translate(0, -p.h * 0.5);
      }
      // Thick underside ochre bolster skirt
      ctx.fillStyle = '#C9932B';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 5, p.w - 2, p.h - 2, 10) : ctx.rect(-hw + 1, 5, p.w - 2, p.h - 2);
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = p.fluffAnim > 0.05 ? '#F7D474' : '#F2C55C';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, -2, p.w, p.h - 1, 10) : ctx.rect(-hw, -2, p.w, p.h - 1);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Plush fabric top highlight
      ctx.fillStyle = 'rgba(255, 250, 224, 0.45)';
      ctx.fillRect(-hw + 12, 0, p.w - 24, 2.2);

      // Quilted cross-stitch lines + piped cream blanket stitches along lower cushion seam
      ctx.strokeStyle = 'rgba(164, 108, 22, 0.48)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (var qx = -hw + 16; qx <= hw - 16; qx += 22) {
        ctx.moveTo(qx - 6, 1);
        ctx.lineTo(qx + 6, p.h - 5);
        ctx.moveTo(qx + 6, 1);
        ctx.lineTo(qx - 6, p.h - 5);
      }
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 246, 214, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var pqx = -hw + 12; pqx <= hw - 16; pqx += 14) {
        ctx.moveTo(pqx, p.h - 4.5);
        ctx.lineTo(pqx + 6, p.h - 4.5);
      }
      ctx.stroke();

      // Crimson corner tassels (spring outward subtly during fluffy bounce!)
      var tasselLift = p.fluffAnim > 0 ? Math.sin(p.fluffAnim * Math.PI * 3) * 3.5 * p.fluffAnim : 0;
      ctx.fillStyle = '#D83A2E';
      var corners = [[-hw + 2, 10 - tasselLift], [hw - 2, 10 - tasselLift]];
      for (var c = 0; c < 2; c++) {
        ctx.beginPath();
        ctx.arc(corners[c][0], corners[c][1], 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Subtle embroidered warm-cotton "+15%" tag at lower-right rim (readable diegetic identity!)
      if (p.w >= 116) {
        ctx.fillStyle = '#FFF6D6';
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(hw - 35, 5, 28, 12, 3) : ctx.rect(hw - 35, 5, 28, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#B82118';
        ctx.font = '900 8px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+15%', hw - 21, 11.5);
      }

      this._drawBullseye(ctx, bullW, -2, alreadySlammed, beatPulse, p.isCarnival);
      ctx.restore();
    } else if (p.type === 'cardboard') {
      // Thick twin-wall corrugated kraft cardboard (#D9A76A) with dark underside lip + wave flutes + tear notch
      ctx.fillStyle = '#9D6A36';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 5, p.w - 2, p.h - 2, 3) : ctx.rect(-hw + 1, 5, p.w - 2, p.h - 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = p.goldenReinforced ? '#E8BF72' : '#D9A76A';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 3) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Top kraft linerboard highlight
      ctx.fillStyle = 'rgba(255, 240, 210, 0.35)';
      ctx.fillRect(-hw + 3, 1.5, p.w - 6, 2);

      // Corrugated inner wave band
      ctx.strokeStyle = '#7A4D22';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var wx = -hw + 5; wx < hw - 5; wx += 8) {
        ctx.moveTo(wx, 14);
        ctx.lineTo(wx + 4, 6.5);
        ctx.lineTo(wx + 8, 14);
      }
      ctx.stroke();

      // Center tear notch + red-heart bullseye target strip ("砸爆!")
      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse, p.isCarnival);
      ctx.fillStyle = p.goldenReinforced ? '#FFD166' : '#A6241B';
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(6, 5);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();

      // Neat workshop cross-stitches on mended cardboard (visual continuity after auto-stitch respawn!)
      if (p.mendedCount > 0) {
        ctx.strokeStyle = '#FFF3C4';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (var mx = -14; mx <= 14; mx += 14) {
          ctx.moveTo(mx - 3, 11);
          ctx.lineTo(mx + 3, 16);
          ctx.moveTo(mx + 3, 11);
          ctx.lineTo(mx - 3, 16);
        }
        ctx.stroke();
      }

      // Soft warm golden stitch flash right when cardboard finishes sewing back solid
      if (p.repairAnim > 0.02) {
        ctx.save();
        ctx.globalAlpha = p.repairAnim * 0.85;
        ctx.strokeStyle = '#FFE899';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(-hw - 1.5, -1.5, p.w + 3, p.h + 3, 4) : ctx.rect(-hw - 1.5, -1.5, p.w + 3, p.h + 3);
        ctx.stroke();
        ctx.restore();
      }

      // Cracks if collapsing
      if (p.collapseTimer >= 0) {
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(-4, 9);
        ctx.lineTo(-9, 17);
        ctx.moveTo(12, 0);
        ctx.lineTo(6, 10);
        ctx.lineTo(11, 17);
        ctx.stroke();
      }
    } else if (p.type === 'seesaw') {
      // Dark walnut ruler body (#7D4D32) with 3D wood underside bevel + BOLD 6px bright brass ruler top strip (#F2C864)
      ctx.fillStyle = '#53301D';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 8, p.w - 2, p.h - 4, 3) : ctx.rect(-hw + 1, 8, p.w - 2, p.h - 4);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#7D4D32';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 5, p.w, p.h - 3, 3) : ctx.rect(-hw, 5, p.w, p.h - 3);
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Thick 6px bright brass top measurement bar + metallic specular
      ctx.fillStyle = '#F2C864';
      ctx.fillRect(-hw + 1, 0, p.w - 2, 6);
      ctx.fillStyle = 'rgba(255, 252, 232, 0.52)';
      ctx.fillRect(-hw + 2, 1, p.w - 4, 1.5);
      ctx.strokeRect(-hw + 1, 0, p.w - 2, 6);

      // Ruler graduation tick marks
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (var rx = -hw + 8; rx < hw - 6; rx += 8) {
        var tickH = (Math.round(rx) % 16 === 0) ? 5 : 3;
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx, tickH);
      }
      ctx.stroke();

      // Center brass pivot rivet (bullseye target!)
      ctx.fillStyle = '#D83A2E';
      ctx.beginPath();
      ctx.arc(0, 7, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();
      ctx.fillStyle = '#FFE38A';
      ctx.beginPath();
      ctx.arc(0, 7, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'silk') {
      // High-contrast Pearlescent Lavender Silk (#C4CCF8) with rolled satin hem thickness + white diagonal sheen
      ctx.fillStyle = '#8F9AD6';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 5, p.w - 2, p.h - 2, 6) : ctx.rect(-hw + 1, 5, p.w - 2, p.h - 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#C4CCF8';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h - 1, 6) : ctx.rect(-hw, 0, p.w, p.h - 1);
      ctx.fill();

      // Diagonal bright white satin reflection stripes
      ctx.save();
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 2, 1, p.w - 4, p.h - 3, 5) : ctx.rect(-hw + 2, 1, p.w - 4, p.h - 3);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      for (var sx = -hw - 10; sx < hw + 20; sx += 26) {
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 10, 0);
        ctx.lineTo(sx - 2, p.h);
        ctx.lineTo(sx - 12, p.h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h - 1, 6) : ctx.rect(-hw, 0, p.w, p.h - 1);
      ctx.stroke();

      // Delicate silver whip-stitches along rolled hem
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (var shx = -hw + 10; shx <= hw - 14; shx += 12) {
        ctx.moveTo(shx, p.h - 4);
        ctx.lineTo(shx + 5, p.h - 4);
      }
      ctx.stroke();

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse, p.isCarnival);

      // Golden cross-stitch lock mark once slammed!
      if (p.silkLocked) {
        ctx.strokeStyle = '#FFD166';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(p.silkLockX - 8, 2);
        ctx.lineTo(p.silkLockX + 8, 12);
        ctx.moveTo(p.silkLockX + 8, 2);
        ctx.lineTo(p.silkLockX - 8, 12);
        ctx.stroke();
      }
    } else if (p.type === 'mover') {
      // Sliding sewing machine presser-foot brushed metal deck + underside steel bevel
      ctx.fillStyle = '#8F969E';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 5, p.w - 2, p.h - 2, 4) : ctx.rect(-hw + 1, 5, p.w - 2, p.h - 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#D6D9DE';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h - 1, 4) : ctx.rect(-hw, 0, p.w, p.h - 1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(-hw + 4, 1.5, p.w - 8, 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Brass sliding rollers on sides with tiny rivet glint
      ctx.fillStyle = '#E2B44E';
      ctx.fillRect(-hw + 4, 3.5, 10, 10);
      ctx.fillRect(hw - 14, 3.5, 10, 10);
      ctx.strokeRect(-hw + 4, 3.5, 10, 10);
      ctx.strokeRect(hw - 14, 3.5, 10, 10);

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse, p.isCarnival);
    } else if (p.type === 'steam') {
      // Vintage Steam Iron Cast-Iron Soleplate underside + Polished Chrome Deck + Brass Pressure Gauge
      ctx.fillStyle = '#7A868B';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 1, 5, p.w - 2, p.h - 2, 5) : ctx.rect(-hw + 1, 5, p.w - 2, p.h - 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = p.steamActive ? '#FFF1CC' : '#C9D2D4';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h - 1, 5) : ctx.rect(-hw, 0, p.w, p.h - 1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(-hw + 6, 1.5, p.w - 12, 2);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Steam vent holes along top
      ctx.fillStyle = p.steamActive ? '#FFFFFF' : '#241612';
      for (var vx = -hw + 16; vx <= hw - 16; vx += 14) {
        ctx.beginPath();
        ctx.arc(vx, 4.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Prominent circular brass pressure gauge attached at right side
      var gx = hw - 14;
      var gy = 14;
      ctx.fillStyle = '#E2B44E';
      ctx.beginPath();
      ctx.arc(gx, gy, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = p.steamActive ? '#FF6B57' : (p.steamWarn ? '#FFD166' : '#FAF0DC');
      ctx.beginPath();
      ctx.arc(gx, gy, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Swinging gauge needle
      var needleFrac = p.steamActive ? 1.0 : clamp(p.steamPhase / 1.85, 0, 1);
      var needleAng = -Math.PI * 0.85 + needleFrac * Math.PI * 1.4;
      ctx.strokeStyle = '#B82118';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(needleAng) * 6.2, gy + Math.sin(needleAng) * 6.2);
      ctx.stroke();

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse, p.isCarnival);
    }

    // Golden Button Carnival festive twin embossed gold buttons on platform edges!
    if (p.isCarnival) {
      var btnXs = [-hw + 9, hw - 9];
      for (var bi = 0; bi < 2; bi++) {
        var bxp = btnXs[bi];
        ctx.fillStyle = '#FFD166';
        ctx.beginPath();
        ctx.arc(bxp, 9, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7A4A0B';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#7A4A0B';
        ctx.beginPath();
        ctx.arc(bxp - 1.3, 9, 0.8, 0, Math.PI * 2);
        ctx.arc(bxp + 1.3, 9, 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Overload Golden Needle Reinforced Stitch Plate (when pierced without breaking cardboard / locking silk!)
    if (p.goldenReinforced) {
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 2, 1, p.w - 4, p.h - 2, 4) : ctx.rect(-hw + 2, 1, p.w - 4, p.h - 2);
      ctx.stroke();
    }

    // Permanent tailor quality-inspection red ink stamp (笑! / 旺! / 绝版!)
    if (p.stampText) {
      ctx.save();
      ctx.translate(p.stampX, 9);
      ctx.rotate(p.stampRot);
      ctx.fillStyle = 'rgba(216, 58, 46, 0.92)';
      ctx.strokeStyle = '#FAF0DC';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-16, -9, 32, 18, 3) : ctx.rect(-16, -9, 32, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF9EE';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.stampText, 0, 0.5);
      ctx.restore();
    }

    // Floor number chalk mark (auto-flips to right side if left would clip walnut rail; fades smoothly below <84px top HUD!)
    if (p.floor > 0 && (p.floor % 5 === 0 || p.floor % 12 === 0 || p.floor === 3 || p.floor === 8 || p.floor === 11)) {
      var screenY = (py - (camY || 0)) * (viewScale || 1);
      if (screenY >= 64) {
        var fAlpha = screenY < 84 ? clamp((screenY - 64) / 20, 0, 1) : 1;
        var flipRight = (p.x - hw - 32) < WALL_PAD;
        ctx.save();
        ctx.globalAlpha = 0.72 * fAlpha;
        ctx.fillStyle = '#FAF0DC';
        ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = flipRight ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.floor + 'F', flipRight ? (hw + 6) : (-hw - 6), 8);
        ctx.restore();
      }
    }

    ctx.restore();
  };

  KukuLevel.prototype._drawBullseye = function (ctx, bullW, topY, dimmed, beatPulse, isCarnival) {
    var bh = isCarnival ? 7 : 6;
    if (isCarnival && !dimmed) {
      // Extra glowing gold-brocade outer rim for 12F/24F/36F Carnival widened red hearts!
      ctx.fillStyle = '#FFD166';
      ctx.fillRect(-bullW * 0.5 - 2.5, topY - 1.5, bullW + 5, bh + 3);
    }
    ctx.fillStyle = dimmed ? 'rgba(180, 90, 78, 0.48)' : '#D9382E';
    ctx.fillRect(-bullW * 0.5, topY, bullW, bh);
    ctx.strokeStyle = dimmed ? 'rgba(255, 209, 102, 0.45)' : (isCarnival ? '#FFF6D6' : '#FFD166');
    ctx.lineWidth = isCarnival ? 1.8 : 1.5;
    ctx.strokeRect(-bullW * 0.5, topY, bullW, bh);

    // Center gold embroidery diamond synced gently to pure-math beat phase
    if (!dimmed) {
      var dScale = (isCarnival ? 1.18 : 1.0) + (beatPulse || 0) * 0.35;
      ctx.fillStyle = '#FFE38A';
      ctx.beginPath();
      ctx.moveTo(0, topY + bh * 0.5 - 2.2 * dScale);
      ctx.lineTo(3.2 * dScale, topY + bh * 0.5);
      ctx.lineTo(0, topY + bh * 0.5 + 2.2 * dScale);
      ctx.lineTo(-3.2 * dScale, topY + bh * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  };

  KukuLevel.prototype._drawBrassBumper = function (ctx, textures, bm, beatPulse) {
    var r = bm.r;
    var bounce = bm.pulse > 0 ? (1 + Math.sin(bm.pulse * Math.PI * 2.5) * 0.24 * bm.pulse) : (1 + (beatPulse || 0) * 0.045);

    if (textures && textures.goldGlow) {
      var glowSz = (r * 3.8) * (1 + bm.pulse * 0.45);
      ctx.save();
      ctx.globalAlpha = 0.65 + bm.pulse * 0.35;
      ctx.drawImage(textures.goldGlow, bm.x - glowSz * 0.5, bm.y - glowSz * 0.5, glowSz, glowSz);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bm.x, bm.y);
    ctx.scale(bounce, bounce);

    // Tactile cutting-mat elevation shadow
    ctx.fillStyle = 'rgba(10, 18, 14, 0.36)';
    ctx.beginPath();
    ctx.arc(2.5, 4.5, r, 0, Math.PI * 2);
    ctx.fill();

    // Embossed 3D brushed-brass body dome
    var grad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, 2, 0, 0, r);
    grad.addColorStop(0, '#FFF5BF');
    grad.addColorStop(0.42, '#E8BA4E');
    grad.addColorStop(0.85, '#B67D1D');
    grad.addColorStop(1, '#84540F');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    // Inner recessed raised rim bevel
    ctx.strokeStyle = '#FFF0A8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#7A4C0C';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4.8, 0, Math.PI * 2);
    ctx.stroke();

    // 4 classic sewing button holes + vermilion cross-stitch X thread
    var ho = 4.1;
    var holes = [[-ho, -ho], [ho, -ho], [-ho, ho], [ho, ho]];
    ctx.fillStyle = '#241612';
    for (var i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(holes[i][0], holes[i][1], 1.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#D83A2E';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ho, -ho);
    ctx.lineTo(ho, ho);
    ctx.moveTo(ho, -ho);
    ctx.lineTo(-ho, ho);
    ctx.stroke();

    // Orbiting specular glint pip on brass bevel
    var gx = Math.cos(bm.spinPhase) * (r - 2.2);
    var gy = Math.sin(bm.spinPhase) * (r - 2.2);
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.arc(gx, gy, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  KukuLevel.prototype._drawGoldRing = function (ctx, textures, gr, camY, scale) {
    var screenY = (gr.y - (camY || 0)) * (scale || 1);
    var hudFade = screenY < 62 ? 0 : (screenY < 88 ? clamp((screenY - 62) / 26, 0, 1) : 1);

    ctx.save();
    if (gr.passed) {
      // Expanding golden crown halo dissolve after flying through!
      var t = 1 - clamp(gr.burstAnim, 0, 1);
      ctx.globalAlpha = clamp(gr.burstAnim, 0, 1);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 4.5 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.ellipse(gr.x, gr.y, gr.rx * (1 + t * 1.15), gr.ry * (1 + t * 1.15), 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#FFF9E0';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(gr.x, gr.y, gr.rx * (1 + t * 0.72), gr.ry * (1 + t * 0.72), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Suspended fine golden silk threads hanging from brass tack pins
    ctx.strokeStyle = 'rgba(255, 218, 118, 0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(gr.x - 10, gr.y - gr.ry - 24);
    ctx.lineTo(gr.x - 6, gr.y - gr.ry - 3);
    ctx.moveTo(gr.x + 10, gr.y - gr.ry - 24);
    ctx.lineTo(gr.x + 6, gr.y - gr.ry - 3);
    ctx.stroke();

    // Pre-baked soft radiant golden halo behind hoop
    if (textures && textures.goldGlow) {
      var glowW = gr.rx * 3.1;
      var glowH = gr.ry * 3.2;
      ctx.globalAlpha = 0.72 + Math.sin(gr.phase * 2) * 0.14;
      ctx.drawImage(textures.goldGlow, gr.x - glowW * 0.5, gr.y - glowH * 0.5, glowW, glowH);
      ctx.globalAlpha = 1;
    }

    // 3D foreshortened rotating gold embroidery hoop
    var spinScale = 0.66 + 0.34 * Math.abs(Math.cos(gr.phase));
    var rxNow = gr.rx * spinScale;
    var ryNow = gr.ry;

    // Dark ink silhouette rim
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 7.4;
    ctx.beginPath();
    ctx.ellipse(gr.x, gr.y, rxNow, ryNow, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rich gleaming gold hoop ring
    ctx.strokeStyle = '#F5BC3D';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.ellipse(gr.x, gr.y, rxNow, ryNow, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Champagne gold inner specular gleam
    ctx.strokeStyle = '#FFF6C8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(gr.x, gr.y, Math.max(4, rxNow - 1.2), Math.max(4, ryNow - 1.2), 0, 0, Math.PI * 2);
    ctx.stroke();

    // Top embroidery-hoop brass screw clasp
    ctx.fillStyle = '#E2B44E';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.6;
    ctx.fillRect(gr.x - 7, gr.y - ryNow - 7, 14, 7);
    ctx.strokeRect(gr.x - 7, gr.y - ryNow - 7, 14, 7);
    ctx.fillRect(gr.x - 11, gr.y - ryNow - 5, 22, 3);
    ctx.strokeRect(gr.x - 11, gr.y - ryNow - 5, 22, 3);

    // Orbiting luminous gold sparkle star on hoop rim
    var spAng = gr.phase * 1.8;
    var spX = gr.x + Math.cos(spAng) * rxNow;
    var spY = gr.y + Math.sin(spAng) * ryNow;
    ctx.fillStyle = '#FFFDF0';
    ctx.beginPath();
    ctx.moveTo(spX, spY - 5.5);
    ctx.lineTo(spX + 1.8, spY - 1.8);
    ctx.lineTo(spX + 5.5, spY);
    ctx.lineTo(spX + 1.8, spY + 1.8);
    ctx.lineTo(spX, spY + 5.5);
    ctx.lineTo(spX - 1.8, spY + 1.8);
    ctx.lineTo(spX - 5.5, spY);
    ctx.lineTo(spX - 1.8, spY - 1.8);
    ctx.closePath();
    ctx.fill();

    // Floating compact Boss Inspection tag cleanly below hoop (never clips 20F platform above or top HUD!)
    if (hudFade > 0.05) {
      ctx.globalAlpha = hudFade * 0.96;
      var tagY = gr.y + ryNow + 12;
      var tw = 110;
      var th = 18;
      ctx.fillStyle = 'rgba(184, 33, 24, 0.94)';
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(gr.x - tw * 0.5, tagY - th * 0.5, tw, th, 9);
      else ctx.rect(gr.x - tw * 0.5, tagY - th * 0.5, tw, th);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF8DC';
      ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gr.floor + 'F 金绣环 · ×1.5', gr.x, tagY + 0.5);
    }
    ctx.restore();
  };

  KukuLevel.prototype._drawThreadSpool = function (ctx, textures, th) {
    if (textures && textures.goldGlow) {
      ctx.drawImage(textures.goldGlow, th.x - 22, th.y - 22, 44, 44);
    }
    ctx.save();
    ctx.translate(th.x, th.y);
    ctx.rotate(Math.sin(th.phase) * 0.18);

    // Wooden spool flanges
    ctx.fillStyle = '#9E6234';
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 1.7;
    ctx.fillRect(-8, -9, 16, 3.5);
    ctx.strokeRect(-8, -9, 16, 3.5);
    ctx.fillRect(-8, 5.5, 16, 3.5);
    ctx.strokeRect(-8, 5.5, 16, 3.5);

    // Golden wound embroidery silk core
    ctx.fillStyle = '#FFD166';
    ctx.fillRect(-6, -5.5, 12, 11);
    ctx.strokeRect(-6, -5.5, 12, 11);

    // Diagonal thread highlights
    ctx.strokeStyle = '#FFF5D6';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.lineTo(4, -1);
    ctx.moveTo(-4, 1);
    ctx.lineTo(4, 3);
    ctx.stroke();

    ctx.restore();
  };

  global.KukuLevel = KukuLevel;
  global.KUKU_PATCHES = PATCHES;
})(window);

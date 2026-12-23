(function (global) {
  'use strict';

  var SHAFT_W = 420;
  var WALL_PAD = 14;
  var STAMP_WORDS = ['笑!', '旺!', '绝版!', '大吉!'];

  var PATCHES = [
    {
      id: 'gold_edge',
      icon: '金',
      name: '金丝弹边',
      desc: '撞胡桃木井壁不泄速，折返额外 +240 向上推力（每跳1次）'
    },
    {
      id: 'anti_slip',
      icon: '锚',
      name: '防滑回针',
      desc: '免疫丝绸台打滑，黄铜裁缝尺跷跷板抗倾覆 +60%'
    },
    {
      id: 'wide_bull',
      icon: '心',
      name: '加宽红心',
      desc: '全部红心宽度 +28%，砸中释放金线震波吸纳周边绣线团'
    },
    {
      id: 'thick_cushion',
      icon: '枕',
      name: '加厚棉垫',
      desc: '立刻缝补 +1 层托底软枕（上限扩至3层），轻落落袋分 +30%'
    },
    {
      id: 'magic_needle',
      icon: '针',
      name: '回弹神针',
      desc: '3连笑起慢镜选向窗扩至 420ms，软垫救场保留 60% 倍率'
    }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function KukuLevel() {
    this.platforms = [];
    this.threads = [];
    this.ribbons = [];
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
    this.maxGeneratedFloor = 0;
    this.lastY = 0;
    this.lastX = SHAFT_W * 0.5;
    this.prevLastX = SHAFT_W * 0.5;
    this.lastType = 'ironing';
    this.nextPincushionFloor = 4;
    this._rngState = (seed || (Date.now() & 0x7fffffff)) ^ 0x5a17;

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
      silkLocked: false,
      silkLockX: 0,
      steamPhase: 0,
      steamActive: false,
      steamWarn: false,
      stampText: '',
      stampX: 0,
      stampRot: 0,
      bounceOffset: 0,
      bounceVel: 0
    });

    this.ensureUpToFloor(28);
  };

  KukuLevel.prototype._pickPlatformType = function (floor) {
    // Guaranteed warm-yellow pincushion every 5-7 floors
    if (floor >= this.nextPincushionFloor) {
      this.nextPincushionFloor = floor + 5 + Math.floor(this._rand() * 3); // 5, 6, or 7
      return 'pincushion';
    }

    // Milestone 12F floor is always a reliable welcoming ironing board or pincushion
    if (floor % 12 === 0) {
      return 'ironing';
    }

    var pool = ['ironing', 'ironing', 'ironing'];
    if (floor >= 6 && this.lastType !== 'cardboard') {
      pool.push('cardboard', 'cardboard');
    }
    if (floor >= 12) {
      pool.push('seesaw', 'seesaw');
    }
    if (floor >= 18) {
      pool.push('silk', 'silk');
    }
    if (floor >= 24) {
      pool.push('mover', 'mover');
    }
    if (floor >= 30) {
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
    // Invariant 1: Δy in [110, 128] px (mean 118, < 0.66 * H_80)
    var dy = 110 + this._rand() * 18;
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

    var bullW = Math.max(30, Math.round(48 - progress * 18)); // 48 -> 30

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
      moveSpeed = 1.45 + Math.min(0.95, floor * 0.015);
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
      silkLocked: false,
      silkLockX: 0,
      steamPhase: this._rand() * 2.4,
      steamActive: false,
      steamWarn: false,
      stampText: '',
      stampX: 0,
      stampRot: 0,
      bounceOffset: 0,
      bounceVel: 0
    };

    this.platforms.push(plat);

    // Spawn enticing golden embroidery thread spool along jump arc (~48% chance)
    if (floor >= 2 && this._rand() < 0.48) {
      var midX = clamp((this.lastX + x) * 0.5 + (this._rand() - 0.5) * 44, 52, SHAFT_W - 52);
      var midY = y + dy * 0.44;
      this.threads.push({
        x: midX,
        y: midY,
        baseY: midY,
        phase: this._rand() * Math.PI * 2,
        collected: false,
        floor: floor
      });
    }

    // Every 12 floors: red silk ribbon milestone banner
    if (floor % 12 === 0) {
      this.ribbons.push({
        floor: floor,
        y: y - 24,
        torn: false,
        tearAnim: 0
      });
    }

    this.maxGeneratedFloor = floor;
    this.lastY = y;
    this.prevLastX = this.lastX;
    this.lastX = x;
    this.lastType = type;
  };

  KukuLevel.prototype.stampPlatform = function (plat, hitX, comboIdx) {
    if (!plat) return;
    var word = STAMP_WORDS[Math.min(STAMP_WORDS.length - 1, Math.floor((comboIdx || 0) / 2))];
    plat.stampText = word;
    plat.stampX = clamp(hitX - plat.x, -plat.w * 0.34, plat.w * 0.34);
    plat.stampRot = ((plat.floor * 17) % 11 - 5) * 0.035;
    plat.bounceVel = 155;
  };

  KukuLevel.prototype.update = function (simDt, realDt, pruneBelowY, onCardboardCollapse) {
    var sdt = simDt || 0;
    var rdt = realDt || 0;

    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      if (p.broken || p.collapsed) continue;

      // Tactile vertical spring recoil when slammed or landed on
      if (Math.abs(p.bounceOffset) > 0.05 || Math.abs(p.bounceVel) > 0.05) {
        var bAcc = -320 * p.bounceOffset - 18 * p.bounceVel;
        p.bounceVel += bAcc * rdt;
        p.bounceOffset = clamp(p.bounceOffset + p.bounceVel * rdt, -6, 12);
      } else {
        p.bounceOffset = 0;
        p.bounceVel = 0;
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

      // Corrugated cardboard 0.65s soft-step collapse countdown
      if (p.type === 'cardboard' && p.collapseTimer >= 0) {
        p.collapseTimer -= sdt;
        if (p.collapseTimer <= 0) {
          p.collapsed = true;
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

    // Prune far-below elements for long endless runs (keep recent buffer cleanly)
    if (pruneBelowY !== undefined) {
      while (this.platforms.length > 0 && this.platforms[0].y > pruneBelowY + 420) {
        this.platforms.shift();
      }
      while (this.threads.length > 0 && (this.threads[0].collected || this.threads[0].baseY > pruneBelowY + 420)) {
        this.threads.shift();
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

    // 2. Draw Platforms
    for (var i = 0; i < this.platforms.length; i++) {
      var p = this.platforms[i];
      if (p.broken || p.collapsed) continue;
      if (p.y < topLim || p.y > botLim) continue;
      var openBoost = p.floor >= 1 && p.floor <= boostLimit;
      this._drawPlatform(ctx, textures, p, hasWideBull, highestSlammedFloor, beatPulse, camY, scale, openBoost);
    }

    // 3. Draw Golden Embroidery Thread Spools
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

      // Center satin bow badge
      ctx.fillStyle = '#FFF6E0';
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(SHAFT_W * 0.5 - 48, rb.y - 11, 96, 22, 4) : ctx.rect(SHAFT_W * 0.5 - 48, rb.y - 11, 96, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B82118';
      ctx.font = '900 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rb.floor + '层 红绸剪彩', SHAFT_W * 0.5, rb.y + 0.5);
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

    // Soft drop shadow on cutting mat
    ctx.fillStyle = 'rgba(10, 18, 14, 0.34)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-hw + 2, 4, p.w, p.h, 5) : ctx.rect(-hw + 2, 4, p.w, p.h);
    ctx.fill();

    if (p.type === 'ironing') {
      // Warm wooden ironing board bottom (#DFB887) + cream linen top (#F4E9D2)
      ctx.fillStyle = '#DFB887';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 5, p.w, p.h - 5, 5) : ctx.rect(-hw, 5, p.w, p.h - 5);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      ctx.fillStyle = '#F4E9D2';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, 10, 5) : ctx.rect(-hw, 0, p.w, 10);
      ctx.fill();
      ctx.stroke();

      // Subtle red tailor trim stitching
      ctx.strokeStyle = 'rgba(196, 86, 62, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-hw + 8, 7.5);
      ctx.lineTo(hw - 8, 7.5);
      ctx.stroke();

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse);
    } else if (p.type === 'pincushion') {
      // Cozy warm yellow pincushion (#F2C55C) with quilted cross lines + 4 red tassels
      ctx.fillStyle = '#F2C55C';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, -2, p.w, p.h, 10) : ctx.rect(-hw, -2, p.w, p.h);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Quilted cross-stitch lines
      ctx.strokeStyle = 'rgba(164, 108, 22, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (var qx = -hw + 16; qx <= hw - 16; qx += 22) {
        ctx.moveTo(qx - 6, 1);
        ctx.lineTo(qx + 6, p.h - 4);
        ctx.moveTo(qx + 6, 1);
        ctx.lineTo(qx - 6, p.h - 4);
      }
      ctx.stroke();

      // Crimson corner tassels
      ctx.fillStyle = '#D83A2E';
      var corners = [[-hw + 2, 10], [hw - 2, 10]];
      for (var c = 0; c < 2; c++) {
        ctx.beginPath();
        ctx.arc(corners[c][0], corners[c][1], 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#241612';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      this._drawBullseye(ctx, bullW, -2, alreadySlammed, beatPulse);
    } else if (p.type === 'cardboard') {
      // Corrugated kraft cardboard (#D9A76A) + wave flutes + tear notch
      ctx.fillStyle = '#D9A76A';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 3) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Corrugated inner wave band
      ctx.strokeStyle = '#8F5F30';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (var wx = -hw + 5; wx < hw - 5; wx += 8) {
        ctx.moveTo(wx, 13);
        ctx.lineTo(wx + 4, 6);
        ctx.lineTo(wx + 8, 13);
      }
      ctx.stroke();

      // Center tear notch + red-heart bullseye target strip ("砸爆!")
      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse);
      ctx.fillStyle = '#A6241B';
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(6, 5);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();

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
      // Dark walnut ruler body (#7D4D32) + BOLD >= 5px bright brass ruler top strip (#F2C864)
      ctx.fillStyle = '#7D4D32';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 5, p.w, p.h - 3, 3) : ctx.rect(-hw, 5, p.w, p.h - 3);
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Thick 6px bright brass top measurement bar
      ctx.fillStyle = '#F2C864';
      ctx.fillRect(-hw + 1, 0, p.w - 2, 6);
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
      // High-contrast Pearlescent Lavender / Ice-Mist Silk (#C4CCF8) + crisp white diagonal satin sheen
      ctx.fillStyle = '#C4CCF8';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 6) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();

      // Diagonal bright white satin reflection stripes
      ctx.save();
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw + 2, 1, p.w - 4, p.h - 2, 5) : ctx.rect(-hw + 2, 1, p.w - 4, p.h - 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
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
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 6) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.stroke();

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse);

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
      // Sliding sewing machine presser-foot metal deck
      ctx.fillStyle = '#D6D9DE';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 4) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Brass sliding rollers on sides
      ctx.fillStyle = '#E2B44E';
      ctx.fillRect(-hw + 4, 4, 10, 10);
      ctx.fillRect(hw - 14, 4, 10, 10);
      ctx.strokeRect(-hw + 4, 4, 10, 10);
      ctx.strokeRect(hw - 14, 4, 10, 10);

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse);
    } else if (p.type === 'steam') {
      // Vintage Steam Iron Deck + Brass Pressure Gauge
      ctx.fillStyle = p.steamActive ? '#FFF1CC' : '#C9D2D4';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-hw, 0, p.w, p.h, 5) : ctx.rect(-hw, 0, p.w, p.h);
      ctx.fill();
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

      this._drawBullseye(ctx, bullW, 0, alreadySlammed, beatPulse);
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
    if (p.floor > 0 && (p.floor % 5 === 0 || p.floor % 12 === 0)) {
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

  KukuLevel.prototype._drawBullseye = function (ctx, bullW, topY, dimmed, beatPulse) {
    var bh = 6;
    ctx.fillStyle = dimmed ? 'rgba(180, 90, 78, 0.48)' : '#D9382E';
    ctx.fillRect(-bullW * 0.5, topY, bullW, bh);
    ctx.strokeStyle = dimmed ? 'rgba(255, 209, 102, 0.45)' : '#FFD166';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-bullW * 0.5, topY, bullW, bh);

    // Center gold embroidery diamond synced gently to pure-math beat phase
    if (!dimmed) {
      var dScale = 1 + (beatPulse || 0) * 0.35;
      ctx.fillStyle = '#FFE38A';
      ctx.beginPath();
      ctx.moveTo(0, topY + 3.0 - 2.2 * dScale);
      ctx.lineTo(3.2 * dScale, topY + 3.0);
      ctx.lineTo(0, topY + 3.0 + 2.2 * dScale);
      ctx.lineTo(-3.2 * dScale, topY + 3.0);
      ctx.closePath();
      ctx.fill();
    }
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

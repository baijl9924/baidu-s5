(function (global) {
  'use strict';

  var NODE_COUNT = 20;
  var TWO_PI = Math.PI * 2;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function KukuPony() {
    this.x = 210;
    this.y = -22;
    this.vx = 0;
    this.vy = 0;
    this.prevVx = 0;
    this.prevVy = 0;
    this.radius = 22;

    // 20-node radial spring-mass softbody arrays (zero per-frame GC)
    this.restX = new Float32Array(NODE_COUNT);
    this.restY = new Float32Array(NODE_COUNT);
    this.dx = new Float32Array(NODE_COUNT);
    this.dy = new Float32Array(NODE_COUNT);
    this.nvx = new Float32Array(NODE_COUNT);
    this.nvy = new Float32Array(NODE_COUNT);
    this.wx = new Float32Array(NODE_COUNT);
    this.wy = new Float32Array(NODE_COUNT);

    this._initRestShape();

    // Macro squash-stretch spring layered over the 20 nodes
    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleVx = 0;
    this.scaleVy = 0;
    this.tiltAngle = 0;
    this.tiltVel = 0;

    // Underdamped frown-to-smile spring: mouthBend in [-1, +1]
    this.mouthBend = -1.0;
    this.mouthVel = 0;
    this.mouthTarget = -1.0;

    // Secondary spring ears
    this.earL = -0.35;
    this.earLv = 0;
    this.earR = 0.35;
    this.earRv = 0;

    // 3-cluster Verlet ginger mane (3 tufts x 3 nodes = 9 nodes)
    this.maneX = new Float32Array(9);
    this.maneY = new Float32Array(9);
    this.manePx = new Float32Array(9);
    this.manePy = new Float32Array(9);

    // Lower-left hip hanging kraft multiplier tag (Verlet point mass)
    this.tagX = this.x - 24;
    this.tagY = this.y + 20;
    this.tagPx = this.tagX;
    this.tagPy = this.tagY;

    // Expressive micro-timers
    this.blinkTimer = 2.4;
    this.blinkPhase = 0;
    this.breathPhase = 0;
    this.tearJiggle = 0;
    this.tearVel = 0;
    this.dizzyTimer = 0;
    this.shyHugTimer = 0;
    this.frenzy = false;
    this.frenzyAngle = 0;
    this.facing = 1;

    // Pull & squash visual state
    this.pullX = 0;
    this.pullY = 0;
    this.pullNorm = 0;
    this.isOverload = false;
    this.isGoldenNeedleFlight = false;
    this.squashGroundY = null; // When set, flattens bottom nodes cleanly
    this.hitstopHold = false;

    // Active felt colorway palette (purely visual, 6 unlockable colorways)
    this.skin = {
      id: 'vermilion',
      bodyLight: '#EE5245',
      body: '#D83A2E',
      bodyDark: '#A9231B',
      ear: '#D83A2E',
      earInner: '#F7CFA8',
      muzzle: '#FAF0DC',
      mane: '#E58D2D',
      maneMid: '#F1A63E',
      stitch: 'rgba(250, 240, 220, 0.80)',
      cheek: 'rgba(255, 198, 178, 0.54)'
    };

    this.reset(210, -22);
  }

  KukuPony.prototype.setSkin = function (skinObj) {
    if (!skinObj) return;
    this.skin = {
      id: skinObj.id || 'vermilion',
      bodyLight: skinObj.bodyLight || '#EE5245',
      body: skinObj.body || '#D83A2E',
      bodyDark: skinObj.bodyDark || '#A9231B',
      ear: skinObj.ear || skinObj.body || '#D83A2E',
      earInner: skinObj.earInner || '#F7CFA8',
      muzzle: skinObj.muzzle || '#FAF0DC',
      mane: skinObj.mane || '#E58D2D',
      maneMid: skinObj.maneMid || '#F1A63E',
      stitch: skinObj.stitch || 'rgba(250, 240, 220, 0.80)',
      cheek: skinObj.cheek || 'rgba(255, 198, 178, 0.54)'
    };
  };

  KukuPony.prototype._initRestShape = function () {
    // Q-version big-head plush pony silhouette (~68% chubby head & cheeks)
    for (var i = 0; i < NODE_COUNT; i++) {
      var a = (i / NODE_COUNT) * TWO_PI - Math.PI * 0.5;
      var ca = Math.cos(a);
      var sa = Math.sin(a);
      // Plump lower cheeks + gently rounded plush crown
      var cheekBoost = 1 + 0.085 * Math.max(0, sa) * (1 - Math.abs(sa));
      var crownRound = sa < 0 ? 0.96 : 1.03;
      var rx = 23.4 * cheekBoost;
      var ry = 21.8 * crownRound;
      this.restX[i] = ca * rx;
      this.restY[i] = sa * ry;
    }
  };

  KukuPony.prototype.reset = function (x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.prevVx = 0;
    this.prevVy = 0;

    for (var i = 0; i < NODE_COUNT; i++) {
      this.dx[i] = 0;
      this.dy[i] = 0;
      this.nvx[i] = 0;
      this.nvy[i] = 0;
      this.wx[i] = x + this.restX[i];
      this.wy[i] = y + this.restY[i];
    }

    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleVx = 0;
    this.scaleVy = 0;
    this.tiltAngle = 0;
    this.tiltVel = 0;

    this.mouthBend = -1.0;
    this.mouthVel = 0;
    this.mouthTarget = -1.0;

    this.earL = -0.35;
    this.earLv = 0;
    this.earR = 0.35;
    this.earRv = 0;

    this.dizzyTimer = 0;
    this.shyHugTimer = 0;
    this.frenzy = false;
    this.pullX = 0;
    this.pullY = 0;
    this.pullNorm = 0;
    this.isOverload = false;
    this.isGoldenNeedleFlight = false;
    this.squashGroundY = null;
    this.hitstopHold = false;
    this.facing = 1;

    this._resetChains();
  };

  KukuPony.prototype._resetChains = function () {
    for (var t = 0; t < 3; t++) {
      var baseX = this.x + (t - 1) * 7;
      var baseY = this.y - 20;
      for (var k = 0; k < 3; k++) {
        var idx = t * 3 + k;
        this.maneX[idx] = baseX - k * 3;
        this.maneY[idx] = baseY - k * 4;
        this.manePx[idx] = this.maneX[idx];
        this.manePy[idx] = this.maneY[idx];
      }
    }
    this.tagX = this.x - 24;
    this.tagY = this.y + 22;
    this.tagPx = this.tagX;
    this.tagPy = this.tagY;
  };

  // Inject tactile softbody shock impulse (slam, bounce, wall hit, or hoop poke!)
  KukuPony.prototype.injectImpact = function (strength, dirX, dirY) {
    var s = clamp(strength || 1, 0.2, 2.2);
    var nx = dirX || 0;
    var ny = dirY === undefined ? -1 : dirY;
    var len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;

    // Macro squash orthogonal to impact direction
    if (Math.abs(ny) >= Math.abs(nx)) {
      this.scaleX = clamp(this.scaleX + 0.34 * s, 0.65, 1.48);
      this.scaleY = clamp(this.scaleY - 0.30 * s, 0.56, 1.42);
      this.scaleVx += 1.6 * s;
      this.scaleVy -= 1.4 * s;
    } else {
      this.scaleX = clamp(this.scaleX - 0.28 * s, 0.62, 1.45);
      this.scaleY = clamp(this.scaleY + 0.28 * s, 0.62, 1.45);
      this.scaleVx -= 1.4 * s;
      this.scaleVy += 1.4 * s;
    }

    // Per-node directional jelly wave
    for (var i = 0; i < NODE_COUNT; i++) {
      var rLen = Math.hypot(this.restX[i], this.restY[i]) || 1;
      var rx = this.restX[i] / rLen;
      var ry = this.restY[i] / rLen;
      var dot = rx * nx + ry * ny; // -1 on impact face, +1 on opposite face
      if (dot < -0.15) {
        // Compress impacting face inward
        this.nvx[i] += nx * 135 * s * (-dot);
        this.nvy[i] += ny * 135 * s * (-dot);
      } else {
        // Bulge sides perpendicular to impact
        var perp = 1 - Math.abs(dot);
        this.nvx[i] += rx * 105 * s * perp;
        this.nvy[i] += ry * 105 * s * perp;
      }
    }

    // Ear & teardrop jolt
    this.earLv += (ny < 0 ? 5.2 : -3.5) * s;
    this.earRv -= (ny < 0 ? 5.2 : -3.5) * s;
    this.tearVel += 12 * s;
  };

  // Poke a local point (used by settlement embroidery hoop!)
  KukuPony.prototype.pokeAt = function (localX, localY, strength) {
    var s = clamp(strength || 1, 0.3, 2.0);
    for (var i = 0; i < NODE_COUNT; i++) {
      var ex = this.restX[i] + this.dx[i] - localX;
      var ey = this.restY[i] + this.dy[i] - localY;
      var dist = Math.hypot(ex, ey) || 1;
      if (dist < 28) {
        var falloff = (1 - dist / 28);
        this.nvx[i] += (ex / dist) * 165 * s * falloff;
        this.nvy[i] += (ey / dist) * 165 * s * falloff;
      }
    }
    this.scaleVx += 1.1 * s;
    this.scaleVy -= 1.0 * s;
    this.earLv += 4.5 * s;
    this.earRv -= 4.5 * s;
    this.tearVel += 9 * s;
  };

  KukuPony.prototype.setSmile = function (wantSmile, kickVel) {
    var target = wantSmile ? 1.0 : -1.0;
    if (this.mouthTarget !== target) {
      this.mouthTarget = target;
      this.mouthVel += (wantSmile ? 6.2 : -5.5) * (kickVel || 1);
    }
  };

  // Dedicated squash-hold pose during 50ms slam hitstop (keeps pony deep pancake-squashed before stretch launch!)
  KukuPony.prototype.enterHitstopSquash = function (surfaceY, isBullseye) {
    this.hitstopHold = true;
    this.squashGroundY = surfaceY;
    this.scaleX = isBullseye ? 1.44 : 1.38;
    this.scaleY = isBullseye ? 0.58 : 0.64;
    this.scaleVx = 0.6;
    this.scaleVy = -0.5;
    this.earLv += 6.2;
    this.earRv -= 6.2;
    this.injectImpact(isBullseye ? 1.45 : 1.15, 0, -1);
  };

  KukuPony.prototype.triggerStretchLaunch = function (vx, vy) {
    var spd = Math.hypot(vx, vy);
    var boost = clamp(spd / 950, 0.35, 1.25);
    this.hitstopHold = false;
    this.scaleX = clamp(1 - 0.24 * boost, 0.72, 1.0);
    this.scaleY = clamp(1 + 0.28 * boost, 1.0, 1.34);
    this.scaleVx = -1.2 * boost;
    this.scaleVy = 1.5 * boost;
    this.earLv -= 4.5 * boost;
    this.earRv += 4.5 * boost;
    this.pullX = 0;
    this.pullY = 0;
    this.pullNorm = 0;
    this.isOverload = false;
  };

  KukuPony.prototype.update = function (dt, realDt) {
    var rdt = clamp(realDt || dt, 0.001, 0.033);
    var sdt = clamp(dt, 0, 0.033);

    this.breathPhase += rdt * 3.1;
    this.frenzyAngle += rdt * 3.4;

    if (this.dizzyTimer > 0) this.dizzyTimer = Math.max(0, this.dizzyTimer - rdt);
    if (this.shyHugTimer > 0) this.shyHugTimer = Math.max(0, this.shyHugTimer - rdt);

    // Cute periodic blink
    this.blinkTimer -= rdt;
    if (this.blinkTimer <= 0) {
      this.blinkPhase = 0.14;
      this.blinkTimer = 2.4 + (Math.sin(this.breathPhase * 3.7) * 0.5 + 0.5) * 2.2;
    }
    if (this.blinkPhase > 0) {
      this.blinkPhase = Math.max(0, this.blinkPhase - rdt);
    }

    // Acceleration for inertia coupling
    var invDt = sdt > 0.0005 ? (1 / sdt) : 0;
    var ax = clamp((this.vx - this.prevVx) * invDt, -3600, 3600);
    var ay = clamp((this.vy - this.prevVy) * invDt, -3600, 3600);
    this.prevVx = this.vx;
    this.prevVy = this.vy;

    if (Math.abs(this.vx) > 35) {
      this.facing = this.vx > 0 ? 1 : -1;
    }

    // 1. Underdamped mouthBend spring (always runs on realDt so smile snaps visibly even in slow-mo!)
    var mouthAcc = 240 * (this.mouthTarget - this.mouthBend) - 10.5 * this.mouthVel;
    this.mouthVel += mouthAcc * rdt;
    this.mouthBend = clamp(this.mouthBend + this.mouthVel * rdt, -1.35, 1.35);

    // Teardrop spring jiggle
    var tearAcc = -180 * this.tearJiggle - 10 * this.tearVel + clamp(ay * 0.0018, -6, 6);
    this.tearVel += tearAcc * rdt;
    this.tearJiggle = clamp(this.tearJiggle + this.tearVel * rdt, -3.5, 4.5);

    // 2. Macro squash-stretch spring (target gently responds to velocity & breath)
    var breath = Math.sin(this.breathPhase) * 0.025;
    var spdNorm = clamp(Math.abs(this.vy) / 1150, 0, 0.22);
    var tgtSX = 1 + breath - spdNorm * 0.65;
    var tgtSY = 1 - breath + spdNorm * 0.78;
    if (this.hitstopHold) {
      tgtSX = 1.42;
      tgtSY = 0.60;
    } else if (this.squashGroundY !== null) {
      tgtSX = 1.34;
      tgtSY = 0.68;
    }
    var sxAcc = 260 * (tgtSX - this.scaleX) - 14.5 * this.scaleVx;
    var syAcc = 260 * (tgtSY - this.scaleY) - 14.5 * this.scaleVy;
    this.scaleVx += sxAcc * rdt;
    this.scaleVy += syAcc * rdt;
    this.scaleX = clamp(this.scaleX + this.scaleVx * rdt, 0.62, 1.48);
    this.scaleY = clamp(this.scaleY + this.scaleVy * rdt, 0.56, 1.42);

    // Gentle body tilt into horizontal velocity
    var tgtTilt = clamp(this.vx / 1350, -0.32, 0.32);
    if (this.pullNorm > 0.05) {
      tgtTilt = clamp(-this.pullX * 0.22, -0.28, 0.28);
    } else if (this.hitstopHold) {
      tgtTilt = 0;
    }
    var tiltAcc = 140 * (tgtTilt - this.tiltAngle) - 14 * this.tiltVel;
    this.tiltVel += tiltAcc * rdt;
    this.tiltAngle = clamp(this.tiltAngle + this.tiltVel * rdt, -0.45, 0.45);

    // 3. Secondary spring ears (droop when crying, perk up when smiling!)
    var smileNorm = clamp((this.mouthBend + 1) * 0.5, 0, 1);
    var earBase = -0.42 + smileNorm * 0.56 + (this.frenzy ? 0.14 : 0);
    var airFlap = clamp(-this.vy * 0.00055, -0.52, 0.52);
    var earTgtL = -earBase - airFlap;
    var earTgtR = earBase + airFlap;
    this.earLv += (170 * (earTgtL - this.earL) - 11.5 * this.earLv + clamp(ax * 0.0004, -5, 5)) * rdt;
    this.earRv += (170 * (earTgtR - this.earR) - 11.5 * this.earRv + clamp(ax * 0.0004, -5, 5)) * rdt;
    this.earL = clamp(this.earL + this.earLv * rdt, -1.15, 0.85);
    this.earR = clamp(this.earR + this.earRv * rdt, -0.85, 1.15);

    // 4. 20-Node Radial + Neighbor Spring-Mass Integration (2 sub-steps for velvet stability)
    var subSteps = 2;
    var h = rdt / subSteps;
    var kRad = 290;
    var cRad = 13.5;
    var kNbr = 165;
    var pullP = this.pullNorm;
    var pDirX = this.pullX;
    var pDirY = this.pullY;
    var tremor = this.isOverload ? Math.sin(this.breathPhase * 22) * 2.1 : 0;

    for (var step = 0; step < subSteps; step++) {
      for (var i = 0; i < NODE_COUNT; i++) {
        var prev = (i + NODE_COUNT - 1) % NODE_COUNT;
        var next = (i + 1) % NODE_COUNT;

        // Target pull deformation (volume-preserving rubber plush stretch)
        var targetDx = 0;
        var targetDy = 0;
        if (pullP > 0.01) {
          var rLen = Math.hypot(this.restX[i], this.restY[i]) || 1;
          var rnx = this.restX[i] / rLen;
          var rny = this.restY[i] / rLen;
          var align = rnx * pDirX + rny * pDirY;
          if (align > 0) {
            targetDx += pDirX * align * pullP * 9.5;
            targetDy += pDirY * align * pullP * 9.5;
          } else {
            // Slight nose flattening along launch direction
            targetDx += pDirX * align * pullP * 2.6;
            targetDy += pDirY * align * pullP * 2.6;
          }
          // Pinch perpendicular waist inward
          var perp = 1 - Math.abs(align);
          targetDx -= rnx * perp * pullP * 4.4;
          targetDy -= rny * perp * pullP * 4.4;
          if (tremor !== 0) {
            targetDx += ((i & 1) ? tremor : -tremor);
            targetDy += ((i & 2) ? tremor * 0.7 : -tremor * 0.7);
          }
        }

        // Radial restoring spring + neighbor coupling + subtle inertia
        var fx = -kRad * (this.dx[i] - targetDx) - cRad * this.nvx[i]
          + kNbr * ((this.dx[prev] - this.dx[i]) + (this.dx[next] - this.dx[i]))
          - clamp(ax * 0.006, -40, 40);
        var fy = -kRad * (this.dy[i] - targetDy) - cRad * this.nvy[i]
          + kNbr * ((this.dy[prev] - this.dy[i]) + (this.dy[next] - this.dy[i]))
          - clamp(ay * 0.006, -40, 40);

        this.nvx[i] += fx * h;
        this.nvy[i] += fy * h;
        this.dx[i] = clamp(this.dx[i] + this.nvx[i] * h, -13, 13);
        this.dy[i] = clamp(this.dy[i] + this.nvy[i] * h, -13, 13);
      }
    }

    // Project 20 nodes to world coordinates with macro squash/stretch & tilt
    var cosT = Math.cos(this.tiltAngle);
    var sinT = Math.sin(this.tiltAngle);
    for (var n = 0; n < NODE_COUNT; n++) {
      var lx = (this.restX[n] + this.dx[n]) * this.scaleX;
      var ly = (this.restY[n] + this.dy[n]) * this.scaleY;
      var rxw = lx * cosT - ly * sinT;
      var ryw = lx * sinT + ly * cosT;
      var wyVal = this.y + ryw;
      if (this.squashGroundY !== null && wyVal > this.squashGroundY) {
        var overflow = wyVal - this.squashGroundY;
        wyVal = this.squashGroundY;
        rxw += (rxw >= 0 ? 1 : -1) * overflow * 0.50;
      }
      this.wx[n] = this.x + rxw;
      this.wy[n] = wyVal;
    }

    // 5. Update 3-cluster Verlet ginger mane (centered nicely between both pointy ears)
    var anchorIndices = [19, 0, 1];
    var maneLen = 4.6;
    for (var m = 0; m < 3; m++) {
      var aIdx = anchorIndices[m];
      var baseIdx = m * 3;
      this.maneX[baseIdx] = this.wx[aIdx] + (m - 1) * 1.2;
      this.maneY[baseIdx] = this.wy[aIdx] + 1.5;
      this.manePx[baseIdx] = this.maneX[baseIdx];
      this.manePy[baseIdx] = this.maneY[baseIdx];

      for (var j = 1; j < 3; j++) {
        var id = baseIdx + j;
        var mvx = (this.maneX[id] - this.manePx[id]) * 0.85;
        var mvy = (this.maneY[id] - this.manePy[id]) * 0.85;
        this.manePx[id] = this.maneX[id];
        this.manePy[id] = this.maneY[id];
        // Centered playful tuft perk + dynamic air trail
        this.maneX[id] += mvx + (m - 1) * 0.35 - clamp(this.vx * rdt * 0.14, -4, 4);
        this.maneY[id] += mvy + 200 * rdt * rdt - 0.65;
      }

      // Distance constraints (2 iterations)
      for (var iter = 0; iter < 2; iter++) {
        for (var j2 = 1; j2 < 3; j2++) {
          var id2 = baseIdx + j2;
          var pid = id2 - 1;
          var ex = this.maneX[id2] - this.maneX[pid];
          var ey = this.maneY[id2] - this.maneY[pid];
          var d = Math.hypot(ex, ey) || 0.001;
          var diff = (d - maneLen) / d;
          this.maneX[id2] -= ex * diff;
          this.maneY[id2] -= ey * diff;
        }
      }
    }

    // 6. Update lower-left hip hanging kraft multiplier tag (NEVER above head!)
    var hipX = this.wx[12] - 2;
    var hipY = this.wy[12] + 2;
    var tvx = (this.tagX - this.tagPx) * 0.88;
    var tvy = (this.tagY - this.tagPy) * 0.88;
    this.tagPx = this.tagX;
    this.tagPy = this.tagY;
    this.tagX += tvx - 18 * rdt * rdt; // gently trails toward lower-left
    this.tagY += tvy + 520 * rdt * rdt;
    var tdx = this.tagX - hipX;
    var tdy = this.tagY - hipY;
    var tDist = Math.hypot(tdx, tdy) || 0.001;
    var stringLen = 15;
    if (tDist > stringLen) {
      this.tagX = hipX + (tdx / tDist) * stringLen;
      this.tagY = hipY + (tdy / tDist) * stringLen;
    }
    // Keep tag strictly below-left of hip so it never swings over the pony's face/head
    if (this.tagY < hipY + 4) this.tagY = hipY + 4;
    if (this.tagX > this.x - 6) this.tagX = this.x - 6;
  };

  // Helper: draw smooth closed contour through the 20 world nodes
  KukuPony.prototype._traceBodyPath = function (ctx) {
    ctx.beginPath();
    var lastX = (this.wx[NODE_COUNT - 1] + this.wx[0]) * 0.5;
    var lastY = (this.wy[NODE_COUNT - 1] + this.wy[0]) * 0.5;
    ctx.moveTo(lastX, lastY);
    for (var i = 0; i < NODE_COUNT; i++) {
      var next = (i + 1) % NODE_COUNT;
      var mx = (this.wx[i] + this.wx[next]) * 0.5;
      var my = (this.wy[i] + this.wy[next]) * 0.5;
      ctx.quadraticCurveTo(this.wx[i], this.wy[i], mx, my);
    }
    ctx.closePath();
  };

  KukuPony.prototype._drawEar = function (ctx, ax, ay, angle, side) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);

    // Outer felt pointy ear (matches equipped felt colorway)
    ctx.beginPath();
    ctx.moveTo(-5.5 * side, 3);
    ctx.quadraticCurveTo(-2 * side, -14, 4.5 * side, -16);
    ctx.quadraticCurveTo(9.5 * side, -8, 6 * side, 4);
    ctx.closePath();
    ctx.fillStyle = this.skin.ear;
    ctx.fill();
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = '#241612';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Inner warm cream/blush felt inset
    ctx.beginPath();
    ctx.moveTo(-2.2 * side, 1);
    ctx.quadraticCurveTo(0.2 * side, -9, 3.6 * side, -10.5);
    ctx.quadraticCurveTo(6.2 * side, -5.5, 3.8 * side, 1.5);
    ctx.closePath();
    ctx.fillStyle = this.skin.earInner;
    ctx.fill();

    // Tiny lock stitch on ear edge
    ctx.beginPath();
    ctx.moveTo(0.5 * side, -11.5);
    ctx.lineTo(2.4 * side, -8.8);
    ctx.strokeStyle = this.skin.stitch;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
  };

  KukuPony.prototype._drawHooves = function (ctx) {
    var splay = this.dizzyTimer > 0;
    var hug = this.shyHugTimer > 0 && !splay;
    var dangle = clamp(this.vy * 0.004, -2.5, 4.0);
    var swing = Math.sin(this.breathPhase * 2.5) * (Math.abs(this.vy) > 40 ? 2.2 : 0.4);

    var spots = [
      { idx: 12, ox: -5, oy: 2, side: -1, front: false },
      { idx: 11, ox: -1, oy: 3, side: -1, front: true },
      { idx: 9, ox: 1, oy: 3, side: 1, front: true },
      { idx: 8, ox: 5, oy: 2, side: 1, front: false }
    ];

    for (var i = 0; i < spots.length; i++) {
      var sp = spots[i];
      var hx = this.wx[sp.idx] + sp.ox;
      var hy = this.wy[sp.idx] + sp.oy;
      var rot = sp.side * 0.22 + (sp.front ? swing * 0.08 : -swing * 0.08);

      if (splay) {
        hx += sp.side * (sp.front ? 6 : 9);
        hy -= sp.front ? 2 : 5;
        rot = sp.side * (sp.front ? 1.15 : 1.45);
      } else if (hug && sp.front) {
        // Shy hoof hug toward cheeks when safely banking!
        hx -= sp.side * 5;
        hy -= 9;
        rot = -sp.side * 0.85;
      } else {
        hy += dangle * 0.45;
      }

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-4.2, -2, 8.4, 9.2, 3.6) : ctx.rect(-4.2, -2, 8.4, 9.2);
      ctx.fillStyle = '#4A2B1F';
      ctx.fill();
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#241612';
      ctx.stroke();

      // Tiny cream felt ankle stitch
      ctx.strokeStyle = 'rgba(250, 240, 220, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-2.5, 1.5);
      ctx.lineTo(2.5, 1.5);
      ctx.stroke();
      ctx.restore();
    }
  };

  KukuPony.prototype._drawMane = function (ctx) {
    // 3 Verlet tufts of bright ginger felt mane
    var widths = [6.4, 7.6, 6.2];
    for (var m = 0; m < 3; m++) {
      var b = m * 3;
      var x0 = this.maneX[b];
      var y0 = this.maneY[b];
      var x1 = this.maneX[b + 1];
      var y1 = this.maneY[b + 1];
      var x2 = this.maneX[b + 2];
      var y2 = this.maneY[b + 2];

      // Dark ink outline stroke
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x1, y1, x2, y2);
      ctx.strokeStyle = '#241612';
      ctx.lineWidth = widths[m] + 4;
      ctx.stroke();

      // Warm mane felt fill (equipped colorway)
      ctx.strokeStyle = m === 1 ? this.skin.maneMid : this.skin.mane;
      ctx.lineWidth = widths[m];
      ctx.stroke();

      // Subtle inner cream highlight strand
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  };

  KukuPony.prototype._drawMultiplierTag = function (ctx, mult, pendingScore, hotNeedleFrac) {
    if ((!mult || mult <= 1) && (!pendingScore || pendingScore <= 0)) return;
    var hipX = this.wx[12] - 2;
    var hipY = this.wy[12] + 2;
    var tx = this.tagX;
    var ty = this.tagY;
    var hot = clamp(hotNeedleFrac || 0, 0, 1);

    // Stitched twine cord
    ctx.strokeStyle = hot > 0.01 ? '#FFE566' : '#FAF0DC';
    ctx.lineWidth = hot > 0.01 ? 1.9 : 1.6;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Kraft mini luggage tag anchored strictly at lower-left hip
    ctx.save();
    ctx.translate(tx, ty);
    var angle = Math.atan2(ty - hipY, tx - hipX) - Math.PI * 0.5;
    ctx.rotate(clamp(angle * 0.45, -0.45, 0.45));

    var label = '×' + (mult % 1 === 0 ? mult : mult.toFixed(1));
    var w = label.length >= 4 ? 36 : 30;
    var h = 18;
    var isRich = mult >= 3;

    // 3-Second "热针连击窗" Flowing Molten-Gold Countdown Ring orbiting the hip multiplier tag!
    if (hot > 0.01) {
      var ringCx = 0;
      var ringCy = 8.5;
      var ringRx = w * 0.5 + 6.5;
      var ringRy = 14.5;
      var startAng = -Math.PI * 0.5;
      var endAng = startAng + TWO_PI * hot;
      var urgentPulse = hot < 0.34 ? (0.82 + 0.18 * Math.sin(this.breathPhase * 18)) : 1.0;
      var arcColor = hot > 0.52 ? '#FFE566' : (hot > 0.28 ? '#FF9F1C' : '#FF5238');

      // Dark backing track ring for crisp contrast on cutting mat
      ctx.strokeStyle = 'rgba(36, 22, 18, 0.55)';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.ellipse(ringCx, ringCy, ringRx, ringRy, 0, 0, TWO_PI);
      ctx.stroke();

      // Outer molten glow halo stroke (zero shadowBlur!)
      ctx.save();
      ctx.globalAlpha = 0.38 * urgentPulse;
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(ringCx, ringCy, ringRx, ringRy, 0, startAng, endAng);
      ctx.stroke();
      ctx.restore();

      // Incandescent molten-gold active countdown sweep
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 2.7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(ringCx, ringCy, ringRx, ringRy, 0, startAng, endAng);
      ctx.stroke();

      // White-hot inner flow highlight along active ring
      ctx.strokeStyle = 'rgba(255, 253, 236, 0.82)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(ringCx, ringCy, ringRx, ringRy, 0, startAng, endAng);
      ctx.stroke();

      // Glowing molten needle spark bead riding the leading countdown tip!
      var tipX = ringCx + Math.cos(endAng) * ringRx;
      var tipY = ringCy + Math.sin(endAng) * ringRy;
      ctx.fillStyle = arcColor;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.2, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 1.5, 0, TWO_PI);
      ctx.fill();
    }

    ctx.fillStyle = isRich ? '#FFD66B' : (hot > 0.01 ? '#F7DF9A' : '#EED7A8');
    ctx.strokeStyle = hot > 0.01 ? '#B82118' : '#241612';
    ctx.lineWidth = hot > 0.01 ? 2.0 : 1.8;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5 + 4, -2);
    ctx.lineTo(w * 0.5 - 4, -2);
    ctx.lineTo(w * 0.5, 3);
    ctx.lineTo(w * 0.5, h);
    ctx.lineTo(-w * 0.5, h);
    ctx.lineTo(-w * 0.5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny brass eyelet hole
    ctx.fillStyle = '#241612';
    ctx.beginPath();
    ctx.arc(0, 2, 1.5, 0, TWO_PI);
    ctx.fill();

    // Crisp multiplier ink stamp
    ctx.fillStyle = (isRich || hot > 0.01) ? '#B82118' : '#241612';
    ctx.font = '900 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 11.5);
    ctx.restore();
  };

  KukuPony.prototype.draw = function (ctx, textures, opts) {
    opts = opts || {};
    var mult = opts.multiplier || 1;
    var pendingScore = opts.pendingScore || 0;
    var showTag = opts.showTag !== false;
    var beatPhase = opts.beatPhase;
    var beatPulse = (beatPhase !== undefined && beatPhase !== null && beatPhase >= 0)
      ? Math.pow(Math.max(0, 1 - beatPhase * 3.2), 2)
      : 0;

    // 0. Overload "Golden Needle" blazing tail flame during piercing flight / dive!
    if (this.isGoldenNeedleFlight) {
      var spd = Math.hypot(this.vx, this.vy);
      var dirX = spd > 40 ? (-this.vx / spd) : 0;
      var dirY = spd > 40 ? (-this.vy / spd) : 1;
      var tailLen = clamp(42 + spd * 0.042, 44, 88);
      var perpX = -dirY;
      var perpY = dirX;
      var flicker = Math.sin(this.breathPhase * 22) * 3.5;

      if (textures && textures.goldGlow) {
        ctx.drawImage(textures.goldGlow, this.x - 46, this.y - 46, 92, 92);
      }

      ctx.save();
      // Outer golden-crimson needle comet plume
      ctx.beginPath();
      ctx.moveTo(this.x + perpX * 15, this.y + perpY * 15);
      ctx.quadraticCurveTo(
        this.x + dirX * (tailLen * 0.55) + perpX * (8 + flicker * 0.4),
        this.y + dirY * (tailLen * 0.55) + perpY * (8 + flicker * 0.4),
        this.x + dirX * (tailLen + flicker),
        this.y + dirY * (tailLen + flicker)
      );
      ctx.quadraticCurveTo(
        this.x + dirX * (tailLen * 0.55) - perpX * (8 - flicker * 0.4),
        this.y + dirY * (tailLen * 0.55) - perpY * (8 - flicker * 0.4),
        this.x - perpX * 15,
        this.y - perpY * 15
      );
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 196, 64, 0.72)';
      ctx.fill();

      // Inner white-hot golden needle core
      ctx.beginPath();
      ctx.moveTo(this.x + perpX * 7.5, this.y + perpY * 7.5);
      ctx.lineTo(this.x + dirX * (tailLen * 0.78), this.y + dirY * (tailLen * 0.78));
      ctx.lineTo(this.x - perpX * 7.5, this.y - perpY * 7.5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 250, 224, 0.92)';
      ctx.fill();
      ctx.restore();
    } else if (this.isOverload && textures && textures.crimsonGlow) {
      // Overload red-zone charging aura while pulling at full tension!
      var ovSize = 86 + Math.sin(this.breathPhase * 18) * 6;
      ctx.drawImage(textures.crimsonGlow, this.x - ovSize * 0.5, this.y - ovSize * 0.5, ovSize, ovSize);
    }

    // 1. Golden thread frenzy halo behind pony (zero shadowBlur, rhythm-synced pulse!)
    if (this.frenzy) {
      var haloSize = 104 + beatPulse * 12;
      if (textures && textures.goldGlow) {
        ctx.drawImage(textures.goldGlow, this.x - haloSize * 0.5, this.y - haloSize * 0.5, haloSize, haloSize);
      }
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.frenzyAngle);
      ctx.strokeStyle = '#FFD166';
      ctx.lineWidth = 2.2 + beatPulse * 0.8;
      var haloR = 32 + beatPulse * 2.5;
      for (var g = 0; g < 12; g++) {
        var ga0 = (g / 12) * TWO_PI;
        var ga1 = ga0 + 0.28;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, ga0, ga1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Hanging kraft multiplier tag at lower-left hip (drawn cleanly behind/beside hip, with 3s Hot Needle ring!)
    if (showTag) {
      this._drawMultiplierTag(ctx, mult, pendingScore, opts.hotNeedleFrac || 0);
    }

    // 3. Pointy felt ears attached symmetrically at crown temples 17 (left) and 3 (right)
    this._drawEar(ctx, this.wx[17] - 1, this.wy[17] + 1, this.earL + this.tiltAngle - 0.22, -1);
    this._drawEar(ctx, this.wx[3] + 1, this.wy[3] + 1, this.earR + this.tiltAngle + 0.22, 1);

    // 4. Little hooves behind/below body
    this._drawHooves(ctx);

    // 5. 20-Node Softbody Plush Felt Body (matches equipped felt colorway)
    this._traceBodyPath(ctx);
    var bodyGrad = ctx.createRadialGradient(
      this.x - 8, this.y - 9, 4,
      this.x + 2, this.y + 4, 28
    );
    bodyGrad.addColorStop(0, this.skin.bodyLight);
    bodyGrad.addColorStop(0.62, this.skin.body);
    bodyGrad.addColorStop(1, this.skin.bodyDark);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Thick dark ink silhouette outline (#241612)
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#241612';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 6. VERTEX-LOCKED HAND-SEWN STITCHES (ZERO setLineDash!)
    ctx.strokeStyle = this.skin.stitch;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 0; i < NODE_COUNT; i++) {
      var nxt = (i + 1) % NODE_COUNT;
      var x1 = this.wx[i];
      var y1 = this.wy[i];
      var x2 = this.wx[nxt];
      var y2 = this.wy[nxt];
      var ix1 = x1 + (this.x - x1) * 0.14;
      var iy1 = y1 + (this.y - y1) * 0.14;
      var ix2 = x2 + (this.x - x2) * 0.14;
      var iy2 = y2 + (this.y - y2) * 0.14;
      ctx.moveTo(ix1 + (ix2 - ix1) * 0.20, iy1 + (iy2 - iy1) * 0.20);
      ctx.lineTo(ix1 + (ix2 - ix1) * 0.80, iy1 + (iy2 - iy1) * 0.80);
    }
    ctx.stroke();

    // 7. 3-Cluster Verlet Mane
    this._drawMane(ctx);

    // 8. Face & Iconic Upside-Down Sewn Muzzle (transforms smoothly with body squash & tilt)
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.tiltAngle);
    ctx.scale(this.scaleX, this.scaleY);

    // 8a. Original Workshop Identity: Cozy Cream-Gold Hand-Stitched Neckerchief + Tiny Brass Button + Cheek Star Patch
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-12.5, 13.0);
    ctx.quadraticCurveTo(0, 17.5, 12.5, 13.0);
    ctx.lineTo(5.6, 21.6);
    ctx.quadraticCurveTo(0, 23.8, -5.6, 21.6);
    ctx.closePath();
    ctx.fillStyle = '#FAF0DC';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    // Gold trim stitch along neckerchief edge
    ctx.strokeStyle = '#E59A2B';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-9.2, 15.2);
    ctx.quadraticCurveTo(0, 19.6, 9.2, 15.2);
    ctx.stroke();

    // Tiny embossed brass workshop button at neckerchief knot
    ctx.beginPath();
    ctx.arc(0, 17.6, 2.7, 0, TWO_PI);
    ctx.fillStyle = '#FFD166';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#5C3A16';
    ctx.stroke();
    ctx.fillStyle = '#5C3A16';
    ctx.beginPath();
    ctx.arc(-0.85, 17.6, 0.55, 0, TWO_PI);
    ctx.arc(0.85, 17.6, 0.55, 0, TWO_PI);
    ctx.fill();

    // Tiny hand-stitched mustard felt star patch on right cheek/temple (distinct original mascot mark!)
    ctx.translate(15.2, -5.8);
    ctx.rotate(0.24);
    ctx.beginPath();
    for (var sp = 0; sp < 10; sp++) {
      var sr = (sp % 2 === 0) ? 4.2 : 1.9;
      var sa = -Math.PI * 0.5 + sp * (Math.PI / 5);
      if (sp === 0) ctx.moveTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
      else ctx.lineTo(Math.cos(sa) * sr, Math.sin(sa) * sr);
    }
    ctx.closePath();
    ctx.fillStyle = '#FFD166';
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = '#7A4212';
    ctx.stroke();
    ctx.restore();

    // Subtle rosy blush cheeks when smiling, shy-hugging, OR puffed-up breath-holding in Overload Red Zone!
    if (this.isOverload && this.dizzyTimer <= 0) {
      // Puffed-out cheeks ("鼓腮憋气") holding breath at full slingshot tension!
      var puff = 1 + Math.sin(this.breathPhase * 16) * 0.08;
      ctx.fillStyle = 'rgba(255, 134, 108, 0.76)';
      ctx.strokeStyle = '#8F2018';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-13.8, 4.4, 5.6 * puff, 4.4 * puff, -0.15, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(13.8, 4.4, 5.6 * puff, 4.4 * puff, 0.15, 0, TWO_PI);
      ctx.fill();
      ctx.stroke();
      // Cute breath-puff cheek shine
      ctx.fillStyle = 'rgba(255, 245, 232, 0.62)';
      ctx.beginPath();
      ctx.arc(-15.0, 3.0, 1.5, 0, TWO_PI);
      ctx.arc(12.6, 3.0, 1.5, 0, TWO_PI);
      ctx.fill();
    } else if (this.mouthBend > 0.1 || this.shyHugTimer > 0) {
      ctx.fillStyle = this.skin.cheek;
      ctx.beginPath();
      ctx.ellipse(-13.5, 3.5, 4.2, 2.6, 0, 0, TWO_PI);
      ctx.ellipse(13.5, 3.5, 4.2, 2.6, 0, 0, TWO_PI);
      ctx.fill();
    }

    // Oversized High-Contrast Muzzle (~46% face width)
    ctx.beginPath();
    ctx.ellipse(0, 6.2, 12.6, 8.6, 0, 0, TWO_PI);
    ctx.fillStyle = this.skin.muzzle;
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = '#241612';
    ctx.stroke();

    // Tiny hand-sewn muzzle nostrils
    ctx.fillStyle = '#5C3A2E';
    ctx.beginPath();
    ctx.arc(-4.2, 2.3, 1.35, 0, TWO_PI);
    ctx.arc(4.2, 2.3, 1.35, 0, TWO_PI);
    ctx.fill();

    // Iconic 3.2px Sewn Mouth Line driven by underdamped mouthBend in [-1, +1]
    // mouthBend = -1 -> pitiful upside-down frown ︵
    // mouthBend = +1 -> triumphant wide smile ◡
    var mb = clamp(this.mouthBend, -1.25, 1.25);
    var mY = 8.4 - mb * 1.4;
    var ctrlY = mY + mb * 7.8;

    ctx.beginPath();
    ctx.moveTo(-7.2, mY);
    ctx.quadraticCurveTo(0, ctrlY, 7.2, mY);
    ctx.strokeStyle = '#241612';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Tiny cross-stitch marks locked along the mouth seam (authentic hand-sewn plush gag!)
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#241612';
    var ts = [0.25, 0.5, 0.75];
    for (var k = 0; k < 3; k++) {
      var t = ts[k];
      var u = 1 - t;
      var mx = u * u * (-7.2) + 2 * u * t * 0 + t * t * 7.2;
      var my = u * u * mY + 2 * u * t * ctrlY + t * t * mY;
      // Tangent vector of quadratic curve
      var tx = 2 * u * 7.2 + 2 * t * 7.2;
      var ty = 2 * u * (ctrlY - mY) + 2 * t * (mY - ctrlY);
      var tl = Math.hypot(tx, ty) || 1;
      var nx = -ty / tl;
      var ny = tx / tl;
      ctx.beginPath();
      ctx.moveTo(mx - nx * 2.1, my - ny * 2.1);
      ctx.lineTo(mx + nx * 2.1, my + ny * 2.1);
      ctx.stroke();
    }

    // 9. Glossy Button Eyes (Left & Right)
    var eyeXs = [-9.2, 9.2];
    var eyeY = -5.4;
    var isBlinking = this.blinkPhase > 0 && this.dizzyTimer <= 0 && !this.hitstopHold;

    for (var e = 0; e < 2; e++) {
      var ex = eyeXs[e];
      if (this.dizzyTimer > 0) {
        // Dizzy @_@ spiral button eyes on wipeout!
        ctx.fillStyle = '#1D1412';
        ctx.beginPath();
        ctx.arc(ex, eyeY, 4.7, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#FAF0DC';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        var spin = this.breathPhase * 7;
        for (var a = 0; a < 10; a++) {
          var ang = spin + a * 0.72;
          var rad = 0.5 + a * 0.36;
          var sx = ex + Math.cos(ang) * rad;
          var sy = eyeY + Math.sin(ang) * rad;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      } else if (this.hitstopHold) {
        // Exclusive comic squeeze-joy > < eyes during 50ms slam hitstop!
        var dir = e === 0 ? 1 : -1;
        ctx.strokeStyle = '#1D1412';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - dir * 3.5, eyeY - 3.0);
        ctx.lineTo(ex + dir * 2.5, eyeY);
        ctx.lineTo(ex - dir * 3.5, eyeY + 3.0);
        ctx.stroke();
      } else if (isBlinking) {
        ctx.strokeStyle = '#1D1412';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 3.8, eyeY);
        ctx.quadraticCurveTo(ex, eyeY + (mb > 0 ? -2.2 : 2.2), ex + 3.8, eyeY);
        ctx.stroke();
      } else {
        // Glossy black sewing button eye
        ctx.fillStyle = '#1D1412';
        ctx.beginPath();
        ctx.arc(ex, eyeY, 4.4, 0, TWO_PI);
        ctx.fill();

        if (this.frenzy) {
          // Golden star eyes during 3+ consecutive smile frenzy!
          ctx.fillStyle = '#FFE066';
          ctx.beginPath();
          ctx.moveTo(ex, eyeY - 3.2);
          ctx.lineTo(ex + 1.0, eyeY - 1.0);
          ctx.lineTo(ex + 3.2, eyeY);
          ctx.lineTo(ex + 1.0, eyeY + 1.0);
          ctx.lineTo(ex, eyeY + 3.2);
          ctx.lineTo(ex - 1.0, eyeY + 1.0);
          ctx.lineTo(ex - 3.2, eyeY);
          ctx.lineTo(ex - 1.0, eyeY - 1.0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Cute specular catchlight + tiny white thread glint
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ex - 1.4, eyeY - 1.5, 1.55, 0, TWO_PI);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.beginPath();
          ctx.arc(ex + 1.5, eyeY + 1.5, 0.8, 0, TWO_PI);
          ctx.fill();
        }

        // Determined angled brows when holding Overload breath, or droopy sad brows when frowning
        if (this.isOverload && this.dizzyTimer <= 0) {
          ctx.strokeStyle = '#241612';
          ctx.lineWidth = 2.1;
          ctx.lineCap = 'round';
          var ovDir = e === 0 ? -1 : 1;
          ctx.beginPath();
          ctx.moveTo(ex + ovDir * 4.0, eyeY - 7.4);
          ctx.lineTo(ex - ovDir * 3.4, eyeY - 5.2);
          ctx.stroke();
        } else if (mb < -0.15) {
          ctx.strokeStyle = '#241612';
          ctx.lineWidth = 1.9;
          ctx.lineCap = 'round';
          var sideDir = e === 0 ? -1 : 1;
          ctx.beginPath();
          ctx.moveTo(ex - sideDir * 3.8, eyeY - 6.8);
          ctx.lineTo(ex + sideDir * 3.5, eyeY - 5.1);
          ctx.stroke();
        }
      }
    }

    // 10. Trembling Sky-Blue Teardrop at Left Eye Corner when Crying (mouthBend < 0.05)
    if (mb < 0.05 && this.dizzyTimer <= 0 && !this.hitstopHold) {
      var tearAlpha = clamp((-mb + 0.05) / 0.85, 0, 1);
      var ty = eyeY + 4.4 + this.tearJiggle * 0.45;
      var tx = -12.6;
      ctx.save();
      ctx.globalAlpha = tearAlpha;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 4.4);
      ctx.bezierCurveTo(tx + 3.8, ty + 0.4, tx + 3.2, ty + 4.4, tx, ty + 4.4);
      ctx.bezierCurveTo(tx - 3.2, ty + 4.4, tx - 3.8, ty + 0.4, tx, ty - 4.4);
      ctx.closePath();
      ctx.fillStyle = '#5BC0EB';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = '#1E4D6B';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(tx - 1.0, ty + 0.6, 1.0, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    }

    // 11. Overload Red-Zone animated sweat bead on right temple (85%..100% pull!)
    if (this.isOverload && this.dizzyTimer <= 0) {
      var swY = -10.5 + Math.sin(this.breathPhase * 12) * 1.4;
      ctx.fillStyle = '#87D6FF';
      ctx.strokeStyle = '#1E4D6B';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(14.5, swY - 3.4);
      ctx.quadraticCurveTo(17.6, swY + 1.0, 14.5, swY + 3.6);
      ctx.quadraticCurveTo(11.4, swY + 1.0, 14.5, swY - 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(13.8, swY + 0.3, 0.8, 0, TWO_PI);
      ctx.fill();
    }

    ctx.restore();
  };

  global.KukuPony = KukuPony;
})(window);

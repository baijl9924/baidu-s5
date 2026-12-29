/* 6-stage 300cm choreography & 3 Advisor modes for 《稍微改一下》 (v2 3D blade-sweep kinematics).
 * Coordinate convention (Right-Handed WebGL):
 *   +X = Right, +Y = Up, -Z = Forward toward Advisor!
 *   Thesis block sits at z = 0; Advisor starts at z = -3.35 and approaches to z = -0.68 at 300cm!
 */
(function (global) {
  'use strict';

  var MR = (global.MinorRev = global.MinorRev || {});

  var MODES = {
    normal: {
      id: 'normal',
      name: '常任导师',
      diff: '普通',
      tagline: '三米冲到答辩台。你的论文还能剩几成？',
      speedCm: 7.4,
      baseInterval: 1.32,
      telegraphBase: 0.68
    },
    iaido: {
      id: 'iaido',
      name: '批注居合',
      diff: '困难',
      tagline: '红线悬在桌面上。听见合笔盖「咔嗒」前逃出去。',
      speedCm: 6.9,
      baseInterval: 1.85,
      telegraphBase: 1.05
    },
    triple: {
      id: 'triple',
      name: '三审联批',
      diff: '极难',
      tagline: '一挥三道红线，嘴里叼着第三支红笔。钻缝求生。',
      speedCm: 7.6,
      baseInterval: 1.38,
      telegraphBase: 0.72
    }
  };

  var SECTIONS = [
    { index: 0, startCm: 0,   endCm: 50,  name: '初审红笔',   cue: '左右护住论文 · 冲向答辩台', danger: false },
    { index: 1, startCm: 50,  endCm: 100, name: '连环批注',   cue: '逻辑太散，再精简一点',     danger: false },
    { index: 2, startCm: 100, endCm: 150, name: '查重双笔',   cue: '拔出第二支红笔！防查重删格', danger: false },
    { index: 3, startCm: 150, endCm: 200, name: '口头意见',   cue: '口头隐形斩 · 看导师起手势', danger: false },
    { index: 4, startCm: 200, endCm: 250, name: '终审高压',   cue: '格式全乱了，加速返修！',   danger: false },
    { index: 5, startCm: 250, endCm: 300, name: '全室重写',   cue: '这写的什么——全部重写！',   danger: true  }
  ];

  function randRange(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function createDirector(modeId, startCm) {
    var mode = MODES[modeId] || MODES.normal;
    var initSeg = clamp(Math.floor((startCm || 0) / 50), 0, 5);
    return {
      modeId: mode.id,
      mode: mode,
      progressCm: clamp(startCm || 0, 0, 295),
      currentSeg: initSeg,
      announcedSeg: -1,
      spawnCooldown: 0.62,
      waveCount: 0,
      slashes: [],
      iaidoClickTimer: 0,
      iaidoHolding: false,
      // Smooth continuous articulated boss arm kinematics!
      bossPose: 'idle',
      bossPoseTimer: 0,
      bossArmSwing: 0,    // -1 (windup back) -> 0 (idle) -> +1 (whip follow-through)
      bossSwingSide: 1,   // -1 left arm, +1 right arm, 0 both
      glassesFlash: 0,
      shatterLevel: initSeg >= 5 ? 0.30 : 0,
      roomShards: initSeg >= 5 ? createInitialShards() : [],
      props: createInitialProps(),
      segAttackCounts: [0, 0, 0, 0, 0, 0],
      segHitCounts: [0, 0, 0, 0, 0, 0],
      pendingBanner: null
    };
  }

  function createInitialShards() {
    var list = [];
    for (var i = 0; i < 6; i++) {
      list.push(makeShard(i));
    }
    return list;
  }

  function makeShard(seed) {
    var side = (seed % 2 === 0) ? -1 : 1;
    return {
      x: side * randRange(0.75, 1.55),
      y: randRange(0.35, 1.25),
      z: -randRange(1.4, 3.6),
      sx: randRange(0.42, 0.85),
      sy: randRange(0.28, 0.58),
      sz: randRange(0.10, 0.24),
      rx: randRange(-0.4, 0.4),
      ry: randRange(-0.5, 0.5),
      rz: side * randRange(0.18, 0.55),
      vx: side * randRange(0.06, 0.16),
      vy: randRange(0.02, 0.08),
      vRot: side * randRange(0.14, 0.36),
      kind: seed % 3 // 0=wall, 1=chalkboard slab, 2=shelf chunk
    };
  }

  function createInitialProps() {
    var kinds = ['mug', 'binder', 'thermos', 'stack', 'mug', 'stack'];
    var list = [];
    for (var i = 0; i < 14; i++) {
      var side = (i % 2 === 0) ? -1 : 1;
      list.push({
        kind: kinds[i % kinds.length],
        side: side,
        x: side * (0.78 + (i % 3) * 0.06),
        z: -0.25 - i * 0.40, // negative Z is ahead!
        sliced: false,
        sliceAnim: 0,
        sliceDir: side
      });
    }
    return list;
  }

  /**
   * Builds a true 3D slash plane!
   * Plane passes through (lx, 0.06, 0) with 3D unit normal (nx, ny, nz).
   * Non-zero ny comes from planeTilt so diagonal 3D cuts literally bevel your 300-page block!
   */
  function makeSlash(opts) {
    var yaw = opts.angle || 0;          // angle in XZ plane around Y
    var tilt = opts.planeTilt !== undefined ? opts.planeTilt : randRange(-0.48, 0.48);
    // Start with vertical plane normal (cos(yaw), 0, sin(yaw)), then tilt around forward tangent!
    var cT = Math.cos(tilt);
    var sT = Math.sin(tilt);
    var nx = Math.cos(yaw) * cT;
    var ny = sT;
    var nz = Math.sin(yaw) * cT;
    var len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    return {
      lx: opts.lx || 0,
      nx: nx,
      ny: ny,
      nz: nz,
      yaw: yaw,
      planeTilt: tilt,
      kind: opts.kind || 'sweep', // sweep | grid | iaido | invisible | climax
      safeCenterX: opts.safeCenterX !== undefined ? opts.safeCenterX : 0,
      safeHalfW: opts.safeHalfW || 0.21,
      telegraphDur: opts.telegraphDur || 0.68,
      telegraphT: 0,
      state: 'telegraph', // telegraph -> strike -> fade
      strikeT: 0,
      strikeDur: 0.22,
      bladeZ: -3.4,       // physically sweeps from bossZ -> +0.85!
      fadeT: 0,
      fadeDur: 0.36,
      cutTriggered: false,
      segIndex: opts.segIndex || 0,
      fromSide: opts.fromSide || (opts.lx >= 0 ? 1 : -1),
      countedHit: false,
      isClimax: !!opts.isClimax
    };
  }

  function getBossZ(progressCm) {
    var prog01 = clamp(progressCm / MR.mesh3d.TOTAL_CM, 0, 1);
    return -(3.35 - prog01 * 2.66); // -3.35 -> -0.69
  }

  function spawnWave(dir, targetX, callbacks) {
    var seg = dir.currentSeg;
    var modeId = dir.modeId;
    var cb = callbacks || {};
    var halfW = MR.mesh3d.TABLE_HALF_W;
    dir.waveCount++;
    dir.segAttackCounts[seg]++;

    // ---------- MODE 2: IAIDO ----------
    if (modeId === 'iaido') {
      var count = seg < 2 ? 2 : (seg < 5 ? 3 : 4);
      var safeX = clamp(targetX + (Math.random() < 0.5 ? -1 : 1) * randRange(0.28, 0.46), -halfW + 0.19, halfW - 0.19);
      var safeHalf = seg >= 4 ? 0.19 : 0.22;
      var holdDur = Math.max(0.76, 1.16 - seg * 0.07);

      dir.iaidoHolding = true;
      dir.iaidoClickTimer = holdDur;
      dir.bossPose = 'iaidoHold';
      dir.bossPoseTimer = holdDur + 0.16;
      dir.bossSwingSide = 0;
      dir.bossArmSwing = -0.85;
      dir.glassesFlash = 0.8;

      for (var i = 0; i < count; i++) {
        var tryLx = randRange(-halfW + 0.06, halfW - 0.06);
        if (Math.abs(tryLx - safeX) < safeHalf) {
          tryLx = safeX + (tryLx >= safeX ? 1 : -1) * (safeHalf + randRange(0.05, 0.14));
          tryLx = clamp(tryLx, -halfW + 0.04, halfW - 0.04);
        }
        dir.slashes.push(makeSlash({
          lx: tryLx,
          angle: randRange(-0.28, 0.28),
          planeTilt: randRange(-0.52, 0.52),
          kind: 'iaido',
          telegraphDur: holdDur,
          segIndex: seg,
          isClimax: seg >= 5
        }));
      }
      if (seg >= 5) {
        dir.shatterLevel = Math.min(1, dir.shatterLevel + 0.18);
        if (dir.roomShards.length < 18) dir.roomShards.push(makeShard(dir.roomShards.length));
      }
      if (cb.onGlassesGlint) cb.onGlassesGlint();
      dir.spawnCooldown = holdDur + Math.max(0.48, 0.84 - seg * 0.055);
      return;
    }

    // ---------- MODE 3: TRIPLE (3 parallel blades, 3rd pen in teeth!) ----------
    if (modeId === 'triple') {
      var gap = seg >= 4 ? 0.36 : 0.39;
      var centerOff = randRange(-0.19, 0.19);
      var angT = randRange(-0.20, 0.20);
      var tiltT = randRange(-0.42, 0.42);
      var teleT = Math.max(0.50, 0.78 - seg * 0.048);

      dir.bossPose = 'triple';
      dir.bossPoseTimer = teleT + 0.26;
      dir.bossSwingSide = 0;
      dir.bossArmSwing = -1.0;
      if (seg >= 2) dir.glassesFlash = 0.75;

      for (var k = -1; k <= 1; k++) {
        var xk = centerOff + k * gap;
        if (Math.abs(xk) > halfW + 0.06) continue;
        dir.slashes.push(makeSlash({
          lx: xk,
          angle: angT,
          planeTilt: tiltT + k * 0.08,
          kind: seg >= 5 ? 'climax' : 'sweep',
          telegraphDur: teleT,
          segIndex: seg,
          isClimax: seg >= 5
        }));
      }
      if (seg >= 5) {
        dir.shatterLevel = Math.min(1, dir.shatterLevel + 0.16);
        if (dir.roomShards.length < 18) dir.roomShards.push(makeShard(dir.roomShards.length));
        if (cb.onRoomShatter) cb.onRoomShatter();
      }
      dir.spawnCooldown = Math.max(0.76, 1.32 - seg * 0.095);
      return;
    }

    // ---------- MODE 1: NORMAL (6-Stage Classic Choreography) ----------
    if (seg === 2 && dir.waveCount % 2 === 0) {
      var laneCenters = [-0.38, 0.0, 0.38];
      var safeC = laneCenters[Math.floor(Math.random() * 3)];
      var gridTele = 0.88;
      dir.bossPose = 'cross';
      dir.bossPoseTimer = gridTele + 0.28;
      dir.bossSwingSide = 0;
      dir.bossArmSwing = -1.0;
      dir.glassesFlash = 1.0;
      if (cb.onGlassesGlint) cb.onGlassesGlint();

      dir.slashes.push(makeSlash({
        lx: safeC,
        angle: 0,
        planeTilt: 0,
        kind: 'grid',
        safeCenterX: safeC,
        safeHalfW: 0.20,
        telegraphDur: gridTele,
        segIndex: seg
      }));
      dir.spawnCooldown = 1.32;
      return;
    }

    // X-Slash (dual crossed dramatic bevel cuts!)
    if ((seg === 2 || seg === 4 || seg === 5) && dir.waveCount % 3 === 1) {
      var aimX = clamp(targetX + randRange(-0.06, 0.06), -0.28, 0.28);
      var teleX = seg >= 5 ? 0.52 : 0.64;
      dir.bossPose = seg >= 5 ? 'climax' : 'cross';
      dir.bossPoseTimer = teleX + 0.26;
      dir.bossSwingSide = 0;
      dir.bossArmSwing = -1.0;
      dir.glassesFlash = seg >= 5 ? 1.0 : 0.8;

      dir.slashes.push(makeSlash({
        lx: aimX, angle: 0.26, planeTilt: 0.56,
        kind: seg >= 5 ? 'climax' : 'sweep', telegraphDur: teleX, segIndex: seg, fromSide: -1, isClimax: seg >= 5
      }));
      dir.slashes.push(makeSlash({
        lx: aimX, angle: -0.26, planeTilt: -0.56,
        kind: seg >= 5 ? 'climax' : 'sweep', telegraphDur: teleX, segIndex: seg, fromSide: 1, isClimax: seg >= 5
      }));

      if (seg >= 5) {
        dir.shatterLevel = Math.min(1, dir.shatterLevel + 0.20);
        if (dir.roomShards.length < 18) {
          dir.roomShards.push(makeShard(dir.roomShards.length));
          dir.roomShards.push(makeShard(dir.roomShards.length + 1));
        }
        if (cb.onRoomShatter) cb.onRoomShatter();
      } else if (cb.onGlassesGlint) {
        cb.onGlassesGlint();
      }
      dir.spawnCooldown = seg >= 5 ? 0.78 : 1.08;
      return;
    }

    // Segment 3: Invisible verbal-feedback slash
    if (seg === 3) {
      var tX = clamp(targetX + randRange(-0.10, 0.10), -halfW + 0.16, halfW - 0.16);
      var fromL = tX < 0;
      var teleInv = 0.74;
      dir.bossPose = fromL ? 'windupL' : 'windupR';
      dir.bossPoseTimer = teleInv + 0.24;
      dir.bossSwingSide = fromL ? -1 : 1;
      dir.bossArmSwing = -1.0;
      dir.glassesFlash = 0.9;
      if (cb.onGlassesGlint) cb.onGlassesGlint();

      dir.slashes.push(makeSlash({
        lx: tX,
        angle: fromL ? randRange(0.12, 0.28) : randRange(-0.28, -0.12),
        planeTilt: fromL ? 0.45 : -0.45,
        kind: 'invisible',
        telegraphDur: teleInv,
        segIndex: seg,
        fromSide: fromL ? -1 : 1
      }));
      dir.spawnCooldown = 1.02;
      return;
    }

    // Standard razor diagonal slash aimed cleanly near targetX!
    var jit = seg === 0 ? randRange(-0.14, 0.14) : randRange(-0.08, 0.08);
    var lx = clamp(targetX + jit, -halfW + 0.10, halfW - 0.10);
    var angS = randRange(-0.30, 0.30);
    var tiltS = randRange(-0.56, 0.56);
    var teleS = Math.max(0.44, dir.mode.telegraphBase - seg * 0.048);
    var isClimax = seg >= 5;

    dir.bossPose = isClimax ? 'climax' : (lx < 0 ? 'windupL' : 'windupR');
    dir.bossPoseTimer = teleS + 0.22;
    dir.bossSwingSide = lx < 0 ? -1 : 1;
    dir.bossArmSwing = -1.0;
    if (isClimax) {
      dir.glassesFlash = 1.0;
      dir.shatterLevel = Math.min(1, dir.shatterLevel + 0.15);
      if (dir.roomShards.length < 18) dir.roomShards.push(makeShard(dir.roomShards.length));
    }

    dir.slashes.push(makeSlash({
      lx: lx, angle: angS, planeTilt: tiltS,
      kind: isClimax ? 'climax' : 'sweep', telegraphDur: teleS, segIndex: seg, fromSide: lx < 0 ? -1 : 1, isClimax: isClimax
    }));

    if (isClimax && Math.random() < 0.58) {
      var sSign = lx >= 0 ? -1 : 1;
      var lx2 = clamp(lx + sSign * randRange(0.38, 0.50), -halfW + 0.08, halfW - 0.08);
      dir.slashes.push(makeSlash({
        lx: lx2, angle: -angS * 0.7, planeTilt: -tiltS * 0.8,
        kind: 'climax', telegraphDur: teleS + 0.11, segIndex: seg, fromSide: sSign, isClimax: true
      }));
    }

    dir.spawnCooldown = Math.max(0.56, dir.mode.baseInterval - seg * 0.13);
  }

  function updateDirector(dir, dt, targetX, callbacks) {
    var cb = callbacks || {};
    var prevCm = dir.progressCm;
    dir.progressCm = Math.min(MR.mesh3d.TOTAL_CM, dir.progressCm + dir.mode.speedCm * dt);
    var bossZ = getBossZ(dir.progressCm);

    var seg = clamp(Math.floor(dir.progressCm / 50), 0, 5);
    dir.currentSeg = seg;
    if (seg !== dir.announcedSeg) {
      dir.announcedSeg = seg;
      var sInfo = SECTIONS[seg];
      var cueText = sInfo.cue;
      if (dir.modeId === 'iaido' && seg === 0) cueText = '红线悬空 · 听见合笔盖「咔嗒」前避开';
      else if (dir.modeId === 'triple' && seg === 0) cueText = '三审联批 · 从三条红线缝隙中穿过';
      dir.pendingBanner = { text: cueText, danger: sInfo.danger, seg: seg };
      if (seg === 5) {
        dir.shatterLevel = Math.max(dir.shatterLevel, 0.35);
        while (dir.roomShards.length < 8) dir.roomShards.push(makeShard(dir.roomShards.length));
        if (cb.onRoomShatter) cb.onRoomShatter();
      }
    }

    // Smooth boss arm swing spring recovery
    if (dir.bossPoseTimer > 0) {
      dir.bossPoseTimer -= dt;
      if (dir.bossPoseTimer <= 0) dir.bossPose = dir.currentSeg >= 5 ? 'climax' : 'idle';
    }
    dir.bossArmSwing *= Math.pow(0.06, dt);
    if (dir.glassesFlash > 0) dir.glassesFlash = Math.max(0, dir.glassesFlash - dt * 2.2);

    // Scroll 3D side props toward camera (+Z!)
    var moveM = (dir.progressCm - prevCm) * 0.015;
    for (var p = 0; p < dir.props.length; p++) {
      var prop = dir.props[p];
      prop.z += moveM;
      if (prop.sliced) prop.sliceAnim = Math.min(1, prop.sliceAnim + dt * 2.6);
      if (prop.z > 0.72) {
        prop.z -= 5.60;
        prop.sliced = false;
        prop.sliceAnim = 0;
      }
    }

    // Animate shattered 3D room wall/shelf chunks during 250-300cm!
    for (var r = 0; r < dir.roomShards.length; r++) {
      var sh = dir.roomShards[r];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rz += sh.vRot * dt;
    }

    // Iaido simultaneous click trigger
    if (dir.iaidoHolding) {
      dir.iaidoClickTimer -= dt;
      if (dir.iaidoClickTimer <= 0) {
        dir.iaidoHolding = false;
        dir.bossPose = 'iaidoClick';
        dir.bossPoseTimer = 0.28;
        dir.bossArmSwing = 1.0;
        dir.glassesFlash = 1.0;
        if (cb.onPenCapClick) cb.onPenCapClick();
        for (var q = 0; q < dir.slashes.length; q++) {
          var iq = dir.slashes[q];
          if (iq.kind === 'iaido' && iq.state === 'telegraph') {
            iq.state = 'strike';
            iq.strikeT = 0;
            iq.bladeZ = 0.15;
          }
        }
      }
    }

    if (dir.progressCm < 291) {
      dir.spawnCooldown -= dt;
      if (dir.spawnCooldown <= 0) spawnWave(dir, targetX, cb);
    }

    // Advance slashes with REAL 3D blade Z-sweep physics!
    for (var i = dir.slashes.length - 1; i >= 0; i--) {
      var sl = dir.slashes[i];
      if (sl.state === 'telegraph') {
        sl.telegraphT += dt;
        sl.bladeZ = bossZ;
        if (sl.kind !== 'iaido' && sl.telegraphT >= sl.telegraphDur) {
          sl.state = 'strike';
          sl.strikeT = 0;
          sl.bladeZ = bossZ;
          dir.bossArmSwing = 1.15; // Explosive whip follow-through!
          if (cb.onWhoosh) cb.onWhoosh(sl.isClimax ? 1.2 : 0.92);
        }
      } else if (sl.state === 'strike') {
        sl.strikeT += dt;
        var u = clamp(sl.strikeT / sl.strikeDur, 0, 1);
        // Physically sweep bladeZ from bossZ all the way past the player (+0.85) in 0.22s!
        if (sl.kind !== 'iaido') {
          var easeU = 1 - Math.pow(1 - u, 2.2);
          sl.bladeZ = bossZ + (0.85 - bossZ) * easeU;
        }
        // Trigger exact CSG slice the EXACT frame the blazing blade front crosses z = 0!
        if (!sl.cutTriggered && (sl.kind === 'iaido' || sl.bladeZ >= -0.02)) {
          sl.cutTriggered = true;
          sliceNearbyProps(dir, sl, cb);
          if (cb.onSlashStrike) cb.onSlashStrike(sl);
        }
        if (sl.strikeT >= sl.strikeDur) {
          sl.state = 'fade';
          sl.fadeT = 0;
        }
      } else if (sl.state === 'fade') {
        sl.fadeT += dt;
        if (sl.fadeT >= sl.fadeDur) dir.slashes.splice(i, 1);
      }
    }
  }

  function sliceNearbyProps(dir, sl, cb) {
    var hitAny = false;
    for (var i = 0; i < dir.props.length; i++) {
      var pr = dir.props[i];
      if (pr.sliced || pr.z > 0.2 || pr.z < -2.4) continue;
      if (sl.isClimax || sl.kind === 'grid' || (pr.side === sl.fromSide && Math.random() < 0.45)) {
        pr.sliced = true;
        pr.sliceAnim = 0.01;
        hitAny = true;
      }
    }
    if (hitAny && cb.onPropSlice) cb.onPropSlice();
  }

  MR.director = {
    MODES: MODES,
    SECTIONS: SECTIONS,
    getBossZ: getBossZ,
    createDirector: createDirector,
    updateDirector: updateDirector
  };
})(window);

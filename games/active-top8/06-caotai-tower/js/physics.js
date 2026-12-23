(function (global) {
  'use strict';

  const Caotai = global.Caotai || (global.Caotai = {});
  const DEG = Math.PI / 180;
  const RAD_TO_DEG = 180 / Math.PI;
  const DT_FIXED = 1 / 120;
  const PEDESTAL_TOP_Y = 26;
  const BASE_WIDTH_GROUND = 148;
  const BASE_WIDTH_SEALED = 144;
  const OVERHANG_MIN_RATIO = 0.34;
  const G_GENTLE = 1350;
  const G_SLAM = 5400;
  const G_EQ = 120;
  const M_MGR = 0.35;
  const UNITS_TO_METERS = 0.11;
  const CRANE_MOMENTUM_CARRY = 0.18;
  const TILT_YELLOW_DEG = 4.5;
  const TILT_RED_DEG = 7.5;
  const TILTED_SEAL_DISCOUNT = 0.7;
  const SEAL_SETTLE_TIME = 0.32;
  const SEAL_BUFFER_DURATION = 0.6;
  const OPENING_GRACE_MAX_SEC = 15.0;

  function createPhysicsWorld(state, callbacks) {
    const cb = callbacks || {};

    // Pre-allocated zero-GC pools
    const debrisPool = [];
    for (let i = 0; i < 24; i++) {
      debrisPool.push({
        active: false,
        type: 'STOOL',
        x: 0,
        y: 0,
        w: 96,
        h: 32,
        vx: 0,
        vy: 0,
        angle: 0,
        vAngle: 0,
        bounces: 0,
        life: 0,
      });
    }

    const particlePool = [];
    for (let i = 0; i < 96; i++) {
      particlePool.push({
        active: false,
        kind: 'dust',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        rot: 0,
        vRot: 0,
        color: '#D93829',
        life: 0,
        maxLife: 0.6,
      });
    }

    const floatTextPool = [];
    for (let i = 0; i < 16; i++) {
      floatTextPool.push({
        active: false,
        text: '',
        x: 0,
        y: 0,
        vy: 42,
        color: '#241B16',
        bg: '#FBF6EC',
        scale: 1,
        life: 0,
        maxLife: 0.98,
      });
    }

    const tapeStrapPool = [];
    for (let i = 0; i < 18; i++) {
      tapeStrapPool.push({
        active: false,
        layerStart: 0,
        layerEnd: 0,
        side: 1,
        progress: 0,
        seed: 0,
      });
    }

    const peeledWallpaperPool = [];
    for (let i = 0; i < 14; i++) {
      peeledWallpaperPool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        w: 34,
        h: 22,
        rot: 0,
        vRot: 0,
        color: '#F4EFE4',
        life: 0,
        maxLife: 1.8,
      });
    }

    // Pre-allocated curved-arc transform buffer & query structs (zero GC per frame)
    const bareTransforms = [];
    for (let i = 0; i < 32; i++) {
      bareTransforms.push({ x: 0, y: 0, angle: 0, topX: 0, topY: 0, w: 96, h: 32, effSqY: 1 });
    }
    const supportOut = { prevX: 0, prevW: BASE_WIDTH_GROUND, worldX: 0, topY: PEDESTAL_TOP_Y };
    const predOut = { x: 0, straightX: 0, vx0: 0, dxMomentum: 0, dxWind: 0, dxTotal: 0, tDrop: 0.3, surfaceY: PEDESTAL_TOP_Y };
    const tiltOut = { deg: 0, absDeg: 0, zone: 'safe', label: '绿稳', isTilted: false, norm: 0 };

    const world = {
      // Angular dynamics of unsealed bare stack
      theta: 0,
      omega: 0,
      thetaDeg: 0,
      isPanic: false,
      coyoteTimer: 0,
      timeSinceLastLand: 1.0,
      sealBufferTimer: 0,
      openingGraceActive: true,
      openingGraceRemaining: OPENING_GRACE_MAX_SEC,
      playerDroppedOnce: false,
      playerDropCount: 0,
      firstAutoDropDone: false,
      accumulator: 0,

      // Tactile juice & recoil springs
      stackCompress: 0,
      stackCompressVel: 0,
      camPunchY: 0,
      camPunchVel: 0,

      // Dramatic hitstop & rescue state
      hitstopTimer: 0,
      hitstopDuration: 0.090,
      hitstopOriginX: 0,
      hitstopOriginY: 0,
      rescueFlashTimer: 0,
      teaSpillTimer: 0,
      rescuePendingTimer: 0,
      rescuePendingDir: 0,
      shakeTimer: 0,
      shakeMag: 0,
      springWaveTimer: 0,
      springWaveY: 0,

      // Crane motion
      cranePhase: 0.25,
      craneX: 0,
      craneVx: 0,
      craneRailY: 326,
      craneBlockY: 132,
      craneCableLen: 160,
      craneReloadTimer: 0,

      // Falling active piece
      falling: {
        active: false,
        type: 'STOOL',
        mode: 'gentle',
        x: 0,
        y: 0,
        w: 104,
        h: 34,
        vx: 0,
        vy: 0,
        trailY: 0,
        isAutoOpening: false,
      },

      // Wind
      windTime: 0,
      windPhase: 0.4,
      windAccel: 0,
      windPreview: 0,
      windLevel: 0,

      // Camera & timing
      cameraY: 0,
      cameraTargetY: 0,
      worldSpanY: 520,
      craneAnchorWorldY: 360,
      elapsedTime: 0,
      frozenDisplayHeight: null,

      // Top-surface cached world coordinates (arc-seated via prevAng)
      bareTransforms,
      bareTransformCount: 0,
      topSurfaceX: 0,
      topSurfaceY: PEDESTAL_TOP_Y,
      topSurfaceAngle: 0,

      // Golden seal animation
      sealing: {
        active: false,
        timer: 0,
        duration: 0.28,
        startY: PEDESTAL_TOP_Y,
        bareHeight: 90,
        tierHeight: 90,
        tierRecord: null,
        pendingPayout: 0,
      },

      // Collapse / Tea-cold end sequence
      ending: {
        active: false,
        reason: null,
        timer: 0,
        delay: 1.18,
        finished: false,
      },

      // Manager expressive rig state
      manager: {
        cupAirY: 0,
        cupAirX: 0,
        cupAngle: 0,
        glintTimer: 0,
        kickPhase: 0,
        tapPhase: 0,
        coldTeaProgress: 0,
      },

      // Pools
      debrisPool,
      particlePool,
      floatTextPool,
      tapeStrapPool,
      peeledWallpaperPool,
    };

    function spawnParticle(kind, x, y, vx, vy, size, color, maxLife) {
      for (let i = 0; i < particlePool.length; i++) {
        const p = particlePool[i];
        if (!p.active) {
          p.active = true;
          p.kind = kind;
          p.x = x;
          p.y = y;
          p.vx = vx;
          p.vy = vy;
          p.size = size;
          p.rot = Math.random() * Math.PI * 2;
          p.vRot = (Math.random() - 0.5) * 9;
          p.color = color;
          p.life = 0;
          p.maxLife = maxLife;
          return p;
        }
      }
      return null;
    }

    function spawnFloatText(text, x, y, color, bg, scale) {
      for (let i = 0; i < floatTextPool.length; i++) {
        const ft = floatTextPool[i];
        if (!ft.active) {
          ft.active = true;
          ft.text = text;
          ft.x = x;
          ft.y = y;
          ft.vy = 44;
          ft.color = color || '#241B16';
          ft.bg = bg || '#FBF6EC';
          ft.scale = scale || 1;
          ft.life = 0;
          ft.maxLife = 0.98;
          return ft;
        }
      }
      return null;
    }

    function spawnDebris(type, x, y, w, h, vx, vy, angle, vAngle) {
      for (let i = 0; i < debrisPool.length; i++) {
        const d = debrisPool[i];
        if (!d.active) {
          d.active = true;
          d.type = type;
          d.x = x;
          d.y = y;
          d.w = w;
          d.h = h;
          d.vx = vx;
          d.vy = vy;
          d.angle = angle;
          d.vAngle = vAngle;
          d.bounces = 0;
          d.life = 0;
          return d;
        }
      }
      return null;
    }

    function spawnTapeStrap(layerStart, layerEnd, side, seed) {
      for (let i = 0; i < tapeStrapPool.length; i++) {
        const s = tapeStrapPool[i];
        if (!s.active) {
          s.active = true;
          s.layerStart = layerStart;
          s.layerEnd = layerEnd;
          s.side = side;
          s.progress = 0;
          s.seed = seed;
          return s;
        }
      }
      return null;
    }

    function spawnPeeledWallpaper(x, y, vx, vy, color) {
      for (let i = 0; i < peeledWallpaperPool.length; i++) {
        const w = peeledWallpaperPool[i];
        if (!w.active) {
          w.active = true;
          w.x = x;
          w.y = y;
          w.vx = vx;
          w.vy = vy;
          w.w = 24 + Math.random() * 20;
          w.h = 14 + Math.random() * 14;
          w.rot = (Math.random() - 0.5) * 0.8;
          w.vRot = (Math.random() - 0.5) * 4.5;
          w.color = color;
          w.life = 0;
          w.maxLife = 1.65 + Math.random() * 0.6;
          return w;
        }
      }
      return null;
    }

    function getBareHeight() {
      let h = 0;
      for (let i = 0; i < state.bareLayers.length; i++) {
        h += state.bareLayers[i].h;
      }
      return h;
    }

    function getTowerBaseY() {
      return PEDESTAL_TOP_Y + state.sealedTotalH;
    }

    function getStackTopY() {
      return getTowerBaseY() + getBareHeight();
    }

    function getCurrentHeightMeters() {
      const units = Math.max(0, getStackTopY() - PEDESTAL_TOP_Y);
      return Math.round(units * UNITS_TO_METERS * 10) / 10;
    }

    function getDisplayHeightMeters() {
      if (world.frozenDisplayHeight !== null) {
        return world.frozenDisplayHeight;
      }
      return Math.max(state.peakHeightMeters, getCurrentHeightMeters());
    }

    // Bottom-up prevAng arc seating: eliminates any floating inter-layer gap at steep tilt!
    function computeBareTransforms() {
      const bare = state.bareLayers;
      const n = bare.length;
      const baseY = getTowerBaseY();
      world.bareTransformCount = n;

      if (n === 0) {
        world.topSurfaceX = 0;
        world.topSurfaceY = baseY;
        world.topSurfaceAngle = 0;
        return;
      }

      while (bareTransforms.length < n) {
        bareTransforms.push({ x: 0, y: 0, angle: 0, topX: 0, topY: 0, w: 96, h: 32, effSqY: 1 });
      }

      const bareH = Math.max(1, getBareHeight());
      const compressFactor = Math.max(0.86, 1 - world.stackCompress * 0.014);
      let prevX = 0;
      let prevY = baseY;
      let prevLocalX = 0;
      let prevAng = 0;
      let accY = 0;

      for (let i = 0; i < n; i++) {
        const L = bare[i];
        const effLocalX = L.localX + (L.visualShiftX || 0);
        const effSqY = (L.squashY || 1) * compressFactor;
        const effH = L.h * effSqY;
        const midFrac = Math.min(1, Math.max(0.08, (accY + L.h * 0.5) / bareH));
        const ang = world.theta * Math.pow(midFrac, 1.15);

        const relDx = effLocalX - prevLocalX;
        const cosPrev = Math.cos(prevAng);
        const sinPrev = Math.sin(prevAng);
        // Seat bottom center strictly onto supporting layer's top surface along prevAng
        const botX = prevX + relDx * cosPrev;
        const botY = prevY - relDx * sinPrev;

        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const cx = botX + (effH * 0.5) * sinA;
        const cy = botY + (effH * 0.5) * cosA;
        const topX = botX + effH * sinA;
        const topY = botY + effH * cosA;

        const tr = bareTransforms[i];
        tr.x = cx;
        tr.y = cy;
        tr.angle = ang;
        tr.topX = topX;
        tr.topY = topY;
        tr.w = L.w;
        tr.h = effH;
        tr.effSqY = effSqY;

        prevX = topX;
        prevY = topY;
        prevLocalX = effLocalX;
        prevAng = ang;
        accY += L.h;
      }

      world.topSurfaceX = prevX;
      world.topSurfaceY = prevY;
      world.topSurfaceAngle = prevAng;
    }

    function getSupportSurface() {
      const bare = state.bareLayers;
      if (bare.length === 0) {
        supportOut.prevX = 0;
        supportOut.prevW = state.sealedTiers.length === 0 ? BASE_WIDTH_GROUND : BASE_WIDTH_SEALED;
        supportOut.worldX = 0;
        supportOut.topY = getTowerBaseY();
        return supportOut;
      }
      const top = bare[bare.length - 1];
      supportOut.prevX = top.localX;
      supportOut.prevW = top.w;
      supportOut.worldX = world.topSurfaceX;
      supportOut.topY = world.topSurfaceY;
      return supportOut;
    }

    // Exact kinematic prediction accounting for crane horizontal momentum + wind drift
    function getPredictedLanding(isSlam) {
      const mat = Caotai.MATERIALS[state.currentPieceType] || Caotai.MATERIALS.STOOL;
      const topY = world.topSurfaceY;
      const targetCenterY = topY + mat.h * 0.5;
      const dy = Math.max(8, world.craneBlockY - targetCenterY);
      const gMag = isSlam ? G_SLAM : G_GENTLE;
      const v0Down = isSlam ? 180 : 0;
      const tDrop = v0Down > 0
        ? (-v0Down + Math.sqrt(v0Down * v0Down + 2 * gMag * dy)) / gMag
        : Math.sqrt((2 * dy) / gMag);
      const vx0 = isSlam ? 0 : world.craneVx * CRANE_MOMENTUM_CARRY;
      const ax = isSlam ? 0 : world.windAccel * mat.windFactor * 0.62;
      const dxMomentum = vx0 * tDrop;
      const dxWind = 0.5 * ax * tDrop * tDrop;
      const dxTotal = dxMomentum + dxWind;
      predOut.x = world.craneX + dxTotal;
      predOut.straightX = world.craneX;
      predOut.vx0 = vx0;
      predOut.dxMomentum = dxMomentum;
      predOut.dxWind = dxWind;
      predOut.dxTotal = dxTotal;
      predOut.tDrop = tDrop;
      predOut.surfaceY = topY;
      return predOut;
    }

    function getTeaCoolRate() {
      return 6.5 + 0.85 * state.sealedTiers.length;
    }

    function getTeaRemainingSeconds() {
      const rate = getTeaCoolRate();
      return Math.max(0, state.teaTemp / rate);
    }

    function isTeaGraceFrozen() {
      return (
        state.phase === 'playing' &&
        world.openingGraceActive &&
        !world.playerDroppedOnce &&
        world.openingGraceRemaining > 0 &&
        !world.ending.active
      );
    }

    function getTiltStatus() {
      const deg = world.thetaDeg || 0;
      const absDeg = Math.abs(deg);
      let zone = 'safe';
      let label = '绿稳';
      if (world.isPanic || absDeg >= TILT_RED_DEG) {
        zone = 'danger';
        label = '红危斜';
      } else if (absDeg >= TILT_YELLOW_DEG) {
        zone = 'warn';
        label = '黄微斜';
      }
      tiltOut.deg = deg;
      tiltOut.absDeg = absDeg;
      tiltOut.zone = zone;
      tiltOut.label = label;
      tiltOut.isTilted = zone === 'danger';
      tiltOut.norm = Math.max(-1, Math.min(1, deg / 15));
      return tiltOut;
    }

    function clearFloatTexts() {
      for (let i = 0; i < floatTextPool.length; i++) floatTextPool[i].active = false;
    }

    function clearPools() {
      for (let i = 0; i < debrisPool.length; i++) debrisPool[i].active = false;
      for (let i = 0; i < particlePool.length; i++) particlePool[i].active = false;
      clearFloatTexts();
      for (let i = 0; i < tapeStrapPool.length; i++) tapeStrapPool[i].active = false;
      for (let i = 0; i < peeledWallpaperPool.length; i++) peeledWallpaperPool[i].active = false;
    }

    world.reset = function reset() {
      this.theta = 0;
      this.omega = 0;
      this.thetaDeg = 0;
      this.isPanic = false;
      this.coyoteTimer = 0;
      this.timeSinceLastLand = 1.0;
      this.sealBufferTimer = 0;
      this.openingGraceActive = true;
      this.openingGraceRemaining = OPENING_GRACE_MAX_SEC;
      this.playerDroppedOnce = false;
      this.playerDropCount = 0;
      this.firstAutoDropDone = false;
      this.accumulator = 0;
      state.teaTemp = 100;

      this.stackCompress = 0;
      this.stackCompressVel = 0;
      this.camPunchY = 0;
      this.camPunchVel = 0;

      this.hitstopTimer = 0;
      this.hitstopOriginX = 0;
      this.hitstopOriginY = PEDESTAL_TOP_Y + 40;
      this.rescueFlashTimer = 0;
      this.teaSpillTimer = 0;
      this.rescuePendingTimer = 0;
      this.rescuePendingDir = 0;
      this.shakeTimer = 0;
      this.shakeMag = 0;
      this.springWaveTimer = 0;
      this.springWaveY = 0;

      this.cranePhase = 0.04;
      this.craneX = 0;
      this.craneVx = 0;
      this.craneRailY = 326;
      this.craneBlockY = 128;
      this.craneCableLen = 172;
      this.craneReloadTimer = 0;

      this.falling.active = false;
      this.falling.isAutoOpening = false;
      this.windTime = 0;
      this.windPhase = Math.random() * Math.PI * 2;
      this.windAccel = 0;
      this.windPreview = 0;
      this.windLevel = 0;

      this.cameraY = 0;
      this.cameraTargetY = 0;
      this.elapsedTime = 0;
      this.frozenDisplayHeight = null;

      this.sealing.active = false;
      this.sealing.timer = 0;
      this.sealing.tierRecord = null;

      this.ending.active = false;
      this.ending.reason = null;
      this.ending.timer = 0;
      this.ending.finished = false;

      this.manager.cupAirY = 0;
      this.manager.cupAirX = 0;
      this.manager.cupAngle = 0;
      this.manager.glintTimer = 0;
      this.manager.kickPhase = 0;
      this.manager.tapPhase = 0;
      this.manager.coldTeaProgress = 0;

      clearPools();
      computeBareTransforms();
    };

    function updateCraneGeometry(dt) {
      const F = state.sealedTiers.length;
      const lowTeaBoost = state.teaTemp <= 40 && state.phase === 'playing' ? 1.22 : 1.0;
      const omegaCrane = (state.phase === 'title' ? 1.22 : (1.45 + 1.55 * (1 - Math.exp(-0.16 * F)))) * lowTeaBoost;
      const amplitude = state.phase === 'title' ? 76 : 96;

      world.cranePhase += omegaCrane * dt;
      world.craneX = amplitude * Math.sin(world.cranePhase);
      world.craneVx = amplitude * omegaCrane * Math.cos(world.cranePhase);

      const stackTopY = getStackTopY();
      const targetRailY = Math.max(314, stackTopY + 180);
      const targetBlockY = state.phase === 'title' ? 182 : (stackTopY + 98);

      const lerpFactor = 1 - Math.exp(-9 * dt);
      world.craneRailY += (targetRailY - world.craneRailY) * lerpFactor;
      world.craneBlockY += (targetBlockY - world.craneBlockY) * lerpFactor;
      world.craneCableLen = Math.max(36, world.craneRailY - world.craneBlockY - 18);

      // Track tower top height smoothly so crane stays in the 26%-32% upper-middle play band above ~18m
      const anchorY = world.craneAnchorWorldY > 0 ? world.craneAnchorWorldY : Math.max(220, world.worldSpanY - 150);
      const desiredCam = Math.max(0, targetRailY - anchorY);
      world.cameraTargetY = desiredCam;
      world.cameraY += (world.cameraTargetY - world.cameraY) * (1 - Math.exp(-7.5 * dt));
    }

    function updateWind(dt) {
      world.windTime += dt;
      const F = state.sealedTiers.length;
      if (F === 0) {
        world.windAccel = 0;
        world.windPreview = 0;
        world.windLevel = 0;
        return;
      }
      const lowTeaBoost = state.teaTemp <= 40 ? 1.25 : 1.0;
      const amp = Math.min(320, 45 + 34 * F) * lowTeaBoost;
      world.windAccel = amp * Math.sin(0.55 * world.windTime + world.windPhase);
      world.windPreview = amp * Math.sin(0.55 * (world.windTime + 0.8) + world.windPhase);
      const absA = Math.abs(world.windPreview);
      if (absA < 35) world.windLevel = 0;
      else if (absA < 105) world.windLevel = 1;
      else if (absA < 190) world.windLevel = 2;
      else if (absA < 265) world.windLevel = 3;
      else world.windLevel = 4;
    }

    function triggerRescueCatch(landWorldX, landWorldY) {
      world.hitstopTimer = world.hitstopDuration;
      world.hitstopOriginX = landWorldX;
      world.hitstopOriginY = landWorldY + 34;
      world.rescueFlashTimer = 0.56;
      world.manager.glintTimer = 0.54;
      world.manager.cupAirY = 0;
      world.manager.cupAirX = 0;
      world.manager.cupAngle = 0;
      world.rescuePendingTimer = 0;
      world.isPanic = false;
      world.coyoteTimer = 0;
      world.omega *= 0.25;

      // Golden concentric ring + sparkle burst
      spawnParticle('ring', landWorldX, landWorldY + 26, 0, 0, 14, '#E8AA22', 0.48);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const spd = 72 + Math.random() * 88;
        spawnParticle('spark', landWorldX, landWorldY + 26, Math.cos(a) * spd, Math.sin(a) * spd + 20, 3.6, i % 2 === 0 ? '#FFF9EE' : '#FFD45E', 0.55);
      }

      if (state.rescueCooldown <= 0) {
        state.rescueCount += 1;
        state.steam = Math.min(3, state.steam + 1);
        state.teaTemp = 100;
        state.score += 600;
        state.rescueCooldown = 8.0;
        spawnFloatText('+600 极限接杯!', landWorldX, landWorldY + 64, '#7A4200', '#FFF4C4', 1.15);
      } else {
        spawnFloatText('从容接杯!', landWorldX, landWorldY + 60, '#241B16', '#FFF4C4', 1.05);
      }

      if (cb.onRescueCatch) cb.onRescueCatch();
    }

    function triggerTeaSpill(worldX, worldY) {
      world.teaSpillTimer = 0.72;
      state.slamLocked = true;
      state.spilledTeaCount += 1;
      state.lastActionTag = 'slam_spill';
      for (let i = 0; i < 8; i++) {
        spawnParticle(
          'tea',
          worldX + (Math.random() - 0.5) * 16,
          worldY + 30,
          (Math.random() - 0.5) * 115,
          68 + Math.random() * 75,
          3.2,
          '#C27B24',
          0.62
        );
      }
      spawnFloatText('把茶震洒了! 锁倍', worldX, worldY + 62, '#962217', '#FFF4E2', 1.04);
      if (cb.onTeaSpill) cb.onTeaSpill();
    }

    function applyLanding(piece, mode) {
      const mat = Caotai.MATERIALS[piece.type];
      const support = getSupportSurface();
      const baseY = getTowerBaseY();
      const bareH = getBareHeight();

      let deltaX = piece.x - support.worldX;
      let localX = support.prevX + deltaX;

      const leftEdge = Math.max(localX - mat.w * 0.5, support.prevX - support.prevW * 0.5);
      const rightEdge = Math.min(localX + mat.w * 0.5, support.prevX + support.prevW * 0.5);
      const overlapW = rightEdge - leftEdge;
      const ratio = overlapW / mat.w;

      // Case 1: Complete air drop
      if (ratio <= 0) {
        spawnDebris(
          piece.type,
          piece.x,
          support.topY,
          mat.w,
          mat.h,
          piece.vx * 0.5,
          Math.min(-180, piece.vy * 0.5),
          0,
          (deltaX >= 0 ? 1 : -1) * 4.2
        );
        state.teaTemp = Math.max(0, state.teaTemp - 22);
        state.segmentAllCentered = false;
        state.consecutiveCentered = 0;
        world.sealBufferTimer = 0;
        spawnFloatText('空投啦!', piece.x, support.topY + 60, '#962217', '#FBF6EC', 0.96);
        if (cb.onAirDrop) cb.onAirDrop();
        world.craneReloadTimer = 0.16;
        return;
      }

      // Case 2: Edge slip (0 < ratio < 0.34)
      if (ratio < OVERHANG_MIN_RATIO) {
        const dir = deltaX >= 0 ? 1 : -1;
        spawnDebris(
          piece.type,
          piece.x,
          support.topY + mat.h * 0.4,
          mat.w,
          mat.h,
          dir * (95 + Math.random() * 45),
          75,
          dir * 0.12,
          dir * 6.5
        );
        world.omega += dir * 0.48;
        state.teaTemp = Math.max(0, state.teaTemp - 15);
        state.segmentAllCentered = false;
        state.consecutiveCentered = 0;
        world.sealBufferTimer = 0;
        world.shakeTimer = 0.12;
        world.shakeMag = 3.5;
        spawnFloatText('擦边滑脱!', piece.x, support.topY + 60, '#962217', '#FBF6EC', 0.96);
        if (cb.onEdgeSlip) cb.onEdgeSlip(piece.type);
        world.craneReloadTimer = 0.16;
        return;
      }

      // Case 3: Valid landing!
      const isAutoOpening = !!piece.isAutoOpening;
      let snappedPerfect = false;
      if (Math.abs(deltaX) <= 7.0) {
        localX = support.prevX;
        deltaX = 0;
        snappedPerfect = true;
      }
      const isCentered = Math.abs(deltaX) <= 12;
      if (isCentered) {
        state.consecutiveCentered += 1;
      } else {
        state.segmentAllCentered = false;
        state.consecutiveCentered = 0;
      }

      const thetaBefore = world.theta;
      const thetaBeforeDeg = thetaBefore * RAD_TO_DEG;
      const absThetaBeforeDeg = Math.abs(thetaBeforeDeg);

      const newLayerY = bareH + mat.h * 0.5;
      const isSlam = mode === 'slam';
      const newLayer = {
        type: mat.id,
        localX,
        localY: newLayerY,
        w: mat.w,
        h: mat.h,
        mass: mat.mass,
        welded: false,
        squashY: isSlam ? 0.74 : 0.85,
        squashVel: isSlam ? -2.2 : -1.1,
        visualShiftX: 0,
      };
      state.bareLayers.push(newLayer);
      state.totalPiecesPlaced += 1;
      if (mat.id === 'STOOL') state.totalStoolsPlaced += 1;

      // Whole-tower compression & camera recoil punch
      world.stackCompress = Math.min(8.5, world.stackCompress + (isSlam ? 5.2 : 2.1));
      world.stackCompressVel += isSlam ? 18 : 7;
      world.camPunchY += isSlam ? 6.5 : 2.2;
      world.camPunchVel += isSlam ? 28 : 9;

      const n = state.bareLayers.length;
      computeBareTransforms();
      const landWorldX = world.topSurfaceX;
      const landWorldY = world.topSurfaceY;

      // Compute current effective inertia
      let Ieff = 0;
      for (let i = 0; i < n; i++) {
        const L = state.bareLayers[i];
        Ieff += L.mass * (L.localX * L.localX + L.localY * L.localY + (L.w * L.w + L.h * L.h) / 12);
      }
      Ieff = Math.max(1800, Ieff);

      // Reliable counterweight rescue detection (dual deltaX + localX check)
      const isCounterweight = absThetaBeforeDeg >= 6.0 && (
        (deltaX * thetaBefore < -2) || (localX * thetaBefore < -2)
      );
      const isDangerCounterweight = absThetaBeforeDeg >= 8.5 && isCounterweight;

      if (!isSlam) {
        state.lastActionTag = 'gentle';
        let alphaMode = 0.55;
        if (mat.id === 'SPRING') {
          alphaMode *= 0.5;
        }
        world.omega += (alphaMode * mat.mass * G_EQ * localX) / Ieff;

        if (mat.id === 'TAPE') {
          world.omega *= 0.65;
        }

        // Tea refill (auto opening base stool preserves full 100% warmth)
        state.teaTemp = isAutoOpening ? 100 : Math.min(100, state.teaTemp + (isCentered ? 24 : 18));

        // Steam recharge: every 2 gentle drops -> +1 steam (half-pip visible!)
        state.gentleDropHalf += 1;
        if (state.gentleDropHalf >= 2) {
          state.gentleDropHalf = 0;
          state.steam = Math.min(3, state.steam + 1);
        }

        // Greed multiplier progression & unlock
        if (!state.slamLocked) {
          state.greedTier = Math.min(9, state.greedTier + 1);
        } else {
          const postAbsDeg = Math.abs(world.theta * RAD_TO_DEG);
          if (Math.abs(deltaX) <= 8) {
            state.slamLocked = false;
            state.greedTier = Math.min(9, state.greedTier + 1);
            spawnFloatText('精准解锁!', landWorldX, landWorldY + 64, '#1B5E38', '#E9F8EE', 0.98);
          } else if (postAbsDeg < 7.5) {
            state.slamLocked = false;
            spawnFloatText('解锁倍率!', landWorldX, landWorldY + 64, '#1B5E38', '#E9F8EE', 0.95);
          }
        }

        const curMult = Caotai.getGreedMultiplier(state.greedTier);
        if (curMult > state.highestMultiplier) state.highestMultiplier = curMult;

        if (isAutoOpening) {
          world.firstAutoDropDone = true;
        } else if (snappedPerfect) {
          spawnFloatText('正中! ×' + curMult, landWorldX, landWorldY + 62, '#7A4200', '#FFF6D8', 0.96);
        }

        // Heavy BRICK gentle counterweight can also trigger rescue catch
        if (mat.id === 'BRICK' && isDangerCounterweight) {
          world.omega *= 0.45;
          world.theta *= 0.42;
          world.rescuePendingTimer = 0.42;
          world.rescuePendingDir = -Math.sign(thetaBefore);
        }

        if (cb.onLand) cb.onLand(mat.id, 'gentle', isCentered ? state.consecutiveCentered : 0);
      } else {
        // HEAVY SLAM (邪修重拍)
        state.lastActionTag = 'slam';
        world.shakeTimer = 0.16;
        world.shakeMag = 5.8;
        state.teaTemp = Math.min(100, state.teaTemp + 10);

        if (isCounterweight) {
          let alphaRescue = 2.40;
          if (mat.id === 'BRICK') alphaRescue *= 1.45;
          const counterTorqueSign = -Math.sign(thetaBefore);
          const leverMag = Math.max(18, Math.abs(localX) + Math.abs(deltaX) * 0.5);
          world.omega = world.omega * 0.35 + (counterTorqueSign * alphaRescue * mat.mass * G_EQ * leverMag) / Ieff;
          const pullRad = (mat.id === 'BRICK' ? 9.8 : 7.0) * DEG;
          world.theta = Math.sign(world.theta) * Math.max(0, Math.abs(world.theta) - pullRad);

          if (isDangerCounterweight) {
            world.rescuePendingTimer = 0.45;
            world.rescuePendingDir = counterTorqueSign;
          }
        } else {
          const alphaSlam = 1.95;
          world.omega += (alphaSlam * mat.mass * G_EQ * localX) / Ieff;
        }

        // Material-specific Heavy Slam craft
        if (mat.id === 'STOOL') {
          world.omega *= 0.40;
          if (absThetaBeforeDeg < 6.0) {
            triggerTeaSpill(landWorldX, landWorldY);
          } else {
            state.slamLocked = true;
            spawnFloatText('压实减振!', landWorldX, landWorldY + 62, '#962217', '#FBF6EC', 0.98);
          }
        } else if (mat.id === 'BRICK') {
          if (absThetaBeforeDeg < 6.0) {
            triggerTeaSpill(landWorldX, landWorldY);
          } else {
            state.slamLocked = true;
            spawnFloatText('重砖压秤!', landWorldX, landWorldY + 62, '#962217', '#FBF6EC', 0.98);
          }
        } else if (mat.id === 'TAPE') {
          // Tape weld: weld top 3 bare layers + instantaneously damp angular velocity, does NOT lock multiplier!
          const startIdx = Math.max(0, n - 3);
          for (let i = startIdx; i < n; i++) {
            state.bareLayers[i].welded = true;
          }
          world.omega *= 0.55;
          spawnTapeStrap(startIdx, n - 1, -1, 0.2);
          spawnTapeStrap(startIdx, n - 1, 1, 0.55);
          spawnTapeStrap(Math.max(0, n - 2), n - 1, -1, 0.85);
          spawnFloatText('胶带焊稳! 不锁倍', landWorldX, landWorldY + 64, '#7A4F00', '#FFF2B2', 1.04);
          if (cb.onTapeWeld) cb.onTapeWeld();
        } else if (mat.id === 'SPRING') {
          // Spring straightening wave: pull 2 layers beneath toward THEIR direct supporting layer <= 14u + ripple squash 0.82!
          const lowerStart = Math.max(0, n - 3);
          const lowerEnd = n - 2;
          for (let k = lowerStart; k <= lowerEnd; k++) {
            const supportX = k === 0 ? 0 : state.bareLayers[k - 1].localX;
            const oldX = state.bareLayers[k].localX;
            const diff = oldX - supportX;
            const pull = Math.min(Math.abs(diff), 14);
            const nextX = oldX - Math.sign(diff) * pull;
            state.bareLayers[k].localX = nextX;
            state.bareLayers[k].visualShiftX = (state.bareLayers[k].visualShiftX || 0) + (oldX - nextX);
            state.bareLayers[k].squashY = Math.min(state.bareLayers[k].squashY || 1, 0.82);
            state.bareLayers[k].squashVel = Math.min(state.bareLayers[k].squashVel || 0, -1.6);
          }
          if (n >= 2) {
            const supX = state.bareLayers[n - 2].localX;
            const oldTop = newLayer.localX;
            const diffTop = oldTop - supX;
            const nextTop = oldTop - Math.sign(diffTop) * Math.min(Math.abs(diffTop), 10);
            newLayer.localX = nextTop;
            newLayer.visualShiftX = oldTop - nextTop;
          }
          world.theta = Math.sign(world.theta) * Math.max(0, Math.abs(world.theta) - 4.5 * DEG);
          world.omega *= 0.45;
          world.springWaveTimer = 0.42;
          world.springWaveY = landWorldY;
          spawnFloatText('弹簧校直! 不锁倍', landWorldX, landWorldY + 64, '#1B4965', '#E5F4FF', 1.04);
          if (cb.onSpringStraighten) cb.onSpringStraighten();
        }

        if (cb.onLand) cb.onLand(mat.id, 'slam', 0);
      }

      // Dust & impact particles
      const dustCount = isSlam ? 12 : 6;
      const dustColor = mat.id === 'BRICK' ? '#C44D30' : (mat.id === 'TAPE' ? '#E8AA22' : '#D9C5A3');
      for (let i = 0; i < dustCount; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        spawnParticle(
          'dust',
          landWorldX + dir * (mat.w * 0.35 + Math.random() * 12),
          landWorldY - mat.h,
          dir * (36 + Math.random() * 72),
          16 + Math.random() * 34,
          isSlam ? 4.6 : 3.0,
          dustColor,
          0.42 + Math.random() * 0.2
        );
      }

      world.timeSinceLastLand = 0;
      world.thetaDeg = world.theta * RAD_TO_DEG;
      computeBareTransforms();

      // Immediate rescue catch check if counterweight brought |theta| < 4.5 deg right away
      if (world.rescuePendingTimer > 0 && Math.abs(world.thetaDeg) < 4.5) {
        triggerRescueCatch(world.topSurfaceX, world.topSurfaceY);
      }

      // Monotonic peak height tracking & height milestones
      state.recordPeakHeight(getCurrentHeightMeters());
      const landedMs = state.consumeMilestone();
      if (landedMs && cb.onMilestone) cb.onMilestone(landedMs);

      // Advance deck with crisis protection
      state.currentPieceType = state.deck.take(Math.abs(world.thetaDeg));
      state.nextPieceType = state.deck.peek();
      world.craneReloadTimer = 0.10;
    }

    world.triggerDrop = function triggerDrop(mode, isAutoOpening) {
      if (state.phase !== 'playing') return false;
      if (this.falling.active || this.sealing.active || this.ending.active || this.craneReloadTimer > 0) {
        return false;
      }

      const autoOpen = !!isAutoOpening;
      if (!autoOpen) {
        this.playerDroppedOnce = true;
        this.openingGraceActive = false;
        this.playerDropCount += 1;
      }

      if (mode === 'slam') {
        if (state.steam < 1) {
          if (cb.onEmptySteam) cb.onEmptySteam();
          return false;
        }
        state.steam -= 1;
        if (cb.onHeavySlamStart) cb.onHeavySlamStart();
      } else {
        if (cb.onGentleDropStart) cb.onGentleDropStart();
      }

      const mat = Caotai.MATERIALS[state.currentPieceType];
      this.falling.active = true;
      this.falling.type = mat.id;
      this.falling.mode = mode;
      this.falling.isAutoOpening = autoOpen;
      this.falling.x = this.craneX;
      this.falling.y = this.craneBlockY;
      this.falling.trailY = this.craneBlockY;
      this.falling.w = mat.w;
      this.falling.h = mat.h;
      // Gentle drop carries honest crane horizontal momentum (predicted by landing shadow); slam drops straight down
      this.falling.vx = (mode === 'slam' || autoOpen) ? 0 : this.craneVx * CRANE_MOMENTUM_CARRY;
      this.falling.vy = mode === 'slam' ? -180 : 0;
      return true;
    };

    function isTiltedForSeal() {
      return world.isPanic || Math.abs(world.thetaDeg) >= TILT_RED_DEG;
    }

    // Single-source-of-truth seal gate: allows BOTH steady 100% seal and tilted 70% "斜塔特价封顶"!
    world.canSealNow = function canSealNow() {
      return (
        state.phase === 'playing' &&
        state.bareLayers.length >= 3 &&
        !this.falling.active &&
        !this.sealing.active &&
        !this.ending.active &&
        this.timeSinceLastLand >= SEAL_SETTLE_TIME
      );
    };

    world.canBufferSealNow = function canBufferSealNow() {
      if (state.phase !== 'playing' || this.sealing.active || this.ending.active) return false;
      const n = state.bareLayers.length;
      if (n >= 3 && (this.falling.active || this.timeSinceLastLand < SEAL_SETTLE_TIME)) return true;
      if (n === 2 && this.falling.active) return true;
      return false;
    };

    world.canSeal = function canSeal() {
      const n = state.bareLayers.length;
      if (n < 3) {
        if (n === 2 && this.falling.active) return { ok: false, reason: 'bufferable' };
        return { ok: false, reason: 'few' };
      }
      if (this.sealing.active || this.ending.active) {
        return { ok: false, reason: 'busy' };
      }
      if (this.falling.active || this.timeSinceLastLand < SEAL_SETTLE_TIME) {
        return { ok: false, reason: 'bufferable' };
      }
      return { ok: true, reason: isTiltedForSeal() ? 'tilted' : 'ready' };
    };

    function executeSeal() {
      const bare = state.bareLayers;
      const n = bare.length;
      const bareH = getBareHeight();
      const mult = Caotai.getGreedMultiplier(state.greedTier);
      const isTilted = isTiltedForSeal();
      const payout = Caotai.calcSealPreview(bare, state.greedTier, state.segmentAllCentered, isTilted);
      const tierIndex = state.sealedTiers.length + 1;
      const styleIdx = (tierIndex - 1) % Caotai.FACADE_STYLES.length;
      const tierH = Math.min(112, 68 + n * 7);

      let stoolCount = 0;
      const snapshotLayers = [];
      for (let i = 0; i < n; i++) {
        const L = bare[i];
        if (L.type === 'STOOL') stoolCount += 1;
        const frac = bareH > 0 ? L.localY / bareH : 0;
        snapshotLayers.push({
          type: L.type,
          localX: Math.round(L.localX * 10) / 10,
          w: L.w,
          h: L.h,
          frozenAngle: Math.round((world.theta * Math.pow(frac, 1.15)) * 1000) / 1000,
          welded: !!L.welded,
        });
      }

      const tierRecord = {
        tierIndex,
        facadeStyle: Caotai.FACADE_STYLES[styleIdx],
        layerCount: n,
        tierHeight: tierH,
        greedMultiplier: mult,
        tierScore: payout,
        isTiltedSeal: isTilted,
        discountRate: isTilted ? TILTED_SEAL_DISCOUNT : 1.0,
        cutawayCorner: tierIndex % 2 === 1 ? 'BR' : 'BL',
        stoolCount,
        snapshotLayers,
      };

      world.sealBufferTimer = 0;
      world.sealing.active = true;
      world.sealing.timer = 0;
      world.sealing.duration = 0.28;
      world.sealing.startY = getTowerBaseY();
      world.sealing.bareHeight = bareH;
      world.sealing.tierHeight = tierH;
      world.sealing.tierRecord = tierRecord;
      world.sealing.pendingPayout = payout;
      world.camPunchY += 5.0;
      world.camPunchVel += 20;

      const colors = isTilted
        ? ['#F0A030', '#FBF6EC', '#D97229', '#FFE099']
        : ['#E8AA22', '#FBF6EC', '#D93829', '#C79E6B'];
      for (let i = 0; i < 24; i++) {
        spawnParticle(
          'confetti',
          (Math.random() - 0.5) * 140,
          world.sealing.startY + bareH * (0.3 + Math.random() * 0.7),
          (Math.random() - 0.5) * 165,
          68 + Math.random() * 115,
          4 + Math.random() * 3,
          colors[i % colors.length],
          0.9 + Math.random() * 0.45
        );
      }

      if (cb.onSealStart) cb.onSealStart(tierRecord);
      return true;
    }

    world.triggerSeal = function triggerSeal() {
      if (state.phase !== 'playing' || this.sealing.active || this.ending.active) return false;
      if (this.canSealNow()) {
        this.sealBufferTimer = 0;
        return executeSeal();
      }
      if (this.canBufferSealNow()) {
        this.sealBufferTimer = SEAL_BUFFER_DURATION;
        return true;
      }
      if (state.bareLayers.length < 3) {
        const need = 3 - state.bareLayers.length;
        spawnFloatText('再叠 ' + need + ' 层可封顶', world.topSurfaceX, world.topSurfaceY + 62, '#7A4F00', '#FFF6DC', 0.96);
        if (cb.onSealReject) cb.onSealReject();
      }
      return false;
    };

    function finishSeal() {
      const rec = world.sealing.tierRecord;
      const payout = world.sealing.pendingPayout;
      world.sealing.active = false;
      world.sealing.tierRecord = null;

      state.sealedTiers.push(rec);
      state.sealedTotalH += rec.tierHeight;
      state.score += payout;
      if (rec.isTiltedSeal) state.tiltedSealCount += 1;
      state.markFirstSealDone();
      if (rec.greedMultiplier > state.highestMultiplier) {
        state.highestMultiplier = rec.greedMultiplier;
      }

      // Reset bare stack cleanly
      state.bareLayers.length = 0;
      state.greedTier = 0;
      state.slamLocked = false;
      state.segmentAllCentered = true;
      state.consecutiveCentered = 0;
      for (let i = 0; i < tapeStrapPool.length; i++) tapeStrapPool[i].active = false;

      // Anti-turtle tea refill
      const F = state.sealedTiers.length;
      const teaRefill = F >= 5 ? Math.max(66, 100 - (F - 4) * 5) : 100;
      state.teaTemp = Math.max(state.teaTemp, teaRefill);

      // Zero tilt & calm manager
      world.theta = 0;
      world.omega = 0;
      world.thetaDeg = 0;
      world.isPanic = false;
      world.coyoteTimer = 0;
      world.rescuePendingTimer = 0;
      world.sealBufferTimer = 0;
      world.timeSinceLastLand = 1.0;

      computeBareTransforms();
      state.recordPeakHeight(getCurrentHeightMeters());
      const sealedMs = state.consumeMilestone();
      if (sealedMs && cb.onMilestone) cb.onMilestone(sealedMs);

      const styleLabel = Caotai.FACADE_NAMES[rec.facadeStyle] || '顶奢贴牌';
      if (rec.isTiltedSeal) {
        spawnFloatText('斜塔特价封顶 +' + Caotai.formatYen(payout).slice(1) + ' (7折)', 0, world.topSurfaceY + 62, '#7A3E00', '#FFE4A3', 1.12);
      } else {
        spawnFloatText(styleLabel + ' +' + Caotai.formatYen(payout).slice(1), 0, world.topSurfaceY + 62, '#7A4F00', '#FFF3C4', 1.12);
      }
      if (cb.onSealComplete) cb.onSealComplete(rec);
    }

    function triggerCollapse() {
      if (world.ending.active) return;

      // Lock & freeze monotonic peakHeightMeters BEFORE clearing bareLayers!
      const peakNow = state.recordPeakHeight(getCurrentHeightMeters());
      world.frozenDisplayHeight = peakNow;

      world.ending.active = true;
      world.ending.reason = 'collapse';
      world.ending.timer = 0;
      world.ending.delay = 1.22;
      world.ending.finished = false;
      world.sealBufferTimer = 0;
      state.gameOverReason = 'collapse';
      state.lastCollapseWindLevel = world.windLevel;

      const collapseSign = world.theta >= 0 ? 1 : -1;

      // Convert any in-flight falling block into live debris so nothing freezes mid-air behind the certificate!
      if (world.falling.active) {
        spawnDebris(
          world.falling.type,
          world.falling.x,
          world.falling.y,
          world.falling.w,
          world.falling.h,
          world.falling.vx + collapseSign * 42,
          Math.min(0, world.falling.vy * 0.45),
          0,
          collapseSign * 3.8
        );
        world.falling.active = false;
      }

      computeBareTransforms();
      // Launch the rooftop blue-and-white porcelain teacup as an independent tumbling rigid fragment!
      const cupX = world.topSurfaceX + (world.isPanic ? world.manager.cupAirX : 14);
      const cupY = world.topSurfaceY + (world.isPanic ? (28 + world.manager.cupAirY) : 26);
      spawnDebris(
        'TEACUP',
        cupX,
        cupY,
        18,
        14,
        collapseSign * (92 + Math.random() * 48),
        175 + Math.random() * 45,
        world.manager.cupAngle || 0,
        collapseSign * (9.5 + Math.random() * 4.5)
      );

      state.collapsedSnapshot = [];
      for (let i = 0; i < state.bareLayers.length; i++) {
        const L = state.bareLayers[i];
        const tr = bareTransforms[i];
        const wx = tr ? tr.x : L.localX;
        const wy = tr ? tr.y : (getTowerBaseY() + L.localY);
        const ang = tr ? tr.angle : world.theta;
        state.collapsedSnapshot.push({
          type: L.type,
          localX: L.localX,
          w: L.w,
          h: L.h,
          frozenAngle: ang,
          welded: L.welded,
        });
        spawnDebris(
          L.type,
          wx,
          wy,
          L.w,
          L.h,
          collapseSign * (58 + i * 28 + Math.random() * 45),
          42 + i * 18,
          ang,
          collapseSign * (2.6 + Math.random() * 4.2)
        );
      }
      state.bareLayers.length = 0;
      world.bareTransformCount = 0;
      for (let i = 0; i < tapeStrapPool.length; i++) tapeStrapPool[i].active = false;

      // Peel strips of luxury marble wallpaper off lower sealed tiers
      const paperColors = ['#F4EFE4', '#EEF0F2', '#F5EFE1', '#F6F1E7'];
      const tiersCount = state.sealedTiers.length;
      for (let i = 0; i < Math.min(10, tiersCount * 2 + 3); i++) {
        const py = PEDESTAL_TOP_Y + Math.random() * Math.max(60, state.sealedTotalH);
        spawnPeeledWallpaper(
          (Math.random() - 0.5) * 124,
          py,
          collapseSign * (32 + Math.random() * 78),
          28 + Math.random() * 55,
          paperColors[i % paperColors.length]
        );
      }

      world.shakeTimer = 0.36;
      world.shakeMag = 8.8;
      if (cb.onCollapseStart) cb.onCollapseStart();
    }

    function triggerTeaCold() {
      if (world.ending.active) return;

      const peakNow = state.recordPeakHeight(getCurrentHeightMeters());
      world.frozenDisplayHeight = peakNow;

      world.ending.active = true;
      world.ending.reason = 'tea_cold';
      world.ending.timer = 0;
      world.ending.delay = 0.78;
      world.ending.finished = false;
      world.sealBufferTimer = 0;
      state.gameOverReason = 'tea_cold';
      world.isPanic = false;
      spawnFloatText('茶凉撤资!', world.topSurfaceX, world.topSurfaceY + 48, '#2B5B7A', '#E6F2FA', 1.12);
      if (cb.onTeaColdStart) cb.onTeaColdStart();
    }

    function stepTowerSubstep(dtSub) {
      const bare = state.bareLayers;
      const n = bare.length;
      if (n === 0) {
        world.theta = 0;
        world.omega = 0;
        world.thetaDeg = 0;
        world.isPanic = false;
        world.coyoteTimer = 0;
        return;
      }

      const bareH = getBareHeight();
      const top = bare[n - 1];
      let mSum = M_MGR;
      let mxSum = M_MGR * top.localX;
      let mySum = M_MGR * (bareH + 22);
      let Ieff = 0;
      let weldedSum = 0;

      for (let i = 0; i < n; i++) {
        const L = bare[i];
        mSum += L.mass;
        mxSum += L.mass * L.localX;
        mySum += L.mass * L.localY;
        Ieff += L.mass * (L.localX * L.localX + L.localY * L.localY + (L.w * L.w + L.h * L.h) / 12);
        if (L.welded) weldedSum += 1;
      }
      Ieff = Math.max(1800, Ieff);

      const xCOM = mxSum / mSum;
      const yCOM = mySum / mSum;
      const wBar = weldedSum / n;

      const Kstruct = (135000 * (1 + 0.55 * wBar)) / (1 + 0.19 * Math.pow(Math.max(0, n - 1), 1.35));
      const Cdamp = 15000 * (1 + 0.45 * wBar);
      // Strong lateral wind torque coupling: unwelded mid-high stacks visibly tilt toward 7.5°+, tape weld saves them!
      const Fwind = 0.32 * world.windAccel;

      const gravTorque = mSum * G_EQ * (xCOM * Math.cos(world.theta) + yCOM * Math.sin(world.theta));
      const springTorque = -Kstruct * world.theta;
      const dampTorque = -Cdamp * world.omega;
      const windTorque = Fwind * yCOM * (1 - 0.30 * wBar);

      const alpha = (gravTorque + springTorque + dampTorque + windTorque) / Ieff;
      world.omega += alpha * dtSub;

      // 1.5s Coyote Rescue Window between 16 deg and 26 deg (outward velocity clamped <= 0.11 rad/s)
      const absDegNow = Math.abs(world.theta * RAD_TO_DEG);
      if (absDegNow >= 16.0) {
        world.coyoteTimer += dtSub;
        const outward = world.omega * Math.sign(world.theta);
        if (outward > 0 && absDegNow < 24.5) {
          world.omega *= (1 - 4.2 * dtSub);
          const maxOut = 0.11;
          if (Math.abs(world.omega) > maxOut) {
            world.omega = Math.sign(world.omega) * maxOut;
          }
        }
      } else if (absDegNow < 14.0) {
        world.coyoteTimer = Math.max(0, world.coyoteTimer - dtSub * 2.5);
      }

      world.theta += world.omega * dtSub;
      world.thetaDeg = world.theta * RAD_TO_DEG;
      const absDeg = Math.abs(world.thetaDeg);

      // Hysteresis panic transition (enter >= 8.5 deg, exit < 6.5 deg) + instant savior promotion
      if (!world.isPanic && absDeg >= 8.5) {
        world.isPanic = true;
        state.deck.applyCrisisProtection(absDeg);
        state.nextPieceType = state.deck.peek();
      } else if (world.isPanic && absDeg < 6.5) {
        world.isPanic = false;
      }

      // Rescue catch check when returning past 4.5 deg after counterweight strike
      if (world.rescuePendingTimer > 0 && absDeg < 4.5) {
        computeBareTransforms();
        triggerRescueCatch(world.topSurfaceX, world.topSurfaceY);
      }

      // Collapse trigger
      if (world.coyoteTimer >= 1.5 || absDeg > 26.0) {
        triggerCollapse();
      }
    }

    function updateSprings(dt) {
      // Layer damped squashY & spring straightening visualShiftX
      const shiftDecay = Math.exp(-16 * dt);
      for (let i = 0; i < state.bareLayers.length; i++) {
        const L = state.bareLayers[i];
        const sqErr = 1.0 - L.squashY;
        L.squashVel += (sqErr * 280 - L.squashVel * 18) * dt;
        L.squashY += L.squashVel * dt;
        if (Math.abs(1.0 - L.squashY) < 0.002 && Math.abs(L.squashVel) < 0.01) {
          L.squashY = 1.0;
          L.squashVel = 0;
        }
        if (L.visualShiftX) {
          L.visualShiftX *= shiftDecay;
          if (Math.abs(L.visualShiftX) < 0.08) L.visualShiftX = 0;
        }
      }

      // Stack compression spring
      world.stackCompressVel += (-world.stackCompress * 220 - world.stackCompressVel * 18) * dt;
      world.stackCompress += world.stackCompressVel * dt;
      if (Math.abs(world.stackCompress) < 0.02 && Math.abs(world.stackCompressVel) < 0.05) {
        world.stackCompress = 0;
        world.stackCompressVel = 0;
      }

      // Camera recoil spring
      world.camPunchVel += (-world.camPunchY * 180 - world.camPunchVel * 16) * dt;
      world.camPunchY += world.camPunchVel * dt;
      if (Math.abs(world.camPunchY) < 0.02 && Math.abs(world.camPunchVel) < 0.05) {
        world.camPunchY = 0;
        world.camPunchVel = 0;
      }
    }

    function updatePools(dt) {
      for (let i = 0; i < debrisPool.length; i++) {
        const d = debrisPool[i];
        if (!d.active) continue;
        d.life += dt;
        d.vy -= 1250 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.angle += d.vAngle * dt;

        const floorY = d.h * 0.5;
        if (d.y < floorY && d.vy < 0 && d.bounces < 3) {
          d.y = floorY;
          const speed = Math.abs(d.vy);
          d.vy = speed * 0.42;
          d.vx *= 0.72;
          d.vAngle *= 0.65;
          d.bounces += 1;
          if (speed > 90 && cb.onDebrisBounce) {
            cb.onDebrisBounce(d.type, speed);
          }
        }
        if (d.life > 3.2 || d.y < -260) {
          d.active = false;
        }
      }

      for (let i = 0; i < particlePool.length; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        if (p.kind === 'ring') {
          p.size += 148 * dt;
        } else if (p.kind === 'confetti') {
          p.vy -= 210 * dt;
          p.vx *= (1 - 1.2 * dt);
          p.x += (p.vx + Math.sin(p.life * 9 + p.rot) * 28) * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;
        } else if (p.kind === 'tea' || p.kind === 'brick') {
          p.vy -= 520 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          p.vy -= 90 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }

      for (let i = 0; i < floatTextPool.length; i++) {
        const ft = floatTextPool[i];
        if (!ft.active) continue;
        ft.life += dt;
        if (ft.life >= ft.maxLife) {
          ft.active = false;
          continue;
        }
        ft.y += ft.vy * dt;
        ft.vy *= (1 - 2.6 * dt);
      }

      for (let i = 0; i < tapeStrapPool.length; i++) {
        const s = tapeStrapPool[i];
        if (!s.active) continue;
        s.progress = Math.min(1, s.progress + dt * 6.8);
      }

      for (let i = 0; i < peeledWallpaperPool.length; i++) {
        const w = peeledWallpaperPool[i];
        if (!w.active) continue;
        w.life += dt;
        if (w.life >= w.maxLife) {
          w.active = false;
          continue;
        }
        w.vy -= 140 * dt;
        w.x += (w.vx + Math.sin(w.life * 7) * 32) * dt;
        w.y += w.vy * dt;
        w.rot += w.vRot * dt;
      }
    }

    world.step = function step(rawDt) {
      const dt = Math.min(rawDt, 0.05);
      this.elapsedTime += dt;

      if (state.phase === 'title') {
        updateCraneGeometry(dt);
        this.manager.tapPhase += dt * (112 / 60) * Math.PI * 2;
        return;
      }

      if (state.phase !== 'playing') return;

      // 90ms Hitstop freeze frame (sparkle flash advances subtly)
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.rescueFlashTimer = Math.max(0, this.rescueFlashTimer - dt * 0.5);
        return;
      }

      state.runDuration += dt;
      if (state.rescueCooldown > 0) state.rescueCooldown = Math.max(0, state.rescueCooldown - dt);
      if (this.rescueFlashTimer > 0) this.rescueFlashTimer = Math.max(0, this.rescueFlashTimer - dt);
      if (this.teaSpillTimer > 0) this.teaSpillTimer = Math.max(0, this.teaSpillTimer - dt);
      if (this.rescuePendingTimer > 0) this.rescuePendingTimer = Math.max(0, this.rescuePendingTimer - dt);
      if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.springWaveTimer > 0) this.springWaveTimer = Math.max(0, this.springWaveTimer - dt);
      if (this.craneReloadTimer > 0) this.craneReloadTimer = Math.max(0, this.craneReloadTimer - dt);
      if (this.manager.glintTimer > 0) this.manager.glintTimer = Math.max(0, this.manager.glintTimer - dt);

      this.timeSinceLastLand += dt;
      updateSprings(dt);

      // Ending sequence (collapse debris or cold tea stamp)
      if (this.ending.active) {
        this.ending.timer += dt;
        if (this.ending.reason === 'tea_cold') {
          this.manager.coldTeaProgress = Math.min(1, this.ending.timer / 0.55);
        }
        updatePools(dt);
        if (!this.ending.finished && this.ending.timer >= this.ending.delay) {
          this.ending.finished = true;
          // Clear any active floating callout banners (e.g. "茶凉撤资!") before showing settlement modal
          clearFloatTexts();
          // Save locked monotonic peakHeightMeters (NEVER zeroed post-collapse height!)
          state.saveBestIfNeeded(state.peakHeightMeters);
          if (cb.onGameOver) cb.onGameOver();
        }
        return;
      }

      // Sealing animation (280ms velvet curtain)
      if (this.sealing.active) {
        this.sealing.timer += dt;
        updatePools(dt);
        if (this.sealing.timer >= this.sealing.duration) {
          finishSeal();
        }
        return;
      }

      updateWind(dt);
      updateCraneGeometry(dt);

      // Tea cooling while piece hangs on crane hook (frozen during opening grace until player's first drop, max 15s)
      if (!this.falling.active) {
        if (isTeaGraceFrozen()) {
          this.openingGraceRemaining = Math.max(0, this.openingGraceRemaining - dt);
          if (this.openingGraceRemaining <= 0) {
            this.openingGraceActive = false;
          }
        } else {
          const coolRate = getTeaCoolRate();
          state.teaTemp = Math.max(0, state.teaTemp - coolRate * dt);
          if (state.teaTemp <= 0) {
            triggerTeaCold();
            return;
          }
        }
      }

      // Falling piece kinematics
      if (this.falling.active) {
        const mat = Caotai.MATERIALS[this.falling.type];
        const ay = this.falling.mode === 'slam' ? -G_SLAM : -G_GENTLE;
        const ax = this.falling.mode === 'slam' ? 0 : this.windAccel * mat.windFactor * 0.62;
        this.falling.vx += ax * dt;
        this.falling.vy += ay * dt;
        this.falling.x += this.falling.vx * dt;
        this.falling.y += this.falling.vy * dt;

        const targetY = this.topSurfaceY + mat.h * 0.5;
        if (this.falling.y <= targetY) {
          this.falling.active = false;
          applyLanding(this.falling, this.falling.mode);
          this.falling.isAutoOpening = false;
        }
      }

      // Fixed-step 1D tower torque simulation
      this.accumulator += dt;
      while (this.accumulator >= DT_FIXED) {
        stepTowerSubstep(DT_FIXED);
        this.accumulator -= DT_FIXED;
        if (this.ending.active) break;
      }

      computeBareTransforms();

      // 0.6s Seal pre-input buffer: automatically execute seal the instant tower settles!
      if (!this.ending.active && !this.sealing.active && this.sealBufferTimer > 0) {
        this.sealBufferTimer = Math.max(0, this.sealBufferTimer - dt);
        if (this.canSealNow()) {
          this.sealBufferTimer = 0;
          executeSeal();
          return;
        }
      }

      // Coyote danger sparks
      if (!this.ending.active && Math.abs(this.thetaDeg) >= 16.0 && Math.random() < 0.45) {
        const dir = Math.sign(this.theta);
        spawnParticle(
          'brick',
          this.topSurfaceX + dir * 32 + (Math.random() - 0.5) * 18,
          this.topSurfaceY - 8,
          dir * (25 + Math.random() * 55),
          20 + Math.random() * 45,
          3.2,
          '#D93829',
          0.45
        );
      }

      // Manager expressive rig update
      this.manager.tapPhase += dt * (112 / 60) * Math.PI * 2 * (state.teaTemp <= 40 ? 1.85 : 1.0);
      if (this.isPanic) {
        this.manager.kickPhase += dt * 12 * Math.PI * 2;
        const panicRatio = Math.min(1, (Math.abs(this.thetaDeg) - 6.5) / 14);
        const targetAirY = 24 + panicRatio * 14 + Math.sin(this.elapsedTime * 11) * 4;
        this.manager.cupAirY += (targetAirY - this.manager.cupAirY) * Math.min(1, dt * 16);
        this.manager.cupAirX += (-Math.sign(this.theta) * 14 * panicRatio - this.manager.cupAirX) * Math.min(1, dt * 12);
        this.manager.cupAngle += dt * 8.5 * Math.sign(this.theta || 1);
        if (Math.random() < 0.22) {
          spawnParticle('tea', this.topSurfaceX + this.manager.cupAirX, this.topSurfaceY + 26 + this.manager.cupAirY, (Math.random() - 0.5) * 65, 25 + Math.random() * 35, 2.5, '#C27B24', 0.45);
        }
        if (!this.ending.active && this.manager.cupAirY > 12 && cb.onTeacupRattle) {
          cb.onTeacupRattle();
        }
      } else {
        this.manager.cupAirY += (0 - this.manager.cupAirY) * Math.min(1, dt * 18);
        this.manager.cupAirX += (0 - this.manager.cupAirX) * Math.min(1, dt * 18);
        this.manager.cupAngle *= Math.max(0, 1 - dt * 16);
      }

      updatePools(dt);
    };

    world.getTowerBaseY = getTowerBaseY;
    world.getBareHeight = getBareHeight;
    world.getStackTopY = getStackTopY;
    world.getCurrentHeightMeters = getCurrentHeightMeters;
    world.getDisplayHeightMeters = getDisplayHeightMeters;
    world.getSupportSurface = getSupportSurface;
    world.getPredictedLanding = getPredictedLanding;
    world.getTeaCoolRate = getTeaCoolRate;
    world.getTeaRemainingSeconds = getTeaRemainingSeconds;
    world.isTeaGraceFrozen = isTeaGraceFrozen;
    world.getTiltStatus = getTiltStatus;
    world.isTiltedForSeal = isTiltedForSeal;
    world.computeBareTransforms = computeBareTransforms;
    world.clearFloatTexts = clearFloatTexts;
    world.PEDESTAL_TOP_Y = PEDESTAL_TOP_Y;

    return world;
  }

  Caotai.createPhysicsWorld = createPhysicsWorld;
})(window);

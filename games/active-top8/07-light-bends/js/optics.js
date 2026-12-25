/* 《这束光不走直线》纯离线 2D 解析光学引擎 (360 x 450 逻辑坐标系，主循环零 GC) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LightBendsOptics = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var STAGE_W = 360;
  var STAGE_H = 450;
  var DEG = Math.PI / 180;
  var RAD = 180 / Math.PI;
  var EPS = 1e-3;
  var MAX_DEPTH = 20;
  var MIN_INTENSITY = 0.01;
  var MAX_SEGS = 512;
  var MAX_QUEUE = 192;

  // 波段枚举: 0=白光, 1=红(656nm), 2=绿(546nm), 3=蓝(450nm)
  var BAND_WHITE = 0;
  var BAND_RED = 1;
  var BAND_GREEN = 2;
  var BAND_BLUE = 3;

  // 重火石玻璃 (SF10) 柯西折射率
  var N_FLINT = [1.734, 1.717, 1.734, 1.762];
  var N_CROWN = 1.52;
  var N_WATER = 1.333;
  var N_AIR = 1.0;

  // 水流物理参数
  var STREAM_G = 175.0;
  var STREAM_R0 = 12.0;
  var STREAM_STEPS = 56;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function normDeg(a) {
    var r = a % 360;
    return r < 0 ? r + 360 : r;
  }

  // 预分配静态缓冲池，确保主循环 0 对象分配
  function createTraceResult() {
    return {
      // 每段占 10 个 float: x1, y1, x2, y2, band, intensity, polS, polP, polMode(0=natural/partial,1=linear), polAngleDeg
      segData: new Float32Array(MAX_SEGS * 10),
      segRayId: new Int16Array(MAX_SEGS),
      segFlags: new Uint8Array(MAX_SEGS),
      segCount: 0,
      // 交点特效缓冲: x, y, nx, ny, incDeg, refDeg, kind(1=reflect,2=refract,3=tir,4=leak,5=absorb,6=polarize,7=waterRefract), band
      hitData: new Float32Array(MAX_SEGS * 8),
      hitItemIdx: new Int16Array(MAX_SEGS),
      hitCount: 0,
      // 抛物水流包络点: upper(x,y) & lower(x,y), length = (STREAM_STEPS + 1) * 4
      streamEnv: new Float32Array((STREAM_STEPS + 1) * 4),
      streamPoints: 0,
      streamEndX: 0,
      streamEndY: 0,
      streamLeaked: false,
      streamLeakX: 0,
      streamLeakY: 0,
      streamBounces: 0,
      streamMinIncDeg: 90,
      // 焦散/靶标汇总统计
      maxChainDepth: 0,
      opticalEvents: 0,
      mediumMask: 1,
      mediumCount: 1,
      ballFocusHits: 0,
      newspaperHits: 0,
      redBoxHit: false,
      badBoxHit: false,
      algaeBlueHit: false,
      glareResidual: 0,
      glareHitPainting: false,
      orchidIntensity: 0,
      orchidHit: false,
      mainTargetHit: false,
      mainTargetCount: 0,
      pothosHit: false,
      windmillHit: false,
      catCurtainHit: false,
      chimeHit: false,
      sandboxChimeMask: 0,
      sandboxChimeHits: 0,
      targetWarmth: new Float32Array(8),
      hazardType: '',
      // 实时可读物理遥测（纯中文界面使用）
      telemetry: {
        incDeg: 0,
        refDeg: 0,
        eventKind: 0, // 1=反射, 2=折射, 3=全反
        critDeg: 0,
        mediumN: 1.0,
        transPct: 100,
        glarePct: 0,
        orchidPct: 0,
        focusCount: 0,
        pothosCount: 0,
        streamBounces: 0,
        streamMinInc: 90,
        isBrewster: false,
        brewsterIncDeg: 0,
        anyOpticalHit: false,
        mirrorHit: false,
        splitterHit: false,
        ballHit: false,
        prismHit: false,
        prismIncDeg: 0,
        tankHypHit: false,
        tankIncDeg: 0,
        tankRefDeg: 0,
        tankEventKind: 0,
        tankCritDeg: 0,
        waterSurfaceHit: false,
        waterIncDeg: 0,
        waterRefDeg: 0,
        waterEventKind: 0,
        bottleHit: false
      }
    };
  }

  // 预分配光线队列（每个元素 15 float）
  // 0:ox, 1:oy, 2:dx, 3:dy, 4:band, 5:intensity, 6:polS, 7:polP, 8:polMode, 9:polAngleRad, 10:depth, 11:curN, 12:tag, 13:rayId, 14:flags
  var _rayQueue = new Float32Array(MAX_QUEUE * 15);
  var _qHead = 0;
  var _qTail = 0;
  var _l2TargetSeen = new Uint8Array(32);
  var _l2HazardSeen = new Uint8Array(32);
  var _l10PothosSeen = new Uint8Array(32);
  var _primaryPrimSeen = new Uint8Array(64);

  function recordPrimaryEvent(out, pIdx, band, flags, allowRepeat) {
    if ((flags & 8) === 0) return;
    if (allowRepeat || band === BAND_WHITE) {
      out.opticalEvents++;
      return;
    }
    var slot = (pIdx + 32) & 63;
    if (!_primaryPrimSeen[slot]) {
      _primaryPrimSeen[slot] = 1;
      out.opticalEvents++;
    }
  }

  function qReset() {
    _qHead = 0;
    _qTail = 0;
  }

  function qPush(ox, oy, dx, dy, band, intensity, polS, polP, polMode, polAngleRad, depth, curN, tag, rayId, flags) {
    if (_qTail >= MAX_QUEUE || depth > MAX_DEPTH || intensity < MIN_INTENSITY) return;
    var base = _qTail * 15;
    _rayQueue[base] = ox;
    _rayQueue[base + 1] = oy;
    _rayQueue[base + 2] = dx;
    _rayQueue[base + 3] = dy;
    _rayQueue[base + 4] = band;
    _rayQueue[base + 5] = intensity;
    _rayQueue[base + 6] = polS;
    _rayQueue[base + 7] = polP;
    _rayQueue[base + 8] = polMode;
    _rayQueue[base + 9] = polAngleRad;
    _rayQueue[base + 10] = depth;
    _rayQueue[base + 11] = curN;
    _rayQueue[base + 12] = tag;
    _rayQueue[base + 13] = rayId !== undefined ? rayId : 0;
    _rayQueue[base + 14] = flags !== undefined ? flags : 0;
    _qTail++;
  }

  function addSegment(out, x1, y1, x2, y2, band, intensity, polS, polP, polMode, polAngleDeg, rayId, flags) {
    if (out.segCount >= MAX_SEGS) return;
    var idx = out.segCount;
    var i = idx * 10;
    out.segData[i] = x1;
    out.segData[i + 1] = y1;
    out.segData[i + 2] = x2;
    out.segData[i + 3] = y2;
    out.segData[i + 4] = band;
    out.segData[i + 5] = intensity;
    out.segData[i + 6] = polS;
    out.segData[i + 7] = polP;
    out.segData[i + 8] = polMode;
    out.segData[i + 9] = polAngleDeg;
    out.segRayId[idx] = rayId !== undefined ? rayId : 0;
    out.segFlags[idx] = flags !== undefined ? flags : 0;
    out.segCount++;
  }

  function addHit(out, x, y, nx, ny, incDeg, refDeg, kind, band, itemIdx) {
    if (out.hitCount >= MAX_SEGS) return;
    var idx = out.hitCount;
    var i = idx * 8;
    out.hitData[i] = x;
    out.hitData[i + 1] = y;
    out.hitData[i + 2] = nx;
    out.hitData[i + 3] = ny;
    out.hitData[i + 4] = incDeg;
    out.hitData[i + 5] = refDeg;
    out.hitData[i + 6] = kind;
    out.hitData[i + 7] = band;
    out.hitItemIdx[idx] = itemIdx !== undefined ? itemIdx : -1;
    out.hitCount++;
  }

  // 射线与线段求交 (返回 t > EPS，无交返回 -1)
  function intersectRaySegment(ox, oy, dx, dy, ax, ay, bx, by) {
    var sx = bx - ax;
    var sy = by - ay;
    var denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-9) return -1;
    var qpx = ax - ox;
    var qpy = ay - oy;
    var t = (qpx * sy - qpy * sx) / denom;
    if (t <= EPS) return -1;
    var u = (qpx * dy - qpy * dx) / denom;
    if (u < -2e-4 || u > 1 + 2e-4) return -1;
    return t;
  }

  // 射线与圆求交 (返回最小正交距 t > EPS，无交返回 -1)
  function intersectRayCircle(ox, oy, dx, dy, cx, cy, r) {
    var fx = ox - cx;
    var fy = oy - cy;
    var b = fx * dx + fy * dy;
    var c = fx * fx + fy * fy - r * r;
    var disc = b * b - c;
    if (disc < 0) return -1;
    var sq = Math.sqrt(disc);
    var t1 = -b - sq;
    if (t1 > EPS) return t1;
    var t2 = -b + sq;
    if (t2 > EPS) return t2;
    return -1;
  }

  // 点到线段最小距离平方
  function pointToSegDistSq(px, py, x1, y1, x2, y2) {
    var vx = x2 - x1;
    var vy = y2 - y1;
    var wx = px - x1;
    var wy = py - y1;
    var lenSq = vx * vx + vy * vy;
    if (lenSq < 1e-9) return wx * wx + wy * wy;
    var t = (wx * vx + wy * vy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    var cx = x1 + t * vx - px;
    var cy = y1 + t * vy - py;
    return cx * cx + cy * cy;
  }

  // 线段与矩形 (x1,y1)-(x2,y2) 或竖直窗缝求交判断
  function segIntersectsVerticalWindow(x1, y1, x2, y2, wx, wyMin, wyMax) {
    var dx = x2 - x1;
    if (Math.abs(dx) < 1e-7) return false;
    var t = (wx - x1) / dx;
    if (t < 0 || t > 1) return false;
    var y = y1 + t * (y2 - y1);
    return y >= wyMin && y <= wyMax;
  }

  function segIntersectsHorizontalWindow(x1, y1, x2, y2, wy, wxMin, wxMax) {
    var dy = y2 - y1;
    if (Math.abs(dy) < 1e-7) return false;
    var t = (wy - y1) / dy;
    if (t < 0 || t > 1) return false;
    var x = x1 + t * (x2 - x1);
    return x >= wxMin && x <= wxMax;
  }

  // 预分配每帧解析图元表（零 GC 复用）
  var MAX_PRIMS = 260;
  // prim: ax, ay, bx, by, type, idx, nIn, nOut, aux1, aux2
  // type: 1=mirror, 2=blocker, 3=prismFace, 4=tankHyp, 5=tankWall, 6=waterSurface, 7=waterBottom,
  //       8=polarizer, 9=beamSplitter, 10=streamUpper, 11=streamLower, 12=bottleWindow, 13=sphere(circle), 14=glassPrismFace, 15=catCurtain
  var _primF = new Float32Array(MAX_PRIMS * 10);
  var _primCount = 0;

  function clearPrims() {
    _primCount = 0;
  }

  function pushPrim(ax, ay, bx, by, type, idx, nIn, nOut, aux1, aux2) {
    if (_primCount >= MAX_PRIMS) return;
    var p = _primCount * 10;
    _primF[p] = ax;
    _primF[p + 1] = ay;
    _primF[p + 2] = bx;
    _primF[p + 3] = by;
    _primF[p + 4] = type;
    _primF[p + 5] = idx;
    _primF[p + 6] = nIn;
    _primF[p + 7] = nOut;
    _primF[p + 8] = aux1;
    _primF[p + 9] = aux2;
    _primCount++;
  }

  // 构造等边 60° 三棱镜 3 顶点（p_rot = 0° 时顶点在 270°/30°/150°）
  function getPrismVertices(cx, cy, side, rotDeg, outArr) {
    var rc = side / Math.sqrt(3);
    var baseAngles = [270, 30, 150];
    for (var i = 0; i < 3; i++) {
      var a = (baseAngles[i] + rotDeg) * DEG;
      outArr[i * 2] = cx + Math.cos(a) * rc;
      outArr[i * 2 + 1] = cy + Math.sin(a) * rc;
    }
    return outArr;
  }

  var _triV = new Float32Array(6);

  // 生成抛物水流双包络（圆柱水流连续性公式）
  function buildWaterStream(bottle, state, out) {
    var v0 = state[bottle.v0Key] !== undefined ? state[bottle.v0Key] : bottle.v0Default;
    var x0 = bottle.nozzleX;
    var y0 = bottle.nozzleY;
    var yStop = bottle.basinY || 374;
    var tMax = Math.sqrt(Math.max(0.01, (2 * (yStop - y0)) / STREAM_G));
    out.streamPoints = STREAM_STEPS + 1;

    var prevUx = 0, prevUy = 0, prevLx = 0, prevLy = 0;
    for (var i = 0; i <= STREAM_STEPS; i++) {
      var t = (i / STREAM_STEPS) * tMax;
      var cx = x0 + v0 * t;
      var cy = y0 + 0.5 * STREAM_G * t * t;
      var vx = v0;
      var vy = STREAM_G * t;
      var spd = Math.sqrt(vx * vx + vy * vy);
      // 圆柱水流连续性半宽收细
      var rw = STREAM_R0 * Math.sqrt(v0 / spd);
      // 沿速度法向偏移 (+vy/spd, -vx/spd) 指向右上方(上沿), (-vy/spd, +vx/spd) 指向左下方(下沿)
      var nxUp = vy / spd;
      var nyUp = -vx / spd;
      var ux = cx + nxUp * rw;
      var uy = cy + nyUp * rw;
      var lx = cx - nxUp * rw;
      var ly = cy - nyUp * rw;

      var idx = i * 4;
      out.streamEnv[idx] = ux;
      out.streamEnv[idx + 1] = uy;
      out.streamEnv[idx + 2] = lx;
      out.streamEnv[idx + 3] = ly;

      if (i > 0) {
        pushPrim(prevUx, prevUy, ux, uy, 10, i, N_WATER, N_AIR, v0, tMax);
        pushPrim(prevLx, prevLy, lx, ly, 11, i, N_WATER, N_AIR, v0, tMax);
      }
      prevUx = ux;
      prevUy = uy;
      prevLx = lx;
      prevLy = ly;
      if (i === STREAM_STEPS) {
        out.streamEndX = cx;
        out.streamEndY = cy;
      }
    }
  }

  // 计算器件当前坐标（支持固定点、水平滑轨、竖直滑轨、倾斜滑轨）
  function getItemPos(item, state) {
    if (item.railType === 'line') {
      var t = clamp(state[item.tKey] !== undefined ? state[item.tKey] : item.tDefault, 0, 1);
      return {
        x: item.x0 + (item.x1 - item.x0) * t,
        y: item.y0 + (item.y1 - item.y0) * t
      };
    }
    if (item.railType === 'horiz') {
      var x = clamp(state[item.xKey] !== undefined ? state[item.xKey] : item.xDefault, item.minX, item.maxX);
      return { x: x, y: item.y };
    }
    if (item.railType === 'vert') {
      var y = clamp(state[item.yKey] !== undefined ? state[item.yKey] : item.yDefault, item.minY, item.maxY);
      return { x: item.x, y: y };
    }
    return { x: item.x, y: item.y };
  }

  // 根据关卡与状态构建所有解析光学图元
  function buildScenePrims(level, state, out) {
    clearPrims();
    var items = level.items;
    var i, item, pos, ang, c, s, hl;

    for (i = 0; i < items.length; i++) {
      item = items[i];
      pos = getItemPos(item, state);

      if (item.kind === 'mirror') {
        ang = (state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault) * DEG;
        c = Math.cos(ang);
        s = Math.sin(ang);
        hl = item.halfLen || 32;
        pushPrim(pos.x - c * hl, pos.y - s * hl, pos.x + c * hl, pos.y + s * hl, 1, i, 1, 1, ang, 0);
      } else if (item.kind === 'beamSplitter') {
        ang = (state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault) * DEG;
        c = Math.cos(ang);
        s = Math.sin(ang);
        hl = item.halfLen || 34;
        pushPrim(pos.x - c * hl, pos.y - s * hl, pos.x + c * hl, pos.y + s * hl, 9, i, item.ratio || 0.5, 0, ang, 0);
      } else if (item.kind === 'waterBall') {
        var filled = state[item.fillKey] !== undefined ? !!state[item.fillKey] : true;
        // 即使放水也记录圆体，但折射率=1.00（薄空气壳不聚光）
        pushPrim(pos.x, pos.y, item.radius || 38, filled ? 1 : 0, 13, i, filled ? N_WATER : N_AIR, N_AIR, 0, 0);
      } else if (item.kind === 'glassTank') {
        var tFilled = state[item.fillKey] !== undefined ? !!state[item.fillKey] : false;
        var leg = item.leg || 56;
        var half = leg * 0.5;
        var nEnv = tFilled ? N_WATER : N_AIR;
        if (item.orient === 'down') {
          // TankA / L8 T1: 直角在左下 (cx-half, cy+half), 斜边 (cx-half, cy-half) -> (cx+half, cy+half)
          var xL = pos.x - half;
          var xR = pos.x + half;
          var yT = pos.y - half;
          var yB = pos.y + half;
          // 左竖直边（入射边，空槽空气->玻璃，满槽水->玻璃）
          pushPrim(xL, yT, xL, yB, 14, i, N_CROWN, nEnv, 1, 0);
          // 底水平边（出射边）
          pushPrim(xL, yB, xR, yB, 14, i, N_CROWN, nEnv, 2, 0);
          // 45° 斜边（发生全反射或破全反射的关键面！）
          pushPrim(xL, yT, xR, yB, 4, i, N_CROWN, nEnv, tFilled ? 1 : 0, 1);
          // 若注水且有右出射壁（第 8 关水箱右侧水->空气折射）
          if (tFilled && item.rightWallX) {
            pushPrim(item.rightWallX, yT - 10, item.rightWallX, yB + 14, 5, i, N_WATER, N_AIR, 1, 0);
          }
          // 若注水且有左入水壁（第 8 关水平入射进入水箱为法向入射，0°不变）
        } else if (item.orient === 'up') {
          // TankB: 直角在左上 (cx-half, cy-half), 斜边 (cx-half, cy+half) -> (cx+half, cy-half)
          var xL2 = pos.x - half;
          var xR2 = pos.x + half;
          var yT2 = pos.y - half;
          var yB2 = pos.y + half;
          // 顶水平边（法向入射）
          pushPrim(xL2, yT2, xR2, yT2, 14, i, N_CROWN, nEnv, 1, 0);
          // 左竖直边（空槽全反射向左出射）
          pushPrim(xL2, yT2, xL2, yB2, 14, i, N_CROWN, nEnv, 2, 0);
          // 45° 斜边
          pushPrim(xL2, yB2, xR2, yT2, 4, i, N_CROWN, nEnv, tFilled ? 1 : 0, 2);
          // 水槽底壁 y = bottomY (水->空气二次折射)
          if (tFilled && item.bottomY) {
            pushPrim(xL2 - 14, item.bottomY, xR2 + 14, item.bottomY, 7, i, N_WATER, N_AIR, 0, 0);
          }
        }
      } else if (item.kind === 'prism') {
        var rot = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
        getPrismVertices(pos.x, pos.y, item.side || 64, rot, _triV);
        // 三条边（顺时针顺序：0->1, 1->2, 2->0）
        pushPrim(_triV[0], _triV[1], _triV[2], _triV[3], 3, i, N_FLINT[0], N_AIR, pos.x, pos.y);
        pushPrim(_triV[2], _triV[3], _triV[4], _triV[5], 3, i, N_FLINT[0], N_AIR, pos.x, pos.y);
        pushPrim(_triV[4], _triV[5], _triV[0], _triV[1], 3, i, N_FLINT[0], N_AIR, pos.x, pos.y);
      } else if (item.kind === 'card') {
        var halfH = (item.height || 14) * 0.5;
        pushPrim(pos.x, pos.y - halfH, pos.x, pos.y + halfH, 2, i, 1, 1, 0, 0);
      } else if (item.kind === 'polarizer') {
        var pAng = state[item.angKey] !== undefined ? state[item.angKey] : item.angDefault;
        var segAng = (item.segAngleDeg !== undefined ? item.segAngleDeg : 90) * DEG;
        var phl = (item.length || 60) * 0.5;
        var pc = Math.cos(segAng);
        var ps = Math.sin(segAng);
        pushPrim(pos.x - pc * phl, pos.y - ps * phl, pos.x + pc * phl, pos.y + ps * phl, 8, i, pAng, item.role || 0, 0, 0);
      } else if (item.kind === 'bottle') {
        buildWaterStream(item, state, out);
        // 瓶背进光窗（用于引导与进入水体）
        pushPrim(item.winX, item.winYMin, item.winX, item.winYMax, 12, i, N_WATER, N_AIR, item.nozzleX, item.nozzleY);
      }
    }

    // 关卡静态光学件（固定折返镜、鱼缸水面、静水托盘、固定起偏片、分束片、暗箱挡板）
    var statics = level.statics || [];
    for (i = 0; i < statics.length; i++) {
      var st = statics[i];
      if (st.kind === 'mirror') {
        ang = st.ang * DEG;
        c = Math.cos(ang);
        s = Math.sin(ang);
        hl = st.halfLen || 50;
        pushPrim(st.x - c * hl, st.y - s * hl, st.x + c * hl, st.y + s * hl, 1, -1 - i, 1, 1, ang, 0);
      } else if (st.kind === 'beamSplitter') {
        ang = st.ang * DEG;
        c = Math.cos(ang);
        s = Math.sin(ang);
        hl = st.halfLen || 28;
        pushPrim(st.x - c * hl, st.y - s * hl, st.x + c * hl, st.y + s * hl, 9, -1 - i, st.ratio || 0.5, 0, ang, 0);
      } else if (st.kind === 'fishTank') {
        var fFilled = state[st.fillKey] !== undefined ? !!state[st.fillKey] : true;
        if (fFilled) {
          pushPrim(st.xMin, st.surfaceY, st.xMax, st.surfaceY, 6, -1 - i, N_WATER, N_AIR, 0, 0);
        }
        // 鱼缸左右玻璃壁（用于防止漏出误判）
        pushPrim(st.xMax, st.surfaceY, st.xMax, st.bottomY, 2, -1 - i, 1, 1, 1, 0);
        pushPrim(st.xMin, st.surfaceY, st.xMin, st.bottomY, 2, -1 - i, 1, 1, 1, 0);
        pushPrim(st.xMin, st.bottomY, st.xMax, st.bottomY, 2, -1 - i, 1, 1, 2, 0);
      } else if (st.kind === 'waterTray') {
        // 静水托盘：顶水面产生真实菲涅耳反射(含布鲁斯特角消P分量) + 折射入水，底面出射回空气
        pushPrim(st.xMin, st.surfaceY, st.xMax, st.surfaceY, 6, -1 - i, N_WATER, N_AIR, 1, 0);
        pushPrim(st.xMin, st.bottomY, st.xMax, st.bottomY, 7, -1 - i, N_WATER, N_AIR, 0, 0);
      } else if (st.kind === 'fixedPolarizer') {
        var fSegAng = (st.segAngleDeg !== undefined ? st.segAngleDeg : 126.87) * DEG;
        var fhl = (st.length || 56) * 0.5;
        var fc = Math.cos(fSegAng);
        var fs = Math.sin(fSegAng);
        pushPrim(st.x - fc * fhl, st.y - fs * fhl, st.x + fc * fhl, st.y + fs * fhl, 8, -1 - i, st.axisDeg || 0, 99, 0, 0);
      } else if (st.kind === 'blocker') {
        pushPrim(st.x1, st.y1, st.x2, st.y2, 2, -1 - i, 1, 1, 0, 0);
      }
    }

    // 实体胡桃木搁板全部设为真实遮光体（上下表面+左右端面，杜绝光束穿木板）
    var shelves = level.shelves || [];
    for (i = 0; i < shelves.length; i++) {
      var sh = shelves[i];
      if (sh.noBlock) continue;
      var sy1 = sh.y + 1;
      var sy2 = sh.y + 9;
      pushPrim(sh.x1, sy1, sh.x2, sy1, 2, -500 - i, 1, 1, 0, 0);
      pushPrim(sh.x1, sy2, sh.x2, sy2, 2, -500 - i, 1, 1, 0, 0);
      pushPrim(sh.x1, sy1, sh.x1, sy2, 2, -500 - i, 1, 1, 0, 0);
      pushPrim(sh.x2, sy1, sh.x2, sy2, 2, -500 - i, 1, 1, 0, 0);
    }

    // 橘猫惊醒拉下木片百叶帘后，百叶帘成为真实遮光体（完整护住猫身，消除光线穿模）
    if (state._catCurtain && level.hazards) {
      for (i = 0; i < level.hazards.length; i++) {
        var hz = level.hazards[i];
        if (hz.kind === 'cat') {
          var cx1 = hz.x - 24;
          var cx2 = hz.x + 24;
          var cy1 = hz.y - 29;
          var cy2 = hz.y + 18;
          pushPrim(cx1, cy1, cx2, cy1, 15, -600 - i, 1, 1, 0, 0);
          pushPrim(cx1, cy2, cx2, cy2, 15, -600 - i, 1, 1, 0, 0);
          pushPrim(cx1, cy1, cx1, cy2, 15, -600 - i, 1, 1, 0, 0);
          pushPrim(cx2, cy1, cx2, cy2, 15, -600 - i, 1, 1, 0, 0);
        }
      }
    }
  }

  // 射线与舞台外框求交（避免射线无限延伸）
  function intersectBounds(ox, oy, dx, dy) {
    var tMin = 1e9;
    var t;
    if (dx > 1e-7) {
      t = (STAGE_W - ox) / dx;
      if (t > EPS && t < tMin) tMin = t;
    } else if (dx < -1e-7) {
      t = (0 - ox) / dx;
      if (t > EPS && t < tMin) tMin = t;
    }
    if (dy > 1e-7) {
      t = (STAGE_H - oy) / dy;
      if (t > EPS && t < tMin) tMin = t;
    } else if (dy < -1e-7) {
      t = (0 - oy) / dy;
      if (t > EPS && t < tMin) tMin = t;
    }
    return tMin < 1e8 ? tMin : 600;
  }

  // 求解单次界面斯涅尔折射 + 菲涅耳偏振反射
  // nx, ny 必须指向入射侧 (dot(D, N) < 0)
  function solveFresnel(dx, dy, nx, ny, n1, n2) {
    var cosI = -(dx * nx + dy * ny);
    if (cosI < 0) {
      nx = -nx;
      ny = -ny;
      cosI = -cosI;
    }
    cosI = clamp(cosI, 0, 1);
    var eta = n1 / n2;
    var sin2T = eta * eta * (1 - cosI * cosI);
    var rx = dx + 2 * cosI * nx;
    var ry = dy + 2 * cosI * ny;
    var incDeg = Math.acos(cosI) * RAD;
    if (sin2T >= 1.0 - 1e-9) {
      return {
        tir: true,
        incDeg: incDeg,
        refDeg: incDeg,
        rx: rx,
        ry: ry,
        tx: 0,
        ty: 0,
        Rs: 1,
        Rp: 1,
        nx: nx,
        ny: ny
      };
    }
    var cosT = Math.sqrt(1 - sin2T);
    var tx = eta * dx + (eta * cosI - cosT) * nx;
    var ty = eta * dy + (eta * cosI - cosT) * ny;
    var tLen = Math.sqrt(tx * tx + ty * ty) || 1;
    tx /= tLen;
    ty /= tLen;
    var rsNum = n1 * cosI - n2 * cosT;
    var rsDen = n1 * cosI + n2 * cosT;
    var rpNum = n2 * cosI - n1 * cosT;
    var rpDen = n2 * cosI + n1 * cosT;
    var rs = rsDen !== 0 ? rsNum / rsDen : 0;
    var rp = rpDen !== 0 ? rpNum / rpDen : 0;
    return {
      tir: false,
      incDeg: incDeg,
      refDeg: Math.acos(clamp(cosT, 0, 1)) * RAD,
      rx: rx,
      ry: ry,
      tx: tx,
      ty: ty,
      Rs: rs * rs,
      Rp: rp * rp,
      nx: nx,
      ny: ny
    };
  }

  // 主解析追踪入口
  function traceScene(level, state, out) {
    if (!out) out = createTraceResult();
    out.segCount = 0;
    out.hitCount = 0;
    out.streamPoints = 0;
    out.streamLeaked = false;
    out.streamBounces = 0;
    out.streamMinIncDeg = 90;
    out.maxChainDepth = 0;
    out.opticalEvents = 0;
    out.mediumMask = 1;
    out.mediumCount = 1;
    for (var psi = 0; psi < 64; psi++) _primaryPrimSeen[psi] = 0;
    out.ballFocusHits = 0;
    out.newspaperHits = 0;
    out.redBoxHit = false;
    out.badBoxHit = false;
    out.algaeBlueHit = false;
    out.glareResidual = 0;
    out.glareHitPainting = false;
    out.orchidIntensity = 0;
    out.orchidHit = false;
    out.mainTargetHit = false;
    out.mainTargetCount = 0;
    out.pothosHit = false;
    out.windmillHit = false;
    out.catCurtainHit = false;
    out.chimeHit = false;
    out.sandboxChimeMask = 0;
    out.sandboxChimeHits = 0;
    for (var twi = 0; twi < 8; twi++) out.targetWarmth[twi] = 0;
    out.hazardType = '';

    var tel = out.telemetry;
    tel.incDeg = 0;
    tel.refDeg = 0;
    tel.eventKind = 0;
    tel.critDeg = 0;
    tel.mediumN = 1.0;
    tel.transPct = 100;
    tel.glarePct = 0;
    tel.orchidPct = 0;
    tel.focusCount = 0;
    tel.pothosCount = 0;
    tel.streamBounces = 0;
    tel.streamMinInc = 90;
    tel.isBrewster = false;
    tel.brewsterIncDeg = 0;
    tel.anyOpticalHit = false;
    tel.mirrorHit = false;
    tel.splitterHit = false;
    tel.ballHit = false;
    tel.prismHit = false;
    tel.prismIncDeg = 0;
    tel.tankHypHit = false;
    tel.tankIncDeg = 0;
    tel.tankRefDeg = 0;
    tel.tankEventKind = 0;
    tel.tankCritDeg = 0;
    tel.waterSurfaceHit = false;
    tel.waterIncDeg = 0;
    tel.waterRefDeg = 0;
    tel.waterEventKind = 0;
    tel.bottleHit = false;

    buildScenePrims(level, state, out);
    qReset();

    // 发射光源射线
    var sources = level.sources;
    for (var sIdx = 0; sIdx < sources.length; sIdx++) {
      var src = sources[sIdx];
      var rad = src.dirDeg * DEG;
      var sdx = Math.cos(rad);
      var sdy = Math.sin(rad);
      var count = src.rayCount || 1;
      var spacing = src.spacing || 0;
      var px = -sdy;
      var py = sdx;
      var halfIdx = (count - 1) * 0.5;
      var primaryIdx = Math.floor(halfIdx);
      for (var rIdx = 0; rIdx < count; rIdx++) {
        var off = (rIdx - halfIdx) * spacing;
        var ox = src.x + px * off;
        var oy = src.y + py * off;
        var baseFlags = (rIdx === primaryIdx) ? 8 : 0;
        // 自然光 polS = 0.5, polP = 0.5, polMode = 0
        qPush(ox, oy, sdx, sdy, BAND_WHITE, 1.0, 0.5, 0.5, 0, 0, 0, N_AIR, sIdx, sIdx * 32 + rIdx, baseFlags);
      }
    }

    // 遍历光线队列
    while (_qHead < _qTail) {
      var qb = _qHead * 15;
      _qHead++;
      var ox = _rayQueue[qb];
      var oy = _rayQueue[qb + 1];
      var dx = _rayQueue[qb + 2];
      var dy = _rayQueue[qb + 3];
      var band = _rayQueue[qb + 4] | 0;
      var intensity = _rayQueue[qb + 5];
      var polS = _rayQueue[qb + 6];
      var polP = _rayQueue[qb + 7];
      var polMode = _rayQueue[qb + 8] | 0;
      var polAngleRad = _rayQueue[qb + 9];
      var depth = _rayQueue[qb + 10] | 0;
      var curN = _rayQueue[qb + 11];
      var tag = _rayQueue[qb + 12] | 0;
      var rayId = _rayQueue[qb + 13] | 0;
      var flags = _rayQueue[qb + 14] | 0;

      if (depth > out.maxChainDepth) out.maxChainDepth = depth;

      var bestT = intersectBounds(ox, oy, dx, dy);
      var bestP = -1;

      for (var pi = 0; pi < _primCount; pi++) {
        var pb = pi * 10;
        var pType = _primF[pb + 4] | 0;
        var tHit;
        if (pType === 13) {
          tHit = intersectRayCircle(ox, oy, dx, dy, _primF[pb], _primF[pb + 1], _primF[pb + 2]);
        } else {
          tHit = intersectRaySegment(ox, oy, dx, dy, _primF[pb], _primF[pb + 1], _primF[pb + 2], _primF[pb + 3]);
        }
        if (tHit > EPS && tHit < bestT) {
          bestT = tHit;
          bestP = pi;
        }
      }

      var hx = ox + dx * bestT;
      var hy = oy + dy * bestT;
      addSegment(out, ox, oy, hx, hy, band, intensity, polS, polP, polMode, polAngleRad * RAD, rayId, flags);

      if (bestP < 0) continue;

      var bp = bestP * 10;
      var ax = _primF[bp];
      var ay = _primF[bp + 1];
      var bx = _primF[bp + 2];
      var by = _primF[bp + 3];
      var type = _primF[bp + 4] | 0;
      var pIdx = _primF[bp + 5] | 0;
      var nIn = _primF[bp + 6];
      var nOut = _primF[bp + 7];
      var aux1 = _primF[bp + 8];
      var aux2 = _primF[bp + 9];

      // 计算图元法线
      var nx, ny;
      if (type === 13) {
        var rLen = bx || 38;
        nx = (hx - ax) / rLen;
        ny = (hy - ay) / rLen;
      } else if (type === 10 || type === 11) {
        // 抛物水流解析平滑法线：消除折线分段弦角跳变导致的锯齿空洞，保持完全真实的水流连续性光学
        var sxS = bx - ax;
        var syS = by - ay;
        var segLenSq = sxS * sxS + syS * syS || 1;
        var fracU = clamp(((hx - ax) * sxS + (hy - ay) * syS) / segLenSq, 0, 1);
        var tSpan = aux2 > 0 ? aux2 : 1.0;
        var tHit = ((pIdx - 1 + fracU) / STREAM_STEPS) * tSpan;
        var v0S = aux1 > 1 ? aux1 : 80;
        var sideSign = type === 10 ? 1 : -1;
        var dtN = 1e-4;
        var t1 = tHit > dtN ? tHit - dtN : 0;
        var t2 = tHit + dtN;
        var vy1 = STREAM_G * t1;
        var spd1 = Math.sqrt(v0S * v0S + vy1 * vy1);
        var rw1 = STREAM_R0 * Math.sqrt(v0S / spd1);
        var px1 = v0S * t1 + sideSign * (vy1 / spd1) * rw1;
        var py1 = 0.5 * STREAM_G * t1 * t1 - sideSign * (v0S / spd1) * rw1;
        var vy2 = STREAM_G * t2;
        var spd2 = Math.sqrt(v0S * v0S + vy2 * vy2);
        var rw2 = STREAM_R0 * Math.sqrt(v0S / spd2);
        var px2 = v0S * t2 + sideSign * (vy2 / spd2) * rw2;
        var py2 = 0.5 * STREAM_G * t2 * t2 - sideSign * (v0S / spd2) * rw2;
        var txS = px2 - px1;
        var tyS = py2 - py1;
        var tLenS = Math.sqrt(txS * txS + tyS * tyS) || 1;
        nx = -tyS / tLenS;
        ny = txS / tLenS;
      } else {
        var sx = bx - ax;
        var sy = by - ay;
        var sLen = Math.sqrt(sx * sx + sy * sy) || 1;
        nx = -sy / sLen;
        ny = sx / sLen;
      }

      if (type === 1) {
        // 平面镜全反射
        if (dx * nx + dy * ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        var cosI = -(dx * nx + dy * ny);
        var rx = dx + 2 * cosI * nx;
        var ry = dy + 2 * cosI * ny;
        var iDeg = Math.acos(clamp(cosI, 0, 1)) * RAD;
        addHit(out, hx, hy, nx, ny, iDeg, iDeg, 1, band, pIdx);
        recordPrimaryEvent(out, pIdx, band, flags, false);
        tel.anyOpticalHit = true;
        if (pIdx >= 0) tel.mirrorHit = true;
        if (tel.incDeg === 0) {
          tel.incDeg = iDeg;
          tel.refDeg = iDeg;
          tel.eventKind = 1;
        }
        qPush(hx + rx * EPS, hy + ry * EPS, rx, ry, band, intensity * 0.98, polS, polP, polMode, polAngleRad, depth + 1, curN, tag, rayId, flags);
      } else if (type === 2) {
        // 不透明黑卡 / 挡板 / 胡桃木搁板吸收
        addHit(out, hx, hy, nx, ny, 0, 0, 5, band, pIdx);
      } else if (type === 15) {
        // 橘猫拉下的木片百叶帘（真实遮光吸收并维持惊醒态）
        out.catCurtainHit = true;
        addHit(out, hx, hy, nx, ny, 0, 0, 5, band, pIdx);
      } else if (type === 13) {
        // 圆水球（双球面折射）
        var isFilled = by > 0.5;
        tel.anyOpticalHit = true;
        tel.ballHit = true;
        if (!isFilled) {
          // 空球：薄空气壳，直穿不聚光
          qPush(hx + dx * EPS * 4, hy + dy * EPS * 4, dx, dy, band, intensity * 0.96, polS, polP, polMode, polAngleRad, depth + 1, N_AIR, tag, rayId, flags);
        } else {
          // 判断入球还是出球：外法线指向圆外，若 dot(D, N) < 0 则从空气入水
          out.mediumMask |= 2;
          recordPrimaryEvent(out, pIdx, band, flags, true);
          var entering = (dx * nx + dy * ny) < 0;
          var n1 = entering ? N_AIR : N_WATER;
          var n2 = entering ? N_WATER : N_AIR;
          var resB = solveFresnel(dx, dy, nx, ny, n1, n2);
          if (resB.tir) {
            addHit(out, hx, hy, resB.nx, resB.ny, resB.incDeg, resB.incDeg, 3, band, pIdx);
            qPush(hx + resB.rx * EPS * 3, hy + resB.ry * EPS * 3, resB.rx, resB.ry, band, intensity * 0.9, polS, polP, polMode, polAngleRad, depth + 1, n1, tag, rayId, flags);
          } else {
            addHit(out, hx, hy, resB.nx, resB.ny, resB.incDeg, resB.refDeg, 2, band, pIdx);
            var outFlags = entering ? flags : (flags | 1);
            qPush(hx + resB.tx * EPS * 3, hy + resB.ty * EPS * 3, resB.tx, resB.ty, band, intensity * 0.97, polS, polP, polMode, polAngleRad, depth + 1, n2, tag, rayId, outFlags);
          }
          tel.mediumN = N_WATER;
          tel.incDeg = resB.incDeg;
          tel.refDeg = resB.refDeg;
          tel.eventKind = resB.tir ? 3 : 2;
        }
      } else if (type === 3) {
        // 重火石玻璃等边三棱镜（入棱镜自动色散为 R/G/B）
        // 用三棱镜中心 (aux1, aux2) 判定外法线方向
        tel.anyOpticalHit = true;
        tel.prismHit = true;
        out.mediumMask |= 8;
        var midX = 0.5 * (ax + bx) - aux1;
        var midY = 0.5 * (ay + by) - aux2;
        if (nx * midX + ny * midY < 0) {
          nx = -nx;
          ny = -ny;
        }
        var pEnter = (dx * nx + dy * ny) < 0;
        if (pEnter && band === BAND_WHITE) {
          recordPrimaryEvent(out, pIdx, band, flags, true);
          // 拆分为红、绿、蓝三波段独立追踪
          for (var b = BAND_RED; b <= BAND_BLUE; b++) {
            var resP = solveFresnel(dx, dy, nx, ny, N_AIR, N_FLINT[b]);
            if (!resP.tir) {
              qPush(hx + resP.tx * EPS * 4, hy + resP.ty * EPS * 4, resP.tx, resP.ty, b, intensity * 0.95, polS, polP, polMode, polAngleRad, depth + 1, N_FLINT[b], tag, rayId, flags);
              if (b === BAND_GREEN) {
                addHit(out, hx, hy, resP.nx, resP.ny, resP.incDeg, resP.refDeg, 2, b, pIdx);
                tel.incDeg = resP.incDeg;
                tel.refDeg = resP.refDeg;
                tel.prismIncDeg = resP.incDeg;
                tel.eventKind = 2;
                tel.mediumN = N_FLINT[b];
              }
            }
          }
        } else {
          var nGlass = N_FLINT[band] || N_FLINT[0];
          var pn1 = pEnter ? N_AIR : nGlass;
          var pn2 = pEnter ? nGlass : N_AIR;
          var resP2 = solveFresnel(dx, dy, nx, ny, pn1, pn2);
          if (pEnter && tel.prismIncDeg === 0) tel.prismIncDeg = resP2.incDeg;
          if ((flags & 8) !== 0 && (band === BAND_WHITE || band === BAND_GREEN)) {
            out.opticalEvents++;
          }
          if (resP2.tir) {
            addHit(out, hx, hy, resP2.nx, resP2.ny, resP2.incDeg, resP2.incDeg, 3, band, pIdx);
            qPush(hx + resP2.rx * EPS * 4, hy + resP2.ry * EPS * 4, resP2.rx, resP2.ry, band, intensity * 0.92, polS, polP, polMode, polAngleRad, depth + 1, pn1, tag, rayId, flags);
          } else {
            addHit(out, hx, hy, resP2.nx, resP2.ny, resP2.incDeg, resP2.refDeg, 2, band, pIdx);
            qPush(hx + resP2.tx * EPS * 4, hy + resP2.ty * EPS * 4, resP2.tx, resP2.ty, band, intensity * 0.95, polS, polP, polMode, polAngleRad, depth + 1, pn2, tag, rayId, flags);
          }
        }
      } else if (type === 14) {
        // 45° 玻璃砖直角边（入射/出射）
        out.mediumMask |= 4;
        if (nOut > 1.2) out.mediumMask |= 2;
        // 若当前在空气/水(curN < 1.45)则进入玻璃，否则离开玻璃
        var gEnter = curN < 1.45;
        var gn1 = gEnter ? curN : nIn;
        var gn2 = gEnter ? nIn : nOut;
        var resG = solveFresnel(dx, dy, nx, ny, gn1, gn2);
        if (resG.tir) {
          addHit(out, hx, hy, resG.nx, resG.ny, resG.incDeg, resG.incDeg, 3, band, pIdx);
          qPush(hx + resG.rx * EPS * 4, hy + resG.ry * EPS * 4, resG.rx, resG.ry, band, intensity * 0.95, polS, polP, polMode, polAngleRad, depth + 1, gn1, tag, rayId, flags);
        } else {
          qPush(hx + resG.tx * EPS * 4, hy + resG.ty * EPS * 4, resG.tx, resG.ty, band, intensity * 0.97, polS, polP, polMode, polAngleRad, depth + 1, gn2, tag, rayId, flags);
        }
      } else if (type === 4) {
        // 45° 玻璃砖斜边（临界角全内反射 / 倒水破全反射）
        out.mediumMask |= 4;
        if (nOut > 1.2) out.mediumMask |= 2;
        recordPrimaryEvent(out, pIdx, band, flags, true);
        var th1 = curN > 1.45 ? N_CROWN : nOut;
        var th2 = curN > 1.45 ? nOut : N_CROWN;
        var resH = solveFresnel(dx, dy, nx, ny, th1, th2);
        var critH = Math.asin(clamp(nOut / N_CROWN, 0, 1)) * RAD;
        tel.anyOpticalHit = true;
        tel.tankHypHit = true;
        tel.tankIncDeg = resH.incDeg;
        tel.tankCritDeg = critH;
        tel.incDeg = resH.incDeg;
        tel.mediumN = nOut;
        tel.critDeg = critH;
        if (resH.tir) {
          addHit(out, hx, hy, resH.nx, resH.ny, resH.incDeg, resH.incDeg, 3, band, pIdx);
          tel.refDeg = resH.incDeg;
          tel.eventKind = 3;
          tel.tankRefDeg = resH.incDeg;
          tel.tankEventKind = 3;
          qPush(hx + resH.rx * EPS * 4, hy + resH.ry * EPS * 4, resH.rx, resH.ry, band, intensity * 0.98, polS, polP, polMode, polAngleRad, depth + 1, th1, tag, rayId, flags);
        } else {
          addHit(out, hx, hy, resH.nx, resH.ny, resH.incDeg, resH.refDeg, 2, band, pIdx);
          tel.refDeg = resH.refDeg;
          tel.eventKind = 2;
          tel.tankRefDeg = resH.refDeg;
          tel.tankEventKind = 2;
          qPush(hx + resH.tx * EPS * 4, hy + resH.ty * EPS * 4, resH.tx, resH.ty, band, intensity * 0.95, polS, polP, polMode, polAngleRad, depth + 1, th2, tag, rayId, flags);
        }
      } else if (type === 5 || type === 7) {
        // 水槽侧壁 / 水槽底壁（水 -> 空气折射）
        out.mediumMask |= 2;
        var wEnter = curN < 1.15;
        var wn1 = wEnter ? N_AIR : N_WATER;
        var wn2 = wEnter ? N_WATER : N_AIR;
        var resW = solveFresnel(dx, dy, nx, ny, wn1, wn2);
        if (!resW.tir) {
          recordPrimaryEvent(out, pIdx, band, flags, true);
          addHit(out, hx, hy, resW.nx, resW.ny, resW.incDeg, resW.refDeg, 2, band, pIdx);
          qPush(hx + resW.tx * EPS * 4, hy + resW.ty * EPS * 4, resW.tx, resW.ty, band, intensity * 0.97, polS, polP, polMode, polAngleRad, depth + 1, wn2, tag, rayId, flags);
        }
      } else if (type === 6) {
        // 鱼缸水面 / 静水托盘水面 (菲涅耳反射 + 斯涅尔折射)
        out.mediumMask |= 2;
        recordPrimaryEvent(out, pIdx, band, flags, true);
        var sEnter = curN < 1.15;
        var sn1 = sEnter ? N_AIR : N_WATER;
        var sn2 = sEnter ? N_WATER : N_AIR;
        var resS = solveFresnel(dx, dy, nx, ny, sn1, sn2);
        tel.anyOpticalHit = true;
        tel.waterSurfaceHit = true;
        tel.waterIncDeg = resS.incDeg;
        tel.waterRefDeg = resS.tir ? resS.incDeg : resS.refDeg;
        tel.waterEventKind = resS.tir ? 3 : 2;
        tel.incDeg = resS.incDeg;
        tel.refDeg = resS.refDeg;
        tel.eventKind = resS.tir ? 3 : 2;
        tel.mediumN = N_WATER;
        tel.critDeg = Math.asin(N_AIR / N_WATER) * RAD;
        if (resS.tir) {
          addHit(out, hx, hy, resS.nx, resS.ny, resS.incDeg, resS.incDeg, 3, band, pIdx);
          qPush(hx + resS.rx * EPS * 4, hy + resS.ry * EPS * 4, resS.rx, resS.ry, band, intensity * 0.95, polS, polP, polMode, polAngleRad, depth + 1, sn1, tag, rayId, flags);
        } else {
          // 仅静水托盘 (aux1 > 0.5) 标识 kind=7 以便法线尺精准标亮布鲁斯特角 53.1°；鱼缸(aux1===0)为常规水面折射
          addHit(out, hx, hy, resS.nx, resS.ny, resS.incDeg, resS.refDeg, (sEnter && aux1 > 0.5) ? 7 : 2, band, pIdx);
          if (aux1 > 0.5 && sEnter && Math.abs(resS.incDeg - 53.13) <= 1.5 && Math.abs(resS.incDeg + resS.refDeg - 90) <= 2.5) {
            tel.isBrewster = true;
            tel.brewsterIncDeg = resS.incDeg;
          }
          // 透射分支（更新菲涅耳偏振分量）
          var tPolS = polS * (1 - resS.Rs);
          var tPolP = polP * (1 - resS.Rp);
          var tInt = tPolS + tPolP;
          if (tInt > MIN_INTENSITY) {
            qPush(hx + resS.tx * EPS * 4, hy + resS.ty * EPS * 4, resS.tx, resS.ty, band, tInt, tPolS, tPolP, 0, 0, depth + 1, sn2, tag, rayId, flags);
          }
          // 若为静水托盘 (aux1 === 1)，发射真实菲涅耳偏振反射眩光（布鲁斯特角 Rp=0 -> 纯水平 S 偏振！）
          if (aux1 > 0.5) {
            var rPolS = polS * resS.Rs;
            var rPolP = polP * resS.Rp;
            var rInt = rPolS + rPolP;
            if (rInt > 0.002) {
              // 以相对眩光强度追踪（视觉与检测用归一化比例 polS/rInt, polP/rInt，但保留真实偏振比）
              var normS = rPolS / rInt;
              var normP = rPolP / rInt;
              qPush(hx + resS.rx * EPS * 4, hy + resS.ry * EPS * 4, resS.rx, resS.ry, band, 0.85, normS, normP, 0, 0, depth + 1, sn1, 101, rayId, flags);
            }
          }
        }
      } else if (type === 8) {
        // 偏振片 / 检偏片（统一马吕斯定律与自然光恒透 50%）
        // nIn = 透光轴角度 (0°=水平 S 轴, 90°=竖直 P 轴)
        tel.anyOpticalHit = true;
        var axisRad = nIn * DEG;
        var outInt;
        if (polMode === 0) {
          // 非偏振或部分偏振光 (polS, polP): I_out = polS * cos^2(phi) + polP * sin^2(phi)
          // 自然光 (0.5, 0.5) 恒透 0.50 (50%)！
          // 水面布鲁斯特角反射光 (1.0, 0.0) 在 phi=90° 时恒透 0.00 (0%)！
          var cA = Math.cos(axisRad);
          var sA = Math.sin(axisRad);
          outInt = polS * cA * cA + polP * sA * sA;
        } else {
          // 已起偏纯线偏振光：严格服从马吕斯定律 I_out = I_in * cos^2(phi - phi_0)
          var cDiff = Math.cos(axisRad - polAngleRad);
          outInt = intensity * cDiff * cDiff;
        }

        // 记录遥测（区分眩光路与幽兰路）
        if (tag === 101) {
          // 眩光残余率（占入射眩光百分比）
          var ratioGlare = outInt / Math.max(1e-6, polS + polP);
          out.glareResidual = ratioGlare;
          tel.glarePct = Math.round(ratioGlare * 1000) / 10;
        } else if (nOut === 2) {
          // 检偏片 PolB：相对起偏后光强的马吕斯透射率（45° = 50%）
          var malusPct = polMode === 1 ? Math.pow(Math.cos(axisRad - polAngleRad), 2) * 100 : 50;
          tel.transPct = Math.round(malusPct * 10) / 10;
          tel.orchidPct = tel.transPct;
        }

        addHit(out, hx, hy, nx, ny, nIn, outInt * 100, 6, band, pIdx);
        // 即使极暗也允许眩光路推进一小步以便判断是否命中画卷，其他则按阈值截断
        if (outInt >= 0.0005 || tag === 101) {
          qPush(hx + dx * EPS * 4, hy + dy * EPS * 4, dx, dy, band, Math.max(outInt, tag === 101 ? 0.012 : 0), outInt, 0, 1, axisRad, depth + 1, curN, tag, rayId, flags);
        }
      } else if (type === 9) {
        // 半透分束片（透射 + 反射）
        if (dx * nx + dy * ny > 0) {
          nx = -nx;
          ny = -ny;
        }
        var cosBS = -(dx * nx + dy * ny);
        var bsRx = dx + 2 * cosBS * nx;
        var bsRy = dy + 2 * cosBS * ny;
        var bsDeg = Math.acos(clamp(cosBS, 0, 1)) * RAD;
        tel.anyOpticalHit = true;
        tel.splitterHit = true;
        if (tel.incDeg === 0) {
          tel.incDeg = bsDeg;
          tel.refDeg = bsDeg;
          tel.eventKind = 1;
        }
        addHit(out, hx, hy, nx, ny, bsDeg, bsDeg, 1, band, pIdx);
        recordPrimaryEvent(out, pIdx, band, flags, true);
        // 透射直行分支
        qPush(hx + dx * EPS * 4, hy + dy * EPS * 4, dx, dy, band, intensity * 0.65, polS * 0.65, polP * 0.65, polMode, polAngleRad, depth + 1, curN, tag, rayId, flags | 2);
        // 反射折向分支
        qPush(hx + bsRx * EPS * 4, hy + bsRy * EPS * 4, bsRx, bsRy, band, intensity * 0.65, polS * 0.65, polP * 0.65, polMode, polAngleRad, depth + 1, curN, 202, rayId, flags | 4);
      } else if (type === 12) {
        // 矿泉水瓶进光窗 -> 直接引入喷口水中
        // 保持入射倾角平缓入水柱（微折射进入水体）
        tel.anyOpticalHit = true;
        tel.bottleHit = true;
        out.mediumMask |= 2;
        recordPrimaryEvent(out, pIdx, band, flags, true);
        var bEnter = solveFresnel(dx, dy, -1, 0, N_AIR, N_WATER);
        var wDx = bEnter.tx;
        var wDy = bEnter.ty;
        // 穿过瓶身直达喷口 (aux1, aux2)，与黄铜喷嘴内径 (±5px) 严格一致
        var exitY = clamp(hy + (aux1 - hx) * (wDy / Math.max(0.1, wDx)), aux2 - 5, aux2 + 5);
        addSegment(out, hx, hy, aux1, exitY, band, intensity * 0.96, polS, polP, polMode, polAngleRad * RAD, rayId, flags);
        qPush(aux1 + EPS * 4, exitY, wDx, wDy, band, intensity * 0.96, polS, polP, polMode, polAngleRad, depth + 1, N_WATER, 303, rayId, flags);
      } else if (type === 10 || type === 11) {
        // 抛物水流上下壁：水(1.333) -> 空气(1.00)，临界角 48.61°
        if (curN < 1.15) {
          // 从外部空气误打水柱：弱折射穿过
          qPush(hx + dx * EPS * 4, hy + dy * EPS * 4, dx, dy, band, intensity * 0.6, polS, polP, polMode, polAngleRad, depth + 1, curN, tag, rayId, flags);
        } else {
          var resSt = solveFresnel(dx, dy, nx, ny, N_WATER, N_AIR);
          tel.mediumN = N_WATER;
          tel.critDeg = Math.asin(N_AIR / N_WATER) * RAD;
          if (resSt.incDeg < out.streamMinIncDeg) {
            out.streamMinIncDeg = resSt.incDeg;
            tel.streamMinInc = Math.round(resSt.incDeg * 10) / 10;
          }
          if (resSt.tir) {
            out.streamBounces++;
            tel.streamBounces = out.streamBounces;
            out.mediumMask |= 2;
            recordPrimaryEvent(out, -200, band, flags, true);
            addHit(out, hx, hy, resSt.nx, resSt.ny, resSt.incDeg, resSt.incDeg, 3, band, -200);
            // 沿内法线微推 0.04px 彻底防折线拐角缝隙穿出
            qPush(hx + resSt.rx * EPS * 4 + resSt.nx * 0.04, hy + resSt.ry * EPS * 4 + resSt.ny * 0.04, resSt.rx, resSt.ry, band, intensity * 0.96, polS, polP, polMode, polAngleRad, depth + 1, N_WATER, 303, rayId, flags);
          } else {
            // 入射角跌破 48.61° -> 真实弯曲漏光！
            out.streamLeaked = true;
            out.streamLeakX = hx;
            out.streamLeakY = hy;
            addHit(out, hx, hy, resSt.nx, resSt.ny, resSt.incDeg, resSt.refDeg, 4, band, -200);
            qPush(hx + resSt.tx * EPS * 4, hy + resSt.ty * EPS * 4, resSt.tx, resSt.ty, band, intensity * 0.85, polS, polP, polMode, polAngleRad, depth + 1, N_AIR, 304, rayId, flags);
          }
        }
      }
    }

    // 统计经过介质种类数
    var medBits = out.mediumMask;
    var medCnt = 0;
    while (medBits) {
      medCnt += (medBits & 1);
      medBits >>= 1;
    }
    out.mediumCount = medCnt || 1;

    // 评估所有目标、隐患与三星风铃彩蛋
    evaluateObjectives(level, state, out);
    return out;
  }

  function evaluateObjectives(level, state, out) {
    var segs = out.segData;
    var nSegs = out.segCount;
    var i, x1, y1, x2, y2, band, dSq;

    // 1. 彩蛋风铃检测（含自由窗台可放置多枚玻璃风铃靶标）
    if (level.chime) {
      var ch = level.chime;
      var chR2 = ch.r * ch.r;
      for (i = 0; i < nSegs; i++) {
        var b = i * 10;
        if (segs[b + 5] < 0.08) continue;
        dSq = pointToSegDistSq(ch.x, ch.y, segs[b], segs[b + 1], segs[b + 2], segs[b + 3]);
        if (dSq <= chR2) {
          out.chimeHit = true;
          break;
        }
      }
    }
    if (level.isSandbox && level.items) {
      for (var ci = 0; ci < level.items.length && ci < 30; ci++) {
        var cIt = level.items[ci];
        if (cIt.kind !== 'chimeTarget') continue;
        var cPos = getItemPos(cIt, state);
        var cR = cIt.r || 18;
        var cR2 = cR * cR;
        for (i = 0; i < nSegs; i++) {
          var cb = i * 10;
          if (segs[cb + 5] < 0.08) continue;
          if (pointToSegDistSq(cPos.x, cPos.y, segs[cb], segs[cb + 1], segs[cb + 2], segs[cb + 3]) <= cR2) {
            out.sandboxChimeMask |= (1 << ci);
            out.sandboxChimeHits++;
            out.chimeHit = true;
            break;
          }
        }
      }
    }

    // 2. 分关卡精确物理目标与隐患评定
    var mode = level.evalMode;

    if (mode === 'l1_mirror') {
      var t1 = level.targets[0];
      var h1 = level.hazards[0];
      var tR2 = t1.r * t1.r;
      var hR2 = h1.r * h1.r;
      for (i = 0; i < nSegs; i++) {
        var k = i * 10;
        if (segs[k + 5] < 0.1) continue;
        if (pointToSegDistSq(t1.x, t1.y, segs[k], segs[k + 1], segs[k + 2], segs[k + 3]) <= tR2) {
          out.mainTargetHit = true;
        }
        if (pointToSegDistSq(h1.x, h1.y, segs[k], segs[k + 1], segs[k + 2], segs[k + 3]) <= hR2) {
          out.hazardType = 'cat';
        }
      }
      if (out.catCurtainHit) {
        out.hazardType = 'cat';
      }
    } else if (mode === 'l2_ball') {
      // 严格只统计真正经满水圆球折射聚焦射出的独立光线（每束源光至多计 1 次，永不超过 13/13）
      var t2 = level.targets[0];
      var h2 = level.hazards[0];
      var t2R2 = t2.r * t2.r;
      var h2R2 = h2.r * h2.r;
      var ballFilled = state.ball_filled !== false;
      var rayCap = (level.sources[0] && level.sources[0].rayCount) ? level.sources[0].rayCount : 13;
      var hitsT = 0;
      var hitsH = 0;
      for (var m2 = 0; m2 < 32; m2++) {
        _l2TargetSeen[m2] = 0;
        _l2HazardSeen[m2] = 0;
      }
      for (i = 0; i < nSegs; i++) {
        if ((out.segFlags[i] & 1) === 0) continue;
        var rid2 = out.segRayId[i];
        if (rid2 < 0 || rid2 >= 32) continue;
        var k2 = i * 10;
        x1 = segs[k2]; y1 = segs[k2 + 1]; x2 = segs[k2 + 2]; y2 = segs[k2 + 3];
        if (!_l2TargetSeen[rid2] && pointToSegDistSq(t2.x, t2.y, x1, y1, x2, y2) <= t2R2) {
          _l2TargetSeen[rid2] = 1;
          hitsT++;
        }
        if (!_l2HazardSeen[rid2] && pointToSegDistSq(h2.x, h2.y, x1, y1, x2, y2) <= h2R2) {
          _l2HazardSeen[rid2] = 1;
          hitsH++;
        }
      }
      hitsT = clamp(hitsT, 0, rayCap);
      hitsH = clamp(hitsH, 0, rayCap);
      out.ballFocusHits = hitsT;
      out.newspaperHits = hitsH;
      out.telemetry.focusCount = hitsT;
      // 放水变空球时无汇聚效应，严格要求 >=10/13 条集中且水球满水
      out.mainTargetHit = ballFilled && hitsT >= 10;
      if (ballFilled && hitsH >= 6) {
        out.hazardType = 'newspaper';
      }
    } else if (mode === 'l3_tir') {
      var t3 = level.targets[0];
      var t3R2 = t3.r * t3.r;
      var hDove = level.hazards[0];
      var hDoveR2 = hDove.r * hDove.r;
      for (i = 0; i < nSegs; i++) {
        var k3 = i * 10;
        if (segs[k3 + 5] < 0.1) continue;
        x1 = segs[k3]; y1 = segs[k3 + 1]; x2 = segs[k3 + 2]; y2 = segs[k3 + 3];
        if (pointToSegDistSq(t3.x, t3.y, x1, y1, x2, y2) <= t3R2) {
          out.mainTargetHit = true;
        }
        if (pointToSegDistSq(hDove.x, hDove.y, x1, y1, x2, y2) <= hDoveR2) {
          out.hazardType = 'dove';
        }
      }
    } else if (mode === 'l4_stream') {
      var basin = level.targets[0];
      var hitBasinRay = false;
      for (i = 0; i < nSegs; i++) {
        var k4 = i * 10;
        x1 = segs[k4]; y1 = segs[k4 + 1]; x2 = segs[k4 + 2]; y2 = segs[k4 + 3];
        if (segIntersectsHorizontalWindow(x1, y1, x2, y2, basin.y, basin.xMin, basin.xMax)) {
          // 必须是从水柱内经过全内反射导光下来而非半空直打
          if (out.streamBounces >= 1 && !out.streamLeaked) {
            hitBasinRay = true;
          }
        }
      }
      var waterInBasin = out.streamEndX >= basin.xMin && out.streamEndX <= basin.xMax;
      if (out.streamEndX > 338) {
        out.hazardType = 'overflow';
      } else if (out.streamLeaked) {
        out.hazardType = 'leak';
      }
      out.mainTargetHit = hitBasinRay && waterInBasin && !out.streamLeaked && out.streamEndX <= 338;
    } else if (mode === 'l5_fish') {
      var keyT = level.targets[0];
      var puffH = level.hazards[0];
      var filled5 = state.tank_filled !== false;
      for (i = 0; i < nSegs; i++) {
        var k5 = i * 10;
        x1 = segs[k5]; y1 = segs[k5 + 1]; x2 = segs[k5 + 2]; y2 = segs[k5 + 3];
        if (segIntersectsHorizontalWindow(x1, y1, x2, y2, keyT.y - 1, keyT.x - keyT.halfW, keyT.x + keyT.halfW)) {
          if (filled5) out.mainTargetHit = true;
        }
        if (segIntersectsHorizontalWindow(x1, y1, x2, y2, puffH.y - 1, puffH.x - puffH.halfW, puffH.x + puffH.halfW)) {
          if (filled5) out.hazardType = 'puffer';
        }
      }
    } else if (mode === 'l6_prism' || mode === 'l9_rainbow') {
      var boxT = level.targets[0];
      var algT = level.targets[1];
      for (i = 0; i < nSegs; i++) {
        var k6 = i * 10;
        if (segs[k6 + 5] < 0.08) continue;
        x1 = segs[k6]; y1 = segs[k6 + 1]; x2 = segs[k6 + 2]; y2 = segs[k6 + 3];
        band = segs[k6 + 4] | 0;
        if (segIntersectsVerticalWindow(x1, y1, x2, y2, boxT.x, boxT.yMin, boxT.yMax)) {
          if (band === BAND_RED) out.redBoxHit = true;
          else out.badBoxHit = true;
        }
        if (segIntersectsVerticalWindow(x1, y1, x2, y2, algT.x, algT.yMin, algT.yMax)) {
          if (band === BAND_BLUE) out.algaeBlueHit = true;
        }
      }
      if (out.badBoxHit) out.hazardType = 'overexpose';
      out.mainTargetHit = out.redBoxHit && !out.badBoxHit && out.algaeBlueHit;
    } else if (mode === 'l7_polar') {
      var paintT = level.targets[0];
      var orchidT = level.targets[1];
      var pR2 = paintT.r * paintT.r;
      var oR2 = orchidT.r * orchidT.r;
      var orchidI = 0;
      for (i = 0; i < nSegs; i++) {
        var k7 = i * 10;
        x1 = segs[k7]; y1 = segs[k7 + 1]; x2 = segs[k7 + 2]; y2 = segs[k7 + 3];
        if (pointToSegDistSq(paintT.x, paintT.y, x1, y1, x2, y2) <= pR2) {
          out.glareHitPainting = true;
        }
        if (pointToSegDistSq(orchidT.x, orchidT.y, x1, y1, x2, y2) <= oR2 && x1 > 230) {
          out.orchidHit = true;
          // 相对起偏后光强的马吕斯透射率，由 telemetry.orchidPct 精确给出
          orchidI = out.telemetry.orchidPct / 100;
        }
      }
      out.orchidIntensity = orchidI;
      var glareClear = out.glareHitPainting && out.glareResidual <= 0.03;
      var orchidGood = out.orchidHit && orchidI >= 0.40 && orchidI <= 0.60;
      if (out.orchidHit && orchidI > 0.70) {
        out.hazardType = 'orchid_bright';
      }
      out.mainTargetHit = glareClear && orchidGood;
    } else if (mode === 'l8_periscope') {
      var t8 = level.targets[0];
      var h8 = level.hazards && level.hazards[0];
      var t8R2 = t8.r * t8.r;
      var h8R2 = h8 ? h8.r * h8.r : 0;
      for (i = 0; i < nSegs; i++) {
        var k8p = i * 10;
        if (segs[k8p + 5] < 0.1) continue;
        x1 = segs[k8p]; y1 = segs[k8p + 1]; x2 = segs[k8p + 2]; y2 = segs[k8p + 3];
        if (pointToSegDistSq(t8.x, t8.y, x1, y1, x2, y2) <= t8R2) {
          out.mainTargetHit = true;
        }
        if (h8 && pointToSegDistSq(h8.x, h8.y, x1, y1, x2, y2) <= h8R2) {
          out.hazardType = h8.kind;
        }
      }
    } else if (mode === 'l10_split') {
      // 半透分束片一分为二：透射支路过圆水球聚光转铜翅风车 + 反射支路经圆镜照亮北向绿萝
      var tWind = level.targets[0];
      var tPoth = level.targets[1];
      var h10 = level.hazards && level.hazards[0];
      var wR2 = tWind.r * tWind.r;
      var p10R2 = tPoth.r * tPoth.r;
      var h10R2 = h10 ? h10.r * h10.r : 0;
      var ball10Filled = state.ball_filled !== false;
      var rayCap10 = (level.sources[0] && level.sources[0].rayCount) ? level.sources[0].rayCount : 11;
      var hitsW = 0;
      var hitsP = 0;
      var hitsH10 = 0;
      for (var m10 = 0; m10 < 32; m10++) {
        _l2TargetSeen[m10] = 0;
        _l10PothosSeen[m10] = 0;
        _l2HazardSeen[m10] = 0;
      }
      for (i = 0; i < nSegs; i++) {
        var rid10 = out.segRayId[i];
        if (rid10 < 0 || rid10 >= 32) continue;
        var k10 = i * 10;
        if (segs[k10 + 5] < 0.08) continue;
        x1 = segs[k10]; y1 = segs[k10 + 1]; x2 = segs[k10 + 2]; y2 = segs[k10 + 3];
        if ((out.segFlags[i] & 1) !== 0 && !_l2TargetSeen[rid10] && pointToSegDistSq(tWind.x, tWind.y, x1, y1, x2, y2) <= wR2) {
          _l2TargetSeen[rid10] = 1;
          hitsW++;
        }
        if ((out.segFlags[i] & 4) !== 0 && !_l10PothosSeen[rid10] && pointToSegDistSq(tPoth.x, tPoth.y, x1, y1, x2, y2) <= p10R2) {
          _l10PothosSeen[rid10] = 1;
          hitsP++;
        }
        if (h10 && !_l2HazardSeen[rid10] && pointToSegDistSq(h10.x, h10.y, x1, y1, x2, y2) <= h10R2) {
          _l2HazardSeen[rid10] = 1;
          hitsH10++;
        }
      }
      hitsW = clamp(hitsW, 0, rayCap10);
      hitsP = clamp(hitsP, 0, rayCap10);
      out.ballFocusHits = hitsW;
      out.telemetry.focusCount = hitsW;
      out.telemetry.pothosCount = hitsP;
      out.windmillHit = ball10Filled && hitsW >= 8;
      out.pothosHit = hitsP >= 6;
      if (h10 && hitsH10 >= 4) {
        out.hazardType = h10.kind;
      }
      if (out.catCurtainHit) {
        out.hazardType = 'cat';
      }
      out.mainTargetCount = (out.windmillHit ? 1 : 0) + (out.pothosHit ? 1 : 0);
      out.mainTargetHit = out.windmillHit && out.pothosHit && !out.hazardType;
    } else if (mode === 'l11_dual_water') {
      // 串联玻璃砖全反射水槽 + 浅水折射鱼缸，避开白鸽与鼓腮河豚点亮水晶八音盒
      var tBox11 = level.targets[0];
      var hDove11 = level.hazards[0];
      var hPuff11 = level.hazards[1];
      var box11R2 = tBox11.r * tBox11.r;
      var dove11R2 = hDove11.r * hDove11.r;
      var fishFilled11 = state.fish_filled !== false;
      var hitBox11 = false;
      for (i = 0; i < nSegs; i++) {
        var k11 = i * 10;
        if (segs[k11 + 5] < 0.08) continue;
        x1 = segs[k11]; y1 = segs[k11 + 1]; x2 = segs[k11 + 2]; y2 = segs[k11 + 3];
        if (fishFilled11 && state.tankA_water && pointToSegDistSq(tBox11.x, tBox11.y, x1, y1, x2, y2) <= box11R2) {
          hitBox11 = true;
        }
        if (pointToSegDistSq(hDove11.x, hDove11.y, x1, y1, x2, y2) <= dove11R2) {
          out.hazardType = 'dove';
        }
        if (fishFilled11 && segIntersectsHorizontalWindow(x1, y1, x2, y2, hPuff11.y - 1, hPuff11.x - hPuff11.halfW, hPuff11.x + hPuff11.halfW)) {
          out.hazardType = 'puffer';
        }
      }
      out.mainTargetHit = hitBox11 && !out.hazardType;
    } else if (mode === 'l12_finale' || mode === 'l8_finale') {
      var tBox = level.targets[0];
      var tAlg = level.targets[1];
      var tBas = level.targets[2];
      var tOrc = level.targets[3];
      var orcR2 = tOrc.r * tOrc.r;
      var basinRayOk = false;
      var orcHit = false;

      for (i = 0; i < nSegs; i++) {
        var k8 = i * 10;
        x1 = segs[k8]; y1 = segs[k8 + 1]; x2 = segs[k8 + 2]; y2 = segs[k8 + 3];
        band = segs[k8 + 4] | 0;
        if (segIntersectsVerticalWindow(x1, y1, x2, y2, tBox.x, tBox.yMin, tBox.yMax)) {
          if (band === BAND_RED) out.redBoxHit = true;
          else out.badBoxHit = true;
        }
        if (segIntersectsVerticalWindow(x1, y1, x2, y2, tAlg.x, tAlg.yMin, tAlg.yMax)) {
          if (band === BAND_BLUE) out.algaeBlueHit = true;
        }
        if (segIntersectsHorizontalWindow(x1, y1, x2, y2, tBas.y, tBas.xMin, tBas.xMax)) {
          if (out.streamBounces >= 1 && !out.streamLeaked && state.tank_filled) {
            basinRayOk = true;
          }
        }
        if (pointToSegDistSq(tOrc.x, tOrc.y, x1, y1, x2, y2) <= orcR2 && x1 > 130 && state.tank_filled) {
          orcHit = true;
        }
      }

      var waterOk = out.streamEndX >= tBas.xMin && out.streamEndX <= tBas.xMax;
      var mossOk = basinRayOk && waterOk && !out.streamLeaked && out.streamEndX <= 340;
      var orcPct = out.telemetry.orchidPct / 100;
      var orcOk = orcHit && orcPct >= 0.40 && orcPct <= 0.60;
      out.orchidHit = orcHit;
      out.orchidIntensity = orcPct;

      if (out.badBoxHit) out.hazardType = 'overexpose';
      else if (out.streamEndX > 340) out.hazardType = 'overflow';
      else if (state.tank_filled && out.streamLeaked) out.hazardType = 'leak';
      else if (orcHit && orcPct > 0.70) out.hazardType = 'orchid_bright';

      var countOk = (out.redBoxHit && !out.badBoxHit ? 1 : 0) + (out.algaeBlueHit ? 1 : 0) + (mossOk ? 1 : 0) + (orcOk ? 1 : 0);
      out.mainTargetCount = countOk;
      out.mainTargetHit = countOk === 4 && !out.badBoxHit;
    }

    // 3. 近靶 35px 生命预热感知（零 GC：计算光线到各主要靶标的最小距离）
    var tArr = level.targets;
    if (tArr && tArr.length > 0) {
      var tLen = Math.min(8, tArr.length);
      for (var ti = 0; ti < tLen; ti++) {
        var tg = tArr[ti];
        var tgx = tg.x !== undefined ? tg.x : (0.5 * (tg.xMin + tg.xMax));
        var tgy = tg.y !== undefined ? tg.y : (0.5 * (tg.yMin + tg.yMax));
        var coreR = tg.r || (tg.halfW ? tg.halfW : 16);
        var outerR = coreR + 35;
        var outerR2 = outerR * outerR;
        var minD2 = outerR2 + 1;
        for (i = 0; i < nSegs; i++) {
          var kb = i * 10;
          if (segs[kb + 5] < 0.08) continue;
          var sb = segs[kb + 4] | 0;
          if (tg.kind === 'algae' && sb !== BAND_BLUE && sb !== BAND_WHITE) continue;
          if (tg.kind === 'darkbox' && sb !== BAND_RED) continue;
          if (tg.kind === 'orchid' && segs[kb] < 130) continue;
          var ds = pointToSegDistSq(tgx, tgy, segs[kb], segs[kb + 1], segs[kb + 2], segs[kb + 3]);
          if (ds < minD2) minD2 = ds;
        }
        if (minD2 <= outerR2) {
          var dist = Math.sqrt(minD2);
          out.targetWarmth[ti] = clamp(1 - Math.max(0, dist - coreR) / 35, 0, 1);
        } else {
          out.targetWarmth[ti] = 0;
        }
      }
    }
  }

  return {
    STAGE_W: STAGE_W,
    STAGE_H: STAGE_H,
    DEG: DEG,
    RAD: RAD,
    BAND_WHITE: BAND_WHITE,
    BAND_RED: BAND_RED,
    BAND_GREEN: BAND_GREEN,
    BAND_BLUE: BAND_BLUE,
    N_FLINT: N_FLINT,
    N_CROWN: N_CROWN,
    N_WATER: N_WATER,
    N_AIR: N_AIR,
    createTraceResult: createTraceResult,
    getItemPos: getItemPos,
    getPrismVertices: getPrismVertices,
    traceScene: traceScene,
    pointToSegDistSq: pointToSegDistSq,
    clamp: clamp,
    normDeg: normDeg
  };
}));

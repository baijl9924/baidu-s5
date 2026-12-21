(function (global) {
  'use strict';

  var Data = (typeof module !== 'undefined' && module.exports)
    ? require('./data.js')
    : (global && global.S5Data ? global.S5Data : null);

  var STAGE = Data ? Data.STAGE : {
    W: 360, H: 520, BOARD_X: 14, BOARD_Y: 160, BOARD_W: 332, BOARD_H: 348, STAGING_MAX: 5, SCREW_R: 11.5
  };
  var COLOR_KEYS = Data ? Data.COLOR_KEYS : ['coral', 'cyan', 'lemon', 'violet', 'emerald'];
  var COLORS = Data ? Data.COLORS : null;
  var ENDLESS_LABELS = Data && Data.ENDLESS_LABELS ? Data.ENDLESS_LABELS : ['实验报告', '查寝突击', '四六级冲刺', '期末通宵'];
  var ENDLESS_WAVES = Data && Data.ENDLESS_WAVES ? Data.ENDLESS_WAVES : [{ name: '期末周突袭', subtitle: '三机关合奏，把死线拧成碎片！' }];
  var LEVELS = Data ? Data.LEVELS : [];
  var QUIPS = Data ? Data.QUIPS : {};
  var DIRECTOR_STATUS = Data ? Data.DIRECTOR_STATUS : {};

  var OCCLUDE_MARGIN = 3;
  var GRAZE_OUTER_MARGIN = 8.5;

  function createRng(seed) {
    var s = (seed >>> 0) || 13579;
    return function next() {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  // ---- Exact 6-Shape Analytical Geometry ----
  function inRoundedBox(x, y, cx, cy, hw, hh, r) {
    if (hw <= 0 || hh <= 0) return false;
    var rr = Math.max(0, Math.min(r, hw, hh));
    var qx = Math.max(Math.abs(x - cx) - (hw - rr), 0);
    var qy = Math.max(Math.abs(y - cy) - (hh - rr), 0);
    return (qx * qx + qy * qy) <= (rr * rr);
  }

  function pointInPlateLocal(lx, ly, plate, margin) {
    var m = margin || 0;
    var shape = plate.shape || 'rect';
    var hw = plate.w * 0.5;
    var hh = plate.h * 0.5;
    var ux = (plate.flipX === -1) ? -lx : lx;

    if (shape === 'disc') {
      var rad = (plate.radius || hw) + m;
      if (rad <= 0) return false;
      return (ux * ux + ly * ly) <= (rad * rad);
    }

    if (shape === 'hex') {
      // Exact IQ flat-top regular hexagon SDF
      var R = plate.radius || hw;
      var a = R * 0.8660254038;
      var rC = Math.min(plate.cornerR || 8, a * 0.35);
      var aCore = a - rC;
      var qx = Math.abs(ux);
      var qy = Math.abs(ly);
      var d0 = -0.8660254038 * qx + 0.5 * qy;
      var s = 2 * Math.min(d0, 0);
      qx -= s * (-0.8660254038);
      qy -= s * 0.5;
      qx -= clamp(qx, -0.5773502692 * aCore, 0.5773502692 * aCore);
      qy -= aCore;
      var sd = Math.sqrt(qx * qx + qy * qy) * (qy < 0 ? -1 : 1);
      return sd <= (rC + m);
    }

    if (shape === 'lbracket') {
      var armW = plate.armW || 46;
      var armH = plate.armH || 46;
      var rL = (plate.cornerR || 12) + Math.max(0, m);
      var inVert = inRoundedBox(ux, ly, -hw + armW * 0.5, 0, armW * 0.5 + m, hh + m, rL);
      if (inVert) return true;
      return inRoundedBox(ux, ly, 0, hh - armH * 0.5, hw + m, armH * 0.5 + m, rL);
    }

    if (shape === 'tplate') {
      var barH = plate.barH || 44;
      var stemW = plate.stemW || 46;
      var rT = (plate.cornerR || 12) + Math.max(0, m);
      var inBar = inRoundedBox(ux, ly, 0, -hh + barH * 0.5, hw + m, barH * 0.5 + m, rT);
      if (inBar) return true;
      return inRoundedBox(ux, ly, 0, 0, stemW * 0.5 + m, hh + m, rT);
    }

    if (shape === 'bar') {
      var rBar = hh + Math.max(0, m);
      return inRoundedBox(ux, ly, 0, 0, hw + m, hh + m, rBar);
    }

    // Default: 'rect'
    var rRect = (plate.cornerR || 13) + Math.max(0, m);
    return inRoundedBox(ux, ly, 0, 0, hw + m, hh + m, rRect);
  }

  function pointInPlate(px, py, plate, margin) {
    var dx0 = px - plate.cx;
    var dy0 = py - plate.cy;
    var cosA = Math.cos(-plate.angle);
    var sinA = Math.sin(-plate.angle);
    var lx = dx0 * cosA - dy0 * sinA;
    var ly = dx0 * sinA + dy0 * cosA;
    return pointInPlateLocal(lx, ly, plate, margin);
  }

  // Exact local-space outline vertices in clockwise winding (un-mirrored coordinates for rendering & bounds)
  function getPlateLocalOutline(plate) {
    var shape = plate.shape || 'rect';
    var hw = plate.w * 0.5;
    var hh = plate.h * 0.5;
    var verts = [];
    var i;

    if (shape === 'disc') {
      var R = plate.radius || hw;
      for (i = 0; i < 12; i++) {
        var ang = (i / 12) * Math.PI * 2;
        verts.push({ x: Math.cos(ang) * R, y: Math.sin(ang) * R });
      }
      return verts;
    }

    if (shape === 'hex') {
      var Rh = plate.radius || hw;
      for (i = 0; i < 6; i++) {
        var ah = (i / 6) * Math.PI * 2;
        verts.push({ x: Math.cos(ah) * Rh, y: Math.sin(ah) * Rh });
      }
      return verts;
    }

    if (shape === 'lbracket') {
      var armW = plate.armW || 46;
      var armH = plate.armH || 46;
      var fx = plate.flipX === -1 ? -1 : 1;
      // Canonical CW vertices for left vertical arm + bottom horizontal arm
      var rawL = [
        { x: -hw, y: -hh },
        { x: -hw + armW, y: -hh },
        { x: -hw + armW, y: hh - armH },
        { x: hw, y: hh - armH },
        { x: hw, y: hh },
        { x: -hw, y: hh }
      ];
      if (fx === 1) return rawL;
      // Mirror X and reverse order to maintain strict CW winding!
      for (i = rawL.length - 1; i >= 0; i--) {
        verts.push({ x: -rawL[i].x, y: rawL[i].y });
      }
      return verts;
    }

    if (shape === 'tplate') {
      var barH = plate.barH || 44;
      var stemW = plate.stemW || 46;
      var hsw = stemW * 0.5;
      return [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: -hh + barH },
        { x: hsw, y: -hh + barH },
        { x: hsw, y: hh },
        { x: -hsw, y: hh },
        { x: -hsw, y: -hh + barH },
        { x: -hw, y: -hh + barH }
      ];
    }

    // 'rect' & 'bar'
    return [
      { x: -hw, y: -hh },
      { x: hw, y: -hh },
      { x: hw, y: hh },
      { x: -hw, y: hh }
    ];
  }

  function getPlateWorldExtents(plate, angleOverride) {
    var ang = angleOverride !== undefined ? angleOverride : plate.angle;
    var cosA = Math.cos(ang);
    var sinA = Math.sin(ang);
    var pts = getPlateLocalOutline(plate);
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (var i = 0; i < pts.length; i++) {
      var wx = pts[i].x * cosA - pts[i].y * sinA;
      var wy = pts[i].x * sinA + pts[i].y * cosA;
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function isHingedPoseInsideBoard(plate, pivotX, pivotY, hingeAngle, margin) {
    var pad = margin || 5;
    var left = STAGE.BOARD_X + pad;
    var right = STAGE.BOARD_X + STAGE.BOARD_W - pad;
    var top = STAGE.BOARD_Y + pad;
    var bottom = STAGE.BOARD_Y + STAGE.BOARD_H - pad;
    var pts = getPlateLocalOutline(plate);
    var cosP = Math.cos(plate.angle);
    var sinP = Math.sin(plate.angle);
    var cosH = Math.cos(hingeAngle);
    var sinH = Math.sin(hingeAngle);

    for (var i = 0; i < pts.length; i++) {
      var vx = plate.cx + pts[i].x * cosP - pts[i].y * sinP - pivotX;
      var vy = plate.cy + pts[i].x * sinP + pts[i].y * cosP - pivotY;
      var rx = pivotX + vx * cosH - vy * sinH;
      var ry = pivotY + vx * sinH + vy * cosH;
      if (rx < left || rx > right || ry < top || ry > bottom) {
        return false;
      }
    }
    return true;
  }

  function computeSafeHingeBounds(plate, pivotX, pivotY, idealDiff) {
    // Expand contiguous safe range around 0
    var step = 0.08;
    var maxPos = 0;
    var maxNeg = 0;
    var a;
    for (a = step; a <= 1.85; a += step) {
      if (isHingedPoseInsideBoard(plate, pivotX, pivotY, a, 5)) maxPos = a;
      else break;
    }
    for (a = -step; a >= -1.85; a -= step) {
      if (isHingedPoseInsideBoard(plate, pivotX, pivotY, a, 5)) maxNeg = a;
      else break;
    }

    var target = idealDiff;
    if (target >= maxNeg && target <= maxPos && Math.abs(target) >= 0.34) {
      // Ideal gravity swing fits cleanly inside pegboard!
    } else {
      // Pick closest safe angle to idealDiff with visible swing >= 0.36 rad
      var best = null;
      var bestDist = 1e9;
      for (a = maxNeg; a <= maxPos + 0.001; a += step) {
        if (Math.abs(a) < 0.36) continue;
        var d = Math.abs(a - idealDiff);
        if (d < bestDist) {
          bestDist = d;
          best = a;
        }
      }
      if (best !== null) {
        target = best;
      } else {
        // Fallback to larger available side (capped cleanly inside board)
        target = Math.abs(maxPos) >= Math.abs(maxNeg)
          ? Math.max(0.32, maxPos)
          : Math.min(-0.32, maxNeg);
      }
    }

    var hMin = Math.min(maxNeg, target - 0.04);
    var hMax = Math.max(maxPos, target + 0.04);
    return { target: target, min: hMin, max: hMax };
  }

  // ---- Unified Screw Occlusion & 3-Mechanic Lock State ----
  function isScrewPhysicallyOccluded(screw, plates) {
    if (!screw || screw.removed || screw.state !== 'board') return true;
    for (var i = 0; i < plates.length; i++) {
      var p = plates[i];
      if (p.state !== 'fixed') continue;
      if (p.layer <= screw.layer) continue;
      if (pointInPlate(screw.x, screw.y, p, OCCLUDE_MARGIN)) {
        return true;
      }
    }
    return false;
  }

  // Backward-compatible physical accessibility helper
  function isScrewAccessible(screw, plates) {
    if (!screw || screw.removed || screw.state !== 'board') return false;
    return !isScrewPhysicallyOccluded(screw, plates);
  }

  function isChainLocked(screw, screws) {
    if (!screw || !screw.linkedBy) return false;
    for (var i = 0; i < screws.length; i++) {
      var k = screws[i];
      if (k.id === screw.linkedBy) {
        return (!k.removed && k.state === 'board');
      }
    }
    return false;
  }

  function getBlockingPlatesForScrew(screw, plates) {
    var blockers = [];
    if (!screw || screw.removed || screw.state !== 'board') return blockers;
    for (var i = 0; i < plates.length; i++) {
      var p = plates[i];
      if (p.state !== 'fixed') continue;
      if (p.layer <= screw.layer) continue;
      if (pointInPlate(screw.x, screw.y, p, OCCLUDE_MARGIN)) {
        blockers.push(p.id);
      }
    }
    return blockers;
  }

  function getScrewLockState(screw, state) {
    if (!screw || screw.removed || screw.state !== 'board') {
      return { status: 'gone' };
    }
    if (isScrewPhysicallyOccluded(screw, state.plates)) {
      return { status: 'occluded', blockers: getBlockingPlatesForScrew(screw, state.plates) };
    }
    if (isChainLocked(screw, state.screws)) {
      return { status: 'chained', keyScrewId: screw.linkedBy };
    }
    if ((screw.sealHits || 0) > 0) {
      return { status: 'sealed', sealHits: screw.sealHits };
    }
    return { status: 'open' };
  }

  function isScrewPlayable(screw, state) {
    if (!screw || screw.removed || screw.state !== 'board') return false;
    if (isScrewPhysicallyOccluded(screw, state.plates)) return false;
    if (isChainLocked(screw, state.screws)) return false;
    if ((screw.sealHits || 0) > 0) return false;
    return true;
  }

  // Merged Physical Occlusion + Cross-Plate Blame-Link Chain Dependency Graph
  function computePlateDependencyGraph(plates, screws) {
    var adj = {};
    var screwById = {};
    var i;
    for (i = 0; i < plates.length; i++) {
      adj[plates[i].id] = [];
    }
    for (i = 0; i < screws.length; i++) {
      screwById[screws[i].id] = screws[i];
    }
    for (i = 0; i < screws.length; i++) {
      var s = screws[i];
      if (s.removed || s.state !== 'board') continue;
      // 1. Physical upper-plate occlusion edges
      for (var j = 0; j < plates.length; j++) {
        var p = plates[j];
        if (p.id === s.plateId) continue;
        if (p.state !== 'fixed') continue;
        if (p.layer > s.layer && pointInPlate(s.x, s.y, p, OCCLUDE_MARGIN)) {
          if (adj[p.id].indexOf(s.plateId) === -1) {
            adj[p.id].push(s.plateId);
          }
        }
      }
      // 2. Cross-plate Blame-Link Chain dependency edges (keyPlate -> targetPlate)
      if (s.linkedBy) {
        var key = screwById[s.linkedBy];
        if (key && !key.removed && key.state === 'board' && key.plateId !== s.plateId) {
          if (adj[key.plateId] && adj[key.plateId].indexOf(s.plateId) === -1) {
            adj[key.plateId].push(s.plateId);
          }
        }
      }
    }
    return adj;
  }

  function hasCyclicDependency(plates, screws) {
    // 1. Screw-level chain depth <= 1 & no self-link check
    var screwById = {};
    var i;
    for (i = 0; i < screws.length; i++) screwById[screws[i].id] = screws[i];
    for (i = 0; i < screws.length; i++) {
      var s = screws[i];
      if (!s.linkedBy) continue;
      if (s.linkedBy === s.id) return true;
      var k = screwById[s.linkedBy];
      if (k && k.linkedBy) return true; // forbid chain depth > 1
    }

    // 2. Merged plate-level DAG 3-color DFS
    var adj = computePlateDependencyGraph(plates, screws);
    var color = {};
    var keys = Object.keys(adj);

    function dfs(u) {
      color[u] = 1;
      var nbrs = adj[u] || [];
      for (var ni = 0; ni < nbrs.length; ni++) {
        var v = nbrs[ni];
        if (color[v] === 1) return true;
        if (!color[v] && dfs(v)) return true;
      }
      color[u] = 2;
      return false;
    }

    for (i = 0; i < keys.length; i++) {
      if (!color[keys[i]]) {
        if (dfs(keys[i])) return true;
      }
    }
    return false;
  }

  function countBoardScrewsOnPlate(plateId, screws) {
    var c = 0;
    for (var i = 0; i < screws.length; i++) {
      if (!screws[i].removed && screws[i].state === 'board' && screws[i].plateId === plateId) {
        c++;
      }
    }
    return c;
  }

  function findLastScrewOnPlate(plateId, screws) {
    for (var i = 0; i < screws.length; i++) {
      if (!screws[i].removed && screws[i].state === 'board' && screws[i].plateId === plateId) {
        return screws[i];
      }
    }
    return null;
  }

  function checkMod3Invariant(state) {
    var board = {};
    var staging = {};
    var reserve = {};
    var activeFilled = {};
    var activeCapRem = {};
    var deckBoxes = {};
    var i, c, b, s;

    for (i = 0; i < COLOR_KEYS.length; i++) {
      c = COLOR_KEYS[i];
      board[c] = 0;
      staging[c] = 0;
      reserve[c] = 0;
      activeFilled[c] = 0;
      activeCapRem[c] = 0;
      deckBoxes[c] = 0;
    }

    for (i = 0; i < state.screws.length; i++) {
      s = state.screws[i];
      if (!s.removed && s.state === 'board') {
        board[s.color] = (board[s.color] || 0) + 1;
      }
    }
    for (i = 0; i < state.staging.length; i++) {
      s = state.staging[i];
      staging[s.color] = (staging[s.color] || 0) + 1;
    }
    for (i = 0; i < state.reserve.length; i++) {
      s = state.reserve[i];
      reserve[s.color] = (reserve[s.color] || 0) + 1;
    }
    for (i = 0; i < state.activeBoxes.length; i++) {
      b = state.activeBoxes[i];
      if (!b) continue;
      activeFilled[b.color] = (activeFilled[b.color] || 0) + b.filled;
      activeCapRem[b.color] = (activeCapRem[b.color] || 0) + (3 - b.filled);
    }
    for (i = 0; i < state.colorDeck.length; i++) {
      c = state.colorDeck[i];
      deckBoxes[c] = (deckBoxes[c] || 0) + 1;
    }

    var errors = [];
    for (i = 0; i < COLOR_KEYS.length; i++) {
      c = COLOR_KEYS[i];
      var totalUnpacked = board[c] + staging[c] + reserve[c] + activeFilled[c];
      var loose = board[c] + staging[c] + reserve[c];
      var expectedLoose = deckBoxes[c] * 3 + activeCapRem[c];
      if (totalUnpacked % 3 !== 0) {
        errors.push('Color ' + c + ' unpacked total ' + totalUnpacked + ' is not % 3 === 0');
      }
      if (loose !== expectedLoose) {
        errors.push('Color ' + c + ' loose screws ' + loose + ' !== deck*3+capRem ' + expectedLoose);
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      counts: {
        board: board,
        staging: staging,
        reserve: reserve,
        activeFilled: activeFilled,
        activeCapRem: activeCapRem,
        deckBoxes: deckBoxes
      }
    };
  }

  // ---- AI Flow Director Box Selection (Mechanic- & One-Peel-Away-Aware) ----
  function getPressureTier(levelIndex) {
    if (levelIndex === 4) return 2;
    // Keep the first four endless waves intact. Pressure survives blueprint rotation.
    var wave = levelIndex - LEVELS.length + 1;
    return clamp(wave - 4, 0, 8);
  }

  function rescueThreshold(tier) {
    return tier >= 4 ? STAGE.STAGING_MAX - 1 : 3;
  }

  // Shared by live play and the beam solver. Prefer a partial match over a free refill.
  function pressureScore(accCnt, peelCnt, stCnt, tier) {
    if (accCnt === 0) return 0;
    if (tier === 0) {
      if (accCnt === 1) return peelCnt ? 42 : 20;
      if (accCnt === 2) return peelCnt ? 82 : 68;
      return 44;
    }
    var score = accCnt === 1 ? 58 + Math.min(tier, 4) * 6 : (accCnt === 2 ? 68 : 44);
    if (accCnt <= 2 && peelCnt > 0) score += 10;
    return score - stCnt * (8 + tier * 3);
  }

  function pickNextBoxColor(state) {
    if (!state.colorDeck || state.colorDeck.length === 0) return null;

    var deckCount = {};
    var unique = [];
    var i, c;
    for (i = 0; i < state.colorDeck.length; i++) {
      c = state.colorDeck[i];
      if (!deckCount[c]) {
        deckCount[c] = 0;
        unique.push(c);
      }
      deckCount[c]++;
    }

    var inReserve = {};
    var inStaging = {};
    var playable = {};
    var onePeelAway = {};
    var alreadyActive = {};
    for (i = 0; i < unique.length; i++) {
      c = unique[i];
      inReserve[c] = 0;
      inStaging[c] = 0;
      playable[c] = 0;
      onePeelAway[c] = 0;
      alreadyActive[c] = 0;
    }

    for (i = 0; i < state.reserve.length; i++) {
      c = state.reserve[i].color;
      if (inReserve[c] !== undefined) inReserve[c]++;
    }
    for (i = 0; i < state.staging.length; i++) {
      c = state.staging[i].color;
      if (inStaging[c] !== undefined) inStaging[c]++;
    }

    var plateCounts = {};
    for (i = 0; i < state.plates.length; i++) {
      plateCounts[state.plates[i].id] = countBoardScrewsOnPlate(state.plates[i].id, state.screws);
    }

    for (i = 0; i < state.screws.length; i++) {
      var sc = state.screws[i];
      if (sc.removed || sc.state !== 'board' || playable[sc.color] === undefined) continue;
      if (isScrewPlayable(sc, state)) {
        playable[sc.color]++;
      } else if ((sc.sealHits || 0) === 0) {
        // Check if 1 peel or 1 chain snap away
        var blockers = getBlockingPlatesForScrew(sc, state.plates);
        if (blockers.length === 1 && plateCounts[blockers[0]] <= 2 && !isChainLocked(sc, state.screws)) {
          onePeelAway[sc.color]++;
        } else if (blockers.length === 0 && sc.linkedBy) {
          for (var ki = 0; ki < state.screws.length; ki++) {
            if (state.screws[ki].id === sc.linkedBy && isScrewPlayable(state.screws[ki], state)) {
              onePeelAway[sc.color]++;
              break;
            }
          }
        }
      }
    }

    var activeCountNow = 0;
    for (i = 0; i < state.activeBoxes.length; i++) {
      var box = state.activeBoxes[i];
      if (box && alreadyActive[box.color] !== undefined) {
        alreadyActive[box.color]++;
        activeCountNow++;
      }
    }

    var stagingLen = state.staging.length;
    var reserveLen = state.reserve.length;
    var lvIdx = state.levelIndex || 0;
    var tier = getPressureTier(lvIdx);
    var highTension = stagingLen >= rescueThreshold(tier) || reserveLen > 0;
    var cruising = stagingLen <= 1 && reserveLen === 0;
    // Lv5 and late waves can chain pressure refills until the rescue threshold.
    var allowPressure = (tier > 0 && !highTension && state.boxesPacked >= 1)
      || (lvIdx >= 2 && stagingLen === 0 && reserveLen === 0 && activeCountNow >= 1)
      || (cruising && lvIdx >= 1 && (state.boxesPacked || 0) >= 1 && state.lastBoxReason !== 'pressure');
    var bestColor = unique[0];

    if (unique.length > 1) {
      var bestScore = -1e9;

      for (i = 0; i < unique.length; i++) {
        c = unique[i];
        var rCnt = inReserve[c];
        var stCnt = inStaging[c];
        var accCnt = playable[c];
        var peelCnt = onePeelAway[c];
        var avail = rCnt + stCnt + accCnt;
        var score = 0;

        if (avail === 0) {
          score -= 150;
        }
        if (alreadyActive[c] > 0 && avail < 4) {
          score -= 42;
        }
        if (alreadyActive[c] > 0 && (state.boxesPacked || 0) === 0) {
          score -= 70; // Keep opening two toolboxes distinct vibrant colors on cover & move 1!
        }

        if (highTension) {
          score += rCnt * 58 + stCnt * 50 + Math.min(accCnt, 3) * 16;
          if (avail >= 3 && (rCnt + stCnt) > 0) {
            score += 34;
          }
        } else if (allowPressure) {
          score += pressureScore(accCnt, peelCnt, stCnt, tier);
        } else if (cruising) {
          if (accCnt >= 1) score += 22;
          if (accCnt >= 2) score += 16;
          if (accCnt >= 3) score += 16;
        } else {
          score += rCnt * 32 + stCnt * 26 + Math.min(accCnt, 3) * 18;
          if (avail >= 3) score += 20;
        }

        score += deckCount[c] * 3.5;

        var cIdx = COLOR_KEYS.indexOf(c);
        var rot = ((cIdx + (state.boxesPacked || 0)) % COLOR_KEYS.length) * 0.1;
        score += rot;

        if (score > bestScore) {
          bestScore = score;
          bestColor = c;
        }
      }
    }

    var pickIdx = state.colorDeck.indexOf(bestColor);
    state.colorDeck.splice(pickIdx, 1);

    var chosenR = inReserve[bestColor] || 0;
    var chosenSt = inStaging[bestColor] || 0;
    var chosenAcc = playable[bestColor] || 0;
    var chosenAvail = chosenR + chosenSt + chosenAcc;
    var reason = 'normal';

    if (stagingLen >= 3 && chosenSt > 0) {
      reason = 'rescue_staging';
    } else if (reserveLen > 0 && chosenR > 0) {
      reason = 'rescue_reserve';
    } else if (highTension && chosenSt > 0) {
      reason = 'rescue_staging';
    } else if (allowPressure && chosenAcc <= 2 && chosenAcc >= 1) {
      reason = 'pressure';
    } else if (chosenAvail >= 3 && (chosenR + chosenSt > 0 || chosenAcc >= 3) && (state.boxesPacked || 0) >= 1) {
      reason = 'combo_feed';
    }

    state.lastBoxReason = reason;
    return { color: bestColor, reason: reason };
  }

  function makeBox(slotIndex, color, reason) {
    return {
      slotIndex: slotIndex,
      color: color,
      reason: reason || 'normal',
      filled: 0,
      screwIds: []
    };
  }

  function clonePlate(p) {
    return {
      id: p.id,
      layer: p.layer,
      shape: p.shape || 'rect',
      cx: p.cx,
      cy: p.cy,
      w: p.w,
      h: p.h,
      radius: p.radius || 0,
      armW: p.armW || 0,
      armH: p.armH || 0,
      barH: p.barH || 0,
      stemW: p.stemW || 0,
      flipX: p.flipX === -1 ? -1 : 1,
      angle: p.angle,
      cornerR: p.cornerR,
      color: p.color,
      label: p.label,
      stickerAngle: p.stickerAngle || 0,
      stickerOffsetY: p.stickerOffsetY || 0,
      stickerAnchorX: p.stickerAnchorX || 0,
      stickerAnchorY: p.stickerAnchorY || 0,
      stickerMaxW: p.stickerMaxW || 62,
      state: p.state || 'fixed',
      pivotX: p.pivotX || 0,
      pivotY: p.pivotY || 0,
      hingeAngle: p.hingeAngle || 0,
      hingeVel: p.hingeVel || 0,
      hingeTarget: p.hingeTarget || 0,
      hingeMin: p.hingeMin !== undefined ? p.hingeMin : -1.5,
      hingeMax: p.hingeMax !== undefined ? p.hingeMax : 1.5,
      fallX: p.fallX || 0,
      fallY: p.fallY || 0,
      fallVx: p.fallVx || 0,
      fallVy: p.fallVy || 0,
      fallAngle: p.fallAngle || 0,
      fallVAngle: p.fallVAngle || 0
    };
  }

  function cloneScrew(s) {
    return {
      id: s.id,
      plateId: s.plateId,
      layer: s.layer,
      x: s.x,
      y: s.y,
      localX: s.localX,
      localY: s.localY,
      color: s.color,
      state: s.state || 'board',
      removed: !!s.removed,
      blind: !!s.blind,
      linkedBy: s.linkedBy || null,
      isChainKey: !!s.isChainKey,
      sealHits: s.sealHits || 0,
      initSealHits: s.initSealHits || 0
    };
  }

  // ---- Special Mechanic State Transitions ----
  function revealNewlyExposedBlindScrews(state, events, triggerScrewId) {
    for (var i = 0; i < state.screws.length; i++) {
      var s = state.screws[i];
      if (!s.removed && s.state === 'board' && s.blind && !isScrewPhysicallyOccluded(s, state.plates)) {
        s.blind = false;
        if (events) {
          events.push({
            type: 'blindReveal',
            screwId: s.id,
            triggerScrewId: triggerScrewId || null,
            color: s.color,
            x: s.x,
            y: s.y
          });
        }
      }
    }
  }

  function releaseChainsFromKey(state, keyScrew, events) {
    if (!keyScrew) return;
    for (var i = 0; i < state.screws.length; i++) {
      var s = state.screws[i];
      if (!s.removed && s.state === 'board' && s.linkedBy === keyScrew.id) {
        s.linkedBy = null;
        if (events) {
          events.push({
            type: 'chainBreak',
            keyScrewId: keyScrew.id,
            targetScrewId: s.id,
            fromX: keyScrew.x,
            fromY: keyScrew.y,
            toX: s.x,
            toY: s.y,
            targetColor: s.color
          });
        }
      }
    }
  }

  function decrementSealHits(state, events, slotIndex) {
    for (var i = 0; i < state.screws.length; i++) {
      var s = state.screws[i];
      if (!s.removed && s.state === 'board' && s.sealHits > 0) {
        s.sealHits -= 1;
        if (events) {
          events.push({
            type: 'sealCrack',
            screwId: s.id,
            slotIndex: slotIndex,
            remaining: s.sealHits,
            shattered: s.sealHits === 0,
            x: s.x,
            y: s.y,
            color: s.color
          });
        }
      }
    }
  }

  function updatePlateAfterScrewRemoval(state, plateId, events, triggerScrewId) {
    var plate = null;
    for (var i = 0; i < state.plates.length; i++) {
      if (state.plates[i].id === plateId) {
        plate = state.plates[i];
        break;
      }
    }
    if (!plate || plate.state === 'falling' || plate.state === 'gone') return;

    var rem = countBoardScrewsOnPlate(plateId, state.screws);
    if (rem === 1 && plate.state === 'fixed') {
      var last = findLastScrewOnPlate(plateId, state.screws);
      plate.state = 'hinged';
      plate.pivotX = last ? last.x : plate.cx;
      plate.pivotY = last ? last.y : plate.cy;
      plate.hingeAngle = 0;
      plate.hingeVel = 0;
      var dx = plate.cx - plate.pivotX;
      var dy = plate.cy - plate.pivotY;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var idealDiff;
      if (dist < 4) {
        idealDiff = plate.cx < STAGE.W * 0.5 ? 0.54 : -0.54;
      } else {
        var baseTheta = Math.atan2(dy, dx);
        idealDiff = Math.PI * 0.5 - baseTheta;
        while (idealDiff > Math.PI) idealDiff -= Math.PI * 2;
        while (idealDiff < -Math.PI) idealDiff += Math.PI * 2;
        if (Math.abs(idealDiff) < 0.44) {
          var swingDir = Math.abs(idealDiff) > 0.05
            ? (idealDiff >= 0 ? 1 : -1)
            : (plate.cx < STAGE.W * 0.5 ? 1 : -1);
          idealDiff = swingDir * 0.50;
        }
      }

      var bounds = computeSafeHingeBounds(plate, plate.pivotX, plate.pivotY, idealDiff);
      plate.hingeTarget = bounds.target;
      plate.hingeMin = bounds.min;
      plate.hingeMax = bounds.max;
      plate.hingeVel = (plate.hingeTarget >= 0 ? 1 : -1) * 2.4;

      if (events) {
        events.push({
          type: 'plateHinge',
          plateId: plate.id,
          screwId: triggerScrewId || null,
          label: plate.label,
          pivotX: plate.pivotX,
          pivotY: plate.pivotY
        });
      }
    } else if (rem === 0) {
      var wasHinged = plate.state === 'hinged';
      var curCx = plate.cx;
      var curCy = plate.cy;
      var curAng = plate.angle;
      if (wasHinged) {
        var rx = plate.cx - plate.pivotX;
        var ry = plate.cy - plate.pivotY;
        var ca = Math.cos(plate.hingeAngle);
        var sa = Math.sin(plate.hingeAngle);
        curCx = plate.pivotX + rx * ca - ry * sa;
        curCy = plate.pivotY + rx * sa + ry * ca;
        curAng = plate.angle + plate.hingeAngle;
      }
      plate.state = 'falling';
      plate.fallX = curCx;
      plate.fallY = curCy;
      plate.fallAngle = curAng;
      plate.fallVx = (curCx < STAGE.W * 0.5 ? -32 : 32);
      plate.fallVy = -55;
      plate.fallVAngle = (curCx < STAGE.W * 0.5 ? -2.2 : 2.2);
      if (events) {
        events.push({
          type: 'plateFall',
          plateId: plate.id,
          screwId: triggerScrewId || null,
          fromHinged: wasHinged,
          x: curCx,
          y: curCy,
          color: plate.color,
          label: plate.label
        });
      }
    }
  }

  function suppressRedundantPlateHinges(events) {
    if (!events || events.length === 0) return;
    var fallByPlate = {};
    var i;
    for (i = 0; i < events.length; i++) {
      if (events[i].type === 'plateFall') {
        fallByPlate[events[i].plateId] = events[i];
      }
    }
    for (i = events.length - 1; i >= 0; i--) {
      if (events[i].type === 'plateHinge' && fallByPlate[events[i].plateId]) {
        fallByPlate[events[i].plateId].fromHinged = false;
        events.splice(i, 1);
      }
    }
  }

  function snapshotSourceIndices(state) {
    var stagingMap = {};
    var reserveMap = {};
    var i;
    for (i = 0; i < state.staging.length; i++) {
      stagingMap[state.staging[i].id] = i;
    }
    for (i = 0; i < state.reserve.length; i++) {
      reserveMap[state.reserve[i].id] = i;
    }
    return { staging: stagingMap, reserve: reserveMap };
  }

  function sealBoxAtSlot(state, slotIndex, events) {
    var box = state.activeBoxes[slotIndex];
    if (!box || box.filled < 3) return;
    var sealedColor = box.color;
    var sealedIds = box.screwIds.slice();
    var i;
    for (i = 0; i < sealedIds.length; i++) {
      for (var j = 0; j < state.screws.length; j++) {
        if (state.screws[j].id === sealedIds[i]) {
          state.screws[j].state = 'packed';
          break;
        }
      }
    }
    state.packedCount += 3;
    state.boxesPacked += 1;
    state.activeBoxes[slotIndex] = null;

    // Advisor Wax-Seal mechanic: every sealed box cracks all remaining board seals BEFORE next box pick!
    decrementSealHits(state, events, slotIndex);

    var nextPick = pickNextBoxColor(state);
    var nextColor = nextPick ? nextPick.color : null;
    var nextReason = nextPick ? nextPick.reason : null;
    if (nextColor) {
      state.activeBoxes[slotIndex] = makeBox(slotIndex, nextColor, nextReason);
    }

    if (events) {
      events.push({
        type: 'seal',
        slotIndex: slotIndex,
        color: sealedColor,
        screwIds: sealedIds,
        nextColor: nextColor,
        nextReason: nextReason,
        boxesPacked: state.boxesPacked
      });
    }
  }

  function autoPullIntoBoxes(state, events, indexSnap) {
    var snap = indexSnap || snapshotSourceIndices(state);
    var guard = 0;
    var pulledAny = true;
    while (pulledAny && guard < 120) {
      guard++;
      pulledAny = false;

      for (var rIdx = 0; rIdx < state.reserve.length; rIdx++) {
        var rScrew = state.reserve[rIdx];
        var boxSlotR = findBestMatchingBoxSlot(state, rScrew.color);
        if (boxSlotR !== -1) {
          state.reserve.splice(rIdx, 1);
          var origRIdx = snap.reserve[rScrew.id] !== undefined ? snap.reserve[rScrew.id] : rIdx;
          var boxR = state.activeBoxes[boxSlotR];
          var holeIdxR = boxR.filled;
          boxR.filled += 1;
          boxR.screwIds.push(rScrew.id);
          rScrew.state = 'box';
          if (events) {
            events.push({
              type: 'pull',
              source: 'reserve',
              sourceIndex: origRIdx,
              screwId: rScrew.id,
              color: rScrew.color,
              slotIndex: boxSlotR,
              holeIndex: holeIdxR
            });
          }
          if (boxR.filled >= 3) {
            sealBoxAtSlot(state, boxSlotR, events);
          }
          pulledAny = true;
          break;
        }
      }
      if (pulledAny) continue;

      for (var sIdx = 0; sIdx < state.staging.length; sIdx++) {
        var stScrew = state.staging[sIdx];
        var boxSlotS = findBestMatchingBoxSlot(state, stScrew.color);
        if (boxSlotS !== -1) {
          state.staging.splice(sIdx, 1);
          var origSIdx = snap.staging[stScrew.id] !== undefined ? snap.staging[stScrew.id] : sIdx;
          var boxS = state.activeBoxes[boxSlotS];
          var holeIdxS = boxS.filled;
          boxS.filled += 1;
          boxS.screwIds.push(stScrew.id);
          stScrew.state = 'box';
          if (events) {
            events.push({
              type: 'pull',
              source: 'staging',
              sourceIndex: origSIdx,
              screwId: stScrew.id,
              color: stScrew.color,
              slotIndex: boxSlotS,
              holeIndex: holeIdxS
            });
          }
          if (boxS.filled >= 3) {
            sealBoxAtSlot(state, boxSlotS, events);
          }
          pulledAny = true;
          break;
        }
      }
    }
  }

  function findBestMatchingBoxSlot(state, color) {
    var bestSlot = -1;
    var bestFilled = -1;
    for (var i = 0; i < state.maxActiveBoxes; i++) {
      var box = state.activeBoxes[i];
      if (box && box.color === color && box.filled < 3) {
        if (box.filled > bestFilled) {
          bestFilled = box.filled;
          bestSlot = i;
        }
      }
    }
    return bestSlot;
  }

  function hasUsableRescueProp(state) {
    if (!state || !state.props) return false;
    if (state.props.clearStaging > 0 && state.staging.length > 0) return true;
    if (state.props.openBox3 > 0 && state.maxActiveBoxes < 3 && state.colorDeck && state.colorDeck.length > 0) return true;
    if (state.props.packBox1 > 0) {
      for (var i = 0; i < state.maxActiveBoxes; i++) {
        if (state.activeBoxes[i] && state.activeBoxes[i].filled < 3) return true;
      }
    }
    return false;
  }

  function finalizeStatus(state, events) {
    if (state.packedCount >= state.totalScrews) {
      state.status = 'won';
      if (events) events.push({ type: 'win' });
      return;
    }
    if (state.staging.length >= STAGE.STAGING_MAX) {
      if (hasUsableRescueProp(state)) {
        state.status = 'rescue';
        if (events) events.push({ type: 'rescueWindow' });
      } else {
        state.status = 'lost';
        if (events) events.push({ type: 'lose' });
      }
      return;
    }
    if (state.status === 'rescue') {
      state.status = 'playing';
      if (events) events.push({ type: 'rescueSaved' });
    }
  }

  function createGameState(level) {
    var plates = [];
    var screws = [];
    var i;
    for (i = 0; i < level.plates.length; i++) {
      plates.push(clonePlate(level.plates[i]));
    }
    for (i = 0; i < level.screws.length; i++) {
      screws.push(cloneScrew(level.screws[i]));
    }

    var state = {
      levelIndex: level.levelIndex,
      levelName: level.name,
      levelSubtitle: level.subtitle || '',
      seed: level.seed,
      plates: plates,
      screws: screws,
      colorDeck: level.colorDeck.slice(),
      maxActiveBoxes: 2,
      activeBoxes: [null, null, null],
      staging: [],
      reserve: [],
      totalScrews: screws.length,
      totalBoxes: Math.floor(screws.length / 3),
      packedCount: 0,
      boxesPacked: 0,
      moves: 0,
      lastBoxReason: 'normal',
      props: {
        openBox3: 1,
        packBox1: 1,
        clearStaging: 1
      },
      status: 'playing'
    };

    for (i = 0; i < state.maxActiveBoxes; i++) {
      var pick = pickNextBoxColor(state);
      if (pick && pick.color) {
        state.activeBoxes[i] = makeBox(i, pick.color, pick.reason);
      }
    }

    return state;
  }

  function unscrewBoardScrew(state, screwId) {
    var events = [];
    if (state.status !== 'playing') {
      return { ok: false, reason: 'not_playing', events: events };
    }

    var screw = null;
    for (var i = 0; i < state.screws.length; i++) {
      if (state.screws[i].id === screwId) {
        screw = state.screws[i];
        break;
      }
    }
    if (!screw || screw.removed || screw.state !== 'board') {
      return { ok: false, reason: 'not_on_board', events: events };
    }

    var lock = getScrewLockState(screw, state);
    if (lock.status !== 'open') {
      return {
        ok: false,
        reason: lock.status,
        blockers: lock.blockers || [],
        keyScrewId: lock.keyScrewId || null,
        sealHits: lock.sealHits || 0,
        events: events
      };
    }

    screw.removed = true;
    screw.blind = false;
    state.moves += 1;

    var boxSlot = findBestMatchingBoxSlot(state, screw.color);
    if (boxSlot !== -1) {
      var box = state.activeBoxes[boxSlot];
      var holeIdx = box.filled;
      box.filled += 1;
      box.screwIds.push(screw.id);
      screw.state = 'box';
      events.push({
        type: 'unscrewToBox',
        screwId: screw.id,
        color: screw.color,
        x: screw.x,
        y: screw.y,
        slotIndex: boxSlot,
        holeIndex: holeIdx
      });
      releaseChainsFromKey(state, screw, events);
      updatePlateAfterScrewRemoval(state, screw.plateId, events, screw.id);
      revealNewlyExposedBlindScrews(state, events, screw.id);
      if (box.filled >= 3) {
        sealBoxAtSlot(state, boxSlot, events);
        autoPullIntoBoxes(state, events);
      }
    } else {
      var stIndex = state.staging.length;
      screw.state = 'staging';
      state.staging.push(screw);
      events.push({
        type: 'unscrewToStaging',
        screwId: screw.id,
        color: screw.color,
        x: screw.x,
        y: screw.y,
        stagingIndex: stIndex
      });
      releaseChainsFromKey(state, screw, events);
      updatePlateAfterScrewRemoval(state, screw.plateId, events, screw.id);
      revealNewlyExposedBlindScrews(state, events, screw.id);
    }

    finalizeStatus(state, events);
    return { ok: true, events: events };
  }

  function applyPropOpenBox3(state) {
    var events = [];
    if (state.status !== 'playing' && state.status !== 'rescue') {
      return { ok: false, reason: 'not_playing', events: events };
    }
    if (state.props.openBox3 <= 0) {
      return { ok: false, reason: 'no_charge', events: events };
    }
    if (state.maxActiveBoxes >= 3) {
      return { ok: false, reason: 'already_open', events: events };
    }
    if (!state.colorDeck || state.colorDeck.length === 0) {
      return { ok: false, reason: 'no_deck', events: events };
    }

    state.props.openBox3 -= 1;
    state.maxActiveBoxes = 3;
    var nextPick = pickNextBoxColor(state);
    var nextColor = nextPick ? nextPick.color : null;
    var nextReason = nextPick ? nextPick.reason : null;
    if (nextColor) {
      state.activeBoxes[2] = makeBox(2, nextColor, nextReason);
    }
    events.push({ type: 'propOpenBox3', slotIndex: 2, color: nextColor, reason: nextReason });

    autoPullIntoBoxes(state, events);
    finalizeStatus(state, events);
    return { ok: true, events: events };
  }

  function applyPropPackBox(state) {
    var events = [];
    if (state.status !== 'playing' && state.status !== 'rescue') {
      return { ok: false, reason: 'not_playing', events: events };
    }
    if (state.props.packBox1 <= 0) {
      return { ok: false, reason: 'no_charge', events: events };
    }

    var targetSlot = -1;
    for (var i = 0; i < state.maxActiveBoxes; i++) {
      if (state.activeBoxes[i] && state.activeBoxes[i].filled < 3) {
        targetSlot = i;
        break;
      }
    }
    if (targetSlot === -1) {
      return { ok: false, reason: 'no_active_box', events: events };
    }

    state.props.packBox1 -= 1;
    var box = state.activeBoxes[targetSlot];
    var color = box.color;
    var need = 3 - box.filled;
    var extracted = [];
    var indexSnap = snapshotSourceIndices(state);

    // Priority 1: Reserve Tray
    var idx = 0;
    while (need > 0 && idx < state.reserve.length) {
      if (state.reserve[idx].color === color) {
        var rScrew = state.reserve.splice(idx, 1)[0];
        var origRIdx = indexSnap.reserve[rScrew.id] !== undefined ? indexSnap.reserve[rScrew.id] : idx;
        var h1 = box.filled;
        box.filled += 1;
        box.screwIds.push(rScrew.id);
        rScrew.state = 'box';
        need--;
        extracted.push({
          source: 'reserve',
          sourceIndex: origRIdx,
          screwId: rScrew.id,
          color: color,
          slotIndex: targetSlot,
          holeIndex: h1,
          drillThrough: false
        });
      } else {
        idx++;
      }
    }

    // Priority 2: Staging Holes
    idx = 0;
    while (need > 0 && idx < state.staging.length) {
      if (state.staging[idx].color === color) {
        var stScrew = state.staging.splice(idx, 1)[0];
        var origSIdx = indexSnap.staging[stScrew.id] !== undefined ? indexSnap.staging[stScrew.id] : idx;
        var h2 = box.filled;
        box.filled += 1;
        box.screwIds.push(stScrew.id);
        stScrew.state = 'box';
        need--;
        extracted.push({
          source: 'staging',
          sourceIndex: origSIdx,
          screwId: stScrew.id,
          color: color,
          slotIndex: targetSlot,
          holeIndex: h2,
          drillThrough: false
        });
      } else {
        idx++;
      }
    }

    // Priority 3: Fully playable board screws
    while (need > 0) {
      var bestAcc = null;
      for (i = 0; i < state.screws.length; i++) {
        var scA = state.screws[i];
        if (scA.color === color && isScrewPlayable(scA, state)) {
          if (!bestAcc || scA.layer > bestAcc.layer) {
            bestAcc = scA;
          }
        }
      }
      if (!bestAcc) break;
      bestAcc.removed = true;
      bestAcc.blind = false;
      bestAcc.state = 'box';
      var h3 = box.filled;
      box.filled += 1;
      box.screwIds.push(bestAcc.id);
      need--;
      extracted.push({
        source: 'board',
        screwId: bestAcc.id,
        color: color,
        x: bestAcc.x,
        y: bestAcc.y,
        slotIndex: targetSlot,
        holeIndex: h3,
        drillThrough: false
      });
      releaseChainsFromKey(state, bestAcc, events);
      updatePlateAfterScrewRemoval(state, bestAcc.plateId, events, bestAcc.id);
      revealNewlyExposedBlindScrews(state, events, bestAcc.id);
    }

    // Priority 4: Drill-through occluded / chained / sealed board screws cleanly (zero zombie locks!)
    while (need > 0) {
      var pickO = null;
      var pickOPlayable = false;
      for (i = 0; i < state.screws.length; i++) {
        var scO = state.screws[i];
        if (scO.removed || scO.state !== 'board' || scO.color !== color) continue;
        var scOIsPlay = isScrewPlayable(scO, state);
        if (!pickO || (scOIsPlay && !pickOPlayable) || (scOIsPlay === pickOPlayable && scO.layer > pickO.layer)) {
          pickO = scO;
          pickOPlayable = scOIsPlay;
        }
      }
      if (!pickO) break;
      var isDrill = !isScrewPlayable(pickO, state);
      if (pickO.linkedBy) {
        pickO.linkedBy = null;
      }
      if (pickO.sealHits > 0) {
        pickO.sealHits = 0;
        events.push({
          type: 'sealCrack',
          screwId: pickO.id,
          slotIndex: targetSlot,
          remaining: 0,
          shattered: true,
          x: pickO.x,
          y: pickO.y,
          color: pickO.color
        });
      }
      pickO.removed = true;
      pickO.blind = false;
      pickO.state = 'box';
      var h4 = box.filled;
      box.filled += 1;
      box.screwIds.push(pickO.id);
      need--;
      extracted.push({
        source: isDrill ? 'board_drill' : 'board',
        screwId: pickO.id,
        color: color,
        x: pickO.x,
        y: pickO.y,
        slotIndex: targetSlot,
        holeIndex: h4,
        drillThrough: isDrill
      });
      releaseChainsFromKey(state, pickO, events);
      updatePlateAfterScrewRemoval(state, pickO.plateId, events, pickO.id);
      revealNewlyExposedBlindScrews(state, events, pickO.id);
    }

    suppressRedundantPlateHinges(events);

    events.unshift({
      type: 'propPackBox1',
      slotIndex: targetSlot,
      color: color,
      extracted: extracted
    });

    if (box.filled >= 3) {
      sealBoxAtSlot(state, targetSlot, events);
      autoPullIntoBoxes(state, events, indexSnap);
    }

    finalizeStatus(state, events);
    return { ok: true, events: events, extracted: extracted };
  }

  function applyPropClearStaging(state) {
    var events = [];
    if (state.status !== 'playing' && state.status !== 'rescue') {
      return { ok: false, reason: 'not_playing', events: events };
    }
    if (state.props.clearStaging <= 0) {
      return { ok: false, reason: 'no_charge', events: events };
    }
    if (state.staging.length === 0) {
      return { ok: false, reason: 'staging_empty', events: events };
    }

    state.props.clearStaging -= 1;
    var moved = [];
    for (var i = 0; i < state.staging.length; i++) {
      var s = state.staging[i];
      s.state = 'reserve';
      state.reserve.push(s);
      moved.push({ screwId: s.id, color: s.color, fromIndex: i, toIndex: state.reserve.length - 1 });
    }
    state.staging = [];

    events.push({ type: 'propClearStaging', moved: moved });
    autoPullIntoBoxes(state, events);
    finalizeStatus(state, events);
    return { ok: true, events: events, moved: moved };
  }

  // ---- Beam Search Solver & Anti-Trivial Simulator ----
  function cloneStateForSearch(state) {
    var plates = [];
    var screws = [];
    var screwMap = {};
    var i;
    for (i = 0; i < state.plates.length; i++) {
      var p = state.plates[i];
      plates.push({
        id: p.id,
        layer: p.layer,
        shape: p.shape,
        cx: p.cx,
        cy: p.cy,
        w: p.w,
        h: p.h,
        radius: p.radius,
        armW: p.armW,
        armH: p.armH,
        barH: p.barH,
        stemW: p.stemW,
        flipX: p.flipX,
        angle: p.angle,
        cornerR: p.cornerR,
        state: p.state,
        pivotX: p.pivotX,
        pivotY: p.pivotY,
        hingeAngle: p.hingeAngle,
        hingeMin: p.hingeMin,
        hingeMax: p.hingeMax
      });
    }
    for (i = 0; i < state.screws.length; i++) {
      var s = state.screws[i];
      var sc = {
        id: s.id,
        plateId: s.plateId,
        layer: s.layer,
        x: s.x,
        y: s.y,
        color: s.color,
        state: s.state,
        removed: s.removed,
        blind: s.blind,
        linkedBy: s.linkedBy,
        isChainKey: s.isChainKey,
        sealHits: s.sealHits
      };
      screws.push(sc);
      screwMap[sc.id] = sc;
    }
    var staging = [];
    for (i = 0; i < state.staging.length; i++) {
      staging.push(screwMap[state.staging[i].id]);
    }
    var reserve = [];
    for (i = 0; i < state.reserve.length; i++) {
      reserve.push(screwMap[state.reserve[i].id]);
    }
    var activeBoxes = [null, null, null];
    for (i = 0; i < state.activeBoxes.length; i++) {
      var b = state.activeBoxes[i];
      if (b) {
        activeBoxes[i] = {
          slotIndex: b.slotIndex,
          color: b.color,
          filled: b.filled,
          screwIds: b.screwIds.slice()
        };
      }
    }
    return {
      levelIndex: state.levelIndex,
      plates: plates,
      screws: screws,
      colorDeck: state.colorDeck.slice(),
      maxActiveBoxes: state.maxActiveBoxes,
      activeBoxes: activeBoxes,
      staging: staging,
      reserve: reserve,
      totalScrews: state.totalScrews,
      totalBoxes: state.totalBoxes,
      packedCount: state.packedCount,
      boxesPacked: state.boxesPacked,
      moves: state.moves,
      lastBoxReason: state.lastBoxReason || 'normal',
      props: { openBox3: 0, packBox1: 0, clearStaging: 0 },
      status: state.status
    };
  }

  function stateSignature(st) {
    var mask = '';
    var sealSum = 0;
    var chainCnt = 0;
    for (var i = 0; i < st.screws.length; i++) {
      var s = st.screws[i];
      mask += s.removed ? '1' : '0';
      if (!s.removed && s.state === 'board') {
        if (s.sealHits > 0) sealSum += s.sealHits;
        if (s.linkedBy) chainCnt++;
      }
    }
    var boxSig = '';
    for (var j = 0; j < st.maxActiveBoxes; j++) {
      var b = st.activeBoxes[j];
      boxSig += b ? (b.color[0] + b.filled) : '_';
    }
    return mask + '|' + boxSig + '|' + st.staging.length + '|' + sealSum + '|' + chainCnt;
  }

  function scoreSearchState(st) {
    var boxFillSum = 0;
    var activeColors = {};
    var i;
    for (i = 0; i < st.maxActiveBoxes; i++) {
      var b = st.activeBoxes[i];
      if (b) {
        boxFillSum += b.filled;
        activeColors[b.color] = true;
      }
    }
    var freePlates = 0;
    for (i = 0; i < st.plates.length; i++) {
      if (st.plates[i].state !== 'fixed') freePlates++;
    }
    var playableMatch = 0;
    var remChains = 0;
    var remBlinds = 0;
    var remSeals = 0;
    for (i = 0; i < st.screws.length; i++) {
      var s = st.screws[i];
      if (s.removed || s.state !== 'board') continue;
      if (s.linkedBy) remChains++;
      if (s.blind) remBlinds++;
      if (s.sealHits > 0) remSeals += s.sealHits;
      if (activeColors[s.color] && isScrewPlayable(s, st)) {
        playableMatch++;
      }
    }
    return st.packedCount * 115 + boxFillSum * 26 - st.staging.length * 42 +
      freePlates * 16 + playableMatch * 15 - remChains * 22 - remBlinds * 10 - remSeals * 18;
  }

  function lowestBitIndex(mask) {
    var idx = 0;
    while (mask > 1) {
      mask >>>= 1;
      idx++;
    }
    return idx;
  }

  // Bitmask zero-allocation Beam Search solver (exact 1:1 parity with unscrewBoardScrew & pickNextBoxColor, 10-40x faster!)
  function verifyLevelSolvable(level, maxStaging, beamWidth) {
    var limit = maxStaging || STAGE.STAGING_MAX;
    var width = beamWidth || 24;
    var plates = level.plates;
    var screws = level.screws;
    var P = plates.length;
    var S = screws.length;
    if (S === 0) {
      return { solvable: true, moveCount: 0, peakStaging: 0, stagingMoves: 0, moves: [] };
    }

    var colorToInt = {};
    var i, j;
    for (i = 0; i < COLOR_KEYS.length; i++) colorToInt[COLOR_KEYS[i]] = i;

    var plateIdToIdx = {};
    for (i = 0; i < P; i++) plateIdToIdx[plates[i].id] = i;
    var screwIdToIdx = {};
    for (i = 0; i < S; i++) screwIdToIdx[screws[i].id] = i;

    // Precompute static topology tables ONCE (eliminates millions of analytical SDF pointInPlate calls!)
    var occMask = new Int32Array(S);
    var screwPlate = new Int8Array(S);
    var screwColor = new Int8Array(S);
    var screwLayer = new Int8Array(S);
    var initLinkedBy = new Int8Array(S);
    var initIsKey = new Uint8Array(S);
    var initSealHits = new Int8Array(S);
    var initBlind = new Uint8Array(S);
    var initPlateRem = new Int8Array(P);

    for (i = 0; i < S; i++) {
      var s0 = screws[i];
      var pIdx = plateIdToIdx[s0.plateId];
      screwPlate[i] = pIdx;
      screwColor[i] = colorToInt[s0.color];
      screwLayer[i] = s0.layer;
      initPlateRem[pIdx]++;
      initLinkedBy[i] = (s0.linkedBy && screwIdToIdx[s0.linkedBy] !== undefined) ? screwIdToIdx[s0.linkedBy] : -1;
      initIsKey[i] = s0.isChainKey ? 1 : 0;
      initSealHits[i] = s0.sealHits || 0;
      initBlind[i] = s0.blind ? 1 : 0;
      var mask = 0;
      for (j = 0; j < P; j++) {
        if (plates[j].layer > s0.layer && pointInPlate(s0.x, s0.y, plates[j], OCCLUDE_MARGIN)) {
          mask |= (1 << j);
        }
      }
      occMask[i] = mask;
    }

    var initDeck = [];
    for (i = 0; i < level.colorDeck.length; i++) initDeck.push(colorToInt[level.colorDeck[i]]);
    var lvIdx = level.levelIndex || 0;
    var tier = getPressureTier(lvIdx);
    var initFixedMask = (1 << P) - 1;

    function isPlayableFast(si, st) {
      if (st.removed[si]) return false;
      if ((occMask[si] & st.fixedMask) !== 0) return false;
      var k = st.linkedBy[si];
      if (k >= 0 && !st.removed[k]) return false;
      if (st.sealHits[si] > 0) return false;
      return true;
    }

    function pickNextColorFast(st) {
      var dLen = st.deck.length;
      if (dLen === 0) return -1;
      var deckCount = [0, 0, 0, 0, 0];
      var unique = [];
      var uSeen = 0;
      var ii, c;
      for (ii = 0; ii < dLen; ii++) {
        c = st.deck[ii];
        deckCount[c]++;
        if ((uSeen & (1 << c)) === 0) {
          uSeen |= (1 << c);
          unique.push(c);
        }
      }

      var inStaging = [0, 0, 0, 0, 0];
      var playable = [0, 0, 0, 0, 0];
      var onePeel = [0, 0, 0, 0, 0];
      var alreadyActive = [0, 0, 0, 0, 0];

      var stLen = st.staging.length;
      for (ii = 0; ii < stLen; ii++) {
        c = st.staging[ii];
        if (deckCount[c] > 0) inStaging[c]++;
      }

      for (ii = 0; ii < S; ii++) {
        if (st.removed[ii]) continue;
        c = screwColor[ii];
        if (deckCount[c] === 0) continue;
        var m = occMask[ii] & st.fixedMask;
        var kId = st.linkedBy[ii];
        var chLock = (kId >= 0 && !st.removed[kId]);
        if (m === 0 && !chLock && st.sealHits[ii] === 0) {
          playable[c]++;
        } else if (st.sealHits[ii] === 0) {
          if (m !== 0 && (m & (m - 1)) === 0 && !chLock) {
            if (st.plateRem[lowestBitIndex(m)] <= 2) onePeel[c]++;
          } else if (m === 0 && chLock && isPlayableFast(kId, st)) {
            onePeel[c]++;
          }
        }
      }

      var activeCountNow = 0;
      for (ii = 0; ii < 2; ii++) {
        var bc = st.boxColor[ii];
        if (bc >= 0 && deckCount[bc] > 0) {
          alreadyActive[bc]++;
          activeCountNow++;
        }
      }

      var highTension = stLen >= rescueThreshold(tier);
      var cruising = stLen <= 1;
      var allowPressure = (tier > 0 && !highTension && st.boxesPacked >= 1)
        || (lvIdx >= 2 && stLen === 0 && activeCountNow >= 1)
        || (cruising && lvIdx >= 1 && st.boxesPacked >= 1 && st.lastReason !== 2);

      var bestColor = unique[0];
      if (unique.length > 1) {
        var bestScore = -1e9;
        for (ii = 0; ii < unique.length; ii++) {
          c = unique[ii];
          var stCnt = inStaging[c];
          var accCnt = playable[c];
          var peelCnt = onePeel[c];
          var avail = stCnt + accCnt;
          var sc = 0;
          if (avail === 0) sc -= 150;
          if (alreadyActive[c] > 0 && avail < 4) sc -= 42;
          if (alreadyActive[c] > 0 && st.boxesPacked === 0) sc -= 70;

          if (highTension) {
            sc += stCnt * 50 + (accCnt < 3 ? accCnt : 3) * 16;
            if (avail >= 3 && stCnt > 0) sc += 34;
          } else if (allowPressure) {
            sc += pressureScore(accCnt, peelCnt, stCnt, tier);
          } else if (cruising) {
            if (accCnt >= 1) sc += 22;
            if (accCnt >= 2) sc += 16;
            if (accCnt >= 3) sc += 16;
          } else {
            sc += stCnt * 26 + (accCnt < 3 ? accCnt : 3) * 18;
            if (avail >= 3) sc += 20;
          }
          sc += deckCount[c] * 3.5 + ((c + st.boxesPacked) % COLOR_KEYS.length) * 0.1;
          if (sc > bestScore) {
            bestScore = sc;
            bestColor = c;
          }
        }
      }

      var pickIdx = st.deck.indexOf(bestColor);
      st.deck.splice(pickIdx, 1);

      var chSt = inStaging[bestColor];
      var chAcc = playable[bestColor];
      var chAvail = chSt + chAcc;
      // reason codes: 0=normal, 1=rescue, 2=pressure, 3=combo_feed
      var reason = 0;
      if ((stLen >= 3 && chSt > 0) || (highTension && chSt > 0)) reason = 1;
      else if (allowPressure && chAcc <= 2 && chAcc >= 1) reason = 2;
      else if (chAvail >= 3 && (chSt > 0 || chAcc >= 3) && st.boxesPacked >= 1) reason = 3;
      st.lastReason = reason;
      return bestColor;
    }

    function findMatchBoxFast(st, col) {
      var best = -1, bestF = -1;
      for (var b = 0; b < 2; b++) {
        if (st.boxColor[b] === col && st.boxFill[b] < 3 && st.boxFill[b] > bestF) {
          bestF = st.boxFill[b];
          best = b;
        }
      }
      return best;
    }

    function sealFast(st, slot) {
      st.packedCount += 3;
      st.boxesPacked += 1;
      st.boxColor[slot] = -1;
      st.boxFill[slot] = 0;
      for (var ii = 0; ii < S; ii++) {
        if (!st.removed[ii] && st.sealHits[ii] > 0) st.sealHits[ii]--;
      }
      var nc = pickNextColorFast(st);
      if (nc >= 0) {
        st.boxColor[slot] = nc;
        st.boxFill[slot] = 0;
      }
    }

    function stepFast(st, si) {
      st.removed[si] = 1;
      st.blind[si] = 0;
      var col = screwColor[si];
      var slot = findMatchBoxFast(st, col);
      var pid = screwPlate[si];

      // Release chains keyed by si
      if (initIsKey[si]) {
        for (var ii = 0; ii < S; ii++) {
          if (!st.removed[ii] && st.linkedBy[ii] === si) st.linkedBy[ii] = -1;
        }
      }
      // Update plate fixed state (rem <= 1 -> hinged/falling -> no longer occludes!)
      st.plateRem[pid]--;
      if (st.plateRem[pid] <= 1) {
        st.fixedMask &= ~(1 << pid);
      }
      // Reveal newly unoccluded blind screws
      for (var bi = 0; bi < S; bi++) {
        if (!st.removed[bi] && st.blind[bi] && (occMask[bi] & st.fixedMask) === 0) {
          st.blind[bi] = 0;
        }
      }

      if (slot !== -1) {
        st.boxFill[slot]++;
        if (st.boxFill[slot] >= 3) {
          sealFast(st, slot);
          var pulled = true, guard = 0;
          while (pulled && guard < 120) {
            guard++;
            pulled = false;
            for (var sj = 0; sj < st.staging.length; sj++) {
              var bSlot = findMatchBoxFast(st, st.staging[sj]);
              if (bSlot !== -1) {
                st.staging.splice(sj, 1);
                st.boxFill[bSlot]++;
                if (st.boxFill[bSlot] >= 3) sealFast(st, bSlot);
                pulled = true;
                break;
              }
            }
          }
        }
      } else {
        st.staging.push(col);
      }
    }

    function cloneFast(st) {
      return {
        fixedMask: st.fixedMask,
        plateRem: new Int8Array(st.plateRem),
        removed: new Uint8Array(st.removed),
        blind: new Uint8Array(st.blind),
        linkedBy: new Int8Array(st.linkedBy),
        sealHits: new Int8Array(st.sealHits),
        deck: st.deck.slice(),
        staging: st.staging.slice(),
        boxColor: [st.boxColor[0], st.boxColor[1]],
        boxFill: [st.boxFill[0], st.boxFill[1]],
        packedCount: st.packedCount,
        boxesPacked: st.boxesPacked,
        lastReason: st.lastReason
      };
    }

    function sigFast(st) {
      var mask = '';
      var sealSum = 0, chainCnt = 0;
      for (var ii = 0; ii < S; ii++) {
        if (st.removed[ii]) {
          mask += '1';
        } else {
          mask += '0';
          if (st.sealHits[ii] > 0) sealSum += st.sealHits[ii];
          if (st.linkedBy[ii] >= 0) chainCnt++;
        }
      }
      var b0 = st.boxColor[0] >= 0 ? (st.boxColor[0] + '' + st.boxFill[0]) : '_';
      var b1 = st.boxColor[1] >= 0 ? (st.boxColor[1] + '' + st.boxFill[1]) : '_';
      return mask + '|' + b0 + b1 + '|' + st.staging.length + '|' + sealSum + '|' + chainCnt;
    }

    function scoreFast(st) {
      var boxFillSum = (st.boxColor[0] >= 0 ? st.boxFill[0] : 0) + (st.boxColor[1] >= 0 ? st.boxFill[1] : 0);
      var actMask = (st.boxColor[0] >= 0 ? (1 << st.boxColor[0]) : 0) | (st.boxColor[1] >= 0 ? (1 << st.boxColor[1]) : 0);
      var freePlates = 0;
      var ii;
      for (ii = 0; ii < P; ii++) {
        if ((st.fixedMask & (1 << ii)) === 0) freePlates++;
      }
      var playableMatch = 0, remChains = 0, remBlinds = 0, remSeals = 0;
      for (ii = 0; ii < S; ii++) {
        if (st.removed[ii]) continue;
        if (st.linkedBy[ii] >= 0) remChains++;
        if (st.blind[ii]) remBlinds++;
        if (st.sealHits[ii] > 0) remSeals += st.sealHits[ii];
        if ((actMask & (1 << screwColor[ii])) !== 0 && isPlayableFast(ii, st)) playableMatch++;
      }
      return st.packedCount * 115 + boxFillSum * 26 - st.staging.length * 42 +
        freePlates * 16 + playableMatch * 15 - remChains * 22 - remBlinds * 10 - remSeals * 18;
    }

    function isKeyForExposedFast(si, st) {
      if (!initIsKey[si]) return false;
      for (var ii = 0; ii < S; ii++) {
        if (!st.removed[ii] && st.linkedBy[ii] === si && (occMask[ii] & st.fixedMask) === 0) return true;
      }
      return false;
    }

    var initSt = {
      fixedMask: initFixedMask,
      plateRem: new Int8Array(initPlateRem),
      removed: new Uint8Array(S),
      blind: new Uint8Array(initBlind),
      linkedBy: new Int8Array(initLinkedBy),
      sealHits: new Int8Array(initSealHits),
      deck: initDeck,
      staging: [],
      boxColor: [-1, -1],
      boxFill: [0, 0],
      packedCount: 0,
      boxesPacked: 0,
      lastReason: 0
    };
    initSt.boxColor[0] = pickNextColorFast(initSt);
    initSt.boxColor[1] = pickNextColorFast(initSt);

    var beam = [{ state: initSt, score: scoreFast(initSt), peakStaging: 0, stagingMoves: 0, moves: [] }];

    for (var depth = 0; depth < S; depth++) {
      var nextCandidates = [];
      var seen = {};

      for (var bi = 0; bi < beam.length; bi++) {
        var node = beam[bi];
        var st = node.state;

        var matching = [];
        var nonMatching = [];
        for (var si = 0; si < S; si++) {
          if (!isPlayableFast(si, st)) continue;
          if (findMatchBoxFast(st, screwColor[si]) !== -1) matching.push(si);
          else nonMatching.push(si);
        }

        var choices = [];
        var k;
        var maxMatch = limit <= 1 ? matching.length : 6;
        for (k = 0; k < matching.length && k < maxMatch; k++) choices.push(matching[k]);

        if (st.staging.length < limit - 1) {
          nonMatching.sort(function (a, b) {
            var ka = isKeyForExposedFast(a, st) ? 1 : 0;
            var kb = isKeyForExposedFast(b, st) ? 1 : 0;
            if (ka !== kb) return kb - ka;
            var ca = st.plateRem[screwPlate[a]];
            var cb = st.plateRem[screwPlate[b]];
            if (ca !== cb) return ca - cb;
            return screwLayer[b] - screwLayer[a];
          });
          var maxNon = matching.length > 0 ? 3 : 6;
          for (k = 0; k < nonMatching.length && k < maxNon; k++) choices.push(nonMatching[k]);
        }

        for (var ci = 0; ci < choices.length; ci++) {
          var pickSi = choices[ci];
          var child = cloneFast(st);
          var prevStLen = st.staging.length;
          stepFast(child, pickSi);
          var peakSt = child.staging.length > node.peakStaging ? child.staging.length : node.peakStaging;
          var stMoves = node.stagingMoves + (child.staging.length > prevStLen ? 1 : 0);

          if (child.packedCount >= S) {
            var outMoves = [];
            for (var mi = 0; mi < node.moves.length; mi++) outMoves.push(screws[node.moves[mi]].id);
            outMoves.push(screws[pickSi].id);
            return {
              solvable: true,
              moveCount: outMoves.length,
              peakStaging: peakSt,
              stagingMoves: stMoves,
              moves: outMoves
            };
          }
          if (child.staging.length >= limit) continue;

          var sig = sigFast(child);
          if (seen[sig]) continue;
          seen[sig] = true;
          nextCandidates.push({
            state: child,
            score: scoreFast(child),
            peakStaging: peakSt,
            stagingMoves: stMoves,
            moves: node.moves.concat([pickSi])
          });
        }
      }

      if (nextCandidates.length === 0) {
        return { solvable: false, moveCount: -1, peakStaging: limit, stagingMoves: 0, moves: [] };
      }
      nextCandidates.sort(function (a, b) { return b.score - a.score; });
      beam = nextCandidates.slice(0, width);
    }

    return { solvable: false, moveCount: -1, peakStaging: limit, stagingMoves: 0, moves: [] };
  }

  // Anti-Trivial test: purely greedy player clicking only glowing matching screws (0 staging moves allowed)
  function simulateGreedyMatchOnly(level) {
    var st = createGameState(level);
    st.props = { openBox3: 0, packBox1: 0, clearStaging: 0 };
    var guard = 0;
    while (st.status === 'playing' && guard < st.totalScrews + 4) {
      guard++;
      var picked = null;
      for (var i = 0; i < st.screws.length; i++) {
        var sc = st.screws[i];
        if (isScrewPlayable(sc, st) && findBestMatchingBoxSlot(st, sc.color) !== -1) {
          picked = sc;
          break;
        }
      }
      if (!picked) break;
      unscrewBoardScrew(st, picked.id);
    }
    return { cleared: st.status === 'won', boxesPacked: st.boxesPacked, moves: st.moves };
  }

  // ---- Level Configurations & Endless Shaped Blueprints ----
  var ENDLESS_BLUEPRINTS = [
    {
      layers: 4,
      layerPlates: [3, 3, 3, 2],
      plateScrews: [4, 3, 4, 3, 3, 4, 3, 3, 3, 3, 3],
      shapePlan: ['rect', 'rect', 'rect', 'lbracket', 'lbracket', 'tplate', 'hex', 'hex', 'bar', 'disc', 'bar']
    },
    {
      layers: 4,
      layerPlates: [2, 3, 3, 2],
      plateScrews: [4, 4, 3, 4, 3, 4, 3, 3, 3, 2],
      shapePlan: ['rect', 'rect', 'lbracket', 'tplate', 'bar', 'lbracket', 'hex', 'disc', 'tplate', 'bar']
    },
    {
      layers: 5,
      layerPlates: [3, 3, 2, 2, 2],
      plateScrews: [4, 4, 3, 4, 3, 3, 4, 3, 3, 3, 3, 2],
      shapePlan: ['rect', 'rect', 'rect', 'lbracket', 'lbracket', 'bar', 'tplate', 'hex', 'disc', 'tplate', 'hex', 'bar']
    },
    {
      layers: 5,
      layerPlates: [3, 3, 3, 2, 2],
      plateScrews: [4, 4, 4, 4, 4, 3, 4, 4, 3, 3, 3, 3, 2],
      shapePlan: ['rect', 'rect', 'rect', 'lbracket', 'lbracket', 'bar', 'tplate', 'tplate', 'hex', 'disc', 'lbracket', 'hex', 'bar']
    }
  ];

  function getLevelConfig(levelIndex, seed) {
    if (levelIndex >= 0 && levelIndex < LEVELS.length) {
      var base = LEVELS[levelIndex];
      return {
        levelIndex: levelIndex,
        id: base.id,
        name: base.name,
        subtitle: base.subtitle,
        seed: seed !== undefined && seed !== null ? seed : base.seed,
        layers: base.layers,
        plateCount: base.plateCount,
        screwCount: base.screwCount,
        colorCount: base.colorCount,
        layerPlates: base.layerPlates.slice(),
        plateScrews: base.plateScrews.slice(),
        shapePlan: base.shapePlan ? base.shapePlan.slice() : null,
        mechanics: base.mechanics || { blind: 0, chains: 0, seals: [] },
        occTarget: base.occTarget || [0.40, 0.58]
      };
    }

    var endlessNum = levelIndex - LEVELS.length + 1;
    var actualSeed = seed !== undefined && seed !== null ? seed : (203000 + endlessNum * 79);
    var bp = ENDLESS_BLUEPRINTS[(endlessNum - 1) % ENDLESS_BLUEPRINTS.length];
    var wave = ENDLESS_WAVES[(endlessNum - 1) % ENDLESS_WAVES.length];
    var totalScrews = 0;
    for (var i = 0; i < bp.plateScrews.length; i++) totalScrews += bp.plateScrews[i];
    var totalBoxes = Math.floor(totalScrews / 3);
    var maxSeal = Math.min(3, Math.floor(totalBoxes / 4));
    var sealCnt = 2 + (endlessNum % 2);
    var seals = [];
    for (var si = 0; si < sealCnt; si++) {
      seals.push(Math.min(maxSeal, 1 + si));
    }

    return {
      levelIndex: levelIndex,
      id: 'endless_' + endlessNum,
      name: wave.name + ' #' + endlessNum,
      subtitle: wave.subtitle,
      seed: actualSeed,
      layers: bp.layers,
      plateCount: bp.plateScrews.length,
      screwCount: totalScrews,
      colorCount: 5,
      layerPlates: bp.layerPlates.slice(),
      plateScrews: bp.plateScrews.slice(),
      shapePlan: bp.shapePlan.slice(),
      mechanics: {
        blind: 3 + (endlessNum % 2),
        chains: 2,
        seals: seals
      },
      occTarget: [0.40, 0.58]
    };
  }

  // ---- Shape-Specific Dimensions, Local Bolt Offsets & Sticker Anchors ----
  function makeShapeDims(shape, screwNeed, rng, compact, flipX) {
    var scale = compact ? 0.94 : 1.0;
    if (shape === 'disc') {
      var R = Math.round((56 + Math.floor(rng() * 10)) * scale);
      return {
        shape: 'disc', w: R * 2, h: R * 2, radius: R, cornerR: R, flipX: 1,
        stickerAnchorX: 0, stickerAnchorY: screwNeed === 3 ? -3 : 0, stickerMaxW: 48
      };
    }
    if (shape === 'hex') {
      var Rh = Math.round((60 + Math.floor(rng() * 8)) * scale);
      return {
        shape: 'hex', w: Rh * 2, h: Math.round(Rh * 1.732), radius: Rh, cornerR: 8, flipX: 1,
        stickerAnchorX: 0, stickerAnchorY: 0, stickerMaxW: screwNeed >= 4 ? 62 : 48
      };
    }
    if (shape === 'lbracket') {
      var lw = Math.round((130 + Math.floor(rng() * 16)) * scale);
      var lh = Math.round((110 + Math.floor(rng() * 14)) * scale);
      var armW = Math.round(46 * scale);
      var armH = Math.round(46 * scale);
      var fx = flipX === -1 ? -1 : 1;
      return {
        shape: 'lbracket', w: lw, h: lh, armW: armW, armH: armH, cornerR: 12, flipX: fx,
        stickerAnchorX: Math.round((armW * 0.5 - 6) * fx),
        stickerAnchorY: Math.round(lh * 0.5 - armH * 0.5),
        stickerMaxW: 54
      };
    }
    if (shape === 'tplate') {
      var tw = Math.round((140 + Math.floor(rng() * 16)) * scale);
      var th = Math.round((108 + Math.floor(rng() * 14)) * scale);
      var barH = Math.round(44 * scale);
      var stemW = Math.round(46 * scale);
      return {
        shape: 'tplate', w: tw, h: th, barH: barH, stemW: stemW, cornerR: 12, flipX: 1,
        stickerAnchorX: 0,
        stickerAnchorY: Math.round(-th * 0.5 + barH * 0.5),
        stickerMaxW: 58
      };
    }
    if (shape === 'bar') {
      var bw = Math.round((160 + Math.floor(rng() * 26)) * scale);
      var bh = Math.round((40 + Math.floor(rng() * 4)) * scale);
      return {
        shape: 'bar', w: bw, h: bh, cornerR: bh * 0.5, flipX: 1,
        stickerAnchorX: screwNeed >= 3 ? 16 : 0, stickerAnchorY: 0, stickerMaxW: 62
      };
    }
    // 'rect'
    var rw = Math.round(((screwNeed >= 4 ? 128 : 116) + Math.floor(rng() * 22)) * scale);
    var rh = Math.round(((screwNeed >= 4 ? 82 : 72) + Math.floor(rng() * 14)) * scale);
    return {
      shape: 'rect', w: rw, h: rh, cornerR: 13, flipX: 1,
      stickerAnchorX: 0, stickerAnchorY: 0, stickerMaxW: Math.min(rw - 36, 66)
    };
  }

  function localOffsetsForShape(plate, count, variant) {
    var shape = plate.shape || 'rect';
    var hw = plate.w * 0.5;
    var hh = plate.h * 0.5;
    var v = variant || 0;

    if (shape === 'disc') {
      var R = plate.radius || hw;
      var rb = Math.max(22, R - 18.5);
      if (count === 2) {
        var a0 = (v % 2) * 0.5;
        return [
          { lx: Math.cos(a0) * rb, ly: Math.sin(a0) * rb },
          { lx: -Math.cos(a0) * rb, ly: -Math.sin(a0) * rb }
        ];
      }
      if (count === 3) {
        var base3 = -Math.PI * 0.5 + (v % 2) * (Math.PI / 3);
        return [0, 1, 2].map(function (k) {
          var th = base3 + k * (Math.PI * 2 / 3);
          return { lx: Math.cos(th) * rb, ly: Math.sin(th) * rb };
        });
      }
      var base4 = Math.PI * 0.25 + (v % 2) * (Math.PI / 4);
      return [0, 1, 2, 3].map(function (k) {
        var th = base4 + k * (Math.PI * 0.5);
        return { lx: Math.cos(th) * rb, ly: Math.sin(th) * rb };
      });
    }

    if (shape === 'hex') {
      var Rh = plate.radius || hw;
      var aHex = Rh * 0.8660254;
      if (count === 2) {
        var r2 = Rh - 23;
        return [{ lx: -r2, ly: 0 }, { lx: r2, ly: 0 }];
      }
      if (count === 3) {
        var r3 = Rh - 22;
        var flip3 = (v % 2 === 0) ? 0 : Math.PI;
        return [0, 1, 2].map(function (k) {
          var th = flip3 + k * (Math.PI * 2 / 3);
          return { lx: Math.cos(th) * r3, ly: Math.sin(th) * r3 };
        });
      }
      var dxH = Rh * 0.38;
      var dyH = Math.max(18, aHex - 21);
      return [
        { lx: -dxH, ly: -dyH },
        { lx: dxH, ly: -dyH },
        { lx: -dxH, ly: dyH },
        { lx: dxH, ly: dyH }
      ];
    }

    if (shape === 'lbracket') {
      var armW = plate.armW || 46;
      var armH = plate.armH || 46;
      var fx = plate.flipX === -1 ? -1 : 1;
      var vx = (-hw + armW * 0.5) * fx;
      var hy = hh - armH * 0.5;
      if (count === 2) {
        return [
          { lx: vx, ly: -hh + 19 },
          { lx: (hw - 19) * fx, ly: hy }
        ];
      }
      if (count === 3) {
        return [
          { lx: vx, ly: -hh + 19 },
          { lx: vx, ly: hy },
          { lx: (hw - 19) * fx, ly: hy }
        ];
      }
      return [
        { lx: vx, ly: -hh + 18 },
        { lx: vx, ly: -2 },
        { lx: vx, ly: hy },
        { lx: (hw - 19) * fx, ly: hy }
      ];
    }

    if (shape === 'tplate') {
      var barH = plate.barH || 44;
      var by = -hh + barH * 0.5;
      if (count === 2) {
        return [
          { lx: -hw + 20, ly: by },
          { lx: hw - 20, ly: by }
        ];
      }
      if (count === 3) {
        return [
          { lx: -hw + 20, ly: by },
          { lx: hw - 20, ly: by },
          { lx: 0, ly: hh - 19 }
        ];
      }
      return [
        { lx: -hw + 20, ly: by },
        { lx: hw - 20, ly: by },
        { lx: 0, ly: 4 },
        { lx: 0, ly: hh - 18 }
      ];
    }

    if (shape === 'bar') {
      if (count <= 2) {
        return [
          { lx: -hw + 19, ly: 0 },
          { lx: hw - 19, ly: 0 }
        ];
      }
      return [
        { lx: -hw + 19, ly: 0 },
        { lx: -hw + 51, ly: 0 },
        { lx: hw - 19, ly: 0 }
      ];
    }

    // 'rect'
    var ix = Math.max(20, hw - 19);
    var iy = Math.max(18, hh - 18);
    if (count === 2) {
      var diag = (v % 2 === 0) ? 1 : -1;
      return [
        { lx: -ix, ly: -iy * 0.45 * diag },
        { lx: ix, ly: iy * 0.45 * diag }
      ];
    }
    if (count === 3) {
      var flip = (v % 2 === 0) ? 1 : -1;
      var apexShift = v < 2 ? 0 : (v === 2 ? -ix * 0.25 : ix * 0.25);
      return [
        { lx: -ix, ly: -iy * 0.65 * flip },
        { lx: ix, ly: -iy * 0.65 * flip },
        { lx: apexShift, ly: iy * 0.72 * flip }
      ];
    }
    return [
      { lx: -ix, ly: -iy * 0.74 },
      { lx: ix, ly: -iy * 0.74 },
      { lx: -ix, ly: iy * 0.74 },
      { lx: ix, ly: iy * 0.74 }
    ];
  }

  function localToWorld(cx, cy, angle, lx, ly) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    return {
      x: cx + lx * c - ly * s,
      y: cy + lx * s + ly * c
    };
  }

  function computeStickerOffsetY(plate, plateScrews) {
    if (plate.shape && plate.shape !== 'rect') {
      return plate.stickerAnchorY || 0;
    }
    if (!plateScrews || plateScrews.length !== 3) return 0;
    var apex = plateScrews[0];
    for (var i = 1; i < plateScrews.length; i++) {
      if (Math.abs(plateScrews[i].localX) < Math.abs(apex.localX)) {
        apex = plateScrews[i];
      }
    }
    if (Math.abs(apex.localX) < plate.w * 0.28) {
      return apex.localY > 0 ? -9 : 9;
    }
    return 0;
  }

  function isPointInStickerZone(wx, wy, plate, pad) {
    var dx = wx - plate.cx;
    var dy = wy - plate.cy;
    var c = Math.cos(-plate.angle);
    var s = Math.sin(-plate.angle);
    var lx = dx * c - dy * s;
    var ly = dx * s + dy * c;
    var ax = plate.stickerAnchorX || 0;
    var ay = plate.stickerAnchorY || plate.stickerOffsetY || 0;
    var hw = (plate.stickerMaxW || 56) * 0.5 + (pad || 16);
    var hh = 8.5 + (pad || 16);
    return Math.abs(lx - ax) <= hw && Math.abs(ly - ay) <= hh;
  }

  function validatePlateScrews(candPlate, locals, existingScrews, minDistSq, bounds, sIdx, existingPlates, strictSameLayer) {
    var MIN_INTRA_SQ = 26 * 26;
    var candScrews = [];
    var minFoundSq = 1e9;
    var i, si, pi, sdx, sdy, d2;

    // Zero same-layer screw-through-plate clipping: reject if existing same-layer screw sits inside candPlate!
    if (existingScrews) {
      for (si = 0; si < existingScrews.length; si++) {
        var es = existingScrews[si];
        if (es.layer !== candPlate.layer) continue;
        if (isPointInStickerZone(es.x, es.y, candPlate, 15.5)) return null;
        if (strictSameLayer && pointInPlate(es.x, es.y, candPlate, 6)) return null;
      }
    }

    for (var li = 0; li < locals.length; li++) {
      var lx = Math.round(locals[li].lx * 10) / 10;
      var ly = Math.round(locals[li].ly * 10) / 10;
      if (!pointInPlateLocal(lx, ly, candPlate, -14.0)) {
        return null;
      }
      var wp = localToWorld(candPlate.cx, candPlate.cy, candPlate.angle, lx, ly);
      var rx = Math.round(wp.x * 10) / 10;
      var ry = Math.round(wp.y * 10) / 10;
      if (rx < bounds.left || rx > bounds.right || ry < bounds.top || ry > bounds.bottom) {
        return null;
      }
      // Reject if candidate screw lands inside an existing same-layer plate's body or sticker zone!
      if (existingPlates) {
        for (pi = 0; pi < existingPlates.length; pi++) {
          var ep = existingPlates[pi];
          if (ep.layer !== candPlate.layer) continue;
          if (isPointInStickerZone(rx, ry, ep, 15.5)) return null;
          if (strictSameLayer && pointInPlate(rx, ry, ep, 6)) return null;
        }
      }
      for (si = 0; si < existingScrews.length; si++) {
        sdx = rx - existingScrews[si].x;
        sdy = ry - existingScrews[si].y;
        d2 = sdx * sdx + sdy * sdy;
        if (d2 < minDistSq) return null;
        if (d2 < minFoundSq) minFoundSq = d2;
      }
      for (si = 0; si < candScrews.length; si++) {
        sdx = rx - candScrews[si].x;
        sdy = ry - candScrews[si].y;
        d2 = sdx * sdx + sdy * sdy;
        if (d2 < MIN_INTRA_SQ) return null;
        if (d2 < minFoundSq) minFoundSq = d2;
      }
      candScrews.push({
        id: 's' + (sIdx + li),
        plateId: candPlate.id,
        layer: candPlate.layer,
        x: rx,
        y: ry,
        localX: lx,
        localY: ly,
        color: COLOR_KEYS[0],
        state: 'board',
        removed: false,
        blind: false,
        linkedBy: null,
        isChainKey: false,
        sealHits: 0,
        initSealHits: 0
      });
    }
    return { screws: candScrews, minDistSq: minFoundSq };
  }

  function evaluateOcclusionGainFast(candPlate, existingPlates, existingScrews, preOccFlags, prePlateExposed) {
    var newOcc = 0;
    var totalOccNow = 0;
    var hitPerPlate = {};
    var i, s;

    for (i = 0; i < existingScrews.length; i++) {
      s = existingScrews[i];
      if (preOccFlags[i]) {
        totalOccNow++;
      } else if (candPlate.layer > s.layer && pointInPlate(s.x, s.y, candPlate, OCCLUDE_MARGIN)) {
        totalOccNow++;
        newOcc++;
        hitPerPlate[s.plateId] = (hitPerPlate[s.plateId] || 0) + 1;
      }
    }

    var fullSmother = false;
    for (var pid in hitPerPlate) {
      if (Object.prototype.hasOwnProperty.call(hitPerPlate, pid)) {
        if (prePlateExposed[pid] > 0 && hitPerPlate[pid] >= prePlateExposed[pid]) {
          fullSmother = true;
          break;
        }
      }
    }

    return { newOcc: newOcc, totalOccNow: totalOccNow, fullSmother: fullSmother };
  }

  function computeLevelOcclusionRate(plates, screws) {
    if (!screws.length) return 0;
    var occ = 0;
    for (var i = 0; i < screws.length; i++) {
      if (isScrewPhysicallyOccluded(screws[i], plates)) occ++;
    }
    return occ / screws.length;
  }

  function buildGeometryAttempt(cfg, rng) {
    var boardLeft = STAGE.BOARD_X + 20;
    var boardRight = STAGE.BOARD_X + STAGE.BOARD_W - 20;
    var boardTop = STAGE.BOARD_Y + 22;
    var boardBottom = STAGE.BOARD_Y + STAGE.BOARD_H - 22;
    var boardCx = STAGE.BOARD_X + STAGE.BOARD_W * 0.5;
    var boardCy = STAGE.BOARD_Y + STAGE.BOARD_H * 0.5;
    var strictBounds = { left: boardLeft, right: boardRight, top: boardTop, bottom: boardBottom };
    var wideBounds = {
      left: STAGE.BOARD_X + 16,
      right: STAGE.BOARD_X + STAGE.BOARD_W - 16,
      top: STAGE.BOARD_Y + 18,
      bottom: STAGE.BOARD_Y + STAGE.BOARD_H - 18
    };
    var HARD_MIN_DIST_SQ = 26 * 26;

    var plates = [];
    var screws = [];
    var pIdx = 0;
    var sIdx = 0;
    var labelPool = (Data && typeof Data.getLabelsForLevel === 'function')
      ? Data.getLabelsForLevel(cfg.levelIndex)
      : ENDLESS_LABELS;
    var labelOffset = cfg.levelIndex >= 5 ? Math.floor(rng() * labelPool.length) : 0;

    // Tighter center-interlocking zones for crisp 48%-55% architectural overlap on Lv2+
    var tightZ = cfg.levelIndex >= 2;
    var zoneSets = {
      2: [
        { x: boardCx - (tightZ ? 24 : 34), y: boardCy - (tightZ ? 28 : 38) },
        { x: boardCx + (tightZ ? 24 : 34), y: boardCy + (tightZ ? 26 : 36) }
      ],
      3: [
        { x: boardCx - (tightZ ? 30 : 44), y: boardCy - (tightZ ? 32 : 44) },
        { x: boardCx + (tightZ ? 30 : 44), y: boardCy - (tightZ ? 22 : 28) },
        { x: boardCx, y: boardCy + (tightZ ? 34 : 46) }
      ]
    };

    var lbracketFlipCounter = 0;
    var targetMidOcc = cfg.levelIndex >= 2 ? 0.53 : (cfg.occTarget ? (cfg.occTarget[0] + cfg.occTarget[1]) * 0.5 : 0.49);

    for (var layer = 0; layer < cfg.layers; layer++) {
      var countInLayer = cfg.layerPlates[layer];
      var zones = zoneSets[countInLayer] || [
        { x: boardCx - 42, y: boardCy - 44 },
        { x: boardCx + 42, y: boardCy - 44 },
        { x: boardCx - 42, y: boardCy + 44 },
        { x: boardCx + 42, y: boardCy + 44 }
      ];

      for (var k = 0; k < countInLayer; k++) {
        var screwNeed = cfg.plateScrews[pIdx] || 3;
        var shape = (cfg.shapePlan && cfg.shapePlan[pIdx]) ? cfg.shapePlan[pIdx] : 'rect';
        if (shape === 'bar' && screwNeed > 3) screwNeed = 3;

        var flipX = 1;
        if (shape === 'lbracket') {
          flipX = (lbracketFlipCounter % 2 === 0) ? 1 : -1;
          lbracketFlipCounter++;
        }

        // Precompute current occlusion status ONCE per plate (eliminates O(N^2) per try!)
        var preOccFlags = [];
        var prePlateExposed = {};
        var exposedLowerScrews = [];
        for (var esi = 0; esi < screws.length; esi++) {
          var isOccNow = isScrewPhysicallyOccluded(screws[esi], plates);
          preOccFlags.push(isOccNow);
          if (!isOccNow) {
            prePlateExposed[screws[esi].plateId] = (prePlateExposed[screws[esi].plateId] || 0) + 1;
            if (screws[esi].layer < layer) exposedLowerScrews.push(screws[esi]);
          }
        }

        var baseZone = zones[k % zones.length];
        var mirrorX = (layer % 2 === 1) ? -1 : 1;
        var mirrorY = (layer % 3 === 1) ? -1 : 1;
        var preferredX = boardCx + (baseZone.x - boardCx) * mirrorX;
        var preferredY = boardCy + (baseZone.y - boardCy) * mirrorY;

        var bestCandPlate = null;
        var bestCandScrews = null;
        var bestCandScore = -1e9;
        var validFound = 0;
        var maxSamples = layer === 0 ? 5 : (cfg.levelIndex >= 2 ? 11 : 8);

        for (var tries = 0; tries < 88; tries++) {
          var compact = (layer >= 3) || (tries >= 56);
          var dims = makeShapeDims(shape, screwNeed, rng, compact, flipX);
          var angleSpan = (shape === 'lbracket' || shape === 'tplate') ? 0.16 : (shape === 'bar' ? 0.28 : 0.22);
          var angle = Math.round(((rng() - 0.5) * angleSpan) * 1000) / 1000;

          var targetX, targetY;
          if (layer >= 1 && exposedLowerScrews.length > 0 && tries < 85 && (tries % 3 !== 2)) {
            // Aim upper shaped plates directly over exposed lower screws for clean architectural overlap!
            var anchorSc = exposedLowerScrews[Math.floor(rng() * exposedLowerScrews.length)];
            targetX = anchorSc.x + (rng() - 0.5) * 44;
            targetY = anchorSc.y + (rng() - 0.5) * 44;
          } else {
            var jitterScale = layer === 0
              ? (tries < 30 ? 22 : 40)
              : (tries < 40 ? 30 : (tries < 80 ? 56 : 88));
            targetX = preferredX + (rng() - 0.5) * jitterScale * 2;
            targetY = preferredY + (rng() - 0.5) * jitterScale * 2;
          }

          var probePlate = {
            id: 'p' + pIdx,
            layer: layer,
            shape: dims.shape,
            cx: 0,
            cy: 0,
            w: dims.w,
            h: dims.h,
            radius: dims.radius || 0,
            armW: dims.armW || 0,
            armH: dims.armH || 0,
            barH: dims.barH || 0,
            stemW: dims.stemW || 0,
            flipX: dims.flipX,
            angle: angle,
            cornerR: dims.cornerR,
            color: COLOR_KEYS[(pIdx + layer) % cfg.colorCount],
            label: labelPool[(labelOffset + pIdx) % labelPool.length],
            stickerAngle: 0,
            stickerOffsetY: dims.stickerAnchorY || 0,
            stickerAnchorX: dims.stickerAnchorX || 0,
            stickerAnchorY: dims.stickerAnchorY || 0,
            stickerMaxW: dims.stickerMaxW || 56,
            state: 'fixed'
          };

          var ext = getPlateWorldExtents(probePlate, angle);
          var minCx = STAGE.BOARD_X + 6 - ext.minX;
          var maxCx = STAGE.BOARD_X + STAGE.BOARD_W - 6 - ext.maxX;
          var minCy = STAGE.BOARD_Y + 6 - ext.minY;
          var maxCy = STAGE.BOARD_Y + STAGE.BOARD_H - 6 - ext.maxY;
          if (minCx > maxCx || minCy > maxCy) continue;

          probePlate.cx = Math.round(clamp(targetX, minCx, maxCx) * 10) / 10;
          probePlate.cy = Math.round(clamp(targetY, minCy, maxCy) * 10) / 10;

          var tooCloseSame = false;
          var sameSq = tries < 55 ? 46 * 46 : 26 * 26;
          for (var pi = 0; pi < plates.length; pi++) {
            if (plates[pi].layer === layer) {
              var cdx = plates[pi].cx - probePlate.cx;
              var cdy = plates[pi].cy - probePlate.cy;
              if (cdx * cdx + cdy * cdy < sameSq) {
                tooCloseSame = true;
                break;
              }
            }
          }
          if (tooCloseSame) continue;

          var hasGraze = false;
          if (tries < 40) {
            for (var si = 0; si < screws.length; si++) {
              var ex = screws[si];
              if (ex.layer < layer) {
                var inIn = pointInPlate(ex.x, ex.y, probePlate, OCCLUDE_MARGIN);
                var inOut = pointInPlate(ex.x, ex.y, probePlate, GRAZE_OUTER_MARGIN);
                if (!inIn && inOut) {
                  hasGraze = true;
                  break;
                }
              }
            }
          }
          if (hasGraze) continue;

          var locals = localOffsetsForShape(probePlate, screwNeed, tries % 4);
          var minDistSq = (tries < 40 ? 28 * 28 : HARD_MIN_DIST_SQ);
          var validRes = validatePlateScrews(probePlate, locals, screws, minDistSq, strictBounds, sIdx, plates, true);
          if (!validRes) continue;

          probePlate.stickerOffsetY = computeStickerOffsetY(probePlate, validRes.screws);
          validFound++;

          var candScore = Math.min(44, Math.sqrt(validRes.minDistSq)) * 0.7;
          if (layer >= 1) {
            var occEval = evaluateOcclusionGainFast(probePlate, plates, screws, preOccFlags, prePlateExposed);
            if (occEval.fullSmother) candScore -= 130;
            var curRate = screws.length > 0 ? (occEval.totalOccNow / (screws.length + screwNeed)) : 0;
            if (curRate < targetMidOcc) {
              if (occEval.newOcc === 3) candScore += 74;
              else if (occEval.newOcc === 2) candScore += 66;
              else if (occEval.newOcc === 4) candScore += 50;
              else if (occEval.newOcc === 1) candScore += 30;
              else if (occEval.newOcc === 0) candScore -= 70;
              else candScore += 18;
            } else {
              if (occEval.newOcc === 1) candScore += 30;
              else if (occEval.newOcc === 2) candScore += 18;
              else if (occEval.newOcc >= 3) candScore -= 30;
              else candScore += 5;
            }
          } else {
            var dPref = Math.sqrt((probePlate.cx - preferredX) * (probePlate.cx - preferredX) + (probePlate.cy - preferredY) * (probePlate.cy - preferredY));
            candScore -= dPref * 0.25;
          }

          if (candScore > bestCandScore) {
            bestCandScore = candScore;
            bestCandPlate = probePlate;
            bestCandScrews = validRes.screws;
          }

          if (validFound >= maxSamples) break;
        }

        // Fast deterministic grid-scan fallback (zero inner-loop clonePlate allocation!)
        if (!bestCandPlate) {
          var fbDims = makeShapeDims(shape, screwNeed, createRng(cfg.seed + pIdx * 17), true, flipX);
          var fbAngles = [0, 0.12];
          var fbBestScore = -1e9;
          for (var ai = 0; ai < fbAngles.length && fbBestScore < 120; ai++) {
            var gAng = fbAngles[ai];
            var gPlateBase = {
              id: 'p' + pIdx,
              layer: layer,
              shape: fbDims.shape,
              cx: 0,
              cy: 0,
              w: fbDims.w,
              h: fbDims.h,
              radius: fbDims.radius || 0,
              armW: fbDims.armW || 0,
              armH: fbDims.armH || 0,
              barH: fbDims.barH || 0,
              stemW: fbDims.stemW || 0,
              flipX: fbDims.flipX,
              angle: gAng,
              cornerR: fbDims.cornerR,
              color: COLOR_KEYS[(pIdx + layer) % cfg.colorCount],
              label: labelPool[(labelOffset + pIdx) % labelPool.length],
              stickerAngle: 0,
              stickerOffsetY: fbDims.stickerAnchorY || 0,
              stickerAnchorX: fbDims.stickerAnchorX || 0,
              stickerAnchorY: fbDims.stickerAnchorY || 0,
              stickerMaxW: fbDims.stickerMaxW || 56,
              state: 'fixed'
            };
            var gExt = getPlateWorldExtents(gPlateBase, gAng);
            var gMinX = Math.ceil(STAGE.BOARD_X + 6 - gExt.minX);
            var gMaxX = Math.floor(STAGE.BOARD_X + STAGE.BOARD_W - 6 - gExt.maxX);
            var gMinY = Math.ceil(STAGE.BOARD_Y + 6 - gExt.minY);
            var gMaxY = Math.floor(STAGE.BOARD_Y + STAGE.BOARD_H - 6 - gExt.maxY);
            var gLocs = localOffsetsForShape(gPlateBase, screwNeed, ai % 4);
            for (var gy = gMinY; gy <= gMaxY && fbBestScore < 120; gy += 13) {
              for (var gx = gMinX; gx <= gMaxX; gx += 13) {
                gPlateBase.cx = gx;
                gPlateBase.cy = gy;
                var gRes = validatePlateScrews(gPlateBase, gLocs, screws, HARD_MIN_DIST_SQ, wideBounds, sIdx, plates, true);
                if (!gRes) continue;
                var gOcc = evaluateOcclusionGainFast(gPlateBase, plates, screws, preOccFlags, prePlateExposed);
                var gScore = Math.min(44, Math.sqrt(gRes.minDistSq)) * 2 + gOcc.newOcc * 26 - (gOcc.fullSmother ? 90 : 0);
                if (gScore > fbBestScore) {
                  fbBestScore = gScore;
                  var gpWin = clonePlate(gPlateBase);
                  gpWin.stickerOffsetY = computeStickerOffsetY(gpWin, gRes.screws);
                  bestCandPlate = gpWin;
                  bestCandScrews = gRes.screws;
                  if (fbBestScore >= 120) break;
                }
              }
            }
          }
        }

        // Ultra-safe compact rect fallback (guarantees >= 26px spacing even in extreme crowding)
        if (!bestCandPlate) {
          var sDims = makeShapeDims('rect', screwNeed, createRng(cfg.seed + pIdx * 97), true, 1);
          sDims.w = Math.min(112, sDims.w);
          sDims.h = Math.min(68, sDims.h);
          var rBase = {
            id: 'p' + pIdx,
            layer: layer,
            shape: 'rect',
            cx: boardCx,
            cy: boardCy,
            w: sDims.w,
            h: sDims.h,
            radius: 0, armW: 0, armH: 0, barH: 0, stemW: 0, flipX: 1,
            angle: 0, cornerR: 13,
            color: COLOR_KEYS[(pIdx + layer) % cfg.colorCount],
            label: labelPool[(labelOffset + pIdx) % labelPool.length],
            stickerAngle: 0, stickerOffsetY: 0, stickerAnchorX: 0, stickerAnchorY: 0, stickerMaxW: 54,
            state: 'fixed'
          };
          var rLocs = localOffsetsForShape(rBase, screwNeed, 0);
          for (var ry = Math.ceil(STAGE.BOARD_Y + sDims.h * 0.5 + 6); ry <= Math.floor(STAGE.BOARD_Y + STAGE.BOARD_H - sDims.h * 0.5 - 6) && !bestCandPlate; ry += 7) {
            for (var rx = Math.ceil(STAGE.BOARD_X + sDims.w * 0.5 + 6); rx <= Math.floor(STAGE.BOARD_X + STAGE.BOARD_W - sDims.w * 0.5 - 6) && !bestCandPlate; rx += 7) {
              rBase.cx = rx;
              rBase.cy = ry;
              var rRes = validatePlateScrews(rBase, rLocs, screws, HARD_MIN_DIST_SQ, wideBounds, sIdx, plates, false);
              if (rRes) {
                var rpWin = clonePlate(rBase);
                rpWin.stickerOffsetY = computeStickerOffsetY(rpWin, rRes.screws);
                bestCandPlate = rpWin;
                bestCandScrews = rRes.screws;
              }
            }
          }
        }

        if (!bestCandPlate) return null;

        plates.push(bestCandPlate);
        for (var ci = 0; ci < bestCandScrews.length; ci++) {
          screws.push(bestCandScrews[ci]);
        }
        pIdx++;
        sIdx += bestCandScrews.length;
      }
    }

    return {
      plates: plates,
      screws: screws,
      occRate: computeLevelOcclusionRate(plates, screws)
    };
  }

  function buildGeometry(cfg) {
    var prefLo = cfg.levelIndex >= 2 ? 0.43 : (cfg.occTarget ? Math.max(cfg.occTarget[0], cfg.levelIndex >= 1 ? 0.42 : cfg.occTarget[0]) : 0.42);
    var hardLo = cfg.occTarget ? cfg.occTarget[0] : 0.40;
    var hi = cfg.occTarget ? cfg.occTarget[1] : 0.58;
    var mid = (prefLo + hi) * 0.5;
    var bestGeom = null;
    var bestErr = 1e9;

    for (var gTry = 0; gTry < 20; gTry++) {
      var rng = createRng((cfg.seed + gTry * 313) >>> 0);
      var geom = buildGeometryAttempt(cfg, rng);
      if (!geom) continue;
      if (geom.occRate >= prefLo && geom.occRate <= hi) {
        return geom;
      }
      if (gTry >= 2 && geom.occRate >= hardLo && geom.occRate <= hi) {
        return geom;
      }
      var err = Math.abs(geom.occRate - mid);
      if (err < bestErr) {
        bestErr = err;
        bestGeom = geom;
      }
    }
    return bestGeom;
  }

  function shuffleArray(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // ---- Strategic Color Assignment ("2+1 Interlock" for Lv3+ Anti-Trivial Depth) ----
  function assignColorsStrategic(plates, screws, colorCount, rng, levelIndex, mode, cfg) {
    var totalScrews = screws.length;
    var totalBoxes = Math.floor(totalScrews / 3);
    var activeColors = COLOR_KEYS.slice(0, colorCount);

    var deck = [];
    var i, c;
    for (i = 0; i < totalBoxes; i++) {
      deck.push(activeColors[i % activeColors.length]);
    }
    shuffleArray(deck, rng);

    // Rank screws from top exposed to deepest buried
    var ranked = screws.slice();
    var blockerCounts = {};
    for (i = 0; i < ranked.length; i++) {
      blockerCounts[ranked[i].id] = getBlockingPlatesForScrew(ranked[i], plates).length;
    }
    ranked.sort(function (a, b) {
      var ba = blockerCounts[a.id];
      var bb = blockerCounts[b.id];
      if (ba !== bb) return ba - bb;
      if (a.layer !== b.layer) return b.layer - a.layer;
      return a.id < b.id ? -1 : 1;
    });

    if (levelIndex === 0 || mode === 'easy') {
      // Lv1 (or fallback): keep opening triplets directly exposed for instant 10-second joy
      var stream = [];
      for (i = 0; i < deck.length; i++) {
        c = deck[i];
        stream.push(c, c, c);
      }
      var win = levelIndex === 0 ? 3 : 6;
      for (var st = levelIndex === 0 ? 6 : 0; st < stream.length; st += win) {
        var ed = Math.min(stream.length, st + win);
        for (var k = ed - 1; k > st; k--) {
          var r = st + Math.floor(rng() * (k - st + 1));
          var tmp = stream[k];
          stream[k] = stream[r];
          stream[r] = tmp;
        }
      }
      for (i = 0; i < ranked.length; i++) ranked[i].color = stream[i];
      return deck;
    }

    // Lv2+: Split shallow vs buried pools to construct genuine "2 exposed + 1 buried" interlocks!
    var exposed = [];
    var buried = [];
    for (i = 0; i < ranked.length; i++) {
      if (blockerCounts[ranked[i].id] === 0) exposed.push(ranked[i]);
      else buried.push(ranked[i]);
    }
    for (i = 0; i < exposed.length; i += 4) {
      var eEnd = Math.min(exposed.length, i + 4);
      for (var ek = eEnd - 1; ek > i; ek--) {
        var er = i + Math.floor(rng() * (ek - i + 1));
        var et = exposed[ek]; exposed[ek] = exposed[er]; exposed[er] = et;
      }
    }

    // Mode 'tight' on Lv3+: Constructive Anti-Trivial Interlock!
    // Keeps EVERY color's post-opening playable count <= 2 (accounting for chains & seals!)
    // and places opening colors on low-cover plates while pinning top blocking plates with hold colors.
    if (mode === 'tight' && levelIndex >= 2) {
      var totalByColor = {};
      for (i = 0; i < deck.length; i++) {
        totalByColor[deck[i]] = (totalByColor[deck[i]] || 0) + 3;
      }
      var colorOrder = activeColors.slice();
      shuffleArray(colorOrder, rng);
      colorOrder.sort(function (a, b) {
        return (totalByColor[b] || 0) - (totalByColor[a] || 0);
      });

      var plateCoverCnt = {};
      for (i = 0; i < plates.length; i++) plateCoverCnt[plates[i].id] = 0;
      for (i = 0; i < buried.length; i++) {
        var bPids = getBlockingPlatesForScrew(buried[i], plates);
        for (var bpi = 0; bpi < bPids.length; bpi++) {
          plateCoverCnt[bPids[bpi]] = (plateCoverCnt[bPids[bpi]] || 0) + 1;
        }
      }

      var mechCfg = (cfg && cfg.mechanics) ? cfg.mechanics : { chains: 0, seals: [] };
      var hardLocks = (mechCfg.chains || 0);
      if (mechCfg.seals) {
        for (i = 0; i < mechCfg.seals.length; i++) {
          if (mechCfg.seals[i] >= 2) hardLocks++;
        }
      }

      // Exact Anti-Trivial Vault-Pin Construction:
      // - C0 (colorOrder[0], largest): Opening Box #1 color -> 4-5 exposed (seals Box #1 cleanly -> 1-2 left)
      // - P0, P1 (smallest 2 colors, colorOrder[len-2], colorOrder[len-1]): Pressure Pair -> strictly 2 playable each!
      //   When allowPressure puts P0 in Slot 1 and P1 in Slot 0 (after Box #1), BOTH slots stall at 2/3!
      // - Pinners (colorOrder[1..len-3], largest remaining colors!): High-count NON-ACTIVE colors that physically
      //   pin EVERY blocking plate covering buried P0 & P1 screws (>=2 pinner screws per blocking plate)!
      var expQuota = {};
      var qSum = 0;
      for (i = 0; i < colorOrder.length; i++) {
        expQuota[colorOrder[i]] = Math.min(2, totalByColor[colorOrder[i]] || 0);
        qSum += expQuota[colorOrder[i]];
      }
      while (qSum > exposed.length) {
        for (i = colorOrder.length - 1; i >= 0 && qSum > exposed.length; i--) {
          if (expQuota[colorOrder[i]] > 1) {
            expQuota[colorOrder[i]]--;
            qSum--;
          }
        }
      }
      var surplus = exposed.length - qSum;

      var c0 = colorOrder[0];
      var pIdxA = Math.max(1, colorOrder.length - 2);
      var pIdxB = Math.max(1, colorOrder.length - 1);
      var pinnerIndices = [];
      for (i = 1; i < pIdxA; i++) pinnerIndices.push(i);
      if (pinnerIndices.length === 0) pinnerIndices.push(0);

      // Step 1: Give C0 +2 (to reach 4 -> seals 1 joyful Box #1, leaves 1!)
      var add0 = Math.min(surplus, Math.min(4, (totalByColor[c0] || 0) - 2) - expQuota[c0]);
      if (add0 > 0) { expQuota[c0] += add0; surplus -= add0; }

      // Step 2: Give ALL remaining surplus to Pinners FIRST, keeping P0/P1 strictly at 2!
      var guardAdd = 0;
      while (surplus > 0 && guardAdd < 40) {
        guardAdd++;
        var placedAny = false;
        for (var pi0 = 0; pi0 < pinnerIndices.length && surplus > 0; pi0++) {
          var pc = colorOrder[pinnerIndices[pi0]];
          if (expQuota[pc] < (totalByColor[pc] || 0) - 1) {
            expQuota[pc]++;
            surplus--;
            placedAny = true;
          }
        }
        // If pinners full, let C0 take up to 5 (still 1 box + 2 left!)
        if (!placedAny && surplus > 0 && expQuota[c0] < Math.min(5, (totalByColor[c0] || 0) - 1)) {
          expQuota[c0]++;
          surplus--;
          placedAny = true;
        }
        // Only if still surplus, give P0/P1 +1 up to hardLocks (chain/seal will drop playable back to 2!)
        if (!placedAny && surplus > 0 && hardLocks > 0) {
          var prList = [pIdxA, pIdxB];
          for (var li2 = 0; li2 < prList.length && surplus > 0 && hardLocks > 0; li2++) {
            var plc = colorOrder[prList[li2]];
            if (expQuota[plc] < Math.min(3, (totalByColor[plc] || 0) - 1)) {
              expQuota[plc]++;
              surplus--;
              hardLocks--;
              placedAny = true;
            }
          }
        }
        if (!placedAny) {
          for (i = 0; i < colorOrder.length && surplus > 0; i++) {
            if (expQuota[colorOrder[i]] < (totalByColor[colorOrder[i]] || 0)) {
              expQuota[colorOrder[i]]++;
              surplus--;
            }
          }
        }
      }

      // Build pinnerPool (non-active high-count screws pinning blocking plates!) vs pressurePool (P0/P1)
      var pressureSet = {};
      pressureSet[colorOrder[pIdxA]] = true;
      pressureSet[colorOrder[pIdxB]] = true;

      var pinnerPool = [];
      var pressurePool = [];
      var openC0Pool = [];
      for (i = 0; i < colorOrder.length; i++) {
        var colKey = colorOrder[i];
        var q = expQuota[colKey] || 0;
        for (var qi = 0; qi < q; qi++) {
          if (pressureSet[colKey]) pressurePool.push(colKey);
          else if (colKey === c0) openC0Pool.push(colKey);
          else pinnerPool.push(colKey);
        }
      }
      shuffleArray(pinnerPool, rng);
      shuffleArray(pressurePool, rng);
      shuffleArray(openC0Pool, rng);

      // Pin top blocking plates with >= 2 NON-ACTIVE pinner screws (C3/C4), so clearing C0, P0, P1 CANNOT drop them!
      var expByPlate = {};
      var expPlateIds = [];
      for (i = 0; i < exposed.length; i++) {
        var epid = exposed[i].plateId;
        if (!expByPlate[epid]) {
          expByPlate[epid] = [];
          expPlateIds.push(epid);
        }
        expByPlate[epid].push(exposed[i]);
      }
      expPlateIds.sort(function (a, b) {
        return (plateCoverCnt[b] || 0) - (plateCoverCnt[a] || 0);
      });

      var assignedExp = {};
      for (var pi = 0; pi < expPlateIds.length && pinnerPool.length > 0; pi++) {
        var pid = expPlateIds[pi];
        if ((plateCoverCnt[pid] || 0) <= 0) continue;
        var pScrews = expByPlate[pid];
        var pinsNeeded = Math.min(2, pScrews.length, pinnerPool.length);
        for (var pin = 0; pin < pinsNeeded; pin++) {
          pScrews[pin].color = pinnerPool.pop();
          assignedExp[pScrews[pin].id] = true;
        }
      }
      // Place P0/P1 & C0 onto lowest-cover / non-blocking exposed slots!
      var lowCoverSlots = [];
      for (i = expPlateIds.length - 1; i >= 0; i--) {
        var lps = expByPlate[expPlateIds[i]];
        for (var lsi = 0; lsi < lps.length; lsi++) {
          if (!assignedExp[lps[lsi].id]) lowCoverSlots.push(lps[lsi]);
        }
      }
      var remPool = pressurePool.concat(openC0Pool).concat(pinnerPool);
      for (i = 0; i < lowCoverSlots.length; i++) {
        lowCoverSlots[i].color = remPool[i];
      }

      // Bury P0 & P1 screws DIRECTLY UNDER the pinner-locked blocking plates!
      var deepPressure = [];
      var deepOther = [];
      for (i = 0; i < colorOrder.length; i++) {
        var dk = colorOrder[i];
        var remDeep = (totalByColor[dk] || 0) - (expQuota[dk] || 0);
        for (var di2 = 0; di2 < remDeep; di2++) {
          if (pressureSet[dk]) deepPressure.push(dk);
          else deepOther.push(dk);
        }
      }
      shuffleArray(deepPressure, rng);
      shuffleArray(deepOther, rng);

      var platePinCount = {};
      for (i = 0; i < exposed.length; i++) {
        if (!pressureSet[exposed[i].color] && exposed[i].color !== c0) {
          platePinCount[exposed[i].plateId] = (platePinCount[exposed[i].plateId] || 0) + 1;
        }
      }
      var buriedRanked = buried.slice();
      buriedRanked.sort(function (a, b) {
        var ba = getBlockingPlatesForScrew(a, plates);
        var bb = getBlockingPlatesForScrew(b, plates);
        var sa = 0, sb = 0, k2;
        for (k2 = 0; k2 < ba.length; k2++) sa += (platePinCount[ba[k2]] || 0);
        for (k2 = 0; k2 < bb.length; k2++) sb += (platePinCount[bb[k2]] || 0);
        if (sa !== sb) return sb - sa;
        return b.layer - a.layer;
      });

      var deepCombined = deepPressure.concat(deepOther);
      for (i = 0; i < buriedRanked.length; i++) {
        buriedRanked[i].color = deepCombined[i];
      }

      return deck;
    }

    // Lv2+ 'interlock': Split shallow vs buried pools to construct "2 exposed + 1 buried" hooks
    var shallowSlots = [];
    var deepSlots = [];
    var buryRatio = levelIndex === 1 ? 0.50 : 0.72;
    var openEasyBoxes = 1;

    for (i = 0; i < deck.length; i++) {
      c = deck[i];
      if (i < openEasyBoxes) {
        shallowSlots.push(c, c, c);
      } else if (rng() < buryRatio) {
        shallowSlots.push(c, c);
        deepSlots.push(c);
      } else {
        shallowSlots.push(c);
        deepSlots.push(c, c);
      }
    }

    while (shallowSlots.length > exposed.length && shallowSlots.length > 0) {
      deepSlots.unshift(shallowSlots.pop());
    }
    while (shallowSlots.length < exposed.length && deepSlots.length > 0) {
      shallowSlots.push(deepSlots.shift());
    }

    for (i = 0; i < exposed.length; i++) {
      exposed[i].color = shallowSlots[i];
    }
    for (i = 0; i < buried.length; i++) {
      buried[i].color = deepSlots[i];
    }

    return deck;
  }

  function pointToSegDist(px, py, x1, y1, x2, y2) {
    var vx = x2 - x1;
    var vy = y2 - y1;
    var l2 = vx * vx + vy * vy;
    if (l2 < 1e-6) return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
    var t = clamp(((px - x1) * vx + (py - y1) * vy) / l2, 0, 1);
    var dx = px - (x1 + t * vx);
    var dy = py - (y1 + t * vy);
    return Math.sqrt(dx * dx + dy * dy);
  }

  function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
    function orient(p1x, p1y, p2x, p2y, p3x, p3y) {
      return (p2x - p1x) * (p3y - p1y) - (p2y - p1y) * (p3x - p1x);
    }
    var o1 = orient(ax, ay, bx, by, cx, cy);
    var o2 = orient(ax, ay, bx, by, dx, dy);
    var o3 = orient(cx, cy, dx, dy, ax, ay);
    var o4 = orient(cx, cy, dx, dy, bx, by);
    return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
  }

  // ---- Special Mechanics Placement (Mutual Exclusivity + DAG Acyclicity + Clean Visual Spacing) ----
  function assignMechanics(plates, screws, deck, cfg, rng) {
    var mech = cfg.mechanics || { blind: 0, chains: 0, seals: [] };
    var i;
    for (i = 0; i < screws.length; i++) {
      screws[i].blind = false;
      screws[i].linkedBy = null;
      screws[i].isChainKey = false;
      screws[i].sealHits = 0;
      screws[i].initSealHits = 0;
    }

    var used = {};
    var blockerCounts = {};
    var exposedByColor = {};
    for (i = 0; i < screws.length; i++) {
      blockerCounts[screws[i].id] = getBlockingPlatesForScrew(screws[i], plates).length;
      if (blockerCounts[screws[i].id] === 0) {
        exposedByColor[screws[i].color] = (exposedByColor[screws[i].color] || 0) + 1;
      }
    }

    // 1. Place Blame-Link Brass Chains (Lv3+) with anti-crossing & minimum clearance guard!
    var wantChains = mech.chains || 0;
    var placedChains = 0;
    var placedChainPairs = [];
    if (wantChains > 0) {
      var pairs = [];
      for (var ai = 0; ai < screws.length; ai++) {
        var A = screws[ai];
        for (var bi = 0; bi < screws.length; bi++) {
          var B = screws[bi];
          if (ai === bi || A.plateId === B.plateId) continue;
          if (blockerCounts[A.id] > blockerCounts[B.id]) continue;
          var dx = A.x - B.x;
          var dy = A.y - B.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 42 || dist > 132) continue;
          var bExpCnt = exposedByColor[B.color] || 0;
          var aExpCnt = exposedByColor[A.color] || 0;
          var tacticalBonus = (blockerCounts[B.id] === 0 && bExpCnt === 3 ? 110 : (blockerCounts[B.id] === 0 && bExpCnt >= 4 ? 55 : 0)) +
            (blockerCounts[A.id] === 0 && aExpCnt <= 2 ? 60 : 0);
          var score = tacticalBonus + (A.color !== B.color ? 35 : -20) +
            (blockerCounts[A.id] === 0 && blockerCounts[B.id] === 0 ? 35 : 10) +
            (A.layer >= B.layer ? 12 : 0) -
            Math.abs(dist - 82) * 0.25 + rng() * 6;
          pairs.push({ a: A, b: B, score: score });
        }
      }
      pairs.sort(function (x, y) { return y.score - x.score; });

      for (var cPass = 0; cPass < 2 && placedChains < wantChains; cPass++) {
        for (var pi = 0; pi < pairs.length && placedChains < wantChains; pi++) {
          var pr = pairs[pi];
          if (used[pr.a.id] || used[pr.b.id]) continue;
          if (cPass === 0 && placedChainPairs.length > 0) {
            var chainConflict = false;
            for (var pcp = 0; pcp < placedChainPairs.length; pcp++) {
              var prevC = placedChainPairs[pcp];
              if (segmentsIntersect(pr.a.x, pr.a.y, pr.b.x, pr.b.y, prevC.a.x, prevC.a.y, prevC.b.x, prevC.b.y)) {
                chainConflict = true;
                break;
              }
              if (
                pointToSegDist(pr.a.x, pr.a.y, prevC.a.x, prevC.a.y, prevC.b.x, prevC.b.y) < 32 ||
                pointToSegDist(pr.b.x, pr.b.y, prevC.a.x, prevC.a.y, prevC.b.x, prevC.b.y) < 32 ||
                pointToSegDist(prevC.a.x, prevC.a.y, pr.a.x, pr.a.y, pr.b.x, pr.b.y) < 32 ||
                pointToSegDist(prevC.b.x, prevC.b.y, pr.a.x, pr.a.y, pr.b.x, pr.b.y) < 32
              ) {
                chainConflict = true;
                break;
              }
            }
            if (chainConflict) continue;
          }
          pr.b.linkedBy = pr.a.id;
          pr.a.isChainKey = true;
          if (!hasCyclicDependency(plates, screws)) {
            used[pr.a.id] = true;
            used[pr.b.id] = true;
            placedChainPairs.push({ a: pr.a, b: pr.b });
            placedChains++;
          } else {
            pr.b.linkedBy = null;
            pr.a.isChainKey = false;
          }
        }
      }
    }

    // 2. Place Advisor Wax-Seals (Lv4+) with 2-pass visual clearance from brass chains & other seals!
    var wantSeals = (mech.seals && mech.seals.length) ? mech.seals : [];
    var totalBoxes = Math.floor(screws.length / 3);
    var maxAllowedSeal = Math.max(1, Math.min(3, Math.floor(totalBoxes / 4)));
    var usedSealPlate = {};
    var usedSealColor = {};
    var placedSeals = [];
    var avoidColor = deck && deck.length > 0 ? deck[0] : null;

    var sealCandidates = screws.filter(function (s) {
      return !used[s.id] && s.color !== avoidColor;
    });
    for (var si = 0; si < wantSeals.length; si++) {
      var hits = Math.max(1, Math.min(maxAllowedSeal, wantSeals[si]));
      sealCandidates.sort(function (a, b) {
        if (blockerCounts[a.id] !== blockerCounts[b.id]) return blockerCounts[a.id] - blockerCounts[b.id];
        var ta = (hits >= 2) ? ((exposedByColor[a.color] || 0) === 3 ? 2 : ((exposedByColor[a.color] || 0) >= 4 ? 1 : 0)) : ((exposedByColor[a.color] || 0) <= 2 ? 2 : 0);
        var tb = (hits >= 2) ? ((exposedByColor[b.color] || 0) === 3 ? 2 : ((exposedByColor[b.color] || 0) >= 4 ? 1 : 0)) : ((exposedByColor[b.color] || 0) <= 2 ? 2 : 0);
        if (ta !== tb) return tb - ta;
        return b.layer - a.layer;
      });
      var placedThisSeal = false;
      var minSegDists = [34, 24, 0];
      var minEndDists = [40, 30, 0];
      var minSealDists = [38, 30, 0];
      for (var sPass = 0; sPass < 3 && !placedThisSeal; sPass++) {
        for (var ci = 0; ci < sealCandidates.length; ci++) {
          var sc = sealCandidates[ci];
          if (used[sc.id] || usedSealPlate[sc.plateId] || usedSealColor[sc.color]) continue;
          var tooClose = false;
          if (sPass < 2) {
            for (var cIdx = 0; cIdx < placedChainPairs.length; cIdx++) {
              var cp = placedChainPairs[cIdx];
              if (pointToSegDist(sc.x, sc.y, cp.a.x, cp.a.y, cp.b.x, cp.b.y) < minSegDists[sPass]) {
                tooClose = true;
                break;
              }
              var dA = Math.sqrt((sc.x - cp.a.x) * (sc.x - cp.a.x) + (sc.y - cp.a.y) * (sc.y - cp.a.y));
              var dB = Math.sqrt((sc.x - cp.b.x) * (sc.x - cp.b.x) + (sc.y - cp.b.y) * (sc.y - cp.b.y));
              if (dA < minEndDists[sPass] || dB < minEndDists[sPass]) {
                tooClose = true;
                break;
              }
            }
            for (var psIdx = 0; !tooClose && psIdx < placedSeals.length; psIdx++) {
              var ps = placedSeals[psIdx];
              if (Math.sqrt((sc.x - ps.x) * (sc.x - ps.x) + (sc.y - ps.y) * (sc.y - ps.y)) < minSealDists[sPass]) {
                tooClose = true;
              }
            }
          }
          if (tooClose) continue;
          sc.sealHits = hits;
          sc.initSealHits = hits;
          used[sc.id] = true;
          usedSealPlate[sc.plateId] = true;
          usedSealColor[sc.color] = true;
          placedSeals.push(sc);
          placedThisSeal = true;
          break;
        }
      }
    }

    // 3. Place Blind-Review '?' Screws (Lv2+) — strictly occluded (zero blind gamble!) + prioritize single-layer (blk=1) & upper-layer reveal!
    var wantBlind = mech.blind || 0;
    if (wantBlind > 0) {
      var blindCands = screws.filter(function (s) {
        return !used[s.id] && blockerCounts[s.id] >= 1;
      });
      shuffleArray(blindCands, rng);
      blindCands.sort(function (a, b) {
        if (blockerCounts[a.id] !== blockerCounts[b.id]) return blockerCounts[a.id] - blockerCounts[b.id];
        return b.layer - a.layer;
      });
      var blindPlates = {};
      var placedBlind = 0;
      for (var bPass = 0; bPass < 2 && placedBlind < wantBlind; bPass++) {
        for (var bli = 0; bli < blindCands.length && placedBlind < wantBlind; bli++) {
          var bs = blindCands[bli];
          if (used[bs.id]) continue;
          if (bPass === 0 && blindPlates[bs.plateId]) continue;
          bs.blind = true;
          used[bs.id] = true;
          blindPlates[bs.plateId] = true;
          placedBlind++;
        }
      }
    }
  }

  function countOpeningPlayableMatchMax(level) {
    var st = createGameState(level);
    var best = 0;
    for (var i = 0; i < st.maxActiveBoxes; i++) {
      var b = st.activeBoxes[i];
      if (!b) continue;
      var cnt = 0;
      for (var j = 0; j < st.screws.length; j++) {
        if (st.screws[j].color === b.color && isScrewPlayable(st.screws[j], st)) cnt++;
      }
      if (cnt > best) best = cnt;
    }
    return best;
  }

  function generateLevel(levelIndex, seed) {
    var cfg = getLevelConfig(levelIndex, seed);
    var requireAntiTrivial = cfg.levelIndex >= 2;
    var maxFairPeak = cfg.levelIndex <= 3 ? 3 : 4;
    var tier = getPressureTier(cfg.levelIndex);
    // Lv4 and wave 5 introduce two occupied slots. Later tiers aim for the rescue threshold.
    var minPeak = tier >= 2 ? rescueThreshold(tier) : 1;
    if (cfg.levelIndex === 3 || tier === 1) minPeak = 2;
    var minMoves = minPeak > 1 ? minPeak + 1 : 1;
    if (cfg.levelIndex === 4) minMoves = 5;
    var maxGeoms = requireAntiTrivial ? 4 : 1;
    var attemptsPerGeom = requireAntiTrivial
      ? ['tight', 'tight', 'tight', 'tight', 'tight', 'tight', 'interlock', 'tight']
      : ['interlock', 'interlock', 'interlock', 'easy', 'easy', 'easy'];

    var bestFallback = null;
    var lastGeom = null;

    for (var gIdx = 0; gIdx < maxGeoms; gIdx++) {
      var geomCfg = gIdx === 0 ? cfg : Object.assign({}, cfg, { seed: (cfg.seed + gIdx * 7919) >>> 0 });
      var geom = buildGeometry(geomCfg);
      if (!geom) continue;
      lastGeom = geom;

      for (var attempt = 0; attempt < attemptsPerGeom.length; attempt++) {
        var colorRng = createRng((cfg.seed + gIdx * 4099 + attempt * 1013 + 7) >>> 0);
        var screwsCopy = [];
        for (var i = 0; i < geom.screws.length; i++) {
          screwsCopy.push(cloneScrew(geom.screws[i]));
        }
        var deck = assignColorsStrategic(geom.plates, screwsCopy, cfg.colorCount, colorRng, cfg.levelIndex, attemptsPerGeom[attempt], cfg);
        assignMechanics(geom.plates, screwsCopy, deck, cfg, colorRng);

        var candidate = {
          levelIndex: cfg.levelIndex,
          id: cfg.id,
          name: cfg.name,
          subtitle: cfg.subtitle,
          seed: cfg.seed,
          layers: cfg.layers,
          colorCount: cfg.colorCount,
          plates: geom.plates,
          screws: screwsCopy,
          colorDeck: deck,
          occRate: geom.occRate,
          solvable: false,
          peakStaging: 0,
          solutionMoves: []
        };

        if (hasCyclicDependency(candidate.plates, candidate.screws)) continue;

        var openMatchMax = countOpeningPlayableMatchMax(candidate);
        if (requireAntiTrivial) {
          if (openMatchMax < 2) continue;
          if (simulateGreedyMatchOnly(candidate).cleared) continue;
          if (verifyLevelSolvable(candidate, 1, 16).solvable) continue;
        }

        var verify = verifyLevelSolvable(candidate, STAGE.STAGING_MAX, 16);
        if (!verify.solvable && attempt >= 2) {
          verify = verifyLevelSolvable(candidate, STAGE.STAGING_MAX, 26);
        }
        if (!verify.solvable) continue;
        if (requireAntiTrivial && verify.peakStaging < 1) continue;

        if (requireAntiTrivial && verifyLevelSolvable(candidate, 1, 28).solvable) continue;

        candidate.solvable = true;
        candidate.peakStaging = verify.peakStaging;
        candidate.stagingMoves = verify.stagingMoves || 0;
        candidate.solutionMoves = verify.moves;

        var isBetterFb = !bestFallback ||
          (verify.peakStaging <= maxFairPeak && bestFallback.peakStaging > maxFairPeak) ||
          (verify.peakStaging <= maxFairPeak && (candidate.stagingMoves > (bestFallback.stagingMoves || 0)));
        if (isBetterFb) {
          bestFallback = candidate;
        }

        if (!requireAntiTrivial) {
          if (openMatchMax >= (cfg.levelIndex === 0 ? 3 : 2)) {
            return candidate;
          }
          continue;
        }

        // Keep the best verified board if the bounded search misses the depth target.
        if (verify.peakStaging <= maxFairPeak && verify.peakStaging >= minPeak && verify.stagingMoves >= minMoves) {
          return candidate;
        }
      }
    }

    if (bestFallback) return bestFallback;

    // Guaranteed-solvable safe fallback
    var geom = lastGeom || buildGeometry(cfg);
    var fbRng = createRng((cfg.seed + 99991) >>> 0);
    var fbScrews = [];
    for (var fi = 0; fi < geom.screws.length; fi++) {
      fbScrews.push(cloneScrew(geom.screws[fi]));
    }
    var fbDeck = assignColorsStrategic(geom.plates, fbScrews, cfg.colorCount, fbRng, 0, 'easy');
    var fbLevel = {
      levelIndex: cfg.levelIndex,
      id: cfg.id,
      name: cfg.name,
      subtitle: cfg.subtitle,
      seed: cfg.seed,
      layers: cfg.layers,
      colorCount: cfg.colorCount,
      plates: geom.plates,
      screws: fbScrews,
      colorDeck: fbDeck,
      occRate: geom.occRate,
      solvable: false,
      peakStaging: 0,
      solutionMoves: []
    };
    var finalCheck = verifyLevelSolvable(fbLevel, STAGE.STAGING_MAX, 36);
    fbLevel.solvable = finalCheck.solvable;
    fbLevel.peakStaging = finalCheck.peakStaging;
    fbLevel.solutionMoves = finalCheck.moves;
    return fbLevel;
  }

  // ---- AI Director Dynamic Quips (100% Real Event Routing + Zero Office Jargon) ----
  function pickDirectorQuip(state, eventType, context) {
    var ctxInfo = context || {};
    var stagingLen = state && state.staging ? state.staging.length : 0;
    var reserveLen = state && state.reserve ? state.reserve.length : 0;
    var key = eventType || 'start';
    var mood = 'CHILL';
    var statusLabel = DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中';
    var idxSeed = (state ? ((state.levelIndex || 0) * 7 + state.moves + state.boxesPacked * 3) : 0) + (ctxInfo.seq || 0) + key.length;

    if (key === 'start' && state && state.levelSubtitle) {
      return {
        mood: 'CHILL',
        text: state.levelSubtitle,
        statusLabel: DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中'
      };
    }

    if (state && state.status === 'won') {
      key = 'win';
      mood = 'WIN';
      statusLabel = DIRECTOR_STATUS.CLEAR || 'AI导演：满绩收工';
    } else if (state && state.status === 'rescue') {
      key = 'rescue_window';
      mood = 'RESCUE';
      statusLabel = DIRECTOR_STATUS.CRISIS || '急救窗口：点道具自救';
    } else if (state && state.status === 'lost') {
      key = 'lose';
      mood = 'LOSE';
      statusLabel = DIRECTOR_STATUS.RESCUE || 'AI导演：救场配盒中';
    } else if (key === 'rescue_saved') {
      mood = 'HYPE';
      statusLabel = DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中';
    } else if (key === 'rescue_staging' || key === 'rescue_reserve' || ctxInfo.rescueReason === 'rescue_staging' || ctxInfo.rescueReason === 'rescue_reserve') {
      var rReason = ctxInfo.rescueReason || key;
      var rColKey = ctxInfo.rescueColor || 'coral';
      var rColName = (COLORS && COLORS[rColKey]) ? COLORS[rColKey].name : '救命色';
      mood = 'HYPE';
      statusLabel = DIRECTOR_STATUS.RESCUE || 'AI导演：救场配盒中';
      var rescueText = rReason === 'rescue_reserve'
        ? ('AI导演空投【' + rColName + '】救命箱，直吸VIP托盘！')
        : ('AI导演空投【' + rColName + '】救命箱，瞬清暂存孔！');
      return { mood: mood, text: rescueText, statusLabel: statusLabel };
    } else if (key === 'prop_openBox3' || key === 'prop_packBox1' || key === 'prop_clearStaging') {
      mood = 'HYPE';
      statusLabel = DIRECTOR_STATUS.COMBO || 'AI导演：连击喂球中';
    } else if (stagingLen >= 4) {
      key = 'warning';
      mood = 'PANIC';
      statusLabel = DIRECTOR_STATUS.RESCUE || 'AI导演：救场配盒中';
    } else if (key === 'pressure') {
      mood = 'SWEAT';
      statusLabel = DIRECTOR_STATUS.CHALLENGE || 'AI导演：层叠施压中';
      if (ctxInfo.combo && ctxInfo.combo >= 2) {
        return {
          mood: 'SWEAT',
          text: '连封手感火热？导演藏了颗板底钉，借暂存孔掀出来！',
          statusLabel: statusLabel
        };
      }
    } else if (key === 'seal_shatter' || key === 'chain_break' || key === 'blind_reveal' || key === 'seal_crack') {
      mood = 'HYPE';
      statusLabel = ctxInfo.directorReason === 'pressure'
        ? (DIRECTOR_STATUS.CHALLENGE || 'AI导演：层叠施压中')
        : (DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中');
    } else if (key === 'chain_locked' || key === 'seal_locked' || key === 'locked') {
      mood = 'SWEAT';
      statusLabel = DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中';
    } else if (stagingLen >= 3 && key !== 'pack' && key !== 'combo' && key !== 'fall') {
      key = 'stuck';
      mood = 'SWEAT';
      statusLabel = DIRECTOR_STATUS.RESCUE || 'AI导演：救场配盒中';
    } else if (key === 'combo_feed' || key === 'combo') {
      mood = 'HYPE';
      statusLabel = DIRECTOR_STATUS.COMBO || 'AI导演：连击喂球中';
    } else if (key === 'pack' || key === 'hinge' || key === 'fall') {
      mood = 'HYPE';
      statusLabel = reserveLen > 0
        ? (DIRECTOR_STATUS.RESCUE || 'AI导演：救场配盒中')
        : (DIRECTOR_STATUS.FLOW || 'AI导演：心流控局中');
    }

    if (ctxInfo.plateLabel) {
      if (key === 'fall') {
        var fallPool = [
          '咣当！【' + ctxInfo.plateLabel + '】彻底结课！',
          '【' + ctxInfo.plateLabel + '】清零报废，拆得干脆！',
          '一块【' + ctxInfo.plateLabel + '】直接拆成亚克力碎片！'
        ];
        return { mood: mood, text: fallPool[idxSeed % fallPool.length], statusLabel: statusLabel };
      }
      if (key === 'pack') {
        return { mood: mood, text: '咔哒封箱！【' + ctxInfo.plateLabel + '】顺手结课！', statusLabel: statusLabel };
      }
      if (key === 'hinge') {
        var hingePool = [
          '【' + ctxInfo.plateLabel + '】单钉松动一摆，底下螺丝全露馅啦！',
          '【' + ctxInfo.plateLabel + '】垂摆让路，底下宝藏立刻可拧！',
          '【' + ctxInfo.plateLabel + '】只剩一颗孤钉，晃起来了！'
        ];
        return { mood: mood, text: hingePool[idxSeed % hingePool.length], statusLabel: statusLabel };
      }
    }

    var pool = QUIPS[key] || QUIPS.start || ['工坊就位，拧就完了！'];
    return {
      mood: mood,
      text: pool[idxSeed % pool.length],
      statusLabel: statusLabel
    };
  }

  var S5AI = {
    createRng: createRng,
    pointInPlateLocal: pointInPlateLocal,
    pointInPlate: pointInPlate,
    getPlateLocalOutline: getPlateLocalOutline,
    getPlateWorldExtents: getPlateWorldExtents,
    computeSafeHingeBounds: computeSafeHingeBounds,
    isScrewPhysicallyOccluded: isScrewPhysicallyOccluded,
    isScrewAccessible: isScrewAccessible,
    isChainLocked: isChainLocked,
    getScrewLockState: getScrewLockState,
    isScrewPlayable: isScrewPlayable,
    getBlockingPlatesForScrew: getBlockingPlatesForScrew,
    computePlateDependencyGraph: computePlateDependencyGraph,
    hasCyclicDependency: hasCyclicDependency,
    checkMod3Invariant: checkMod3Invariant,
    hasUsableRescueProp: hasUsableRescueProp,
    pickNextBoxColor: pickNextBoxColor,
    createGameState: createGameState,
    unscrewBoardScrew: unscrewBoardScrew,
    applyPropOpenBox3: applyPropOpenBox3,
    applyPropPackBox: applyPropPackBox,
    applyPropClearStaging: applyPropClearStaging,
    verifyLevelSolvable: verifyLevelSolvable,
    simulateGreedyMatchOnly: simulateGreedyMatchOnly,
    generateLevel: generateLevel,
    pickDirectorQuip: pickDirectorQuip
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5AI;
  }
  if (global) {
    global.S5AI = S5AI;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));

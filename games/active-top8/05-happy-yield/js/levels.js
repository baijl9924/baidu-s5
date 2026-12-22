(function (global) {
  'use strict';

  var NS = global.SereneStep = global.SereneStep || {};

  // Directions: 0=U(-1,0), 1=R(0,1), 2=D(1,0), 3=L(0,-1)
  var DR = [-1, 0, 1, 0];
  var DC = [0, 1, 0, -1];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function reflectDir(dir, slash) {
    // '/' : R(1)<->U(0), L(3)<->D(2)
    // '\\': R(1)<->D(2), L(3)<->U(0)
    if (slash === '/') {
      if (dir === 1) return 0;
      if (dir === 0) return 1;
      if (dir === 3) return 2;
      return 3;
    } else {
      if (dir === 1) return 2;
      if (dir === 2) return 1;
      if (dir === 3) return 0;
      return 3;
    }
  }

  // Exact handcrafted Waves 1-5 teaching each mechanic cleanly
  var HANDCRAFTED_WAVES = [
    // Wave 1 (5x5): H(2,2), (2,0)R*, (2,4)D, (4,4)L -> 3-chain full clear on 1 swipe
    {
      size: 5,
      archetype: 'intro_swipe',
      tip: '向上或向下滑一步，看暴躁箭顺手清全场',
      happy: { r: 2, c: 2 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true },
        { type: 'ARROW', r: 2, c: 4, dir: 2 },
        { type: 'ARROW', r: 4, c: 4, dir: 3 }
      ]
    },
    // Wave 2 (5x5): H(2,1), (2,0)R*, (2,4)/, (4,4)L, (4,0)U, (0,0)R, (0,4)D -> tap (2,4) + swipe = 5-chain
    {
      size: 5,
      archetype: 'intro_reflect',
      tip: '轻点湖蓝折返牌翻面，再滑步引爆五连清场',
      happy: { r: 2, c: 1 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true },
        { type: 'REFLECTOR', r: 2, c: 4, slash: '/' },
        { type: 'ARROW', r: 4, c: 4, dir: 3 },
        { type: 'ARROW', r: 4, c: 0, dir: 0 },
        { type: 'ARROW', r: 0, c: 0, dir: 1 },
        { type: 'ARROW', r: 0, c: 4, dir: 2 }
      ]
    },
    // Wave 3 (5x5): H(2,1), (2,0)R*, (2,3)IRON, (2,4)R, (1,3)U, (0,3)L, (3,3)D, (4,3)R -> golden graze = 7-chain
    {
      size: 5,
      archetype: 'intro_golden',
      tip: '等边框亮起金光再滑步，擦肩暴走碎铁块',
      happy: { r: 2, c: 1 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true },
        { type: 'IRON', r: 2, c: 3 },
        { type: 'ARROW', r: 2, c: 4, dir: 1 },
        { type: 'ARROW', r: 1, c: 3, dir: 0 },
        { type: 'ARROW', r: 0, c: 3, dir: 3 },
        { type: 'ARROW', r: 3, c: 3, dir: 2 },
        { type: 'ARROW', r: 4, c: 3, dir: 1 }
      ]
    },
    // Wave 4 (5x5): H(2,2), (2,0)R, (0,2)D, (1,1)IRON, (1,3)IRON, (1,0)U, (1,4)R, (3,1)D, (4,1)L, (3,3)R
    // Tap H for Tea-Taunt -> slide to (3,2) or (2,3) -> Crossfire 9-chain!
    {
      size: 5,
      archetype: 'intro_crossfire',
      tip: '轻点主角喝茶引双箭，红线锁定后立刻滑步让开！',
      happy: { r: 2, c: 2 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1 },
        { type: 'ARROW', r: 0, c: 2, dir: 2 },
        { type: 'IRON', r: 1, c: 1 },
        { type: 'IRON', r: 1, c: 3 },
        { type: 'ARROW', r: 1, c: 0, dir: 0 },
        { type: 'ARROW', r: 1, c: 4, dir: 1 },
        { type: 'ARROW', r: 3, c: 1, dir: 2 },
        { type: 'ARROW', r: 4, c: 1, dir: 3 },
        { type: 'ARROW', r: 3, c: 3, dir: 1 }
      ]
    },
    // Wave 5 (6x6): H(2,1), (2,0)R*, (2,4)/, (4,2)\, PAIR[(4,4)L, (4,5)U], (1,2)IRON,
    // (0,2)L, (0,0)D, (5,0)R, (5,3)R, (1,5)U, (0,5)L, (0,4)U -> tap (2,4) + swipe = 11-chain!
    {
      size: 6,
      archetype: 'intro_pair',
      tip: '轻点折返牌连接紫绛双箭，一退触发双路大清场',
      happy: { r: 2, c: 1 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true },
        { type: 'REFLECTOR', r: 2, c: 4, slash: '/' },
        { type: 'REFLECTOR', r: 4, c: 2, slash: '\\' },
        { type: 'PAIR', r: 4, c: 4, dir: 3, pairKey: 'p5a' },
        { type: 'PAIR', r: 4, c: 5, dir: 0, pairKey: 'p5a' },
        { type: 'IRON', r: 1, c: 2 },
        { type: 'ARROW', r: 0, c: 2, dir: 3 },
        { type: 'ARROW', r: 0, c: 0, dir: 2 },
        { type: 'ARROW', r: 5, c: 0, dir: 1 },
        { type: 'ARROW', r: 5, c: 3, dir: 1 },
        { type: 'ARROW', r: 1, c: 5, dir: 0 },
        { type: 'ARROW', r: 0, c: 5, dir: 3 },
        { type: 'ARROW', r: 0, c: 4, dir: 0 }
      ]
    }
  ];

  // Six verified 6x6 zero-orphan showcase templates (2 per archetype x 8 D4 symmetries = 48 fallback boards)
  var FALLBACK_TEMPLATES_6X6 = [
    // Template 0 (crossfire): Dual-Axis + 3 Iron Ring (14 pieces, 21 empty >= 14, 0 orphans)
    {
      size: 6,
      archetype: 'crossfire',
      tip: '喝茶引流双箭对撞，九宫冲击波震碎四周硬茬',
      happy: { r: 2, c: 2 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1 },
        { type: 'ARROW', r: 0, c: 2, dir: 2 },
        { type: 'IRON', r: 1, c: 1 },
        { type: 'IRON', r: 1, c: 3 },
        { type: 'IRON', r: 3, c: 1 },
        { type: 'ARROW', r: 1, c: 0, dir: 0 },
        { type: 'ARROW', r: 0, c: 0, dir: 1 },
        { type: 'ARROW', r: 1, c: 4, dir: 1 },
        { type: 'ARROW', r: 1, c: 5, dir: 2 },
        { type: 'ARROW', r: 4, c: 1, dir: 2 },
        { type: 'ARROW', r: 5, c: 1, dir: 1 },
        { type: 'ARROW', r: 5, c: 5, dir: 0 },
        { type: 'ARROW', r: 3, c: 3, dir: 1 },
        { type: 'ARROW', r: 3, c: 5, dir: 0 }
      ]
    },
    // Template 1 (reflector_pair): Dual Reflector + Pair Split + Iron Shatter (13 pieces, 22 empty >= 14, 0 orphans)
    {
      size: 6,
      archetype: 'reflector_pair',
      tip: '调整折返牌连通紫绛双箭，高动量直碎硬茬铁块',
      happy: { r: 1, c: 2 },
      pieces: [
        { type: 'ARROW', r: 1, c: 0, dir: 1, primed: true },
        { type: 'REFLECTOR', r: 1, c: 5, slash: '/' },
        { type: 'REFLECTOR', r: 4, c: 1, slash: '\\' },
        { type: 'PAIR', r: 4, c: 5, dir: 3, pairKey: 'tp1' },
        { type: 'PAIR', r: 5, c: 5, dir: 3, pairKey: 'tp1' },
        { type: 'IRON', r: 2, c: 1 },
        { type: 'ARROW', r: 2, c: 0, dir: 2 },
        { type: 'ARROW', r: 5, c: 0, dir: 1 },
        { type: 'ARROW', r: 5, c: 3, dir: 0 },
        { type: 'ARROW', r: 3, c: 3, dir: 1 },
        { type: 'ARROW', r: 3, c: 4, dir: 0 },
        { type: 'ARROW', r: 0, c: 4, dir: 3 },
        { type: 'ARROW', r: 0, c: 1, dir: 2 }
      ]
    },
    // Template 2 (pierce_iron): Golden Pierce Through Dual Iron + Full Cascade (14 pieces, 21 empty >= 14, 0 orphans)
    {
      size: 6,
      archetype: 'pierce_iron',
      tip: '金光擦肩激发暴走贯通，连碎双铁块触发全屏多米诺',
      happy: { r: 2, c: 1 },
      pieces: [
        { type: 'ARROW', r: 2, c: 0, dir: 1, primed: true },
        { type: 'IRON', r: 2, c: 3 },
        { type: 'IRON', r: 2, c: 5 },
        { type: 'ARROW', r: 1, c: 3, dir: 0 },
        { type: 'ARROW', r: 0, c: 3, dir: 3 },
        { type: 'ARROW', r: 0, c: 0, dir: 2 },
        { type: 'ARROW', r: 3, c: 3, dir: 2 },
        { type: 'ARROW', r: 5, c: 3, dir: 1 },
        { type: 'ARROW', r: 5, c: 5, dir: 0 },
        { type: 'ARROW', r: 1, c: 5, dir: 0 },
        { type: 'ARROW', r: 0, c: 5, dir: 3 },
        { type: 'ARROW', r: 3, c: 5, dir: 3 },
        { type: 'ARROW', r: 3, c: 4, dir: 2 },
        { type: 'ARROW', r: 4, c: 0, dir: 1 }
      ]
    },
    // Template 3 (crossfire): Reflector-Assisted Crossfire + Pair Combo (15 pieces, 20 empty >= 14, 0 orphans)
    {
      size: 6,
      archetype: 'crossfire',
      tip: '先翻折返牌再喝茶引流，借折返双箭在脚下引爆互撞',
      happy: { r: 3, c: 2 },
      pieces: [
        { type: 'ARROW', r: 3, c: 0, dir: 1 },
        { type: 'ARROW', r: 0, c: 5, dir: 3 },
        { type: 'REFLECTOR', r: 0, c: 2, slash: '\\' },
        { type: 'IRON', r: 2, c: 3 },
        { type: 'IRON', r: 4, c: 3 },
        { type: 'PAIR', r: 2, c: 1, dir: 0, pairKey: 'tp3' },
        { type: 'PAIR', r: 2, c: 0, dir: 0, pairKey: 'tp3' },
        { type: 'ARROW', r: 0, c: 1, dir: 3 },
        { type: 'ARROW', r: 0, c: 0, dir: 2 },
        { type: 'ARROW', r: 4, c: 2, dir: 2 },
        { type: 'ARROW', r: 5, c: 2, dir: 1 },
        { type: 'ARROW', r: 5, c: 5, dir: 0 },
        { type: 'ARROW', r: 4, c: 4, dir: 1 },
        { type: 'ARROW', r: 4, c: 5, dir: 0 },
        { type: 'ARROW', r: 1, c: 3, dir: 1 }
      ]
    },
    // Template 4 (reflector_pair): Double-Pair Twin-Wing Reflector Reuse (15 pieces, 20 empty >= 14, 0 orphans)
    {
      size: 6,
      archetype: 'reflector_pair',
      tip: '翻面复用折返牌引爆双组紫绛抱团，双翼齐飞清全场',
      happy: { r: 1, c: 1 },
      pieces: [
        { type: 'ARROW', r: 1, c: 0, dir: 1, primed: true },
        { type: 'REFLECTOR', r: 1, c: 4, slash: '/' },
        { type: 'REFLECTOR', r: 4, c: 1, slash: '\\' },
        { type: 'PAIR', r: 4, c: 4, dir: 3, pairKey: 'tp4a' },
        { type: 'PAIR', r: 4, c: 5, dir: 0, pairKey: 'tp4a' },
        { type: 'IRON', r: 2, c: 1 },
        { type: 'PAIR', r: 0, c: 5, dir: 3, pairKey: 'tp4b' },
        { type: 'PAIR', r: 0, c: 4, dir: 2, pairKey: 'tp4b' },
        { type: 'ARROW', r: 1, c: 5, dir: 2 },
        { type: 'ARROW', r: 5, c: 5, dir: 3 },
        { type: 'ARROW', r: 5, c: 3, dir: 0 },
        { type: 'ARROW', r: 3, c: 3, dir: 3 },
        { type: 'ARROW', r: 0, c: 0, dir: 2 },
        { type: 'ARROW', r: 2, c: 0, dir: 2 },
        { type: 'ARROW', r: 5, c: 0, dir: 1 }
      ]
    },
    // Template 5 (pierce_iron): Golden Graze + Corner Reflector Relay to Back-Row Iron + Pair (15 pieces, 20 empty)
    {
      size: 6,
      archetype: 'pierce_iron',
      tip: '先翻折返牌再等金光滑步，暴走贯通拐角连碎前后双铁块',
      happy: { r: 1, c: 1 },
      pieces: [
        { type: 'ARROW', r: 1, c: 0, dir: 1, primed: true },
        { type: 'IRON', r: 1, c: 3 },
        { type: 'REFLECTOR', r: 1, c: 5, slash: '/' },
        { type: 'IRON', r: 4, c: 5 },
        { type: 'ARROW', r: 0, c: 3, dir: 3 },
        { type: 'ARROW', r: 0, c: 0, dir: 2 },
        { type: 'ARROW', r: 5, c: 0, dir: 1 },
        { type: 'ARROW', r: 2, c: 3, dir: 2 },
        { type: 'PAIR', r: 4, c: 3, dir: 3, pairKey: 'tp5' },
        { type: 'PAIR', r: 4, c: 2, dir: 2, pairKey: 'tp5' },
        { type: 'ARROW', r: 4, c: 4, dir: 3 },
        { type: 'ARROW', r: 5, c: 5, dir: 3 },
        { type: 'ARROW', r: 5, c: 2, dir: 1 },
        { type: 'ARROW', r: 5, c: 3, dir: 0 },
        { type: 'ARROW', r: 4, c: 0, dir: 2 }
      ]
    }
  ];

  // Apply D4 dihedral symmetry transform (sym in 0..7)
  function transformWave(base, sym) {
    var N = base.size;
    var rot = sym & 3;
    var flip = (sym >> 2) & 1;

    function xformPos(r, c) {
      var nr = r;
      var nc = c;
      if (flip) {
        nc = N - 1 - nc;
      }
      for (var k = 0; k < rot; k++) {
        var tr = nc;
        var tc = N - 1 - nr;
        nr = tr;
        nc = tc;
      }
      return { r: nr, c: nc };
    }

    function xformDir(dir) {
      var d = dir;
      if (flip) {
        if (d === 1) d = 3;
        else if (d === 3) d = 1;
      }
      return (d + rot) & 3;
    }

    function xformSlash(slash) {
      var toggles = (flip + (rot & 1)) & 1;
      if (!toggles) return slash;
      return slash === '/' ? '\\' : '/';
    }

    var hPos = xformPos(base.happy.r, base.happy.c);
    var pieces = [];
    for (var i = 0; i < base.pieces.length; i++) {
      var p = base.pieces[i];
      var np = xformPos(p.r, p.c);
      var item = {
        type: p.type,
        r: np.r,
        c: np.c
      };
      if (p.dir !== undefined) item.dir = xformDir(p.dir);
      if (p.slash !== undefined) item.slash = xformSlash(p.slash);
      if (p.primed) item.primed = true;
      if (p.pairKey) item.pairKey = p.pairKey;
      pieces.push(item);
    }

    return {
      size: N,
      archetype: base.archetype,
      tip: base.tip,
      happy: hPos,
      pieces: pieces
    };
  }

  // Full chain-reachability & zero-orphan solvability verifier for Wave 6+ 6x6 boards
  function verifyWaveSolvable(wave) {
    var N = wave.size;
    if (N !== 6) return false;
    var occupied = 1 + wave.pieces.length;
    var emptyCount = N * N - occupied;
    if (emptyCount < 14) return false;

    var baseGrid = [];
    for (var r = 0; r < N; r++) baseGrid.push([null, null, null, null, null, null]);
    baseGrid[wave.happy.r][wave.happy.c] = { type: 'HAPPY', idx: -1 };

    var reflectors = [];
    var clearableCount = 0;
    for (var i = 0; i < wave.pieces.length; i++) {
      var p = wave.pieces[i];
      if (p.r < 0 || p.r >= N || p.c < 0 || p.c >= N) return false;
      if (baseGrid[p.r][p.c]) return false;
      baseGrid[p.r][p.c] = { type: p.type, r: p.r, c: p.c, dir: p.dir, slash: p.slash, pairKey: p.pairKey, idx: i };
      if (p.type === 'REFLECTOR') reflectors.push(i);
      if (p.type === 'ARROW' || p.type === 'PAIR' || p.type === 'IRON') clearableCount++;
    }

    // 1. Happy protagonist must have >= 1 empty adjacent escape cell
    var safeEscapes = 0;
    for (var d = 0; d < 4; d++) {
      var er = wave.happy.r + DR[d];
      var ec = wave.happy.c + DC[d];
      if (er >= 0 && er < N && ec >= 0 && ec < N && !baseGrid[er][ec]) {
        safeEscapes++;
      }
    }
    if (safeEscapes < 1 || clearableCount < 6) return false;

    // 2. Test reflector flip configurations (<= 2 reflectors -> <= 4 configs) to prove full 0-orphan chain!
    var configs = Math.min(8, 1 << Math.min(3, reflectors.length));
    for (var mask = 0; mask < configs; mask++) {
      var slashMap = {};
      for (var ri = 0; ri < reflectors.length; ri++) {
        var rPiece = wave.pieces[reflectors[ri]];
        var flipThis = ((mask >> ri) & 1) === 1;
        slashMap[reflectors[ri]] = flipThis ? (rPiece.slash === '/' ? '\\' : '/') : rPiece.slash;
      }

      // Check which arrows aim at H under this reflector config
      var aimedAtH = [];
      for (var a = 0; a < wave.pieces.length; a++) {
        var ap = wave.pieces[a];
        if (ap.type !== 'ARROW' && ap.type !== 'PAIR') continue;
        var tr = ap.r;
        var tc = ap.c;
        var tdir = ap.dir;
        var tb = 0;
        var tvis = {};
        for (var st = 0; st < 20; st++) {
          tr += DR[tdir];
          tc += DC[tdir];
          if (tr < 0 || tr >= N || tc < 0 || tc >= N) break;
          if (tr === wave.happy.r && tc === wave.happy.c) {
            aimedAtH.push(a);
            break;
          }
          var cell = baseGrid[tr][tc];
          if (!cell) continue;
          if (cell.type === 'REFLECTOR' && tb < 4) {
            tdir = reflectDir(tdir, slashMap[cell.idx]);
            tb++;
            var tk = tr * 64 + tc * 8 + tdir;
            if (tvis[tk]) break;
            tvis[tk] = true;
            continue;
          }
          break;
        }
      }
      if (aimedAtH.length === 0) continue;

      // Test both Crossfire (when >=2 arrows aim at H) and solo (Blazing & Normal) launch of each aimed arrow
      var startModes = [];
      if (aimedAtH.length >= 2) startModes.push({ kind: 'crossfire' });
      for (var sm = 0; sm < aimedAtH.length; sm++) {
        startModes.push({ kind: 'solo', idx: aimedAtH[sm], blazing: true });
        startModes.push({ kind: 'solo', idx: aimedAtH[sm], blazing: false });
      }

      for (var modeIdx = 0; modeIdx < startModes.length; modeIdx++) {
        var mode = startModes[modeIdx];
        var alive = [];
        for (var bi = 0; bi < wave.pieces.length; bi++) alive.push(true);

        var queue = [];
        function enqueue(idx, isBlazing, momentum) {
          if (!alive[idx]) return;
          var piece = wave.pieces[idx];
          if (piece.type === 'REFLECTOR') return;
          alive[idx] = false;
          queue.push({ idx: idx, isBlazing: isBlazing, momentum: momentum });
          if (piece.type === 'PAIR' && piece.pairKey) {
            for (var pj = 0; pj < wave.pieces.length; pj++) {
              if (alive[pj] && wave.pieces[pj].pairKey === piece.pairKey) {
                alive[pj] = false;
                queue.push({ idx: pj, isBlazing: isBlazing, momentum: momentum });
              }
            }
          }
        }

        if (mode.kind === 'crossfire') {
          for (var ai = 0; ai < aimedAtH.length; ai++) {
            alive[aimedAtH[ai]] = false;
          }
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var br = wave.happy.r + dr;
              var bc = wave.happy.c + dc;
              if (br >= 0 && br < N && bc >= 0 && bc < N && baseGrid[br][bc] && baseGrid[br][bc].idx >= 0) {
                enqueue(baseGrid[br][bc].idx, true, 2);
              }
            }
          }
          var exts = [
            [wave.happy.r - 2, wave.happy.c],
            [wave.happy.r + 2, wave.happy.c],
            [wave.happy.r, wave.happy.c - 2],
            [wave.happy.r, wave.happy.c + 2]
          ];
          for (var ex = 0; ex < 4; ex++) {
            var xr = exts[ex][0];
            var xc = exts[ex][1];
            if (xr >= 0 && xr < N && xc >= 0 && xc < N && baseGrid[xr][xc] && baseGrid[xr][xc].idx >= 0) {
              enqueue(baseGrid[xr][xc].idx, true, 2);
            }
          }
        } else {
          enqueue(mode.idx, mode.blazing, 0);
        }

        // BFS through dominoes, reflectors, blazing pierce & iron 4-neighbor shockwaves
        var head = 0;
        while (head < queue.length) {
          var cur = queue[head++];
          var cp = wave.pieces[cur.idx];
          if (cp.type === 'IRON') {
            for (var nd = 0; nd < 4; nd++) {
              var nr = cp.r + DR[nd];
              var nc = cp.c + DC[nd];
              if (nr >= 0 && nr < N && nc >= 0 && nc < N && baseGrid[nr][nc] && baseGrid[nr][nc].idx >= 0) {
                var nIdx = baseGrid[nr][nc].idx;
                if (alive[nIdx]) enqueue(nIdx, false, cur.momentum + 1);
              }
            }
            continue;
          }

          var fr = cp.r;
          var fc = cp.c;
          var fdir = cp.dir;
          var mom = cur.momentum;
          var pierce = cur.isBlazing ? 2 : 0;
          var bounces = 0;
          for (var fs = 0; fs < 24; fs++) {
            fr += DR[fdir];
            fc += DC[fdir];
            if (fr < 0 || fr >= N || fc < 0 || fc >= N) break;
            var gcell = baseGrid[fr][fc];
            if (!gcell || gcell.type === 'HAPPY') continue;
            if (gcell.type === 'REFLECTOR') {
              if (bounces >= 6) break;
              fdir = reflectDir(fdir, slashMap[gcell.idx]);
              bounces++;
              mom++;
              continue;
            }
            if (!alive[gcell.idx]) continue;
            if (gcell.type === 'IRON') {
              if (cur.isBlazing || mom >= 2) {
                enqueue(gcell.idx, false, mom + 1);
                if (cur.isBlazing && pierce > 0) {
                  pierce--;
                  continue;
                }
              }
              break;
            }
            if (gcell.type === 'ARROW' || gcell.type === 'PAIR') {
              enqueue(gcell.idx, cur.isBlazing && pierce > 0, mom + 1);
              if (cur.isBlazing && pierce > 0) {
                pierce--;
                continue;
              }
              break;
            }
          }
        }

        // Check 0 orphans: EVERY clearable piece (ARROW, PAIR, IRON) must have been cleared!
        var remaining = 0;
        for (var ci = 0; ci < wave.pieces.length; ci++) {
          var wp = wave.pieces[ci];
          if (alive[ci] && (wp.type === 'ARROW' || wp.type === 'PAIR' || wp.type === 'IRON')) {
            remaining++;
          }
        }
        if (remaining === 0) return true;
      }
    }

    return false;
  }

  // Procedural 3-Archetype x 3-Variant Reverse-Spine Generator for Wave 6+ (72 unique D4 zero-orphan 6x6 boards!)
  function generateProcedural6x6(waveNum, rng) {
    var N = 6;
    var archIdx = (waveNum - 6) % 3;
    var grid = [];
    for (var r = 0; r < N; r++) grid.push([null, null, null, null, null, null]);

    var pieces = [];
    function place(p) {
      if (p.r < 0 || p.r >= N || p.c < 0 || p.c >= N) return false;
      if (grid[p.r][p.c]) return false;
      grid[p.r][p.c] = p;
      pieces.push(p);
      return true;
    }

    var hr = 2;
    var hc = 2;
    var archetype = 'crossfire';
    var tip = '看准实时折返预判线，退让清场';
    var cycleIdx = Math.floor((waveNum - 6) / 3);
    var variant = (cycleIdx + Math.floor(rng() * 3)) % 3;

    if (archIdx === 0) {
      // Archetype A: Dual-Axis Crossfire Spine (3 distinct variants x 8 D4 = 24 unique boards)
      archetype = 'crossfire';
      if (variant === 0) {
        // Variant A0: 3-Iron Halo + Perimeter Domino Loop (14 pieces, 0 orphans)
        tip = '轻点幸福者喝茶引流，引爆双箭互撞九宫震波';
        hr = 2;
        hc = 2;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 2, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 0, c: 2, dir: 2 });
        place({ type: 'IRON', r: 1, c: 1 });
        place({ type: 'IRON', r: 1, c: 3 });
        place({ type: 'IRON', r: 3, c: 1 });

        place({ type: 'ARROW', r: 1, c: 0, dir: 0 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 0, c: 5, dir: 2 });
        place({ type: 'ARROW', r: 3, c: 5, dir: 3 });
        place({ type: 'ARROW', r: 3, c: 3, dir: 2 });
        place({ type: 'ARROW', r: 1, c: 4, dir: 1 });
        place({ type: 'ARROW', r: 1, c: 5, dir: 2 });
        place({ type: 'ARROW', r: 4, c: 1, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 1, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 3, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 5, dir: 0 });
      } else if (variant === 1) {
        // Variant A1: Dual-Iron Crossfire + Bonded Pair Halo Split (15 pieces, 0 orphans)
        tip = '喝茶引爆双箭互撞，连锁震开紫绛抱团双箭';
        hr = 2;
        hc = 2;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 2, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 0, c: 2, dir: 2 });
        place({ type: 'IRON', r: 1, c: 1 });
        place({ type: 'IRON', r: 1, c: 3 });

        place({ type: 'ARROW', r: 1, c: 0, dir: 0 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 0, c: 5, dir: 2 });
        place({ type: 'ARROW', r: 4, c: 5, dir: 3 });
        place({ type: 'ARROW', r: 1, c: 4, dir: 2 });
        place({ type: 'ARROW', r: 4, c: 4, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 4, dir: 3 });
        place({ type: 'ARROW', r: 5, c: 0, dir: 0 });
        place({ type: 'ARROW', r: 3, c: 1, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 1, dir: 3 });
        place({ type: 'PAIR', r: 3, c: 3, dir: 1, pairKey: 'pa1_' + waveNum });
        place({ type: 'PAIR', r: 3, c: 4, dir: 1, pairKey: 'pa1_' + waveNum });
        place({ type: 'ARROW', r: 3, c: 5, dir: 0 });
      } else {
        // Variant A2: Reflector-Corner Relay Crossfire + Bonded Pair + Dual Iron (15 pieces, 0 orphans)
        tip = '先翻折返牌再喝茶引流，借折返双箭在脚下引爆互撞';
        hr = 3;
        hc = 2;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 3, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 0, c: 5, dir: 3 });
        place({ type: 'REFLECTOR', r: 0, c: 2, slash: '\\' });
        place({ type: 'IRON', r: 2, c: 3 });
        place({ type: 'IRON', r: 4, c: 3 });
        place({ type: 'PAIR', r: 2, c: 1, dir: 0, pairKey: 'pa2_' + waveNum });
        place({ type: 'PAIR', r: 2, c: 0, dir: 0, pairKey: 'pa2_' + waveNum });
        place({ type: 'ARROW', r: 0, c: 1, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 4, c: 2, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 2, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 5, dir: 0 });
        place({ type: 'ARROW', r: 4, c: 4, dir: 1 });
        place({ type: 'ARROW', r: 4, c: 5, dir: 0 });
        place({ type: 'ARROW', r: 1, c: 3, dir: 1 });
      }
    } else if (archIdx === 1) {
      // Archetype B: Reflector + Bonded Pair Split (3 distinct variants x 8 D4 = 24 unique boards)
      archetype = 'reflector_pair';
      if (variant === 0) {
        // Variant B0: Classic Dual-Reflector Pair Split + Perimeter Loop
        tip = '轻点折返牌连接紫绛双箭，一退触发双线连锁';
        hr = 2;
        hc = 1;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 2, c: 0, dir: 1, primed: true });
        place({ type: 'REFLECTOR', r: 2, c: 4, slash: '/' });
        place({ type: 'PAIR', r: 4, c: 4, dir: 3, pairKey: 'pb0_' + waveNum });
        place({ type: 'PAIR', r: 4, c: 5, dir: 0, pairKey: 'pb0_' + waveNum });
        place({ type: 'REFLECTOR', r: 4, c: 1, slash: '\\' });
        place({ type: 'IRON', r: 1, c: 1 });

        var bChain = [
          { r: 0, c: 1, dir: 3 },
          { r: 0, c: 0, dir: 2 },
          { r: 5, c: 0, dir: 1 },
          { r: 5, c: 3, dir: 1 },
          { r: 1, c: 5, dir: 0 },
          { r: 0, c: 5, dir: 3 },
          { r: 0, c: 3, dir: 2 }
        ];
        if (waveNum >= 9) {
          bChain.push({ r: 5, c: 5, dir: 0 });
        }
        for (var bi = 0; bi < bChain.length; bi++) {
          place({ type: 'ARROW', r: bChain[bi].r, c: bChain[bi].c, dir: bChain[bi].dir });
        }
      } else if (variant === 1) {
        // Variant B1: Corner Zigzag Relay + Twin-Lane Pair Convergence (14 pieces, 0 orphans)
        tip = '调整折返牌连通紫绛双箭，高动量直碎硬茬铁块';
        hr = 1;
        hc = 2;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 1, c: 0, dir: 1, primed: true });
        place({ type: 'REFLECTOR', r: 1, c: 5, slash: '/' });
        place({ type: 'REFLECTOR', r: 4, c: 1, slash: '\\' });
        place({ type: 'PAIR', r: 4, c: 5, dir: 3, pairKey: 'pb1_' + waveNum });
        place({ type: 'PAIR', r: 5, c: 5, dir: 3, pairKey: 'pb1_' + waveNum });
        place({ type: 'IRON', r: 2, c: 1 });
        place({ type: 'ARROW', r: 2, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 3, dir: 0 });
        place({ type: 'ARROW', r: 3, c: 3, dir: 1 });
        place({ type: 'ARROW', r: 3, c: 4, dir: 0 });
        place({ type: 'ARROW', r: 0, c: 4, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 1, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 2 });
      } else {
        // Variant B2: Double-Pair Twin-Wing Reflector Reuse Cascade (15 pieces, 0 orphans)
        tip = '翻面复用折返牌引爆双组紫绛抱团，双翼齐飞清全场';
        hr = 1;
        hc = 1;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 1, c: 0, dir: 1, primed: true });
        place({ type: 'REFLECTOR', r: 1, c: 4, slash: '/' });
        place({ type: 'REFLECTOR', r: 4, c: 1, slash: '\\' });
        place({ type: 'PAIR', r: 4, c: 4, dir: 3, pairKey: 'pb2a_' + waveNum });
        place({ type: 'PAIR', r: 4, c: 5, dir: 0, pairKey: 'pb2a_' + waveNum });
        place({ type: 'IRON', r: 2, c: 1 });
        place({ type: 'PAIR', r: 0, c: 5, dir: 3, pairKey: 'pb2b_' + waveNum });
        place({ type: 'PAIR', r: 0, c: 4, dir: 2, pairKey: 'pb2b_' + waveNum });
        place({ type: 'ARROW', r: 1, c: 5, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 5, dir: 3 });
        place({ type: 'ARROW', r: 5, c: 3, dir: 0 });
        place({ type: 'ARROW', r: 3, c: 3, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 2, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 0, dir: 1 });
      }
    } else {
      // Archetype C: Golden Graze Pierce Dual-Iron Spine (3 distinct variants x 8 D4 = 24 unique boards)
      archetype = 'pierce_iron';
      if (variant === 0) {
        // Variant C0: Linear Golden Graze Dual-Iron Spine
        tip = '等金光亮起再滑步退让，暴走贯通连碎硬茬铁块';
        hr = 2;
        hc = 1;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 2, c: 0, dir: 1, primed: true });
        place({ type: 'IRON', r: 2, c: 3 });
        place({ type: 'IRON', r: 2, c: 5 });

        var cChain = [
          { r: 1, c: 3, dir: 0 },
          { r: 0, c: 3, dir: 3 },
          { r: 0, c: 0, dir: 2 },
          { r: 3, c: 3, dir: 2 },
          { r: 5, c: 3, dir: 1 },
          { r: 5, c: 5, dir: 0 },
          { r: 1, c: 5, dir: 0 },
          { r: 0, c: 5, dir: 3 },
          { r: 3, c: 5, dir: 3 },
          { r: 3, c: 4, dir: 2 },
          { r: 4, c: 0, dir: 1 }
        ];
        if (waveNum >= 10) {
          cChain.push({ r: 4, c: 4, dir: 3 });
        }
        for (var ci = 0; ci < cChain.length; ci++) {
          place({ type: 'ARROW', r: cChain[ci].r, c: cChain[ci].c, dir: cChain[ci].dir });
        }
      } else if (variant === 1) {
        // Variant C1: Golden Graze + Corner Reflector Relay to Back-Row Iron + Bonded Pair (15 pieces, 0 orphans)
        tip = '先翻折返牌再等金光滑步，暴走贯通拐角连碎双铁块';
        hr = 1;
        hc = 1;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 1, c: 0, dir: 1, primed: true });
        place({ type: 'IRON', r: 1, c: 3 });
        place({ type: 'REFLECTOR', r: 1, c: 5, slash: '/' });
        place({ type: 'IRON', r: 4, c: 5 });
        place({ type: 'ARROW', r: 0, c: 3, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 0, dir: 1 });
        place({ type: 'ARROW', r: 2, c: 3, dir: 2 });
        place({ type: 'PAIR', r: 4, c: 3, dir: 3, pairKey: 'pc1_' + waveNum });
        place({ type: 'PAIR', r: 4, c: 2, dir: 2, pairKey: 'pc1_' + waveNum });
        place({ type: 'ARROW', r: 4, c: 4, dir: 3 });
        place({ type: 'ARROW', r: 5, c: 5, dir: 3 });
        place({ type: 'ARROW', r: 5, c: 2, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 3, dir: 0 });
        place({ type: 'ARROW', r: 4, c: 0, dir: 2 });
      } else {
        // Variant C2: Golden Graze + Dual-Corner U-Turn Reflector Dual-Iron Sweep (15 pieces, 0 orphans)
        tip = '借折返牌拐弯折返，一发金光贯通横扫前后两座铁块';
        hr = 3;
        hc = 1;
        grid[hr][hc] = { type: 'HAPPY' };
        place({ type: 'ARROW', r: 3, c: 0, dir: 1, primed: true });
        place({ type: 'IRON', r: 3, c: 3 });
        place({ type: 'REFLECTOR', r: 3, c: 5, slash: '\\' });
        place({ type: 'REFLECTOR', r: 0, c: 5, slash: '\\' });
        place({ type: 'IRON', r: 0, c: 2 });
        place({ type: 'ARROW', r: 2, c: 3, dir: 0 });
        place({ type: 'ARROW', r: 1, c: 3, dir: 1 });
        place({ type: 'ARROW', r: 1, c: 4, dir: 2 });
        place({ type: 'ARROW', r: 4, c: 4, dir: 3 });
        place({ type: 'ARROW', r: 4, c: 3, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 3, dir: 1 });
        place({ type: 'ARROW', r: 5, c: 5, dir: 0 });
        place({ type: 'ARROW', r: 0, c: 1, dir: 3 });
        place({ type: 'ARROW', r: 0, c: 0, dir: 2 });
        place({ type: 'ARROW', r: 5, c: 0, dir: 1 });
      }
    }

    var raw = {
      size: N,
      archetype: archetype,
      tip: tip,
      happy: { r: hr, c: hc },
      pieces: pieces
    };
    var sym = Math.floor(rng() * 8);
    return transformWave(raw, sym);
  }

  function getWaveDef(waveNum, runSeed) {
    if (waveNum >= 1 && waveNum <= HANDCRAFTED_WAVES.length) {
      var src = HANDCRAFTED_WAVES[waveNum - 1];
      return {
        size: src.size,
        archetype: src.archetype,
        tip: src.tip,
        happy: { r: src.happy.r, c: src.happy.c },
        pieces: src.pieces.map(function (p) {
          var copy = { type: p.type, r: p.r, c: p.c };
          if (p.dir !== undefined) copy.dir = p.dir;
          if (p.slash !== undefined) copy.slash = p.slash;
          if (p.primed) copy.primed = true;
          if (p.pairKey) copy.pairKey = p.pairKey;
          return copy;
        })
      };
    }

    var baseSeed = ((runSeed || 2026) * 2654435761 ^ (waveNum * 40503)) >>> 0;
    var rng = mulberry32(baseSeed);

    for (var attempt = 0; attempt < 4; attempt++) {
      var candidate = generateProcedural6x6(waveNum, rng);
      if (verifyWaveSolvable(candidate)) {
        return candidate;
      }
    }

    var tpl = FALLBACK_TEMPLATES_6X6[(waveNum - 6) % FALLBACK_TEMPLATES_6X6.length];
    var sym = (waveNum + (runSeed || 0)) & 7;
    return transformWave(tpl, sym);
  }

  NS.DR = DR;
  NS.DC = DC;
  NS.reflectDir = reflectDir;
  NS.mulberry32 = mulberry32;
  NS.getWaveDef = getWaveDef;
  NS.verifyWaveSolvable = verifyWaveSolvable;
})(window);

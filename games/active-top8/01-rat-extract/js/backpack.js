(function (global) {
  'use strict';

  var Data = global.RatData;
  var Icons = global.RatIcons;

  function rotateShape(shape, rot) {
    var r = ((rot % 4) + 4) % 4;
    var cur = shape;
    for (var k = 0; k < r; k++) {
      var rows = cur.length;
      var cols = cur[0].length;
      var next = [];
      for (var c = 0; c < cols; c++) {
        var rowArr = [];
        for (var rr = rows - 1; rr >= 0; rr--) {
          rowArr.push(cur[rr][c]);
        }
        next.push(rowArr);
      }
      cur = next;
    }
    return cur;
  }

  function countCells(shape) {
    var n = 0;
    for (var y = 0; y < shape.length; y++) {
      for (var x = 0; x < shape[y].length; x++) {
        if (shape[y][x]) n++;
      }
    }
    return n;
  }

  function itemCellSize(itemId) {
    var def = Data.LOOT_BY_ID[itemId];
    return def ? countCells(def.shape) : 99;
  }

  function createBag(cols, rows, safeCap) {
    return {
      cols: cols,
      rows: rows,
      safeCap: safeCap || 1,
      items: [], // { uid, itemId, x, y, rot }
      safeItems: [] // [{ uid, itemId }]
    };
  }

  function safeUsedCells(bag) {
    var n = 0;
    for (var i = 0; i < bag.safeItems.length; i++) {
      n += itemCellSize(bag.safeItems[i].itemId);
    }
    return n;
  }

  function canFitInSafe(bag, itemId) {
    var need = itemCellSize(itemId);
    return need <= bag.safeCap && (safeUsedCells(bag) + need <= bag.safeCap);
  }

  function canPlace(bag, shape, gx, gy, ignoreUid) {
    var h = shape.length;
    var w = shape[0].length;
    if (gx < 0 || gy < 0 || gx + w > bag.cols || gy + h > bag.rows) return false;

    for (var i = 0; i < bag.items.length; i++) {
      var it = bag.items[i];
      if (ignoreUid && it.uid === ignoreUid) continue;
      var def = Data.LOOT_BY_ID[it.itemId];
      if (!def) continue;
      var sh = rotateShape(def.shape, it.rot);
      for (var ay = 0; ay < h; ay++) {
        for (var ax = 0; ax < w; ax++) {
          if (!shape[ay][ax]) continue;
          var tx = gx + ax;
          var ty = gy + ay;
          var bx = tx - it.x;
          var by = ty - it.y;
          if (by >= 0 && by < sh.length && bx >= 0 && bx < sh[0].length && sh[by][bx]) {
            return false;
          }
        }
      }
    }
    return true;
  }

  function findFirstFit(bag, itemId, ignoreUid) {
    var def = Data.LOOT_BY_ID[itemId];
    if (!def) return null;
    for (var rot = 0; rot < 4; rot++) {
      var sh = rotateShape(def.shape, rot);
      for (var y = 0; y <= bag.rows - sh.length; y++) {
        for (var x = 0; x <= bag.cols - sh[0].length; x++) {
          if (canPlace(bag, sh, x, y, ignoreUid)) {
            return { x: x, y: y, rot: rot };
          }
        }
      }
    }
    return null;
  }

  function evaluateBag(bag) {
    var grid = [];
    for (var y = 0; y < bag.rows; y++) {
      var row = [];
      for (var x = 0; x < bag.cols; x++) row.push(null);
      grid.push(row);
    }

    var usedCells = 0;
    var byUid = Object.create(null);
    for (var i = 0; i < bag.items.length; i++) {
      var it = bag.items[i];
      var def = Data.LOOT_BY_ID[it.itemId];
      if (!def) continue;
      var sh = rotateShape(def.shape, it.rot);
      for (var sy = 0; sy < sh.length; sy++) {
        for (var sx = 0; sx < sh[sy].length; sx++) {
          if (!sh[sy][sx]) continue;
          var gx = it.x + sx;
          var gy = it.y + sy;
          if (gy >= 0 && gy < bag.rows && gx >= 0 && gx < bag.cols) {
            grid[gy][gx] = it;
            usedCells++;
          }
        }
      }
      byUid[it.uid] = {
        uid: it.uid,
        item: it,
        def: def,
        bonusPct: 0,
        rules: [],
        effectiveValue: def.value
      };
    }

    var seenPairs = Object.create(null);
    var links = [];
    var dirs = [[1, 0], [0, 1]];
    for (var gy2 = 0; gy2 < bag.rows; gy2++) {
      for (var gx2 = 0; gx2 < bag.cols; gx2++) {
        var a = grid[gy2][gx2];
        if (!a) continue;
        for (var d = 0; d < dirs.length; d++) {
          var nx = gx2 + dirs[d][0];
          var ny = gy2 + dirs[d][1];
          if (nx >= bag.cols || ny >= bag.rows) continue;
          var b = grid[ny][nx];
          if (!b || b.uid === a.uid) continue;
          var key = a.uid < b.uid ? (a.uid + '|' + b.uid) : (b.uid + '|' + a.uid);
          if (seenPairs[key]) continue;
          seenPairs[key] = true;

          var defA = Data.LOOT_BY_ID[a.itemId];
          var defB = Data.LOOT_BY_ID[b.itemId];
          for (var r = 0; r < Data.SYNERGY_RULES.length; r++) {
            var rule = Data.SYNERGY_RULES[r];
            if (!rule.test(defA, defB)) continue;
            if (rule.id === 'loofah_debuff') {
              var aTox = defA.tags.indexOf('toxic') >= 0;
              var victim = aTox ? byUid[b.uid] : byUid[a.uid];
              victim.bonusPct += rule.bonus;
              victim.rules.push(rule.name);
            } else {
              byUid[a.uid].bonusPct += rule.bonus;
              byUid[b.uid].bonusPct += rule.bonus;
              byUid[a.uid].rules.push(rule.name);
              byUid[b.uid].rules.push(rule.name);
            }
            links.push({
              ruleId: rule.id,
              name: rule.name,
              bonus: rule.bonus,
              color: rule.color,
              x1: gx2 + 0.5,
              y1: gy2 + 0.5,
              x2: nx + 0.5,
              y2: ny + 0.5
            });
          }
        }
      }
    }

    var bagValue = 0;
    var synergyValueDelta = 0;
    var totalWeight = 0;
    var hasRed = false;
    for (var j = 0; j < bag.items.length; j++) {
      var info = byUid[bag.items[j].uid];
      if (!info) continue;
      var mult = Math.max(0.4, 1 + info.bonusPct);
      info.effectiveValue = Math.max(50, Math.round(info.def.value * mult));
      bagValue += info.effectiveValue;
      synergyValueDelta += (info.effectiveValue - info.def.value);
      totalWeight += info.def.weight;
      if (info.def.rarity === 'red') hasRed = true;
    }

    var safeValue = 0;
    for (var s = 0; s < bag.safeItems.length; s++) {
      var sDef = Data.LOOT_BY_ID[bag.safeItems[s].itemId];
      if (sDef) {
        safeValue += sDef.value;
        totalWeight += sDef.weight * 0.3;
        if (sDef.rarity === 'red') hasRed = true;
      }
    }

    return {
      byUid: byUid,
      links: links,
      bagValue: bagValue,
      safeValue: safeValue,
      totalValue: bagValue + safeValue,
      synergyValueDelta: synergyValueDelta,
      totalWeight: totalWeight,
      usedCells: usedCells,
      totalCells: bag.cols * bag.rows,
      safeUsed: safeUsedCells(bag),
      safeCap: bag.safeCap,
      hasRed: hasRed
    };
  }

  function makeIconCanvas(itemId, px) {
    var c = document.createElement('canvas');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(px * dpr);
    c.height = Math.round(px * dpr);
    c.style.width = px + 'px';
    c.style.height = px + 'px';
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var def = Data.LOOT_BY_ID[itemId];
    if (def) {
      Icons.drawItemIcon(ctx, def.icon, px * 0.5, px * 0.5, px * 0.92);
    }
    return c;
  }

  // 支持「真手指/鼠标直接拖拽摆放」+「点选/旋转/一键塞包」双操控模式
  function createBackpackUI(opts) {
    var overlay = document.getElementById('overlay-bag');
    var panelBag = overlay ? overlay.querySelector('.panel-bag') : null;
    var elCrateWrap = document.getElementById('bag-crate-wrap');
    var elCrateTitle = document.getElementById('bag-crate-title');
    var elCrateList = document.getElementById('bag-crate-list');
    var elGridCanvas = document.getElementById('bag-grid-canvas');
    var elSafeSlot = document.getElementById('bag-safe-slot');
    var elSafeTitle = document.getElementById('bag-safe-title');
    var elInfoTitle = document.getElementById('bag-sel-title');
    var elInfoDesc = document.getElementById('bag-sel-desc');
    var elSynergyBar = document.getElementById('bag-synergy-bar');
    var elDangerBar = document.getElementById('bag-danger-fill');
    var elDangerText = document.getElementById('bag-danger-text');
    var elTotalVal = document.getElementById('bag-total-val');
    var elBtnRotate = document.getElementById('btn-bag-rotate');
    var elBtnRotateLabel = document.getElementById('btn-bag-rotate-label');
    var elBtnDrop = document.getElementById('btn-bag-drop');
    var elBtnAuto = document.getElementById('btn-bag-auto');
    var elBtnClose = document.getElementById('btn-bag-close');

    var bagRef = null;
    var activeCrate = null;
    var lastCratePickMs = 0;
    var sel = null; // { source: 'bag'|'crate'|'safe', uid, itemId, rot, pendingRot }
    var hoverCell = null;
    var drag = {
      active: false,
      moved: false,
      wasSameSel: false,
      overSafe: false,
      pointerId: -1,
      startX: 0,
      startY: 0,
      item: null,
      grabCellX: 0,
      grabCellY: 0
    };
    var gridMetrics = { cell: 48, pad: 8, w: 240, h: 180, dpr: 1 };

    function shapesEqual(a, b) {
      if (a.length !== b.length || a[0].length !== b[0].length) return false;
      for (var y = 0; y < a.length; y++) {
        for (var x = 0; x < a[0].length; x++) {
          if (!!a[y][x] !== !!b[y][x]) return false;
        }
      }
      return true;
    }

    function isOverSafeSlot(clientX, clientY) {
      if (!elSafeSlot) return false;
      var r = elSafeSlot.getBoundingClientRect();
      var pad = 12;
      return clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad;
    }

    function clearSafeDropHighlight() {
      if (!elSafeSlot) return;
      elSafeSlot.classList.remove('is-drop-ok');
      elSafeSlot.classList.remove('is-drop-bad');
    }

    function planSafeMoveOrSwap(bag, selObj) {
      if (!bag || !selObj || selObj.source === 'safe') {
        return { ok: false, reason: 'invalid' };
      }
      var need = itemCellSize(selObj.itemId);
      if (need > bag.safeCap) {
        return { ok: false, reason: 'oversize', need: need };
      }
      if (canFitInSafe(bag, selObj.itemId)) {
        return { ok: true, mode: 'direct' };
      }
      if (bag.safeItems.length === 0) {
        return { ok: false, reason: 'oversize', need: need };
      }

      // 安全箱已占用但新物品体积 <= 上限：尝试把安全箱原物品互换回背包空位（优先放在刚腾出的原位）
      var deficit = safeUsedCells(bag) + need - bag.safeCap;
      var evictCandidates = [];
      for (var i = 0; i < bag.safeItems.length; i++) {
        if (itemCellSize(bag.safeItems[i].itemId) >= deficit) {
          evictCandidates.push([bag.safeItems[i]]);
        }
      }
      evictCandidates.push(bag.safeItems.slice());

      var origBagItem = null;
      if (selObj.source === 'bag') {
        for (var b = 0; b < bag.items.length; b++) {
          if (bag.items[b].uid === selObj.uid) {
            origBagItem = bag.items[b];
            break;
          }
        }
      }

      for (var c = 0; c < evictCandidates.length; c++) {
        var toEvict = evictCandidates[c];
        var simBag = {
          cols: bag.cols,
          rows: bag.rows,
          safeCap: bag.safeCap,
          items: [],
          safeItems: []
        };
        for (var j = 0; j < bag.items.length; j++) {
          if (selObj.source === 'bag' && bag.items[j].uid === selObj.uid) continue;
          simBag.items.push(bag.items[j]);
        }

        var placements = [];
        var allFit = true;
        for (var e = 0; e < toEvict.length; e++) {
          var evIt = toEvict[e];
          var evDef = Data.LOOT_BY_ID[evIt.itemId];
          var placed = null;
          if (evDef && origBagItem) {
            for (var rot = 0; rot < 4; rot++) {
              var sh = rotateShape(evDef.shape, rot);
              if (canPlace(simBag, sh, origBagItem.x, origBagItem.y, null)) {
                placed = { x: origBagItem.x, y: origBagItem.y, rot: rot };
                break;
              }
            }
          }
          if (!placed) {
            placed = findFirstFit(simBag, evIt.itemId, null);
          }
          if (!placed) {
            allFit = false;
            break;
          }
          var nextEntry = { uid: evIt.uid, itemId: evIt.itemId, x: placed.x, y: placed.y, rot: placed.rot };
          simBag.items.push(nextEntry);
          placements.push(nextEntry);
        }

        if (allFit) {
          return { ok: true, mode: 'swap', evict: toEvict, placements: placements };
        }
      }

      return { ok: false, reason: 'no_swap_space', need: need };
    }

    function updateSafeDropHighlight(isOver) {
      clearSafeDropHighlight();
      if (!isOver || !bagRef || !sel || sel.source === 'safe') return;
      var plan = planSafeMoveOrSwap(bagRef, sel);
      elSafeSlot.classList.add(plan.ok ? 'is-drop-ok' : 'is-drop-bad');
    }

    function isOpen() {
      return !overlay.classList.contains('is-hidden');
    }

    function open(bag, crate) {
      bagRef = bag;
      activeCrate = crate || null;
      sel = null;
      hoverCell = null;
      drag.active = false;
      drag.moved = false;
      drag.overSafe = false;
      clearSafeDropHighlight();
      overlay.classList.remove('is-hidden');
      overlay.setAttribute('aria-hidden', 'false');
      renderAll();
    }

    function close() {
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
      if (panelBag) panelBag.classList.remove('is-danger');
      var closedCrate = activeCrate;
      sel = null;
      hoverCell = null;
      drag.active = false;
      drag.moved = false;
      drag.overSafe = false;
      clearSafeDropHighlight();
      activeCrate = null;
      if (opts.onClose) opts.onClose(closedCrate);
    }

    function updateDangerMeter(dangerPct, statusText) {
      if (!isOpen()) return;
      elDangerBar.style.width = Math.max(0, Math.min(100, dangerPct)) + '%';
      elDangerBar.className = 'danger-fill' + (dangerPct > 65 ? ' is-hot' : (dangerPct > 30 ? ' is-warn' : ''));
      if (panelBag) {
        if (dangerPct > 65) panelBag.classList.add('is-danger');
        else panelBag.classList.remove('is-danger');
      }
      elDangerText.textContent = statusText;
    }

    function syncCrateRevealedCount(cr) {
      if (!cr || !cr.loot) return;
      var n = 0;
      for (var i = 0; i < cr.loot.length; i++) {
        if (cr.loot[i].revealed) n++;
      }
      cr.revealedCount = n;
    }

    function removeFromCrate(uid) {
      if (!activeCrate) return;
      for (var i = 0; i < activeCrate.loot.length; i++) {
        if (activeCrate.loot[i].uid === uid) {
          activeCrate.loot.splice(i, 1);
          syncCrateRevealedCount(activeCrate);
          return;
        }
      }
    }

    function tryAutoPackCrateItem(crateEntry, autoSelectPacked) {
      if (!bagRef || !crateEntry || !crateEntry.revealed) return false;
      var def = Data.LOOT_BY_ID[crateEntry.itemId];
      // 大红若放得进裤兜安全箱，直接锁死进安全箱！
      if (def && def.rarity === 'red' && canFitInSafe(bagRef, crateEntry.itemId)) {
        bagRef.safeItems.push({ uid: crateEntry.uid, itemId: crateEntry.itemId });
        removeFromCrate(crateEntry.uid);
        sel = { source: 'safe', uid: crateEntry.uid, itemId: crateEntry.itemId, rot: 0, pendingRot: false };
        if (opts.audio) opts.audio.playSafeLock();
        if (opts.onToast) opts.onToast(def.shortName + ' 已锁进安全箱（阵亡保60%，撤离全额）！');
        if (opts.onChanged) opts.onChanged();
        return true;
      }
      var fit = findFirstFit(bagRef, crateEntry.itemId, null);
      if (!fit) return false;
      var before = evaluateBag(bagRef).synergyValueDelta;
      bagRef.items.push({
        uid: crateEntry.uid,
        itemId: crateEntry.itemId,
        x: fit.x,
        y: fit.y,
        rot: fit.rot
      });
      removeFromCrate(crateEntry.uid);
      if (autoSelectPacked) {
        sel = { source: 'bag', uid: crateEntry.uid, itemId: crateEntry.itemId, rot: fit.rot, pendingRot: false };
      }
      var after = evaluateBag(bagRef).synergyValueDelta;
      if (opts.audio) opts.audio.playPackPlace(after - before);
      if (opts.onChanged) opts.onChanged();
      return true;
    }

    function autoPackAll() {
      if (!bagRef || !activeCrate) return;
      var candidates = [];
      for (var i = 0; i < activeCrate.loot.length; i++) {
        var e = activeCrate.loot[i];
        if (!e.revealed) continue;
        var def = Data.LOOT_BY_ID[e.itemId];
        if (!def) continue;
        var score = def.tags.indexOf('toxic') >= 0 ? -100 : (def.value / countCells(def.shape));
        candidates.push({ entry: e, score: score });
      }
      candidates.sort(function (a, b) { return b.score - a.score; });
      var packed = 0;
      for (var k = 0; k < candidates.length; k++) {
        if (candidates[k].score < 0) continue;
        if (tryAutoPackCrateItem(candidates[k].entry)) packed++;
      }
      if (packed === 0 && opts.onToast) {
        opts.onToast('格子满啦！拖出杂物丢掉，或旋转腾格');
      }
      renderAll();
    }

    function placeSelectedAt(gx, gy, allowNudge) {
      if (!bagRef || !sel) return false;
      var def = Data.LOOT_BY_ID[sel.itemId];
      if (!def) return false;
      var sh = rotateShape(def.shape, sel.rot);
      var ignoreUid = sel.source === 'bag' ? sel.uid : null;
      var targetX = gx;
      var targetY = gy;

      if (!canPlace(bagRef, sh, targetX, targetY, ignoreUid)) {
        if (!allowNudge) return false;
        var found = false;
        for (var sy = 0; sy < sh.length && !found; sy++) {
          for (var sx = 0; sx < sh[0].length && !found; sx++) {
            if (!sh[sy][sx]) continue;
            var nx = gx - sx;
            var ny = gy - sy;
            if (canPlace(bagRef, sh, nx, ny, ignoreUid)) {
              targetX = nx;
              targetY = ny;
              found = true;
            }
          }
        }
        if (!found) return false;
      }

      var before = evaluateBag(bagRef).synergyValueDelta;
      if (sel.source === 'bag') {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            bagRef.items[i].x = targetX;
            bagRef.items[i].y = targetY;
            bagRef.items[i].rot = sel.rot;
            break;
          }
        }
      } else if (sel.source === 'crate') {
        bagRef.items.push({ uid: sel.uid, itemId: sel.itemId, x: targetX, y: targetY, rot: sel.rot });
        removeFromCrate(sel.uid);
      } else if (sel.source === 'safe') {
        bagRef.items.push({ uid: sel.uid, itemId: sel.itemId, x: targetX, y: targetY, rot: sel.rot });
        for (var s = 0; s < bagRef.safeItems.length; s++) {
          if (bagRef.safeItems[s].uid === sel.uid) {
            bagRef.safeItems.splice(s, 1);
            break;
          }
        }
      }
      var after = evaluateBag(bagRef).synergyValueDelta;
      if (opts.audio) opts.audio.playPackPlace(after - before);
      sel = null;
      hoverCell = null;
      if (opts.onChanged) opts.onChanged();
      renderAll();
      return true;
    }

    function rotateSelected() {
      if (!bagRef) return false;
      if (!sel) {
        // 若尚未点选物品，优先自动选中背包/箱内第一个可旋转的非正方形物品
        for (var bi = 0; bi < bagRef.items.length; bi++) {
          var bDef = Data.LOOT_BY_ID[bagRef.items[bi].itemId];
          if (bDef && !shapesEqual(bDef.shape, rotateShape(bDef.shape, 1))) {
            sel = { source: 'bag', uid: bagRef.items[bi].uid, itemId: bagRef.items[bi].itemId, rot: bagRef.items[bi].rot, pendingRot: false };
            break;
          }
        }
        if (!sel && activeCrate) {
          for (var ci = 0; ci < activeCrate.loot.length; ci++) {
            var ce = activeCrate.loot[ci];
            if (!ce.revealed) continue;
            var cDef = Data.LOOT_BY_ID[ce.itemId];
            if (cDef && !shapesEqual(cDef.shape, rotateShape(cDef.shape, 1))) {
              sel = { source: 'crate', uid: ce.uid, itemId: ce.itemId, rot: 0, pendingRot: false };
              break;
            }
          }
        }
        if (!sel) {
          if (opts.onToast) opts.onToast('请先点选要旋转的物品');
          return false;
        }
      }

      var def = Data.LOOT_BY_ID[sel.itemId];
      if (!def) return false;
      var curSh = rotateShape(def.shape, sel.rot);
      var nextRot = (sel.rot + 1) % 4;
      var nextSh = rotateShape(def.shape, nextRot);
      if (shapesEqual(curSh, nextSh)) {
        if (opts.audio) opts.audio.playPackRotate();
        if (opts.onToast) opts.onToast(def.shortName + ' 是正方形，无需旋转');
        renderAll();
        return false;
      }

      sel.rot = nextRot;
      if (opts.audio) opts.audio.playPackRotate();

      if (sel.source === 'bag') {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            var it = bagRef.items[i];
            // 墙踢微调偏移：贴边/贴角旋转时自动向内挪 1~2 格，绝不原地死锁！
            var kicks = [
              [0, 0], [-1, 0], [0, -1], [1, 0], [0, 1],
              [-1, -1], [1, -1], [-1, 1], [1, 1],
              [-2, 0], [0, -2], [2, 0], [0, 2]
            ];
            var fitted = false;
            for (var k = 0; k < kicks.length; k++) {
              var kx = it.x + kicks[k][0];
              var ky = it.y + kicks[k][1];
              if (canPlace(bagRef, nextSh, kx, ky, sel.uid)) {
                it.x = kx;
                it.y = ky;
                it.rot = sel.rot;
                sel.pendingRot = false;
                fitted = true;
                if (opts.onChanged) opts.onChanged();
                break;
              }
            }
            if (!fitted) {
              // 原地放不下时保留旋转朝向，允许玩家直接点空位或拖到新空位放置！
              sel.pendingRot = true;
              if (opts.onToast) {
                opts.onToast('已转为 ' + nextSh[0].length + '×' + nextSh.length + '，点空位或拖动放入');
              }
            }
            break;
          }
        }
      } else {
        sel.pendingRot = true;
        if (opts.onToast) {
          opts.onToast('已转为 ' + nextSh[0].length + '×' + nextSh.length + '，点背包空位放入');
        }
      }
      renderAll();
      return true;
    }

    function moveSelectedToSafe() {
      if (!bagRef || !sel || sel.source === 'safe') return false;
      var plan = planSafeMoveOrSwap(bagRef, sel);
      if (!plan.ok) {
        if (plan.reason === 'oversize') {
          if (opts.onToast) {
            opts.onToast('该物品占 ' + plan.need + ' 格，安全箱上限 ' + bagRef.safeCap + ' 格（已放回原位）');
          }
        } else {
          if (opts.onToast) {
            opts.onToast('背包无空位互换安全箱物品（已放回原位）');
          }
        }
        clearSafeDropHighlight();
        hoverCell = null;
        renderAll();
        return false;
      }

      if (sel.source === 'bag') {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            bagRef.items.splice(i, 1);
            break;
          }
        }
      } else if (sel.source === 'crate') {
        removeFromCrate(sel.uid);
      }

      if (plan.mode === 'swap') {
        for (var e = 0; e < plan.evict.length; e++) {
          var evUid = plan.evict[e].uid;
          for (var s = 0; s < bagRef.safeItems.length; s++) {
            if (bagRef.safeItems[s].uid === evUid) {
              bagRef.safeItems.splice(s, 1);
              break;
            }
          }
        }
        for (var p = 0; p < plan.placements.length; p++) {
          bagRef.items.push(plan.placements[p]);
        }
      }

      bagRef.safeItems.push({ uid: sel.uid, itemId: sel.itemId });
      sel = null;
      hoverCell = null;
      clearSafeDropHighlight();
      if (opts.audio) opts.audio.playSafeLock();
      if (opts.onToast) {
        opts.onToast(plan.mode === 'swap' ? '已与安全箱互换锁入（阵亡保60%，撤离全额）！' : '已锁进裤兜安全箱（阵亡保60%，撤离全额）！');
      }
      if (opts.onChanged) opts.onChanged();
      renderAll();
      return true;
    }

    function dropSelected() {
      if (!bagRef || !sel) return;
      if (sel.source === 'bag') {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            bagRef.items.splice(i, 1);
            break;
          }
        }
        if (activeCrate) {
          activeCrate.loot.unshift({ uid: sel.uid, itemId: sel.itemId, revealed: true });
          syncCrateRevealedCount(activeCrate);
        }
      } else if (sel.source === 'safe') {
        for (var s = 0; s < bagRef.safeItems.length; s++) {
          if (bagRef.safeItems[s].uid === sel.uid) {
            bagRef.safeItems.splice(s, 1);
            break;
          }
        }
        if (activeCrate) {
          activeCrate.loot.unshift({ uid: sel.uid, itemId: sel.itemId, revealed: true });
          syncCrateRevealedCount(activeCrate);
        }
      } else {
        sel = null;
        renderAll();
        return;
      }
      sel = null;
      hoverCell = null;
      if (opts.audio) opts.audio.playPackDrop();
      if (opts.onChanged) opts.onChanged();
      renderAll();
    }

    function renderGridCanvas(evalRes) {
      if (!bagRef) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var maxW = Math.min(264, Math.max(186, (window.innerWidth || 390) - 160));
      var cell = Math.floor(Math.min(50, (maxW - 14) / bagRef.cols));
      if (bagRef.rows >= 4 && (window.innerHeight || 844) < 700) {
        cell = Math.min(cell, 38);
      }
      var pad = 7;
      var cssW = bagRef.cols * cell + pad * 2;
      var cssH = bagRef.rows * cell + pad * 2;

      gridMetrics.cell = cell;
      gridMetrics.pad = pad;
      gridMetrics.w = cssW;
      gridMetrics.h = cssH;
      gridMetrics.dpr = dpr;

      var bufW = Math.round(cssW * dpr);
      var bufH = Math.round(cssH * dpr);
      if (elGridCanvas.width !== bufW || elGridCanvas.height !== bufH) {
        elGridCanvas.width = bufW;
        elGridCanvas.height = bufH;
      }
      elGridCanvas.style.width = cssW + 'px';
      elGridCanvas.style.height = cssH + 'px';

      var ctx = elGridCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#efe7d4';
      ctx.fillRect(0, 0, cssW, cssH);

      for (var y = 0; y < bagRef.rows; y++) {
        for (var x = 0; x < bagRef.cols; x++) {
          var cx = pad + x * cell;
          var cy = pad + y * cell;
          ctx.fillStyle = '#faf5e8';
          ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
          ctx.strokeStyle = 'rgba(33, 75, 128, 0.24)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 1, cy + 1, cell - 2, cell - 2);
        }
      }

      // 已摆放物品（无缝一体外轮廓）
      for (var i = 0; i < bagRef.items.length; i++) {
        var it = bagRef.items[i];
        var def = Data.LOOT_BY_ID[it.itemId];
        if (!def) continue;
        var sh = rotateShape(def.shape, it.rot);
        var rm = Data.RARITY_META[def.rarity] || Data.RARITY_META.common;
        var isSel = sel && sel.source === 'bag' && sel.uid === it.uid;
        var isDraggingThis = drag.active && drag.moved && isSel;
        var info = evalRes.byUid[it.uid];

        ctx.save();
        if (isDraggingThis) ctx.globalAlpha = 0.32;

        for (var sy = 0; sy < sh.length; sy++) {
          for (var sx = 0; sx < sh[sy].length; sx++) {
            if (!sh[sy][sx]) continue;
            var bx = pad + (it.x + sx) * cell;
            var by = pad + (it.y + sy) * cell;
            var hasL = sx > 0 && sh[sy][sx - 1];
            var hasR = sx + 1 < sh[sy].length && sh[sy][sx + 1];
            var hasT = sy > 0 && sh[sy - 1][sx];
            var hasB = sy + 1 < sh.length && sh[sy + 1][sx];
            var x0 = bx + (hasL ? 0 : 2);
            var y0 = by + (hasT ? 0 : 2);
            var x1 = bx + cell - (hasR ? 0 : 2);
            var y1 = by + cell - (hasB ? 0 : 2);
            ctx.fillStyle = rm.bg;
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          }
        }

        ctx.strokeStyle = isSel ? '#f59e0b' : rm.border;
        ctx.lineWidth = isSel ? 3 : 2.2;
        ctx.beginPath();
        for (var sy2 = 0; sy2 < sh.length; sy2++) {
          for (var sx2 = 0; sx2 < sh[sy2].length; sx2++) {
            if (!sh[sy2][sx2]) continue;
            var ex = pad + (it.x + sx2) * cell;
            var ey = pad + (it.y + sy2) * cell;
            var eL = sx2 > 0 && sh[sy2][sx2 - 1];
            var eR = sx2 + 1 < sh[sy2].length && sh[sy2][sx2 + 1];
            var eT = sy2 > 0 && sh[sy2 - 1][sx2];
            var eB = sy2 + 1 < sh.length && sh[sy2 + 1][sx2];
            if (!eT) { ctx.moveTo(ex + (eL ? 0 : 2), ey + 2); ctx.lineTo(ex + cell - (eR ? 0 : 2), ey + 2); }
            if (!eB) { ctx.moveTo(ex + (eL ? 0 : 2), ey + cell - 2); ctx.lineTo(ex + cell - (eR ? 0 : 2), ey + cell - 2); }
            if (!eL) { ctx.moveTo(ex + 2, ey + (eT ? 0 : 2)); ctx.lineTo(ex + 2, ey + cell - (eB ? 0 : 2)); }
            if (!eR) { ctx.moveTo(ex + cell - 2, ey + (eT ? 0 : 2)); ctx.lineTo(ex + cell - 2, ey + cell - (eB ? 0 : 2)); }
          }
        }
        ctx.stroke();

        var centerX = pad + (it.x + sh[0].length * 0.5) * cell;
        var centerY = pad + (it.y + sh.length * 0.5) * cell;
        var iconSz = Math.min(sh[0].length, sh.length) * cell * 0.60;
        Icons.drawItemIcon(ctx, def.icon, centerX, centerY - 4, iconSz);

        ctx.fillStyle = rm.text;
        ctx.font = '800 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(def.shortName, centerX, pad + (it.y + sh.length) * cell - 3);

        if (info && info.bonusPct !== 0) {
          var badgeTxt = info.bonusPct > 0 ? ('+' + Math.round(info.bonusPct * 100) + '%') : (Math.round(info.bonusPct * 100) + '%');
          ctx.fillStyle = info.bonusPct > 0 ? '#d97706' : '#15803d';
          ctx.fillRect(pad + it.x * cell + 3, pad + it.y * cell + 3, 28, 13);
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 9px sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(badgeTxt, pad + it.x * cell + 5, pad + it.y * cell + 5);
        }
        if (isSel && sel.pendingRot) {
          var rotSh = rotateShape(def.shape, sel.rot);
          var pendTxt = '转' + rotSh[0].length + '×' + rotSh.length;
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(pad + (it.x + sh[0].length) * cell - 34, pad + it.y * cell + 3, 31, 14);
          ctx.fillStyle = '#1b2432';
          ctx.font = '900 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pendTxt, pad + (it.x + sh[0].length) * cell - 18.5, pad + it.y * cell + 10);
        }
        ctx.restore();
      }

      // 邻格羁绊连线
      for (var l = 0; l < evalRes.links.length; l++) {
        var lk = evalRes.links[l];
        var lx1 = pad + lk.x1 * cell;
        var ly1 = pad + lk.y1 * cell;
        var lx2 = pad + lk.x2 * cell;
        var ly2 = pad + lk.y2 * cell;
        var mx = (lx1 + lx2) * 0.5;
        var my = (ly1 + ly2) * 0.5;
        ctx.strokeStyle = lk.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx1, ly1);
        ctx.lineTo(lx2, ly2);
        ctx.stroke();

        ctx.fillStyle = lk.color;
        ctx.beginPath();
        ctx.arc(mx, my, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lk.bonus > 0 ? '+' : '-', mx, my + 0.5);
      }

      // 拖拽/悬停预览虚影
      if (sel && hoverCell) {
        var sDef = Data.LOOT_BY_ID[sel.itemId];
        if (sDef) {
          var sSh = rotateShape(sDef.shape, sel.rot);
          var tx = hoverCell.x - (drag.active ? drag.grabCellX : 0);
          var ty = hoverCell.y - (drag.active ? drag.grabCellY : 0);
          var ok = canPlace(bagRef, sSh, tx, ty, sel.source === 'bag' ? sel.uid : null);
          ctx.fillStyle = ok ? 'rgba(18, 131, 111, 0.36)' : 'rgba(220, 38, 38, 0.36)';
          ctx.strokeStyle = ok ? '#0f766e' : '#b91c1c';
          ctx.lineWidth = 2.4;
          for (var py = 0; py < sSh.length; py++) {
            for (var px = 0; px < sSh[py].length; px++) {
              if (!sSh[py][px]) continue;
              var gx = tx + px;
              var gy = ty + py;
              if (gx < 0 || gy < 0 || gx >= bagRef.cols || gy >= bagRef.rows) continue;
              ctx.fillRect(pad + gx * cell + 2, pad + gy * cell + 2, cell - 4, cell - 4);
              ctx.strokeRect(pad + gx * cell + 2, pad + gy * cell + 2, cell - 4, cell - 4);
            }
          }
          if (drag.active && drag.moved) {
            var pCx = pad + (tx + sSh[0].length * 0.5) * cell;
            var pCy = pad + (ty + sSh.length * 0.5) * cell;
            Icons.drawItemIcon(ctx, sDef.icon, pCx, pCy, Math.min(sSh[0].length, sSh.length) * cell * 0.55);
          }
        }
      }
    }

    function renderCrateStrip() {
      if (!activeCrate) {
        elCrateWrap.classList.add('is-hidden');
        elBtnAuto.classList.add('is-hidden');
        return;
      }
      elCrateWrap.classList.remove('is-hidden');
      var hasUnpacked = activeCrate.loot.length > 0;
      if (hasUnpacked) elBtnAuto.classList.remove('is-hidden');
      else elBtnAuto.classList.add('is-hidden');
      elCrateTitle.textContent = activeCrate.label + '（点击直接拿取）';
      elCrateList.innerHTML = '';

      if (activeCrate.loot.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'crate-empty';
        empty.textContent = '已掏空！快关包跑路！';
        elCrateList.appendChild(empty);
        return;
      }

      for (var i = 0; i < activeCrate.loot.length; i++) {
        (function (entry) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'crate-card';
          if (!entry.revealed) {
            btn.className += ' is-scanning';
            btn.disabled = true;
            btn.textContent = '扫货中...';
            elCrateList.appendChild(btn);
            return;
          }
          var def = Data.LOOT_BY_ID[entry.itemId];
          var rm = Data.RARITY_META[def.rarity] || Data.RARITY_META.common;
          btn.style.background = rm.bg;
          btn.style.borderColor = rm.border;
          if (sel && sel.source === 'crate' && sel.uid === entry.uid) {
            btn.className += ' is-selected';
          }
          btn.appendChild(makeIconCanvas(entry.itemId, 32));
          var meta = document.createElement('span');
          meta.className = 'crate-card-meta';
          meta.innerHTML = '<strong>' + def.shortName + '</strong><em>¥' + def.value + ' · ' + def.shape[0].length + '×' + def.shape.length + '</em>';
          btn.appendChild(meta);

          btn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            var nowMs = performance.now();
            if (nowMs - lastCratePickMs < 180) return;
            lastCratePickMs = nowMs;
            if (sel && sel.source === 'crate' && sel.uid === entry.uid) {
              rotateSelected();
              return;
            }
            if (tryAutoPackCrateItem(entry, true)) {
              renderAll();
            } else {
              sel = { source: 'crate', uid: entry.uid, itemId: entry.itemId, rot: 0, pendingRot: false };
              if (opts.audio) opts.audio.playPackPick();
              if (opts.onToast) opts.onToast('格子满啦！点「旋转」转向或丢掉杂物腾位');
              renderAll();
            }
          });
          elCrateList.appendChild(btn);
        })(activeCrate.loot[i]);
      }
    }

    function renderSafeSlot() {
      var used = safeUsedCells(bagRef);
      elSafeTitle.textContent = '安全箱 ' + used + '/' + bagRef.safeCap + '格';
      elSafeSlot.innerHTML = '';
      if (bagRef.safeItems.length === 0) {
        elSafeSlot.className = 'safe-slot';
        if (sel && sel.source !== 'safe') {
          var previewPlan = planSafeMoveOrSwap(bagRef, sel);
          if (previewPlan.ok) {
            elSafeSlot.className = 'safe-slot is-drop-ok';
            elSafeSlot.textContent = '点此锁入(保60%)';
          } else {
            elSafeSlot.textContent = '需≤' + bagRef.safeCap + '格物品';
          }
        } else {
          elSafeSlot.textContent = '空 (阵亡保60%)';
        }
        return;
      }
      elSafeSlot.className = 'safe-slot is-filled';
      for (var i = 0; i < bagRef.safeItems.length; i++) {
        (function (si) {
          var def = Data.LOOT_BY_ID[si.itemId];
          var row = document.createElement('div');
          row.className = 'safe-mini-item' + (sel && sel.source === 'safe' && sel.uid === si.uid ? ' is-selected' : '');
          row.appendChild(makeIconCanvas(si.itemId, 24));
          var span = document.createElement('span');
          span.textContent = def.shortName;
          row.appendChild(span);
          row.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (sel && sel.source !== 'safe') {
              moveSelectedToSafe();
              return;
            }
            sel = { source: 'safe', uid: si.uid, itemId: si.itemId, rot: 0, pendingRot: false };
            if (opts.audio) opts.audio.playPackPick();
            renderAll();
          });
          elSafeSlot.appendChild(row);
        })(bagRef.safeItems[i]);
      }
    }

    function renderSelectionAndSynergy(evalRes) {
      elTotalVal.textContent = '当前身价 ¥' + evalRes.totalValue + '（' + evalRes.usedCells + '/' + evalRes.totalCells + '格）';

      elSynergyBar.innerHTML = '';
      var seenNames = Object.create(null);
      var count = 0;
      for (var i = 0; i < evalRes.links.length; i++) {
        var lk = evalRes.links[i];
        if (seenNames[lk.name]) continue;
        seenNames[lk.name] = true;
        count++;
        var tag = document.createElement('span');
        tag.className = 'syn-pill';
        tag.style.background = lk.color;
        tag.textContent = lk.name + (lk.bonus > 0 ? (' +' + Math.round(lk.bonus * 100) + '%') : (' ' + Math.round(lk.bonus * 100) + '%'));
        elSynergyBar.appendChild(tag);
      }
      if (count === 0) {
        var tip = document.createElement('span');
        tip.className = 'syn-hint';
        tip.textContent = '直接拖动物品换位！「基础白T/特价外卖」贴「大红」+35%，远离丝瓜汤！';
        elSynergyBar.appendChild(tip);
      }

      if (!sel) {
        elInfoTitle.textContent = '拖动换位 · 点「旋转」转向';
        elInfoDesc.textContent = '拖动或点选后点右侧安全箱即可锁死大红（绝不误删）！';
        elBtnDrop.classList.add('is-hidden');
        if (elBtnRotate) {
          if (elBtnRotateLabel) elBtnRotateLabel.textContent = '旋转 90°';
          elBtnRotate.className = 'bag-rotate-btn';
        }
        return;
      }

      var def = Data.LOOT_BY_ID[sel.itemId];
      var curShape = rotateShape(def.shape, sel.rot);
      var info = sel.source === 'bag' ? evalRes.byUid[sel.uid] : null;
      var valShow = info ? info.effectiveValue : def.value;
      elInfoTitle.textContent = def.name + ' · ¥' + valShow + ' (' + curShape[0].length + '×' + curShape.length + ')';
      elInfoDesc.textContent = sel.pendingRot
        ? ('已转向 ' + curShape[0].length + '×' + curShape.length + '：点击背包空位或拖动即可放入！')
        : def.desc;
      if (elBtnRotate) {
        if (elBtnRotateLabel) elBtnRotateLabel.textContent = '旋转 ' + curShape[0].length + '×' + curShape.length;
        elBtnRotate.className = 'bag-rotate-btn ' + (sel.pendingRot ? 'is-pending' : 'is-ready');
      }
      if (sel.source === 'crate') elBtnDrop.classList.add('is-hidden');
      else elBtnDrop.classList.remove('is-hidden');
    }

    function renderAll() {
      if (!bagRef || !isOpen()) return;
      var evalRes = evaluateBag(bagRef);
      renderCrateStrip();
      renderGridCanvas(evalRes);
      renderSafeSlot();
      renderSelectionAndSynergy(evalRes);
    }

    function hitCellFromEvent(e) {
      var rect = elGridCanvas.getBoundingClientRect();
      var lx = e.clientX - rect.left;
      var ly = e.clientY - rect.top;
      var gx = Math.floor((lx - gridMetrics.pad) / gridMetrics.cell);
      var gy = Math.floor((ly - gridMetrics.pad) / gridMetrics.cell);
      if (gx < 0 || gy < 0 || gx >= bagRef.cols || gy >= bagRef.rows) return null;
      return { x: gx, y: gy };
    }

    function findItemAtCell(gx, gy) {
      if (!bagRef) return null;
      for (var i = 0; i < bagRef.items.length; i++) {
        var it = bagRef.items[i];
        var def = Data.LOOT_BY_ID[it.itemId];
        var sh = rotateShape(def.shape, it.rot);
        var rx = gx - it.x;
        var ry = gy - it.y;
        if (ry >= 0 && ry < sh.length && rx >= 0 && rx < sh[0].length && sh[ry][rx]) {
          return it;
        }
      }
      return null;
    }

    elGridCanvas.addEventListener('pointerdown', function (e) {
      if (!isOpen() || !bagRef) return;
      if (e.button === 2) return;
      e.preventDefault();
      var cell = hitCellFromEvent(e);
      if (!cell) return;
      var hit = findItemAtCell(cell.x, cell.y);

      // 若已选中某物品且点的是空位，按当前旋转朝向直接放入（支持自动吸附空位）
      if (sel && !hit) {
        if (placeSelectedAt(cell.x, cell.y, true)) return;
      }

      if (hit) {
        var wasSameSel = !!(sel && sel.source === 'bag' && sel.uid === hit.uid);
        // 关键修复：再次按住已选中的物品准备拖动时，保留其待放旋转朝向 sel.rot，不重置回 hit.rot！
        var keepRot = wasSameSel ? sel.rot : hit.rot;
        var keepPending = wasSameSel ? !!sel.pendingRot : false;
        var hitDef = Data.LOOT_BY_ID[hit.itemId];
        var activeSh = hitDef ? rotateShape(hitDef.shape, keepRot) : [[1]];
        sel = { source: 'bag', uid: hit.uid, itemId: hit.itemId, rot: keepRot, pendingRot: keepPending };
        drag.active = true;
        drag.moved = false;
        drag.wasSameSel = wasSameSel;
        drag.overSafe = false;
        drag.pointerId = e.pointerId;
        drag.startX = e.clientX;
        drag.startY = e.clientY;
        drag.item = hit;
        drag.grabCellX = Math.max(0, Math.min(activeSh[0].length - 1, cell.x - hit.x));
        drag.grabCellY = Math.max(0, Math.min(activeSh.length - 1, cell.y - hit.y));
        hoverCell = cell;
        try { elGridCanvas.setPointerCapture(e.pointerId); } catch (_) {}
        if (!wasSameSel && opts.audio) opts.audio.playPackPick();
        renderAll();
      } else if (sel) {
        if (!placeSelectedAt(cell.x, cell.y, true) && opts.onToast) {
          opts.onToast('这里放不下，点右侧「旋转」转向或腾格');
        }
      }
    });

    elGridCanvas.addEventListener('contextmenu', function (e) {
      if (!isOpen() || !bagRef) return;
      e.preventDefault();
      rotateSelected();
    });

    elGridCanvas.addEventListener('pointermove', function (e) {
      if (!isOpen() || !bagRef) return;
      if (drag.active && e.pointerId === drag.pointerId) {
        if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 7) {
          drag.moved = true;
        }
        var overSafe = drag.moved && isOverSafeSlot(e.clientX, e.clientY);
        drag.overSafe = overSafe;
        updateSafeDropHighlight(overSafe);
        hoverCell = overSafe ? null : hitCellFromEvent(e);
        renderGridCanvas(evaluateBag(bagRef));
      } else if (sel && !drag.active) {
        hoverCell = hitCellFromEvent(e);
        renderGridCanvas(evaluateBag(bagRef));
      }
    });

    function finishDrag(e) {
      if (!drag.active || e.pointerId !== drag.pointerId) return;
      var wasMoved = drag.moved;
      var wasSameSel = drag.wasSameSel;
      var overSafe = wasMoved && isOverSafeSlot(e.clientX, e.clientY);
      var dropCell = overSafe ? null : hitCellFromEvent(e);
      var gxOffset = drag.grabCellX;
      var gyOffset = drag.grabCellY;
      drag.active = false;
      drag.moved = false;
      drag.wasSameSel = false;
      drag.overSafe = false;
      drag.pointerId = -1;
      clearSafeDropHighlight();

      if (overSafe && sel && sel.source !== 'safe') {
        // 拖至安全箱：合法锁入/互换；超格或无空位时原样退回，绝不删货！
        moveSelectedToSafe();
      } else if (wasMoved && dropCell && sel) {
        var tx = dropCell.x - gxOffset;
        var ty = dropCell.y - gyOffset;
        if (!placeSelectedAt(tx, ty, false)) {
          if (opts.audio) opts.audio.playPackPick();
          if (opts.onToast) opts.onToast('这里放不下，已退回原位（可点「旋转」转向）');
          hoverCell = null;
          renderAll();
        }
      } else if (wasMoved) {
        // 拖到网格外但非安全箱区域：原样弹回原位，绝不误删物品！
        if (opts.audio) opts.audio.playPackPick();
        if (opts.onToast) opts.onToast('已放回原位（丢弃请点「×丢弃」）');
        hoverCell = null;
        renderAll();
      } else if (!wasMoved && wasSameSel && sel) {
        // 再次轻点已选中物品 = 旋转 90°！
        rotateSelected();
      } else {
        hoverCell = null;
        renderAll();
      }
    }

    function cancelDrag(e) {
      if (!drag.active || e.pointerId !== drag.pointerId) return;
      drag.active = false;
      drag.moved = false;
      drag.wasSameSel = false;
      drag.overSafe = false;
      drag.pointerId = -1;
      hoverCell = null;
      clearSafeDropHighlight();
      renderAll();
    }

    elGridCanvas.addEventListener('pointerup', finishDrag);
    elGridCanvas.addEventListener('pointercancel', cancelDrag);

    if (elBtnRotate) {
      elBtnRotate.addEventListener('click', function () {
        if (!isOpen() || !bagRef) return;
        rotateSelected();
      });
    }

    elSafeSlot.addEventListener('click', function () {
      if (!bagRef) return;
      if (sel && sel.source !== 'safe') {
        moveSelectedToSafe();
      } else if (bagRef.safeItems.length === 0 && opts.onToast) {
        opts.onToast('拖动物品至此或点选后再点这里锁进安全箱');
      }
    });

    elBtnDrop.addEventListener('click', function (ev) {
      ev.stopPropagation();
      dropSelected();
    });
    elBtnAuto.addEventListener('click', function (ev) {
      ev.stopPropagation();
      autoPackAll();
    });
    elBtnClose.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (opts.audio) opts.audio.playUiClick();
      close();
    });
    if (overlay) {
      overlay.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
      overlay.addEventListener('pointerup', function (ev) { ev.stopPropagation(); });
    }

    function lockSelectedToSafe() {
      if (!isOpen() || !bagRef) return false;
      if (!sel && bagRef.items.length > 0) {
        // 自动挑选中最贵且能放进安全箱的背包物品
        var best = null;
        var bestVal = -1;
        for (var i = 0; i < bagRef.items.length; i++) {
          var it = bagRef.items[i];
          var def = Data.LOOT_BY_ID[it.itemId];
          if (!def) continue;
          if (itemCellSize(it.itemId) <= bagRef.safeCap && def.value > bestVal) {
            best = it;
            bestVal = def.value;
          }
        }
        if (best) {
          sel = { source: 'bag', uid: best.uid, itemId: best.itemId, rot: best.rot, pendingRot: false };
        }
      }
      if (!sel || sel.source === 'safe') {
        if (opts.onToast) opts.onToast('暂无可锁入安全箱的物品（安全箱上限 ' + bagRef.safeCap + ' 格）');
        return false;
      }
      return moveSelectedToSafe();
    }

    return {
      open: open,
      close: close,
      isOpen: isOpen,
      renderAll: renderAll,
      rotateSelected: rotateSelected,
      autoPackAll: autoPackAll,
      lockSelectedToSafe: lockSelectedToSafe,
      updateDangerMeter: updateDangerMeter
    };
  }

  global.RatBackpack = {
    rotateShape: rotateShape,
    countCells: countCells,
    createBag: createBag,
    canPlace: canPlace,
    findFirstFit: findFirstFit,
    evaluateBag: evaluateBag,
    makeIconCanvas: makeIconCanvas,
    createBackpackUI: createBackpackUI
  };
})(window);

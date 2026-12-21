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

  function isOneByOne(itemId) {
    var def = Data.LOOT_BY_ID[itemId];
    return !!(def && def.shape.length === 1 && def.shape[0].length === 1);
  }

  function createBag(cols, rows) {
    return {
      cols: cols,
      rows: rows,
      items: [], // { uid, itemId, x, y, rot }
      safeItem: null // { uid, itemId }
    };
  }

  function canPlace(bag, shape, gx, gy, ignoreUid) {
    var h = shape.length;
    var w = shape[0].length;
    if (gx < 0 || gy < 0 || gx + w > bag.cols || gy + h > bag.rows) return false;

    // 占格冲突检测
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

    // 收集所有正交相邻对（去重）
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
    if (bag.safeItem) {
      var sDef = Data.LOOT_BY_ID[bag.safeItem.itemId];
      if (sDef) {
        safeValue = sDef.value;
        totalWeight += sDef.weight * 0.35;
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
      hasRed: hasRed
    };
  }

  // 把图标渲染为离屏小 Canvas（用于背包和箱子面板，零外链零文字图标偏差）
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

  // 互动背包 & 开箱理包面板控制器
  function createBackpackUI(opts) {
    var overlay = document.getElementById('overlay-bag');
    var elCrateWrap = document.getElementById('bag-crate-wrap');
    var elCrateTitle = document.getElementById('bag-crate-title');
    var elCrateList = document.getElementById('bag-crate-list');
    var elGridCanvas = document.getElementById('bag-grid-canvas');
    var elSafeSlot = document.getElementById('bag-safe-slot');
    var elInfoTitle = document.getElementById('bag-sel-title');
    var elInfoDesc = document.getElementById('bag-sel-desc');
    var elSynergyBar = document.getElementById('bag-synergy-bar');
    var elDangerBar = document.getElementById('bag-danger-fill');
    var elDangerText = document.getElementById('bag-danger-text');
    var elTotalVal = document.getElementById('bag-total-val');
    var elBtnRotate = document.getElementById('btn-bag-rotate');
    var elBtnSafe = document.getElementById('btn-bag-safe');
    var elBtnDrop = document.getElementById('btn-bag-drop');
    var elBtnAuto = document.getElementById('btn-bag-auto');
    var elBtnClose = document.getElementById('btn-bag-close');

    var bagRef = null;
    var activeCrate = null;
    // selection: { source: 'bag'|'crate'|'safe', uid, itemId, rot }
    var sel = null;
    var hoverCell = null;
    var gridMetrics = { cell: 48, pad: 8, w: 240, h: 180, dpr: 1 };

    function isOpen() {
      return !overlay.classList.contains('is-hidden');
    }

    function open(bag, crate) {
      bagRef = bag;
      activeCrate = crate || null;
      sel = null;
      hoverCell = null;
      overlay.classList.remove('is-hidden');
      overlay.setAttribute('aria-hidden', 'false');
      renderAll();
    }

    function close() {
      overlay.classList.add('is-hidden');
      overlay.setAttribute('aria-hidden', 'true');
      sel = null;
      hoverCell = null;
      activeCrate = null;
      if (opts.onClose) opts.onClose();
    }

    function updateDangerMeter(dangerPct, statusText) {
      if (!isOpen()) return;
      elDangerBar.style.width = Math.max(0, Math.min(100, dangerPct)) + '%';
      elDangerBar.className = 'danger-fill' + (dangerPct > 65 ? ' is-hot' : (dangerPct > 30 ? ' is-warn' : ''));
      elDangerText.textContent = statusText;
    }

    function tryAutoPackCrateItem(crateEntry) {
      if (!bagRef || !crateEntry || !crateEntry.revealed) return false;
      var def = Data.LOOT_BY_ID[crateEntry.itemId];
      // 若是 1x1 大红且裤兜安全箱空着，优先塞进安全箱！
      if (def && def.rarity === 'red' && isOneByOne(crateEntry.itemId) && !bagRef.safeItem) {
        bagRef.safeItem = { uid: crateEntry.uid, itemId: crateEntry.itemId };
        removeFromCrate(crateEntry.uid);
        if (opts.audio) opts.audio.playPackPlace(1);
        if (opts.onToast) opts.onToast('1×1 大红已锁进裤兜安全箱！');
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
      var after = evaluateBag(bagRef).synergyValueDelta;
      if (opts.audio) opts.audio.playPackPlace(after - before);
      if (opts.onChanged) opts.onChanged();
      return true;
    }

    function removeFromCrate(uid) {
      if (!activeCrate) return;
      for (var i = 0; i < activeCrate.loot.length; i++) {
        if (activeCrate.loot[i].uid === uid) {
          activeCrate.loot.splice(i, 1);
          return;
        }
      }
    }

    function autoPackAll() {
      if (!bagRef || !activeCrate) return;
      // 按单格价值降序塞包
      var candidates = [];
      for (var i = 0; i < activeCrate.loot.length; i++) {
        var e = activeCrate.loot[i];
        if (!e.revealed) continue;
        var def = Data.LOOT_BY_ID[e.itemId];
        if (!def) continue;
        // 丝瓜汤负收益，一键塞包默认最后考虑甚至跳过低价值陷阱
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
        opts.onToast('背包格子不够啦！先点包内杂物丢弃或手动旋转腾格');
      }
      renderAll();
    }

    function placeSelectedAt(gx, gy) {
      if (!bagRef || !sel) return false;
      var def = Data.LOOT_BY_ID[sel.itemId];
      if (!def) return false;
      var sh = rotateShape(def.shape, sel.rot);
      var ignoreUid = sel.source === 'bag' ? sel.uid : null;
      if (!canPlace(bagRef, sh, gx, gy, ignoreUid)) {
        if (opts.onToast) opts.onToast('这里塞不下，点「旋转」或腾出空位试试');
        return false;
      }

      var before = evaluateBag(bagRef).synergyValueDelta;
      if (sel.source === 'bag') {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            bagRef.items[i].x = gx;
            bagRef.items[i].y = gy;
            bagRef.items[i].rot = sel.rot;
            break;
          }
        }
      } else if (sel.source === 'crate') {
        bagRef.items.push({
          uid: sel.uid,
          itemId: sel.itemId,
          x: gx,
          y: gy,
          rot: sel.rot
        });
        removeFromCrate(sel.uid);
      } else if (sel.source === 'safe') {
        bagRef.items.push({
          uid: sel.uid,
          itemId: sel.itemId,
          x: gx,
          y: gy,
          rot: sel.rot
        });
        bagRef.safeItem = null;
      }
      var after = evaluateBag(bagRef).synergyValueDelta;
      if (opts.audio) opts.audio.playPackPlace(after - before);
      sel = null;
      if (opts.onChanged) opts.onChanged();
      renderAll();
      return true;
    }

    function rotateSelected() {
      if (!sel) return;
      sel.rot = (sel.rot + 1) % 4;
      if (opts.audio) opts.audio.playUiClick();
      // 若为包内已放置物品，先尝试原地旋转
      if (sel.source === 'bag' && bagRef) {
        for (var i = 0; i < bagRef.items.length; i++) {
          if (bagRef.items[i].uid === sel.uid) {
            var def = Data.LOOT_BY_ID[sel.itemId];
            var sh = rotateShape(def.shape, sel.rot);
            if (canPlace(bagRef, sh, bagRef.items[i].x, bagRef.items[i].y, sel.uid)) {
              bagRef.items[i].rot = sel.rot;
              if (opts.onChanged) opts.onChanged();
            }
            break;
          }
        }
      }
      renderAll();
    }

    function moveSelectedToSafe() {
      if (!bagRef || !sel || !isOneByOne(sel.itemId)) return;
      var prevSafe = bagRef.safeItem;
      if (sel.source === 'safe') return;

      // 若安全箱已有东西，先尝试退回背包或箱子
      if (prevSafe) {
        var fit = findFirstFit(bagRef, prevSafe.itemId, sel.source === 'bag' ? sel.uid : null);
        if (fit) {
          bagRef.items.push({ uid: prevSafe.uid, itemId: prevSafe.itemId, x: fit.x, y: fit.y, rot: fit.rot });
        } else if (activeCrate) {
          activeCrate.loot.push({ uid: prevSafe.uid, itemId: prevSafe.itemId, revealed: true });
        } else {
          if (opts.onToast) opts.onToast('背包已满，无法把原安全箱物品换出来');
          return;
        }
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

      bagRef.safeItem = { uid: sel.uid, itemId: sel.itemId };
      sel = null;
      if (opts.audio) opts.audio.playPackPlace(1);
      if (opts.onToast) opts.onToast('已锁进 1×1 裤兜安全箱，暴毙也不掉！');
      if (opts.onChanged) opts.onChanged();
      renderAll();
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
          activeCrate.loot.push({ uid: sel.uid, itemId: sel.itemId, revealed: true });
        }
      } else if (sel.source === 'safe') {
        if (activeCrate) {
          activeCrate.loot.push({ uid: sel.uid, itemId: sel.itemId, revealed: true });
        }
        bagRef.safeItem = null;
      } else {
        // crate item stays in crate, just deselect
        sel = null;
        renderAll();
        return;
      }
      sel = null;
      if (opts.audio) opts.audio.playPackDrop();
      if (opts.onChanged) opts.onChanged();
      renderAll();
    }

    function renderGridCanvas(evalRes) {
      if (!bagRef) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var maxW = Math.min(280, Math.max(200, (window.innerWidth || 390) - 66));
      var cell = Math.floor(Math.min(52, (maxW - 16) / bagRef.cols));
      if (bagRef.rows >= 4 && (window.innerHeight || 844) < 700) {
        cell = Math.min(cell, 40);
      }
      var pad = 8;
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

      // 蓝图网格底板
      ctx.fillStyle = '#efe7d4';
      ctx.fillRect(0, 0, cssW, cssH);

      for (var y = 0; y < bagRef.rows; y++) {
        for (var x = 0; x < bagRef.cols; x++) {
          var cx = pad + x * cell;
          var cy = pad + y * cell;
          ctx.fillStyle = '#faf5e8';
          ctx.fillRect(cx + 1, cy + 1, cell - 2, cell - 2);
          ctx.strokeStyle = 'rgba(33, 75, 128, 0.25)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 1, cy + 1, cell - 2, cell - 2);
        }
      }

      // 绘制已放物品
      for (var i = 0; i < bagRef.items.length; i++) {
        var it = bagRef.items[i];
        var def = Data.LOOT_BY_ID[it.itemId];
        if (!def) continue;
        var sh = rotateShape(def.shape, it.rot);
        var rm = Data.RARITY_META[def.rarity] || Data.RARITY_META.common;
        var isSel = sel && sel.source === 'bag' && sel.uid === it.uid;
        var info = evalRes.byUid[it.uid];

        // 1. 无缝填充所有占据子格（多格物品形成完整一体块，无内部割裂竖线）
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
        // 2. 仅描物品外轮廓边（L形/2x2/2x3 均严丝合缝）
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

        // 图标居中画在包围盒里
        var centerX = pad + (it.x + sh[0].length * 0.5) * cell;
        var centerY = pad + (it.y + sh.length * 0.5) * cell;
        var iconSz = Math.min(sh[0].length, sh.length) * cell * 0.62;
        Icons.drawItemIcon(ctx, def.icon, centerX, centerY - 4, iconSz);

        // 物品短名与实算估值
        ctx.fillStyle = rm.text;
        ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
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
      }

      // 羁绊发光连线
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

      // 若正在手持选中项且有落点预览，绘制可放/冲突虚影
      if (sel && hoverCell) {
        var sDef = Data.LOOT_BY_ID[sel.itemId];
        if (sDef) {
          var sSh = rotateShape(sDef.shape, sel.rot);
          var ok = canPlace(bagRef, sSh, hoverCell.x, hoverCell.y, sel.source === 'bag' ? sel.uid : null);
          ctx.fillStyle = ok ? 'rgba(22, 143, 122, 0.36)' : 'rgba(220, 38, 38, 0.36)';
          ctx.strokeStyle = ok ? '#0f766e' : '#b91c1c';
          ctx.lineWidth = 2;
          for (var py = 0; py < sSh.length; py++) {
            for (var px = 0; px < sSh[py].length; px++) {
              if (!sSh[py][px]) continue;
              var gx = hoverCell.x + px;
              var gy = hoverCell.y + py;
              if (gx < 0 || gy < 0 || gx >= bagRef.cols || gy >= bagRef.rows) continue;
              ctx.fillRect(pad + gx * cell + 2, pad + gy * cell + 2, cell - 4, cell - 4);
              ctx.strokeRect(pad + gx * cell + 2, pad + gy * cell + 2, cell - 4, cell - 4);
            }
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
      elBtnAuto.classList.remove('is-hidden');
      elCrateTitle.textContent = activeCrate.label + '（点击物品塞入背包）';
      elCrateList.innerHTML = '';

      if (activeCrate.loot.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'crate-empty';
        empty.textContent = '箱子已搜空！快关闭跑路！';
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
            btn.textContent = '搜寻显形中...';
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
          btn.appendChild(makeIconCanvas(entry.itemId, 34));
          var meta = document.createElement('span');
          meta.className = 'crate-card-meta';
          meta.innerHTML = '<strong>' + def.shortName + '</strong><em>¥' + def.value + ' · ' + def.shape[0].length + '×' + def.shape.length + '</em>';
          btn.appendChild(meta);

          btn.addEventListener('click', function () {
            if (tryAutoPackCrateItem(entry)) {
              renderAll();
            } else {
              sel = { source: 'crate', uid: entry.uid, itemId: entry.itemId, rot: 0 };
              if (opts.audio) opts.audio.playUiClick();
              if (opts.onToast) opts.onToast('背包满了！点包内物品丢弃，或旋转后点空格塞入');
              renderAll();
            }
          });
          elCrateList.appendChild(btn);
        })(activeCrate.loot[i]);
      }
    }

    function renderSafeSlot() {
      elSafeSlot.innerHTML = '';
      if (bagRef && bagRef.safeItem) {
        var def = Data.LOOT_BY_ID[bagRef.safeItem.itemId];
        elSafeSlot.className = 'safe-slot is-filled' + (sel && sel.source === 'safe' ? ' is-selected' : '');
        elSafeSlot.appendChild(makeIconCanvas(bagRef.safeItem.itemId, 36));
        var txt = document.createElement('span');
        txt.className = 'safe-slot-txt';
        txt.textContent = def.shortName + ' ¥' + def.value;
        elSafeSlot.appendChild(txt);
      } else {
        elSafeSlot.className = 'safe-slot';
        elSafeSlot.textContent = '空 (可锁1×1)';
      }
    }

    function renderSelectionAndSynergy(evalRes) {
      elTotalVal.textContent = '当前身价 ¥' + evalRes.totalValue + '（' + evalRes.usedCells + '/' + evalRes.totalCells + '格）';

      // 展示激活羁绊标签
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
        tip.textContent = '小窍门：把「基础白T/拼好饭」贴在「大红/哭哭马」旁可触发 +35% 增值！';
        elSynergyBar.appendChild(tip);
      }

      if (!sel) {
        elInfoTitle.textContent = '点选物品可移动 / 旋转 / 丢弃';
        elInfoDesc.textContent = '丝瓜汤会令邻格降价 15%，记得扔掉；1×1 大红优先塞进裤兜安全箱！';
        elBtnRotate.disabled = true;
        elBtnSafe.disabled = true;
        elBtnDrop.disabled = true;
        return;
      }

      var def = Data.LOOT_BY_ID[sel.itemId];
      var info = sel.source === 'bag' ? evalRes.byUid[sel.uid] : null;
      var valShow = info ? info.effectiveValue : def.value;
      elInfoTitle.textContent = def.name + ' · ¥' + valShow + '（' + (sel.source === 'crate' ? '点网格放置' : '点空位可移动') + '）';
      elInfoDesc.textContent = def.desc;
      elBtnRotate.disabled = false;
      elBtnSafe.disabled = !isOneByOne(sel.itemId) || sel.source === 'safe';
      elBtnDrop.disabled = sel.source === 'crate';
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

    elGridCanvas.addEventListener('pointermove', function (e) {
      if (!isOpen() || !sel || !bagRef) return;
      hoverCell = hitCellFromEvent(e);
      renderGridCanvas(evaluateBag(bagRef));
    });

    elGridCanvas.addEventListener('pointerdown', function (e) {
      if (!isOpen() || !bagRef) return;
      e.preventDefault();
      var cell = hitCellFromEvent(e);
      if (!cell) return;
      var hit = findItemAtCell(cell.x, cell.y);

      if (sel) {
        // 点了自己则原地取消或直接尝试在目标格放置
        if (hit && sel.source === 'bag' && hit.uid === sel.uid) {
          sel = null;
          hoverCell = null;
          renderAll();
          return;
        }
        // 先试着放到所点击的格子里
        if (placeSelectedAt(cell.x, cell.y)) return;
        // 如果点击的是另一个包内物品，切换选中它
        if (hit) {
          sel = { source: 'bag', uid: hit.uid, itemId: hit.itemId, rot: hit.rot };
          hoverCell = null;
          if (opts.audio) opts.audio.playUiClick();
          renderAll();
        }
      } else if (hit) {
        sel = { source: 'bag', uid: hit.uid, itemId: hit.itemId, rot: hit.rot };
        hoverCell = null;
        if (opts.audio) opts.audio.playUiClick();
        renderAll();
      }
    });

    elSafeSlot.addEventListener('click', function () {
      if (!bagRef) return;
      if (sel && isOneByOne(sel.itemId) && sel.source !== 'safe') {
        moveSelectedToSafe();
      } else if (bagRef.safeItem) {
        sel = { source: 'safe', uid: bagRef.safeItem.uid, itemId: bagRef.safeItem.itemId, rot: 0 };
        if (opts.audio) opts.audio.playUiClick();
        renderAll();
      } else if (opts.onToast) {
        opts.onToast('裤兜安全箱可锁任意 1×1 贵重品（如满绩免考之心）');
      }
    });

    elBtnRotate.addEventListener('click', rotateSelected);
    elBtnSafe.addEventListener('click', moveSelectedToSafe);
    elBtnDrop.addEventListener('click', dropSelected);
    elBtnAuto.addEventListener('click', autoPackAll);
    elBtnClose.addEventListener('click', function () {
      if (opts.audio) opts.audio.playUiClick();
      close();
    });

    return {
      open: open,
      close: close,
      isOpen: isOpen,
      renderAll: renderAll,
      rotateSelected: rotateSelected,
      updateDangerMeter: updateDangerMeter
    };
  }

  global.RatBackpack = {
    rotateShape: rotateShape,
    countCells: countCells,
    isOneByOne: isOneByOne,
    createBag: createBag,
    canPlace: canPlace,
    findFirstFit: findFirstFit,
    evaluateBag: evaluateBag,
    makeIconCanvas: makeIconCanvas,
    createBackpackUI: createBackpackUI
  };
})(window);

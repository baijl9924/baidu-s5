(function (global) {
  'use strict';

  var MAX_PARTICLES = 96;
  var MAX_FLOATERS = 16;
  var DASH_ARC = Object.freeze([7, 5]);
  var DASH_INTRO = Object.freeze([5, 4]);
  var DASH_NONE = Object.freeze([]);

  function estimateBadgeWidth(text) {
    var w = 0;
    for (var i = 0; i < text.length; i++) {
      w += text.charCodeAt(i) > 255 ? 12.6 : 7.4;
    }
    return Math.max(70, Math.round(w + 22));
  }

  function MochiRenderer() {
    this.particles = [];
    for (var i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'steam',
        x: 0, y: 0, vx: 0, vy: 0,
        size: 10, life: 0, maxLife: 1,
        color: '#FFFDF5', rot: 0, vrot: 0
      });
    }
    this.floaters = [];
    for (var j = 0; j < MAX_FLOATERS; j++) {
      this.floaters.push({
        active: false,
        text: '',
        x: 0, y: 0, vy: -22,
        life: 0, maxLife: 1.2,
        color: '#7A3E12',
        badgeW: 96
      });
    }
    this.fanSwing = 0;
    this.bellBounce = 0;
    this.comboPop = 0;
    this.lastLayout = null;
    this._introHintVisible = false;
  }

  MochiRenderer.prototype.clearEffects = function () {
    for (var i = 0; i < MAX_PARTICLES; i++) this.particles[i].active = false;
    for (var j = 0; j < MAX_FLOATERS; j++) this.floaters[j].active = false;
    this.fanSwing = 0;
    this.bellBounce = 0;
    this.comboPop = 0;
  };

  MochiRenderer.prototype.spawnParticle = function (kind, x, y, vx, vy, size, maxLife, color) {
    for (var i = 0; i < MAX_PARTICLES; i++) {
      var p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x; p.y = y;
        p.vx = vx; p.vy = vy;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.color = color || '#FFFDF5';
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = (Math.random() - 0.5) * 4;
        return;
      }
    }
  };

  MochiRenderer.prototype.spawnSteamBurst = function (x, y, count) {
    var n = count || 8;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      var spd = 28 + Math.random() * 44;
      this.spawnParticle('steam', x, y, Math.cos(a) * spd, Math.sin(a) * spd - 26, 16 + Math.random() * 14, 0.55 + Math.random() * 0.35);
    }
  };

  MochiRenderer.prototype.spawnSparkleBurst = function (x, y, count, color) {
    var n = count || 10;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      var spd = 38 + Math.random() * 68;
      this.spawnParticle('sparkle', x, y, Math.cos(a) * spd, Math.sin(a) * spd - 20, 12 + Math.random() * 10, 0.5 + Math.random() * 0.35, color || '#FFE47A');
    }
  };

  MochiRenderer.prototype.spawnKinakoRain = function (cx, cy, radius) {
    for (var i = 0; i < 36; i++) {
      var x = cx + (Math.random() - 0.5) * radius * 2.1;
      var y = cy - radius * 1.1 - Math.random() * 60;
      this.spawnParticle('kinako', x, y, (Math.random() - 0.5) * 20, 65 + Math.random() * 55, 3 + Math.random() * 3.5, 0.85 + Math.random() * 0.45, '#D49A42');
    }
  };

  MochiRenderer.prototype.spawnSweatBurst = function (x, y, count) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      var spd = 45 + Math.random() * 35;
      this.spawnParticle('sweat', x, y, Math.cos(a) * spd, Math.sin(a) * spd, 4.5, 0.45, '#86C9E8');
    }
  };

  MochiRenderer.prototype.spawnHeartBurst = function (x, y, count) {
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      var vx = (Math.random() - 0.5) * 34;
      var vy = -38 - Math.random() * 28;
      this.spawnParticle('heart', x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 10, vx, vy, 8 + Math.random() * 3.5, 0.8 + Math.random() * 0.3, '#E86E7A');
    }
  };

  // 垂直防撞槽飘字队列：自动锚定至炭炉上方清晰气泡区，绝不叠在双耳上或同坐标重影
  MochiRenderer.prototype.spawnFloater = function (text, x, y, color, keepLocalY) {
    var lay = this.lastLayout;
    var badgeW = estimateBadgeWidth(text);
    var fx = x;
    var fy = y;

    if (lay) {
      var minX = badgeW * 0.5 + 10;
      var maxX = Math.max(minX, lay.w - badgeW * 0.5 - 10);
      fx = Math.max(minX, Math.min(maxX, fx));

      // 非底部纸扇专属提示时，分层锚定至引导胶囊上方清晰飘字带（避开两行手机 HUD、胶囊与炭炉顶沿）
      var minHudY = lay.isMobileLandscape ? 46 : (lay.w <= 420 ? 98 : 66);
      if (!keepLocalY) {
        var outerTop = lay.grillOuterTop || (lay.grillY - lay.grillR * 1.14);
        var guideTop = Math.max(minHudY + 20, outerTop - 30);
        var floaterLaneY = (this._introHintVisible && lay.isDesktopWide && !lay.isMobileLandscape) ? (guideTop - 22) : (outerTop - 20);
        if (floaterLaneY < minHudY) floaterLaneY = minHudY;
        if (fy > floaterLaneY) fy = floaterLaneY;
        if (Math.abs(fx - lay.grillX) < lay.grillR * 0.9) {
          fx = Math.max(minX, Math.min(maxX, lay.grillX));
        }
      }
      if (fy < minHudY) fy = minHudY;
    }

    // 垂直防撞槽（自动上错 27px，杜绝同时触发多个事件时文字撞车）
    var floorY = lay && lay.isMobileLandscape ? 46 : (lay && lay.w <= 420 ? 96 : 62);
    for (var pass = 0; pass < 6; pass++) {
      var collided = false;
      for (var k = 0; k < MAX_FLOATERS; k++) {
        var other = this.floaters[k];
        if (!other.active) continue;
        if (Math.abs(other.x - fx) < (other.badgeW + badgeW) * 0.44 && Math.abs(other.y - fy) < 27) {
          fy = other.y - 27;
          collided = true;
        }
      }
      if (!collided) break;
    }
    if (fy < floorY) fy = floorY;

    // 查找空闲槽或回收最旧槽
    var slot = null;
    var oldestLife = Infinity;
    for (var i = 0; i < MAX_FLOATERS; i++) {
      var f = this.floaters[i];
      if (!f.active) {
        slot = f;
        break;
      }
      if (f.life < oldestLife) {
        oldestLife = f.life;
        slot = f;
      }
    }
    if (!slot) return;
    slot.active = true;
    slot.text = text;
    slot.x = fx;
    slot.y = fy;
    slot.vy = -18;
    slot.life = 1.25;
    slot.maxLife = 1.25;
    slot.color = color || '#8A3E14';
    slot.badgeW = badgeW;
  };

  MochiRenderer.prototype.updateEffects = function (dt) {
    if (this.fanSwing > 0) this.fanSwing = Math.max(0, this.fanSwing - dt * 3.2);
    if (this.bellBounce > 0) this.bellBounce = Math.max(0, this.bellBounce - dt * 3.8);
    if (this.comboPop > 0) this.comboPop = Math.max(0, this.comboPop - dt * 4.2);

    for (var i = 0; i < MAX_PARTICLES; i++) {
      var p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.kind === 'steam') {
        p.vx *= 0.96;
        p.vy -= 14 * dt;
        p.size += 16 * dt;
      } else if (p.kind === 'sweat' || p.kind === 'crumb') {
        p.vy += 170 * dt;
      } else if (p.kind === 'sparkle') {
        p.vx *= 0.94;
        p.vy *= 0.94;
      } else if (p.kind === 'heart') {
        p.vx *= 0.95;
        p.vy *= 0.97;
      }
    }

    for (var j = 0; j < MAX_FLOATERS; j++) {
      var f = this.floaters[j];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= 0.95;
    }
  };

  // 双端零遮挡刚性布局计算器（含移动端横屏原生自适应、桌面矮窗与 375x667 零撞车）
  MochiRenderer.prototype.computeLayout = function (w, h) {
    var isDesktopWide = w > h * 1.15;
    var isMobileLandscape = isDesktopWide && h <= 460;
    var isShortWide = isDesktopWide && h <= 560;
    var isCoarsePointer = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
    var showKeyHints = !isCoarsePointer && w >= 900;
    var safeTop = isMobileLandscape ? 44 : 54;
    var safeBottom = isMobileLandscape ? 14 : 90;
    var usableH = Math.max(220, h - safeTop - safeBottom);

    var layout = {
      w: w,
      h: h,
      isDesktopWide: isDesktopWide,
      isMobileLandscape: isMobileLandscape,
      isShortWide: isShortWide,
      showKeyHints: showKeyHints,
      grillX: w * 0.5,
      grillY: safeTop + usableH * 0.44,
      grillR: 108,
      scale: 1,
      fan: { x: 46, y: h - safeBottom - 36, r: 30 },
      bell: { x: w - 48, y: safeTop + usableH * 0.44, r: 30 },
      dishes: [],
      finisherNori: { x: 0, y: 0, w: 98, h: 32 },
      finisherKinako: { x: 0, y: 0, w: 98, h: 32 }
    };

    var ingredients = global.MochiData.INGREDIENTS;

    if (isMobileLandscape) {
      // 移动端横屏（844x390 / 896x414 / 667x375）：左扇、中炭炉、右铃、底 5 碟，全高舒展零遮挡
      var mDishR = Math.max(19, Math.min(24, h * 0.056));
      var mDishY = h - safeBottom - mDishR - 15;
      var mStageBot = mDishY - mDishR - 20;
      var mStageTop = safeTop + 6;
      var mStageH = Math.max(170, mStageBot - mStageTop);
      layout.grillR = Math.max(66, Math.min(92, mStageH * 0.37, w * 0.13));
      layout.grillX = w * 0.5;
      layout.grillY = mStageTop + mStageH * 0.50;
      layout.scale = layout.grillR / 114;

      var mSideOff = Math.min(w * 0.25, layout.grillR + 108);
      layout.fan = {
        x: Math.max(48, layout.grillX - mSideOff),
        y: layout.grillY + 2,
        r: Math.max(25, Math.min(32, layout.grillR * 0.34))
      };
      layout.bell = {
        x: Math.min(w - 58, layout.grillX + mSideOff),
        y: Math.max(safeTop + 42, layout.grillY - 6),
        r: Math.max(24, Math.min(30, layout.grillR * 0.32))
      };

      var mStep = Math.min(84, (w - 130) / 5.1);
      var mStartX = layout.grillX - mStep * 2;
      for (var mi = 0; mi < ingredients.length; mi++) {
        layout.dishes.push({
          id: ingredients[mi].id,
          ing: ingredients[mi],
          x: mStartX + mi * mStep,
          y: mDishY,
          r: mDishR
        });
      }

      var mfw = 100, mfh = 30;
      layout.finisherNori = {
        x: Math.max(10, layout.fan.x - mfw * 0.5),
        y: Math.min(mStageBot - mfh, layout.fan.y + layout.fan.r + 22),
        w: mfw,
        h: mfh
      };
      layout.finisherKinako = {
        x: Math.min(w - mfw - 10, layout.bell.x - mfw * 0.5),
        y: Math.min(mStageBot - mfh, layout.bell.y + layout.bell.r + 32),
        w: mfw,
        h: mfh
      };
    } else if (isDesktopWide) {
      // 桌面宽屏（1280x720 留足顶部飘字+胶囊分层空间；1280x500 矮窗完整露出呼吸糯叽全貌）
      var dishR = Math.max(21, Math.min(30, usableH * 0.062));
      var dishY = h - safeBottom - dishR - 18;
      var topClear = isShortWide ? 44 : 74;
      var maxGrillR = Math.min(isShortWide ? 88 : 116, (dishY - safeTop - dishR - topClear) * 0.46);
      layout.grillR = Math.max(74, maxGrillR);
      layout.grillX = w * 0.5;
      layout.grillY = safeTop + (dishY - dishR - 14 - safeTop) * (isShortWide ? 0.44 : 0.52);
      layout.scale = layout.grillR / 114;

      var sideOffset = Math.min(w * 0.27, layout.grillR + 132);
      layout.fan = {
        x: Math.max(66, layout.grillX - sideOffset),
        y: layout.grillY + 8,
        r: Math.max(30, Math.min(44, layout.grillR * 0.32))
      };
      layout.bell = {
        x: Math.min(w - 72, layout.grillX + sideOffset),
        y: layout.grillY + 4,
        r: Math.max(30, Math.min(42, layout.grillR * 0.30))
      };

      var step = Math.min(92, (w - 140) / 5.4);
      var startX = layout.grillX - step * 2;
      for (var i = 0; i < ingredients.length; i++) {
        layout.dishes.push({
          id: ingredients[i].id,
          ing: ingredients[i],
          x: startX + i * step,
          y: dishY,
          r: dishR
        });
      }

      var fw = 112, fh = 32;
      layout.finisherNori = { x: layout.bell.x - fw * 0.5, y: layout.bell.y + layout.bell.r + 36, w: fw, h: fh };
      layout.finisherKinako = { x: layout.bell.x - fw * 0.5, y: layout.bell.y + layout.bell.r + 74, w: fw, h: fh };
      if (layout.finisherKinako.y + fh > h - safeBottom) {
        layout.finisherNori = { x: layout.fan.x - fw * 0.5, y: layout.fan.y + layout.fan.r + 24, w: fw, h: fh };
        layout.finisherKinako = { x: layout.bell.x - fw * 0.5, y: layout.bell.y + layout.bell.r + 24, w: fw, h: fh };
      }
    } else {
      // 手机竖屏 & 平板竖屏（严格保障 375x667 左陶耳 >= 10px 屏边缝 & 右陶耳距黄铜铃 >= 12px）
      var isShortPortrait = h <= 700;
      var bottomTrayR = Math.max(21, Math.min(28, (w - 92) / 11.4));
      var bottomRowY = h - safeBottom - bottomTrayR - 18;
      var fanR = Math.max(25, Math.min(34, bottomTrayR * 1.20));
      layout.fan = {
        x: Math.max(38, 12 + fanR),
        y: bottomRowY,
        r: fanR
      };

      var dishesLeft = layout.fan.x + fanR + 14;
      var dishesRight = w - 12;
      var dishSpan = Math.max(180, dishesRight - dishesLeft);
      var dStep = dishSpan / 5;
      var dRad = Math.min(bottomTrayR, dStep * 0.43);
      for (var d = 0; d < ingredients.length; d++) {
        layout.dishes.push({
          id: ingredients[d].id,
          ing: ingredients[d],
          x: dishesLeft + dStep * (d + 0.5),
          y: bottomRowY,
          r: dRad
        });
      }

      var bellR = Math.max(25, Math.min(33, w * 0.075));
      var bellPillHalf = Math.max(bellR, 32);
      var earExtent = 1.22; // 粗陶外沿 + 左右陶耳实际伸展比例
      var availStageTop = safeTop + 16;
      var availStageBot = bottomRowY - bottomTrayR - 46;
      var availStageH = Math.max(190, availStageBot - availStageTop);

      if (w <= 520) {
        var bellX = w - bellPillHalf - 10;
        var leftMargin = 14;
        var gapToBell = 16;
        var maxGrillSpanW = Math.max(170, (bellX - bellPillHalf) - gapToBell - leftMargin);
        var maxRByW = maxGrillSpanW / (2 * earExtent);
        var maxRByH = availStageH * (isShortPortrait ? 0.275 : 0.305);
        var capR = isShortPortrait ? 102 : 114;
        layout.grillR = Math.max(78, Math.min(capR, maxRByW, maxRByH));
        layout.grillX = leftMargin + maxGrillSpanW * 0.5;
        layout.grillY = availStageTop + availStageH * (isShortPortrait ? 0.455 : 0.47);
        layout.bell = {
          x: bellX,
          y: Math.max(safeTop + 76, layout.grillY + 4),
          r: bellR
        };
      } else {
        // 平板竖屏（768x1024）
        layout.grillR = Math.max(96, Math.min(132, availStageH * 0.30, (w - 180) * 0.36));
        layout.grillX = w * 0.45;
        layout.grillY = availStageTop + availStageH * 0.48;
        layout.bell = {
          x: Math.min(w - bellPillHalf - 16, layout.grillX + layout.grillR * earExtent + 28 + bellPillHalf),
          y: Math.max(safeTop + 78, layout.grillY + 4),
          r: bellR
        };
      }
      layout.scale = layout.grillR / 114;

      var tagW = Math.min(138, (w - 36) * 0.47);
      var tagH = 30;
      var tagY = Math.min(bottomRowY - bottomTrayR - tagH - 8, layout.grillY + layout.grillR * 1.15 + 42);
      layout.finisherNori = { x: w * 0.5 - tagW - 6, y: tagY, w: tagW, h: tagH };
      layout.finisherKinako = { x: w * 0.5 + 6, y: tagY, w: tagW, h: tagH };
    }

    layout.grillOuterTop = layout.grillY - layout.grillR * 1.14;
    if (isMobileLandscape) {
      var mgW = 144;
      var mgH = 34;
      layout.gaugeRect = {
        x: Math.max(10, Math.min(layout.grillX - layout.grillR * 1.18 - mgW - 14, layout.fan.x - mgW * 0.5)),
        y: safeTop + 10,
        w: mgW,
        h: mgH,
        compact: true
      };
    } else if (isDesktopWide) {
      var dgW = 252;
      var dgH = 32;
      var dgMaxY = (layout.dishes[0] ? (layout.dishes[0].y - layout.dishes[0].r - 48) : (h - safeBottom - 60));
      layout.gaugeRect = {
        x: layout.grillX - dgW * 0.5,
        y: Math.min(dgMaxY, layout.grillY + layout.grillR * 1.15 + 6),
        w: dgW,
        h: dgH,
        compact: false
      };
    } else {
      var pgW = Math.min(w - 24, 236);
      var pgH = 32;
      layout.gaugeRect = {
        x: Math.max(12, Math.min(w - pgW - 12, layout.grillX - pgW * 0.5)),
        y: layout.grillY + layout.grillR * 1.15 + 5,
        w: pgW,
        h: pgH,
        compact: false
      };
    }
    this.lastLayout = layout;
    return layout;
  };

  // 主渲染入口（零 shadowBlur，零每帧渐变，1:1 设备像素直拷背景，整只糯叽仅 1 次 clip）
  MochiRenderer.prototype.render = function (ctx, state, layout, baker) {
    var w = layout.w;
    var h = layout.h;
    var actIdx = state.actIndex;
    var t = state.mode === 'title' ? (state.titleSec || 0) : state.elapsedSec;
    var phys = state.physics;

    // 1. 离屏桧木+宣纸+午后斜阳+静态七轮炉座底图 1:1 设备像素直拷（零缩放、零接缝、零多余炉座叠绘）
    if (baker.bgCanvas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(baker.bgCanvas, 0, 0);
      ctx.restore();
    } else {
      ctx.fillStyle = '#DFC49B';
      ctx.fillRect(0, 0, w, h);
    }

    // 2. 第二/三幕暖调光影底层
    if (actIdx >= 1) {
      this._renderActAtmosphereBase(ctx, w, h, actIdx, t, baker);
    }

    // 3. 炉膛内动态游移炭芯暖光（免 clip 直绘，零每帧遮罩光栅化开销）
    this._renderEmbers(ctx, phys, layout, baker, actIdx, t);

    // 4. 紧致双层铁丝烤网
    if (baker.grillWireCanvas) {
      var wSize = baker.grillWireCssSize || (layout.grillR * 2.08);
      ctx.drawImage(baker.grillWireCanvas, layout.grillX - wSize * 0.5, layout.grillY - wSize * 0.5, wSize, wSize);
    }

    // 6. 烤网椭圆投影
    this._renderMochiShadow(ctx, phys, layout, baker);

    // 7. 抻丝时的黄金翻面弧线虚影引导 + 烤网底缘↔软体下腹三层油润高光拉丝
    if (phys.stretchActive && !phys.flipActive) {
      this._renderFlipArcGuide(ctx, phys, layout, t);
      this._renderStretchStrands(ctx, phys, layout, baker, t);
    }

    // 8. 主角「糯叽」2.5D 立体软体（整只仅 1 次 clip，随炭温联动底部橘红反光 + 立体体积光）
    this._renderNuoji(ctx, phys, layout, baker, actIdx, t);

    // 8b. 金丝连翻 ×5 炭炉金焰喝彩环
    if (state.goldFlameTimer > 0) {
      this._renderGoldFlameCheer(ctx, layout, baker, state.goldFlameTimer, t);
    }

    // 9. 鼓泡 + 锁泡暖金倒计时环与磁吸靶环
    if (state.mode !== 'title') {
      this._renderBubbles(ctx, phys, layout, t, state);
    }

    // 10. 炭炉边沿「金丝连翻 Combo」深琥珀铜印星标徽记
    if (state.mode === 'playing' && state.comboFlips >= 1) {
      this._renderComboBadge(ctx, layout, state, t);
    }

    // 11. 桌面工具层（首屏隐藏底排工具，完整突出「炭炉 + 打盹糯叽」绘本封面）
    if (state.mode !== 'title') {
      if (state.mode === 'playing') {
        this._renderDonenessGauges(ctx, layout, state, t);
      }
      this._renderFan(ctx, layout, baker, phys, t);
      this._renderDishes(ctx, layout, baker, state, t);
      this._renderBell(ctx, layout, baker, state, t);
      if (state.mode === 'playing' && state.elapsedSec >= global.MochiData.ACT3_START) {
        this._renderAct3Finishers(ctx, layout, state, t);
      }
    }

    // 12. 情境化封馅引导（首泡出现触发「拖/点馅料入泡 -> 上拉翻面/点锁泡封馅」两步直觉弧线）与首局开场轻提示
    var showSealGuide = state.mode === 'playing' && state.sealGuideTimer > 0 && phys.sealed.length === 0 && !phys.flipActive;
    this._introHintVisible = state.mode === 'playing' && !showSealGuide && state.elapsedSec < 3.6 && phys.totalFlips === 0 && !phys.stretchActive && phys.coldResistTimer <= 0;
    if (showSealGuide) {
      this._renderSealGuide(ctx, layout, state, t);
    } else if (this._introHintVisible) {
      this._renderIntroHint(ctx, layout, state.elapsedSec);
    }

    // 12b. 第三幕跨入瞬间 0.9s 轻量呼吸横幅
    if (state.mode === 'playing' && state.act3BannerTimer > 0) {
      this._renderAct3Banner(ctx, layout, state.act3BannerTimer);
    }

    // 13. 零 GC 粒子与防撞飘字徽章层（严格浮于引导胶囊之上）
    this._renderParticles(ctx, baker);
    this._renderFloaters(ctx);

    // 14. 拖拽中的配料（带防手指遮挡向上偏移与磁吸牵引）
    if (state.dragIngredient) {
      this._renderDraggedIngredient(ctx, state.dragIngredient, t, layout, phys);
    }
  };

  MochiRenderer.prototype._renderActAtmosphereBase = function (ctx, w, h, actIdx, t, baker) {
    if (actIdx === 1) {
      ctx.fillStyle = 'rgba(244, 152, 86, 0.10)';
      ctx.fillRect(0, 0, w, h);
    } else if (actIdx === 2) {
      ctx.fillStyle = 'rgba(128, 66, 32, 0.14)';
      ctx.fillRect(0, 0, w, h);
      if (baker.lanternGlow) {
        var lSize = Math.min(w, h) * 0.68;
        var sway = Math.sin(t * 1.4) * 10;
        ctx.save();
        ctx.globalAlpha = 0.68 + Math.sin(t * 2.2) * 0.08;
        ctx.drawImage(baker.lanternGlow, -lSize * 0.24 + sway, -lSize * 0.24, lSize, lSize);
        ctx.restore();
      }
    }
  };

  MochiRenderer.prototype._renderEmbers = function (ctx, phys, layout, baker, actIdx, t) {
    if (!baker.emberGlow) return;
    var gx = layout.grillX;
    var gy = layout.grillY;
    var sc = layout.scale;
    var innerR = layout.grillR * 0.88;

    var pulse = actIdx === 2
      ? (0.72 + 0.28 * Math.sin(t * Math.PI * 2 * 1.8))
      : (0.86 + 0.14 * Math.sin(t * 2.8));

    if (actIdx === 2 && baker.crimsonGlow) {
      var crSize = innerR * 1.96;
      ctx.globalAlpha = 0.42 + 0.26 * pulse;
      ctx.drawImage(baker.crimsonGlow, gx - crSize * 0.5, gy - crSize * 0.5, crSize, crSize);
    }

    var alpha = Math.min(0.95, (0.50 + phys.firePower * 0.42) * pulse);
    ctx.globalAlpha = alpha;
    for (var i = 0; i < phys.embers.length; i++) {
      var em = phys.embers[i];
      var ex = gx + em.x * sc;
      var ey = gy + em.y * sc;
      var er = Math.min(innerR * 0.52, em.radius * sc * (1.06 + phys.firePower * 0.28));
      ctx.drawImage(baker.emberGlow, ex - er, ey - er, er * 2, er * 2);
    }
    ctx.globalAlpha = 1;
  };

  MochiRenderer.prototype._renderMochiShadow = function (ctx, phys, layout, baker) {
    if (!baker.shadowOval) return;
    var sx = layout.grillX + phys.cx * layout.scale;
    var sy = layout.grillY + phys.cy * layout.scale + 10 * layout.scale;
    var lift = (phys.flipHeight + phys.stretchLift * 0.7) / 110;
    var rx = (phys.R0 * 1.24 * layout.scale) * (1 - lift * 0.26);
    var ry = (phys.R0 * 0.88 * layout.scale) * (1 - lift * 0.26);
    ctx.save();
    ctx.globalAlpha = Math.max(0.18, 0.78 - lift * 0.48);
    ctx.drawImage(baker.shadowOval, sx - rx, sy - ry, rx * 2, ry * 2);
    ctx.restore();
  };

  // 黄金张力带动态翻面弧线虚影 + 实时张力微标（黄金丝! / 超长芝士丝 +35! / 快断啦!）
  MochiRenderer.prototype._renderFlipArcGuide = function (ctx, phys, layout, t) {
    var gx = layout.grillX;
    var gy = layout.grillY;
    var sc = layout.scale;
    var liftY = -phys.stretchLift * sc;
    var cx = gx + phys.faceX * sc;
    var cy = gy + phys.faceY * sc + liftY;
    var limit = phys.getStretchBreakLimit();
    var isGold = phys.isStretchInGoldenBand();
    var isDanger = phys.stretchRatio > limit * 0.88;
    var isCheeseLong = phys.hasFilling('cheese') && phys.stretchRatio >= 2.0 && !isDanger;

    ctx.save();
    ctx.setLineDash(DASH_ARC);
    ctx.lineDashOffset = -t * 36;
    ctx.lineWidth = (isGold || isCheeseLong) ? 3.2 : 2.1;
    ctx.strokeStyle = isDanger
      ? 'rgba(196, 78, 36, 0.92)'
      : ((isGold || isCheeseLong) ? 'rgba(240, 178, 38, 0.96)' : 'rgba(255, 248, 228, 0.76)');
    var arcR = 54 * sc;
    var arcCy = cy - 30 * sc;
    ctx.beginPath();
    ctx.arc(cx, arcCy, arcR, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);

    // 箭头尖
    var ax = cx + Math.cos(Math.PI * 1.88) * arcR;
    var ay = arcCy + Math.sin(Math.PI * 1.88) * arcR;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(ax + 6, ay + 6);
    ctx.lineTo(ax - 6, ay + 1);
    ctx.lineTo(ax + 3, ay - 7);
    ctx.closePath();
    ctx.fill();

    // 实时张力微标
    if (isGold || isDanger || isCheeseLong) {
      var label = isDanger ? '快断啦!' : (isCheeseLong ? '超长芝士丝 +35!' : '黄金丝!');
      var bw = isCheeseLong ? 116 : 72;
      var bx = Math.max(12, Math.min(layout.w - bw - 12, cx - bw * 0.5));
      var by = Math.max(58, arcCy - arcR - 22);
      ctx.fillStyle = isDanger ? 'rgba(255, 236, 220, 0.96)' : 'rgba(255, 246, 202, 0.97)';
      ctx.strokeStyle = isDanger ? '#B54820' : '#C88016';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, 20, 10);
      else ctx.rect(bx, by, bw, 20);
      ctx.fill();
      ctx.stroke();
      ctx.font = '800 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isDanger ? '#A63A14' : '#8F4D0B';
      ctx.fillText(label, bx + bw * 0.5, by + 13.8);
    }
    ctx.restore();
  };

  // 三层油润高光拉丝（暖褐焦糖描边 + 奶/焦糖金油润主芯 + 亮白高光细筋 + 烤网黏连脚滴，绝无生硬红线感）
  MochiRenderer.prototype._renderStretchStrands = function (ctx, phys, layout, baker, t) {
    var gx = layout.grillX;
    var gy = layout.grillY;
    var sc = layout.scale;
    var ratio = phys.stretchRatio;
    var limit = phys.getStretchBreakLimit();
    var isGold = phys.isStretchInGoldenBand();
    var isDanger = ratio > limit * 0.88;
    var isCheese = phys.hasFilling('cheese');
    var strandCount = isCheese ? 6 : 5;

    var liftY = -phys.stretchLift * sc;
    var grillBaseX = gx + phys.stretchBaseX * sc;
    var grillBaseY = gy + phys.stretchBaseY * sc + 9 * sc;

    ctx.save();
    ctx.lineCap = 'round';

    // 暖褐/焦糖金配色体系（临断用深烤琥珀棕+紧绷颤动，杜绝刺眼红线）
    var rimCol = isDanger ? '#A4481E' : (isGold ? '#BD7416' : (isCheese ? '#C28A22' : '#8D6B4A'));
    var coreCol = isDanger ? '#F6CA86' : (isGold ? '#FFE688' : (isCheese ? '#FFEC9E' : '#FBF2E0'));
    var specCol = (isGold || isCheese) ? 'rgba(255, 255, 246, 0.94)' : 'rgba(255, 254, 248, 0.84)';

    for (var i = 0; i < strandCount; i++) {
      var frac = (i / (strandCount - 1)) - 0.5;
      var sx = grillBaseX + frac * phys.R0 * 1.18 * sc;
      var sy = grillBaseY + (1 - Math.abs(frac) * 1.55) * 9 * sc;

      // 上端衔接在抬起软体下腹边缘节点，横跨清晰悬空窗口
      var nodeIdx = Math.round(6 - frac * 5.2);
      if (nodeIdx < 0) nodeIdx += phys.N;
      if (nodeIdx >= phys.N) nodeIdx -= phys.N;
      var ex = gx + phys.x[nodeIdx] * sc;
      var ey = gy + phys.y[nodeIdx] * sc + liftY + 6 * sc;

      // 悬链线收腰中点（舒展不交叉，拉长微收腰，临断高频颤抖）
      var vib = isDanger ? Math.sin(t * 72 + i * 2.1) * 2.6 * sc : (isGold ? Math.sin(t * 20 + i) * 0.7 * sc : 0);
      var pinch = Math.min(0.55, (ratio - 1.0) * 0.32);
      var mx = (sx + ex) * 0.5 - frac * 7.5 * sc * pinch + vib;
      var my = (sy + ey) * 0.5 + 3.0 * sc;

      var baseThick = isCheese ? 8.6 : 7.2;
      var thickness = Math.max(2.3 * sc, (baseThick - (ratio - 1.0) * 1.95) * sc);

      // 烤网黏连微脚滴（下端熔融附着感）
      ctx.fillStyle = coreCol;
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = 1.5 * sc;
      ctx.beginPath();
      ctx.ellipse(sx, sy, thickness * 0.96, thickness * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 脚滴油润高光小点
      ctx.fillStyle = specCol;
      ctx.beginPath();
      ctx.ellipse(sx - thickness * 0.25, sy - thickness * 0.14, thickness * 0.34, thickness * 0.16, -0.2, 0, Math.PI * 2);
      ctx.fill();

      // 第 1 层：暖褐焦糖外描边
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.lineWidth = thickness + 2.8 * sc;
      ctx.strokeStyle = rimCol;
      ctx.stroke();

      // 第 2 层：奶白 / 焦糖金油润主芯
      ctx.lineWidth = thickness;
      ctx.strokeStyle = coreCol;
      ctx.stroke();

      // 第 3 层：略偏移左上角的亮白油润高光细筋
      ctx.beginPath();
      ctx.moveTo(sx - 1.0 * sc, sy - 0.5 * sc);
      ctx.quadraticCurveTo(mx - 1.1 * sc, my - 0.6 * sc, ex - 0.9 * sc, ey - 0.5 * sc);
      ctx.lineWidth = Math.max(1.1, thickness * 0.32);
      ctx.strokeStyle = specCol;
      ctx.stroke();

      // 黄金张力带沿拉丝闪现小金星
      if ((isGold || isCheese) && baker.sparkleSprite && (i === 1 || i === strandCount - 2)) {
        var spSize = (11 + Math.sin(t * 14 + i) * 2.8) * sc;
        ctx.drawImage(baker.sparkleSprite, mx - spSize * 0.5, my - spSize * 0.5, spSize, spSize);
      }
    }
    ctx.restore();
  };

  // 构建 24 节点闭合平滑二次贝塞尔中点路径
  MochiRenderer.prototype._traceSmoothMochiPath = function (ctx, phys, gx, gy, sc, offsetY, scaleY) {
    var N = phys.N;
    var cyWorld = gy + phys.cy * sc;
    var sy = scaleY || 1;
    var oy = offsetY || 0;
    var xs = phys.x;
    var ys = phys.y;
    var pcy = phys.cy;

    var xLast = gx + xs[N - 1] * sc;
    var yLast = cyWorld + (ys[N - 1] - pcy) * sc * sy + oy;
    var xFirst = gx + xs[0] * sc;
    var yFirst = cyWorld + (ys[0] - pcy) * sc * sy + oy;

    ctx.beginPath();
    ctx.moveTo((xLast + xFirst) * 0.5, (yLast + yFirst) * 0.5);
    for (var i = 0; i < N; i++) {
      var next = i + 1 === N ? 0 : i + 1;
      var nx = gx + xs[i] * sc;
      var ny = cyWorld + (ys[i] - pcy) * sc * sy + oy;
      var nnx = gx + xs[next] * sc;
      var nny = cyWorld + (ys[next] - pcy) * sc * sy + oy;
      ctx.quadraticCurveTo(nx, ny, (nx + nnx) * 0.5, (ny + nny) * 0.5);
    }
    ctx.closePath();
  };

  // 主角「糯叽」完整渲染（严格仅 1 次 ctx.clip() + 体积阴影 + 底部橘红炭火暖反光 + 零每帧临时分配）
  MochiRenderer.prototype._renderNuoji = function (ctx, phys, layout, baker, actIdx, t) {
    var gx = layout.grillX;
    var gy = layout.grillY;
    var sc = layout.scale;

    var squashX = 1;
    var squashY = 1;
    if (phys.landBounceT > 0) {
      var bp = phys.landBounceT / phys.landBounceDur;
      var wave = Math.sin(bp * Math.PI * 2.2) * bp;
      squashX = 1 + wave * 0.16;
      squashY = 1 - wave * 0.14;
    }

    var liftY = -(phys.flipHeight + phys.stretchLift) * sc;
    var flipSy = phys.flipActive ? phys.flipScaleY : 1;
    var totalSy = flipSy * squashY;
    var centerX = gx + phys.cx * sc;
    var centerY = gy + phys.cy * sc + liftY;
    var faceCenterX = gx + phys.faceX * sc;
    var faceCenterY = gy + phys.cy * sc + (phys.faceY - phys.cy) * sc * totalSy + liftY;

    ctx.save();
    if (squashX !== 1) {
      ctx.translate(centerX, centerY);
      ctx.scale(squashX, 1);
      ctx.translate(-centerX, -centerY);
    }

    // A. 短翘团尾（锚定软体右缘节点，弹性摇摆）
    this._renderTail(ctx, phys, gx, gy, sc, liftY, totalSy);

    // B. 2.5D 立体厚切焦脆侧壁（零额外 clip！直接填充暖焦侧壁）
    var botBakeColor = global.MochiData.sampleBakeHex(Math.min(1, phys.avgBakeBot * 1.15));
    var wallThickness = phys.flipActive
      ? (phys.flipSideH * sc)
      : (10.5 * sc * totalSy);

    this._traceSmoothMochiPath(ctx, phys, gx, gy, sc, liftY + wallThickness, totalSy);
    ctx.fillStyle = botBakeColor;
    ctx.fill();
    ctx.lineWidth = 2.4 * sc;
    ctx.strokeStyle = '#5B3E2A';
    ctx.stroke();

    // C. 焦糖琥珀小尖耳（紧贴 24 节点软体顶肩外轮廓，绝不被拉伸白面团吞没！）
    this._renderEars(ctx, phys, gx, gy, sc, liftY, totalSy);

    // D. 丝绒奶白软体主轮廓
    this._traceSmoothMochiPath(ctx, phys, gx, gy, sc, liftY, totalSy);
    ctx.fillStyle = '#FCF8F0';
    ctx.fill();

    // E. 软体内部唯一 1 次 clip：12 枚间隔焦糖图章、流心大理石纹、烤网烙痕、黄豆粉、高光、海苔围兜
    ctx.save();
    ctx.clip();

    // E1. 间隔采样 12 枚柔和焦糖图章（性能翻倍，视觉更匀润）
    var visBake = phys.getVisibleBakeArray();
    var stamps = baker.bakeStamps;
    if (stamps && stamps.length >= 5) {
      var N = phys.N;
      for (var i = 0; i < N; i += 2) {
        var bv = (visBake[i] + visBake[(i + 1) % N]) * 0.5;
        if (bv < 0.06) continue;
        var stIdx = bv < 0.28 ? 1 : (bv < 0.54 ? 2 : (bv < 0.78 ? 3 : 4));
        var nx = gx + phys.x[i] * sc;
        var ny = gy + phys.cy * sc + (phys.y[i] - phys.cy) * sc * totalSy + liftY;
        var px = centerX + (nx - centerX) * 0.70;
        var py = centerY + (ny - centerY) * 0.70;
        var sSize = (46 + bv * 24) * sc;
        ctx.globalAlpha = Math.min(0.86, bv * 1.12);
        ctx.drawImage(stamps[stIdx], px - sSize * 0.5, py - sSize * 0.5 * totalSy, sSize, sSize * totalSy);
      }
      var avgV = phys.avgBakeTop;
      if (avgV > 0.16) {
        var cIdx = avgV < 0.36 ? 1 : (avgV < 0.62 ? 2 : (avgV < 0.80 ? 3 : 4));
        var cSize = phys.R0 * 2.28 * sc;
        ctx.globalAlpha = Math.min(0.75, (avgV - 0.12) * 0.92);
        ctx.drawImage(stamps[cIdx], faceCenterX - cSize * 0.5, faceCenterY - cSize * 0.5 * totalSy, cSize, cSize * totalSy);
      }
      ctx.globalAlpha = 1;
    }

    // E2. 封馅流心大理石纹
    this._renderMarblingSwirls(ctx, phys, faceCenterX, faceCenterY, sc, totalSy, t);

    // E3. 翻到圆肚面时的烤网焦脆格纹
    if (phys.showingBack && phys.avgBakeTop > 0.12) {
      ctx.strokeStyle = 'rgba(138, 72, 26, ' + Math.min(0.55, phys.avgBakeTop * 0.65).toFixed(3) + ')';
      ctx.lineWidth = 3 * sc;
      for (var gr = -2; gr <= 2; gr++) {
        ctx.beginPath();
        ctx.moveTo(faceCenterX - 42 * sc, faceCenterY + gr * 14 * sc * totalSy);
        ctx.lineTo(faceCenterX + 42 * sc, faceCenterY + gr * 14 * sc * totalSy);
        ctx.stroke();
      }
    }

    // E4. 第三幕撒上的黄豆粉金沙薄层
    if (phys.kinakoAmount > 0) {
      ctx.fillStyle = 'rgba(218, 162, 74, 0.32)';
      for (var k = 0; k < 20; k++) {
        var ka = k * 2.399;
        var kr = Math.sqrt((k + 1) / 20) * phys.R0 * 0.82 * sc;
        ctx.beginPath();
        ctx.arc(faceCenterX + Math.cos(ka) * kr, faceCenterY + Math.sin(ka) * kr * totalSy, 2.2 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // E5. 柔润 3D 体积光影 + 随炭温联动的底部橘红炭火暖反光（bottom rim bounce）+ 丝绒顶光
    if (baker.mochiVolumeShade) {
      var vW = phys.R0 * 2.26 * sc;
      var vH = phys.R0 * 2.12 * sc * totalSy;
      ctx.globalAlpha = 0.82;
      ctx.drawImage(baker.mochiVolumeShade, faceCenterX - vW * 0.5, faceCenterY - vH * 0.5, vW, vH);
      ctx.globalAlpha = 1;
    }

    if (baker.emberRimBounce) {
      var heightFade = Math.max(0.18, 1 - phys.flipHeight / 115);
      var heatPulse = 0.86 + 0.14 * Math.sin(t * 5.2);
      var rimAlpha = Math.min(0.76, (0.20 + phys.firePower * 0.44 + (actIdx === 2 ? 0.14 : 0)) * heightFade * heatPulse);
      var rW = phys.R0 * 2.36 * sc;
      var rH = phys.R0 * 1.98 * sc * totalSy;
      ctx.globalAlpha = rimAlpha;
      ctx.drawImage(baker.emberRimBounce, faceCenterX - rW * 0.5, faceCenterY - rH * 0.34, rW, rH);
      ctx.globalAlpha = 1;
    }

    // 丝绒奶白顶光弧 + 油润糯感细高光
    var sheenBoost = (phys.hasFilling('butter') || phys.hasFilling('cheese')) ? 0.14 : 0;
    ctx.fillStyle = 'rgba(255, 255, 252, ' + (0.56 + sheenBoost).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(faceCenterX - 15 * sc, faceCenterY - 22 * sc * totalSy, 23 * sc, 9.5 * sc * totalSy, -0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.76 + sheenBoost).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(faceCenterX - 24 * sc, faceCenterY - 25 * sc * totalSy, 7.5 * sc, 3.6 * sc * totalSy, -0.32, 0, Math.PI * 2);
    ctx.fill();

    // E6. 翠绿烤海苔小围兜
    if (phys.hasNoriBib) {
      this._renderNoriBib(ctx, faceCenterX, faceCenterY, sc, totalSy, phys.noriLockTimer);
    }

    ctx.restore();

    // 外轮廓手绘暖褐墨线
    this._traceSmoothMochiPath(ctx, phys, gx, gy, sc, liftY, totalSy);
    ctx.lineWidth = 2.6 * sc;
    ctx.strokeStyle = '#533927';
    ctx.stroke();

    // F. 软萌小豆短手短脚 + 弹性随动 8 态活体萌脸
    this._renderPawsAndFace(ctx, phys, gx, gy, faceCenterX, faceCenterY, sc, liftY, totalSy, t);

    ctx.restore();
  };

  // 双耳锚定活体软体肩弧，零临时数组分配，随拉伸/翻滚/抗阻弹性摆动且绝不被面团吞没
  MochiRenderer.prototype._renderEars = function (ctx, phys, gx, gy, sc, liftY, sy) {
    var cyWorld = gy + phys.cy * sc;
    for (var i = 0; i < 2; i++) {
      var isLeft = i === 0;
      var ex = gx + (isLeft ? phys.earLX : phys.earRX) * sc;
      var ey = cyWorld + ((isLeft ? phys.earLY : phys.earRY) - phys.cy) * sc * sy + liftY;
      var baseAng = isLeft ? phys.earLAngBase : phys.earRAngBase;
      var springAng = isLeft ? phys.earL.ang : phys.earR.ang;

      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(baseAng + springAng);
      ctx.scale(1, Math.max(0.45, sy));

      // 焦糖琥珀小尖耳（高对比轮廓锚点）
      ctx.beginPath();
      ctx.moveTo(-12 * sc, 9 * sc);
      ctx.quadraticCurveTo(-5 * sc, -22 * sc, 1 * sc, -23 * sc);
      ctx.quadraticCurveTo(9 * sc, -20 * sc, 13 * sc, 9 * sc);
      ctx.closePath();
      ctx.fillStyle = '#D98838';
      ctx.fill();
      ctx.lineWidth = 2.4 * sc;
      ctx.strokeStyle = '#533927';
      ctx.stroke();

      // 暖桃耳窝
      ctx.beginPath();
      ctx.moveTo(-5.5 * sc, 5 * sc);
      ctx.quadraticCurveTo(0, -11 * sc, 6 * sc, 5 * sc);
      ctx.closePath();
      ctx.fillStyle = '#F6B79A';
      ctx.fill();
      ctx.restore();
    }
  };

  MochiRenderer.prototype._renderTail = function (ctx, phys, gx, gy, sc, liftY, sy) {
    var wag = Math.sin(phys.tailPhase) * 0.25;
    var tx = gx + phys.tailX * sc;
    var ty = gy + phys.cy * sc + (phys.tailY - phys.cy) * sc * sy + liftY;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(wag);
    ctx.fillStyle = '#E5A352';
    ctx.strokeStyle = '#533927';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.ellipse(6 * sc, -3 * sc, 11 * sc, 8 * sc, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  MochiRenderer.prototype._renderMarblingSwirls = function (ctx, phys, cx, cy, sc, sy, t) {
    if (phys.sealed.length === 0 && phys.surfaceSprinkled.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    if (phys.alchemyCombo) {
      var combo = phys.alchemyCombo;
      for (var k = 0; k < 2; k++) {
        ctx.strokeStyle = k === 0 ? combo.swirlA : combo.swirlB;
        ctx.lineWidth = (7.5 - k * 2) * sc;
        ctx.beginPath();
        for (var a = 0; a < 18; a++) {
          var th = a * 0.42 + k * Math.PI + t * 0.25;
          var r = (6 + a * 2.1) * sc;
          var sx = cx + Math.cos(th) * r;
          var syPos = cy + Math.sin(th) * r * 0.82 * sy;
          if (a === 0) ctx.moveTo(sx, syPos);
          else ctx.lineTo(sx, syPos);
        }
        ctx.stroke();
      }
    } else {
      for (var i = 0; i < phys.sealed.length; i++) {
        var ing = global.MochiData.getIngredientById(phys.sealed[i]);
        ctx.strokeStyle = ing.swirlColor;
        ctx.lineWidth = 6.5 * sc;
        ctx.beginPath();
        var off = i * 2.1;
        ctx.moveTo(cx - 28 * sc, cy - 8 * sc * sy + off * 4);
        ctx.bezierCurveTo(cx - 8 * sc, cy - 26 * sc * sy, cx + 12 * sc, cy + 22 * sc * sy, cx + 30 * sc, cy - 4 * sc * sy);
        ctx.stroke();
      }
    }

    for (var s = 0; s < phys.surfaceSprinkled.length; s++) {
      var sIng = global.MochiData.getIngredientById(phys.surfaceSprinkled[s]);
      ctx.fillStyle = sIng.color;
      for (var d = 0; d < 5; d++) {
        var ang = s * 1.4 + d * 1.25;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang) * 24 * sc, cy + Math.sin(ang) * 18 * sc * sy, 2.5 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  MochiRenderer.prototype._renderNoriBib = function (ctx, cx, cy, sc, sy, lockTimer) {
    ctx.save();
    ctx.fillStyle = '#254C32';
    ctx.strokeStyle = '#142B1B';
    ctx.lineWidth = 2 * sc;
    ctx.beginPath();
    ctx.moveTo(cx - 26 * sc, cy + 14 * sc * sy);
    ctx.quadraticCurveTo(cx, cy + 20 * sc * sy, cx + 26 * sc, cy + 14 * sc * sy);
    ctx.lineTo(cx + 22 * sc, cy + 44 * sc * sy);
    ctx.quadraticCurveTo(cx, cy + 50 * sc * sy, cx - 22 * sc, cy + 44 * sc * sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(116, 178, 108, 0.35)';
    ctx.lineWidth = 1.1 * sc;
    for (var i = -14; i <= 14; i += 7) {
      ctx.beginPath();
      ctx.moveTo(cx + i * sc, cy + 19 * sc * sy);
      ctx.lineTo(cx + (i + 2) * sc, cy + 42 * sc * sy);
      ctx.stroke();
    }

    ctx.strokeStyle = '#C83E2B';
    ctx.lineWidth = 2.2 * sc;
    ctx.beginPath();
    ctx.moveTo(cx - 32 * sc, cy + 12 * sc * sy);
    ctx.quadraticCurveTo(cx, cy + 19 * sc * sy, cx + 32 * sc, cy + 12 * sc * sy);
    ctx.stroke();

    if (lockTimer > 0) {
      ctx.strokeStyle = 'rgba(130, 224, 152, 0.78)';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath();
      ctx.arc(cx, cy + 28 * sc * sy, 14 * sc, -Math.PI * 0.5, -Math.PI * 0.5 + (lockTimer / 5.0) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  MochiRenderer.prototype._renderPawsAndFace = function (ctx, phys, gx, gy, cx, cy, sc, liftY, sy, t) {
    if (sy < 0.25) return;

    var mood = phys.mood;
    var isColdResisting = phys.coldResistTimer > 0;
    var lx = phys.lookX * 4.5 * sc;
    var ly = phys.lookY * 3.5 * sc * sy;
    var cyWorld = gy + phys.cy * sc;

    // 软萌小豆短手跟随活体左右外缘节点
    var kick = (mood === 'panic' || phys.showingBack) ? Math.sin(t * 22) * 5 * sc : (mood === 'cheer' ? -5 * sc : 0);
    var flail = (mood === 'stretch' || isColdResisting) ? Math.sin(t * 28) * 5.5 * sc : 0;
    ctx.fillStyle = '#FBF4E6';
    ctx.strokeStyle = '#533927';
    ctx.lineWidth = 2.0 * sc;

    var plx = gx + phys.pawLX * sc;
    var ply = cyWorld + (phys.pawLY - phys.cy) * sc * sy + liftY;
    var prx = gx + phys.pawRX * sc;
    var pry = cyWorld + (phys.pawRY - phys.cy) * sc * sy + liftY;

    ctx.beginPath();
    ctx.ellipse(plx * 0.42 + (cx - 34 * sc) * 0.58, ply * 0.42 + (cy + 14 * sc * sy) * 0.58 + (kick + flail) * sy, 9.5 * sc, 7.2 * sc * sy, -0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(prx * 0.42 + (cx + 34 * sc) * 0.58, pry * 0.42 + (cy + 14 * sc * sy) * 0.58 + (-kick - flail) * sy, 9.5 * sc, 7.2 * sc * sy, 0.3, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    if (phys.showingBack) {
      ctx.beginPath();
      ctx.ellipse(cx - 18 * sc, cy + (34 * sc + kick) * sy, 8.5 * sc, 6.2 * sc * sy, 0.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx + 18 * sc, cy + (34 * sc - kick) * sy, 8.5 * sc, 6.2 * sc * sy, -0.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      var peekSide = phys.lookX >= 0 ? 1 : -1;
      var px = cx + peekSide * 24 * sc + lx * 0.4;
      var py = cy - 10 * sc * sy + ly * 0.4;
      ctx.fillStyle = '#2A1D16';
      ctx.beginPath();
      ctx.ellipse(px, py, 4.4 * sc, 5.2 * sc * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath();
      ctx.arc(px - 1.2 * sc, py - 1.6 * sc * sy, 1.5 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242, 134, 128, 0.48)';
      ctx.beginPath();
      ctx.ellipse(px + peekSide * 5 * sc, py + 7 * sc * sy, 6.5 * sc, 3.8 * sc * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // 正面 8 态高辨识萌脸（随软体微倾角自然旋转跟随！）
    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(phys.bodyTilt) > 0.005) {
      ctx.rotate(phys.bodyTilt);
    }

    var eyeSep = 18 * sc;
    var eyeY = -4 * sc * sy + ly;
    var eyeLX = -eyeSep + lx;
    var eyeRX = eyeSep + lx;

    // 桃粉腮晕（冷硬抗阻鼓腮时额外圆润膨起！）
    var puffExtra = isColdResisting ? 3.2 * sc : (mood === 'puff' ? 1.8 * sc : 0);
    ctx.fillStyle = (mood === 'puff' || isColdResisting) ? 'rgba(246, 114, 108, 0.72)' : 'rgba(244, 138, 130, 0.48)';
    ctx.beginPath(); ctx.ellipse(eyeLX - 8 * sc, eyeY + 10.5 * sc * sy, 8.6 * sc + puffExtra, (5.2 * sc + puffExtra * 0.65) * sy, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(eyeRX + 8 * sc, eyeY + 10.5 * sc * sy, 8.6 * sc + puffExtra, (5.2 * sc + puffExtra * 0.65) * sy, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#2B1D16';
    ctx.fillStyle = '#2B1D16';
    ctx.lineWidth = 2.4 * sc;
    ctx.lineCap = 'round';

    if (isColdResisting) {
      // 冷硬期扯不动：倔强皱眉眯眼 > < + 鼓嘟腮帮
      ctx.beginPath(); ctx.moveTo(eyeLX - 5 * sc, eyeY - 3.5 * sc * sy); ctx.lineTo(eyeLX + 4 * sc, eyeY + 0.5 * sc * sy); ctx.lineTo(eyeLX - 4 * sc, eyeY + 3.5 * sc * sy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eyeRX + 5 * sc, eyeY - 3.5 * sc * sy); ctx.lineTo(eyeRX - 4 * sc, eyeY + 0.5 * sc * sy); ctx.lineTo(eyeRX + 4 * sc, eyeY + 3.5 * sc * sy); ctx.stroke();
    } else if (phys.blinkDur > 0 || mood === 'sleepy') {
      ctx.beginPath(); ctx.arc(eyeLX, eyeY + 2 * sc * sy, 5.5 * sc, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
      ctx.beginPath(); ctx.arc(eyeRX, eyeY + 2 * sc * sy, 5.5 * sc, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
    } else if (mood === 'giggle') {
      // 睁眼偷笑亮晶晶豆眼 + 卧蚕笑弧（戳揉后清晰唤醒，绝不误判为闭眼打盹）
      ctx.beginPath(); ctx.ellipse(eyeLX, eyeY - 0.5 * sc * sy, 5.2 * sc, 5.8 * sc * sy, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(eyeRX, eyeY - 0.5 * sc * sy, 5.2 * sc, 5.8 * sc * sy, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath(); ctx.arc(eyeLX - 1.6 * sc, eyeY - 2.4 * sc * sy, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeRX - 1.6 * sc, eyeY - 2.4 * sc * sy, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeLX + 1.8 * sc, eyeY + 1.4 * sc * sy, 1.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeRX + 1.8 * sc, eyeY + 1.4 * sc * sy, 1.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220, 118, 108, 0.65)';
      ctx.lineWidth = 1.6 * sc;
      ctx.beginPath(); ctx.arc(eyeLX, eyeY + 6.4 * sc * sy, 4.4 * sc, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(eyeRX, eyeY + 6.4 * sc * sy, 4.4 * sc, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      ctx.strokeStyle = '#2B1D16';
      ctx.fillStyle = '#2B1D16';
      ctx.lineWidth = 2.4 * sc;
    } else if (mood === 'panic') {
      ctx.beginPath(); ctx.moveTo(eyeLX - 5 * sc, eyeY - 4 * sc * sy); ctx.lineTo(eyeLX + 4 * sc, eyeY); ctx.lineTo(eyeLX - 5 * sc, eyeY + 4 * sc * sy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eyeRX + 5 * sc, eyeY - 4 * sc * sy); ctx.lineTo(eyeRX - 4 * sc, eyeY); ctx.lineTo(eyeRX + 5 * sc, eyeY + 4 * sc * sy); ctx.stroke();
    } else if (mood === 'charred') {
      ctx.beginPath(); ctx.ellipse(eyeLX, eyeY + 1 * sc * sy, 4.6 * sc, 5.2 * sc * sy, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(eyeRX, eyeY + 1 * sc * sy, 4.6 * sc, 5.2 * sc * sy, -0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ED8F6';
      ctx.beginPath(); ctx.arc(eyeLX - 2 * sc, eyeY + 5 * sc * sy, 2.3 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeRX + 2 * sc, eyeY + 5 * sc * sy, 2.3 * sc, 0, Math.PI * 2); ctx.fill();
    } else {
      var erX = mood === 'stretch' ? 4.4 * sc : 5.4 * sc;
      var erY = (mood === 'stretch' ? 8.2 * sc : 6.2 * sc) * sy;
      ctx.beginPath(); ctx.ellipse(eyeLX, eyeY, erX, erY, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(eyeRX, eyeY, erX, erY, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = mood === 'cheer' ? '#FFE87C' : '#FFFDF8';
      ctx.beginPath(); ctx.arc(eyeLX - 1.6 * sc, eyeY - 2.0 * sc * sy, 2.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeRX - 1.6 * sc, eyeY - 2.0 * sc * sy, 2.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath(); ctx.arc(eyeLX + 1.8 * sc, eyeY + 1.8 * sc * sy, 1.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(eyeRX + 1.8 * sc, eyeY + 1.8 * sc * sy, 1.1 * sc, 0, Math.PI * 2); ctx.fill();
    }

    // 8 态小嘴
    var mx = lx * 0.7;
    var my = eyeY + 10 * sc * sy;
    ctx.strokeStyle = '#4A2F22';
    ctx.lineWidth = 2.0 * sc;
    if (isColdResisting || mood === 'puff') {
      // 鼓腮嘟嘟小嘴
      ctx.beginPath();
      ctx.moveTo(mx - 4.5 * sc, my + 1.5 * sc * sy);
      ctx.quadraticCurveTo(mx, my - 2.5 * sc * sy, mx + 4.5 * sc, my + 1.5 * sc * sy);
      ctx.stroke();
      if (isColdResisting) {
        // 小倔强气噗弧线
        ctx.strokeStyle = 'rgba(184, 72, 46, 0.72)';
        ctx.lineWidth = 1.6 * sc;
        ctx.beginPath(); ctx.arc(eyeLX - 11 * sc, eyeY + 10 * sc * sy, 4 * sc, Math.PI * 0.65, Math.PI * 1.35); ctx.stroke();
        ctx.beginPath(); ctx.arc(eyeRX + 11 * sc, eyeY + 10 * sc * sy, 4 * sc, -Math.PI * 0.35, Math.PI * 0.35); ctx.stroke();
      }
    } else if (mood === 'crave' || mood === 'cheer') {
      ctx.fillStyle = '#E06D67';
      ctx.beginPath();
      ctx.arc(mx, my, 5.2 * sc, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (mood === 'crave') {
        ctx.fillStyle = 'rgba(176, 226, 250, 0.85)';
        ctx.beginPath();
        ctx.ellipse(mx + 6.5 * sc, my + 4.5 * sc * sy, 2.4 * sc, 3.8 * sc * sy, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mood === 'panic' || mood === 'stretch') {
      ctx.fillStyle = '#D9645F';
      ctx.beginPath();
      ctx.ellipse(mx, my + 2 * sc * sy, 4.2 * sc, 5.4 * sc * sy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (mood === 'charred') {
      ctx.beginPath();
      ctx.arc(mx, my + 5 * sc * sy, 4.4 * sc, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(mx - 3.6 * sc, my, 3.6 * sc, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mx + 3.6 * sc, my, 3.6 * sc, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }

    // 烫脚汗滴
    if (phys.sweatIntensity > 0.25) {
      var dropY = eyeY - 12 * sc * sy + ((t * 28) % 14) * sc;
      ctx.fillStyle = 'rgba(130, 206, 240, ' + Math.min(0.9, phys.sweatIntensity).toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(30 * sc, dropY - 5 * sc);
      ctx.quadraticCurveTo(35 * sc, dropY + 2 * sc, 30 * sc, dropY + 5 * sc);
      ctx.quadraticCurveTo(25 * sc, dropY + 2 * sc, 30 * sc, dropY - 5 * sc);
      ctx.fill();
    }

    ctx.restore();
  };

  // 鼓泡与锁泡暖金倒计时环 + 宽容磁吸锁定靶环（读取预同步 bub.wx/wy，零临时对象分配）
  MochiRenderer.prototype._renderBubbles = function (ctx, phys, layout, t, state) {
    if (phys.flipActive) return;
    var gx = layout.grillX;
    var gy = layout.grillY;
    var sc = layout.scale;
    var liftY = -phys.stretchLift * sc;
    var drag = state && state.dragIngredient;
    var armedIngId = state && state.selectedIngredient;

    for (var i = 0; i < phys.bubbles.length; i++) {
      var b = phys.bubbles[i];
      if (!b.active) continue;
      var bx = gx + b.wx * sc;
      var by = gy + b.wy * sc + liftY;
      var isSnapped = !!(drag && drag.snapBubble === b && !b.locked && !b.lockedOnce);
      var isArmedTarget = !!(armedIngId && !b.locked && !b.lockedOnce);
      var baseScale = isSnapped ? 1.18 : 1.0;
      var r = b.radius * sc * baseScale * (1 + Math.sin(t * 9 + i) * 0.05);

      ctx.save();
      // 磁吸靠近或点选待投时：绘制醒目暖金呼吸靶环
      if (isSnapped || isArmedTarget) {
        var haloR = r + (isSnapped ? 9 : 6) * sc + Math.sin(t * 12) * 2.2 * sc;
        ctx.fillStyle = isSnapped ? 'rgba(255, 224, 118, 0.34)' : 'rgba(255, 232, 146, 0.22)';
        ctx.beginPath();
        ctx.arc(bx, by, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isSnapped ? '#D97212' : '#E09A24';
        ctx.lineWidth = (isSnapped ? 2.8 : 2.0) * sc;
        ctx.beginPath();
        ctx.arc(bx, by, haloR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = b.locked ? 'rgba(255, 236, 172, 0.94)' : (isSnapped ? 'rgba(255, 244, 198, 0.95)' : 'rgba(254, 246, 224, 0.90)');
      ctx.fill();
      ctx.lineWidth = 2 * sc;
      ctx.strokeStyle = (b.locked || isSnapped) ? '#C8841E' : '#9B6B42';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
      ctx.beginPath();
      ctx.ellipse(bx - r * 0.32, by - r * 0.32, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();

      if (isSnapped) {
        ctx.fillStyle = '#B83B2A';
        ctx.font = '800 ' + Math.max(10, Math.round(11 * sc)) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('松手锁泡!', bx, by - r - 11 * sc);
      } else if (isArmedTarget) {
        ctx.fillStyle = '#8F4D0B';
        ctx.font = '800 ' + Math.max(9.5, Math.round(10.5 * sc)) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('点此锁泡', bx, by - r - 9 * sc);
      }

      if (b.locked && b.pendingIngredient) {
        var ing = global.MochiData.getIngredientById(b.pendingIngredient);
        ctx.fillStyle = ing.color;
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.48, 0, Math.PI * 2);
        ctx.fill();

        var lockMax = b.lockMax || 4.2;
        var frac = Math.max(0, Math.min(1, b.lockTimer / lockMax));
        ctx.strokeStyle = '#E5A224';
        ctx.lineWidth = 3.2 * sc;
        ctx.beginPath();
        ctx.arc(bx, by, r + 5 * sc, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
        ctx.stroke();

        var arrowY = by - r - 12 * sc - Math.sin(t * 10) * 3 * sc;
        ctx.fillStyle = '#B83B2A';
        ctx.font = '800 ' + Math.max(10, Math.round(11 * sc)) + 'px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(layout.showKeyHints ? '点泡 / 上拉 / F 封馅!' : '点泡或上拉翻面封馅!', bx, arrowY);
      }
      ctx.restore();
    }
  };

  // 双面 72-78% 琥珀金带火候双表（清楚展示正反两面当前熟度、72-78% 黄金区与焦糊预警区）
  MochiRenderer.prototype._renderDonenessGauges = function (ctx, layout, state, t) {
    var rect = layout.gaugeRect;
    if (!rect) return;
    var phys = state.physics;
    var topV = Math.max(0, Math.min(1, phys.avgBakeTop));
    var botV = Math.max(0, Math.min(1, phys.avgBakeBot));
    var topPct = Math.round(topV * 100);
    var botPct = Math.round(botV * 100);
    var topGold = topV >= 0.72 && topV <= 0.78;
    var botGold = botV >= 0.72 && botV <= 0.78;
    var bothGold = topGold && botGold;
    var isCharred = ((topV + botV) * 0.5) >= 0.84 || phys.maxBake >= 0.93;
    var botHotWarn = !isCharred && botV >= 0.78 && topV < 0.70;

    ctx.save();
    ctx.fillStyle = bothGold ? 'rgba(255, 245, 206, 0.96)' : 'rgba(247, 240, 226, 0.93)';
    ctx.strokeStyle = isCharred ? '#7A3022' : (bothGold ? '#C87D14' : (botHotWarn ? '#C44A24' : '#6A4C34'));
    ctx.lineWidth = (bothGold || botHotWarn) ? 2.0 : 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
    else ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.fill();
    ctx.stroke();

    // 顶部一行迷你标题说明 72-78% 琥珀金带
    var hdr = isCharred
      ? '过火焦糊 · 撒豆粉可抢救'
      : (bothGold ? '双面 72-78% 琥珀金 · 拍铃出炉!' : (botHotWarn ? '底面快过火 · 快翻面烤另一面!' : '双面火候 · 72-78% 琥珀金带'));
    ctx.font = '800 ' + (rect.compact ? '8.5px' : '9.5px') + ' "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isCharred ? '#7A281A' : (bothGold ? '#A8480C' : (botHotWarn ? '#B83B2A' : '#6C4B2C'));
    ctx.fillText(hdr, rect.x + rect.w * 0.5, rect.y + 10.5);

    // 左右双轨（面=朝上、底=烤面，中间留出清晰呼吸间距）
    var midGap = rect.compact ? 8 : 12;
    var halfW = (rect.w - 14 - midGap) * 0.5;
    var trackY = rect.y + 18;
    var trackH = 8;
    var sides = [
      { label: '面', val: topV, pct: topPct, gold: topGold, x0: rect.x + 7 },
      { label: '底', val: botV, pct: botPct, gold: botGold, x0: rect.x + 7 + halfW + midGap }
    ];

    for (var i = 0; i < 2; i++) {
      var s = sides[i];
      var lblW = 14;
      var pctW = rect.compact ? 22 : 26;
      var trX = s.x0 + lblW;
      var trW = Math.max(26, halfW - lblW - pctW - 2);

      // 标签
      ctx.font = '800 ' + (rect.compact ? '9.5px' : '10px') + ' "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = s.gold ? '#A8520A' : (i === 1 && botHotWarn ? '#B83B2A' : '#4E3724');
      ctx.fillText(s.label, s.x0, trackY + 7.2);

      // 槽底
      ctx.fillStyle = 'rgba(89, 65, 46, 0.16)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(trX, trackY, trW, trackH, 4);
      else ctx.rect(trX, trackY, trW, trackH);
      ctx.fill();

      // 84-100% 焦糊警戒带
      ctx.fillStyle = 'rgba(148, 52, 34, 0.24)';
      ctx.fillRect(trX + trW * 0.84, trackY, trW * 0.16, trackH);

      // 实时进度填充
      var fillW = Math.max(0, Math.min(trW, trW * s.val));
      if (fillW > 0.5) {
        ctx.fillStyle = s.val >= 0.84 ? '#5D3022' : (s.gold ? '#E8A01E' : global.MochiData.sampleBakeHex(Math.max(0.28, s.val)));
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(trX, trackY, fillW, trackH, 4);
        else ctx.rect(trX, trackY, fillW, trackH);
        ctx.fill();
      }

      // 72-78% 琥珀金带醒目高亮框（置顶叠加，绝不被进度条盖掉）
      var gzX = trX + trW * 0.72;
      var gzW = Math.max(4, trW * 0.08);
      ctx.fillStyle = s.gold ? 'rgba(255, 232, 128, 0.72)' : 'rgba(240, 178, 38, 0.45)';
      ctx.fillRect(gzX, trackY - 1, gzW, trackH + 2);
      ctx.strokeStyle = s.gold ? '#B85A08' : '#C27A14';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(gzX, trackY - 1, gzW, trackH + 2);

      // 当前位置指针细线
      var ptrX = trX + fillW;
      ctx.fillStyle = '#3B2414';
      ctx.fillRect(ptrX - 1, trackY - 1.5, 2, trackH + 3);

      // 百分比数字
      ctx.font = '800 ' + (rect.compact ? '9.5px' : '10px') + ' "PingFang SC", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = s.val >= 0.84 ? '#8A2618' : (s.gold ? '#A84E0A' : '#3E2B1C');
      ctx.fillText(s.pct + '%', s.x0 + halfW, trackY + 7.2);
    }

    if (bothGold) {
      var pulseA = 0.25 + 0.25 * Math.sin(t * 9);
      ctx.strokeStyle = 'rgba(232, 154, 24, ' + pulseA.toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, 10);
      else ctx.rect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 金丝连翻 ×5 炉缘金焰喝彩环
  MochiRenderer.prototype._renderGoldFlameCheer = function (ctx, layout, baker, timer, t) {
    if (!baker.sparkleSprite) return;
    var a = Math.min(1, timer / 0.6);
    var gx = layout.grillX;
    var gy = layout.grillY;
    var ringR = layout.grillR * 1.04;
    ctx.save();
    ctx.globalAlpha = a * 0.88;
    for (var i = 0; i < 10; i++) {
      var ang = (i / 10) * Math.PI * 2 + t * 1.6;
      var sx = gx + Math.cos(ang) * ringR;
      var sy = gy + Math.sin(ang) * ringR;
      var sz = (14 + Math.sin(t * 12 + i) * 3.5) * layout.scale;
      ctx.drawImage(baker.sparkleSprite, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    ctx.restore();
  };

  // 炭炉左上外缘「金丝连翻 Combo」高对比深琥珀铜印徽记（含 ×3 / ×5 里程碑点位）
  MochiRenderer.prototype._renderComboBadge = function (ctx, layout, state, t) {
    var count = state.comboFlips;
    var bx = Math.max(58, layout.grillX - layout.grillR * 0.98);
    var by = Math.max(76, layout.grillY - layout.grillR * 0.88);
    var pop = 1 + Math.sin(this.comboPop * Math.PI) * 0.18;
    var bw = 96;
    var bh = 24;

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(pop, pop);
    ctx.fillStyle = count >= 5 ? '#FFE79A' : (count >= 3 ? '#FFF1BE' : 'rgba(252, 245, 224, 0.96)');
    ctx.strokeStyle = count >= 3 ? '#8F4210' : '#7A4618';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, 12);
    else ctx.rect(-bw * 0.5, -bh * 0.5, bw, bh);
    ctx.fill();
    ctx.stroke();

    // 高对比深琥珀铜印圆点 + 金色四芒星
    var sx = -bw * 0.5 + 12;
    ctx.fillStyle = count >= 5 ? '#A83214' : '#7A3A0E';
    ctx.beginPath();
    ctx.arc(sx, 0, 7.2, 0, Math.PI * 2);
    ctx.fill();
    var starR = 4.6 + Math.sin(t * 9) * 0.4;
    ctx.fillStyle = '#FFE882';
    ctx.beginPath();
    ctx.moveTo(sx, -starR);
    ctx.quadraticCurveTo(sx + 0.8, -0.8, sx + starR, 0);
    ctx.quadraticCurveTo(sx + 0.8, 0.8, sx, starR);
    ctx.quadraticCurveTo(sx - 0.8, 0.8, sx - starR, 0);
    ctx.quadraticCurveTo(sx - 0.8, -0.8, sx, -starR);
    ctx.fill();

    ctx.font = '800 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = count >= 3 ? '#8A2D0E' : '#6E3B10';
    ctx.fillText('金丝连翻 ×' + count, 8, 3.8);
    ctx.restore();
  };

  // 竹骨纸扇渲染（统一文案「拍扇降温」，火旺时微蓝清风环提示可降温护泡）
  MochiRenderer.prototype._renderFan = function (ctx, layout, baker, phys, t) {
    if (!baker.fanSprite) return;
    var f = layout.fan;
    var swing = Math.sin(this.fanSwing * Math.PI * 2) * 0.42;
    var needCool = phys.firePower >= 0.78 || phys.avgBakeBot >= 0.66 || phys.sweatIntensity > 0.35;

    if (needCool) {
      ctx.save();
      ctx.strokeStyle = 'rgba(54, 132, 168, ' + (0.36 + 0.28 * Math.sin((t || 0) * 6)).toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(-0.22 + swing);
    var s = f.r * 2.15;
    ctx.drawImage(baker.fanSprite, -s * 0.5, -s * 0.5, s, s);
    ctx.restore();

    ctx.save();
    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = needCool ? '#225A74' : '#4A3320';
    ctx.fillText(layout.showKeyHints ? '拍扇降温(空)' : '拍扇降温', f.x, f.y + f.r + 14);
    ctx.restore();
  };

  // 5 只粗陶配料碟渲染（含点选激活环、单馅已封后隐藏炼金配对暖金呼吸微光与桌面键位角标）
  MochiRenderer.prototype._renderDishes = function (ctx, layout, baker, state, t) {
    var phys = state.physics;
    var sealed = phys.sealed;
    var hasCombo = !!phys.alchemyCombo;
    var selectedId = state.selectedIngredient;
    var Data = global.MochiData;

    for (var i = 0; i < layout.dishes.length; i++) {
      var d = layout.dishes[i];
      var spr = baker.dishSprites[d.id];
      var isSealed = sealed.indexOf(d.id) !== -1;
      var isSelected = selectedId === d.id;
      var isPartner = Data.isAlchemyPartner(d.id, sealed, hasCombo);

      // 隐藏炼金配对暖金呼吸微光环 + 碟顶暖金「合炼」胶囊微标
      if (isPartner && !isSelected) {
        var glowA = 0.48 + 0.36 * Math.sin(t * 4.8 + i);
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 162, 34, ' + glowA.toFixed(2) + ')';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 3.5, 0, Math.PI * 2);
        ctx.stroke();

        // 碟顶「合炼」暖金胶囊微标
        var pillBob = Math.sin(t * 5.8 + i) * 1.4;
        var pw = 34;
        var ph = 15;
        var px = d.x - pw * 0.5;
        var py = d.y - d.r - ph - 3 + pillBob;
        ctx.fillStyle = '#FFE999';
        ctx.strokeStyle = '#B26510';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px, py, pw, ph, 7.5);
        else ctx.rect(px, py, pw, ph);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 9.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#8A3B0C';
        ctx.fillText('合炼', d.x, py + 10.8);
        ctx.restore();
      }

      if (spr) {
        var sz = d.r * 2.12;
        ctx.drawImage(spr, d.x - sz * 0.5, d.y - sz * 0.5, sz, sz);
      }
      if (isSelected) {
        ctx.save();
        ctx.strokeStyle = '#B83B2A';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 4.2 + Math.sin(t * 9) * 1.2, 0, Math.PI * 2);
        ctx.stroke();
        var spw = 34;
        var sph = 15;
        var spx = d.x - spw * 0.5;
        var spy = d.y - d.r - sph - 3;
        ctx.fillStyle = '#B83B2A';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(spx, spy, spw, sph, 7.5);
        else ctx.rect(spx, spy, spw, sph);
        ctx.fill();
        ctx.font = '800 9.5px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFF9EE';
        ctx.fillText('已选', d.x, spy + 10.8);
        ctx.restore();
      } else if (isSealed) {
        ctx.strokeStyle = '#3C6E47';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r + 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 桌面端显示数字键角标（触屏端按 PR #19 严格隐藏）
      if (layout.showKeyHints) {
        ctx.save();
        var kx = d.x - d.r + 2;
        var ky = d.y - d.r + 2;
        ctx.fillStyle = 'rgba(247, 240, 226, 0.94)';
        ctx.strokeStyle = '#6A4C34';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(kx, ky, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '800 9px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#4A3320';
        ctx.fillText(d.ing.key, kx, ky + 3.2);
        ctx.restore();
      }

      ctx.font = '700 11px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected ? '#B83B2A' : (isSealed ? '#2F5E39' : (isPartner ? '#A85C0C' : '#4A3320'));
      ctx.fillText(isPartner ? (d.ing.shortName + '✦') : d.ing.shortName, d.x, d.y + d.r + 14);
    }
  };

  // 右侧中腰拉丝黄铜出炉铃 + 实时火候倍率牌（联动第三幕海苔锁焦翠绿稳态框 / 豆粉救火金光跳回）
  MochiRenderer.prototype._renderBell = function (ctx, layout, baker, state, t) {
    var b = layout.bell;
    var phys = state.physics;
    var mult = global.MochiData.computeBellMultiplier(phys.avgBakeTop, phys.avgBakeBot, phys.maxBake);
    var inGold = mult >= 1.85;
    var charred = mult <= 0.70;
    var noriLocked = phys.noriLockTimer > 0;
    var kinakoGlow = state.kinakoFlashTimer > 0;
    var bounce = Math.sin(this.bellBounce * Math.PI) * 5;
    var pulse = (inGold || kinakoGlow) ? (1 + Math.sin(t * 9) * 0.06) : 1;

    ctx.save();
    ctx.translate(b.x, b.y + bounce);
    ctx.scale(pulse, pulse);
    if ((inGold || kinakoGlow) && baker.sparkleSprite) {
      ctx.globalAlpha = 0.75 + Math.sin(t * 7) * 0.25;
      ctx.drawImage(baker.sparkleSprite, -b.r * 1.1, -b.r * 1.15, 22, 22);
      ctx.drawImage(baker.sparkleSprite, b.r * 0.45, -b.r * 1.0, 18, 18);
      ctx.globalAlpha = 1;
    }
    if (baker.bellSprite) {
      var sz = b.r * 2.2;
      ctx.drawImage(baker.bellSprite, -sz * 0.5, -sz * 0.5, sz, sz);
    }
    ctx.restore();

    // 海苔锁焦期间：在黄铜铃外围绘制清晰的 5 秒剩余锁焦环形进度条
    if (noriLocked) {
      var ringFrac = Math.max(0, Math.min(1, phys.noriLockTimer / 5.0));
      var ringR = b.r + 6.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(42, 120, 68, 0.22)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#2A934E';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(b.x, b.y, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + ringFrac * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (kinakoGlow) {
      // 豆粉抢救金光回弹外环
      ctx.save();
      ctx.strokeStyle = 'rgba(232, 154, 24, ' + (0.45 + 0.4 * Math.sin(t * 14)).toFixed(2) + ')';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 6 + Math.sin(t * 14) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 铃下木牌：直显实时拍铃倍率 + 锁焦翠绿稳态框 / 豆粉救火金光跳回
    var pillW = 66;
    var pillH = 24;
    var px = b.x - pillW * 0.5;
    var py = b.y + b.r + 4;
    ctx.save();
    if (kinakoGlow) {
      var kPop = 1 + Math.sin(t * 16) * 0.05;
      ctx.translate(b.x, py + pillH * 0.5);
      ctx.scale(kPop, kPop);
      ctx.translate(-b.x, -(py + pillH * 0.5));
    }

    var fillCol = '#F7EFE0';
    var strokeCol = '#59412E';
    var txtCol = '#4A3320';
    var lineW = 1.6;

    if (noriLocked) {
      fillCol = '#E0F5E6';
      strokeCol = '#2A7844';
      txtCol = '#1D5C32';
      lineW = 2.4;
    } else if (kinakoGlow) {
      fillCol = '#FFF4B8';
      strokeCol = '#D68214';
      txtCol = '#B4351C';
      lineW = 2.6;
    } else if (inGold) {
      fillCol = '#FFF1B8';
      strokeCol = '#C47D18';
      txtCol = '#B83B2A';
      lineW = 2.0;
    } else if (charred) {
      fillCol = '#E6CEBF';
      strokeCol = '#6B3426';
      txtCol = '#5E2B20';
    }

    ctx.fillStyle = fillCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px, py, pillW, pillH, 6);
    else ctx.rect(px, py, pillW, pillH);
    ctx.fill();
    ctx.stroke();

    // 海苔锁焦稳态进度条
    if (noriLocked) {
      var frac = Math.max(0, Math.min(1, phys.noriLockTimer / 5.0));
      ctx.fillStyle = 'rgba(46, 138, 76, 0.28)';
      ctx.fillRect(px + 2, py + pillH - 4, (pillW - 4) * frac, 2.5);
    }

    ctx.font = '800 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = txtCol;
    var prefix = noriLocked ? '锁 ' : (kinakoGlow ? '回金 ' : (inGold ? '拍铃 ' : '出炉 '));
    ctx.fillText(prefix + '×' + mult.toFixed(2), b.x, py + 15.5);
    if (layout.showKeyHints) {
      ctx.font = '700 9.5px "PingFang SC", sans-serif';
      ctx.fillStyle = '#6A4C34';
      ctx.fillText('Enter 出炉', b.x, py + pillH + 11);
    }
    ctx.restore();
  };

  // 第三幕终盘真正「单局二选一」木签（带情境化脉动推荐微标）
  MochiRenderer.prototype._drawFinisherTag = function (ctx, r, label, bg, border, text, alpha, pulseScale, recBadgeCol) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pulseScale && pulseScale !== 1) {
      var cx = r.x + r.w * 0.5;
      var cy = r.y + r.h * 0.5;
      ctx.translate(cx, cy);
      ctx.scale(pulseScale, pulseScale);
      ctx.translate(-cx, -cy);
    }
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = recBadgeCol ? 2.4 : 1.8;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, 6);
    else ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = text;
    ctx.fillText(label, r.x + r.w * 0.5, r.y + r.h * 0.66);

    if (recBadgeCol) {
      var tw = 28;
      var th = 13;
      var tx = r.x + r.w - tw - 2;
      var ty = r.y - 7;
      ctx.fillStyle = recBadgeCol;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(tx, ty, tw, th, 6);
      else ctx.rect(tx, ty, tw, th);
      ctx.fill();
      ctx.font = '800 8.5px "PingFang SC", sans-serif';
      ctx.fillStyle = '#FFFDF5';
      ctx.fillText('推荐', tx + tw * 0.5, ty + 9.4);
    }
    ctx.restore();
  };

  MochiRenderer.prototype._renderAct3Finishers = function (ctx, layout, state, t) {
    var choice = state.usedEndgameChoice;
    var phys = state.physics;
    var lockSec = phys.noriLockTimer;
    var multNow = global.MochiData.computeBellMultiplier(phys.avgBakeTop, phys.avgBakeBot, phys.maxBake);

    var recKinako = choice === null && phys.maxBake >= 0.78;
    var recNori = choice === null && !recKinako && multNow >= 1.80;
    var pulseVal = 1 + Math.sin(t * 7.5) * 0.036;

    var noriLabel = choice === 'nori'
      ? (lockSec > 0 ? ('海苔锁焦 ' + lockSec.toFixed(1) + 's') : '已选·海苔围兜')
      : (choice === 'kinako' ? '二选一已锁' : (layout.showKeyHints ? '系海苔锁焦(Q)' : '系海苔锁焦'));
    var noriBg = choice === 'kinako' ? '#E4DDD2' : (recNori ? '#D2F2DA' : '#DFEFE0');
    var noriBorder = choice === 'kinako' ? '#9C9082' : (recNori ? '#1E7A3C' : '#2D5E3A');
    var noriTxt = choice === 'kinako' ? '#85796C' : '#1A4A28';
    var noriAlpha = choice === 'kinako' ? 0.50 : (choice === 'nori' ? 0.94 : 0.99);

    var kinakoLabel = choice === 'kinako'
      ? '已选·黄豆粉雨'
      : (choice === 'nori' ? '二选一已锁' : (layout.showKeyHints ? '撒豆粉抢救(E)' : '撒豆粉抢救'));
    var kinakoBg = choice === 'nori' ? '#E4DDD2' : (recKinako ? '#FFE4A8' : '#FAECCF');
    var kinakoBorder = choice === 'nori' ? '#9C9082' : (recKinako ? '#C45A14' : '#9E6B24');
    var kinakoTxt = choice === 'nori' ? '#85796C' : '#733D0C';
    var kinakoAlpha = choice === 'nori' ? 0.50 : (choice === 'kinako' ? 0.94 : 0.99);

    this._drawFinisherTag(ctx, layout.finisherNori, noriLabel, noriBg, noriBorder, noriTxt, noriAlpha, recNori ? pulseVal : 1, recNori ? '#237A3E' : null);
    this._drawFinisherTag(ctx, layout.finisherKinako, kinakoLabel, kinakoBg, kinakoBorder, kinakoTxt, kinakoAlpha, recKinako ? pulseVal : 1, recKinako ? '#C24D18' : null);
  };

  // 第三幕跨入瞬间 0.9s 轻量呼吸横幅
  MochiRenderer.prototype._renderAct3Banner = function (ctx, layout, timer) {
    var prog = timer / 0.95;
    var alpha = prog > 0.78 ? (1 - prog) / 0.22 : (prog < 0.28 ? prog / 0.28 : 1);
    var bw = Math.min(layout.w - 28, 286);
    var bh = 26;
    var bx = layout.grillX - bw * 0.5;
    var by = Math.max(58, (layout.grillOuterTop || (layout.grillY - layout.grillR * 1.14)) - 34);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.95, alpha));
    ctx.fillStyle = 'rgba(184, 59, 42, 0.92)';
    ctx.strokeStyle = '#FFE4A0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 13);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF9EB';
    ctx.fillText('终幕 · 提灯红烬 ｜ 海苔锁焦 / 豆粉抢救二选一', layout.grillX, by + 16.8);
    ctx.restore();
  };

  MochiRenderer.prototype._renderDraggedIngredient = function (ctx, drag, t, layout, phys) {
    var ing = global.MochiData.getIngredientById(drag.ingId);
    var drawX = drag.x;
    var drawY = drag.y - (drag.isTouch ? 34 : 8);

    // 磁吸接近鼓泡时绘制暖金牵引虚线并将馅料轻吸向泡心
    if (drag.snapBubble && drag.snapBubble.active && layout && phys) {
      var bx = layout.grillX + drag.snapBubble.wx * layout.scale;
      var by = layout.grillY + drag.snapBubble.wy * layout.scale - phys.stretchLift * layout.scale;
      ctx.save();
      ctx.strokeStyle = 'rgba(218, 126, 20, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash(DASH_INTRO);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.moveTo(drawX, drawY);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash(DASH_NONE);
      ctx.restore();

      drawX = drawX * 0.65 + bx * 0.35;
      drawY = drawY * 0.65 + by * 0.35;
    }

    ctx.save();
    ctx.translate(drawX, drawY);
    var pulse = (drag.snapBubble ? 1.14 : 1.0) + Math.sin(t * 14) * 0.08;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(255, 250, 236, 0.94)';
    ctx.strokeStyle = drag.snapBubble ? '#D47612' : ing.rimColor;
    ctx.lineWidth = drag.snapBubble ? 3.0 : 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ing.color;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    if (drag.hoverTimer > 0.15) {
      var prog = Math.min(1, drag.hoverTimer / 0.5);
      ctx.strokeStyle = '#E59F28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 21, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 3 秒情境化封馅两步可视化引导：首泡出现即以暖金动线直连底排配料碟 -> 鼓泡，锁泡后秒切上拉翻面提示
  MochiRenderer.prototype._renderSealGuide = function (ctx, layout, state, t) {
    var phys = state.physics;
    var sc = layout.scale;
    var phase = state.sealGuidePhase;
    var targetBub = null;
    for (var i = 0; i < phys.bubbles.length; i++) {
      var b = phys.bubbles[i];
      if (!b.active) continue;
      if (phase === 2 && b.locked) { targetBub = b; break; }
      if (phase === 1 && !b.locked && !b.lockedOnce) { targetBub = b; break; }
    }
    if (!targetBub) return;

    var alpha = Math.min(1, state.sealGuideTimer / 0.55);
    var bx = layout.grillX + targetBub.wx * sc;
    var by = layout.grillY + targetBub.wy * sc - phys.stretchLift * sc;
    var outerTop = layout.grillOuterTop || (layout.grillY - layout.grillR * 1.14);
    var minBoxY = layout.isMobileLandscape ? 46 : (layout.isShortWide ? 52 : (layout.w <= 420 ? 94 : 62));
    var boxY = Math.max(minBoxY, outerTop - 30);
    var bob = Math.sin(t * 5.5) * 2;

    ctx.save();
    ctx.globalAlpha = alpha * 0.96;

    if (phase === 1) {
      // 动线：底排「黄油/芝士」碟 -> 鼓泡暖金脉动靶心
      var dish = layout.dishes[0] || layout.dishes[1];
      if (dish) {
        var pulse = 0.52 + 0.42 * Math.sin(t * 8);
        ctx.strokeStyle = 'rgba(232, 154, 24, ' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(dish.x, dish.y, dish.r + 5 + Math.sin(t * 8) * 1.5, 0, Math.PI * 2);
        ctx.stroke();

        // 鼓泡暖金呼吸靶环
        var br = (targetBub.radius + 7) * sc + Math.sin(t * 10) * 2;
        ctx.strokeStyle = '#E08A18';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();

        // 虚线动线与流动光点（从碟顶弧向鼓泡）
        var sx = dish.x;
        var sy = dish.y - dish.r - 4;
        var ctrlX = (sx + bx) * 0.5 - 32 * sc;
        var ctrlY = (sy + by) * 0.5;
        ctx.strokeStyle = 'rgba(196, 114, 18, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash(DASH_INTRO);
        ctx.lineDashOffset = -t * 28;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, bx, by + br * 0.7);
        ctx.stroke();
        ctx.setLineDash(DASH_NONE);

        var u = (t * 0.85) % 1;
        var inv = 1 - u;
        var dotX = inv * inv * sx + 2 * inv * u * ctrlX + u * u * bx;
        var dotY = inv * inv * sy + 2 * inv * u * ctrlY + u * u * (by + br * 0.7);
        ctx.fillStyle = '#FFE484';
        ctx.strokeStyle = '#B85A14';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dotX, dotY, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (phase === 2) {
      // 锁泡后直接画上拉甩翻弧箭
      var arcCx = layout.grillX + phys.faceX * sc;
      var arcCy = layout.grillY + phys.faceY * sc - 12 * sc;
      ctx.strokeStyle = '#B83B2A';
      ctx.lineWidth = 2.6 * sc;
      ctx.setLineDash(DASH_INTRO);
      ctx.lineDashOffset = -t * 32;
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, 62 * sc, Math.PI * 1.16, Math.PI * 1.78);
      ctx.stroke();
      ctx.setLineDash(DASH_NONE);
      var tipX = arcCx + Math.cos(Math.PI * 1.78) * 62 * sc;
      var tipY = arcCy + Math.sin(Math.PI * 1.78) * 62 * sc;
      ctx.fillStyle = '#B83B2A';
      ctx.beginPath();
      ctx.moveTo(tipX + 6 * sc, tipY + 5 * sc);
      ctx.lineTo(tipX - 5 * sc, tipY + 2 * sc);
      ctx.lineTo(tipX + 2 * sc, tipY - 6 * sc);
      ctx.closePath();
      ctx.fill();
    }

    var guideTxt = phase === 2
      ? (layout.showKeyHints ? '封馅第 2 步：上拉翻面 / 点锁泡 / 按 F 封馅！' : '封馅第 2 步：点锁泡或上拉糯叽翻面封馅！')
      : (state.dragIngredient
        ? '对准闪光鼓泡松手锁泡！'
        : (layout.showKeyHints ? '封馅第 1 步：拖或点馅料入泡（或按 1-5 键）' : '封馅第 1 步：拖或点底排馅料入鼓泡'));
    var bw = Math.min(layout.w - 24, estimateBadgeWidth(guideTxt) + 6);
    var px = Math.max(12, Math.min(layout.w - bw - 12, layout.grillX - bw * 0.5));
    ctx.fillStyle = 'rgba(255, 246, 214, 0.97)';
    ctx.strokeStyle = phase === 2 ? '#B83B2A' : '#C67B16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px, boxY + bob, bw, 24, 12);
    else ctx.rect(px, boxY + bob, bw, 24);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = phase === 2 ? '#9C2B1A' : '#7A420E';
    ctx.fillText(guideTxt, px + bw * 0.5, boxY + 15.8 + bob);
    ctx.restore();
  };

  MochiRenderer.prototype._renderIntroHint = function (ctx, layout, t) {
    var alpha = Math.max(0, 1 - Math.max(0, t - 2.3) / 1.1);
    var cx = layout.grillX;
    var outerTop = layout.grillOuterTop || (layout.grillY - layout.grillR * 1.14);
    var minBoxY = layout.isMobileLandscape ? 46 : (layout.isShortWide ? 52 : 88);
    var boxY = Math.max(minBoxY, outerTop - 30);
    var bob = Math.sin(t * 5) * 2.5;
    var sc = layout.scale;
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;

    ctx.strokeStyle = '#B83B2A';
    ctx.lineWidth = 2.4 * sc;
    ctx.setLineDash(DASH_INTRO);
    ctx.beginPath();
    ctx.arc(cx, layout.grillY - 8 * sc, 64 * sc, Math.PI * 1.18, Math.PI * 1.72);
    ctx.stroke();
    ctx.setLineDash(DASH_NONE);
    var tipX = cx + Math.cos(Math.PI * 1.72) * 64 * sc;
    var tipY = layout.grillY - 8 * sc + Math.sin(Math.PI * 1.72) * 64 * sc;
    ctx.fillStyle = '#B83B2A';
    ctx.beginPath();
    ctx.moveTo(tipX + 6 * sc, tipY + 5 * sc);
    ctx.lineTo(tipX - 5 * sc, tipY + 2 * sc);
    ctx.lineTo(tipX + 2 * sc, tipY - 6 * sc);
    ctx.closePath();
    ctx.fill();

    var introTxt = layout.showKeyHints
      ? '上拉翻面(F) · 鼓泡投馅(1-5) · 72-78% 琥珀金拍铃'
      : '轻揉烤暖 · 上拉翻面 · 鼓泡即来投馅封心';
    var ibw = Math.min(layout.w - 24, estimateBadgeWidth(introTxt) + 8);
    ctx.fillStyle = 'rgba(247, 240, 226, 0.95)';
    ctx.strokeStyle = '#6B492D';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx - ibw * 0.5, boxY + bob, ibw, 24, 12);
    else ctx.rect(cx - ibw * 0.5, boxY + bob, ibw, 24);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 11.5px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#53351F';
    ctx.fillText(introTxt, cx, boxY + 15.8 + bob);
    ctx.restore();
  };

  MochiRenderer.prototype._renderParticles = function (ctx, baker) {
    ctx.save();
    for (var i = 0; i < MAX_PARTICLES; i++) {
      var p = this.particles[i];
      if (!p.active) continue;
      var a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      if (p.kind === 'steam' && baker.steamPuff) {
        ctx.drawImage(baker.steamPuff, p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      } else if (p.kind === 'sparkle' && baker.sparkleSprite) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.drawImage(baker.sparkleSprite, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
        ctx.restore();
      } else if (p.kind === 'heart') {
        var hr = p.size * 0.45;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + hr * 0.9);
        ctx.bezierCurveTo(p.x - hr * 1.4, p.y - hr * 0.1, p.x - hr * 0.9, p.y - hr * 1.2, p.x, p.y - hr * 0.45);
        ctx.bezierCurveTo(p.x + hr * 0.9, p.y - hr * 1.2, p.x + hr * 1.4, p.y - hr * 0.1, p.x, p.y + hr * 0.9);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  // 暖米底圆角徽章飘字（lineJoin='round' 彻底消灭描边尖刺，清晰无重叠）
  MochiRenderer.prototype._renderFloaters = function (ctx) {
    ctx.save();
    ctx.font = '800 12.5px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    for (var i = 0; i < MAX_FLOATERS; i++) {
      var f = this.floaters[i];
      if (!f.active) continue;
      var a = Math.min(1, (f.life / f.maxLife) * 1.7);
      var bw = f.badgeW;
      var bh = 23;
      var bx = f.x - bw * 0.5;
      var by = f.y - bh * 0.5 - 3;

      ctx.globalAlpha = a;
      // 柔和实体底影
      ctx.fillStyle = 'rgba(72, 46, 26, 0.22)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by + 2, bw, bh, 11.5);
      else ctx.rect(bx, by + 2, bw, bh);
      ctx.fill();

      // 暖米底圆角徽章
      ctx.fillStyle = 'rgba(253, 248, 236, 0.95)';
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 11.5);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.stroke();

      // 高对比焦糖字
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y + 1.5);
    }
    ctx.restore();
  };

  // 博物馆级 3D 窑变粗陶结算瓷盘糯叽肖像（与局内 100% 一致的焦糖尖猫耳 + 窑变釉环 + 立体光影 + 金星点缀）
  MochiRenderer.prototype.renderResultDish = function (canvas, phys, isCharred, baker) {
    if (!canvas) return;
    var bkr = baker || global.MochiBaker;
    if (bkr && bkr.ensureStaticSprites) bkr.ensureStaticSprites();
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var sc = w / 180;
    ctx.clearRect(0, 0, w, h);

    // 1. 预烘焙温润木晕 + 3D 窑变同心釉环粗陶瓷盘
    if (bkr && bkr.resultPlateCanvas) {
      ctx.drawImage(bkr.resultPlateCanvas, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#DFC49B';
      ctx.fillRect(0, 0, w, h);
    }

    var cx = w * 0.5;
    var cy = h * 0.535;
    var bodyRx = 45 * sc;
    var bodyRy = 38 * sc;

    // 2. 盘内暖柔接地投影
    if (bkr && bkr.shadowOval) {
      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.drawImage(bkr.shadowOval, cx - 54 * sc, cy + 8 * sc, 110 * sc, 52 * sc);
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(64, 38, 18, 0.24)';
      ctx.beginPath();
      ctx.ellipse(cx + 2 * sc, cy + 28 * sc, 46 * sc, 16 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. 焦糖小翘尾（与局内一致）
    ctx.save();
    ctx.translate(cx + 40 * sc, cy + 12 * sc);
    ctx.rotate(-0.22);
    ctx.fillStyle = isCharred ? '#4A3126' : '#E5A352';
    ctx.strokeStyle = '#533927';
    ctx.lineWidth = 2.4 * sc;
    ctx.beginPath();
    ctx.ellipse(6 * sc, -2 * sc, 10.5 * sc, 7.5 * sc, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4. 严格与局内 _renderEars 100% 一致的焦糖琥珀尖猫耳 + 暖桃耳窝
    var earFill = isCharred ? '#4A3126' : '#D98838';
    var innerEarFill = isCharred ? '#7D5B4E' : '#F6B79A';
    var earScale = 1.02 * sc;
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.translate(cx + s * 29 * sc, cy - 27 * sc);
      ctx.rotate(s * (isCharred ? 0.62 : 0.34));
      ctx.beginPath();
      ctx.moveTo(-12 * earScale, 9 * earScale);
      ctx.quadraticCurveTo(-5 * earScale, -22 * earScale, 1 * earScale, -23 * earScale);
      ctx.quadraticCurveTo(9 * earScale, -20 * earScale, 13 * earScale, 9 * earScale);
      ctx.closePath();
      ctx.fillStyle = earFill;
      ctx.fill();
      ctx.lineWidth = 2.5 * sc;
      ctx.strokeStyle = '#533927';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-5.5 * earScale, 2 * earScale);
      ctx.quadraticCurveTo(0, -14 * earScale, 6 * earScale, 2 * earScale);
      ctx.closePath();
      ctx.fillStyle = innerEarFill;
      ctx.fill();
      ctx.restore();
    }

    // 5. 2.5D 立体厚切焦脆底边
    var avg = (phys.avgBakeTop + phys.avgBakeBot) * 0.5;
    var botTint = global.MochiData.sampleBakeHex(isCharred ? 0.96 : Math.min(0.86, Math.max(0.24, avg * 1.15)));
    ctx.fillStyle = botTint;
    ctx.strokeStyle = '#533927';
    ctx.lineWidth = 2.5 * sc;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7.5 * sc, bodyRx * 0.98, bodyRy * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 6. 糯叽丰润主体 + 唯一内部 clip（底色、焦糖晕染、底部暖色体积阴影、流心纹理/海苔围兜、多层油润高光）
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1 * sc, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = isCharred ? '#462D23' : global.MochiData.sampleBakeHex(Math.min(0.75, avg * 0.85));
    ctx.fill();

    ctx.save();
    ctx.clip();

    // 6a. 焦糖手作烘烤色斑（复用预烘焙 bakeStamps，温润自然）
    if (!isCharred && bkr && bkr.bakeStamps && bkr.bakeStamps.length >= 4 && avg > 0.14) {
      var sIdx = avg < 0.36 ? 1 : (avg < 0.62 ? 2 : 3);
      ctx.globalAlpha = Math.min(0.72, avg * 0.85);
      ctx.drawImage(bkr.bakeStamps[sIdx], cx - 50 * sc, cy - 42 * sc, 100 * sc, 86 * sc);
      ctx.globalAlpha = 1;
    }

    // 6b. 立体球体体积阴影 + 底部暖色反光晕
    if (bkr && bkr.mochiVolumeShade) {
      ctx.globalAlpha = 0.88;
      ctx.drawImage(bkr.mochiVolumeShade, cx - bodyRx * 1.06, cy - bodyRy * 1.04, bodyRx * 2.12, bodyRy * 2.12);
      ctx.globalAlpha = 1;
    }
    if (!isCharred && bkr && bkr.emberRimBounce) {
      ctx.globalAlpha = 0.30;
      ctx.drawImage(bkr.emberRimBounce, cx - bodyRx * 1.05, cy - bodyRy * 0.25, bodyRx * 2.10, bodyRy * 1.75);
      ctx.globalAlpha = 1;
    }

    // 6c. 流心大理石纹理 / 单馅光泽流心
    ctx.lineCap = 'round';
    if (phys.alchemyCombo) {
      var combo = phys.alchemyCombo;
      for (var k = 0; k < 2; k++) {
        ctx.strokeStyle = k === 0 ? combo.swirlA : combo.swirlB;
        ctx.lineWidth = (6.8 - k * 1.8) * sc;
        ctx.beginPath();
        for (var a = 0; a < 16; a++) {
          var th = a * 0.42 + k * Math.PI + 0.5;
          var r = (5 + a * 1.9) * sc;
          var sx = cx + Math.cos(th) * r;
          var sy = cy + 6 * sc + Math.sin(th) * r * 0.72;
          if (a === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    } else if (phys.sealed.length > 0) {
      var ing = global.MochiData.getIngredientById(phys.sealed[phys.sealed.length - 1]);
      ctx.strokeStyle = ing.swirlColor;
      ctx.lineWidth = 6.5 * sc;
      ctx.beginPath();
      ctx.moveTo(cx - 26 * sc, cy + 13 * sc);
      ctx.bezierCurveTo(cx - 8 * sc, cy + 25 * sc, cx + 10 * sc, cy + 5 * sc, cx + 27 * sc, cy + 16 * sc);
      ctx.stroke();
      // 流心油润反光细线
      ctx.strokeStyle = 'rgba(255, 255, 245, 0.55)';
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath();
      ctx.moveTo(cx - 20 * sc, cy + 12 * sc);
      ctx.quadraticCurveTo(cx - 4 * sc, cy + 19 * sc, cx + 12 * sc, cy + 12 * sc);
      ctx.stroke();
    }

    // 6d. 黄豆粉金沙薄层
    if (phys.kinakoAmount > 0) {
      ctx.fillStyle = 'rgba(218, 162, 74, 0.42)';
      for (var kd = 0; kd < 18; kd++) {
        var ka = kd * 2.399;
        var kr = Math.sqrt((kd + 1) / 18) * 34 * sc;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ka) * kr, cy + Math.sin(ka) * kr * 0.85, 2.0 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6e. 丝绒顶光弧 + 油润高光点
    ctx.fillStyle = isCharred ? 'rgba(255, 238, 220, 0.16)' : 'rgba(255, 255, 252, 0.62)';
    ctx.beginPath();
    ctx.ellipse(cx - 14 * sc, cy - 19 * sc, 21 * sc, 8.5 * sc, -0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isCharred ? 'rgba(255, 240, 224, 0.24)' : 'rgba(255, 255, 255, 0.84)';
    ctx.beginPath();
    ctx.ellipse(cx - 23 * sc, cy - 22 * sc, 7 * sc, 3.2 * sc, -0.32, 0, Math.PI * 2);
    ctx.fill();

    // 6f. 翠绿烤海苔围兜（带弧边纹理与朱红绳结，与局内 100% 一致）
    if (phys.hasNoriBib) {
      this._renderNoriBib(ctx, cx, cy, sc * 0.86, 1, 0);
    }

    ctx.restore();

    // 7. 暖褐外轮廓墨线
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1 * sc, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.lineWidth = 2.7 * sc;
    ctx.strokeStyle = '#533927';
    ctx.stroke();

    // 8. 软萌小豆短手
    ctx.fillStyle = isCharred ? '#5A3D30' : '#FBF4E6';
    ctx.strokeStyle = '#533927';
    ctx.lineWidth = 2.0 * sc;
    ctx.beginPath(); ctx.ellipse(cx - 34 * sc, cy + 12 * sc, 8.6 * sc, 6.2 * sc, -0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx + 34 * sc, cy + 12 * sc, 8.6 * sc, 6.2 * sc, 0.32, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 9. 传神五官
    ctx.fillStyle = '#2A1D16';
    ctx.strokeStyle = '#2A1D16';
    ctx.lineWidth = 2.4 * sc;
    ctx.lineCap = 'round';
    if (isCharred) {
      ctx.beginPath(); ctx.ellipse(cx - 14 * sc, cy - 3 * sc, 4.4 * sc, 5.0 * sc, 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 14 * sc, cy - 3 * sc, 4.4 * sc, 5.0 * sc, -0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ED8F6';
      ctx.beginPath(); ctx.arc(cx - 16 * sc, cy + 2 * sc, 2.3 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 16 * sc, cy + 2 * sc, 2.3 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2A1D16';
      ctx.beginPath(); ctx.arc(cx, cy + 11 * sc, 4.8 * sc, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      // 头顶两缕可爱焦烟卷
      ctx.strokeStyle = 'rgba(92, 74, 66, 0.62)';
      ctx.lineWidth = 2.0 * sc;
      ctx.beginPath(); ctx.moveTo(cx - 8 * sc, cy - 42 * sc); ctx.quadraticCurveTo(cx - 14 * sc, cy - 52 * sc, cx - 6 * sc, cy - 60 * sc); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 9 * sc, cy - 40 * sc); ctx.quadraticCurveTo(cx + 15 * sc, cy - 50 * sc, cx + 8 * sc, cy - 58 * sc); ctx.stroke();
    } else {
      // 桃粉腮晕
      ctx.fillStyle = 'rgba(244, 134, 128, 0.56)';
      ctx.beginPath(); ctx.ellipse(cx - 23 * sc, cy + 5 * sc, 7.2 * sc, 4.2 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 23 * sc, cy + 5 * sc, 7.2 * sc, 4.2 * sc, 0, 0, Math.PI * 2); ctx.fill();

      // 亮晶晶大豆眼 + 星芒主高光 + 柔珠副高光
      ctx.fillStyle = '#2A1D16';
      ctx.beginPath(); ctx.ellipse(cx - 15 * sc, cy - 4 * sc, 5.2 * sc, 6.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 15 * sc, cy - 4 * sc, 5.2 * sc, 6.0 * sc, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE87C';
      ctx.beginPath(); ctx.arc(cx - 16.6 * sc, cy - 6.0 * sc, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 13.4 * sc, cy - 6.0 * sc, 2.2 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFDF8';
      ctx.beginPath(); ctx.arc(cx - 13.3 * sc, cy - 2.0 * sc, 1.1 * sc, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 16.7 * sc, cy - 2.0 * sc, 1.1 * sc, 0, Math.PI * 2); ctx.fill();

      // 软萌猫咪微笑嘴
      ctx.strokeStyle = '#4A2F22';
      ctx.lineWidth = 2.2 * sc;
      ctx.beginPath(); ctx.arc(cx - 3.8 * sc, cy + 4.8 * sc, 3.8 * sc, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 3.8 * sc, cy + 4.8 * sc, 3.8 * sc, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();

      // 10. 盘缘与耳畔点缀小金星粒子
      if (bkr && bkr.sparkleSprite) {
        ctx.drawImage(bkr.sparkleSprite, cx - 58 * sc, cy - 48 * sc, 20 * sc, 20 * sc);
        ctx.drawImage(bkr.sparkleSprite, cx + 40 * sc, cy - 52 * sc, 16 * sc, 16 * sc);
        ctx.drawImage(bkr.sparkleSprite, cx + 44 * sc, cy + 20 * sc, 14 * sc, 14 * sc);
      }
    }
  };

  global.MochiRenderer = new MochiRenderer();
})(window);

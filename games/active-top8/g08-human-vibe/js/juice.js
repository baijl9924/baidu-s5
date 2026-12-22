/* Tactile juice, 3-style pop-comic popup engine & payload input-buffer kernel
 * for 《活人感大作战：今天也要装正常》 (04-human-vibe).
 * Zero-GC fixed pools, cached popup text width, triple-outline crisp popups,
 * star/ring/spark/rect particles, hitstop-safe VFX lifetime. ES5/ES2017 compatible.
 */
(function (root) {
  'use strict';

  var PARTICLE_POOL_SIZE = 280;
  var POPUP_POOL_SIZE = 44;
  var MAX_DT = 0.05;
  var MAX_HITSTOP_MS = 95;
  var MAX_FLASH_ALPHA = 0.34;
  var MAX_FLASH_SEC = 0.18;
  var REDUCED_FLASH_ALPHA = 0.12;
  var DEFAULT_BUFFER_MS = 180;

  function clamp(val, min, max) {
    if (val < min) return min;
    if (val > max) return max;
    return val;
  }

  function clampDt(rawSec) {
    var v = Number(rawSec);
    if (!isFinite(v) || v < 0) return 0;
    if (v > MAX_DT) return MAX_DT;
    return v;
  }

  function makeEmptyParticle() {
    return {
      active: false,
      kind: 'dot',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      endSize: 0,
      lineWidth: 2.5,
      color: '#ffffff',
      alpha: 1,
      life: 0,
      maxLife: 0.3,
      gravity: 0,
      drag: 0,
      rot: 0,
      vrot: 0
    };
  }

  function makeEmptyPopup() {
    return {
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: -48,
      text: '',
      color: '#FFD93D',
      strokeColor: '#1D1D2C',
      badgeColor: '',
      style: 'pill', // 'pill' | 'burst' | 'speech' | 'raw'
      fontSize: 19,
      cachedFont: '900 19px system-ui, -apple-system, sans-serif',
      cachedW: 0,
      life: 0,
      maxLife: 0.72,
      scale: 1,
      rot: 0
    };
  }

  function createJuiceState() {
    var particles = [];
    var popups = [];
    var i;
    for (i = 0; i < PARTICLE_POOL_SIZE; i++) {
      particles.push(makeEmptyParticle());
    }
    for (i = 0; i < POPUP_POOL_SIZE; i++) {
      popups.push(makeEmptyPopup());
    }
    return {
      trauma: 0,
      hitStopMs: 0,
      shakeTime: 0,
      shakeX: 0,
      shakeY: 0,
      shakeRot: 0,
      maxOffset: 10,
      maxAngle: 0.024,
      traumaDecay: 1.9,
      flashColor: '#ffffff',
      flashAlpha: 0,
      flashDuration: 0,
      flashRemaining: 0,
      reduceMotion: false,
      reduceFlash: false,
      particles: particles,
      particleCursor: 0,
      activeParticles: 0,
      popups: popups,
      popupCursor: 0,
      activePopups: 0,
      stepOut: { simDt: 0, shakeX: 0, shakeY: 0, shakeRot: 0, hitStopped: false }
    };
  }

  function triggerHitStop(js, ms) {
    if (!js) return 0;
    var dur = Number(ms);
    if (!isFinite(dur) || dur <= 0) return js.hitStopMs;
    if (dur > MAX_HITSTOP_MS) dur = MAX_HITSTOP_MS;
    if (dur > js.hitStopMs) {
      js.hitStopMs = dur;
    }
    return js.hitStopMs;
  }

  function addTrauma(js, amount) {
    if (!js) return 0;
    var a = Number(amount);
    if (!isFinite(a) || a <= 0) return js.trauma;
    js.trauma = clamp(js.trauma + a, 0, 1);
    return js.trauma;
  }

  function triggerFlash(js, color, alpha, durationMs) {
    if (!js) return;
    var a = Number(alpha);
    if (!isFinite(a) || a < 0) a = 0;
    if (a > MAX_FLASH_ALPHA) a = MAX_FLASH_ALPHA;
    if (js.reduceFlash && a > REDUCED_FLASH_ALPHA) a = REDUCED_FLASH_ALPHA;

    var dur = Number(durationMs);
    if (!isFinite(dur) || dur < 0) dur = 0;
    var durSec = dur / 1000;
    if (durSec > MAX_FLASH_SEC) durSec = MAX_FLASH_SEC;

    js.flashColor = color || '#ffffff';
    js.flashAlpha = a;
    js.flashDuration = durSec;
    js.flashRemaining = durSec;
  }

  function stepJuice(js, rawDt) {
    var dt = clampDt(rawDt);
    var hitStopped = false;
    var simDt = dt;
    var i, p, q, dragFactor, activeP, activePop, mag;

    if (!js) {
      return { simDt: dt, shakeX: 0, shakeY: 0, shakeRot: 0, hitStopped: false };
    }

    if (js.hitStopMs > 0) {
      hitStopped = true;
      simDt = 0;
      js.hitStopMs -= dt * 1000;
      if (js.hitStopMs < 0.0001) js.hitStopMs = 0;
    }

    if (js.trauma > 0) {
      js.trauma = Math.max(0, js.trauma - js.traumaDecay * dt);
      js.shakeTime += dt * 34;
      mag = js.trauma * js.trauma;
      if (js.reduceMotion) mag = 0;
      js.shakeX = (0.65 * Math.sin(js.shakeTime * 1.73) + 0.35 * Math.sin(js.shakeTime * 3.11)) * js.maxOffset * mag;
      js.shakeY = (0.65 * Math.cos(js.shakeTime * 2.31) + 0.35 * Math.sin(js.shakeTime * 2.89)) * js.maxOffset * mag;
      js.shakeRot = Math.sin(js.shakeTime * 1.13) * js.maxAngle * mag;
      if (js.trauma === 0) {
        js.shakeX = 0;
        js.shakeY = 0;
        js.shakeRot = 0;
      }
    } else {
      js.shakeX = 0;
      js.shakeY = 0;
      js.shakeRot = 0;
    }

    if (js.flashRemaining > 0) {
      js.flashRemaining = Math.max(0, js.flashRemaining - dt);
      if (js.flashRemaining === 0) {
        js.flashAlpha = 0;
      }
    }

    var vfxDt = hitStopped ? 0 : dt;

    if (js.activeParticles > 0) {
      activeP = 0;
      for (i = 0; i < js.particles.length; i++) {
        p = js.particles[i];
        if (!p.active) continue;
        if (vfxDt > 0) {
          p.life += vfxDt;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          if (p.kind !== 'ring') {
            p.vy += p.gravity * vfxDt;
            if (p.drag > 0) {
              dragFactor = Math.max(0, 1 - p.drag * vfxDt);
              p.vx *= dragFactor;
              p.vy *= dragFactor;
            }
            p.x += p.vx * vfxDt;
            p.y += p.vy * vfxDt;
            p.rot += p.vrot * vfxDt;
          }
        }
        activeP++;
      }
      js.activeParticles = activeP;
    }

    if (js.activePopups > 0) {
      activePop = 0;
      for (i = 0; i < js.popups.length; i++) {
        q = js.popups[i];
        if (!q.active) continue;
        if (vfxDt > 0) {
          q.life += vfxDt;
          if (q.life >= q.maxLife) {
            q.active = false;
            continue;
          }
          q.x += q.vx * vfxDt;
          q.y += q.vy * vfxDt;
          q.vy *= Math.max(0, 1 - 2.8 * vfxDt);
        }
        activePop++;
      }
      js.activePopups = activePop;
    }

    js.stepOut.simDt = simDt;
    js.stepOut.shakeX = js.shakeX;
    js.stepOut.shakeY = js.shakeY;
    js.stepOut.shakeRot = js.shakeRot;
    js.stepOut.hitStopped = hitStopped;
    return js.stepOut;
  }

  function createSpring(sx, sy) {
    var x = sx == null ? 1 : sx;
    var y = sy == null ? 1 : sy;
    return {
      sx: x,
      sy: y,
      vx: 0,
      vy: 0,
      targetX: x,
      targetY: y,
      k: 280,
      d: 17
    };
  }

  function punchSpring(sp, sx, sy) {
    if (!sp) return sp;
    sp.sx = sx == null ? sp.targetX : sx;
    sp.sy = sy == null ? sp.targetY : sy;
    return sp;
  }

  function stepSpring(sp, rawDt) {
    if (!sp) return sp;
    var dt = clampDt(rawDt);
    var steps = dt > 0.025 ? 2 : 1;
    var h = dt / steps;
    var i, ax, ay;
    for (i = 0; i < steps; i++) {
      ax = (sp.targetX - sp.sx) * sp.k - sp.vx * sp.d;
      ay = (sp.targetY - sp.sy) * sp.k - sp.vy * sp.d;
      sp.vx += ax * h;
      sp.vy += ay * h;
      sp.sx += sp.vx * h;
      sp.sy += sp.vy * h;
    }
    if (
      Math.abs(sp.sx - sp.targetX) < 0.0005 &&
      Math.abs(sp.sy - sp.targetY) < 0.0005 &&
      Math.abs(sp.vx) < 0.005 &&
      Math.abs(sp.vy) < 0.005
    ) {
      sp.sx = sp.targetX;
      sp.sy = sp.targetY;
      sp.vx = 0;
      sp.vy = 0;
    }
    return sp;
  }

  function createDragFollower(x, y) {
    return {
      x: x || 0,
      y: y || 0,
      vx: 0,
      vy: 0,
      tilt: 0,
      k: 520,
      d: 32
    };
  }

  function stepDragFollower(df, tx, ty, rawDt) {
    if (!df) return df;
    var dt = clampDt(rawDt);
    var steps = dt > 0.025 ? 2 : 1;
    var h = dt / steps;
    var i, ax, ay;
    for (i = 0; i < steps; i++) {
      ax = (tx - df.x) * df.k - df.vx * df.d;
      ay = (ty - df.y) * df.k - df.vy * df.d;
      df.vx += ax * h;
      df.vy += ay * h;
      df.x += df.vx * h;
      df.y += df.vy * h;
    }
    df.tilt = clamp(df.vx * 0.0009, -0.24, 0.24);
    return df;
  }

  function allocParticle(js) {
    var p = js.particles[js.particleCursor];
    var wasActive = p.active;
    js.particleCursor = (js.particleCursor + 1) % js.particles.length;
    if (!wasActive) js.activeParticles++;
    p.active = true;
    return p;
  }

  function spawnBurst(js, x, y, count, opts) {
    if (!js) return 0;
    var o = opts || {};
    var n = Math.max(0, Math.floor(count || 0));
    var colors = o.colors && o.colors.length ? o.colors : [o.color || '#ffffff'];
    var speedMin = o.speedMin == null ? 60 : o.speedMin;
    var speedMax = o.speedMax == null ? 235 : o.speedMax;
    var sizeMin = o.sizeMin == null ? 3 : o.sizeMin;
    var sizeMax = o.sizeMax == null ? 6.8 : o.sizeMax;
    var lifeMin = o.lifeMin == null ? 0.22 : o.lifeMin;
    var lifeMax = o.lifeMax == null ? 0.52 : o.lifeMax;
    var gravity = o.gravity == null ? 260 : o.gravity;
    var drag = o.drag == null ? 2.2 : o.drag;
    var angleMin = o.angleMin == null ? 0 : o.angleMin;
    var angleMax = o.angleMax == null ? Math.PI * 2 : o.angleMax;
    var kind = o.kind || 'dot';
    var baseAlpha = o.alpha == null ? 1 : o.alpha;
    var i, p, ang, spd;

    for (i = 0; i < n; i++) {
      p = allocParticle(js);
      ang = angleMin + Math.random() * (angleMax - angleMin);
      spd = speedMin + Math.random() * (speedMax - speedMin);
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.endSize = o.endSize == null ? 0 : o.endSize;
      p.lineWidth = o.lineWidth == null ? 2.5 : o.lineWidth;
      p.color = colors[i % colors.length];
      p.alpha = baseAlpha;
      p.life = 0;
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.gravity = gravity;
      p.drag = drag;
      p.rot = ang;
      p.vrot = (Math.random() - 0.5) * 9;
    }
    return n;
  }

  function spawnRing(js, x, y, opts) {
    if (!js) return;
    var o = opts || {};
    var p = allocParticle(js);
    p.kind = 'ring';
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = o.startRadius == null ? 10 : o.startRadius;
    p.endSize = o.endRadius == null ? 64 : o.endRadius;
    p.lineWidth = o.lineWidth == null ? 5.5 : o.lineWidth;
    p.color = o.color || '#FFD93D';
    p.alpha = o.alpha == null ? 0.94 : o.alpha;
    p.life = 0;
    p.maxLife = o.life == null ? 0.34 : o.life;
    p.gravity = 0;
    p.drag = 0;
    p.rot = 0;
    p.vrot = 0;
  }

  function spawnPopup(js, x, y, text, opts) {
    if (!js) return;
    var o = opts || {};
    var str = String(text == null ? '' : text);
    var fs = o.fontSize == null ? 18 : o.fontSize;
    var estW = Math.min(340, str.length * fs * 0.92 + 30);
    var margin = o.style === 'burst' ? 28 : 14;
    var px = clamp(x, estW * 0.5 + margin, 420 - estW * 0.5 - margin);
    var py = clamp(y, 146, 594);

    /* Width-aware vertical lane staggering (respects o.staggerDir: -1 up, 1 down, 0 disabled) */
    var staggerDir = o.staggerDir == null ? -1 : o.staggerDir;
    if (staggerDir !== 0) {
      var laneStep = Math.max(36, fs + 18);
      var tries, i, other, collided;
      for (tries = 0; tries < 4; tries++) {
        collided = false;
        for (i = 0; i < js.popups.length; i++) {
          other = js.popups[i];
          if (!other.active || other.life > other.maxLife * 0.7) continue;
          if (Math.abs(other.x - px) < 98 && Math.abs(other.y - py) < laneStep * 0.85) {
            collided = true;
            if (staggerDir > 0) {
              py = py < 540 ? py + laneStep : py - laneStep;
            } else {
              py = py > 230 ? py - laneStep : py + laneStep;
            }
            break;
          }
        }
        if (!collided) break;
      }
    }

    var q = js.popups[js.popupCursor];
    var wasActive = q.active;
    js.popupCursor = (js.popupCursor + 1) % js.popups.length;
    if (!wasActive) js.activePopups++;
    q.active = true;
    q.x = px;
    q.y = clamp(py, 146, 596);
    q.vx = o.vx == null ? (Math.random() - 0.5) * 14 : o.vx;
    q.vy = o.vy == null ? -44 : o.vy;
    q.text = str;
    q.color = o.color || '#FFD93D';
    q.strokeColor = o.strokeColor || '#1D1D2C';
    q.badgeColor = o.badgeColor || '';
    q.style = o.style || (o.badgeColor ? 'pill' : 'raw');
    q.fontSize = fs;
    q.cachedFont = '900 ' + fs + 'px system-ui, -apple-system, sans-serif';
    q.cachedW = 0;
    q.life = 0;
    q.maxLife = o.life == null ? 0.74 : o.life;
    q.scale = o.scale == null ? 1 : o.scale;
    q.rot = o.rot == null ? (Math.random() - 0.5) * 0.1 : o.rot;
  }

  function clearPopups(js) {
    if (!js) return;
    for (var i = 0; i < js.popups.length; i++) js.popups[i].active = false;
    js.activePopups = 0;
  }

  function clearJuice(js) {
    if (!js) return;
    var i;
    for (i = 0; i < js.particles.length; i++) js.particles[i].active = false;
    for (i = 0; i < js.popups.length; i++) js.popups[i].active = false;
    js.activeParticles = 0;
    js.activePopups = 0;
    js.flashRemaining = 0;
    js.flashAlpha = 0;
  }

  function easeOutCubic(t) {
    var m = 1 - t;
    return 1 - m * m * m;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var m = t - 1;
    return 1 + c3 * m * m * m + c1 * m * m;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  /* Zero-alloc Stadium/Pill-Core uniform-perimeter-normal starburst (eliminates needle-ear horizontal stretch!) */
  function drawStarburstPoly(ctx, hw, hh) {
    var r = hh + 3;
    var straight = Math.max(0, hw - hh);
    var arcLen = Math.PI * r;
    var seg1 = 2 * straight;
    var seg2 = seg1 + arcLen;
    var seg3 = seg2 + 2 * straight;
    var perim = seg3 + arcLen;
    var spikes = clamp(Math.round(perim / 30), 10, 22);
    var n = spikes * 2;
    var amp = clamp(hh * 0.62, 7.5, 11.2);

    ctx.beginPath();
    for (var k = 0; k < n; k++) {
      var s = (k / n) * perim;
      var bx, by, nx, ny, a;
      if (s < seg1) {
        bx = -straight + s;
        by = -r;
        nx = 0;
        ny = -1;
      } else if (s < seg2) {
        a = -Math.PI * 0.5 + ((s - seg1) / arcLen) * Math.PI;
        nx = Math.cos(a);
        ny = Math.sin(a);
        bx = straight + nx * r;
        by = ny * r;
      } else if (s < seg3) {
        bx = straight - (s - seg2);
        by = r;
        nx = 0;
        ny = 1;
      } else {
        a = Math.PI * 0.5 + ((s - seg3) / arcLen) * Math.PI;
        nx = Math.cos(a);
        ny = Math.sin(a);
        bx = -straight + nx * r;
        by = ny * r;
      }
      var out = (k % 2 === 0) ? amp : (-amp * 0.25);
      var px = bx + nx * out;
      var py = by + ny * out;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function renderJuiceFX(ctx, js, width, height, bleedRect) {
    if (!ctx || !js) return;
    if (js.activeParticles === 0 && js.activePopups === 0 && js.flashRemaining <= 0) return;
    var i, p, q, t, inv, r, popScale, a;
    var fx = bleedRect ? bleedRect.x : 0;
    var fy = bleedRect ? bleedRect.y : 0;
    var fw = bleedRect ? bleedRect.w : (width != null ? width : (ctx.canvas ? ctx.canvas.width : 420));
    var fh = bleedRect ? bleedRect.h : (height != null ? height : (ctx.canvas ? ctx.canvas.height : 746));

    ctx.save();
    if (js.activeParticles > 0) {
      for (i = 0; i < js.particles.length; i++) {
        p = js.particles[i];
        if (!p.active) continue;
        t = clamp(p.life / p.maxLife, 0, 1);
        inv = 1 - t;
        a = p.alpha * inv;
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;

        if (p.kind === 'ring') {
          r = p.size + (p.endSize - p.size) * easeOutCubic(t);
          var rr = Math.max(1, r);
          var lw = Math.max(1.2, p.lineWidth * inv);
          ctx.beginPath();
          ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
          ctx.strokeStyle = '#1D1D2C';
          ctx.lineWidth = lw + 2.4;
          ctx.stroke();
          ctx.strokeStyle = p.color;
          ctx.lineWidth = lw;
          ctx.stroke();
        } else if (p.kind === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.8, p.size * 0.68 * inv);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.042, p.y - p.vy * 0.042);
          ctx.stroke();
        } else if (p.kind === 'star') {
          r = Math.max(2, p.size * 1.45 * (0.4 + 0.6 * inv));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.quadraticCurveTo(0, 0, r, 0);
          ctx.quadraticCurveTo(0, 0, 0, r);
          ctx.quadraticCurveTo(0, 0, -r, 0);
          ctx.quadraticCurveTo(0, 0, 0, -r);
          ctx.closePath();
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.strokeStyle = '#1D1D2C';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'rect') {
          r = Math.max(1.5, p.size * (0.45 + 0.55 * inv));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-r * 0.6, -r * 0.45, r * 1.2, r * 0.9);
          ctx.restore();
        } else {
          r = Math.max(1.2, p.size * (0.35 + 0.65 * inv));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (js.activePopups > 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var lastFont = '';
      for (i = 0; i < js.popups.length; i++) {
        q = js.popups[i];
        if (!q.active) continue;
        t = clamp(q.life / q.maxLife, 0, 1);
        /* Stay 100% solid & vibrant for first 78% of lifetime — zero muddy grey fading! */
        a = t < 0.78 ? 1 : clamp((1 - t) / 0.22, 0, 1);
        if (t < 0.22) {
          popScale = q.scale * (0.5 + 0.5 * easeOutBack(t / 0.22));
        } else if (t > 0.85) {
          popScale = q.scale * (1 - (t - 0.85) * 1.2);
        } else {
          popScale = q.scale;
        }
        if (q.cachedFont !== lastFont) {
          ctx.font = q.cachedFont;
          lastFont = q.cachedFont;
        }
        if (!q.cachedW) {
          q.cachedW = ctx.measureText(q.text).width;
        }
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot);
        ctx.scale(Math.max(0.1, popScale), Math.max(0.1, popScale));
        var tw = q.cachedW + 26;
        var th = q.fontSize + 14;

        if (q.style === 'burst') {
          var bg = q.badgeColor || '#FFD93D';
          ctx.save();
          ctx.translate(3, 3);
          drawStarburstPoly(ctx, tw * 0.5, th * 0.5);
          ctx.fillStyle = '#1D1D2C';
          ctx.fill();
          ctx.restore();
          drawStarburstPoly(ctx, tw * 0.5, th * 0.5);
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.strokeStyle = '#1D1D2C';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (q.style === 'pill' && q.badgeColor) {
          drawRoundedRect(ctx, -tw * 0.5 + 3, -th * 0.5 + 3, tw, th, th * 0.45);
          ctx.fillStyle = '#1D1D2C';
          ctx.fill();
          drawRoundedRect(ctx, -tw * 0.5, -th * 0.5, tw, th, th * 0.45);
          ctx.fillStyle = q.badgeColor;
          ctx.fill();
          ctx.strokeStyle = '#1D1D2C';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else if (q.style === 'speech') {
          var sbg = q.badgeColor || '#FFFFFF';
          drawRoundedRect(ctx, -tw * 0.5 + 3, -th * 0.5 + 3, tw, th, 11);
          ctx.fillStyle = '#1D1D2C';
          ctx.fill();
          drawRoundedRect(ctx, -tw * 0.5, -th * 0.5, tw, th, 11);
          ctx.fillStyle = sbg;
          ctx.fill();
          ctx.strokeStyle = '#1D1D2C';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }

        if (ctx.strokeText) {
          ctx.lineJoin = 'round';
          var hasBadge = q.style === 'burst' || q.style === 'speech' || (q.style === 'pill' && !!q.badgeColor);
          if (!hasBadge) {
            /* Triple-layer comic outline on raw popups for razor-sharp pop against any scene */
            ctx.lineWidth = 7.5;
            ctx.strokeStyle = '#FFFFFF';
            ctx.strokeText(q.text, 0, 0);
            ctx.lineWidth = 4.2;
            ctx.strokeStyle = q.strokeColor;
            ctx.strokeText(q.text, 0, 0);
          } else if (q.color !== '#1D1D2C' && q.color !== '#FF3D5A') {
            /* Crisp outline only for light text (e.g. white on crimson starburst); dark/crimson text on light badges stays razor-clean! */
            ctx.lineWidth = 3.2;
            ctx.strokeStyle = q.strokeColor;
            ctx.strokeText(q.text, 0, 0);
          }
        }
        ctx.fillStyle = q.color;
        ctx.fillText(q.text, 0, 0);
        ctx.restore();
      }
    }

    if (js.flashRemaining > 0 && js.flashDuration > 0 && fw > 0 && fh > 0) {
      t = clamp(js.flashRemaining / js.flashDuration, 0, 1);
      a = clamp(js.flashAlpha * t, 0, js.reduceFlash ? REDUCED_FLASH_ALPHA : MAX_FLASH_ALPHA);
      if (a > 0.005) {
        ctx.globalAlpha = a;
        ctx.fillStyle = js.flashColor;
        ctx.fillRect(fx, fy, fw, fh);
      }
    }
    ctx.restore();
  }

  function createInputBuffer(windowMs) {
    var win = windowMs == null ? DEFAULT_BUFFER_MS : Math.max(0, Number(windowMs) || 0);
    var slots = {};
    return {
      windowMs: win,
      push: function (action, nowMs, payload) {
        var now = nowMs == null ? Date.now() : nowMs;
        if (!slots[action]) slots[action] = { at: 0, payload: null };
        slots[action].at = now;
        slots[action].payload = payload == null ? true : payload;
      },
      consume: function (action, nowMs) {
        var slot = slots[action];
        if (!slot || slot.at <= 0) return false;
        var now = nowMs == null ? Date.now() : nowMs;
        var age = now - slot.at;
        slot.at = 0;
        slot.payload = null;
        return age >= -32 && age <= win;
      },
      consumePayload: function (action, nowMs) {
        var slot = slots[action];
        if (!slot || slot.at <= 0) return null;
        var now = nowMs == null ? Date.now() : nowMs;
        var age = now - slot.at;
        var data = slot.payload;
        slot.at = 0;
        slot.payload = null;
        return (age >= -32 && age <= win) ? data : null;
      },
      clear: function () {
        for (var k in slots) {
          if (Object.prototype.hasOwnProperty.call(slots, k)) {
            slots[k].at = 0;
            slots[k].payload = null;
          }
        }
      }
    };
  }

  function bindSafePointerCancel(el, onRelease) {
    if (typeof onRelease !== 'function') {
      return function () {};
    }
    var handleRelease = function (evt) {
      onRelease(evt);
    };
    if (el && el.addEventListener) {
      el.addEventListener('pointercancel', handleRelease);
      el.addEventListener('lostpointercapture', handleRelease);
    }
    return function unbind() {
      if (el && el.removeEventListener) {
        el.removeEventListener('pointercancel', handleRelease);
        el.removeEventListener('lostpointercapture', handleRelease);
      }
    };
  }

  var api = {
    PARTICLE_POOL_SIZE: PARTICLE_POOL_SIZE,
    POPUP_POOL_SIZE: POPUP_POOL_SIZE,
    clampDt: clampDt,
    createJuiceState: createJuiceState,
    triggerHitStop: triggerHitStop,
    addTrauma: addTrauma,
    triggerFlash: triggerFlash,
    stepJuice: stepJuice,
    createSpring: createSpring,
    punchSpring: punchSpring,
    stepSpring: stepSpring,
    createDragFollower: createDragFollower,
    stepDragFollower: stepDragFollower,
    spawnBurst: spawnBurst,
    spawnRing: spawnRing,
    spawnPopup: spawnPopup,
    clearPopups: clearPopups,
    clearJuice: clearJuice,
    renderJuiceFX: renderJuiceFX,
    createInputBuffer: createInputBuffer,
    bindSafePointerCancel: bindSafePointerCancel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.JuiceCore = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

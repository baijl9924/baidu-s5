(function (global) {
  'use strict';

  function nowMs() {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function TraumaCamera() {
    this.trauma = 0;
    this.decayRate = 1.75;
    this.maxOffset = 10;
    this.maxAngle = 0.022;
    this.offsetX = 0;
    this.offsetY = 0;
    this.angle = 0;
    this.reduceShake = false;
    this.lastTime = nowMs();
    this.phase = 0;
  }

  TraumaCamera.prototype.add = function (amount) {
    if (this.reduceShake) return;
    this.trauma = Math.min(1, this.trauma + amount);
  };

  TraumaCamera.prototype.update = function (now) {
    var t = now !== undefined ? now : nowMs();
    var dt = Math.min(0.05, Math.max(0, (t - this.lastTime) / 1000));
    this.lastTime = t;
    if (this.reduceShake) {
      this.trauma = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.angle = 0;
      return;
    }
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - this.decayRate * dt);
      var shake = this.trauma * this.trauma;
      this.phase += dt * 52;
      this.offsetX = Math.sin(this.phase * 1.13) * this.maxOffset * shake;
      this.offsetY = Math.cos(this.phase * 1.47) * this.maxOffset * shake;
      this.angle = Math.sin(this.phase * 0.89) * this.maxAngle * shake;
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
      this.angle = 0;
    }
  };

  TraumaCamera.prototype.reset = function () {
    this.trauma = 0;
    this.offsetX = 0;
    this.offsetY = 0;
    this.angle = 0;
    this.lastTime = nowMs();
  };

  function HitStopController() {
    this.endTime = 0;
    this.disabled = false;
  }

  // Single-owner non-stacking hit-stop capped at 85ms
  HitStopController.prototype.trigger = function (ms, now) {
    if (this.disabled) return;
    var t = now !== undefined ? now : nowMs();
    var dur = Math.max(0, Math.min(85, ms));
    var candidate = t + dur;
    if (candidate > this.endTime) {
      this.endTime = candidate;
    }
  };

  HitStopController.prototype.isFrozen = function (now) {
    if (this.disabled) return false;
    var t = now !== undefined ? now : nowMs();
    return t < this.endTime;
  };

  HitStopController.prototype.reset = function () {
    this.endTime = 0;
  };

  // WCAG flash frequency limiter: <= 3 flashes per rolling 1000ms window
  function FlashLimiter() {
    this.timestamps = [];
    this.alpha = 0;
    this.color = '#FFFFFF';
    this.reduceFlash = false;
  }

  FlashLimiter.prototype.trigger = function (color, peakAlpha, now) {
    if (this.reduceFlash) return false;
    var t = now !== undefined ? now : nowMs();
    while (this.timestamps.length > 0 && t - this.timestamps[0] > 1000) {
      this.timestamps.shift();
    }
    if (this.timestamps.length >= 3) return false;
    this.timestamps.push(t);
    this.color = color || '#FFFFFF';
    this.alpha = Math.min(0.32, peakAlpha || 0.22);
    return true;
  };

  FlashLimiter.prototype.update = function (dt) {
    if (this.reduceFlash) {
      this.alpha = 0;
      return;
    }
    if (this.alpha > 0) {
      this.alpha = Math.max(0, this.alpha - dt * 1.45);
    }
  };

  FlashLimiter.prototype.reset = function () {
    this.timestamps.length = 0;
    this.alpha = 0;
  };

  function ParticlePool(capacity) {
    this.capacity = capacity || 180;
    this.cursor = 0;
    this.items = [];
    for (var i = 0; i < this.capacity; i++) {
      this.items.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#FFB703',
        alpha: 1,
        life: 0,
        maxLife: 0.5,
        rot: 0,
        vrot: 0,
        gravity: 340,
        shape: 'confetti',
        maxR: 30
      });
    }
  }

  ParticlePool.prototype.alloc = function () {
    var i, idx;
    for (i = 0; i < this.capacity; i++) {
      idx = (this.cursor + i) % this.capacity;
      if (!this.items[idx].active) {
        this.cursor = (idx + 1) % this.capacity;
        return this.items[idx];
      }
    }
    var oldestIdx = this.cursor;
    var bestAge = -1;
    for (i = 0; i < this.capacity; i++) {
      idx = (this.cursor + i) % this.capacity;
      var it = this.items[idx];
      var age = it.maxLife > 0 ? (it.life / it.maxLife) : 1;
      if (age > bestAge) {
        bestAge = age;
        oldestIdx = idx;
      }
    }
    this.cursor = (oldestIdx + 1) % this.capacity;
    return this.items[oldestIdx];
  };

  ParticlePool.prototype.emitBurst = function (x, y, count, opts) {
    var o = opts || {};
    var colors = o.colors || ['#FF4D5E', '#FFB703', '#00B4D8', '#10B981', '#8B5CF6'];
    var speedMin = o.speedMin !== undefined ? o.speedMin : 60;
    var speedMax = o.speedMax !== undefined ? o.speedMax : 210;
    var shape = o.shape || 'confetti';
    var gravity = o.gravity !== undefined ? o.gravity : 420;
    var lifeMin = o.lifeMin || 0.35;
    var lifeMax = o.lifeMax || 0.72;
    var sizeMin = o.sizeMin || 3.5;
    var sizeMax = o.sizeMax || 7.5;
    var spread = o.spread !== undefined ? o.spread : 8;

    for (var i = 0; i < count; i++) {
      var p = this.alloc();
      if (!p) break;
      var ang = Math.random() * Math.PI * 2;
      var spd = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * spread;
      p.y = y + (Math.random() - 0.5) * spread;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - (o.upBias || 55);
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.color = colors[i % colors.length];
      p.alpha = 1;
      p.life = 0;
      p.maxLife = lifeMin + Math.random() * (lifeMax - lifeMin);
      p.rot = Math.random() * Math.PI * 2;
      p.vrot = (Math.random() - 0.5) * 14;
      p.gravity = gravity;
      p.shape = shape;
      p.maxR = 24;
    }
  };

  ParticlePool.prototype.emitRing = function (x, y, color, maxR) {
    var p = this.alloc();
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.size = 6;
    p.maxR = maxR || 42;
    p.color = color || '#FFFFFF';
    p.alpha = 0.9;
    p.life = 0;
    p.maxLife = 0.34;
    p.rot = 0;
    p.vrot = 0;
    p.gravity = 0;
    p.shape = 'ring';
  };

  ParticlePool.prototype.update = function (dt) {
    for (var i = 0; i < this.capacity; i++) {
      var p = this.items[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      var prog = p.life / p.maxLife;
      if (p.shape === 'ring') {
        p.size = 8 + (p.maxR - 8) * (1 - Math.pow(1 - prog, 2));
        p.alpha = 1 - prog;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.985, dt * 60);
        p.rot += p.vrot * dt;
        p.alpha = prog < 0.65 ? 1 : (1 - (prog - 0.65) / 0.35);
      }
    }
  };

  ParticlePool.prototype.draw = function (ctx) {
    for (var i = 0; i < this.capacity; i++) {
      var p = this.items[i];
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.2, 4 * (1 - p.life / p.maxLife));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'shard') {
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.45);
          ctx.lineTo(p.size * 0.9, -p.size * 0.25);
          ctx.lineTo(p.size * 0.3, p.size * 0.75);
          ctx.closePath();
          ctx.fill();
        } else if (p.shape === 'spark') {
          ctx.fillRect(-p.size * 0.9, -1.3, p.size * 1.8, 2.6);
        } else {
          ctx.fillRect(-p.size * 0.55, -p.size * 0.35, p.size * 1.1, p.size * 0.7);
        }
      }
      ctx.restore();
    }
  };

  ParticlePool.prototype.reset = function () {
    this.cursor = 0;
    for (var i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
    }
  };

  // Zero-GC airborne screw luminous trail pool
  function TrailPool(maxTrails, maxPts) {
    this.maxTrails = maxTrails || 16;
    this.maxPts = maxPts || 7;
    this.trails = [];
    for (var i = 0; i < this.maxTrails; i++) {
      var pts = [];
      for (var j = 0; j < this.maxPts; j++) {
        pts.push({ x: 0, y: 0, age: 1 });
      }
      this.trails.push({
        active: false,
        id: null,
        color: '#FFB703',
        isHot: false,
        count: 0,
        pts: pts
      });
    }
  }

  TrailPool.prototype.findOrAlloc = function (id) {
    var empty = null;
    for (var i = 0; i < this.maxTrails; i++) {
      var tr = this.trails[i];
      if (tr.active && tr.id === id) return tr;
      if (!tr.active && !empty) empty = tr;
    }
    if (empty) {
      empty.active = true;
      empty.id = id;
      empty.count = 0;
      return empty;
    }
    var reuse = this.trails[0];
    reuse.active = true;
    reuse.id = id;
    reuse.count = 0;
    return reuse;
  };

  TrailPool.prototype.sample = function (id, x, y, color, isHot) {
    var tr = this.findOrAlloc(id);
    tr.color = color || '#FFB703';
    tr.isHot = !!isHot;
    if (tr.count > 0) {
      var last = tr.pts[0];
      var dx = x - last.x;
      var dy = y - last.y;
      if (dx * dx + dy * dy < 16) return;
    }
    var limit = Math.min(tr.count, this.maxPts - 1);
    for (var i = limit; i > 0; i--) {
      tr.pts[i].x = tr.pts[i - 1].x;
      tr.pts[i].y = tr.pts[i - 1].y;
      tr.pts[i].age = tr.pts[i - 1].age;
    }
    tr.pts[0].x = x;
    tr.pts[0].y = y;
    tr.pts[0].age = 0;
    if (tr.count < this.maxPts) tr.count++;
  };

  TrailPool.prototype.update = function (dt) {
    var maxAge = 0.115;
    for (var i = 0; i < this.maxTrails; i++) {
      var tr = this.trails[i];
      if (!tr.active) continue;
      var alive = 0;
      for (var j = 0; j < tr.count; j++) {
        tr.pts[j].age += dt;
        if (tr.pts[j].age < maxAge) alive++;
      }
      if (alive === 0) {
        tr.active = false;
        tr.count = 0;
        tr.id = null;
      }
    }
  };

  TrailPool.prototype.draw = function (ctx, reduceFlash) {
    var maxAge = 0.115;
    var alphaCap = reduceFlash ? 0.28 : 0.62;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < this.maxTrails; i++) {
      var tr = this.trails[i];
      if (!tr.active || tr.count < 2) continue;
      for (var j = 0; j < tr.count - 1; j++) {
        var p0 = tr.pts[j];
        var p1 = tr.pts[j + 1];
        if (p0.age >= maxAge && p1.age >= maxAge) continue;
        var lifeFrac = Math.max(0, 1 - (p0.age + p1.age) * 0.5 / maxAge);
        var taper = 1 - j / (tr.count - 1);
        var a = lifeFrac * taper * alphaCap;
        if (a <= 0.02) continue;

        ctx.globalAlpha = a;
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = (tr.isHot ? 6.2 : 4.8) * taper;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        ctx.globalAlpha = a * 0.82;
        ctx.strokeStyle = tr.isHot ? '#FFF5B8' : '#FFFFFF';
        ctx.lineWidth = (tr.isHot ? 2.6 : 1.9) * taper;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  TrailPool.prototype.reset = function () {
    for (var i = 0; i < this.maxTrails; i++) {
      this.trails[i].active = false;
      this.trails[i].count = 0;
      this.trails[i].id = null;
    }
  };

  // Simulation-clock combo heat tracker (pauses cleanly on hit-stop & backgrounding)
  function ComboTracker(windowSec) {
    this.windowSec = windowSec || 3.5;
    this.combo = 0;
    this.timer = 0;
    this.maxCombo = 0;
  }

  ComboTracker.prototype.recordSeal = function () {
    if (this.timer > 0) {
      this.combo += 1;
    } else {
      this.combo = 1;
    }
    this.timer = this.windowSec;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    return this.combo;
  };

  ComboTracker.prototype.update = function (simDt) {
    if (this.timer > 0) {
      this.timer = Math.max(0, this.timer - simDt);
      if (this.timer <= 0) {
        this.combo = 0;
      }
    }
  };

  ComboTracker.prototype.getRatio = function () {
    if (this.timer <= 0 || this.windowSec <= 0) return 0;
    return Math.max(0, Math.min(1, this.timer / this.windowSec));
  };

  ComboTracker.prototype.reset = function () {
    this.combo = 0;
    this.timer = 0;
    this.maxCombo = 0;
  };

  function FloatTextPool(capacity) {
    this.capacity = capacity || 32;
    this.items = [];
    for (var i = 0; i < this.capacity; i++) {
      this.items.push({
        active: false,
        delay: 0,
        x: 0,
        y: 0,
        vy: -48,
        text: '',
        color: '#FFFFFF',
        stroke: '#3A1E0A',
        scale: 1,
        life: 0,
        maxLife: 0.85,
        minY: 14
      });
    }
  }

  FloatTextPool.prototype.emit = function (x, y, text, color, scale, opts) {
    var o = opts || {};
    var slot = null;
    var oldestSlot = this.items[0];
    var oldestAge = -1;
    var i;
    for (i = 0; i < this.capacity; i++) {
      if (!this.items[i].active) {
        slot = this.items[i];
        break;
      }
      var age = this.items[i].maxLife > 0 ? (this.items[i].life / this.items[i].maxLife) : 1;
      if (age > oldestAge) {
        oldestAge = age;
        oldestSlot = this.items[i];
      }
    }
    if (!slot) slot = oldestSlot;

    var minY = o.minY !== undefined ? o.minY : 14;
    var cx = Math.max(54, Math.min(306, x));
    var cy = Math.max(minY, Math.min(492, y));
    for (var pass = 0; pass < 5; pass++) {
      var collided = false;
      for (i = 0; i < this.capacity; i++) {
        var other = this.items[i];
        if (!other.active || other === slot) continue;
        if (Math.abs(other.x - cx) < 76 && Math.abs(other.y - cy) < 20) {
          collided = true;
          if (cy - 20 >= minY && cy > 36) {
            cy -= 20;
          } else {
            cy += 20;
          }
          break;
        }
      }
      if (!collided) break;
    }
    cy = Math.max(minY, Math.min(494, cy));

    slot.active = true;
    slot.delay = o.delay || 0;
    slot.x = cx;
    slot.y = cy;
    slot.vy = o.vy !== undefined ? o.vy : -50;
    slot.text = text;
    slot.color = color || '#FFF8DC';
    slot.stroke = '#3E200B';
    slot.scale = scale || 1;
    slot.life = 0;
    slot.maxLife = o.maxLife || 0.82;
    slot.minY = minY;
  };

  FloatTextPool.prototype.shiftOutOfBand = function (yMin, yMax, targetY) {
    for (var i = 0; i < this.capacity; i++) {
      var f = this.items[i];
      if (!f.active) continue;
      if (f.y >= yMin && f.y <= yMax) {
        f.y = targetY;
        if (f.minY < targetY - 6) f.minY = targetY - 6;
        if (f.vy < -16) f.vy = -14;
      }
    }
  };

  FloatTextPool.prototype.update = function (dt) {
    for (var i = 0; i < this.capacity; i++) {
      var f = this.items[i];
      if (!f.active) continue;
      if (f.delay > 0) {
        f.delay -= dt;
        continue;
      }
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      if (f.minY !== undefined && f.y < f.minY) {
        f.y = f.minY;
        f.vy = 0;
      }
      f.vy *= Math.pow(0.94, dt * 60);
    }
  };

  FloatTextPool.prototype.draw = function (ctx) {
    for (var i = 0; i < this.capacity; i++) {
      var f = this.items[i];
      if (!f.active || f.delay > 0) continue;
      var prog = f.life / f.maxLife;
      var pop = prog < 0.16 ? (0.7 + (prog / 0.16) * 0.45) : (prog < 0.32 ? (1.15 - ((prog - 0.16) / 0.16) * 0.15) : 1);
      var alpha = prog < 0.65 ? 1 : (1 - (prog - 0.65) / 0.35);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale * pop, f.scale * pop);
      ctx.font = '800 14.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3.6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  };

  FloatTextPool.prototype.reset = function () {
    for (var i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
      this.items[i].delay = 0;
    }
  };

  function SpringScale() {
    this.sx = 1;
    this.sy = 1;
    this.vx = 0;
    this.vy = 0;
  }

  SpringScale.prototype.impulse = function (sx, sy) {
    this.sx = sx;
    this.sy = sy;
    this.vx = 0;
    this.vy = 0;
  };

  SpringScale.prototype.update = function (dt) {
    var k = 280;
    var damp = 18;
    var ax = (1 - this.sx) * k - this.vx * damp;
    var ay = (1 - this.sy) * k - this.vy * damp;
    this.vx += ax * dt;
    this.vy += ay * dt;
    this.sx += this.vx * dt;
    this.sy += this.vy * dt;
    if (Math.abs(1 - this.sx) < 0.002 && Math.abs(this.vx) < 0.01) {
      this.sx = 1;
      this.vx = 0;
    }
    if (Math.abs(1 - this.sy) < 0.002 && Math.abs(this.vy) < 0.01) {
      this.sy = 1;
      this.vy = 0;
    }
  };

  SpringScale.prototype.reset = function () {
    this.sx = 1;
    this.sy = 1;
    this.vx = 0;
    this.vy = 0;
  };

  var S5Juice = {
    nowMs: nowMs,
    TraumaCamera: TraumaCamera,
    HitStopController: HitStopController,
    FlashLimiter: FlashLimiter,
    ParticlePool: ParticlePool,
    TrailPool: TrailPool,
    ComboTracker: ComboTracker,
    FloatTextPool: FloatTextPool,
    SpringScale: SpringScale
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Juice;
  }
  if (global) {
    global.S5Juice = S5Juice;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));

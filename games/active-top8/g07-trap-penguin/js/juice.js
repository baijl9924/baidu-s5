(function (root) {
  'use strict';

  function getNow() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }

  // Trauma^2 decaying screen shake in real time (decays smoothly even during hit-stop)
  function TraumaCamera(opts) {
    var cfg = opts || {};
    this.decay = cfg.decay || 2.3;
    this.maxX = cfg.maxX || 10;
    this.maxY = cfg.maxY || 8;
    this.maxRot = cfg.maxRot || 0.025;
    this.strength = cfg.strength !== undefined ? cfg.strength : 1.0;
    this.reduced = false;
    this.trauma = 0;
    this.phase = 0;
    this.lastMs = getNow();
    this.offsetX = 0;
    this.offsetY = 0;
    this.rotation = 0;
  }

  TraumaCamera.prototype.add = function (amount) {
    if (this.reduced) return;
    if (this.trauma <= 0) {
      this.lastMs = getNow();
    }
    this.trauma = Math.min(1.0, this.trauma + Math.max(0, amount));
  };

  TraumaCamera.prototype.setReduced = function (flag) {
    this.reduced = !!flag;
    if (this.reduced) this.reset();
  };

  TraumaCamera.prototype.update = function (nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : getNow();
    var dt = Math.min(0.1, Math.max(0, (now - this.lastMs) / 1000));
    this.lastMs = now;
    if (this.reduced || this.trauma <= 0.0001) {
      this.trauma = 0;
      this.offsetX = 0;
      this.offsetY = 0;
      this.rotation = 0;
      return;
    }
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    var shake = this.trauma * this.trauma * this.strength;
    this.phase += dt * 36;
    this.offsetX = Math.sin(this.phase * 1.7) * this.maxX * shake;
    this.offsetY = Math.sin(this.phase * 2.3 + 1.1) * this.maxY * shake;
    this.rotation = Math.sin(this.phase * 1.3 + 0.5) * this.maxRot * shake;
    if (this.trauma <= 0) {
      this.offsetX = 0;
      this.offsetY = 0;
      this.rotation = 0;
    }
  };

  TraumaCamera.prototype.reset = function () {
    this.trauma = 0;
    this.offsetX = 0;
    this.offsetY = 0;
    this.rotation = 0;
    this.lastMs = getNow();
  };

  // Single-owner hit-stop controller (survives overlapping triggers, respects reduceShake!)
  function HitStopController() {
    this.timeScale = 1.0;
    this.reduced = false;
    this._until = 0;
    this._prev = 1.0;
  }

  HitStopController.prototype.setReduced = function (flag) {
    this.reduced = !!flag;
    if (this.reduced && this._until > 0) this.reset();
  };

  HitStopController.prototype.trigger = function (durationMs, slowScale, nowMs) {
    if (!durationMs || durationMs <= 0) return;
    var now = typeof nowMs === 'number' ? nowMs : getNow();
    var cap = this.reduced ? 25 : 85;
    var clamped = Math.min(cap, this.reduced ? durationMs * 0.5 : durationMs);
    var slow = typeof slowScale === 'number' ? Math.max(this.reduced ? 0.35 : 0, slowScale) : 0.08;
    if (this._until === 0) {
      this._prev = this.timeScale;
    }
    this._until = Math.max(this._until, now + clamped);
    this.timeScale = Math.min(this.timeScale, slow);
  };

  HitStopController.prototype.update = function (nowMs) {
    if (this._until > 0) {
      var now = typeof nowMs === 'number' ? nowMs : getNow();
      if (now >= this._until) {
        this.timeScale = this._prev;
        this._until = 0;
      }
    }
    return this.timeScale;
  };

  HitStopController.prototype.reset = function () {
    this._until = 0;
    this._prev = 1.0;
    this.timeScale = 1.0;
  };

  // WCAG flash limiter (<= 3 flashes per second, disabled in reduceFlash mode)
  function FlashLimiter() {
    this.reduced = false;
    this.stamps = [];
    this.alpha = 0;
    this.color = '#ffffff';
  }

  FlashLimiter.prototype.setReduced = function (flag) {
    this.reduced = !!flag;
    if (this.reduced) this.alpha = 0;
  };

  FlashLimiter.prototype.trigger = function (color, peakAlpha, nowMs) {
    if (this.reduced) return false;
    var now = typeof nowMs === 'number' ? nowMs : getNow();
    while (this.stamps.length > 0 && now - this.stamps[0] > 1000) {
      this.stamps.shift();
    }
    if (this.stamps.length >= 2) return false;
    this.stamps.push(now);
    this.color = color || '#ffffff';
    this.alpha = Math.min(0.30, peakAlpha || 0.22);
    return true;
  };

  FlashLimiter.prototype.update = function (dt) {
    if (this.alpha > 0) {
      this.alpha = Math.max(0, this.alpha - dt * 2.8);
    }
  };

  FlashLimiter.prototype.reset = function () {
    this.alpha = 0;
    this.stamps.length = 0;
  };

  // Preallocated ParticlePool (160 slots, zero hot-loop allocations)
  function ParticlePool(capacity) {
    this.capacity = capacity || 160;
    this.items = [];
    for (var i = 0; i < this.capacity; i++) {
      this.items.push({
        active: false,
        x: 0, y: 0, vx: 0, vy: 0,
        size: 4, color: '#ff595e',
        life: 0, maxLife: 0.5,
        gravity: 220, drag: 0.94,
        rot: 0, vrot: 0,
        shape: 'circle' // 'circle' | 'rect' | 'star' | 'ring'
      });
    }
    this.cursor = 0;
  }

  ParticlePool.prototype.spawn = function (cfg) {
    var p = null;
    for (var i = 0; i < this.capacity; i++) {
      var idx = (this.cursor + i) % this.capacity;
      if (!this.items[idx].active) {
        p = this.items[idx];
        this.cursor = (idx + 1) % this.capacity;
        break;
      }
    }
    if (!p) {
      p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.capacity;
    }
    p.active = true;
    p.x = cfg.x || 0;
    p.y = cfg.y || 0;
    p.vx = cfg.vx || 0;
    p.vy = cfg.vy || 0;
    p.size = cfg.size || 5;
    p.color = cfg.color || '#ffd60a';
    p.life = 0;
    p.maxLife = cfg.maxLife || 0.55;
    p.gravity = cfg.gravity !== undefined ? cfg.gravity : 240;
    p.drag = cfg.drag !== undefined ? cfg.drag : 0.95;
    p.rot = cfg.rot || 0;
    p.vrot = cfg.vrot || 0;
    p.shape = cfg.shape || 'circle';
  };

  ParticlePool.prototype.burst = function (x, y, count, colors, opts) {
    var o = opts || {};
    var minSpd = o.minSpeed || 60;
    var maxSpd = o.maxSpeed || 190;
    var shape = o.shape || 'circle';
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      var spd = minSpd + Math.random() * (maxSpd - minSpd);
      this.spawn({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd + (o.biasY || -40),
        size: (o.size || 5) * (0.7 + Math.random() * 0.6),
        color: colors[i % colors.length],
        maxLife: (o.maxLife || 0.52) * (0.75 + Math.random() * 0.45),
        gravity: o.gravity !== undefined ? o.gravity : 280,
        drag: o.drag !== undefined ? o.drag : 0.93,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        shape: shape
      });
    }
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
      var dragPow = Math.pow(p.drag || 0.95, dt * 60);
      p.vy += p.gravity * dt;
      p.vx *= dragPow;
      p.vy *= dragPow;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  };

  ParticlePool.prototype.draw = function (ctx) {
    ctx.save();
    ctx.strokeStyle = '#1b1b2f';
    ctx.lineWidth = 1.4;
    for (var i = 0; i < this.capacity; i++) {
      var p = this.items[i];
      if (!p.active) continue;
      var t = p.life / p.maxLife;
      var alpha = 1 - t * t;
      var sc = 1 - t * 0.35;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        var w = p.size * 1.6 * sc;
        var h = p.size * 0.9 * sc;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      } else if (p.shape === 'star') {
        var rOuter = p.size * sc;
        var rInner = rOuter * 0.45;
        ctx.beginPath();
        for (var k = 0; k < 8; k++) {
          var rad = (k % 2 === 0) ? rOuter : rInner;
          var a = (k * Math.PI) / 4;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1, p.size * sc), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  };

  ParticlePool.prototype.clear = function () {
    for (var i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
    }
  };

  // Preallocated FloatTextPool (32 slots)
  function FloatTextPool(capacity) {
    this.capacity = capacity || 32;
    this.items = [];
    for (var i = 0; i < this.capacity; i++) {
      this.items.push({
        active: false,
        x: 0, y: 0, vy: -48,
        text: '', color: '#1b1b2f', bg: '#fff3a1',
        life: 0, maxLife: 0.95, fontSize: 13
      });
    }
    this.cursor = 0;
  }

  FloatTextPool.prototype.spawn = function (x, y, text, color, bg, fontSize) {
    // Vertical anti-collision staggering so simultaneous/rapid floaters never stack into mud
    var adjY = y;
    for (var pass = 0; pass < 4; pass++) {
      var bumped = false;
      for (var i = 0; i < this.capacity; i++) {
        var other = this.items[i];
        if (!other.active) continue;
        if (Math.abs(other.x - x) < 76 && Math.abs(other.y - adjY) < 26) {
          adjY = other.y - 28;
          bumped = true;
        }
      }
      if (!bumped) break;
    }
    if (adjY < 22) adjY = 22;

    var slot = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    slot.active = true;
    slot.x = x;
    slot.y = adjY;
    slot.vy = -44;
    slot.text = text;
    slot.color = color || '#1b1b2f';
    slot.bg = bg || '#fff3a1';
    slot.life = 0;
    slot.maxLife = 0.95;
    slot.fontSize = fontSize || 13;
  };

  FloatTextPool.prototype.update = function (dt) {
    for (var i = 0; i < this.capacity; i++) {
      var f = this.items[i];
      if (!f.active) continue;
      f.life += dt;
      if (f.life >= f.maxLife) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.92, dt * 60);
    }
  };

  FloatTextPool.prototype.draw = function (ctx, canvasW) {
    for (var i = 0; i < this.capacity; i++) {
      var f = this.items[i];
      if (!f.active) continue;
      var t = f.life / f.maxLife;
      var pop = t < 0.18 ? (0.7 + (t / 0.18) * 0.42) : (t < 0.32 ? (1.12 - ((t - 0.18) / 0.14) * 0.12) : 1.0);
      var alpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1.0;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '900 ' + f.fontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(f.text).width;
      var padX = 9;
      var bw = tw + padX * 2;
      var bh = f.fontSize + 10;
      var cx = Math.max(bw * 0.5 + 8, Math.min((canvasW || 380) - bw * 0.5 - 8, f.x));

      ctx.translate(cx, f.y);
      ctx.scale(pop, pop);

      // Crisp pop-comic hard shadow (2, 2) under pill badge
      ctx.fillStyle = '#1b1b2f';
      ctx.beginPath();
      var r = bh * 0.5;
      ctx.moveTo(-bw * 0.5 + r + 2, -bh * 0.5 + 2);
      ctx.lineTo(bw * 0.5 - r + 2, -bh * 0.5 + 2);
      ctx.arcTo(bw * 0.5 + 2, -bh * 0.5 + 2, bw * 0.5 + 2, bh * 0.5 + 2, r);
      ctx.arcTo(bw * 0.5 + 2, bh * 0.5 + 2, bw * 0.5 - r + 2, bh * 0.5 + 2, r);
      ctx.lineTo(-bw * 0.5 + r + 2, bh * 0.5 + 2);
      ctx.arcTo(-bw * 0.5 + 2, bh * 0.5 + 2, -bw * 0.5 + 2, -bh * 0.5 + 2, r);
      ctx.arcTo(-bw * 0.5 + 2, -bh * 0.5 + 2, -bw * 0.5 + r + 2, -bh * 0.5 + 2, r);
      ctx.closePath();
      ctx.fill();

      // Comic pill background
      ctx.fillStyle = f.bg;
      ctx.strokeStyle = '#1b1b2f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-bw * 0.5 + r, -bh * 0.5);
      ctx.lineTo(bw * 0.5 - r, -bh * 0.5);
      ctx.arcTo(bw * 0.5, -bh * 0.5, bw * 0.5, bh * 0.5, r);
      ctx.arcTo(bw * 0.5, bh * 0.5, bw * 0.5 - r, bh * 0.5, r);
      ctx.lineTo(-bw * 0.5 + r, bh * 0.5);
      ctx.arcTo(-bw * 0.5, bh * 0.5, -bw * 0.5, -bh * 0.5, r);
      ctx.arcTo(-bw * 0.5, -bh * 0.5, -bw * 0.5 + r, -bh * 0.5, r);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = f.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, 0, 1);
      ctx.restore();
    }
  };

  FloatTextPool.prototype.clear = function () {
    for (var i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
    }
  };

  // Preallocated hexagonal ripple shockwave pool (16 slots)
  function RipplePool(capacity) {
    this.capacity = capacity || 16;
    this.items = [];
    for (var i = 0; i < this.capacity; i++) {
      this.items.push({
        active: false, x: 0, y: 0,
        rStart: 12, rEnd: 52, color: '#ff2e93',
        life: 0, maxLife: 0.36
      });
    }
    this.cursor = 0;
  }

  RipplePool.prototype.spawn = function (x, y, rStart, rEnd, color, maxLife) {
    var slot = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.rStart = rStart || 14;
    slot.rEnd = rEnd || 54;
    slot.color = color || '#ff595e';
    slot.life = 0;
    slot.maxLife = maxLife || 0.36;
  };

  RipplePool.prototype.update = function (dt) {
    for (var i = 0; i < this.capacity; i++) {
      var rp = this.items[i];
      if (!rp.active) continue;
      rp.life += dt;
      if (rp.life >= rp.maxLife) {
        rp.active = false;
      }
    }
  };

  RipplePool.prototype.draw = function (ctx) {
    for (var i = 0; i < this.capacity; i++) {
      var rp = this.items[i];
      if (!rp.active) continue;
      var t = rp.life / rp.maxLife;
      var ease = 1 - Math.pow(1 - t, 3);
      var rad = rp.rStart + (rp.rEnd - rp.rStart) * ease;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 3.2 * (1 - t * 0.6);
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var ang = (Math.PI / 3) * k - Math.PI / 6;
        var px = rp.x + Math.cos(ang) * rad;
        var py = rp.y + Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }
  };

  RipplePool.prototype.clear = function () {
    for (var i = 0; i < this.capacity; i++) {
      this.items[i].active = false;
    }
  };

  // Back-out spring easing helper for rubber-stamp overshoot
  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var u = Math.max(0, Math.min(1, t)) - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  var S5Juice = {
    TraumaCamera: TraumaCamera,
    HitStopController: HitStopController,
    FlashLimiter: FlashLimiter,
    ParticlePool: ParticlePool,
    FloatTextPool: FloatTextPool,
    RipplePool: RipplePool,
    easeOutBack: easeOutBack
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = S5Juice;
  }
  if (root) {
    root.S5Juice = S5Juice;
  }
})(typeof window !== 'undefined' ? window : globalThis);

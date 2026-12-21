# 百度 S5 原生 Canvas2D + CSS 起手骨架

以下片段均按 S5 红线（老内核兼容、零拉伸、无条件安全区、断权存储降级、三重后台暂停）编写，可直接作为新建或重构底盘。

## 1. `index.html` 必备 Head（无外链、无 favicon 404）

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover">
  <title>作品标题</title>
  <!-- 1x1 透明 PNG data-URI 防止 /favicon.ico 404，且不含 http:// SVG xmlns -->
  <link rel="icon" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=">
  <link rel="stylesheet" href="./css/style.css">
</head>
```

## 2. S5 安全区与老内核兼容 CSS 骨架

```css
:root {
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: max(env(safe-area-inset-bottom, 0px), 88px);
  --capsule-w: 116px;
  --capsule-h: 56px;
}

*, *::before, *::after { box-sizing: border-box; }

html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  -webkit-user-select: none !important;
  user-select: none !important;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}

#stage {
  position: fixed;
  top: 0; right: 0; bottom: 0; left: 0;
  touch-action: none;
}

#game-canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}

/* 顶部次区 HUD：右侧强制避开百度右上 116x56 胶囊 */
.hud-top {
  position: fixed;
  top: calc(var(--safe-top) + 10px);
  left: 17px;
  right: calc(var(--capsule-w) + 12px);
  min-height: 44px;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 底部操作区与所有弹层：先写老内核硬兜底 88px，再写 max() 安全区，防老安卓 WebView 塌成 0px */
.hud-bottom,
.modal-overlay {
  padding-bottom: 88px;
  padding-bottom: var(--safe-bottom);
}

/* 仅对真机粗指针横屏矮窗弹旋转提示，绝不误杀桌面 1280x720 / 1280x500 */
.rotate-guard { display: none; }
@media (orientation: landscape) and (pointer: coarse) and (max-height: 520px) {
  .rotate-guard {
    display: flex;
    position: fixed;
    top: 0; right: 0; bottom: 0; left: 0;
    z-index: 9999;
    align-items: center;
    justify-content: center;
  }
}
```

## 3. 零拉伸 Canvas 等比映射与缓存尺寸（零每帧回流）

```js
export function createStageScaler(canvas, designW = 390, designH = 844, maxDpr = 2) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = {
    left: 0, top: 0, cssW: designW, cssH: designH,
    dpr: 1, scale: 1, offsetX: 0, offsetY: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const bufW = Math.round(cssW * dpr);
    const bufH = Math.round(cssH * dpr);

    if (canvas.width !== bufW || canvas.height !== bufH) {
      canvas.width = bufW;
      canvas.height = bufH;
    }
    const scale = Math.min(cssW / designW, cssH / designH);
    view.left = rect.left;
    view.top = rect.top;
    view.cssW = cssW;
    view.cssH = cssH;
    view.dpr = dpr;
    view.scale = scale;
    view.offsetX = (cssW - designW * scale) * 0.5;
    view.offsetY = (cssH - designH * scale) * 0.5;
  }

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
  }
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resize).observe(canvas);
  }

  return {
    ctx,
    view,
    resize,
    // 全画布背景外延（CSS 逻辑坐标，铺满无黑边）
    beginFullBleed() {
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    },
    // 逻辑安全画幅（严格等比，形变比 == 1.000）
    beginLogical() {
      const s = view.scale * view.dpr;
      ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);
    },
    // PointerEvent 屏幕坐标转逻辑坐标（已扣减 canvas 偏移，适配桌面居中画布）
    clientToLogical(clientX, clientY) {
      return {
        x: (clientX - view.left - view.offsetX) / view.scale,
        y: (clientY - view.top - view.offsetY) / view.scale,
      };
    },
  };
}
```

## 4. `getSafeStorage()` 与三重后台生命周期控制

```js
export function getSafeStorage() {
  const mem = new Map();
  let native = null;
  try {
    const t = '__s5_probe__';
    window.localStorage.setItem(t, '1');
    window.localStorage.removeItem(t);
    native = window.localStorage;
  } catch (_) {
    native = null;
  }
  return {
    get(key, fallback = null) {
      try {
        const v = native ? native.getItem(key) : mem.get(key);
        return v === undefined || v === null ? fallback : v;
      } catch (_) {
        return mem.has(key) ? mem.get(key) : fallback;
      }
    },
    set(key, val) {
      mem.set(key, String(val));
      if (!native) return false;
      try {
        native.setItem(key, String(val));
        return true;
      } catch (_) {
        return false;
      }
    },
  };
}

export function bindS5Lifecycle({ onPause, onResume }) {
  let paused = false;
  const pause = () => {
    if (paused) return;
    paused = true;
    onPause();
  };
  const resume = () => {
    if (!paused || document.hidden) return;
    paused = false;
    onResume();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
  window.addEventListener('pagehide', pause);
  window.addEventListener('blur', pause);
  window.addEventListener('pageshow', resume);
  window.addEventListener('focus', resume);
}
```

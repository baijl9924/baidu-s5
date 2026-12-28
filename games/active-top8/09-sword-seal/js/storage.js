/**
 * 百度 S5 权限降级存储与三重后台生命周期管理（防权限弹窗/失焦永久卡死增强版）
 */

export function getSafeStorage() {
  const mem = new Map();
  let nativeStore = null;
  try {
    const store = window.localStorage;
    if (store && typeof store.setItem === 'function' && typeof store.getItem === 'function') {
      const probeKey = '__s5_sword_seal_probe__';
      store.setItem(probeKey, '1');
      store.removeItem(probeKey);
      nativeStore = store;
    }
  } catch (_) {
    nativeStore = null;
  }

  return {
    get(key, fallback = null) {
      try {
        const val = nativeStore ? nativeStore.getItem(key) : mem.get(key);
        return val === null || val === undefined ? fallback : val;
      } catch (_) {
        return mem.has(key) ? mem.get(key) : fallback;
      }
    },
    set(key, value) {
      const str = String(value);
      mem.set(key, str);
      if (!nativeStore) return false;
      try {
        nativeStore.setItem(key, str);
        return true;
      } catch (_) {
        return false;
      }
    },
  };
}

export function bindS5Lifecycle({ onPause, onResume }) {
  let isBackground = false;
  let isHardBackground = false;

  const handlePause = (reason = 'hidden') => {
    const isHard = reason === 'hidden' || reason === 'pagehide';
    if (isBackground && (!isHard || isHardBackground)) return;
    isBackground = true;
    if (isHard) isHardBackground = true;
    onPause(reason);
  };

  const handleResume = () => {
    if (!isBackground || document.hidden) return;
    isBackground = false;
    isHardBackground = false;
    onResume();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handlePause('hidden');
    else handleResume();
  });
  window.addEventListener('pagehide', () => handlePause('pagehide'));
  window.addEventListener('blur', () => handlePause('blur'));
  window.addEventListener('pageshow', handleResume);
  window.addEventListener('focus', handleResume);

  // 防止浏览器摄像头权限弹窗/通知栏触发 blur 后未补发 focus 导致游戏循环永久挂起
  const wakeIfVisible = () => {
    if (isBackground && !document.hidden) handleResume();
  };
  window.addEventListener('pointerdown', wakeIfVisible, { passive: true });
  window.addEventListener('touchstart', wakeIfVisible, { passive: true });
  window.addEventListener('keydown', wakeIfVisible);

  return { wake: wakeIfVisible };
}

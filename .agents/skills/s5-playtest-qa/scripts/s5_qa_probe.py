#!/usr/bin/env python3
"""Baidu S5 multi-viewport runtime QA probe using Python Playwright.

Verifies runtime hard redlines not fully covered by static checks:
- Zero external network requests, zero console.error / pageerror / HTTP >= 400
- No leaked window.__*_DEBUG__ hooks
- Viewport meta 6-item rule & legacy html/body touch-action check
- 390x844, 375x667, 1280x720, 768x1024, 1280x500 layout / clipping / safe-zone / capsule checks
- Canvas aspect-ratio distortion <= 1.005
- Desktop short-window false-positive rotation overlay check
- 120-frame rAF p50/p95/max frame time telemetry
- Background pause check (visibilitychange + blur + pagehide stops rAF/intervals & suspends AudioContext)
- Denied localStorage resilience check (simulating disabled storage permissions)
"""

from __future__ import annotations

import argparse
import functools
import http.server
import json
import math
import os
import shutil
import socketserver
import sys
import threading
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

try:
    from playwright.sync_api import sync_playwright
except ImportError as exc:
    sys.stderr.write(
        "ERROR: Python playwright is required. Install via `pip install playwright`.\n"
    )
    raise SystemExit(1) from exc


MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
)
DESKTOP_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

VIEWPORT_SPECS: dict[str, dict[str, Any]] = {
    "mobile_390x844": {
        "width": 390,
        "height": 844,
        "dpr": 2,
        "is_mobile": True,
        "has_touch": True,
        "ua": MOBILE_UA,
        "check_mobile_safezone": True,
        "check_desktop_rotate_false_positive": False,
    },
    "mobile_375x667": {
        "width": 375,
        "height": 667,
        "dpr": 2,
        "is_mobile": True,
        "has_touch": True,
        "ua": MOBILE_UA,
        "check_mobile_safezone": True,
        "check_desktop_rotate_false_positive": False,
    },
    "desktop_1280x720": {
        "width": 1280,
        "height": 720,
        "dpr": 1,
        "is_mobile": False,
        "has_touch": False,
        "ua": DESKTOP_UA,
        "check_mobile_safezone": False,
        "check_desktop_rotate_false_positive": True,
    },
    "tablet_768x1024": {
        "width": 768,
        "height": 1024,
        "dpr": 2,
        "is_mobile": False,
        "has_touch": True,
        "ua": DESKTOP_UA,
        "check_mobile_safezone": False,
        "check_desktop_rotate_false_positive": False,
    },
    "desktop_short_1280x500": {
        "width": 1280,
        "height": 500,
        "dpr": 1,
        "is_mobile": False,
        "has_touch": False,
        "ua": DESKTOP_UA,
        "check_mobile_safezone": False,
        "check_desktop_rotate_false_positive": True,
    },
    "mobile_land_844x390": {
        "width": 844,
        "height": 390,
        "dpr": 2,
        "is_mobile": True,
        "has_touch": True,
        "ua": MOBILE_UA,
        "check_mobile_safezone": False,
        "check_desktop_rotate_false_positive": False,
    },
}

INIT_INSTRUMENTATION_JS = r"""
(() => {
  const probe = {
    rafCalls: 0,
    intervalTicks: 0,
    activeIntervals: new Set(),
    audioContexts: [],
    audioSuspendCalls: 0,
    nonUniformCanvasTransforms: [],
    forbiddenApiCalls: [],
  };
  window.__S5_QA_INTERNAL__ = probe;

  // Hook Canvas2D scale/setTransform to catch non-uniform internal distortion (sx !== sy)
  if (window.CanvasRenderingContext2D) {
    const proto = window.CanvasRenderingContext2D.prototype;
    const recordSkew = (kind, sx, sy, canvas) => {
      const ax = Math.abs(sx || 0);
      const ay = Math.abs(sy || 0);
      if (ax < 1e-4 || ay < 1e-4) return;
      const ratio = Math.max(ax / ay, ay / ax);
      // Flag non-uniform root-ish viewport scaling (> 1.005) while ignoring small sprite squash/stretch
      const cw = canvas ? canvas.width : 0;
      const ch = canvas ? canvas.height : 0;
      if (ratio > 1.005 && cw >= 200 && ch >= 200 && probe.nonUniformCanvasTransforms.length < 10) {
        probe.nonUniformCanvasTransforms.push({
          kind,
          sx: Math.round(ax * 1000) / 1000,
          sy: Math.round(ay * 1000) / 1000,
          ratio: Math.round(ratio * 10000) / 10000,
          canvasId: (canvas && (canvas.id || canvas.className)) || 'canvas',
        });
      }
    };
    const origSetTransform = proto.setTransform;
    if (origSetTransform) {
      proto.setTransform = function(...args) {
        if (args.length >= 4 && typeof args[0] === 'number' && Math.abs(args[1]) < 1e-6 && Math.abs(args[2]) < 1e-6) {
          recordSkew('setTransform', args[0], args[3], this.canvas);
        }
        return origSetTransform.apply(this, args);
      };
    }
    const origScale = proto.scale;
    if (origScale) {
      proto.scale = function(sx, sy) {
        // Distinguish viewport-wide distortion from local sprite squash/stretch:
        // check current transform matrix before scaling (root/identity or pure DPR translate-zero)
        let isRootViewportScale = true;
        try {
          if (typeof this.getTransform === 'function') {
            const m = this.getTransform();
            if (Math.abs(m.e) > 2 || Math.abs(m.f) > 2 || Math.abs(m.b) > 1e-4 || Math.abs(m.c) > 1e-4) {
              isRootViewportScale = false;
            }
          }
        } catch (_) {}
        if (isRootViewportScale) {
          recordSkew('scale', sx, sy, this.canvas);
        }
        return origScale.call(this, sx, sy);
      };
    }
  }

  // Track forbidden/disallowed S5 runtime API calls (E4-E15 / W2 / W5)
  const trapCall = (name) => {
    if (!probe.forbiddenApiCalls.includes(name)) probe.forbiddenApiCalls.push(name);
  };
  const wrapFn = (obj, key, label) => {
    try {
      const orig = obj && obj[key];
      if (typeof orig !== 'function') return;
      obj[key] = function(...args) {
        trapCall(label);
        return orig.apply(this, args);
      };
    } catch (_) {}
  };
  wrapFn(window, 'open', 'window.open');
  wrapFn(window, 'prompt', 'window.prompt');
  wrapFn(window, 'alert', 'window.alert');
  wrapFn(window, 'confirm', 'window.confirm');
  if (window.history) {
    wrapFn(window.history, 'pushState', 'history.pushState');
    wrapFn(window.history, 'replaceState', 'history.replaceState');
  }
  if (navigator && navigator.clipboard) {
    wrapFn(navigator.clipboard, 'writeText', 'navigator.clipboard.writeText');
  }

  const origRAF = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = function(cb) {
    return origRAF(function(ts) {
      probe.rafCalls += 1;
      return cb(ts);
    });
  };

  const origSetInterval = window.setInterval.bind(window);
  const origClearInterval = window.clearInterval.bind(window);
  window.setInterval = function(fn, delay, ...args) {
    const id = origSetInterval(() => {
      probe.intervalTicks += 1;
      if (typeof fn === 'function') return fn(...args);
      return Function(fn)();
    }, delay);
    probe.activeIntervals.add(id);
    return id;
  };
  window.clearInterval = function(id) {
    probe.activeIntervals.delete(id);
    return origClearInterval(id);
  };

  const wrapAC = (Ctor) => {
    if (!Ctor) return Ctor;
    return new Proxy(Ctor, {
      construct(target, args, newTarget) {
        const ctx = Reflect.construct(target, args, newTarget);
        probe.audioContexts.push(ctx);
        const origSuspend = ctx.suspend ? ctx.suspend.bind(ctx) : null;
        if (origSuspend) {
          ctx.suspend = function() {
            probe.audioSuspendCalls += 1;
            return origSuspend();
          };
        }
        return ctx;
      }
    });
  };
  if (window.AudioContext) window.AudioContext = wrapAC(window.AudioContext);
  if (window.webkitAudioContext) window.webkitAudioContext = wrapAC(window.webkitAudioContext);
})();
"""

DENY_STORAGE_JS = r"""
(() => {
  const deny = () => {
    throw new DOMException('Storage disabled by S5 QA preflight', 'SecurityError');
  };
  try {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        return new Proxy({}, {
          get() { return deny; }
        });
      }
    });
  } catch (_) {}
  try {
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() {
        return new Proxy({}, {
          get() { return deny; }
        });
      }
    });
  } catch (_) {}
})();
"""

DOM_AUDIT_JS = r"""
(opts) => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // 1. Leaked debug globals (excluding our own internal probe key)
  const debugGlobals = Object.keys(window).filter((k) => {
    if (k === '__S5_QA_INTERNAL__') return false;
    return /^__.*(DEBUG|CHEAT|DEVTOOLS_HOOK_GAME).*__$/i.test(k) || /_DEBUG__$/i.test(k);
  });

  // 2. Viewport meta check
  const metas = Array.from(document.querySelectorAll('meta[name="viewport"]'));
  const vpContent = metas.map((m) => (m.getAttribute('content') || '').toLowerCase()).join(' | ');
  const vpMap = {};
  if (metas.length === 1) {
    for (const part of vpContent.split(',')) {
      const [k, v] = part.split('=').map((s) => (s || '').trim());
      if (k) vpMap[k] = v || '';
    }
  }
  const oneLike = (v) => v === '1' || v === '1.0';
  const viewportMeta = {
    count: metas.length,
    raw: vpContent,
    missing: [
      ...(vpMap['width'] === 'device-width' ? [] : ['width=device-width']),
      ...(oneLike(vpMap['initial-scale']) ? [] : ['initial-scale=1']),
      ...(oneLike(vpMap['maximum-scale']) ? [] : ['maximum-scale=1']),
      ...(oneLike(vpMap['minimum-scale']) ? [] : ['minimum-scale=1']),
      ...(['no', '0'].includes(vpMap['user-scalable']) ? [] : ['user-scalable=no']),
      ...(vpMap['viewport-fit'] === 'cover' ? [] : ['viewport-fit=cover']),
    ],
  };

  // 3. html/body touch-action check
  const htmlTA = getComputedStyle(document.documentElement).touchAction || '';
  const bodyTA = document.body ? (getComputedStyle(document.body).touchAction || '') : '';
  const htmlBodyTouchNone = htmlTA === 'none' || bodyTA === 'none';

  // 4. Horizontal / vertical document overflow
  const docScrollWidth = Math.max(
    document.documentElement.scrollWidth || 0,
    document.body ? document.body.scrollWidth || 0 : 0
  );
  const horizontalOverflowPx = Math.max(0, Math.round(docScrollWidth - vw));

  // 5. Canvas aspect-ratio check
  const canvases = [];
  for (const c of document.querySelectorAll('canvas')) {
    const cs = getComputedStyle(c);
    const r = c.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
    if (r.width < 2 || r.height < 2) continue;
    const bufAspect = c.height > 0 ? c.width / c.height : 0;
    const cssAspect = r.height > 0 ? r.width / r.height : 0;
    const ratio = (bufAspect > 0 && cssAspect > 0)
      ? Math.max(bufAspect / cssAspect, cssAspect / bufAspect)
      : 999;
    canvases.push({
      id: c.id || c.className || 'canvas',
      buffer: [c.width, c.height],
      cssRect: [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10],
      distortionRatio: Math.round(ratio * 10000) / 10000,
    });
  }

  // Detect full-screen rotate guard overlays on ANY viewport so occluded portrait UI isn't misreported on mobile landscape
  const rotateRegex = /(请旋转|旋转手机|竖屏游玩|竖屏体验|请竖屏|rotate\s+(your\s+)?(phone|device)|portrait\s+mode)/i;
  const activeRotateOverlays = [];
  for (const el of document.querySelectorAll('div, section, aside, p, span')) {
    let vis = true;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.2) {
        vis = false;
        break;
      }
      cur = cur.parentElement;
    }
    if (!vis) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < vw * vh * 0.45) continue;
    const txt = (el.innerText || '').trim();
    if (txt.length > 0 && txt.length < 240 && rotateRegex.test(txt)) {
      activeRotateOverlays.push({
        id: el.id || el.className || el.tagName,
        text: txt.replace(/\s+/g, ' ').slice(0, 80),
        coverage: Math.round((r.width * r.height) / (vw * vh) * 100) / 100,
      });
    }
  }
  const hasRotateOverlay = activeRotateOverlays.length > 0;
  const skipClippedForRotateGuard = opts.isMobileLandscape && (hasRotateOverlay || opts.declaredOrientation === 'portrait');

  // 6. Visible interactive elements audit
  const isVisible = (el, requirePointer = true) => {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) {
        return false;
      }
      cur = cur.parentElement;
    }
    const cs = getComputedStyle(el);
    if (requirePointer && cs.pointerEvents === 'none') return false;
    const r = el.getBoundingClientRect();
    return r.width >= 4 && r.height >= 4;
  };

  const interactiveSelector = 'button, a[href], [role="button"], [tabindex]:not([tabindex="-1"]), .btn, .button';
  const clipped = [];
  const bottomSafeViolations = [];
  const capsuleViolations = [];
  const tinyTargets = [];

  for (const el of document.querySelectorAll(interactiveSelector)) {
    if (!isVisible(el, true)) continue;
    const r = el.getBoundingClientRect();
    const label = (el.innerText || el.getAttribute('aria-label') || el.id || el.className || el.tagName)
      .toString().replace(/\s+/g, ' ').trim().slice(0, 32);
    const box = {
      label,
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
      size: [Math.round(r.width), Math.round(r.height)],
    };

    if (!skipClippedForRotateGuard && (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2)) {
      clipped.push(box);
    }
    if (opts.checkMobileSafezone) {
      if (r.bottom > vh - 86) {
        bottomSafeViolations.push({ ...box, bottomMarginPx: Math.round(vh - r.bottom) });
      }
      if (r.right > vw - 116 && r.top < 56) {
        capsuleViolations.push(box);
      }
      if (Math.min(r.width, r.height) < 32) {
        tinyTargets.push(box);
      }
    }
  }

  // 7. Desktop rotation overlay false-positive check
  const rotateOverlays = opts.checkDesktopRotate ? activeRotateOverlays : [];

  // 8. Broken images check (only for truly visible images with non-empty src)
  const brokenImages = [];
  for (const img of document.querySelectorAll('img')) {
    const srcAttr = (img.getAttribute('src') || '').trim();
    if (!srcAttr) continue;
    let vis = true;
    let cur = img;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) {
        vis = false;
        break;
      }
      cur = cur.parentElement;
    }
    if (!vis) continue;
    if (img.complete && img.naturalWidth === 0) {
      brokenImages.push(srcAttr || img.id || 'img');
    }
  }

  const probe = window.__S5_QA_INTERNAL__ || {};

  return {
    viewport: [vw, vh],
    debugGlobals,
    viewportMeta,
    htmlBodyTouchNone,
    horizontalOverflowPx,
    canvases,
    nonUniformCanvasTransforms: probe.nonUniformCanvasTransforms || [],
    forbiddenApiCalls: probe.forbiddenApiCalls || [],
    clipped,
    bottomSafeViolations,
    capsuleViolations,
    tinyTargets,
    rotateOverlays,
    brokenImages,
  };
}
"""

FRAME_PROBE_JS = r"""
(numFrames) => new Promise((resolve) => {
  const deltas = [];
  let prev = null;
  let count = 0;
  const maxMs = Math.max(4500, numFrames * 45);
  const start = performance.now();
  function step(ts) {
    if (prev !== null) deltas.push(ts - prev);
    prev = ts;
    count += 1;
    if (count >= numFrames || (performance.now() - start) > maxMs) {
      if (deltas.length === 0) {
        resolve({ samples: 0, p50Ms: 0, p95Ms: 0, maxMs: 0, over33ms: 0 });
        return;
      }
      const sorted = [...deltas].sort((a, b) => a - b);
      const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
      resolve({
        samples: deltas.length,
        p50Ms: Math.round(pick(0.5) * 100) / 100,
        p95Ms: Math.round(pick(0.95) * 100) / 100,
        maxMs: Math.round(sorted[sorted.length - 1] * 100) / 100,
        over33ms: deltas.filter((d) => d > 33.4).length,
      });
      return;
    }
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
})
"""

BACKGROUND_PAUSE_JS = r"""
async () => {
  const probe = window.__S5_QA_INTERNAL__;
  if (!probe) return { supported: false };

  const rafBeforeHide = probe.rafCalls;
  await new Promise((r) => setTimeout(r, 200));
  const wasAnimating = (probe.rafCalls - rafBeforeHide) >= 3;

  try {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  } catch (_) {}
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));

  // Give handlers 150ms to cancel loops/timers/audio
  await new Promise((r) => setTimeout(r, 150));
  const rafAtPause = probe.rafCalls;
  const intAtPause = probe.intervalTicks;

  await new Promise((r) => setTimeout(r, 600));
  const rafDuringHide = probe.rafCalls - rafAtPause;
  const intDuringHide = probe.intervalTicks - intAtPause;
  const runningAudioContexts = probe.audioContexts.filter((c) => c && c.state === 'running').length;

  return {
    supported: true,
    wasAnimating,
    rafDuringHide,
    intervalTicksDuringHide: intDuringHide,
    activeIntervalCount: probe.activeIntervals.size,
    audioContextCount: probe.audioContexts.length,
    runningAudioContexts,
    audioSuspendCalls: probe.audioSuspendCalls,
  };
}
"""


class StrictCaseHandler(http.server.SimpleHTTPRequestHandler):
    """Enforce Linux-style exact case matching even on Windows NTFS."""

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _has_exact_case(self, url_path: str) -> bool:
        clean = urlparse(url_path).path.lstrip("/")
        if not clean:
            clean = "index.html"
        parts = [p for p in clean.split("/") if p and p != "."]
        cur = Path(self.directory)
        for part in parts:
            if part == "..":
                return False
            try:
                entries = os.listdir(cur)
            except OSError:
                return False
            if part not in entries:
                return False
            cur = cur / part
        return True

    def do_GET(self) -> None:
        if not self._has_exact_case(self.path):
            self.send_error(404, "Not Found (strict case check)")
            return
        super().do_GET()


class ThreadingTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_static_server(game_dir: Path) -> tuple[ThreadingTCPServer, int]:
    handler = functools.partial(StrictCaseHandler, directory=str(game_dir))
    server = ThreadingTCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port


def read_declared_orientation(game_dir: Path) -> str:
    cr = game_dir / "check_result.data"
    if cr.is_file():
        try:
            data = json.loads(cr.read_text(encoding="utf-8-sig"))
            val = data.get("orientation", {}).get("value")
            if isinstance(val, str) and val:
                return val
        except Exception:
            pass
    return "unknown"


def run_viewport_probe(
    browser: Any,
    base_url: str,
    vp_name: str,
    spec: dict[str, Any],
    declared_orientation: str,
    out_dir: Path,
    wait_ms: int,
    frames: int,
    start_selector: str | None,
    actions: list[dict[str, Any]],
    run_bg_check: bool,
) -> dict[str, Any]:
    context = browser.new_context(
        viewport={"width": spec["width"], "height": spec["height"]},
        device_scale_factor=spec["dpr"],
        is_mobile=spec["is_mobile"],
        has_touch=spec["has_touch"],
        user_agent=spec["ua"],
    )
    context.add_init_script(INIT_INSTRUMENTATION_JS)
    page = context.new_page()

    external_requests: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_http: list[dict[str, Any]] = []

    def handle_route(route: Any) -> None:
        url = route.request.url
        parsed = urlparse(url)
        if parsed.scheme in ("data", "blob", "about"):
            route.continue_()
            return
        if parsed.hostname in ("127.0.0.1", "localhost"):
            route.continue_()
            return
        external_requests.append(url)
        route.abort("blockedbyclient")

    page.route("**/*", handle_route)
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on(
        "response",
        lambda res: failed_http.append({"status": res.status, "url": res.url})
        if res.status >= 400
        else None,
    )

    page.goto(base_url, wait_until="load", timeout=30000)
    page.wait_for_timeout(wait_ms)

    shot_path = out_dir / f"{vp_name}.png"
    page.screenshot(path=str(shot_path), full_page=False)

    audit_opts = {
        "checkMobileSafezone": spec["check_mobile_safezone"],
        "checkDesktopRotate": spec["check_desktop_rotate_false_positive"],
        "isMobileLandscape": spec["is_mobile"] and spec["width"] > spec["height"],
        "declaredOrientation": declared_orientation,
    }
    audit = page.evaluate(DOM_AUDIT_JS, audit_opts)

    playing_audit = None
    playing_shot = None
    if start_selector:
        loc = page.locator(start_selector).first
        if loc.count() > 0 and loc.is_visible():
            try:
                loc.click(timeout=3000)
                page.wait_for_timeout(900)
                playing_shot = str(out_dir / f"{vp_name}_playing.png")
                page.screenshot(path=playing_shot, full_page=False)
                playing_audit = page.evaluate(DOM_AUDIT_JS, audit_opts)
            except Exception as exc:
                playing_audit = {"clickError": str(exc)}

    action_audits: list[dict[str, Any]] = []
    for idx, act in enumerate(actions):
        step_name = act.get("name") or f"step{idx + 1}"
        kind = act.get("type", "click")
        try:
            if kind == "click":
                loc = page.locator(act["selector"]).first
                if loc.count() > 0 and loc.is_visible():
                    loc.click(timeout=3000)
                else:
                    raise RuntimeError(f"selector not visible: {act['selector']}")
            elif kind == "key":
                page.keyboard.press(act["key"])
            elif kind == "wait":
                page.wait_for_timeout(int(act.get("ms", 500)))
            page.wait_for_timeout(int(act.get("afterMs", 500)))
            act_shot = str(out_dir / f"{vp_name}_{step_name}.png")
            page.screenshot(path=act_shot, full_page=False)
            act_audit = page.evaluate(DOM_AUDIT_JS, audit_opts)
            action_audits.append({"name": step_name, "screenshot": act_shot, "audit": act_audit})
        except Exception as exc:
            action_audits.append({"name": step_name, "error": str(exc)})

    frame_stats = page.evaluate(FRAME_PROBE_JS, frames) if frames > 0 else None
    bg_pause = None
    if run_bg_check:
        # Unlock Web Audio with a gentle gesture so background audio suspension is actually exercised
        try:
            page.mouse.click(spec["width"] * 0.5, spec["height"] * 0.5)
            page.wait_for_timeout(350)
        except Exception:
            pass
        bg_pause = page.evaluate(BACKGROUND_PAUSE_JS)

    context.close()

    return {
        "viewport": vp_name,
        "screenshot": str(shot_path),
        "playingScreenshot": playing_shot,
        "externalRequests": external_requests,
        "consoleErrors": console_errors,
        "pageErrors": page_errors,
        "failedHttp": failed_http,
        "audit": audit,
        "playingAudit": playing_audit,
        "actionAudits": action_audits,
        "frameStats": frame_stats,
        "backgroundPause": bg_pause,
    }


def run_denied_storage_probe(browser: Any, base_url: str, wait_ms: int) -> dict[str, Any]:
    spec = VIEWPORT_SPECS["mobile_390x844"]
    context = browser.new_context(
        viewport={"width": spec["width"], "height": spec["height"]},
        device_scale_factor=spec["dpr"],
        is_mobile=True,
        has_touch=True,
        user_agent=MOBILE_UA,
    )
    context.add_init_script(DENY_STORAGE_JS)
    page = context.new_page()

    console_errors: list[str] = []
    page_errors: list[str] = []
    page.on(
        "console",
        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
    )
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.route(
        "**/*",
        lambda route: route.continue_()
        if urlparse(route.request.url).hostname in ("127.0.0.1", "localhost", None)
        else route.abort("blockedbyclient"),
    )

    page.goto(base_url, wait_until="load", timeout=30000)
    page.wait_for_timeout(wait_ms)
    visible_info = page.evaluate(
        """() => {
          const textLen = (document.body?.innerText || '').trim().length;
          const visibleCanvas = Array.from(document.querySelectorAll('canvas')).some((c) => {
            const r = c.getBoundingClientRect();
            return r.width > 50 && r.height > 50;
          });
          return { textLen, visibleCanvas };
        }"""
    )
    context.close()
    return {
        "consoleErrors": console_errors,
        "pageErrors": page_errors,
        "visibleInfo": visible_info,
        "ok": len(console_errors) == 0
        and len(page_errors) == 0
        and (visible_info["textLen"] > 0 or visible_info["visibleCanvas"]),
    }


def collect_findings(results: list[dict[str, Any]], storage_probe: dict[str, Any] | None) -> dict[str, list[str]]:
    p0: list[str] = []
    p1: list[str] = []
    p2: list[str] = []
    seen_debug_globals: set[str] = set()
    reported_vp_meta = False
    reported_touch_none = False

    for r in results:
        vp = r["viewport"]
        if r["externalRequests"]:
            p0.append(f"[{vp}] External requests blocked: {r['externalRequests'][:3]}")
        if r["pageErrors"]:
            p0.append(f"[{vp}] Uncaught pageerror: {r['pageErrors'][:2]}")
        if r["consoleErrors"]:
            p0.append(f"[{vp}] console.error: {r['consoleErrors'][:2]}")
        if r["failedHttp"]:
            p0.append(f"[{vp}] HTTP >= 400: {r['failedHttp'][:3]}")

        stages: list[tuple[str, Any]] = [("initial", r["audit"]), ("playing", r["playingAudit"])]
        for act_res in r.get("actionAudits", []):
            if "audit" in act_res:
                stages.append((act_res["name"], act_res["audit"]))

        for stage_label, a in stages:
            if not a or "clickError" in a:
                continue
            tag = f"{vp}/{stage_label}"
            new_globals = [g for g in a["debugGlobals"] if g not in seen_debug_globals]
            if new_globals:
                seen_debug_globals.update(new_globals)
                p0.append(f"[global] Leaked debug globals: {new_globals}")
            for c in a["canvases"]:
                if c["distortionRatio"] > 1.005:
                    p0.append(
                        f"[{tag}] Canvas '{c['id']}' distortion={c['distortionRatio']} (>1.005), "
                        f"buf={c['buffer']} css={c['cssRect']}"
                    )
            if a.get("nonUniformCanvasTransforms"):
                first_skew = a["nonUniformCanvasTransforms"][0]
                p0.append(
                    f"[{tag}] Internal Canvas2D non-uniform {first_skew['kind']} detected: "
                    f"canvas={first_skew['canvasId']} sx={first_skew['sx']} sy={first_skew['sy']} ratio={first_skew['ratio']}"
                )
            if a.get("forbiddenApiCalls"):
                p1.append(f"[{tag}] Disallowed/restricted S5 API called at runtime: {a['forbiddenApiCalls']}")
            if a["brokenImages"]:
                p0.append(f"[{tag}] Broken images: {a['brokenImages'][:3]}")
            if (
                stage_label == "initial"
                and not reported_vp_meta
                and (a["viewportMeta"]["count"] != 1 or a["viewportMeta"]["missing"])
            ):
                reported_vp_meta = True
                p1.append(
                    f"[global] Viewport meta incomplete (count={a['viewportMeta']['count']}, "
                    f"missing={a['viewportMeta']['missing']})"
                )
            if a["horizontalOverflowPx"] > 2:
                p1.append(f"[{tag}] Horizontal overflow: +{a['horizontalOverflowPx']}px")
            if a["clipped"]:
                p1.append(f"[{tag}] Clipped interactive elements ({len(a['clipped'])}): {[x['label'] for x in a['clipped'][:3]]}")
            if a["bottomSafeViolations"]:
                p1.append(
                    f"[{tag}] Bottom 86px safe-zone violations ({len(a['bottomSafeViolations'])}): "
                    f"{[(x['label'], x['bottomMarginPx']) for x in a['bottomSafeViolations'][:3]]}"
                )
            if a["capsuleViolations"]:
                p1.append(
                    f"[{tag}] Top-right 116x56 capsule collisions ({len(a['capsuleViolations'])}): "
                    f"{[x['label'] for x in a['capsuleViolations'][:3]]}"
                )
            if a["rotateOverlays"]:
                p1.append(f"[{tag}] Desktop rotation overlay false-positive: {a['rotateOverlays'][:2]}")
            if stage_label == "initial" and a["htmlBodyTouchNone"] and not reported_touch_none:
                reported_touch_none = True
                p2.append("[global] html/body sets touch-action: none (move to stage/canvas for legacy WebViews)")
            if a["tinyTargets"]:
                p2.append(f"[{tag}] Small mobile touch targets (<32px): {[x['label'] for x in a['tinyTargets'][:4]]}")

        fs = r.get("frameStats")
        if fs and fs["samples"] >= 20 and fs["p95Ms"] > 24.0:
            p2.append(f"[{vp}] High frame time p95={fs['p95Ms']}ms (max={fs['maxMs']}ms, >33ms={fs['over33ms']})")

        bg = r.get("backgroundPause")
        if bg and bg.get("supported"):
            if bg["wasAnimating"] and bg["rafDuringHide"] > 3:
                p1.append(
                    f"[{vp}] Background rAF did not pause on visibilitychange/blur/pagehide "
                    f"({bg['rafDuringHide']} frames in 600ms)"
                )
            if bg["intervalTicksDuringHide"] > 2:
                p1.append(
                    f"[{vp}] Background setInterval kept ticking during hide "
                    f"({bg['intervalTicksDuringHide']} ticks in 600ms, active={bg['activeIntervalCount']})"
                )
            if bg["runningAudioContexts"] > 0:
                p1.append(f"[{vp}] AudioContext remained 'running' in background ({bg['runningAudioContexts']})")

    if storage_probe is not None and not storage_probe["ok"]:
        p0.append(
            f"[denied_storage] Failed when localStorage throws SecurityError: "
            f"pageErrors={storage_probe['pageErrors'][:2]}, consoleErrors={storage_probe['consoleErrors'][:2]}, "
            f"visible={storage_probe['visibleInfo']}"
        )

    return {"p0": p0, "p1": p1, "p2": p2}


def launch_chromium(pw: Any) -> Any:
    """Launch Playwright Chromium, falling back to system Chrome/Chromium (e.g. on Linux servers)."""
    try:
        return pw.chromium.launch(headless=True)
    except Exception:
        for candidate in (
            os.environ.get("CHROME_BIN"),
            shutil.which("google-chrome"),
            shutil.which("chromium"),
            shutil.which("chromium-browser"),
            "/usr/bin/google-chrome",
            "/usr/bin/chromium",
        ):
            if candidate and Path(candidate).is_file():
                return pw.chromium.launch(
                    headless=True,
                    executable_path=candidate,
                    args=["--no-sandbox", "--disable-dev-shm-usage"],
                )
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description="Baidu S5 multi-viewport runtime QA probe")
    parser.add_argument("game_dir", help="Path to unpacked game directory containing index.html")
    parser.add_argument("--out-dir", default=None, help="Output directory for screenshots and qa_report.json")
    parser.add_argument(
        "--viewports",
        default="mobile_390x844,mobile_375x667,desktop_1280x720,tablet_768x1024,desktop_short_1280x500,mobile_land_844x390",
        help="Comma-separated viewport preset names",
    )
    parser.add_argument("--frames", type=int, default=120, help="Number of rAF frames to sample (0 to skip)")
    parser.add_argument("--wait-ms", type=int, default=1500, help="Initial settle wait in ms")
    parser.add_argument("--start-selector", default=None, help="Optional CSS selector to enter playing state")
    parser.add_argument(
        "--actions-file",
        default=None,
        help="Optional JSON file with list of interaction steps: [{name, type: click|key|wait, selector|key|ms, afterMs}]",
    )
    parser.add_argument("--skip-storage-test", action="store_true", help="Skip denied localStorage check")
    args = parser.parse_args()

    actions: list[dict[str, Any]] = []
    if args.actions_file:
        actions = json.loads(Path(args.actions_file).resolve().read_text(encoding="utf-8-sig"))

    game_dir = Path(args.game_dir).resolve()
    if not (game_dir / "index.html").is_file():
        sys.stderr.write(f"ERROR: index.html not found in {game_dir}\n")
        return 1

    out_dir = Path(args.out_dir).resolve() if args.out_dir else Path.cwd() / f"_s5_qa_{game_dir.name}"
    if game_dir in out_dir.parents or out_dir == game_dir:
        sys.stderr.write("ERROR: --out-dir must NOT be inside the game directory (avoid polluting zip).\n")
        return 1
    out_dir.mkdir(parents=True, exist_ok=True)

    vp_names = [v.strip() for v in args.viewports.split(",") if v.strip()]
    unknown = [v for v in vp_names if v not in VIEWPORT_SPECS]
    if unknown:
        sys.stderr.write(f"ERROR: Unknown viewport presets: {unknown}. Valid: {list(VIEWPORT_SPECS)}\n")
        return 1

    declared_orientation = read_declared_orientation(game_dir)
    server, port = start_static_server(game_dir)
    base_url = f"http://127.0.0.1:{port}/index.html"

    results: list[dict[str, Any]] = []
    storage_probe: dict[str, Any] | None = None
    try:
        with sync_playwright() as pw:
            browser = launch_chromium(pw)
            for idx, vp_name in enumerate(vp_names):
                res = run_viewport_probe(
                    browser=browser,
                    base_url=base_url,
                    vp_name=vp_name,
                    spec=VIEWPORT_SPECS[vp_name],
                    declared_orientation=declared_orientation,
                    out_dir=out_dir,
                    wait_ms=args.wait_ms,
                    frames=args.frames if vp_name in ("mobile_390x844", "desktop_1280x720") else 0,
                    start_selector=args.start_selector,
                    actions=actions,
                    run_bg_check=(idx == 0),
                )
                results.append(res)
            if not args.skip_storage_test:
                storage_probe = run_denied_storage_probe(browser, base_url, args.wait_ms)
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    findings = collect_findings(results, storage_probe)
    report = {
        "gameDir": str(game_dir),
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "summary": {
            "p0": len(findings["p0"]),
            "p1": len(findings["p1"]),
            "p2": len(findings["p2"]),
            "pass": len(findings["p0"]) == 0 and len(findings["p1"]) == 0,
        },
        "findings": findings,
        "deniedStorage": storage_probe,
        "viewports": results,
    }
    report_path = out_dir / "qa_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"=== Baidu S5 Runtime QA: {game_dir.name} ===")
    print(f"Report: {report_path}")
    print(f"Counts: P0={len(findings['p0'])} | P1={len(findings['p1'])} | P2={len(findings['p2'])}")
    for sev in ("p0", "p1", "p2"):
        if findings[sev]:
            print(f"\n[{sev.upper()}]")
            for item in findings[sev]:
                print(f"  - {item}")
    print("\nScreenshots:")
    for r in results:
        fs = r.get("frameStats")
        fps_note = f" | p95={fs['p95Ms']}ms" if fs and fs["samples"] else ""
        print(f"  - {r['viewport']}: {r['screenshot']}{fps_note}")

    if findings["p0"] or findings["p1"]:
        return 1
    if findings["p2"]:
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

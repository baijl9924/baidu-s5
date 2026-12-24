/**
 * 离线 MediaPipe 隔空剑指识别引擎 v3（借鉴 open-source-hands 3D World Landmarks 关节弯曲角算法）
 * - 使用 3D worldLandmarks 计算旋转不变的 5 指弯曲度 curl[0..4]、thumbOut、pinch 与 PinchLatch 滞回
 * - 向主舞台输出实时映射后的 21 点灵手坐标，在主画面直接渲染「青金水墨灵手」消除割裂感
 * - 零外链、无后台线程、不枚举设备，仅用户主动点击开启时懒加载
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));

function bend3(a, b, c) {
  const u = sub3(b, a);
  const v = sub3(c, b);
  const lu = len3(u);
  const lv = len3(v);
  if (lu < 1e-8 || lv < 1e-8) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot3(u, v) / (lu * lv))));
}

function compute3DFeatures(lm, world) {
  const P = world && world.length === 21
    ? world
    : lm.map((p) => ({ x: p.x * 1.33, y: p.y, z: p.z * 0.8 }));

  const palmLen = Math.max(dist3(P[0], P[9]), 1e-5);
  const curl = [0, 0, 0, 0, 0];
  for (let f = 0; f < 5; f++) {
    const c = CHAINS[f];
    if (f === 0) {
      const b = bend3(P[c[1]], P[c[2]], P[c[3]]) + bend3(P[c[2]], P[c[3]], P[c[4]]);
      curl[0] = clamp01((b - 0.35) / (1.5 - 0.35));
    } else {
      const b = 0.5 * bend3(P[c[0]], P[c[1]], P[c[2]]) + bend3(P[c[1]], P[c[2]], P[c[3]]) + bend3(P[c[2]], P[c[3]], P[c[4]]);
      curl[f] = clamp01((b - 0.45) / (3.1 - 0.45));
    }
  }

  // 拇指张开度（旋转不变，手背/侧手也稳）
  const tOutRaw = Math.min(dist3(P[4], P[5]), dist3(P[4], P[9]) * 1.15) / palmLen;
  const thumbOut = smooth(0.32, 0.62, tOutRaw) * (1 - 0.45 * smooth(0.65, 1, curl[0]));

  // 食指-拇指捏合度（0=张开，1=捏紧）
  const pinchGap = dist3(P[4], P[8]) / palmLen;
  const pinch = 1 - smooth(0.20, 0.46, pinchGap);

  // 拇指扣向食指中节的扳机感（0=抬起，1=扣下）
  const cockGap = dist3(P[4], P[6]) / palmLen;
  const cock = 1 - smooth(0.24, 0.54, cockGap);

  // 食指与中指是否并拢为道家剑指
  const idxMidGap = dist3(P[8], P[12]) / palmLen;
  const idxExt = curl[1] < 0.38;
  const midExt = curl[2] < 0.42;
  const ringCurled = curl[3] > 0.52;
  const pinkyCurled = curl[4] > 0.52;
  const isSwordSeal = idxExt && midExt && ringCurled && idxMidGap < 0.36;

  const isFist = curl[1] > 0.62 && curl[2] > 0.62 && curl[3] > 0.62 && curl[4] > 0.62;
  const isOpenPalm = curl[1] < 0.32 && curl[2] < 0.32 && curl[3] < 0.35 && curl[4] < 0.38 && thumbOut > 0.45;

  return {
    curl, thumbOut, pinch, cock,
    idxExt, midExt, ringCurled, pinkyCurled,
    isSwordSeal, isFist, isOpenPalm,
  };
}

class LowPass {
  constructor() { this.y = null; }
  reset() { this.y = null; }
  filter(x, alpha) {
    if (this.y === null) { this.y = x; return x; }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
}

class OneEuroFilter {
  constructor(minCutoff = 1.6, beta = 0.045, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xFilt = new LowPass();
    this.dxFilt = new LowPass();
    this.lastTime = null;
  }
  reset() { this.xFilt.reset(); this.dxFilt.reset(); this.lastTime = null; }
  alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(val, timeSec) {
    if (this.lastTime === null) {
      this.lastTime = timeSec;
      return this.xFilt.filter(val, 1);
    }
    const dt = Math.max(0.004, Math.min(0.15, timeSec - this.lastTime));
    this.lastTime = timeSec;
    const prev = this.xFilt.y === null ? val : this.xFilt.y;
    const dx = (val - prev) / dt;
    const edx = this.dxFilt.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilt.filter(val, this.alpha(cutoff, dt));
  }
}

export function createSwordGestureController({
  videoEl,
  pipCanvas,
  pipTagEl,
  designW = 390,
  designH = 844,
  onAim,
  onTrigger,
  onSlash,
  onPalmDeflect,
  onReload,
  onUltimate,
  onStatus,
}) {
  const pipCtx = pipCanvas ? pipCanvas.getContext('2d') : null;
  const filterX = new OneEuroFilter(1.5, 0.045, 1.0);
  const filterY = new OneEuroFilter(1.5, 0.045, 1.0);

  let active = false;
  let starting = false;
  let paused = false;
  let stream = null;
  let landmarker = null;
  let visionMod = null;
  let delegate = 'GPU';
  let gpuFailCount = 0;
  let gpuSlowCount = 0;
  let switchingDelegate = false;

  let lastDetectMs = 0;
  let lastInferTs = 0;
  let adaptiveIntervalMs = 52;
  let lastVideoTime = -1;
  let handVisible = false;
  let latestLandmarks = null;
  let stageHandPoints = null; // 映射到主舞台逻辑坐标的 21 个点（供主画布画水墨金丝灵手）
  let currentLabel = '未见手影';

  // 120ms 坐标回溯队列 & 滞回扳机锁存（PinchLatch）
  const aimHistory = [];
  let triggerLatched = false;
  let lastFireMs = 0;
  let lastSlashMs = 0;
  let lastPalmDeflectMs = 0;
  let fistStartMs = 0;
  let fistTriggered = false;
  let palmStartMs = 0;
  let palmTriggered = false;

  const DETECT_INTERVAL_MS = 48;
  const FIRE_COOLDOWN_MS = 220;
  const SLASH_COOLDOWN_MS = 280;

  function setTag(text) {
    currentLabel = text;
    if (pipTagEl) pipTagEl.textContent = text;
  }

  function mapToLogical(nx, ny) {
    const mx = 1 - nx;
    const tx = Math.max(0, Math.min(1, (mx - 0.14) / 0.72));
    const ty = Math.max(0, Math.min(1, (ny - 0.10) / 0.74));
    return { x: tx * designW, y: ty * designH };
  }

  function recordAim(nowMs, x, y) {
    aimHistory.push({ t: nowMs, x, y });
    if (aimHistory.length > 16) aimHistory.shift();
  }

  function getLookbackAim(nowMs, fallbackX, fallbackY) {
    const targetT = nowMs - 110;
    let best = null;
    for (let i = aimHistory.length - 1; i >= 0; i--) {
      best = aimHistory[i];
      if (best.t <= targetT) break;
    }
    return best ? { x: best.x, y: best.y } : { x: fallbackX, y: fallbackY };
  }

  async function initLandmarker(preferredDelegate) {
    if (!visionMod) {
      visionMod = await import('../vendor/mediapipe/vision_bundle.mjs');
    }
    const baseHref = new URL('./vendor/mediapipe/', document.baseURI).href;
    const fileset = await visionMod.FilesetResolver.forVisionTasks(baseHref + 'wasm');
    const lm = await visionMod.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: baseHref + 'models/hand_landmarker.task',
        delegate: preferredDelegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.52,
      minHandPresenceConfidence: 0.48,
      minTrackingConfidence: 0.48,
    });
    delegate = preferredDelegate;
    return lm;
  }

  async function start() {
    if (active || starting) return true;
    starting = true;
    onStatus?.('loading', '灵瞳凝聚中，请允许前摄权限…');
    setTag('灵瞳凝聚中…');

    try {
      const mediaDevices = navigator && navigator.mediaDevices;
      if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
        throw new Error('当前环境不支持前摄调用');
      }

      // 显式平面字面量约束：仅请求权限 1（前摄视频）
      stream = await mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 320, height: 240, frameRate: 30 },
        audio: false,
      });

      if (!videoEl) throw new Error('缺少视频采集节点');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('webkit-playsinline', '');
      videoEl.setAttribute('t7-video-player-type', 'h5');
      videoEl.srcObject = stream;

      await new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('摄像头启动超时')), 8000);
        const onReady = () => {
          window.clearTimeout(timer);
          videoEl.removeEventListener('loadeddata', onReady);
          videoEl.removeEventListener('error', onErr);
          resolve();
        };
        const onErr = () => {
          window.clearTimeout(timer);
          videoEl.removeEventListener('loadeddata', onReady);
          videoEl.removeEventListener('error', onErr);
          reject(new Error('摄像头画面读取失败'));
        };
        if (videoEl.readyState >= 2) onReady();
        else {
          videoEl.addEventListener('loadeddata', onReady);
          videoEl.addEventListener('error', onErr);
        }
      });

      await videoEl.play();
      setTag('载入剑指灵阵…');

      if (!landmarker) {
        try {
          landmarker = await initLandmarker('GPU');
        } catch (_) {
          landmarker = await initLandmarker('CPU');
        }
      }

      filterX.reset();
      filterY.reset();
      aimHistory.length = 0;
      triggerLatched = false;
      fistStartMs = 0;
      fistTriggered = false;
      palmStartMs = 0;
      palmTriggered = false;
      lastVideoTime = -1;
      lastDetectMs = 0;
      adaptiveIntervalMs = 52;
      gpuFailCount = 0;
      gpuSlowCount = 0;
      active = true;
      paused = false;
      starting = false;
      setTag('举手成剑指');
      onStatus?.('ready', `隔空剑指已就绪（${delegate === 'GPU' ? '3D端侧加速' : '3D兼容模式'}）`);
      return true;
    } catch (err) {
      starting = false;
      stopTracksOnly();
      const name = err && err.name ? err.name : '';
      let msg = '未启用前摄，已切回触控/鼠标御剑';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = '前摄权限未开启，按住滑屏同样可连锁七星贯杀';
      } else if (name === 'NotFoundError') {
        msg = '未检测到摄像头，按住滑屏同样可连锁七星贯杀';
      }
      onStatus?.('fallback', msg);
      return false;
    }
  }

  function stopTracksOnly() {
    if (stream) {
      const tracks = stream.getTracks();
      for (let i = 0; i < tracks.length; i++) {
        try { tracks[i].stop(); } catch (_) {}
      }
      stream = null;
    }
    if (videoEl) {
      try { videoEl.pause(); } catch (_) {}
      videoEl.srcObject = null;
    }
  }

  function stop() {
    active = false;
    starting = false;
    paused = false;
    handVisible = false;
    latestLandmarks = null;
    stageHandPoints = null;
    stopTracksOnly();
    onStatus?.('off', '已关闭隔空剑指，切回触控/鼠标');
  }

  function setPaused(nextPaused) {
    paused = !!nextPaused;
    if (paused && videoEl && active) {
      try { videoEl.pause(); } catch (_) {}
    } else if (!paused && videoEl && active && stream) {
      videoEl.play().catch(() => {});
    }
  }

  function drawPiP(swordSealBonus, tension = 0) {
    if (!pipCtx || !pipCanvas) return;
    const w = pipCanvas.width;
    const h = pipCanvas.height;
    pipCtx.save();
    pipCtx.clearRect(0, 0, w, h);

    if (videoEl && videoEl.readyState >= 2) {
      pipCtx.translate(w, 0);
      pipCtx.scale(-1, 1);
      pipCtx.drawImage(videoEl, 0, 0, w, h);
      pipCtx.setTransform(1, 0, 0, 1, 0, 0);
      pipCtx.fillStyle = 'rgba(28, 20, 14, 0.36)';
      pipCtx.fillRect(0, 0, w, h);
    } else {
      pipCtx.fillStyle = '#1E1712';
      pipCtx.fillRect(0, 0, w, h);
    }

    if (latestLandmarks) {
      const lm = latestLandmarks;
      pipCtx.lineWidth = 1.5;
      pipCtx.strokeStyle = swordSealBonus ? '#F4CA5A' : '#5FD0BA';
      pipCtx.beginPath();
      for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
        const [a, b] = HAND_CONNECTIONS[i];
        pipCtx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
        pipCtx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
      }
      pipCtx.stroke();

      for (let i = 0; i < lm.length; i++) {
        const px = (1 - lm[i].x) * w;
        const py = lm[i].y * h;
        pipCtx.beginPath();
        pipCtx.arc(px, py, i === 8 || i === 4 ? 2.8 : 1.5, 0, Math.PI * 2);
        pipCtx.fillStyle = i === 8 ? '#FF5E4A' : (i === 4 ? '#F5CE62' : '#E9DEC5');
        pipCtx.fill();
      }

      if (tension > 0.05) {
        pipCtx.fillStyle = 'rgba(18, 12, 8, 0.6)';
        pipCtx.fillRect(6, h - 7, w - 12, 4);
        pipCtx.fillStyle = tension > 0.62 ? '#FF5E4A' : '#F4CA5A';
        pipCtx.fillRect(6, h - 7, (w - 12) * Math.min(1, tension), 4);
      }
    }
    pipCtx.restore();
  }

  function fallbackToCpu(reasonTag = '稳态兼容模式') {
    if (switchingDelegate || delegate === 'CPU') return;
    switchingDelegate = true;
    setTag('切换稳态识别…');
    initLandmarker('CPU').then((lm) => {
      try { landmarker?.close(); } catch (__) {}
      landmarker = lm;
      gpuFailCount = 0;
      gpuSlowCount = 0;
      adaptiveIntervalMs = 68;
      switchingDelegate = false;
      setTag(reasonTag);
    }).catch(() => {
      switchingDelegate = false;
    });
  }

  function update(nowMs, canUlt, hasIncomingThreat = false) {
    if (!active || paused || switchingDelegate || !landmarker || !videoEl) return;
    if (videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.paused || videoEl.ended) return;
    if (nowMs - lastDetectMs < adaptiveIntervalMs) return;
    if (videoEl.currentTime === lastVideoTime) return;

    lastDetectMs = nowMs;
    lastVideoTime = videoEl.currentTime;

    // 严格单调递增整数时间戳，避免 MediaPipe C++ 图因浮点/回退时间戳异常卡死
    const inferTs = Math.max(lastInferTs + 1, Math.round(nowMs));
    lastInferTs = inferTs;

    let res = null;
    const t0 = performance.now();
    try {
      res = landmarker.detectForVideo(videoEl, inferTs);
      gpuFailCount = 0;
    } catch (_) {
      gpuFailCount += 1;
      if (gpuFailCount >= 2 && delegate === 'GPU') {
        fallbackToCpu('稳态兼容模式');
      }
      return;
    }

    // 自适应推理节流：根据单帧推理耗时动态留足主线程渲染余量，彻底杜绝 GPU 卡顿/卡死
    const inferCost = performance.now() - t0;
    adaptiveIntervalMs = Math.max(48, Math.min(130, inferCost * 2.0 + 18));
    if (delegate === 'GPU') {
      if (inferCost > 135) {
        gpuSlowCount += 1;
        if (gpuSlowCount >= 3) {
          fallbackToCpu('防卡顿稳态模式');
          return;
        }
      } else {
        gpuSlowCount = 0;
      }
    }

    const hands = res && res.landmarks;
    if (!hands || hands.length === 0) {
      handVisible = false;
      latestLandmarks = null;
      stageHandPoints = null;
      fistStartMs = 0;
      fistTriggered = false;
      palmStartMs = 0;
      palmTriggered = false;
      setTag('请抬手入镜');
      drawPiP(false, 0);
      return;
    }

    const lm = hands[0];
    const world = res.worldLandmarks && res.worldLandmarks[0];
    latestLandmarks = lm;
    handVisible = true;

    // 映射 21 点到主舞台逻辑坐标（主画布实时绘制半透明「水墨金丝灵手」）
    stageHandPoints = lm.map((p) => mapToLogical(p.x, p.y));
    const feat = compute3DFeatures(lm, world);

    // 1. 握拳回气
    if (feat.isFist) {
      palmStartMs = 0;
      palmTriggered = false;
      if (!fistStartMs) fistStartMs = nowMs;
      if (!fistTriggered && nowMs - fistStartMs > 150) {
        fistTriggered = true;
        onReload?.();
      }
      onAim?.(null, null, false, 0, stageHandPoints);
      setTag('握拳 · 掐诀回气');
      drawPiP(false, 0);
      return;
    } else {
      fistStartMs = 0;
      fistTriggered = false;
    }

    // 2. 五指张掌：遇火球瞬弹反；满灵气放万剑归宗
    if (feat.isOpenPalm) {
      const palmPt = stageHandPoints[9];
      if (hasIncomingThreat && nowMs - lastPalmDeflectMs > 300) {
        lastPalmDeflectMs = nowMs;
        onPalmDeflect?.(palmPt.x, palmPt.y);
        setTag('掌推 · 弹反煞弹！');
        drawPiP(true, 1);
        return;
      }
      if (!palmStartMs) palmStartMs = nowMs;
      if (canUlt && !palmTriggered && nowMs - palmStartMs > 190) {
        palmTriggered = true;
        onUltimate?.();
        setTag('展掌 · 万剑归宗！');
        drawPiP(true, 1);
        return;
      }
      setTag(canUlt ? '展掌蓄满放万剑' : (hasIncomingThreat ? '展掌弹反！' : '展掌待命'));
    } else {
      palmStartMs = 0;
      palmTriggered = false;
    }

    // 3. 瞄准点：单指或双指剑指合一全兼容
    const rawPt = feat.isSwordSeal
      ? { x: (lm[8].x + lm[12].x) * 0.5, y: (lm[8].y + lm[12].y) * 0.5 }
      : lm[8];
    const mapped = mapToLogical(rawPt.x, rawPt.y);
    const tSec = nowMs * 0.001;
    const sx = filterX.filter(mapped.x, tSec);
    const sy = filterY.filter(mapped.y, tSec);

    // 4. 旋转不变 3D 扣指/捏指张力（0..1），PinchLatch ON=0.62 / OFF=0.36
    const tension = feat.idxExt ? Math.max(feat.pinch, feat.cock) : feat.pinch;

    // 5. 高速横划触发青锋剑气斩
    if (feat.idxExt && aimHistory.length >= 2 && nowMs - lastSlashMs > SLASH_COOLDOWN_MS) {
      const prev = aimHistory[Math.max(0, aimHistory.length - 3)];
      const dtSlash = Math.max(0.025, (nowMs - prev.t) * 0.001);
      const distSlash = Math.hypot(sx - prev.x, sy - prev.y);
      if (distSlash >= 82 && distSlash / dtSlash >= 880 && tension < 0.65) {
        lastSlashMs = nowMs;
        onSlash?.(prev.x, prev.y, sx, sy, feat.isSwordSeal);
        setTag('横划 · 青锋剑气斩！');
      }
    }

    recordAim(nowMs, sx, sy);
    onAim?.(sx, sy, feat.isSwordSeal, tension, stageHandPoints);

    // 6. 滞回扳机击发（触发点卯连穿爆发 OR 单发射剑）
    if (!triggerLatched && tension >= 0.62 && nowMs - lastFireMs > FIRE_COOLDOWN_MS) {
      triggerLatched = true;
      lastFireMs = nowMs;
      const aimAtFire = getLookbackAim(nowMs, sx, sy);
      onTrigger?.(aimAtFire.x, aimAtFire.y, feat.isSwordSeal);
      setTag(feat.isSwordSeal ? '剑指破煞！' : '一指贯杀！');
    } else if (triggerLatched && tension <= 0.36) {
      triggerLatched = false;
    } else if (!feat.isOpenPalm && nowMs - lastSlashMs > 240) {
      setTag(feat.isSwordSeal ? '剑指扫锁 · 扣指贯杀' : '扫怪锁敌 · 扣指贯杀');
    }

    drawPiP(feat.isSwordSeal, tension);
  }

  return {
    start,
    stop,
    setPaused,
    update,
    isActive: () => active,
    isStarting: () => starting,
    isHandVisible: () => handVisible,
    getStageHandPoints: () => stageHandPoints,
    getLabel: () => currentLabel,
  };
}

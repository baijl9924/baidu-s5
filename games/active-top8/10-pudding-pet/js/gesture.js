/**
 * 摸摸布丁 · 100% 离线外科手术级 MediaPipe 手部动作捕捉引擎
 * - 零外链：仅从本地 ./vendor/mediapipe/ 加载 vision_bundle.mjs、wasm 与 hand_landmarker.task
 * - 极稳防抖：掌心四点刚性锚点（腕 0 + 掌根 5/9/13/17）+ One-Euro Filter + 150px 跳变两帧确认门 + 1.5px 死区
 * - 3D worldLandmarks 旋转不变三手势（大滞回带 + 2 帧防抖）：
 *   1. 🖐️ palm：丝滑隔空顺毛/逆毛撸狗
 *   2. ✊ fist：呼出并摇响红绳金铃铛
 *   3. 🤏 pinch：捏合/单指点戳，隔空喂饼干 / 戳鼻尖 / 击掌
 * - GPU 慢帧/异常自动热切 CPU 稳态 + 20Hz 节流识别与 60fps 主渲染解耦
 * - 实时在 #monitor 画布叠绘 21 点半透明手部骨骼与手势光环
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

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const sub3 = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) });
const dot3 = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len3 = (a) => Math.sqrt(dot3(a, a));
const dist3 = (a, b) => len3(sub3(a, b));

function bend3(a, b, c) {
  const u = sub3(b, a);
  const v = sub3(c, b);
  const lu = len3(u);
  const lv = len3(v);
  if (lu < 1e-8 || lv < 1e-8) return 0;
  return Math.acos(clamp(dot3(u, v) / (lu * lv), -1, 1));
}

class LowPass {
  constructor() { this.y = null; }
  reset() { this.y = null; }
  filter(x, alpha) {
    if (this.y === null) {
      this.y = x;
      return x;
    }
    this.y = alpha * x + (1 - alpha) * this.y;
    return this.y;
  }
}

class OneEuroFilter {
  constructor(minCutoff = 1.35, beta = 0.036, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xFilt = new LowPass();
    this.dxFilt = new LowPass();
    this.lastTime = null;
  }
  reset() {
    this.xFilt.reset();
    this.dxFilt.reset();
    this.lastTime = null;
  }
  alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(val, timeSec) {
    if (this.lastTime === null) {
      this.lastTime = timeSec;
      return this.xFilt.filter(val, 1);
    }
    const dt = clamp(timeSec - this.lastTime, 0.004, 0.16);
    this.lastTime = timeSec;
    const prev = this.xFilt.y === null ? val : this.xFilt.y;
    const dx = (val - prev) / dt;
    const edx = this.dxFilt.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilt.filter(val, this.alpha(cutoff, dt));
  }
}

function compute3DHandState(lm, world, aspect, prevGesture) {
  const P = world && world.length === 21
    ? world
    : lm.map((p) => ({ x: p.x * aspect, y: p.y, z: (p.z || 0) * 0.8 }));

  const palmLen = Math.max(dist3(P[0], P[9]), 1e-5);
  const curl = [0, 0, 0, 0, 0];
  for (let f = 0; f < 5; f++) {
    const c = CHAINS[f];
    if (f === 0) {
      const b = bend3(P[c[1]], P[c[2]], P[c[3]]) + bend3(P[c[2]], P[c[3]], P[c[4]]);
      curl[0] = clamp01((b - 0.35) / 1.15);
    } else {
      const b = 0.5 * bend3(P[c[0]], P[c[1]], P[c[2]]) +
        bend3(P[c[1]], P[c[2]], P[c[3]]) +
        bend3(P[c[2]], P[c[3]], P[c[4]]);
      curl[f] = clamp01((b - 0.45) / 2.65);
    }
  }

  const avg4 = (curl[1] + curl[2] + curl[3] + curl[4]) * 0.25;
  const pinchGap = dist3(P[4], P[8]) / palmLen;

  // 1. 握拳滞回带（进入 0.57，退出 0.41，摇铃更跟手）
  const isFist = prevGesture === 'fist'
    ? avg4 > 0.41
    : (avg4 > 0.57 && curl[1] > 0.52 && curl[2] > 0.53);

  // 2. 捏合 / 单指点戳滞回带（抛饼干与击掌触发更灵敏且不与大掌撞车）
  const otherCurled = curl[2] > 0.54 && curl[3] > 0.56 && curl[4] > 0.54;
  const otherLoose = curl[2] > 0.44 && curl[3] > 0.46;
  const isSinglePoint = prevGesture === 'pinch'
    ? (curl[1] < 0.46 && otherLoose)
    : (curl[1] < 0.36 && otherCurled);
  const isPinchRaw = prevGesture === 'pinch'
    ? (pinchGap < 0.49 && avg4 < 0.72)
    : (pinchGap < 0.36 && (curl[2] < 0.70 || curl[3] < 0.70));

  let gesture = 'palm';
  if (isFist) gesture = 'fist';
  else if (isPinchRaw || isSinglePoint) gesture = 'pinch';

  // 掌心四点刚性加权锚点（腕 0 + 掌根 5/9/13/17）：手指开合零跳动！
  const ax = lm[0].x * 0.20 + lm[5].x * 0.25 + lm[9].x * 0.30 + lm[13].x * 0.15 + lm[17].x * 0.10;
  const ay = lm[0].y * 0.20 + lm[5].y * 0.25 + lm[9].y * 0.30 + lm[13].y * 0.15 + lm[17].y * 0.10;

  return {
    nx: 1 - ax, // 镜像与玩家手部直觉一致
    ny: ay,
    rawGesture: gesture,
    pinchStrength: clamp01(1 - (pinchGap - 0.18) / 0.34),
    palmAnchorNorm: { x: ax, y: ay },
  };
}

export function createPuddingGestureEngine({
  videoEl,
  pipCanvas,
  readoutEl,
  legendEl,
  getDogName = () => '布丁',
  onStatus,
  onTrack,
  onPinchAction,
  onLost,
}) {
  const pipCtx = pipCanvas ? pipCanvas.getContext('2d') : null;
  const filterX = new OneEuroFilter(1.55, 0.045, 1.0);
  const filterY = new OneEuroFilter(1.55, 0.045, 1.0);

  let state = 'off'; // 'off' | 'loading' | 'on'
  let awaitingPermission = false;
  let epoch = 0;
  let stream = null;
  let landmarker = null;
  let visionMod = null;
  let delegate = 'GPU';
  let switchingDelegate = false;
  let gpuFailCount = 0;
  let gpuSlowCount = 0;
  let motionOnly = false;

  let lastDetectMs = 0;
  let lastPipDrawMs = 0;
  let lastInferTs = 0;
  let adaptiveIntervalMs = 50;
  let lastVideoTime = -1;
  let lastFoundMs = -9999;

  // 稳定跟踪与跳变拒止门状态
  let hasSmoothed = false;
  let outX = 0;
  let outY = 0;
  let pendingJump = null; // { x, y, count }

  // 2 帧手势防抖状态机
  let stableGesture = 'palm';
  let candGesture = 'palm';
  let candFrames = 0;
  let pinchLatched = false;
  let lastPinchTriggerMs = 0;
  const PINCH_COOLDOWN_MS = 560;

  let latestLandmarks = null;
  let latestAnchorNorm = null;

  // 降级挥手模式（YCbCr 肤色权重 + 帧差 ROI + 面积稳定门）
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = 96;
  smallCanvas.height = 72;
  const smallCtx = smallCanvas.getContext('2d', { willReadFrequently: true });
  let prevFrameData = null;

  function setReadout(text) {
    if (readoutEl) readoutEl.textContent = text;
  }

  function setLegendActive(key) {
    if (!legendEl) return;
    const items = legendEl.querySelectorAll('i');
    for (let i = 0; i < items.length; i++) {
      items[i].classList.toggle('active', items[i].dataset.g === key);
    }
  }

  function resetTracking() {
    filterX.reset();
    filterY.reset();
    hasSmoothed = false;
    pendingJump = null;
    stableGesture = 'palm';
    candGesture = 'palm';
    candFrames = 0;
    pinchLatched = false;
    latestLandmarks = null;
    latestAnchorNorm = null;
    prevFrameData = null;
    lastVideoTime = -1;
  }

  async function initLandmarker(preferredDelegate) {
    if (!visionMod) {
      visionMod = await import('../vendor/mediapipe/vision_bundle.mjs');
    }
    const baseHref = new URL('./vendor/mediapipe/', document.baseURI).href;
    const fileset = await visionMod.FilesetResolver.forVisionTasks(baseHref + 'wasm');
    const model = await visionMod.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: baseHref + 'models/hand_landmarker.task',
        delegate: preferredDelegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.48,
      minHandPresenceConfidence: 0.45,
      minTrackingConfidence: 0.45,
    });
    delegate = preferredDelegate;
    return model;
  }

  function fallbackToCpu(token) {
    if (switchingDelegate || delegate === 'CPU' || motionOnly) return;
    switchingDelegate = true;
    setReadout('切换稳态识别…');
    initLandmarker('CPU').then((lm) => {
      if (token !== epoch || state !== 'on') {
        try { lm.close(); } catch (_) {}
        switchingDelegate = false;
        return;
      }
      if (landmarker) {
        try { landmarker.close(); } catch (_) {}
      }
      landmarker = lm;
      gpuFailCount = 0;
      gpuSlowCount = 0;
      adaptiveIntervalMs = 66;
      switchingDelegate = false;
      setReadout('稳态手势已就绪');
    }).catch(() => {
      switchingDelegate = false;
      if (token === epoch && state === 'on') {
        activateMotionFallback();
      }
    });
  }

  function activateMotionFallback() {
    if (landmarker) {
      try { landmarker.close(); } catch (_) {}
      landmarker = null;
    }
    motionOnly = true;
    prevFrameData = null;
    latestLandmarks = null;
    latestAnchorNorm = null;
    setReadout('挥手识别模式');
    onStatus?.('motion', `当前设备已切换为离线挥手模式：隔空挥手即可撸${getDogName()}`);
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

  function stop(msg = '') {
    epoch += 1;
    state = 'off';
    awaitingPermission = false;
    motionOnly = false;
    switchingDelegate = false;
    stopTracksOnly();
    if (landmarker) {
      try { landmarker.close(); } catch (_) {}
      landmarker = null;
    }
    resetTracking();
    setLegendActive('');
    setReadout('手势已关闭');
    onLost?.(true);
    onStatus?.('off', msg);
  }

  async function start() {
    if (state === 'loading' || state === 'on') return true;

    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : null;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      onStatus?.('fallback', '当前环境不支持前摄，触屏/鼠标同样畅玩哦');
      return false;
    }
    if (typeof isSecureContext !== 'undefined' && !isSecureContext) {
      onStatus?.('fallback', '需在安全上下文启用前摄，触屏/鼠标已可直接畅玩');
      return false;
    }

    const token = ++epoch;
    state = 'loading';
    motionOnly = false;
    resetTracking();
    onStatus?.('loading', '请允许前摄权限（画面仅本地识别，绝不上传）');
    setReadout('请求前摄中…');

    try {
      // 显式平面字面量：仅申请权限 1（前摄视频）
      awaitingPermission = true;
      let access;
      try {
        access = await mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 320, height: 240, frameRate: 30 },
          audio: false,
        });
      } finally {
        awaitingPermission = false;
      }

      if (token !== epoch) {
        access.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) {} });
        return false;
      }

      stream = access;
      const vTrack = stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
      if (vTrack) {
        vTrack.onended = () => {
          if (token === epoch && state !== 'off') {
            stop(`摄像头已断开，可继续触屏陪${getDogName()}玩`);
          }
        };
      }

      if (!videoEl) throw new Error('missing-video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('webkit-playsinline', '');
      videoEl.setAttribute('t7-video-player-type', 'h5');
      videoEl.srcObject = stream;

      await new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => reject(new Error('cam-timeout')), 8000);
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
          reject(new Error('cam-error'));
        };
        if (videoEl.readyState >= 2) onReady();
        else {
          videoEl.addEventListener('loadeddata', onReady);
          videoEl.addEventListener('error', onErr);
        }
      });

      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }
      await videoEl.play();
      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }

      onStatus?.('modelLoading', '正在本地载入手部追踪引擎，此时可先触屏撸毛…');
      setReadout('载入手势中…');

      let modelTimer = 0;
      try {
        const loaded = await Promise.race([
          (async () => {
            try {
              return await initLandmarker('GPU');
            } catch (_) {
              return await initLandmarker('CPU');
            }
          })(),
          new Promise((_, reject) => {
            modelTimer = window.setTimeout(() => reject(new Error('model-timeout')), 9000);
          }),
        ]);
        window.clearTimeout(modelTimer);
        if (token !== epoch) {
          if (loaded) { try { loaded.close(); } catch (_) {} }
          return false;
        }
        landmarker = loaded;
        motionOnly = false;
      } catch (_) {
        window.clearTimeout(modelTimer);
        if (token !== epoch) return false;
        activateMotionFallback();
      }

      state = 'on';
      gpuFailCount = 0;
      gpuSlowCount = 0;
      adaptiveIntervalMs = delegate === 'GPU' ? 50 : 62;
      lastDetectMs = 0;
      lastPipDrawMs = 0;
      lastFoundMs = -9999;

      if (!motionOnly) {
        setReadout('伸出大掌即可撸狗');
        onStatus?.('ready', '隔空手势已就绪：🖐️ 摸摸 · ✊ 摇铃铛 · 🤏 喂饼干/击掌');
      }
      return true;
    } catch (err) {
      if (token !== epoch) return false;
      stopTracksOnly();
      state = 'off';
      const name = err && err.name ? err.name : '';
      let msg = '未开启前摄，已自动切回触屏/鼠标畅玩';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = `未开启前摄权限，触屏/鼠标同样可以完整陪${getDogName()}玩哦`;
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        msg = '未检测到摄像头，触屏/鼠标同样畅玩哦';
      }
      onStatus?.('fallback', msg);
      return false;
    }
  }

  /**
   * 映射归一化手部坐标到逻辑舞台坐标 [-420..420, -280..250]，加跳变拒止门 + One-Euro + 1.5px 死区
   */
  function applyStabilizedPosition(nx, ny, nowMs) {
    // 扩大舒适有效操作框 [0.14..0.86] x [0.12..0.86]
    const tx = clamp((nx - 0.14) / 0.72, 0, 1);
    const ty = clamp((ny - 0.12) / 0.74, 0, 1);
    const rawX = (tx - 0.5) * 860;
    const rawY = (ty - 0.5) * 540;

    const fresh = !hasSmoothed || (nowMs - lastFoundMs) > 320;
    if (fresh) {
      filterX.reset();
      filterY.reset();
      outX = filterX.filter(rawX, nowMs * 0.001);
      outY = filterY.filter(rawY, nowMs * 0.001);
      hasSmoothed = true;
      pendingJump = null;
      return { x: outX, y: outY, fresh: true };
    }

    // 单帧跳变拒止门：瞬移 > 150px 需连续 2 帧在 95px 内确认，杜绝背景误检乱飞！
    const rawJump = Math.hypot(rawX - outX, rawY - outY);
    if (rawJump > 150) {
      if (pendingJump && Math.hypot(rawX - pendingJump.x, rawY - pendingJump.y) < 95) {
        pendingJump.count += 1;
        pendingJump.x = rawX;
        pendingJump.y = rawY;
        if (pendingJump.count < 2) {
          return { x: outX, y: outY, fresh: false };
        }
        // 已连续 2 帧确认，重置滤波器避免拖影
        filterX.reset();
        filterY.reset();
        pendingJump = null;
      } else {
        pendingJump = { x: rawX, y: rawY, count: 1 };
        return { x: outX, y: outY, fresh: false };
      }
    } else {
      pendingJump = null;
    }

    const tSec = nowMs * 0.001;
    const fx = filterX.filter(rawX, tSec);
    const fy = filterY.filter(rawY, tSec);

    // 1.5px 死区滤波：静止时绝对稳如磐石，零微抖
    if (Math.hypot(fx - outX, fy - outY) >= 1.5) {
      outX = fx;
      outY = fy;
    }
    return { x: outX, y: outY, fresh: false };
  }

  /**
   * 降级挥手模式：YCbCr 肤色权重 + 帧差 ROI + 面积稳定性过滤
   */
  function detectMotionFallback() {
    smallCtx.drawImage(videoEl, 0, 0, 96, 72);
    const cur = smallCtx.getImageData(0, 0, 96, 72).data;
    const prev = prevFrameData;
    prevFrameData = cur;
    if (!prev) return null;

    let wSum = 0;
    let xSum = 0;
    let ySum = 0;
    let count = 0;
    for (let y = 4; y < 68; y++) {
      for (let x = 4; x < 92; x++) {
        const ix = (y * 96 + x) * 4;
        const r = cur[ix];
        const g = cur[ix + 1];
        const b = cur[ix + 2];
        const diff = Math.abs(r - prev[ix]) + Math.abs(g - prev[ix + 1]) + Math.abs(b - prev[ix + 2]);
        if (diff < 72) continue;

        // 简易 YCbCr 肤色亲和权重（抑制衣服与背景光线波动）
        const cb = 128 - 0.169 * r - 0.331 * g + 0.500 * b;
        const cr = 128 + 0.500 * r - 0.419 * g - 0.081 * b;
        const isSkin = cb >= 75 && cb <= 132 && cr >= 130 && cr <= 178;
        const weight = (diff - 50) * (isSkin ? 2.4 : 0.45);

        wSum += weight;
        xSum += x * weight;
        ySum += y * weight;
        count += 1;
      }
    }
    // 面积稳定门：太小为噪点，太大为镜头晃动/全局曝光变化
    if (count < 14 || count > 2200 || wSum < 280) return null;
    return {
      nx: 1 - xSum / (96 * wSum),
      ny: ySum / (72 * wSum),
      rawGesture: 'palm',
    };
  }

  /**
   * 在 #monitor 画布上绘制镜像视频 + 21 点半透明手部骨骼 + 手势光环
   */
  function drawMonitor(nowMs) {
    if (!pipCtx || !pipCanvas) return;
    const w = pipCanvas.width;
    const h = pipCanvas.height;
    pipCtx.save();
    pipCtx.clearRect(0, 0, w, h);

    let sx = 0, sy = 0, sw = 1, sh = 1, vw = 0, vh = 0;
    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      vw = videoEl.videoWidth;
      vh = videoEl.videoHeight;
      const vidAspect = vw / vh;
      const pipAspect = w / h;
      if (vidAspect > pipAspect) {
        sh = vh;
        sw = vh * pipAspect;
        sx = (vw - sw) * 0.5;
      } else {
        sw = vw;
        sh = vw / pipAspect;
        sy = (vh - sh) * 0.5;
      }
      pipCtx.translate(w, 0);
      pipCtx.scale(-1, 1);
      pipCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, w, h);
      pipCtx.setTransform(1, 0, 0, 1, 0, 0);
      pipCtx.fillStyle = 'rgba(34, 22, 16, 0.22)';
      pipCtx.fillRect(0, 0, w, h);
    } else {
      pipCtx.fillStyle = '#2a1e1a';
      pipCtx.fillRect(0, 0, w, h);
    }

    if (latestLandmarks && vw > 0 && vh > 0) {
      const lm = latestLandmarks;
      const toX = (nx) => (1 - (nx * vw - sx) / sw) * w;
      const toY = (ny) => ((ny * vh - sy) / sh) * h;

      const haloCol = stableGesture === 'fist'
        ? '#ffd454'
        : stableGesture === 'pinch'
          ? '#ff7d6b'
          : '#7cf2c8';

      // 半透明骨骼连线
      pipCtx.lineWidth = 2;
      pipCtx.strokeStyle = haloCol;
      pipCtx.globalAlpha = 0.85;
      pipCtx.beginPath();
      for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
        const [a, b] = HAND_CONNECTIONS[i];
        pipCtx.moveTo(toX(lm[a].x), toY(lm[a].y));
        pipCtx.lineTo(toX(lm[b].x), toY(lm[b].y));
      }
      pipCtx.stroke();

      // 21 关节点
      pipCtx.globalAlpha = 0.95;
      for (let i = 0; i < lm.length; i++) {
        const px = toX(lm[i].x);
        const py = toY(lm[i].y);
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        pipCtx.beginPath();
        pipCtx.arc(px, py, isTip ? 3.2 : 1.9, 0, Math.PI * 2);
        pipCtx.fillStyle = (i === 4 || i === 8) && stableGesture === 'pinch' ? '#fff7d6' : haloCol;
        pipCtx.fill();
      }

      // 掌心稳定锚点手势光环 + 捏合波纹反馈
      if (latestAnchorNorm) {
        const ax = toX(latestAnchorNorm.x);
        const ay = toY(latestAnchorNorm.y);
        const pulse = 1 + Math.sin(nowMs * 0.009) * 0.16;
        pipCtx.beginPath();
        pipCtx.arc(ax, ay, 14 * pulse, 0, Math.PI * 2);
        pipCtx.strokeStyle = haloCol;
        pipCtx.lineWidth = 2.6;
        pipCtx.globalAlpha = 0.78;
        pipCtx.stroke();
        const sincePinch = nowMs - lastPinchTriggerMs;
        if (sincePinch >= 0 && sincePinch < 380) {
          const u = sincePinch / 380;
          pipCtx.beginPath();
          pipCtx.arc(ax, ay, 14 + u * 26, 0, Math.PI * 2);
          pipCtx.strokeStyle = '#ff9878';
          pipCtx.lineWidth = 2.2 * (1 - u);
          pipCtx.globalAlpha = 0.85 * (1 - u);
          pipCtx.stroke();
        }
        pipCtx.beginPath();
        pipCtx.arc(ax, ay, 4.4, 0, Math.PI * 2);
        pipCtx.fillStyle = '#fffdf2';
        pipCtx.globalAlpha = 0.96;
        pipCtx.fill();
      }
    }
    pipCtx.restore();
  }

  /**
   * 每帧由主渲染循环调用，但推理节流在 <= 20Hz，与 60fps 渲染完全解耦
   */
  function update(nowMs, isPaused) {
    if (state !== 'on' || isPaused || !videoEl) return;
    if (videoEl.readyState < 2 || videoEl.videoWidth <= 0) return;

    // PiP 监控窗保持流畅 20fps 更新
    if (nowMs - lastPipDrawMs >= 50) {
      lastPipDrawMs = nowMs;
      drawMonitor(nowMs);
    }

    if (switchingDelegate) return;
    if (nowMs - lastDetectMs < adaptiveIntervalMs) return;
    if (videoEl.currentTime === lastVideoTime) {
      if (nowMs - lastFoundMs > 340 && hasSmoothed) {
        handleLost();
      }
      return;
    }

    lastDetectMs = nowMs;
    lastVideoTime = videoEl.currentTime;

    let resData = null;
    if (motionOnly) {
      resData = detectMotionFallback();
    } else if (landmarker) {
      const inferTs = Math.max(lastInferTs + 1, Math.round(nowMs));
      lastInferTs = inferTs;
      const t0 = performance.now();
      let res = null;
      try {
        res = landmarker.detectForVideo(videoEl, inferTs);
        gpuFailCount = 0;
      } catch (_) {
        gpuFailCount += 1;
        if (gpuFailCount >= 2 && delegate === 'GPU') {
          fallbackToCpu(epoch);
        } else if (gpuFailCount >= 4) {
          activateMotionFallback();
        }
        return;
      }

      const inferCost = performance.now() - t0;
      adaptiveIntervalMs = clamp(inferCost * 1.9 + 20, 50, 125);
      if (delegate === 'GPU') {
        if (inferCost > 125) {
          gpuSlowCount += 1;
          if (gpuSlowCount >= 3) {
            fallbackToCpu(epoch);
            return;
          }
        } else {
          gpuSlowCount = 0;
        }
      }

      const hands = res && res.landmarks;
      if (hands && hands.length > 0) {
        const lm = hands[0];
        const world = res.worldLandmarks && res.worldLandmarks[0];
        latestLandmarks = lm;
        resData = compute3DHandState(lm, world, videoEl.videoWidth / videoEl.videoHeight, stableGesture);
        latestAnchorNorm = resData.palmAnchorNorm;
      } else {
        latestLandmarks = null;
        latestAnchorNorm = null;
      }
    }

    if (!resData) {
      if (nowMs - lastFoundMs > 280) {
        handleLost();
      }
      return;
    }

    // 2 帧手势防抖确认
    if (!motionOnly) {
      if (resData.rawGesture === candGesture) {
        candFrames += 1;
      } else {
        candGesture = resData.rawGesture;
        candFrames = 1;
      }
      if (candFrames >= 2) {
        stableGesture = candGesture;
      }
    } else {
      stableGesture = 'palm';
    }

    const pos = applyStabilizedPosition(resData.nx, resData.ny, nowMs);
    lastFoundMs = nowMs;

    // 捏合/单指点戳边缘触发（防连发）
    if (stableGesture === 'pinch') {
      if (!pinchLatched && nowMs - lastPinchTriggerMs >= PINCH_COOLDOWN_MS) {
        pinchLatched = true;
        lastPinchTriggerMs = nowMs;
        onPinchAction?.(pos.x, pos.y);
      }
    } else {
      pinchLatched = false;
    }

    onTrack?.({
      x: pos.x,
      y: pos.y,
      gesture: stableGesture,
      fresh: pos.fresh,
      motionOnly,
    });

    if (motionOnly) {
      setReadout('👋 挥手隔空摸');
      setLegendActive('palm');
    } else if (stableGesture === 'fist') {
      setReadout('✊ 握拳摇铃铛');
      setLegendActive('fist');
    } else if (stableGesture === 'pinch') {
      setReadout('🤏 捏合喂食/击掌');
      setLegendActive('pinch');
    } else {
      setReadout('🖐️ 大掌顺毛摸');
      setLegendActive('palm');
    }
  }

  function handleLost() {
    hasSmoothed = false;
    pendingJump = null;
    latestLandmarks = null;
    latestAnchorNorm = null;
    stableGesture = 'palm';
    candGesture = 'palm';
    candFrames = 0;
    pinchLatched = false;
    setLegendActive('');
    setReadout(motionOnly ? '挥挥手就能摸它' : '伸出大掌即可撸狗');
    onLost?.(false);
  }

  return {
    start,
    stop,
    update,
    getState: () => state,
    isActive: () => state === 'on',
    isAwaitingPermission: () => awaitingPermission,
    isMotionOnly: () => motionOnly,
    isHandVisible: () => hasSmoothed,
  };
}

/**
 * 离线 MediaPipe 隔空仙侠四式法诀引擎 v5
 * 四式道家手印：
 * 1. 剑指（食指/双指剑指）-> 实时御剑游龙巡航
 * 2. 扣拇 / 捏指（PinchLatch ON=0.62 / OFF=0.36）-> 青莲破云（聚剑穿云爆发）
 * 3. 五指展掌 -> 青莲剑盾（弹反魔弹）
 * 4. 握拳一收 -> 满灵气施放「万剑归宗」，未满则剑阵收拢震荡
 * - 3D worldLandmarks 旋转不变关节角 + 严格单调整数时间戳 + GPU 慢帧自动切换 CPU 稳态防卡死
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

  const tOutRaw = Math.min(dist3(P[4], P[5]), dist3(P[4], P[9]) * 1.15) / palmLen;
  const thumbOut = smooth(0.32, 0.62, tOutRaw) * (1 - 0.45 * smooth(0.65, 1, curl[0]));

  const pinchGap = dist3(P[4], P[8]) / palmLen;
  const pinch = 1 - smooth(0.20, 0.46, pinchGap);

  const cockGap = dist3(P[4], P[6]) / palmLen;
  const cock = 1 - smooth(0.24, 0.54, cockGap);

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
  constructor(minCutoff = 1.6, beta = 0.048, dCutoff = 1.0) {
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
  pipGlCanvas,
  pipTagEl,
  designW = 390,
  designH = 844,
  onAim,
  onLotusBurst,
  onPalmShield,
  onFistGather,
  onUltimate,
  onStatus,
}) {
  const pipCtx = pipCanvas ? pipCanvas.getContext('2d') : null;
  const filterX = new OneEuroFilter(1.6, 0.048, 1.0);
  const filterY = new OneEuroFilter(1.6, 0.048, 1.0);

  let active = false;
  let starting = false;
  let paused = false;
  let epoch = 0;
  let awaitingPermission = false;
  let stream = null;
  let landmarker = null;
  let visionMod = null;
  let delegate = 'GPU';
  let gpuFailCount = 0;
  let gpuSlowCount = 0;
  let switchingDelegate = false;

  let lastDetectMs = 0;
  let lastPipDrawMs = 0;
  let lastPlayRetryMs = 0;
  let restartingStream = false;
  let lastInferTs = 0;
  let adaptiveIntervalMs = 50;
  let lastVideoTime = -1;
  let handVisible = false;
  let lastSwordBonus = false;
  let lastTension = 0;
  let latestLandmarks = null;
  let stageHandPoints = null;
  let currentLabel = '未见手影';

  const aimHistory = [];
  let triggerLatched = false;
  let lastBurstMs = 0;
  let lastShieldMs = 0;
  let fistStartMs = 0;
  let fistTriggered = false;

  const BURST_COOLDOWN_MS = 380;
  const SHIELD_COOLDOWN_MS = 520;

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
    if (aimHistory.length > 14) aimHistory.shift();
  }

  function getLookbackAim(nowMs, fallbackX, fallbackY) {
    const targetT = nowMs - 95;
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
    const glCanvas = pipGlCanvas || document.getElementById('pip-gl-canvas');
    if (!glCanvas) {
      throw new Error('缺少可见的灵瞳推理画布');
    }
    const baseHref = new URL('./vendor/mediapipe/', document.baseURI).href;
    const fileset = await visionMod.FilesetResolver.forVisionTasks(baseHref + 'wasm');
    const lm = await visionMod.HandLandmarker.createFromOptions(fileset, {
      canvas: glCanvas,
      baseOptions: {
        modelAssetPath: baseHref + 'models/hand_landmarker.task',
        delegate: preferredDelegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.40,
      minHandPresenceConfidence: 0.38,
      minTrackingConfidence: 0.38,
    });
    delegate = preferredDelegate;
    return lm;
  }

  function fallbackToCpu(reasonTag = '稳态灵瞳') {
    if (switchingDelegate || delegate === 'CPU') return;
    switchingDelegate = true;
    setTag('切换稳态灵瞳…');
    const prev = landmarker;
    landmarker = null;
    if (prev) {
      try { prev.close(); } catch (__) {}
    }
    initLandmarker('CPU').then((lm) => {
      landmarker = lm;
      gpuFailCount = 0;
      gpuSlowCount = 0;
      adaptiveIntervalMs = 66;
      switchingDelegate = false;
      setTag(reasonTag);
    }).catch(() => {
      switchingDelegate = false;
    });
  }

  async function requestCameraStream() {
    const mediaDevices = navigator && navigator.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      throw new Error('当前环境不支持前摄调用');
    }
    // 显式平面字面量约束：仅请求权限 1（前摄视频）
    return mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: 320, height: 240, frameRate: 30 },
      audio: false,
    });
  }

  async function start() {
    if (active || starting) return true;
    const token = ++epoch;
    starting = true;
    onStatus?.('loading', '灵瞳凝聚中，请允许前摄权限…');
    setTag('灵瞳凝聚中…');

    try {
      let access;
      awaitingPermission = true;
      try {
        access = await requestCameraStream();
      } finally {
        awaitingPermission = false;
      }

      if (token !== epoch) {
        if (access) {
          access.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) {} });
        }
        return false;
      }
      stream = access;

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

      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }

      await videoEl.play();
      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }
      setTag('载入青冥灵阵…');

      if (!landmarker) {
        let loaded = null;
        try {
          loaded = await initLandmarker('GPU');
        } catch (_) {
          loaded = await initLandmarker('CPU');
        }
        if (token !== epoch) {
          if (loaded) { try { loaded.close(); } catch (_) {} }
          stopTracksOnly();
          return false;
        }
        landmarker = loaded;
      }

      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }

      filterX.reset();
      filterY.reset();
      aimHistory.length = 0;
      triggerLatched = false;
      fistStartMs = 0;
      fistTriggered = false;
      lastVideoTime = -1;
      lastDetectMs = 0;
      adaptiveIntervalMs = 50;
      gpuFailCount = 0;
      gpuSlowCount = 0;
      active = true;
      paused = false;
      starting = false;
      setTag('举手御剑游龙');
      onStatus?.('ready', `青冥灵手已就绪（${delegate === 'GPU' ? '3D端侧加速' : '稳态模式'}）`);
      return true;
    } catch (err) {
      if (token !== epoch) {
        stopTracksOnly();
        return false;
      }
      starting = false;
      stopTracksOnly();
      const name = err && err.name ? err.name : '';
      let msg = '未启用前摄，已切回触控御剑';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = '未开前摄权限，滑屏亦可御剑游龙';
      } else if (name === 'NotFoundError') {
        msg = '未检测到前摄，滑屏亦可御剑游龙';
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
    epoch += 1;
    active = false;
    starting = false;
    awaitingPermission = false;
    paused = false;
    handVisible = false;
    latestLandmarks = null;
    stageHandPoints = null;
    stopTracksOnly();
    onStatus?.('off', '已关隔空剑指，切回触控御剑');
  }

  function hasLiveTrack() {
    if (!stream) return false;
    const tracks = stream.getVideoTracks ? stream.getVideoTracks() : stream.getTracks();
    for (let i = 0; i < tracks.length; i++) {
      if (tracks[i] && tracks[i].readyState === 'live') return true;
    }
    return false;
  }

  async function restartStream() {
    if (restartingStream || !active) return;
    const token = epoch;
    restartingStream = true;
    setTag('灵瞳重连中…');
    try {
      stopTracksOnly();
      let access;
      awaitingPermission = true;
      try {
        access = await requestCameraStream();
      } finally {
        awaitingPermission = false;
      }
      if (!active || token !== epoch || paused) {
        if (access) {
          access.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) {} });
        }
        restartingStream = false;
        return;
      }
      stream = access;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute('playsinline', '');
      videoEl.setAttribute('webkit-playsinline', '');
      videoEl.setAttribute('t7-video-player-type', 'h5');
      videoEl.srcObject = stream;
      await videoEl.play();
      if (!active || token !== epoch || paused) {
        stopTracksOnly();
        restartingStream = false;
        return;
      }
      lastVideoTime = -1;
      lastDetectMs = 0;
      setTag('举手御剑游龙');
    } catch (_) {
      if (token === epoch) stop();
    } finally {
      restartingStream = false;
    }
  }

  function resetTrackingRuntime() {
    filterX.reset();
    filterY.reset();
    aimHistory.length = 0;
    triggerLatched = false;
    fistStartMs = 0;
    fistTriggered = false;
    lastVideoTime = -1;
    lastDetectMs = 0;
    lastPipDrawMs = 0;
    lastSwordBonus = false;
    lastTension = 0;
  }

  function setPaused(nextPaused, hardPause = false, reason = 'hidden') {
    const next = !!nextPaused;
    paused = next;
    if (paused) {
      triggerLatched = false;
      fistStartMs = 0;
      fistTriggered = false;
      if (hardPause) {
        const keepPendingPermission =
          reason === 'blur' && !document.hidden && awaitingPermission;
        if (!keepPendingPermission) {
          if (starting) {
            stop();
          } else if (active) {
            // 切后台/失焦彻底停止摄像头硬件流，杜绝后台采集；回前台自动重连
            stopTracksOnly();
          }
        }
      }
    } else if (active && videoEl) {
      resetTrackingRuntime();
      if (!hasLiveTrack()) {
        restartStream();
      } else if (videoEl.paused || videoEl.ended) {
        videoEl.play().catch(() => {});
      }
    }
  }

  function drawPiP(swordSealBonus, tension = 0) {
    if (!pipCtx || !pipCanvas) return;
    const w = pipCanvas.width;
    const h = pipCanvas.height;
    pipCtx.save();
    pipCtx.clearRect(0, 0, w, h);

    let sx = 0;
    let sy = 0;
    let sw = 1;
    let sh = 1;
    let vw = 0;
    let vh = 0;

    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      vw = videoEl.videoWidth;
      vh = videoEl.videoHeight;
      const vidAspect = vw / vh;
      const pipAspect = w / h;
      if (vidAspect > pipAspect) {
        sh = vh;
        sw = vh * pipAspect;
        sx = (vw - sw) * 0.5;
        sy = 0;
      } else {
        sw = vw;
        sh = vw / pipAspect;
        sx = 0;
        sy = (vh - sh) * 0.5;
      }
      pipCtx.translate(w, 0);
      pipCtx.scale(-1, 1);
      pipCtx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, w, h);
      pipCtx.setTransform(1, 0, 0, 1, 0, 0);
      pipCtx.fillStyle = 'rgba(7, 22, 32, 0.34)';
      pipCtx.fillRect(0, 0, w, h);
    } else {
      pipCtx.fillStyle = '#071520';
      pipCtx.fillRect(0, 0, w, h);
    }

    if (latestLandmarks && vw > 0 && vh > 0) {
      const lm = latestLandmarks;
      const toPipX = (nx) => (1 - (nx * vw - sx) / sw) * w;
      const toPipY = (ny) => ((ny * vh - sy) / sh) * h;

      pipCtx.lineWidth = 1.6;
      pipCtx.strokeStyle = swordSealBonus ? '#FFF0B8' : '#5EF0DA';
      pipCtx.beginPath();
      for (let i = 0; i < HAND_CONNECTIONS.length; i++) {
        const [a, b] = HAND_CONNECTIONS[i];
        pipCtx.moveTo(toPipX(lm[a].x), toPipY(lm[a].y));
        pipCtx.lineTo(toPipX(lm[b].x), toPipY(lm[b].y));
      }
      pipCtx.stroke();

      for (let i = 0; i < lm.length; i++) {
        const px = toPipX(lm[i].x);
        const py = toPipY(lm[i].y);
        pipCtx.beginPath();
        pipCtx.arc(px, py, i === 8 || i === 4 ? 2.8 : 1.5, 0, Math.PI * 2);
        pipCtx.fillStyle = i === 8 ? '#5EF0DA' : (i === 4 ? '#FFF0B8' : '#CBECE8');
        pipCtx.fill();
      }

      if (tension > 0.05) {
        pipCtx.fillStyle = 'rgba(7, 18, 26, 0.7)';
        pipCtx.fillRect(6, h - 7, w - 12, 4);
        pipCtx.fillStyle = tension > 0.62 ? '#FFF0B8' : '#5EF0DA';
        pipCtx.fillRect(6, h - 7, (w - 12) * Math.min(1, tension), 4);
      }
    }
    pipCtx.restore();
  }

  function update(nowMs, canUlt) {
    if (!active || paused || !videoEl) return;

    // 自愈检测：移动端系统若悄悄中断了前摄轨道或暂停了 video，自动恢复采集
    if (!hasLiveTrack()) {
      if (!restartingStream) restartStream();
      return;
    }
    if (videoEl.paused || videoEl.ended) {
      if (nowMs - lastPlayRetryMs > 500) {
        lastPlayRetryMs = nowMs;
        videoEl.play().catch(() => {});
      }
      return;
    }
    if (videoEl.readyState < 2 || videoEl.videoWidth <= 0) return;

    // 即使处于推理间隔或切换稳态引擎期间，也保持 PiP 画面实时刷新（绝不卡帧！）
    if (nowMs - lastPipDrawMs >= 50) {
      lastPipDrawMs = nowMs;
      drawPiP(lastSwordBonus, lastTension);
    }

    if (switchingDelegate || !landmarker) return;
    if (nowMs - lastDetectMs < adaptiveIntervalMs) return;
    if (videoEl.currentTime === lastVideoTime) return;

    lastDetectMs = nowMs;
    lastVideoTime = videoEl.currentTime;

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
        fallbackToCpu('稳态灵瞳');
      }
      return;
    }

    const inferCost = performance.now() - t0;
    adaptiveIntervalMs = Math.max(46, Math.min(125, inferCost * 1.9 + 18));
    if (delegate === 'GPU') {
      if (inferCost > 135) {
        gpuSlowCount += 1;
        if (gpuSlowCount >= 3) {
          fallbackToCpu('防卡顿稳态');
          return;
        }
      } else {
        gpuSlowCount = 0;
      }
    }

    const hands = res && res.landmarks;
    if (!hands || hands.length === 0) {
      handVisible = false;
      lastSwordBonus = false;
      lastTension = 0;
      latestLandmarks = null;
      stageHandPoints = null;
      fistStartMs = 0;
      fistTriggered = false;
      setTag('请抬手入镜');
      drawPiP(false, 0);
      lastPipDrawMs = nowMs;
      return;
    }

    const lm = hands[0];
    const world = res.worldLandmarks && res.worldLandmarks[0];
    latestLandmarks = lm;
    handVisible = true;
    stageHandPoints = lm.map((p) => mapToLogical(p.x, p.y));
    const feat = compute3DFeatures(lm, world);

    // 法诀四：握拳一收 -> 满灵气施放「万剑归宗」，否则「剑阵归心震荡」
    if (feat.isFist) {
      if (!fistStartMs) fistStartMs = nowMs;
      if (!fistTriggered && nowMs - fistStartMs > 160) {
        fistTriggered = true;
        if (canUlt) {
          onUltimate?.();
          setTag('握拳 · 万剑归宗！');
        } else {
          const c = stageHandPoints[9];
          onFistGather?.(c.x, c.y);
          setTag('握拳 · 剑阵归心');
        }
      }
      onAim?.(null, null, false, 0, stageHandPoints);
      lastSwordBonus = canUlt;
      lastTension = 1;
      drawPiP(canUlt, 1);
      lastPipDrawMs = nowMs;
      return;
    } else {
      fistStartMs = 0;
      fistTriggered = false;
    }

    // 法诀三：五指展掌 -> 「青莲剑盾」弹反漫天魔弹！
    if (feat.isOpenPalm) {
      const palmPt = stageHandPoints[9];
      onAim?.(palmPt.x, palmPt.y, true, 0, stageHandPoints);
      if (nowMs - lastShieldMs > SHIELD_COOLDOWN_MS) {
        lastShieldMs = nowMs;
        onPalmShield?.(palmPt.x, palmPt.y);
        setTag('展掌 · 青莲剑盾！');
      } else {
        setTag('展掌 · 莲盾护体');
      }
      lastSwordBonus = true;
      lastTension = 0;
      drawPiP(true, 0);
      lastPipDrawMs = nowMs;
      return;
    }

    // 法诀一：剑指御龙实时巡航
    const rawPt = feat.isSwordSeal
      ? { x: (lm[8].x + lm[12].x) * 0.5, y: (lm[8].y + lm[12].y) * 0.5 }
      : lm[8];
    const mapped = mapToLogical(rawPt.x, rawPt.y);
    const tSec = nowMs * 0.001;
    const sx = filterX.filter(mapped.x, tSec);
    const sy = filterY.filter(mapped.y, tSec);

    const tension = feat.idxExt ? Math.max(feat.pinch, feat.cock) : feat.pinch;
    recordAim(nowMs, sx, sy);
    onAim?.(sx, sy, feat.isSwordSeal, tension, stageHandPoints);

    // 法诀二：扣拇 / 捏指 -> 「青莲破云」聚剑穿云爆发！
    if (!triggerLatched && tension >= 0.62 && nowMs - lastBurstMs > BURST_COOLDOWN_MS) {
      triggerLatched = true;
      lastBurstMs = nowMs;
      const aimAtFire = getLookbackAim(nowMs, sx, sy);
      onLotusBurst?.(aimAtFire.x, aimAtFire.y, feat.isSwordSeal);
      setTag('捏诀 · 青莲破云！');
    } else if (triggerLatched && tension <= 0.36) {
      triggerLatched = false;
    } else {
      setTag(feat.isSwordSeal ? '双指金剑 · 御龙穿云' : '一指御剑 · 捏指破云');
    }

    lastSwordBonus = feat.isSwordSeal;
    lastTension = tension;
    drawPiP(feat.isSwordSeal, tension);
    lastPipDrawMs = nowMs;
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

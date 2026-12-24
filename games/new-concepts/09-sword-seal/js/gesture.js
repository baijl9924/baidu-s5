/**
 * 离线 MediaPipe 隔空剑指识别引擎 v2（零外链、无后台线程、不枚举设备）
 * 新增：
 * - 实时扣指张力 triggerTension (0..1) 驱动准星收缩蓄力环
 * - 剑指高速横划检测 onSlash(x0, y0, x1, y1) 触发青锋剑气斩
 * - 五指张掌弹反 onPalmPush(x, y) 既可反拍墨煞火球、满灵气又可放万剑归宗
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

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
  constructor(minCutoff = 1.6, beta = 0.04, dCutoff = 1.0) {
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
    const dt = Math.max(0.004, Math.min(0.15, timeSec - this.lastTime));
    this.lastTime = timeSec;
    const prev = this.xFilt.y === null ? val : this.xFilt.y;
    const dx = (val - prev) / dt;
    const edx = this.dxFilt.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    return this.xFilt.filter(val, this.alpha(cutoff, dt));
  }
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(lm, tipIdx, pipIdx, mcpIdx) {
  const wrist = lm[0];
  const dTip = dist2D(lm[tipIdx], wrist);
  const dPip = dist2D(lm[pipIdx], wrist);
  const dMcp = dist2D(lm[mcpIdx], wrist);
  return dTip > dPip * 1.06 && dTip > dMcp * 1.18;
}

function isFingerCurled(lm, tipIdx, pipIdx) {
  const wrist = lm[0];
  return dist2D(lm[tipIdx], wrist) < dist2D(lm[pipIdx], wrist) * 1.04;
}

export function createSwordGestureController({
  videoEl,
  pipCanvas,
  pipTagEl,
  designW = 390,
  designH = 844,
  onAim,
  onFire,
  onSlash,
  onPalmDeflect,
  onReload,
  onUltimate,
  onStatus,
}) {
  const pipCtx = pipCanvas ? pipCanvas.getContext('2d') : null;
  const filterX = new OneEuroFilter(1.5, 0.042, 1.0);
  const filterY = new OneEuroFilter(1.5, 0.042, 1.0);

  let active = false;
  let starting = false;
  let paused = false;
  let stream = null;
  let landmarker = null;
  let visionMod = null;
  let delegate = 'GPU';
  let gpuFailCount = 0;

  let lastDetectMs = 0;
  let lastVideoTime = -1;
  let handVisible = false;
  let latestLandmarks = null;
  let currentLabel = '未见手影';

  // 120ms 坐标回溯队列与高速挥斩轨迹检测
  const aimHistory = [];
  let thumbCocked = true;
  let pinchReady = true;
  let lastFireMs = 0;
  let lastSlashMs = 0;
  let lastPalmDeflectMs = 0;
  let fistStartMs = 0;
  let fistTriggered = false;
  let palmStartMs = 0;
  let palmTriggered = false;

  const DETECT_INTERVAL_MS = 50;
  const FIRE_COOLDOWN_MS = 210;
  const SLASH_COOLDOWN_MS = 280;

  function setTag(text) {
    currentLabel = text;
    if (pipTagEl) pipTagEl.textContent = text;
  }

  function mapToLogical(nx, ny) {
    const mx = 1 - nx;
    const tx = Math.max(0, Math.min(1, (mx - 0.14) / 0.72));
    const ty = Math.max(0, Math.min(1, (ny - 0.12) / 0.72));
    return { x: tx * designW, y: ty * designH };
  }

  function recordAim(nowMs, x, y) {
    aimHistory.push({ t: nowMs, x, y });
    if (aimHistory.length > 16) aimHistory.shift();
  }

  function getLookbackAim(nowMs, fallbackX, fallbackY) {
    const targetT = nowMs - 115;
    let best = null;
    for (let i = aimHistory.length - 1; i >= 0; i--) {
      const sample = aimHistory[i];
      if (sample.t <= targetT) {
        best = sample;
        break;
      }
      best = sample;
    }
    return best ? { x: best.x, y: best.y } : { x: fallbackX, y: fallbackY };
  }

  async function initLandmarker(preferredDelegate) {
    if (!visionMod) {
      visionMod = await import('../vendor/mediapipe/vision_bundle.mjs');
    }
    const baseHref = new URL('./vendor/mediapipe/', document.baseURI).href;
    const wasmRoot = baseHref + 'wasm';
    const modelPath = baseHref + 'models/hand_landmarker.task';

    const fileset = await visionMod.FilesetResolver.forVisionTasks(wasmRoot);
    const lm = await visionMod.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: modelPath,
        delegate: preferredDelegate,
      },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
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
      thumbCocked = true;
      pinchReady = true;
      fistStartMs = 0;
      fistTriggered = false;
      palmStartMs = 0;
      palmTriggered = false;
      lastVideoTime = -1;
      active = true;
      paused = false;
      starting = false;
      setTag('举手成剑指');
      onStatus?.('ready', `隔空剑指已就绪（${delegate === 'GPU' ? '端侧加速' : '兼容模式'}）`);
      return true;
    } catch (err) {
      starting = false;
      stopTracksOnly();
      const name = err && err.name ? err.name : '';
      let msg = '未启用前摄，已切回触控/鼠标御剑';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        msg = '前摄权限未开启，可继续直接触控/鼠标御剑';
      } else if (name === 'NotFoundError') {
        msg = '未检测到摄像头，已保持触控/鼠标御剑';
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
      pipCtx.fillStyle = 'rgba(42, 31, 19, 0.34)';
      pipCtx.fillRect(0, 0, w, h);
    } else {
      pipCtx.fillStyle = '#231D17';
      pipCtx.fillRect(0, 0, w, h);
    }

    if (latestLandmarks) {
      const lm = latestLandmarks;
      pipCtx.lineWidth = 1.6;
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
        pipCtx.arc(px, py, i === 8 || i === 4 ? 3 : 1.7, 0, Math.PI * 2);
        pipCtx.fillStyle = i === 8 ? '#FF5E4A' : (i === 4 ? '#F5CE62' : '#E9DEC5');
        pipCtx.fill();
      }

      // 底部迷你扣指进度条，所见即所得
      if (tension > 0.05) {
        pipCtx.fillStyle = 'rgba(20, 14, 10, 0.55)';
        pipCtx.fillRect(6, h - 7, w - 12, 4);
        pipCtx.fillStyle = tension > 0.72 ? '#FF5E4A' : '#F4CA5A';
        pipCtx.fillRect(6, h - 7, (w - 12) * Math.min(1, tension), 4);
      }
    }
    pipCtx.restore();
  }

  function update(nowMs, canUlt, hasIncomingThreat = false) {
    if (!active || paused || !landmarker || !videoEl) return;
    if (videoEl.readyState < 2) return;
    if (nowMs - lastDetectMs < DETECT_INTERVAL_MS) return;
    if (videoEl.currentTime === lastVideoTime) return;

    lastDetectMs = nowMs;
    lastVideoTime = videoEl.currentTime;

    let res = null;
    try {
      res = landmarker.detectForVideo(videoEl, nowMs);
      gpuFailCount = 0;
    } catch (_) {
      gpuFailCount += 1;
      if (gpuFailCount >= 3 && delegate === 'GPU') {
        gpuFailCount = 0;
        initLandmarker('CPU').then((lm) => {
          try { landmarker?.close(); } catch (__) {}
          landmarker = lm;
          setTag('兼容模式运行');
        }).catch(() => {});
      }
      return;
    }

    const hands = res && res.landmarks;
    if (!hands || hands.length === 0) {
      handVisible = false;
      latestLandmarks = null;
      fistStartMs = 0;
      fistTriggered = false;
      palmStartMs = 0;
      palmTriggered = false;
      setTag('请抬手入镜');
      drawPiP(false, 0);
      return;
    }

    const lm = hands[0];
    latestLandmarks = lm;
    handVisible = true;

    const palmScale = Math.max(0.05, dist2D(lm[0], lm[9]));
    const idxExt = isFingerExtended(lm, 8, 6, 5);
    const midExt = isFingerExtended(lm, 12, 10, 9);
    const ringExt = isFingerExtended(lm, 16, 14, 13);
    const pinkyExt = isFingerExtended(lm, 20, 18, 17);

    const idxCurl = isFingerCurled(lm, 8, 6);
    const midCurl = isFingerCurled(lm, 12, 10);
    const ringCurl = isFingerCurled(lm, 16, 14);
    const pinkyCurl = isFingerCurled(lm, 20, 18);

    // 1. 握拳回气
    const isFist = idxCurl && midCurl && ringCurl && pinkyCurl;
    if (isFist) {
      palmStartMs = 0;
      palmTriggered = false;
      if (!fistStartMs) fistStartMs = nowMs;
      if (!fistTriggered && nowMs - fistStartMs > 150) {
        fistTriggered = true;
        onReload?.();
      }
      onAim?.(null, null, false, 0);
      setTag('握拳 · 掐诀回气');
      drawPiP(false, 0);
      return;
    } else {
      fistStartMs = 0;
      fistTriggered = false;
    }

    // 2. 五指张开：有墨煞火球时立刻弹反；满灵气时触发万剑归宗
    const thumbSpread = dist2D(lm[4], lm[5]) / palmScale;
    const isOpenPalm = idxExt && midExt && ringExt && pinkyExt && thumbSpread > 0.50;
    if (isOpenPalm) {
      const palmPt = mapToLogical(lm[9].x, lm[9].y);
      if (hasIncomingThreat && nowMs - lastPalmDeflectMs > 320) {
        lastPalmDeflectMs = nowMs;
        onPalmDeflect?.(palmPt.x, palmPt.y);
        setTag('掌推 · 弹反煞气！');
        drawPiP(true, 1);
        return;
      }
      if (!palmStartMs) palmStartMs = nowMs;
      if (canUlt && !palmTriggered && nowMs - palmStartMs > 200) {
        palmTriggered = true;
        onUltimate?.();
        setTag('展掌 · 万剑归宗！');
        drawPiP(true, 1);
        return;
      }
      setTag(canUlt ? '保持展掌放万剑' : (hasIncomingThreat ? '展掌弹反！' : '展掌待命'));
    } else {
      palmStartMs = 0;
      palmTriggered = false;
    }

    // 3. 瞄准点：单指或双指并拢「剑指合一」全兼容
    const tipsClose = dist2D(lm[8], lm[12]) / palmScale < 0.42;
    const isSwordSeal = idxExt && midExt && tipsClose && !ringExt;
    const rawPt = isSwordSeal
      ? { x: (lm[8].x + lm[12].x) * 0.5, y: (lm[8].y + lm[12].y) * 0.5 }
      : lm[8];

    const mapped = mapToLogical(rawPt.x, rawPt.y);
    const tSec = nowMs * 0.001;
    const sx = filterX.filter(mapped.x, tSec);
    const sy = filterY.filter(mapped.y, tSec);

    // 4. 计算实时扣指蓄力张力（0..1），让准星随手指动作即时反馈
    const thumbToIndexPip = dist2D(lm[4], lm[6]) / palmScale;
    const thumbToIndexTip = dist2D(lm[4], lm[8]) / palmScale;
    const cockTension = Math.max(0, Math.min(1, (0.58 - thumbToIndexPip) / (0.58 - 0.36)));
    const pinchTension = Math.max(0, Math.min(1, (0.48 - thumbToIndexTip) / (0.48 - 0.27)));
    const tension = idxExt ? Math.max(cockTension, pinchTension) : 0;

    // 5. 剑指高速横划触发「青锋剑气斩」
    if (idxExt && aimHistory.length >= 2 && nowMs - lastSlashMs > SLASH_COOLDOWN_MS) {
      const prev = aimHistory[Math.max(0, aimHistory.length - 3)];
      const dtSlash = Math.max(0.025, (nowMs - prev.t) * 0.001);
      const distSlash = Math.hypot(sx - prev.x, sy - prev.y);
      const speed = distSlash / dtSlash;
      if (distSlash >= 82 && speed >= 880 && tension < 0.72) {
        lastSlashMs = nowMs;
        onSlash?.(prev.x, prev.y, sx, sy, isSwordSeal);
        setTag('剑指横斩 · 青锋剑气！');
      }
    }

    recordAim(nowMs, sx, sy);
    onAim?.(sx, sy, isSwordSeal, tension);

    // 6. 拇指下扣 / 捏指点射（带 115ms 坐标回溯锁点）
    if (thumbToIndexPip > 0.50) thumbCocked = true;
    if (thumbToIndexTip > 0.44) pinchReady = true;

    let fired = false;
    if (idxExt && thumbCocked && thumbToIndexPip < 0.36 && nowMs - lastFireMs > FIRE_COOLDOWN_MS) {
      thumbCocked = false;
      fired = true;
    } else if (pinchReady && thumbToIndexTip < 0.27 && nowMs - lastFireMs > FIRE_COOLDOWN_MS) {
      pinchReady = false;
      fired = true;
    }

    if (fired) {
      lastFireMs = nowMs;
      const aimAtFire = getLookbackAim(nowMs, sx, sy);
      onFire?.(aimAtFire.x, aimAtFire.y, isSwordSeal);
      setTag(isSwordSeal ? '剑指破煞！' : '一指破煞！');
    } else if (!isOpenPalm && nowMs - lastSlashMs > 240) {
      setTag(isSwordSeal ? '剑指合一 · 扣拇/挥斩' : '食指瞄准 · 扣拇/挥斩');
    }

    drawPiP(isSwordSeal, tension);
  }

  return {
    start,
    stop,
    setPaused,
    update,
    isActive: () => active,
    isStarting: () => starting,
    isHandVisible: () => handVisible,
    getLabel: () => currentLabel,
  };
}

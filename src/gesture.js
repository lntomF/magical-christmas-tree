import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

export const GESTURES = {
  FIST: { icon: '✊', name: '握拳 · 聚成圣诞树' },
  OPEN: { icon: '🖐️', name: '张开手掌 · 星云散开' },
  PINCH: { icon: '👌', name: '捏合 · 聚焦照片' },
  ONE: { icon: '☝️', name: '食指 · 下一张照片' },
  TWO: { icon: '✌️', name: '剪刀手 · 切换配色' },
  ILY: { icon: '🤟', name: '我爱你 · 烟花秀开/关' },
  UNKNOWN: { icon: '✋', name: '识别中…' },
  NONE: { icon: '', name: '' },
};

const STATE_G = new Set(['FIST', 'OPEN', 'PINCH']);
const ACTION_G = new Set(['ONE', 'TWO', 'ILY']);
const CONNS = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dist = (a, b) => len(sub(a, b));
const cos = (u, v) => (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) + 1e-9);

function fingerState(lm, mcp, pip, dip, tip, isPinky = false) {
  const straight = cos(sub(lm[pip], lm[mcp]), sub(lm[dip], lm[pip])) + cos(sub(lm[tip], lm[dip]), sub(lm[dip], lm[pip]));
  const reach = dist(lm[tip], lm[0]) / (dist(lm[pip], lm[0]) + 1e-9);
  if (straight > 0.95 && reach > (isPinky ? 1.04 : 1.08)) return 'ext';
  if (straight < 0.72 || reach < 1.01) return 'curl';
  return '?';
}

export function classify(result, currentStable = 'NONE') {
  if (!result?.landmarks?.length) return 'NONE';
  const lm2 = result.landmarks[0];
  const wl = result.worldLandmarks?.[0] || lm2;

  const palm2 = Math.hypot(lm2[9].x - lm2[0].x, lm2[9].y - lm2[0].y) + 1e-6;
  const pinch = Math.hypot(lm2[4].x - lm2[8].x, lm2[4].y - lm2[8].y) / palm2;
  const palm3 = dist(wl[0], wl[9]) + 1e-6;
  const thumbOut = dist(wl[4], wl[17]) / palm3 > 1.05 && dist(wl[4], wl[5]) / palm3 > 0.52;
  const thumbRaised = lm2[4].y < lm2[2].y - 0.045 && dist(wl[4], wl[5]) / palm3 > 0.48;

  const f = [
    fingerState(wl, 5, 6, 7, 8),
    fingerState(wl, 9, 10, 11, 12),
    fingerState(wl, 13, 14, 15, 16),
    fingerState(wl, 17, 18, 19, 20, true),
  ];

  const cat = result.gestures?.[0]?.[0];
  const name = cat?.categoryName;
  const score = cat?.score ?? 0;

  if (pinch < (currentStable === 'PINCH' ? 0.42 : 0.3) && (f[1] === 'ext') + (f[2] === 'ext') + (f[3] === 'ext') >= 2) return 'PINCH';
  if ((name === 'ILoveYou' && score > 0.48) || (thumbOut && f[0] === 'ext' && f[1] === 'curl' && f[2] === 'curl' && f[3] === 'ext')) return 'ILY';
  if ((name === 'Victory' && score > 0.5) || (f[0] === 'ext' && f[1] === 'ext' && f[2] === 'curl' && f[3] === 'curl')) return 'TWO';
  if ((name === 'Pointing_Up' && score > 0.5) || (f[0] === 'ext' && f[1] === 'curl' && f[2] === 'curl' && f[3] === 'curl' && pinch > 0.4)) return 'ONE';
  if ((name === 'Open_Palm' && score > 0.5 && pinch > 0.36) || (f[0] === 'ext' && f[1] === 'ext' && f[2] === 'ext' && f[3] === 'ext' && pinch > 0.36)) return 'OPEN';
  if (name === 'Thumb_Up' && score > 0.45) return 'UNKNOWN';
  if (((name === 'Closed_Fist' && score > 0.52) || (f[0] === 'curl' && f[1] === 'curl' && f[2] === 'curl' && f[3] === 'curl')) && !thumbRaised) return 'FIST';
  return 'UNKNOWN';
}

export class GestureSmoother {
  constructor({ windowSize = 7, actionCooldownMs = 600 } = {}) {
    this.windowSize = windowSize;
    this.actionCooldownMs = actionCooldownMs;
    this.window = [];
    this.stable = 'NONE';
    this.cooldownUntil = 0;
  }
  reset() { this.window.length = 0; this.stable = 'NONE'; this.cooldownUntil = 0; }
  push(raw, ts, { isMovingFast = false, suppressState = false } = {}) {
    this.window.push(raw);
    if (this.window.length > this.windowSize) this.window.shift();
    const counts = Object.create(null);
    for (const l of this.window) counts[l] = (counts[l] || 0) + 1;

    let dominant = 'UNKNOWN';
    let best = 0;
    for (const [l, c] of Object.entries(counts)) if (l !== 'UNKNOWN' && c > best) { best = c; dominant = l; }

    const r6 = Object.create(null);
    for (const l of this.window.slice(-6)) r6[l] = (r6[l] || 0) + 1;
    if ((r6.NONE || 0) >= 6) { this.stable = 'NONE'; return { fired: null, stable: 'NONE', dominant: 'NONE' }; }

    if (!suppressState) {
      for (const g of STATE_G) if ((r6[g] || 0) >= 4 && g !== this.stable) { this.stable = g; return { fired: g, stable: g, dominant }; }
    }
    if (!isMovingFast && ts >= this.cooldownUntil) {
      for (const g of ACTION_G) if ((counts[g] || 0) >= 5 && g !== this.stable) { this.stable = g; this.cooldownUntil = ts + this.actionCooldownMs; return { fired: g, stable: g, dominant }; }
    }
    return { fired: null, stable: this.stable, dominant };
  }
}

export class GestureController {
  constructor({ video, previewCanvas, isMobile = false, onStatus, onGesture, onCandidate, onHand, onSwipe }) {
    this.video = video;
    this.previewCanvas = previewCanvas || null;
    this.previewCtx = previewCanvas ? previewCanvas.getContext('2d') : null;
    this.isMobile = Boolean(isMobile);
    this.inferInterval = this.isMobile ? 75 : 48;
    this.showPreview = false;
    this.onStatus = onStatus; this.onGesture = onGesture; this.onCandidate = onCandidate; this.onHand = onHand; this.onSwipe = onSwipe || null;
    this.smoother = new GestureSmoother();
    this.lastTs = 0; this.lastInferTs = 0; this.lastSwipeTs = 0; this.suppressStateUntil = 0;
    this.swipeHistory = []; this.sessionId = 0; this.running = false; this.starting = false; this.stream = null; this.recognizer = null;
  }

  get active() { return this.running || this.starting; }
  get stable() { return this.smoother.stable; }
  setShowPreview(v) { this.showPreview = Boolean(v); }

  async start() {
    if (this.running || this.starting) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.onStatus('error', this.isMobile ? '触控模式（需 HTTPS 开启摄像头）' : '当前环境不支持摄像头（可用鼠标与键盘操作）');
      return;
    }
    const sid = ++this.sessionId;
    this.starting = true;
    try {
      this.onStatus('loading', '正在加载本地手势模型…');
      const base = new URL('./', document.baseURI).href;
      const vision = await FilesetResolver.forVisionTasks(`${base}mediapipe`);
      if (sid !== this.sessionId) return;

      const makeRec = (path, delegate) => GestureRecognizer.createFromOptions(vision, {
        baseOptions: { modelAssetPath: path, delegate }, runningMode: 'VIDEO', numHands: 1,
        minHandDetectionConfidence: 0.45, minHandPresenceConfidence: 0.45, minTrackingConfidence: 0.45,
      });
      const local = `${base}models/gesture_recognizer.task`;
      const cdn = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
      this.recognizer = await makeRec(local, 'GPU').catch(() => makeRec(local, 'CPU')).catch(() => makeRec(cdn, 'CPU'));
      if (sid !== this.sessionId) return;

      this.onStatus('loading', '正在请求摄像头权限…');
      const videoCfg = this.isMobile
        ? { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' }
        : { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' };
      const stream = await navigator.mediaDevices.getUserMedia({ video: videoCfg, audio: false });
      if (sid !== this.sessionId) { stream.getTracks().forEach((t) => t.stop()); return; }

      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play();
      if (sid !== this.sessionId) { this.stop(); return; }

      this.running = true;
      this.onStatus('ok', '手势识别已开启');
      const loop = () => {
        if (!this.running || sid !== this.sessionId) return;
        this.process();
        if (this.video.requestVideoFrameCallback) this.video.requestVideoFrameCallback(loop);
        else requestAnimationFrame(loop);
      };
      loop();
    } catch (e) {
      if (sid !== this.sessionId) return;
      const hint = this.isMobile ? '可用触控操作' : '可用鼠标与键盘操作';
      const msg = e?.name === 'NotAllowedError' || e?.name === 'SecurityError'
        ? `摄像头未授权（${hint}）`
        : e?.name === 'NotFoundError' || e?.name === 'DevicesNotFoundError'
          ? `未检测到摄像头（${hint}）`
          : `手势启动失败（${hint}）`;
      this.onStatus('error', msg);
    } finally {
      if (sid === this.sessionId) this.starting = false;
    }
  }

  stop() {
    this.sessionId++;
    this.starting = false;
    this.running = false;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.smoother.reset();
    this.swipeHistory.length = 0;
    this.onHand({ present: false, stable: 'NONE' });
    this.onStatus('idle', this.isMobile ? '开启手势控制' : '开启摄像头手势');
  }

  drawPreview(lm, label) {
    if (!this.showPreview || !this.previewCtx || !this.previewCanvas) return;
    const { width: w, height: h } = this.previewCanvas;
    const ctx = this.previewCtx;
    const vw = this.video.videoWidth || w;
    const vh = this.video.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale, dh = vh * scale;
    const ox = (w - dw) * 0.5, oy = (h - dh) * 0.5;
    ctx.save(); ctx.clearRect(0, 0, w, h); ctx.translate(w, 0); ctx.scale(-1, 1);
    ctx.drawImage(this.video, ox, oy, dw, dh);
    if (lm) {
      ctx.strokeStyle = 'rgba(242,200,107,.85)'; ctx.lineWidth = 2;
      for (const [a, b] of CONNS) { ctx.beginPath(); ctx.moveTo(ox + lm[a].x * dw, oy + lm[a].y * dh); ctx.lineTo(ox + lm[b].x * dw, oy + lm[b].y * dh); ctx.stroke(); }
      for (let i = 0; i < lm.length; i++) {
        ctx.fillStyle = i === 4 || i === 8 ? '#ffdf88' : '#fff';
        ctx.beginPath(); ctx.arc(ox + lm[i].x * dw, oy + lm[i].y * dh, i === 4 || i === 8 ? 4 : 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    const g = GESTURES[label];
    if (g?.name && label !== 'NONE') {
      ctx.save(); ctx.fillStyle = 'rgba(6,11,22,.72)'; ctx.fillRect(6, h - 24, w - 12, 18);
      ctx.fillStyle = '#f6da93'; ctx.font = '11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`${g.icon} ${g.name}`, w * 0.5, h - 15);
      ctx.restore();
    }
  }

  process() {
    if (!this.recognizer || this.video.readyState < 2 || !this.video.videoWidth || document.hidden) return;
    let ts = performance.now();
    if (ts - this.lastInferTs < this.inferInterval) return; // Throttle MediaPipe inference (20 Hz desktop / ~13 Hz mobile)
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = this.lastInferTs = ts;

    let result;
    try { result = this.recognizer.recognizeForVideo(this.video, ts); } catch { return; }
    const lm = result.landmarks?.[0];
    let mx = 0.5, my = 0.5, isMovingFast = false;

    if (lm) {
      const ids = [0, 5, 9, 13, 17];
      mx = 1 - ids.reduce((s, i) => s + lm[i].x, 0) / 5;
      my = ids.reduce((s, i) => s + lm[i].y, 0) / 5;
      this.swipeHistory.push({ x: mx, t: ts });
      while (this.swipeHistory.length && ts - this.swipeHistory[0].t > 320) this.swipeHistory.shift();
      for (let i = this.swipeHistory.length - 1; i >= 0; i--) {
        if (ts - this.swipeHistory[i].t <= 150 && Math.abs(mx - this.swipeHistory[i].x) > 0.12) { isMovingFast = true; break; }
      }
      if (ts - this.lastSwipeTs > 650 && this.swipeHistory.length >= 4) {
        const dx = mx - this.swipeHistory[0].x;
        if (Math.abs(dx) > 0.2) {
          this.onSwipe?.(dx < 0 ? 'left' : 'right');
          this.lastSwipeTs = ts; this.suppressStateUntil = ts + 450; this.swipeHistory.length = 0;
        }
      }
    } else {
      this.swipeHistory.length = 0;
    }

    const raw = classify(result, this.smoother.stable);
    const { fired, stable, dominant } = this.smoother.push(raw, ts, { isMovingFast, suppressState: ts < this.suppressStateUntil });
    if (fired) this.onGesture(fired);
    this.onCandidate(dominant, stable);
    this.drawPreview(lm, dominant !== 'NONE' ? dominant : stable);
    this.onHand(lm ? { present: true, x: mx, y: my, stable } : { present: false, stable });
  }
}

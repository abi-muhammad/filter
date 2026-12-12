import { VisionManager } from './vision/visionManager.js';
import { GestureRecognizer, GESTURE_LABELS } from './vision/gestureRecognizer.js';
import { ReactionEngine } from './effects/reactionEngine.js';

const video = document.getElementById('webcam');
const canvas = document.getElementById('stage-canvas');
const ctx = canvas.getContext('2d');
const stageFrame = document.getElementById('stage-frame');

const aiStatusPill = document.getElementById('ai-status-pill');
const btnAspect = document.getElementById('btn-aspect');
const btnMirror = document.getElementById('btn-mirror');
const btnDepth = document.getElementById('btn-depth');
const btnSkeleton = document.getElementById('btn-skeleton');
const btnGuide = document.getElementById('btn-guide');

const gestureHud = document.getElementById('gesture-hud');
const gestureHudLabel = document.getElementById('gesture-hud-label');
const gestureProgressFill = document.getElementById('gesture-progress-fill');
const activeToast = document.getElementById('active-toast');
const shutterFlash = document.getElementById('shutter-flash');

const welcomeOverlay = document.getElementById('welcome-overlay');
const cameraErrorEl = document.getElementById('camera-error');
const btnStartCam = document.getElementById('btn-start-cam');
const btnStartDemo = document.getElementById('btn-start-demo');

const reactionStrip = document.getElementById('reaction-strip');
const btnModeToggle = document.getElementById('btn-mode-toggle');
const btnSnapshot = document.getElementById('btn-snapshot');
const btnRecord = document.getElementById('btn-record');
const btnRecordLabel = document.getElementById('btn-record-label');
const btnSwitchCam = document.getElementById('btn-switch-cam');
const recBadge = document.getElementById('rec-badge');
const recTimerEl = document.getElementById('rec-timer');

const guideModal = document.getElementById('guide-modal');
const btnCloseGuide = document.getElementById('btn-close-guide');

const visionManager = new VisionManager();
const gestureRecognizer = new GestureRecognizer();
const reactionEngine = new ReactionEngine();
const maskCanvas = document.createElement('canvas');

const state = {
  aspect: '9:16', // '9:16' | '16:9'
  mirrored: true,
  depthMaskEnabled: true,
  showSkeleton: false,
  hasCamera: false,
  demoMode: false,
  facingMode: 'user',
  stream: null,
  lastFrameTime: performance.now(),
  lastVisionTime: 0,
  lastSegTime: 0,
  screenHands: [],
  hasMask: false,
  toastTimer: null,
  mediaRecorder: null,
  recordedChunks: [],
  recStartTime: 0,
  recInterval: null,
};

function setStatusPill(text, modeClass) {
  aiStatusPill.textContent = text;
  aiStatusPill.className = `status-pill ${modeClass}`;
}

function showToast(text) {
  activeToast.textContent = text;
  activeToast.classList.remove('hidden');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    activeToast.classList.add('hidden');
  }, 2400);
}

function syncCanvasResolution() {
  if (state.aspect === '9:16') {
    canvas.width = 720;
    canvas.height = 1280;
  } else {
    canvas.width = 1280;
    canvas.height = 720;
  }
}

function triggerReaction(type, anchor = { x: 0.5, y: 0.5 }) {
  reactionEngine.trigger(type, anchor);
  const label = GESTURE_LABELS[type] || type;
  showToast(label);

  const pill = reactionStrip.querySelector(`[data-effect="${type}"]`);
  if (pill) {
    pill.classList.add('triggered');
    setTimeout(() => pill.classList.remove('triggered'), 240);
  }
}

async function refreshCameraSwitcher() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoInputs = devices.filter((d) => d.kind === 'videoinput');
    if (videoInputs.length > 1) {
      btnSwitchCam.classList.remove('hidden');
    } else {
      btnSwitchCam.classList.add('hidden');
    }
  } catch {
    btnSwitchCam.classList.add('hidden');
  }
}

function stopCameraStream() {
  if (state.stream) {
    for (const track of state.stream.getTracks()) {
      track.stop();
    }
    state.stream = null;
  }
  video.srcObject = null;
  state.hasCamera = false;
}

async function startCamera() {
  cameraErrorEl.classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraErrorEl.textContent =
      'Browser ini tidak mendukung akses kamera. Gunakan Chrome/Edge terbaru atau coba Mode Demo.';
    cameraErrorEl.classList.remove('hidden');
    return;
  }

  stopCameraStream();
  setStatusPill('Membuka kamera...', 'status-loading');

  try {
    const constraints = {
      audio: false,
      video: {
        facingMode: state.facingMode,
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    state.stream = stream;
    video.srcObject = stream;
    await video.play();

    state.hasCamera = true;
    state.demoMode = false;
    welcomeOverlay.classList.add('hidden');
    btnModeToggle.textContent = 'Mode Demo';
    refreshCameraSwitcher();

    if (!visionManager.ready) {
      setStatusPill('Memuat AI...', 'status-loading');
      try {
        await visionManager.init((msg) => setStatusPill(msg, 'status-loading'));
        setStatusPill('AI Aktif', 'status-ready');
      } catch (err) {
        console.error(err);
        setStatusPill('AI Gagal (Klik Efek)', 'status-loading');
        showToast('Model AI gagal dimuat — klik efek di bawah untuk mencoba');
      }
    } else {
      setStatusPill('AI Aktif', 'status-ready');
    }
  } catch (err) {
    console.warn('Camera error:', err);
    setStatusPill('Kamera Terkendala', 'status-idle');
    let msg = 'Tidak dapat mengakses kamera.';
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      msg =
        'Izin kamera ditolak. Izinkan akses kamera di ikon gembok browser, atau klik "Coba Mode Demo".';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      msg =
        'Kamera tidak ditemukan pada perangkat ini. Kamu tetap bisa mencoba semua efek lewat "Coba Mode Demo".';
    } else if (err.name === 'NotReadableError') {
      msg = 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi lain atau gunakan Mode Demo.';
    }
    cameraErrorEl.textContent = msg;
    cameraErrorEl.classList.remove('hidden');
  }
}

function enterDemoMode() {
  stopCameraStream();
  state.demoMode = true;
  state.hasCamera = false;
  state.screenHands = [];
  welcomeOverlay.classList.add('hidden');
  gestureHud.classList.add('hidden');
  btnModeToggle.textContent = 'Aktifkan Kamera';
  setStatusPill('Mode Demo', 'status-demo');
  showToast('Mode Demo aktif — klik efek di bawah!');
}

function takeSnapshot() {
  shutterFlash.classList.add('flash');
  requestAnimationFrame(() => {
    setTimeout(() => shutterFlash.classList.remove('flash'), 40);
  });

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.href = dataUrl;
  a.download = `iphone-reaction-${stamp}.png`;
  a.click();
  showToast('Foto tersimpan (PNG)');
}

function getSupportedRecorderMime() {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function toggleRecording() {
  if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
    state.mediaRecorder.stop();
    return;
  }

  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    showToast('Browser tidak mendukung perekaman video canvas');
    return;
  }

  const stream = canvas.captureStream(30);
  const mimeType = getSupportedRecorderMime();
  state.recordedChunks = [];

  try {
    state.mediaRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);
  } catch {
    state.mediaRecorder = new MediaRecorder(stream);
  }

  state.mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      state.recordedChunks.push(e.data);
    }
  };

  state.mediaRecorder.onstop = () => {
    clearInterval(state.recInterval);
    state.recInterval = null;
    recBadge.classList.add('hidden');
    btnRecord.classList.remove('recording');
    btnRecordLabel.textContent = 'Rekam';

    const usedMime = state.mediaRecorder?.mimeType || 'video/webm';
    const ext = usedMime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(state.recordedChunks, { type: usedMime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `iphone-reaction-${stamp}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast(`Video tersimpan (.${ext})`);
  };

  state.mediaRecorder.start(250);
  state.recStartTime = Date.now();
  recTimerEl.textContent = '00:00';
  recBadge.classList.remove('hidden');
  btnRecord.classList.add('recording');
  btnRecordLabel.textContent = 'Stop';

  state.recInterval = setInterval(() => {
    const sec = Math.floor((Date.now() - state.recStartTime) / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    recTimerEl.textContent = `${mm}:${ss}`;
  }, 500);
}

// Event Bindings
btnStartCam.addEventListener('click', startCamera);
btnStartDemo.addEventListener('click', enterDemoMode);

btnModeToggle.addEventListener('click', () => {
  if (state.hasCamera) {
    enterDemoMode();
  } else {
    startCamera();
  }
});

btnAspect.addEventListener('click', () => {
  state.aspect = state.aspect === '9:16' ? '16:9' : '9:16';
  btnAspect.textContent = state.aspect;
  stageFrame.classList.toggle('ratio-9-16', state.aspect === '9:16');
  stageFrame.classList.toggle('ratio-16-9', state.aspect === '16:9');
  syncCanvasResolution();
});

btnMirror.addEventListener('click', () => {
  state.mirrored = !state.mirrored;
  btnMirror.classList.toggle('active', state.mirrored);
});

btnDepth.addEventListener('click', () => {
  state.depthMaskEnabled = !state.depthMaskEnabled;
  btnDepth.classList.toggle('active', state.depthMaskEnabled);
});

btnSkeleton.addEventListener('click', () => {
  state.showSkeleton = !state.showSkeleton;
  btnSkeleton.classList.toggle('active', state.showSkeleton);
});

btnGuide.addEventListener('click', () => guideModal.classList.remove('hidden'));
btnCloseGuide.addEventListener('click', () => guideModal.classList.add('hidden'));
guideModal.addEventListener('click', (e) => {
  if (e.target === guideModal) guideModal.classList.add('hidden');
});

btnSnapshot.addEventListener('click', takeSnapshot);
btnRecord.addEventListener('click', toggleRecording);

btnSwitchCam.addEventListener('click', () => {
  state.facingMode = state.facingMode === 'user' ? 'environment' : 'user';
  state.mirrored = state.facingMode === 'user';
  btnMirror.classList.toggle('active', state.mirrored);
  startCamera();
});

reactionStrip.addEventListener('click', (e) => {
  const btn = e.target.closest('.reaction-pill');
  if (!btn) return;
  const effect = btn.dataset.effect;
  if (!effect) return;
  const anchor = effect === 'lasers' ? { x: 0.5, y: 0.54 } : { x: 0.5, y: 0.55 };
  triggerReaction(effect, anchor);
});

// Main 60fps Loop
function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - state.lastFrameTime) / 1000));
  state.lastFrameTime = now;

  // Run hand gesture detection at ~25fps when camera + AI ready
  if (state.hasCamera && visionManager.ready && now - state.lastVisionTime >= 38) {
    state.lastVisionTime = now;
    const handRes = visionManager.detectHands(video, now);
    const rawHands = handRes?.landmarks || [];
    const gState = gestureRecognizer.update(rawHands, now, state.mirrored);
    state.screenHands = gState.screenHands;

    if (gState.candidate && gState.progress > 0 && !gState.triggered) {
      gestureHud.classList.remove('hidden');
      gestureHudLabel.textContent = GESTURE_LABELS[gState.candidate] || gState.candidate;
      gestureProgressFill.style.width = `${Math.round(gState.progress * 100)}%`;
    } else {
      gestureHud.classList.add('hidden');
      gestureProgressFill.style.width = '0%';
    }

    if (gState.triggered) {
      triggerReaction(gState.triggered.type, gState.triggered.anchor);
    }
  }

  // Run person segmentation only when needed for background effects
  if (
    state.hasCamera &&
    state.depthMaskEnabled &&
    visionManager.segmenterReady &&
    reactionEngine.hasBackgroundEffects() &&
    now - state.lastSegTime >= 45
  ) {
    state.lastSegTime = now;
    state.hasMask = visionManager.segmentPerson(video, now, maskCanvas);
  } else if (!reactionEngine.hasBackgroundEffects()) {
    state.hasMask = false;
  }

  reactionEngine.update(dt);
  reactionEngine.render(ctx, canvas.width, canvas.height, {
    video,
    hasCamera: state.hasCamera,
    mirrored: state.mirrored,
    maskCanvas: state.hasMask ? maskCanvas : null,
    depthMaskEnabled: state.depthMaskEnabled,
    showSkeleton: state.showSkeleton,
    screenHands: state.screenHands,
  });

  requestAnimationFrame(tick);
}

syncCanvasResolution();
requestAnimationFrame(tick);

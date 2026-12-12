import {
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
} from '@mediapipe/tasks-vision';

const LOCAL_WASM = '/wasm';
const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';

const LOCAL_HAND_MODEL = '/models/hand_landmarker.task';
const CDN_HAND_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const LOCAL_SEGMENT_MODEL = '/models/selfie_segmenter.tflite';
const CDN_SEGMENT_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

async function createWithFallback(factoryFn, localPath, cdnPath) {
  for (const modelPath of [localPath, cdnPath]) {
    for (const delegate of ['GPU', 'CPU']) {
      try {
        return await factoryFn(modelPath, delegate);
      } catch (err) {
        console.warn(`Init failed (${modelPath}, ${delegate}):`, err?.message || err);
      }
    }
  }
  throw new Error(`Gagal memuat model AI dari ${localPath} maupun CDN.`);
}

export class VisionManager {
  constructor() {
    this.handLandmarker = null;
    this.imageSegmenter = null;
    this.ready = false;
    this.segmenterReady = false;
    this.lastHandTimestamp = -1;
    this.lastSegTimestamp = -1;
    this.maskImgData = null;
  }

  async init(onStatus) {
    if (this.ready) return;

    onStatus?.('Memuat runtime AI...');
    let vision;
    try {
      vision = await FilesetResolver.forVisionTasks(LOCAL_WASM);
    } catch {
      vision = await FilesetResolver.forVisionTasks(CDN_WASM);
    }

    onStatus?.('Memuat deteksi gestur tangan...');
    this.handLandmarker = await createWithFallback(
      (modelAssetPath, delegate) =>
        HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.5,
        }),
      LOCAL_HAND_MODEL,
      CDN_HAND_MODEL
    );
    this.ready = true;

    onStatus?.('Memuat segmentasi badan...');
    try {
      this.imageSegmenter = await createWithFallback(
        (modelAssetPath, delegate) =>
          ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath, delegate },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          }),
        LOCAL_SEGMENT_MODEL,
        CDN_SEGMENT_MODEL
      );
      this.segmenterReady = true;
    } catch (err) {
      console.warn('ImageSegmenter tidak tersedia, depth mask dinonaktifkan:', err);
      this.segmenterReady = false;
    }

    onStatus?.('AI Siap');
  }

  detectHands(video, timestampMs) {
    if (!this.ready || !this.handLandmarker || video.readyState < 2) {
      return null;
    }
    const ts = Math.max(timestampMs, this.lastHandTimestamp + 1);
    this.lastHandTimestamp = ts;
    try {
      return this.handLandmarker.detectForVideo(video, ts);
    } catch (err) {
      console.warn('Hand detection error:', err);
      return null;
    }
  }

  segmentPerson(video, timestampMs, maskCanvas) {
    if (
      !this.segmenterReady ||
      !this.imageSegmenter ||
      !maskCanvas ||
      video.readyState < 2
    ) {
      return false;
    }
    const ts = Math.max(timestampMs, this.lastSegTimestamp + 1);
    this.lastSegTimestamp = ts;

    let result = null;
    try {
      result = this.imageSegmenter.segmentForVideo(video, ts);
      const masks = result?.confidenceMasks;
      if (!masks || masks.length === 0) return false;

      const personMask = masks.length >= 2 ? masks[1] : masks[0];
      const w = personMask.width;
      const h = personMask.height;
      const data = personMask.getAsFloat32Array();

      if (maskCanvas.width !== w || maskCanvas.height !== h) {
        maskCanvas.width = w;
        maskCanvas.height = h;
        this.maskImgData = null;
      }

      const ctx = maskCanvas.getContext('2d', { willReadFrequently: true });
      if (!this.maskImgData || this.maskImgData.width !== w || this.maskImgData.height !== h) {
        this.maskImgData = ctx.createImageData(w, h);
      }

      const pixels = this.maskImgData.data;
      const len = data.length;
      for (let i = 0; i < len; i++) {
        const alpha = Math.round(smoothstep(0.35, 0.72, data[i]) * 255);
        const p = i * 4;
        pixels[p] = 255;
        pixels[p + 1] = 255;
        pixels[p + 2] = 255;
        pixels[p + 3] = alpha;
      }

      ctx.putImageData(this.maskImgData, 0, 0);
      return true;
    } catch (err) {
      console.warn('Segmentation error:', err);
      return false;
    } finally {
      if (result && typeof result.close === 'function') {
        result.close();
      }
    }
  }

  dispose() {
    this.handLandmarker?.close?.();
    this.imageSegmenter?.close?.();
    this.handLandmarker = null;
    this.imageSegmenter = null;
    this.ready = false;
    this.segmenterReady = false;
  }
}

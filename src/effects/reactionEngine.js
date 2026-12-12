import { RainEffect } from './rainEffect.js';
import { HeartsEffect } from './heartsEffect.js';
import { LaserEffect } from './laserEffect.js';
import { FireworksEffect } from './fireworksEffect.js';
import { BalloonsEffect } from './balloonsEffect.js';
import { ConfettiEffect } from './confettiEffect.js';
import { BubbleEffect } from './bubbleEffect.js';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function drawCoverImage(ctx, source, destW, destH, mirrored) {
  const srcW = source.videoWidth || source.width;
  const srcH = source.videoHeight || source.height;
  if (!srcW || !srcH) return;

  const srcAspect = srcW / srcH;
  const destAspect = destW / destH;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (srcAspect > destAspect) {
    sw = srcH * destAspect;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / destAspect;
    sy = (srcH - sh) * 0.5;
  }

  ctx.save();
  if (mirrored) {
    ctx.translate(destW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, destW, destH);
  ctx.restore();
}

export class ReactionEngine {
  constructor() {
    this.activeEffects = [];
    this.personLayerCanvas = document.createElement('canvas');
    this.maskScratchCanvas = document.createElement('canvas');
    this.demoTime = 0;
  }

  trigger(type, anchor = { x: 0.5, y: 0.5 }) {
    let effect = null;
    switch (type) {
      case 'rain':
        effect = new RainEffect();
        break;
      case 'hearts':
        effect = new HeartsEffect(anchor);
        break;
      case 'lasers':
        effect = new LaserEffect(anchor || { x: 0.5, y: 0.54 });
        break;
      case 'fireworks':
        effect = new FireworksEffect();
        break;
      case 'balloons':
        effect = new BalloonsEffect();
        break;
      case 'confetti':
        effect = new ConfettiEffect();
        break;
      case 'thumbs_up':
        effect = new BubbleEffect('thumbs_up', anchor);
        break;
      case 'thumbs_down':
        effect = new BubbleEffect('thumbs_down', anchor);
        break;
      default:
        break;
    }

    if (effect) {
      this.activeEffects.push(effect);
      if (this.activeEffects.length > 6) {
        this.activeEffects.shift();
      }
    }
  }

  clearEffects() {
    this.activeEffects = [];
  }

  update(dt) {
    this.demoTime += dt;
    for (const fx of this.activeEffects) {
      fx.update(dt);
    }
    this.activeEffects = this.activeEffects.filter((fx) => !fx.isDone);
  }

  hasBackgroundEffects() {
    return this.activeEffects.some((fx) => typeof fx.drawBackground === 'function');
  }

  #drawDemoScene(ctx, w, h, hasMask = false) {
    // Rich studio backdrop for Demo Mode
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#161b2e');
    bg.addColorStop(0.55, '#1d1633');
    bg.addColorStop(1, '#101420');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pulse = 0.5 + 0.5 * Math.sin(this.demoTime * 1.1);
    const glow = ctx.createRadialGradient(
      w * 0.5,
      h * 0.42,
      w * 0.05,
      w * 0.5,
      h * 0.42,
      Math.max(w, h) * 0.65
    );
    glow.addColorStop(0, `rgba(90, 130, 255, ${(0.16 + pulse * 0.06).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    if (!hasMask) {
      // Subtle studio silhouette hint in background
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      const headR = Math.min(w, h) * 0.11;
      const cx = w * 0.5;
      const headY = h * 0.38;
      ctx.beginPath();
      ctx.arc(cx, headY, headR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(cx, headY + headR * 2.55, headR * 2.1, headR * 1.75, 0, Math.PI, 0, false);
      ctx.lineTo(cx + headR * 2.1, h);
      ctx.lineTo(cx - headR * 2.1, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  #drawHandSkeleton(ctx, screenHands, w, h) {
    if (!screenHands || screenHands.length === 0) return;

    ctx.save();
    for (const hand of screenHands) {
      ctx.strokeStyle = 'rgba(100, 225, 255, 0.78)';
      ctx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = hand[a];
        const pb = hand[b];
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }

      for (let i = 0; i < hand.length; i++) {
        const p = hand[i];
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.fillStyle = isTip ? '#ff4f8b' : '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, isTip ? 4.5 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  render(ctx, w, h, options) {
    const {
      video,
      hasCamera,
      mirrored = true,
      maskCanvas = null,
      depthMaskEnabled = true,
      showSkeleton = false,
      screenHands = [],
    } = options;

    // 1. Base video or Demo backdrop
    if (hasCamera && video && video.readyState >= 2) {
      drawCoverImage(ctx, video, w, h, mirrored);
    } else {
      this.#drawDemoScene(ctx, w, h);
    }

    // 2. Combined atmosphere tint from active effects
    for (const fx of this.activeEffects) {
      if (typeof fx.getAtmosphereTint === 'function') {
        const tint = fx.getAtmosphereTint();
        if (tint) {
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, w, h);
        }
      }
    }

    // 3. Background-layer effects (drawn behind segmented person)
    for (const fx of this.activeEffects) {
      if (typeof fx.drawBackground === 'function') {
        fx.drawBackground(ctx, w, h);
      }
    }

    // 4. Segmented foreground person cutout (when depth mask is enabled & available)
    if (
      hasCamera &&
      video &&
      video.readyState >= 2 &&
      depthMaskEnabled &&
      maskCanvas &&
      maskCanvas.width > 0 &&
      this.hasBackgroundEffects()
    ) {
      if (this.personLayerCanvas.width !== w || this.personLayerCanvas.height !== h) {
        this.personLayerCanvas.width = w;
        this.personLayerCanvas.height = h;
      }
      const pCtx = this.personLayerCanvas.getContext('2d');
      pCtx.clearRect(0, 0, w, h);
      pCtx.globalCompositeOperation = 'source-over';
      drawCoverImage(pCtx, video, w, h, mirrored);

      pCtx.globalCompositeOperation = 'destination-in';
      pCtx.save();
      if ('filter' in pCtx) {
        pCtx.filter = 'blur(2px)';
      }
      drawCoverImage(pCtx, maskCanvas, w, h, mirrored);
      pCtx.restore();
      pCtx.globalCompositeOperation = 'source-over';

      ctx.drawImage(this.personLayerCanvas, 0, 0);
    }

    // 5. Foreground-layer effects
    for (const fx of this.activeEffects) {
      if (typeof fx.drawForeground === 'function') {
        fx.drawForeground(ctx, w, h);
      }
    }

    // 6. Optional hand-landmark skeleton debug overlay
    if (showSkeleton && screenHands.length > 0) {
      this.#drawHandSkeleton(ctx, screenHands, w, h);
    }
  }
}

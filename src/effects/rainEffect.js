function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export class RainEffect {
  constructor() {
    this.elapsed = 0;
    this.duration = 5.65;
    this.fadeIn = 0.65;
    this.fadeOut = 1.2;

    this.puffs = this.#createCloudPuffs();
    this.drops = this.#createDrops();
  }

  #createCloudPuffs() {
    const puffs = [];
    const count = 22;
    for (let i = 0; i < count; i++) {
      const t = (i / (count - 1)) * 2 - 1; // -1..1
      const arch = Math.cos(t * Math.PI * 0.45);
      puffs.push({
        nx: t * 0.36 + (Math.random() - 0.5) * 0.05,
        ny: -arch * 0.055 + (Math.random() - 0.5) * 0.032,
        nr: 0.11 + arch * 0.075 + Math.random() * 0.035,
        shade: 0.72 + arch * 0.25 + (Math.random() - 0.5) * 0.08,
        phase: Math.random() * Math.PI * 2,
        driftSpeed: 0.7 + Math.random() * 0.6,
      });
    }
    return puffs;
  }

  #createDrops() {
    const drops = [];
    for (let i = 0; i < 165; i++) {
      const depth = 0.45 + Math.random() * 0.55;
      drops.push({
        nx: 0.12 + Math.random() * 0.76,
        ny: Math.random(),
        speed: (0.85 + Math.random() * 0.55) * depth,
        length: (0.045 + Math.random() * 0.055) * depth,
        width: 0.8 + depth * 1.4,
        alpha: 0.18 + depth * 0.34,
        tilt: -0.025 + (Math.random() - 0.5) * 0.012,
      });
    }
    return drops;
  }

  get envelope() {
    if (this.elapsed < this.fadeIn) {
      return easeOutCubic(clamp01(this.elapsed / this.fadeIn));
    }
    const rem = this.duration - this.elapsed;
    if (rem < this.fadeOut) {
      return clamp01(rem / this.fadeOut);
    }
    return 1;
  }

  get isDone() {
    return this.elapsed >= this.duration;
  }

  update(dt) {
    this.elapsed += dt;
    for (const d of this.drops) {
      d.ny += d.speed * dt * 1.25;
      d.nx += d.tilt * d.speed * dt;
      if (d.ny > 1.08) {
        d.ny = 0.08 + Math.random() * 0.06;
        d.nx = 0.13 + Math.random() * 0.74;
      }
    }
  }

  getAtmosphereTint() {
    const env = this.envelope;
    if (env <= 0) return null;
    return `rgba(16, 24, 38, ${(0.28 * env).toFixed(3)})`;
  }

  drawForeground(ctx, w, h) {
    const env = this.envelope;
    if (env <= 0) return;

    const minDim = Math.min(w, h);
    const cloudCenterX = w * 0.5;
    const cloudCenterY = h * 0.11;
    const scale = 0.86 + 0.14 * env;

    // 1. Rain streaks falling out of the cloud belly
    ctx.save();
    ctx.lineCap = 'round';
    for (const d of this.drops) {
      const x1 = d.nx * w;
      const y1 = d.ny * h;
      const len = d.length * h;
      const x2 = x1 + d.tilt * len * 1.2;
      const y2 = y1 + len;

      // Fade streaks gently right as they leave the cloud
      const topFade = clamp01((d.ny - 0.08) / 0.07);
      const alpha = d.alpha * env * topFade;
      if (alpha <= 0.01) continue;

      ctx.strokeStyle = `rgba(218, 232, 248, ${alpha.toFixed(3)})`;
      ctx.lineWidth = d.width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Volumetric storm cloud at top-center
    ctx.save();
    ctx.globalAlpha = env * 0.96;

    // Soft under-shadow belly
    const bellyGrad = ctx.createRadialGradient(
      cloudCenterX,
      cloudCenterY + minDim * 0.04,
      minDim * 0.05,
      cloudCenterX,
      cloudCenterY + minDim * 0.04,
      w * 0.44 * scale
    );
    bellyGrad.addColorStop(0, 'rgba(130, 140, 155, 0.55)');
    bellyGrad.addColorStop(0.65, 'rgba(95, 105, 122, 0.25)');
    bellyGrad.addColorStop(1, 'rgba(80, 90, 108, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(
      cloudCenterX,
      cloudCenterY + minDim * 0.05,
      w * 0.44 * scale,
      minDim * 0.14 * scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Individual soft shaded puffs
    for (const p of this.puffs) {
      const swayX = Math.sin(this.elapsed * p.driftSpeed + p.phase) * w * 0.008;
      const swayY = Math.cos(this.elapsed * p.driftSpeed * 0.8 + p.phase) * h * 0.004;
      const px = cloudCenterX + p.nx * w * scale + swayX;
      const py = cloudCenterY + p.ny * h * scale + swayY;
      const r = p.nr * minDim * scale;

      const light = Math.round(235 * p.shade);
      const mid = Math.round(188 * p.shade);
      const dark = Math.round(135 * p.shade);

      const grad = ctx.createRadialGradient(
        px - r * 0.18,
        py - r * 0.35,
        r * 0.08,
        px,
        py + r * 0.1,
        r
      );
      grad.addColorStop(0, `rgba(${light}, ${light + 4}, ${Math.min(255, light + 10)}, 0.92)`);
      grad.addColorStop(0.55, `rgba(${mid}, ${mid + 5}, ${mid + 12}, 0.72)`);
      grad.addColorStop(1, `rgba(${dark}, ${dark + 6}, ${dark + 14}, 0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

const BALLOON_PALETTES = [
  { light: '#ff8ea3', mid: '#ff2d55', dark: '#a60d2f' }, // iOS Red
  { light: '#7ad7ff', mid: '#0a84ff', dark: '#0047a3' }, // iOS Blue
  { light: '#ffe270', mid: '#ffcc00', dark: '#b58600' }, // iOS Gold
  { light: '#8bf5a7', mid: '#30d158', dark: '#147a2f' }, // iOS Green
  { light: '#d7a8ff', mid: '#bf5af2', dark: '#6d1ba1' }, // iOS Purple
  { light: '#ffb673', mid: '#ff9f0a', dark: '#b25900' }, // iOS Orange
];

export class BalloonsEffect {
  constructor() {
    this.elapsed = 0;
    this.maxDuration = 5.4;
    this.balloons = this.#createBalloons();
  }

  #createBalloons() {
    const list = [];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const palette = BALLOON_PALETTES[i % BALLOON_PALETTES.length];
      list.push({
        palette,
        layer: i % 3 === 0 ? 'back' : 'front',
        delay: (i / count) * 1.15 + Math.random() * 0.2,
        life: 3.4 + Math.random() * 0.85,
        nx: 0.09 + Math.random() * 0.82,
        vy: -(0.34 + Math.random() * 0.12),
        swayAmp: 0.02 + Math.random() * 0.03,
        swayFreq: 1.5 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        scale: 0.72 + Math.random() * 0.45,
        tiltAmp: 0.08 + Math.random() * 0.08,
      });
    }
    return list;
  }

  get isDone() {
    return this.elapsed >= this.maxDuration;
  }

  update(dt) {
    this.elapsed += dt;
  }

  #drawBalloon(ctx, b, w, h) {
    const t = this.elapsed - b.delay;
    if (t < 0 || t > b.life) return;

    const u = t / b.life;
    const fadeIn = clamp01(t / 0.25);
    const fadeOut = u > 0.82 ? clamp01((1 - u) / 0.18) : 1;
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0.01) return;

    const minDim = Math.min(w, h);
    const rx = minDim * 0.072 * b.scale;
    const ry = rx * 1.22;

    const cx =
      (b.nx + Math.sin(t * b.swayFreq + b.phase) * b.swayAmp) * w;
    const cy = (1.14 + b.vy * t) * h;
    const tilt = Math.cos(t * b.swayFreq + b.phase) * b.tiltAmp;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // Swaying string
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, ry + 4);
    const stringLen = ry * 1.95;
    const sway = Math.sin(t * 4 + b.phase) * rx * 0.32;
    ctx.bezierCurveTo(
      sway,
      ry + stringLen * 0.35,
      -sway,
      ry + stringLen * 0.7,
      sway * 0.5,
      ry + stringLen
    );
    ctx.stroke();

    // Knot
    ctx.fillStyle = b.palette.dark;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.12, ry + 5);
    ctx.lineTo(rx * 0.12, ry + 5);
    ctx.lineTo(0, ry - 2);
    ctx.closePath();
    ctx.fill();

    // Balloon body with 3D radial shading
    const grad = ctx.createRadialGradient(
      -rx * 0.34,
      -ry * 0.36,
      rx * 0.08,
      rx * 0.1,
      ry * 0.1,
      ry * 1.15
    );
    grad.addColorStop(0, b.palette.light);
    grad.addColorStop(0.38, b.palette.mid);
    grad.addColorStop(1, b.palette.dark);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glossy highlight arc
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.38, -ry * 0.36, rx * 0.18, ry * 0.28, -0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawBackground(ctx, w, h) {
    for (const b of this.balloons) {
      if (b.layer === 'back') this.#drawBalloon(ctx, b, w, h);
    }
  }

  drawForeground(ctx, w, h) {
    for (const b of this.balloons) {
      if (b.layer === 'front') this.#drawBalloon(ctx, b, w, h);
    }
  }
}

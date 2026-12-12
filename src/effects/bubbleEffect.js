function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function springOvershoot(t) {
  if (t >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export class BubbleEffect {
  constructor(kind = 'thumbs_up', anchor = { x: 0.5, y: 0.45 }) {
    this.kind = kind; // 'thumbs_up' | 'thumbs_down'
    this.elapsed = 0;
    this.duration = 2.9;
    this.anchor = {
      x: clamp01(anchor?.x ?? 0.5),
      y: Math.max(0.2, Math.min(0.72, anchor?.y ?? 0.45)),
    };
  }

  get isDone() {
    return this.elapsed >= this.duration;
  }

  update(dt) {
    this.elapsed += dt;
  }

  drawForeground(ctx, w, h) {
    const pop = clamp01(this.elapsed / 0.34);
    const scale = Math.max(0.05, springOvershoot(pop));
    const fadeOut =
      this.elapsed > this.duration - 0.55
        ? clamp01((this.duration - this.elapsed) / 0.55)
        : 1;
    if (fadeOut <= 0.01) return;

    const minDim = Math.min(w, h);
    const radius = minDim * 0.12;
    const floatY = -this.elapsed * h * 0.045;
    const swayX = Math.sin(this.elapsed * 2.5) * w * 0.012;
    const cx = this.anchor.x * w + swayX;
    const cy = this.anchor.y * h + floatY;

    const isUp = this.kind === 'thumbs_up';
    const topColor = isUp ? '#49b6ff' : '#7b87a8';
    const bottomColor = isUp ? '#0066ff' : '#3a4259';
    const glowColor = isUp ? 'rgba(10, 132, 255, 0.45)' : 'rgba(90, 102, 138, 0.4)';

    ctx.save();
    ctx.globalAlpha = fadeOut;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Accent trailing small bubbles
    const tailDir = cx > w * 0.5 ? -1 : 1;
    ctx.fillStyle = bottomColor;
    ctx.beginPath();
    ctx.arc(tailDir * radius * 0.85, radius * 1.05, radius * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(tailDir * radius * 1.15, radius * 1.38, radius * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Main circular glossy bubble
    ctx.save();
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 24;
    const grad = ctx.createLinearGradient(0, -radius, 0, radius);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle glass rim + top highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.45, radius * 0.62, radius * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp vector thumb icon inside bubble
    ctx.save();
    if (!isUp) {
      ctx.scale(1, -1);
    }
    const s = radius * 0.46;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0, 20, 60, 0.16)';
    ctx.lineWidth = 1.5;

    // Cuff
    ctx.beginPath();
    ctx.roundRect(-s * 0.95, -s * 0.1, s * 0.42, s * 0.88, s * 0.12);
    ctx.fill();

    // Fist + upright thumb silhouette
    ctx.beginPath();
    ctx.moveTo(-s * 0.42, -s * 0.08);
    ctx.lineTo(-s * 0.1, -s * 0.85);
    ctx.quadraticCurveTo(s * 0.05, -s * 1.05, s * 0.24, -s * 0.92);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.78, s * 0.22, -s * 0.32);
    ctx.lineTo(s * 0.78, -s * 0.32);
    ctx.quadraticCurveTo(s * 0.98, -s * 0.32, s * 0.95, -s * 0.08);
    ctx.lineTo(s * 0.84, s * 0.56);
    ctx.quadraticCurveTo(s * 0.78, s * 0.78, s * 0.52, s * 0.78);
    ctx.lineTo(-s * 0.42, s * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }
}

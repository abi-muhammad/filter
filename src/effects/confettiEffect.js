function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

const CONFETTI_COLORS = [
  '#ff2d55',
  '#ffcc00',
  '#30d158',
  '#0a84ff',
  '#bf5af2',
  '#ff9f0a',
  '#64d2ff',
  '#ffffff',
];

export class ConfettiEffect {
  constructor() {
    this.elapsed = 0;
    this.duration = 4.6;
    this.pieces = this.#createPieces();
  }

  #createPieces() {
    const list = [];
    const count = 155;
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const burstOriginX = i < 45 ? (fromLeft ? 0.15 : 0.85) : Math.random();
      const burstOriginY = i < 45 ? 0.12 : -0.05 - Math.random() * 0.18;
      list.push({
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        nx: burstOriginX,
        ny: burstOriginY,
        vx:
          i < 45
            ? (fromLeft ? 0.12 : -0.12) + (Math.random() - 0.5) * 0.28
            : (Math.random() - 0.5) * 0.16,
        vy: i < 45 ? 0.08 + Math.random() * 0.25 : 0.24 + Math.random() * 0.24,
        gravity: 0.14 + Math.random() * 0.08,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (Math.random() - 0.5) * 11,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4,
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        shape: i % 5 === 0 ? 'circle' : 'rect',
        swayFreq: 2.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return list;
  }

  get isDone() {
    return this.elapsed >= this.duration;
  }

  update(dt) {
    this.elapsed += dt;
    for (const p of this.pieces) {
      p.vx *= Math.pow(0.55, dt);
      p.vy += p.gravity * dt;
      p.vy = Math.min(p.vy, 0.52);
      p.nx += (p.vx + Math.sin(this.elapsed * p.swayFreq + p.phase) * 0.05) * dt;
      p.ny += p.vy * dt;
      p.spin += p.spinSpeed * dt;
      p.rot += p.rotSpeed * dt;
    }
  }

  drawForeground(ctx, w, h) {
    const fadeOut =
      this.elapsed > this.duration - 0.9
        ? clamp01((this.duration - this.elapsed) / 0.9)
        : 1;
    if (fadeOut <= 0.01) return;

    const scaleBase = Math.min(w, h) / 600;

    ctx.save();
    for (const p of this.pieces) {
      if (p.ny < -0.1 || p.ny > 1.08) continue;
      const flip = Math.cos(p.spin);
      ctx.save();
      ctx.globalAlpha = fadeOut * (0.7 + 0.3 * Math.abs(flip));
      ctx.translate(p.nx * w, p.ny * h);
      ctx.rotate(p.rot);
      ctx.scale(Math.max(0.18, Math.abs(flip)), 1);
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.w * 0.45 * scaleBase, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const rw = p.w * scaleBase;
        const rh = p.h * scaleBase;
        ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

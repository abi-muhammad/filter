function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const LASER_COLORS = [
  [255, 45, 149], // hot pink
  [255, 122, 24], // warm orange
  [255, 208, 47], // golden yellow
  [85, 255, 95], // electric green
  [0, 229, 255], // cyan
  [210, 65, 255], // magenta-violet
];

function getCyclingColor(t) {
  const scaled = (t * 0.85) % LASER_COLORS.length;
  const idx = Math.floor(scaled);
  const next = (idx + 1) % LASER_COLORS.length;
  const frac = scaled - idx;
  const c1 = LASER_COLORS[idx];
  const c2 = LASER_COLORS[next];
  return [
    Math.round(lerp(c1[0], c2[0], frac)),
    Math.round(lerp(c1[1], c2[1], frac)),
    Math.round(lerp(c1[2], c2[2], frac)),
  ];
}

export class LaserEffect {
  constructor(anchor = { x: 0.5, y: 0.54 }) {
    this.elapsed = 0;
    this.duration = 5.0;
    this.fadeIn = 0.4;
    this.fadeOut = 0.9;
    this.origin = {
      x: anchor?.x ?? 0.5,
      y: clamp01(anchor?.y ?? 0.54),
    };

    // 8 laser beams arranged in balanced sweeping pairs
    this.beams = [
      { baseAngle: -2.42, sweepAmp: 0.24, speed: 1.8, phase: 0.0, width: 1.0 },
      { baseAngle: -2.02, sweepAmp: 0.28, speed: 2.1, phase: 0.7, width: 1.15 },
      { baseAngle: -1.68, sweepAmp: 0.22, speed: 1.6, phase: 1.4, width: 0.95 },
      { baseAngle: -1.46, sweepAmp: 0.22, speed: 1.6, phase: 2.1, width: 0.95 },
      { baseAngle: -1.12, sweepAmp: 0.28, speed: 2.1, phase: 2.8, width: 1.15 },
      { baseAngle: -0.72, sweepAmp: 0.24, speed: 1.8, phase: 3.5, width: 1.0 },
      { baseAngle: -2.78, sweepAmp: 0.18, speed: 2.4, phase: 1.1, width: 0.85 },
      { baseAngle: -0.36, sweepAmp: 0.18, speed: 2.4, phase: 4.2, width: 0.85 },
    ];
  }

  get envelope() {
    if (this.elapsed < this.fadeIn) {
      return clamp01(this.elapsed / this.fadeIn);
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
  }

  getAtmosphereTint() {
    const env = this.envelope;
    if (env <= 0) return null;
    return `rgba(10, 6, 18, ${(0.52 * env).toFixed(3)})`;
  }

  drawBackground(ctx, w, h) {
    const env = this.envelope;
    if (env <= 0) return;

    const [r, g, b] = getCyclingColor(this.elapsed);
    const ox = this.origin.x * w;
    const oy = this.origin.y * h;
    const maxLen = Math.hypot(w, h) * 1.15;
    const minDim = Math.min(w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Ambient colored wash around stage
    const wash = ctx.createRadialGradient(ox, oy, minDim * 0.04, ox, oy, maxLen * 0.72);
    wash.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.42 * env).toFixed(3)})`);
    wash.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(0.18 * env).toFixed(3)})`);
    wash.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    // Sweeping volumetric laser beams
    for (const beam of this.beams) {
      const angle =
        beam.baseAngle + Math.sin(this.elapsed * beam.speed + beam.phase) * beam.sweepAmp;
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const ex = ox + dx * maxLen;
      const ey = oy + dy * maxLen;

      // Wide atmospheric cone
      const coneHalfAngle = 0.042 * beam.width;
      const cx1 = ox + Math.cos(angle - coneHalfAngle) * maxLen;
      const cy1 = oy + Math.sin(angle - coneHalfAngle) * maxLen;
      const cx2 = ox + Math.cos(angle + coneHalfAngle) * maxLen;
      const cy2 = oy + Math.sin(angle + coneHalfAngle) * maxLen;

      const coneGrad = ctx.createLinearGradient(ox, oy, ex, ey);
      coneGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.55 * env).toFixed(3)})`);
      coneGrad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(0.22 * env).toFixed(3)})`);
      coneGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(cx1, cy1);
      ctx.lineTo(cx2, cy2);
      ctx.closePath();
      ctx.fill();

      // Colored inner glow beam
      const innerGrad = ctx.createLinearGradient(ox, oy, ex, ey);
      innerGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.9 * env).toFixed(3)})`);
      innerGrad.addColorStop(0.7, `rgba(${r}, ${g}, ${b}, ${(0.45 * env).toFixed(3)})`);
      innerGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

      ctx.strokeStyle = innerGrad;
      ctx.lineWidth = minDim * 0.014 * beam.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Crisp white-hot core line
      const coreGrad = ctx.createLinearGradient(ox, oy, ex, ey);
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * env).toFixed(3)})`);
      coreGrad.addColorStop(0.55, `rgba(255, 245, 255, ${(0.55 * env).toFixed(3)})`);
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.strokeStyle = coreGrad;
      ctx.lineWidth = Math.max(1.5, minDim * 0.004 * beam.width);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Bright glowing light-core orb behind chest/neck
    const coreRadius = minDim * (0.14 + 0.02 * Math.sin(this.elapsed * 6));
    const orb = ctx.createRadialGradient(ox, oy, 0, ox, oy, coreRadius);
    orb.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * env).toFixed(3)})`);
    orb.addColorStop(0.28, `rgba(255, 225, 245, ${(0.85 * env).toFixed(3)})`);
    orb.addColorStop(0.62, `rgba(${r}, ${g}, ${b}, ${(0.5 * env).toFixed(3)})`);
    orb.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(ox, oy, coreRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawForeground(ctx, w, h) {
    const env = this.envelope;
    if (env <= 0) return;

    const [r, g, b] = getCyclingColor(this.elapsed);
    const ox = this.origin.x * w;
    const oy = this.origin.y * h;
    const maxDim = Math.max(w, h);

    // Soft atmospheric light spill wrapping over the person
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const spill = ctx.createRadialGradient(ox, oy, 0, ox, oy, maxDim * 0.7);
    spill.addColorStop(0, `rgba(255, 240, 250, ${(0.18 * env).toFixed(3)})`);
    spill.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(0.16 * env).toFixed(3)})`);
    spill.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = spill;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

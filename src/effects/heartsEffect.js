function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function createHeartSprite(palette) {
  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  const s = size * 0.32;

  const traceHeart = () => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.78);
    ctx.bezierCurveTo(
      cx - s * 1.35,
      cy + s * 0.05,
      cx - s * 1.15,
      cy - s * 0.95,
      cx,
      cy - s * 0.32
    );
    ctx.bezierCurveTo(
      cx + s * 1.15,
      cy - s * 0.95,
      cx + s * 1.35,
      cy + s * 0.05,
      cx,
      cy + s * 0.78
    );
    ctx.closePath();
  };

  // Outer luminous bloom
  ctx.save();
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 26;
  traceHeart();
  ctx.fillStyle = palette.glow;
  ctx.fill();
  ctx.restore();

  // Main 3D gradient fill
  traceHeart();
  const grad = ctx.createRadialGradient(
    cx - s * 0.32,
    cy - s * 0.36,
    s * 0.1,
    cx + s * 0.1,
    cy + s * 0.15,
    s * 1.3
  );
  grad.addColorStop(0, palette.highlight);
  grad.addColorStop(0.42, palette.mid);
  grad.addColorStop(1, palette.deep);
  ctx.fillStyle = grad;
  ctx.fill();

  // Glossy specular sheen on upper-left lobe
  ctx.save();
  traceHeart();
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.42, cy - s * 0.36, s * 0.32, s * 0.18, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return c;
}

const HEART_PALETTES = [
  {
    highlight: '#ff8ea3',
    mid: '#ff3358',
    deep: '#b80d35',
    glow: 'rgba(255, 45, 85, 0.72)',
  },
  {
    highlight: '#ff9e9e',
    mid: '#ff4b5c',
    deep: '#c4183c',
    glow: 'rgba(255, 70, 95, 0.68)',
  },
  {
    highlight: '#ff7eb6',
    mid: '#ff2965',
    deep: '#a80c41',
    glow: 'rgba(255, 41, 101, 0.7)',
  },
];

let cachedSprites = null;
function getHeartSprites() {
  if (!cachedSprites) {
    cachedSprites = HEART_PALETTES.map(createHeartSprite);
  }
  return cachedSprites;
}

export class HeartsEffect {
  constructor(anchor = { x: 0.5, y: 0.55 }) {
    this.elapsed = 0;
    this.anchor = anchor || { x: 0.5, y: 0.55 };
    this.sprites = getHeartSprites();
    this.particles = this.#createParticles();
    this.maxDuration = 4.4;
  }

  #createParticles() {
    const list = [];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const delay = (i / count) * 1.35 + Math.random() * 0.15;
      const spreadX = (Math.random() - 0.5) * 0.16;
      const spreadY = (Math.random() - 0.5) * 0.07;
      list.push({
        spriteIdx: i % this.sprites.length,
        delay,
        life: 2.3 + Math.random() * 0.9,
        nx: clamp01(this.anchor.x + spreadX),
        ny: clamp01(this.anchor.y + spreadY),
        vx: (Math.random() - 0.5) * 0.14,
        vy: -(0.22 + Math.random() * 0.2),
        swayAmp: 0.025 + Math.random() * 0.045,
        swayFreq: 2.2 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
        targetScale: 0.58 + Math.random() * 0.68,
        rot: (Math.random() - 0.5) * 0.35,
        rotAmp: (Math.random() - 0.5) * 0.28,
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

  drawForeground(ctx, w, h) {
    const baseSize = Math.min(w, h) * 0.18;

    for (const p of this.particles) {
      const t = this.elapsed - p.delay;
      if (t < 0 || t > p.life) continue;

      const u = t / p.life;
      // Pop-in spring scale
      const pop = clamp01(t / 0.28);
      const scaleEase =
        pop < 1
          ? 0.15 + 0.85 * (1 - Math.pow(1 - pop, 3)) * (1 + Math.sin(pop * Math.PI) * 0.14)
          : 1;
      const scale = p.targetScale * scaleEase * (1 + u * 0.12);

      // Alpha fade in quickly, fade out smoothly near top
      const fadeIn = clamp01(t / 0.18);
      const fadeOut = u > 0.68 ? clamp01((1 - u) / 0.32) : 1;
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) continue;

      const x =
        (p.nx +
          p.vx * t * (1 - u * 0.35) +
          Math.sin(t * p.swayFreq + p.phase) * p.swayAmp) *
        w;
      const y = (p.ny + p.vy * t) * h;

      const sprite = this.sprites[p.spriteIdx];
      const drawSize = baseSize * scale;
      const rotation = p.rot + Math.sin(t * p.swayFreq + p.phase) * p.rotAmp;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      ctx.restore();
    }
  }
}

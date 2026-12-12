function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

const FW_PALETTES = [
  [255, 215, 90],
  [255, 75, 165],
  [65, 235, 255],
  [255, 120, 75],
  [120, 255, 130],
  [195, 130, 255],
];

export class FireworksEffect {
  constructor() {
    this.elapsed = 0;
    this.duration = 5.2;
    this.rockets = this.#createRockets();
    this.sparks = [];
    this.flashes = [];
  }

  #createRockets() {
    const list = [];
    const count = 8;
    for (let i = 0; i < count; i++) {
      const launchTime = i * 0.44 + Math.random() * 0.14;
      const startX = 0.2 + Math.random() * 0.6;
      const targetX = startX + (Math.random() - 0.5) * 0.14;
      const targetY = 0.16 + Math.random() * 0.3;
      const flightDuration = 0.42 + Math.random() * 0.14;
      list.push({
        launchTime,
        flightDuration,
        startX,
        startY: 0.98,
        targetX,
        targetY,
        exploded: false,
        color: FW_PALETTES[i % FW_PALETTES.length],
        trail: [],
      });
    }
    return list;
  }

  #explode(rocket) {
    rocket.exploded = true;
    const [r, g, b] = rocket.color;
    this.flashes.push({
      nx: rocket.targetX,
      ny: rocket.targetY,
      color: rocket.color,
      age: 0,
      life: 0.42,
    });

    const count = 58;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const speed = 0.16 + Math.random() * 0.34;
      const secondary = Math.random() > 0.72;
      const c = secondary
        ? [255, 248, 220]
        : [
            Math.min(255, r + Math.round((Math.random() - 0.5) * 35)),
            Math.min(255, g + Math.round((Math.random() - 0.5) * 35)),
            Math.min(255, b + Math.round((Math.random() - 0.5) * 35)),
          ];
      this.sparks.push({
        nx: rocket.targetX,
        ny: rocket.targetY,
        prevX: rocket.targetX,
        prevY: rocket.targetY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: c,
        age: 0,
        life: 1.05 + Math.random() * 0.65,
        size: 1.8 + Math.random() * 2.2,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }
  }

  get envelope() {
    if (this.elapsed < 0.35) return clamp01(this.elapsed / 0.35);
    const rem = this.duration - this.elapsed;
    if (rem < 0.9) return clamp01(rem / 0.9);
    return 1;
  }

  get isDone() {
    return this.elapsed >= this.duration;
  }

  getAtmosphereTint() {
    const env = this.envelope;
    if (env <= 0) return null;
    return `rgba(8, 10, 24, ${(0.42 * env).toFixed(3)})`;
  }

  update(dt) {
    this.elapsed += dt;

    for (const r of this.rockets) {
      if (r.exploded) continue;
      const t = this.elapsed - r.launchTime;
      if (t < 0) continue;
      const u = clamp01(t / r.flightDuration);
      const easeU = 1 - Math.pow(1 - u, 2);
      const x = r.startX + (r.targetX - r.startX) * easeU;
      const y = r.startY + (r.targetY - r.startY) * easeU;
      r.trail.push({ x, y });
      if (r.trail.length > 9) r.trail.shift();
      if (u >= 1) {
        this.#explode(r);
      }
    }

    for (const s of this.sparks) {
      s.age += dt;
      s.prevX = s.nx;
      s.prevY = s.ny;
      const drag = Math.pow(0.18, dt);
      s.vx *= drag;
      s.vy = s.vy * drag + 0.16 * dt;
      s.nx += s.vx * dt;
      s.ny += s.vy * dt;
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);

    for (const f of this.flashes) {
      f.age += dt;
    }
    this.flashes = this.flashes.filter((f) => f.age < f.life);
  }

  drawBackground(ctx, w, h) {
    const minDim = Math.min(w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Burst glow flashes
    for (const f of this.flashes) {
      const u = f.age / f.life;
      const alpha = (1 - u) * 0.45;
      const [r, g, b] = f.color;
      const rad = minDim * (0.08 + u * 0.24);
      const cx = f.nx * w;
      const cy = f.ny * h;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.7).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising rocket trails
    for (const r of this.rockets) {
      if (r.exploded || r.trail.length < 2) continue;
      const [cr, cg, cb] = r.color;
      for (let i = 1; i < r.trail.length; i++) {
        const p0 = r.trail[i - 1];
        const p1 = r.trail[i];
        const a = (i / r.trail.length) * 0.85;
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a.toFixed(3)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p0.x * w, p0.y * h);
        ctx.lineTo(p1.x * w, p1.y * h);
        ctx.stroke();
      }
    }

    // Exploding sparks
    ctx.lineCap = 'round';
    for (const s of this.sparks) {
      const u = s.age / s.life;
      const twinkle = 0.65 + 0.35 * Math.sin(s.age * 24 + s.twinklePhase);
      const alpha = clamp01(1 - u * u) * twinkle;
      if (alpha <= 0.02) continue;

      const [cr, cg, cb] = s.color;
      const x1 = s.prevX * w;
      const y1 = s.prevY * h;
      const x2 = s.nx * w;
      const y2 = s.ny * h;

      ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = s.size;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.8).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x2, y2, s.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawForeground(ctx, w, h) {
    if (this.flashes.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const maxDim = Math.max(w, h);
    for (const f of this.flashes) {
      const u = f.age / f.life;
      const alpha = (1 - u) * 0.14;
      const [r, g, b] = f.color;
      const grad = ctx.createRadialGradient(
        f.nx * w,
        f.ny * h,
        0,
        f.nx * w,
        f.ny * h,
        maxDim * 0.5
      );
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}

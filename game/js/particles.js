// Lightweight particles: goal confetti, kicked-up grass, and celebration bursts.
export class Particles {
  constructor() { this.list = []; }
  confetti(x, y, n = 140) {
    const colors = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#ffffff', '#fb923c'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 260;
      this.list.push({
        kind: 'confetti', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120,
        life: 1.6 + Math.random() * 1.2, age: 0, size: 3 + Math.random() * 4,
        color: colors[(Math.random() * colors.length) | 0], rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
      });
    }
  }
  puff(x, y, n = 8, color = '#bbf7d0') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 20 + Math.random() * 70;
      this.list.push({
        kind: 'puff', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.25, age: 0, size: 2 + Math.random() * 3, color, rot: 0, vr: 0,
      });
    }
  }
  burst(x, y, color = '#facc15') {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const s = 140 + Math.random() * 120;
      this.list.push({
        kind: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.5 + Math.random() * 0.3, age: 0, size: 2 + Math.random() * 2, color, rot: 0, vr: 0,
      });
    }
  }
  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'confetti') { p.vy += 260 * dt; p.vx *= 0.985; p.rot += p.vr * dt; }
      else { p.vx *= 0.92; p.vy *= 0.92; }
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }
  draw(ctx) {
    for (const p of this.list) {
      const a = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === 'confetti') {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'puff' ? (1 + p.age * 2) : 1), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

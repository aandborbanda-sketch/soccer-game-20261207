// The ball: position, velocity, a little height (z) so shots visibly rise,
// friction, wall bounces, goal-mouth detection, and a motion trail.
export const BALL_R = 8;

export class Ball {
  constructor() { this.trail = []; this.reset(640, 360); }
  reset(x, y) {
    this.x = x; this.y = y; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.owner = null;
    this.freeTimer = 0;   // grace after a kick before anyone can trap it
    this.lastKicker = null;
    this.trail.length = 0;
  }
  // Kick from (x, y) toward (tx, ty) with speed and a little lift.
  kick(tx, ty, speed, lift = 0) {
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.vx = (dx / d) * speed;
    this.vy = (dy / d) * speed;
    this.vz = lift;
    this.owner = null;
    this.freeTimer = 0.14;
  }
  speed() { return Math.hypot(this.vx, this.vy); }

  // Returns 'home' | 'away' when a goal is scored, else null.
  update(dt, pitch) {
    this.freeTimer = Math.max(0, this.freeTimer - dt);
    if (this.owner) {
      // Dribbled ball rides just ahead of its owner.
      const o = this.owner;
      this.x = o.x + o.facing.x * 17;
      this.y = o.y + o.facing.y * 17;
      this.z = 0;
      this.vx = o.vx; this.vy = o.vy;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.z += this.vz * dt;
      if (this.z > 0) this.vz -= 900 * dt;
      if (this.z <= 0) { this.z = 0; if (this.vz < -60) this.vz = -this.vz * 0.35; else this.vz = 0; }
      const f = Math.pow(0.32, dt); // rolling friction
      this.vx *= f; this.vy *= f;
      if (this.speed() < 6) { this.vx = 0; this.vy = 0; }
    }
    // Trail for the motion blur on fast shots.
    this.trail.unshift({ x: this.x, y: this.y, z: this.z });
    if (this.trail.length > 10) this.trail.pop();

    // Walls: bounce everywhere except the goal mouths, which swallow the ball.
    const inMouth = this.y > pitch.mouthTop && this.y < pitch.mouthBottom;
    if (this.x - BALL_R < pitch.x0) {
      if (inMouth && this.z < 46) return 'away'; // ball crossed the left line: away concedes? no — see below
      this.x = pitch.x0 + BALL_R; this.vx = Math.abs(this.vx) * 0.62;
    }
    if (this.x + BALL_R > pitch.x1) {
      if (inMouth && this.z < 46) return 'home';
      this.x = pitch.x1 - BALL_R; this.vx = -Math.abs(this.vx) * 0.62;
    }
    if (this.y - BALL_R < pitch.y0) { this.y = pitch.y0 + BALL_R; this.vy = Math.abs(this.vy) * 0.62; }
    if (this.y + BALL_R > pitch.y1) { this.y = pitch.y1 - BALL_R; this.vy = -Math.abs(this.vy) * 0.62; }
    return null;
  }

  draw(ctx) {
    // Trail.
    for (let i = this.trail.length - 1; i >= 1; i--) {
      const p = this.trail[i];
      const a = 0.10 * (1 - i / this.trail.length) * Math.min(1, this.speed() / 500);
      if (a <= 0.01) continue;
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - p.z, BALL_R * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    // Shadow on the grass, shrinking as the ball rises.
    const sh = Math.max(0.35, 1 - this.z / 160);
    ctx.fillStyle = `rgba(0,0,0,${(0.35 * sh).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(this.x, this.y + 4, BALL_R * sh, BALL_R * 0.45 * sh, 0, 0, Math.PI * 2); ctx.fill();
    // Ball: white with black pentagons suggestion and a spin seam.
    const bx = this.x, by = this.y - this.z;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(bx, by, BALL_R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.arc(bx - 2, by - 1, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(bx + 4, by + 3, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,41,59,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx - 2, by - 1); ctx.lineTo(bx + 4, by + 3); ctx.stroke();
  }
}

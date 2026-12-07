// Teams, players and their AI: formation anchors, dribbling, passing, shooting,
// pressing, marking, goalkeeper dives, tackling, stamina and player switching.
// Home (Azure, blue) attacks right; away (Crimson, red) attacks left.
import { BALL_R } from './ball.js';
import { sfx } from './audio.js';

export const PLAYER_R = 13;

const FORMATION = [
  { role: 'GK', num: 1, fx: 0.05, fy: 0.50, speed: 190 },
  { role: 'DF', num: 4, fx: 0.26, fy: 0.26, speed: 205 },
  { role: 'DF', num: 5, fx: 0.26, fy: 0.74, speed: 205 },
  { role: 'MF', num: 8, fx: 0.47, fy: 0.50, speed: 212 },
  { role: 'FW', num: 9, fx: 0.66, fy: 0.50, speed: 220 },
];
const HOME_NAMES = ['KAI', 'REO', 'SOTA', 'YUTO', 'REN'];
const AWAY_NAMES = ['LEO', 'MAX', 'FINN', 'HUGO', 'ELI'];

export class Player {
  constructor(team, def, name) {
    this.team = team;             // Team object
    this.role = def.role;
    this.num = def.num;
    this.name = name;
    this.baseSpeed = def.speed;
    this.anchor = { fx: def.fx, fy: def.fy };
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
    this.facing = { x: team.attackDir, y: 0 };
    this.stamina = 100;
    this.sprinting = false;
    this.tackleTimer = 0;
    this.tackleCooldown = 0;
    this.stealCooldown = 0;
    this.gkHoldTimer = 0;
    this.diveTimer = 0;
    this.aiShootCooldown = 1 + Math.random();
    this.aiPassCooldown = 1;
  }
  get hasBall() { return false; } // ball.owner is the source of truth
  anchorPos(pitch, ball, attacking) {
    const fx = this.team.attackDir > 0 ? this.anchor.fx : 1 - this.anchor.fx;
    let ax = pitch.x0 + fx * (pitch.x1 - pitch.x0);
    let ay = pitch.y0 + this.anchor.fy * (pitch.y1 - pitch.y0);
    // Formation breathes with the ball; forwards push up when attacking.
    const bx = (ball.x - 640) * 0.22;
    const by = (ball.y - 360) * 0.18;
    ax += bx; ay += by;
    if (attacking && this.role === 'FW') ax += this.team.attackDir * 70;
    if (attacking && this.role === 'MF') ax += this.team.attackDir * 40;
    return { x: ax, y: ay };
  }
}

export class Team {
  constructor(key, name, short, color, dark, trim, attackDir, names) {
    this.key = key; this.name = name; this.short = short;
    this.color = color; this.dark = dark; this.trim = trim;
    this.attackDir = attackDir;
    this.score = 0;
    this.shots = 0;
    this.players = FORMATION.map((d, i) => new Player(this, d, names[i]));
  }
  goalX(pitch) { return this.attackDir > 0 ? pitch.x1 : pitch.x0; }
  ownGoalX(pitch) { return this.attackDir > 0 ? pitch.x0 : pitch.x1; }
  gk() { return this.players[0]; }
}

export function createTeams() {
  const home = new Team('home', 'Azure FC', 'AZR', '#2563eb', '#1e40af', '#ffffff', +1, HOME_NAMES);
  const away = new Team('away', 'Crimson Rovers', 'CRI', '#dc2626', '#991b1b', '#fde68a', -1, AWAY_NAMES);
  return { home, away };
}

export function resetToFormation(teams, pitch) {
  for (const team of [teams.home, teams.away]) {
    for (const p of team.players) {
      const a = p.anchorPos(pitch, { x: 640, y: 360 }, false);
      p.x = a.x; p.y = a.y; p.vx = 0; p.vy = 0;
      p.facing = { x: team.attackDir, y: 0 };
      p.tackleTimer = 0; p.tackleCooldown = 0; p.stealCooldown = 0; p.diveTimer = 0;
    }
  }
}

// --- helpers ---------------------------------------------------------------
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const want = Math.min(speed, d * 6);
  p.vx = (dx / d) * want;
  p.vy = (dy / d) * want;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.facing = { x: dx / d, y: dy / d };
}

function separate(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i], b = players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 + 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function bestPassTarget(carrier, team, aimX, aimY) {
  let best = null, bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === carrier || mate.role === 'GK') continue;
    const dx = mate.x - carrier.x, dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const ax = aimX - carrier.x, ay = aimY - carrier.y;
    const ad = Math.hypot(ax, ay) || 1;
    const align = (dx * ax + dy * ay) / (d * ad); // 1 = straight at the aim
    const score = align * 2 - d / 500;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// --- main update -----------------------------------------------------------
// world: { ball, pitch, state, controlled, axis, sprint, shootHeld, shootReleased,
//          passRequest {x,y}|null, switchPressed, charge, onControlChange, onShot }
export function updatePlayers(world, dt) {
  const { ball, pitch } = world;
  const all = [...world.teams.home.players, ...world.teams.away.players];

  for (const team of [world.teams.home, world.teams.away]) {
    const attacking = ball.owner && ball.owner.team === team;
    for (const p of team.players) {
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.stealCooldown = Math.max(0, p.stealCooldown - dt);
      p.aiShootCooldown = Math.max(0, p.aiShootCooldown - dt);
      p.aiPassCooldown = Math.max(0, p.aiPassCooldown - dt);
      p.diveTimer = Math.max(0, p.diveTimer - dt);

      const isControlled = world.controlled === p;
      if (isControlled) {
        updateControlled(world, p, dt);
        continue;
      }
      if (p.role === 'GK') { updateGoalkeeper(world, p, dt); continue; }
      if (ball.owner === p) { updateCarrierAI(world, p, dt); continue; }
      if (attacking) updateSupportAI(world, p, dt, true);
      else updateDefendAI(world, p, dt);
    }
  }

  // Trapping a loose ball.
  if (!ball.owner && ball.freeTimer <= 0 && ball.speed() < 430) {
    let best = null, bestD = 22;
    for (const p of all) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      ball.owner = best;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
      if (best.team.key === 'home') setControlled(world, best);
    }
  }

  // Steals: a defender tight on the carrier can win it.
  if (ball.owner && ball.owner.stealCooldown <= 0) {
    const carrier = ball.owner;
    for (const p of all) {
      if (p.team === carrier.team || p.role === 'GK') continue;
      if (p.tackleTimer > 0 || dist(p.x, p.y, carrier.x, carrier.y) < PLAYER_R + BALL_R + 3) {
        const rate = p.tackleTimer > 0 ? 6 : 1.1;
        if (Math.random() < rate * dt) {
          ball.owner = p;
          p.stealCooldown = 0.7;
          carrier.stealCooldown = 0.4;
          sfx.tackle();
          world.particles.puff(carrier.x, carrier.y, 6, '#e2e8f0');
          if (p.team.key === 'home') setControlled(world, p);
          break;
        }
      }
    }
  }

  // Keep everyone on the pitch (goalkeepers may step a little past the line).
  for (const p of all) {
    p.x = clamp(p.x, pitch.x0 - 10, pitch.x1 + 10);
    p.y = clamp(p.y, pitch.y0 - 6, pitch.y1 + 6);
    if (p.role === 'GK') {
      // Goalkeepers patrol a short strip just inside their own goal line.
      const gx = p.team.ownGoalX(pitch);
      const lo = gx + (p.team.attackDir > 0 ? -12 : -150);
      const hi = gx + (p.team.attackDir > 0 ? 150 : 12);
      p.x = clamp(p.x, lo, hi);
    }
  }
  separate(all);

  // Ball follows its owner; sprinting kicks up grass.
  if (ball.owner && ball.owner.sprinting && Math.random() < dt * 6) {
    world.particles.puff(ball.owner.x, ball.owner.y + 8, 2);
  }
}

export function setControlled(world, p) {
  if (world.controlled !== p) {
    world.controlled = p;
    if (world.onControlChange) world.onControlChange(p);
  }
}

function updateControlled(world, p, dt) {
  const { ball, pitch } = world;
  const axis = world.axis;
  // Stamina: sprint drains, rest restores; exhausted players cannot sprint.
  const wantSprint = world.sprint && p.stamina > 12 && (axis.x !== 0 || axis.y !== 0);
  p.sprinting = wantSprint;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - 30 * dt);
  else p.stamina = Math.min(100, p.stamina + 15 * dt);
  let speed = p.baseSpeed * (wantSprint ? 1.45 : 1);
  if (p.stamina < 25) speed *= 0.88;
  if (ball.owner === p) speed *= 0.92; // dribbling is a touch slower

  if (axis.x !== 0 || axis.y !== 0) {
    p.vx = axis.x * speed; p.vy = axis.y * speed;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.facing = { x: axis.x, y: axis.y };
  } else {
    p.vx *= 0.82; p.vy *= 0.82;
    if (ball.owner !== p) { // idle players watch the ball
      const d = Math.hypot(ball.x - p.x, ball.y - p.y) || 1;
      p.facing = { x: (ball.x - p.x) / d, y: (ball.y - p.y) / d };
    }
  }

  // Slide tackle when we do not have the ball.
  if (ball.owner !== p && world.tacklePressed && p.tackleCooldown <= 0) {
    p.tackleTimer = 0.28;
    p.tackleCooldown = 0.9;
    const d = Math.hypot(ball.x - p.x, ball.y - p.y) || 1;
    p.vx = ((ball.x - p.x) / d) * 520;
    p.vy = ((ball.y - p.y) / d) * 520;
    sfx.tackle();
  }
  if (p.tackleTimer > 0) {
    p.tackleTimer -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 0.94; p.vy *= 0.94;
  }

  // With the ball: charge a shot, release to shoot, or pass.
  if (ball.owner === p) {
    if (world.shootHeld) {
      world.charge = Math.min(1, world.charge + dt / 0.7);
    } else if (world.shootReleased && world.charge > 0.05) {
      shootBall(world, p, world.charge);
      world.charge = 0;
    } else {
      world.charge = 0;
    }
    if (world.passRequest) {
      passBall(world, p, world.passRequest.x, world.passRequest.y);
      world.passRequest = null;
    }
  } else {
    world.charge = 0;
    if (world.passRequest) world.passRequest = null; // cannot pass without the ball
  }
}

function shootBall(world, p, charge) {
  const { ball, pitch } = world;
  const goalX = p.team.goalX(pitch);
  const goalY = 360 + (world.mouse.y - 360) * 0.35; // aim with the mouse, biased to goal centre
  const power = 560 + 460 * charge;
  ball.kick(goalX, goalY, power, 120 + 200 * charge);
  ball.lastKicker = p;
  p.team.shots++;
  if (world.onShot) world.onShot(p.team);
  sfx.kick(0.4 + charge * 0.6);
  world.particles.puff(p.x, p.y, 8);
  world.particles.burst(ball.x, ball.y, '#ffffff');
}

function passBall(world, p, aimX, aimY) {
  const { ball } = world;
  const target = bestPassTarget(p, p.team, aimX, aimY);
  if (!target) return;
  const lead = 0.28;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  ball.kick(tx, ty, 540, 40);
  ball.lastKicker = p;
  sfx.pass();
}

function updateCarrierAI(world, p, dt) {
  const { ball, pitch } = world;
  const goalX = p.team.goalX(pitch);
  const goalY = 360;
  const dGoal = dist(p.x, p.y, goalX, goalY);
  // Nearest opponent pressure.
  let nearest = null, nearestD = Infinity;
  for (const o of (p.team.key === 'home' ? world.teams.away : world.teams.home).players) {
    const d = dist(p.x, p.y, o.x, o.y);
    if (d < nearestD) { nearestD = d; nearest = o; }
  }
  // Shoot when close, or sometimes from range.
  if (dGoal < 300 && p.aiShootCooldown <= 0) {
    const charge = 0.4 + Math.random() * 0.5;
    shootBall(world, p, charge);
    p.aiShootCooldown = 2.5 + Math.random() * 2;
    return;
  }
  // Pass when pressed hard.
  if (nearestD < 55 && p.aiPassCooldown <= 0) {
    const mate = bestPassTarget(p, p.team, goalX, goalY);
    if (mate) {
      passBall(world, p, mate.x, mate.y);
      p.aiPassCooldown = 2 + Math.random();
      return;
    }
  }
  // Dribble at goal, steering away from the nearest defender.
  let dx = goalX - p.x, dy = goalY - p.y;
  const dg = Math.hypot(dx, dy) || 1;
  dx /= dg; dy /= dg;
  if (nearest && nearestD < 70) {
    const px = -dy, py = dx; // perpendicular dodge
    const side = ((nearest.x - p.x) * px + (nearest.y - p.y) * py) > 0 ? -1 : 1;
    dx += px * 0.7 * side; dy += py * 0.7 * side;
    const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
  }
  const speed = p.baseSpeed * 0.92;
  p.vx = dx * speed; p.vy = dy * speed;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.facing = { x: dx, y: dy };
  p.stamina = Math.min(100, p.stamina + 8 * dt);
}

function updateSupportAI(world, p, dt, attacking) {
  const { ball, pitch } = world;
  const a = p.anchorPos(pitch, ball, attacking);
  // When our team has the ball, the nearest outfielder offers a passing lane.
  let tx = a.x, ty = a.y;
  if (attacking && ball.owner) {
    const d = dist(p.x, p.y, ball.owner.x, ball.owner.y);
    if (d < 260 && p.role !== 'FW') {
      tx = p.x + (p.x - ball.owner.x) * 0.3;
      ty = p.y + (p.y - ball.owner.y) * 0.3;
    }
  }
  const speed = p.baseSpeed * 0.9;
  moveToward(p, tx, ty, speed, dt);
  p.stamina = Math.min(100, p.stamina + 12 * dt);
}

function updateDefendAI(world, p, dt) {
  const { ball, pitch } = world;
  // Rank outfielders by distance to the ball: closest two press, the rest hold shape.
  const mates = p.team.players.filter((m) => m.role !== 'GK' && m !== world.controlled);
  const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const rank = sorted.indexOf(p);
  if (rank === 0 || rank === 1) {
    // Press: chase an interception point just ahead of the ball.
    const tx = ball.x + ball.vx * 0.18;
    const ty = ball.y + ball.vy * 0.18;
    const speed = p.baseSpeed * (rank === 0 ? 1.02 : 0.95);
    moveToward(p, tx, ty, speed, dt);
  } else {
    // Hold a goal-side shape.
    const a = p.anchorPos(pitch, ball, false);
    const ownGX = p.team.ownGoalX(pitch);
    const tx = a.x * 0.7 + ownGX * 0.15 + ball.x * 0.15;
    const ty = a.y * 0.75 + ball.y * 0.25;
    moveToward(p, tx, ty, p.baseSpeed * 0.88, dt);
  }
  p.stamina = Math.min(100, p.stamina + 12 * dt);
}

function updateGoalkeeper(world, p, dt) {
  const { ball, pitch } = world;
  const gx = p.team.ownGoalX(pitch);
  const dir = p.team.attackDir; // home GK stands just right of the left line
  const lineX = gx + (dir > 0 ? 16 : -16);
  const cy = 360;
  // Track the ball along the line, staying goal-side.
  const targetY = clamp(ball.y * 0.55 + cy * 0.45, pitch.mouthTop + 14, pitch.mouthBottom - 14);
  const ballComing = (dir > 0 ? ball.vx < -160 : ball.vx > 160);
  const dGoal = Math.abs(ball.x - gx);
  if (p.diveTimer > 0) {
    p.x += p.vx * dt; p.y += p.vy * dt;
  } else if (ballComing && dGoal < 240 && ball.speed() > 200) {
    // Dive at the interception point.
    const t = clamp(dGoal / Math.max(50, ball.speed()), 0, 0.6);
    const ix = ball.x + ball.vx * t;
    const iy = ball.y + ball.vy * t;
    const d = Math.hypot(ix - p.x, iy - p.y) || 1;
    p.vx = ((ix - p.x) / d) * 560;
    p.vy = ((iy - p.y) / d) * 560;
    p.diveTimer = 0.38;
    p.facing = { x: (ix - p.x) / d, y: (iy - p.y) / d };
  } else {
    moveToward(p, lineX, targetY, p.baseSpeed, dt);
  }
  // A goalkeeper who smothers a loose ball holds it, then distributes.
  if (ball.owner === p) {
    p.gkHoldTimer += dt;
    if (p.gkHoldTimer > 0.9) {
      p.gkHoldTimer = 0;
      const mate = bestPassTarget(p, p.team, p.team.goalX(pitch), 360);
      if (mate) passBall(world, p, mate.x, mate.y);
    }
  } else {
    p.gkHoldTimer = 0;
  }
  p.stamina = 100;
}

// --- drawing -----------------------------------------------------------------
export function drawPlayer(ctx, p, isControlled, charge, time) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 9, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Tackle slide: stretched low shape.
  if (p.tackleTimer > 0) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = p.team.dark;
    roundRectPath(ctx, -16, -7, 32, 14, 7); ctx.fill();
    ctx.restore();
    return;
  }
  // Controlled-player ring + arrow.
  if (isControlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 5, 0, Math.PI * 2); ctx.stroke();
    const bob = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER_R - 16 + bob);
    ctx.lineTo(p.x - 6, p.y - PLAYER_R - 24 + bob);
    ctx.lineTo(p.x + 6, p.y - PLAYER_R - 24 + bob);
    ctx.closePath(); ctx.fill();
  }
  // Kit: body circle, trim ring, number.
  ctx.fillStyle = p.team.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.team.trim; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R - 1.5, 0, Math.PI * 2); ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(p.x + p.facing.x * (PLAYER_R - 3), p.y + p.facing.y * (PLAYER_R - 3));
  ctx.lineTo(p.x + p.facing.x * (PLAYER_R + 4), p.y + p.facing.y * (PLAYER_R + 4));
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);
  // Stamina bar under the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - 16, p.y + PLAYER_R + 7, 32, 4);
    ctx.fillStyle = p.stamina > 25 ? '#4ade80' : '#f87171';
    ctx.fillRect(p.x - 16, p.y + PLAYER_R + 7, 32 * (p.stamina / 100), 4);
  }
  // Shot-charge bar above the controlled player.
  if (isControlled && charge > 0.05) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - 20, p.y - PLAYER_R - 12, 40, 6);
    const grad = ctx.createLinearGradient(p.x - 20, 0, p.x + 20, 0);
    grad.addColorStop(0, '#facc15'); grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - 20, p.y - PLAYER_R - 12, 40 * charge, 6);
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

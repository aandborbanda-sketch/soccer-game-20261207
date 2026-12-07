// Azure Cup — bootstrap, game loop, kickoff handling and ?shot= staging.
// The game is a top-down 5 v 5 arcade soccer match: Azure FC (you, blue,
// attacking right) vs Crimson Rovers (CPU, red). Two real minutes, shown as a
// 90-minute clock, with half-time, goal celebrations and a full-time screen.
import { Ball } from './js/ball.js';
import { Particles } from './js/particles.js';
import { drawStadium, drawPitch, drawGoals, makeCrowd } from './js/pitch.js';
import { createTeams, resetToFormation, updatePlayers, drawPlayer, setControlled } from './js/players.js';
import { Match } from './js/match.js';
import { initInput, justPressed, moveAxis, sprinting, shootHeld, mouse, endFrameInput } from './js/input.js';
import { ensureAudio } from './js/audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

export const PITCH = { x0: 100, y0: 100, x1: 1180, y1: 620, mouthTop: 300, mouthBottom: 420 };

const crowd = makeCrowd(20261207);
const teams = createTeams();
const ball = new Ball();
const particles = new Particles();
const match = new Match(teams);

let time = 0;
let prevShootHeld = false;
let lastSwitch = 0;

const world = {
  ball, pitch: PITCH, teams, particles, match,
  controlled: null,
  axis: { x: 0, y: 0 },
  sprint: false,
  shootHeld: false,
  shootReleased: false,
  tacklePressed: false,
  passRequest: null,
  charge: 0,
  mouse,
  onShot: () => {},
  onControlChange: () => {},
  resetForKickoff,
};

function resetForKickoff(kickoffTeamKey) {
  resetToFormation(teams, PITCH);
  ball.reset(640, 360);
  // The kick-off taker is the midfield of the kicking-off team, stood at the spot.
  const kickTeam = kickoffTeamKey === 'home' ? teams.home : teams.away;
  const kicker = kickTeam.players[3]; // MF
  kicker.x = 640 - kickTeam.attackDir * 28;
  kicker.y = 360;
  kicker.facing = { x: kickTeam.attackDir, y: 0 };
  ball.owner = kicker;
  // Your controlled player is the kicker when Azure kick off, else the nearest Blue.
  if (kickoffTeamKey === 'home') {
    setControlled(world, kicker);
  } else {
    let best = null, bestD = Infinity;
    for (const p of teams.home.players) {
      if (p.role === 'GK') continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    setControlled(world, best);
  }
  world.charge = 0;
}

function switchToNextPlayer() {
  const now = time;
  if (now - lastSwitch < 0.4) return;
  lastSwitch = now;
  const mates = teams.home.players
    .filter((p) => p.role !== 'GK' && p !== world.controlled)
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  if (mates.length > 0) setControlled(world, mates[0]);
}

function autoSwitchWhenDefending() {
  if (match.state !== 'play') return;
  if (!ball.owner || ball.owner.team.key !== 'away') return;
  if (time - lastSwitch < 0.8) return;
  const c = world.controlled;
  if (!c) return;
  const d = Math.hypot(c.x - ball.x, c.y - ball.y);
  if (d < 260) return;
  const mates = teams.home.players
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  if (mates.length > 0 && mates[0] !== c) {
    lastSwitch = time;
    setControlled(world, mates[0]);
  }
}

function handleMetaKeys() {
  if (justPressed('Enter')) {
    ensureAudio();
    if (match.state === 'title') {
      match.startMatch();
      resetForKickoff('home');
    }
  }
  if (justPressed('KeyP')) {
    if (match.state === 'play' || match.state === 'countdown') {
      match.prevState = match.state;
      match.state = 'paused';
    } else if (match.state === 'paused') {
      match.state = match.prevState;
    }
  }
  if (justPressed('KeyR')) {
    if (match.state === 'fulltime' || match.state === 'paused') {
      match.startMatch();
      resetForKickoff('home');
    }
  }
  if (justPressed('KeyQ') && match.state === 'play') switchToNextPlayer();
}

function update(dt) {
  handleMetaKeys();
  world.axis = moveAxis();
  world.sprint = sprinting();
  world.shootHeld = shootHeld();
  world.shootReleased = prevShootHeld && !world.shootHeld;
  prevShootHeld = world.shootHeld;
  world.tacklePressed = justPressed('Space');

  // Pass: X key, or a mouse click (aimed at the click point).
  if (match.state === 'play' && (justPressed('KeyX') || mouse.clicked)) {
    ensureAudio();
    world.passRequest = { x: mouse.x, y: mouse.y };
  }
  if (justPressed('Space') || mouse.clicked) ensureAudio();

  if (match.state === 'play') {
    match.update(dt, world);
    if (match.state === 'play') {
      updatePlayers(world, dt);
      const goal = ball.update(dt, PITCH);
      if (goal) {
        const scoringTeam = goal === 'home' ? teams.home : teams.away;
        const scorer = ball.lastKicker && ball.lastKicker.team === scoringTeam ? ball.lastKicker : null;
        match.onGoal(scoringTeam, scorer, world);
      }
      autoSwitchWhenDefending();
    }
  } else if (match.state === 'countdown' || match.state === 'goal' || match.state === 'halftime') {
    match.update(dt, world);
  }
  particles.update(dt);
}

function render() {
  drawStadium(ctx, crowd, time, match.excitement);
  drawPitch(ctx, PITCH);
  drawGoals(ctx, PITCH);
  // Players, deepest first.
  const all = [...teams.home.players, ...teams.away.players].sort((a, b) => a.y - b.y);
  for (const p of all) drawPlayer(ctx, p, world.controlled === p, world.controlled === p ? world.charge : 0, time);
  ball.draw(ctx);
  particles.draw(ctx);
  // Aim reticle while your player has the ball.
  if (match.state === 'play' && ball.owner === world.controlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mouse.x - 18, mouse.y); ctx.lineTo(mouse.x - 6, mouse.y);
    ctx.moveTo(mouse.x + 6, mouse.y); ctx.lineTo(mouse.x + 18, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 18); ctx.lineTo(mouse.x, mouse.y - 6);
    ctx.moveTo(mouse.x, mouse.y + 6); ctx.lineTo(mouse.x, mouse.y + 18);
    ctx.stroke();
  }
  if (match.state !== 'title') match.drawScoreboard(ctx);
  match.drawBanner(ctx, time);
  if (match.state === 'title') match.drawTitle(ctx, time);
  if (match.state === 'fulltime') match.drawFullTime(ctx, time);
  if (match.state === 'paused') match.drawPaused(ctx);
  // (Controls are listed on the title screen; the pitch stays clean during play.)
}

// --- ?shot= staging for screenshots -------------------------------------------
// ?shot=start  title screen (default)
// ?shot=play   mid-match action, 1–0, clock ~23:14, ball loose in midfield
// ?shot=goal   goal celebration frozen on the GOAL! banner, 2–1, clock ~67:32
// ?shot=end    full-time screen, 3–2
function applyShot() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') || 'start';
  if (shot === 'start') return;
  match.startMatch();
  if (shot === 'play') {
    resetForKickoff('home');
    match.time = 31;
    teams.home.score = 1;
    match.state = 'play';
    ball.owner = null;
    ball.x = 760; ball.y = 320; ball.vx = 260; ball.vy = 40; ball.vz = 0;
    const fw = teams.home.players[4];
    fw.x = 712; fw.y = 348; fw.facing = { x: 1, y: 0 };
    setControlled(world, fw);
    const df = teams.away.players[1];
    df.x = 800; df.y = 296;
    const mf = teams.away.players[3];
    mf.x = 700; mf.y = 430;
  } else if (shot === 'goal') {
    resetForKickoff('home');
    match.time = 89;
    teams.home.score = 1; // onGoal below adds the second
    teams.away.score = 1;
    const scorer = teams.home.players[4]; // REN
    ball.owner = null;
    ball.x = 1172; ball.y = 352; ball.vx = 0; ball.vy = 0;
    match.onGoal(teams.home, scorer, world);
    match.bannerTimer = 999; // hold the celebration frame for the screenshot
    // Scorers run to celebrate near the corner.
    scorer.x = 1010; scorer.y = 300;
    teams.home.players[3].x = 960; teams.home.players[3].y = 340;
  } else if (shot === 'end') {
    resetForKickoff('home');
    match.time = 120;
    teams.home.score = 3;
    teams.away.score = 2;
    teams.home.shots = 9;
    teams.away.shots = 6;
    match.possessionHome = 58;
    match.possessionSamples = 100;
    match.state = 'fulltime';
    ball.owner = null;
    ball.x = 640; ball.y = 360;
  }
}

// --- boot ---------------------------------------------------------------------
resetToFormation(teams, PITCH);
ball.reset(640, 360);
applyShot();
initInput(canvas);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;
  time += dt;
  update(dt);
  render();
  endFrameInput();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook for automated play-testing.
window.__game = { match, ball, teams, world, get controlled() { return world.controlled; } };

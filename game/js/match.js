// The match itself: state machine (title → countdown → play → goal / half-time →
// full-time), the match clock, the scoreboard, banners and the title/full-time
// screens. A full match is 2 minutes of real time, shown as a 90-minute clock.
import { sfx } from './audio.js';
import { roundRect } from './pitch.js';

export const MATCH_SECONDS = 120;
export const HALF_SECONDS = 60;

export class Match {
  constructor(teams) {
    this.teams = teams;
    this.state = 'title'; // title | countdown | play | goal | halftime | fulltime | paused
    this.prevState = 'play';
    this.time = 0;        // seconds of play elapsed
    this.bannerTimer = 0;
    this.bannerText = '';
    this.bannerSub = '';
    this.countdown = 0;
    this.goalScorer = null;
    this.excitement = 0.25;
    this.kickoffTeam = 'home';
    this.shotsHome = 0;
    this.shotsAway = 0;
    this.possessionHome = 0;
    this.possessionSamples = 0;
  }

  get homeScore() { return this.teams.home.score; }
  get awayScore() { return this.teams.away.score; }
  get half() { return this.time < HALF_SECONDS ? 1 : 2; }

  // Match clock shown as a 90-minute clock.
  clockText() {
    const scaled = (this.time / MATCH_SECONDS) * 90 * 60;
    const m = Math.floor(scaled / 60);
    const s = Math.floor(scaled % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  startMatch() {
    this.teams.home.score = 0;
    this.teams.away.score = 0;
    this.teams.home.shots = 0;
    this.teams.away.shots = 0;
    this.time = 0;
    this.kickoffTeam = 'home';
    this.possessionHome = 0;
    this.possessionSamples = 0;
    this.startKickoff();
  }

  startKickoff() {
    this.state = 'countdown';
    this.countdown = 1.6;
    this.bannerText = '';
  }

  onGoal(scoringTeam, scorer, world) {
    scoringTeam.score++;
    this.goalScorer = scorer;
    this.state = 'goal';
    this.bannerTimer = 2.8;
    this.bannerText = 'GOAL!';
    this.bannerSub = scorer ? `${scorer.name} scores for ${scoringTeam.name}` : `${scoringTeam.name} scores!`;
    this.excitement = 1;
    sfx.cheer();
    sfx.horn();
    world.particles.confetti(scoringTeam.attackDir > 0 ? 1080 : 200, 360, 160);
    world.particles.confetti(640, 200, 80);
    this.kickoffTeam = scoringTeam.key === 'home' ? 'away' : 'home';
  }

  update(dt, world) {
    this.excitement = Math.max(0.22, this.excitement - dt * 0.12);
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'play';
        sfx.whistle(1);
      }
      return;
    }
    if (this.state === 'goal') {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        world.resetForKickoff(this.kickoffTeam);
        this.startKickoff();
      }
      return;
    }
    if (this.state === 'halftime') {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        world.resetForKickoff('home');
        this.startKickoff();
      }
      return;
    }
    if (this.state !== 'play') return;

    const prevTime = this.time;
    this.time += dt;
    // Possession sampling.
    this.possessionSamples++;
    if (world.ball.owner && world.ball.owner.team.key === 'home') this.possessionHome++;
    // Excitement rises when the ball is near either goal.
    const nearGoal = Math.min(Math.abs(world.ball.x - 100), Math.abs(world.ball.x - 1180));
    if (nearGoal < 220) this.excitement = Math.min(1, this.excitement + dt * 0.5);

    if (this.time >= MATCH_SECONDS) {
      this.state = 'fulltime';
      sfx.whistle(3);
      return;
    }
    if (prevTime < HALF_SECONDS && this.time >= HALF_SECONDS) {
      // Crossed half-time exactly once.
      this.state = 'halftime';
      this.bannerTimer = 3.2;
      this.bannerText = 'HALF TIME';
      this.bannerSub = `${this.teams.home.name} ${this.homeScore} — ${this.awayScore} ${this.teams.away.name}`;
      sfx.whistle(2);
    }
  }

  // --- HUD -------------------------------------------------------------------
  drawScoreboard(ctx) {
    const cx = 640;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(10,18,14,0.88)';
    roundRect(ctx, cx - 210, 24, 420, 46, 10);
    ctx.fill();
    ctx.restore();
    // Team colour chips.
    ctx.fillStyle = this.teams.home.color;
    roundRect(ctx, cx - 202, 32, 34, 30, 6); ctx.fill();
    ctx.fillStyle = this.teams.away.color;
    roundRect(ctx, cx + 168, 32, 34, 30, 6); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.teams.home.short, cx - 130, 48);
    ctx.fillText(this.teams.away.short, cx + 130, 48);
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(`${this.homeScore}  –  ${this.awayScore}`, cx, 48);
    // Clock + half on one line beneath the bar.
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    const halfLabel = this.state === 'fulltime' ? 'FULL TIME' : this.half === 1 ? '1ST HALF' : '2ND HALF';
    ctx.fillText(`${this.clockText()}  •  ${halfLabel}`, cx, 84);
  }

  drawBanner(ctx, time) {
    if (this.state === 'goal') {
      const pop = 1 + Math.sin(Math.min(1, (2.8 - this.bannerTimer) * 4)) * 0.06;
      ctx.save();
      ctx.translate(640, 300);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, this.bannerTimer);
      ctx.font = 'bold 84px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(this.bannerText, 0, 0);
      const grad = ctx.createLinearGradient(0, -40, 0, 40);
      grad.addColorStop(0, '#fef08a'); grad.addColorStop(1, '#f97316');
      ctx.fillStyle = grad;
      ctx.fillText(this.bannerText, 0, 0);
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(this.bannerSub, 0, 62);
      ctx.fillText(this.bannerSub, 0, 62);
      ctx.restore();
    } else if (this.state === 'halftime') {
      this.drawCentreCard(ctx, 'HALF TIME', this.bannerSub, 'Second half kicks off shortly…');
    } else if (this.state === 'countdown') {
      const label = this.countdown > 1.05 ? '3' : this.countdown > 0.55 ? '2' : this.countdown > 0.15 ? '1' : 'GO!';
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.font = 'bold 92px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeText(label, 640, 320);
      ctx.fillStyle = label === 'GO!' ? '#4ade80' : '#ffffff';
      ctx.fillText(label, 640, 320);
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(this.kickoffTeam === 'home' ? 'Azure FC to kick off' : 'Crimson Rovers to kick off', 640, 400);
      ctx.restore();
    }
  }

  drawCentreCard(ctx, title, sub, hint) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,14,10,0.72)';
    roundRect(ctx, 380, 230, 520, 210, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
    roundRect(ctx, 380, 230, 520, 210, 18); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText(title, 640, 290);
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(sub, 640, 340);
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(hint, 640, 385);
    ctx.restore();
  }

  drawTitle(ctx, time) {
    // Dim the pitch behind the title.
    ctx.fillStyle = 'rgba(4,12,8,0.62)';
    ctx.fillRect(0, 0, 1280, 720);
    const bob = Math.sin(time * 2) * 6;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24;
    ctx.font = 'bold 92px Arial, sans-serif';
    const grad = ctx.createLinearGradient(0, 150, 0, 260);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.55, '#93c5fd'); grad.addColorStop(1, '#2563eb');
    ctx.fillStyle = grad;
    ctx.fillText('AZURE CUP', 640, 190 + bob * 0.4);
    ctx.restore();
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText('★  ARCADE SOCCER  •  5 v 5  ★', 640, 258);
    // Team chips.
    teamChip(ctx, 470, 320, this.teams.home, 'YOU');
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('VS', 640, 322);
    teamChip(ctx, 810, 320, this.teams.away, 'CPU');
    // Controls.
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    const lines = [
      'WASD / ARROWS — move      SHIFT — sprint (uses stamina)',
      'SPACE — hold to charge a shot, release to shoot (aim with the mouse)',
      'X or CLICK — pass to a teammate      SPACE near the ball — slide tackle',
      'Q — switch player      P — pause      R — restart after full time',
    ];
    lines.forEach((l, i) => ctx.fillText(l, 640, 400 + i * 26));
    // Kick-off prompt, pulsing but never fully hidden.
    ctx.save();
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 4);
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText('PRESS ENTER TO KICK OFF', 640, 540);
    ctx.restore();
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('Two-minute match • first to the final whistle wins • goals, stamina and the crowd decide it', 640, 580);
  }

  drawFullTime(ctx, time) {
    ctx.fillStyle = 'rgba(4,12,8,0.68)';
    ctx.fillRect(0, 0, 1280, 720);
    const homeWon = this.homeScore > this.awayScore;
    const draw = this.homeScore === this.awayScore;
    const title = draw ? 'DRAW!' : homeWon ? 'AZURE WIN!' : 'CRIMSON WIN!';
    const titleColor = draw ? '#facc15' : homeWon ? '#60a5fa' : '#f87171';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillStyle = titleColor;
    ctx.fillText('FULL TIME', 640, 150);
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, 640, 215);
    // Score panel.
    ctx.fillStyle = 'rgba(10,18,14,0.9)';
    roundRect(ctx, 440, 260, 400, 110, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
    roundRect(ctx, 440, 260, 400, 110, 16); ctx.stroke();
    ctx.font = 'bold 56px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${this.teams.home.short}  ${this.homeScore} – ${this.awayScore}  ${this.teams.away.short}`, 640, 300);
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(`${this.teams.home.name} vs ${this.teams.away.name}`, 640, 345);
    // Stats.
    const poss = this.possessionSamples > 0 ? Math.round((this.possessionHome / this.possessionSamples) * 100) : 50;
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('MATCH STATS', 640, 415);
    ctx.font = '17px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`Shots   ${this.teams.home.shots}  –  ${this.teams.away.shots}`, 640, 448);
    ctx.fillText(`Possession   ${poss}%  –  ${100 - poss}%`, 640, 476);
    ctx.fillText(`Goals   ${this.homeScore}  –  ${this.awayScore}`, 640, 504);
    ctx.save();
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(time * 4);
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText('PRESS R TO PLAY AGAIN', 640, 570);
    ctx.restore();
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(4,12,8,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    this.drawCentreCard(ctx, 'PAUSED', `${this.teams.home.short} ${this.homeScore} – ${this.awayScore} ${this.teams.away.short}`, 'P to resume  •  R to restart the match');
  }
}

function teamChip(ctx, x, y, team, tag) {
  ctx.fillStyle = 'rgba(10,18,14,0.85)';
  roundRect(ctx, x - 130, y - 34, 260, 68, 12); ctx.fill();
  ctx.strokeStyle = team.color; ctx.lineWidth = 3;
  roundRect(ctx, x - 130, y - 34, 260, 68, 12); ctx.stroke();
  ctx.fillStyle = team.color;
  ctx.beginPath(); ctx.arc(x - 92, y, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(team.short, x - 92, y + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(team.name, x - 60, y - 8);
  ctx.font = '13px Arial, sans-serif';
  ctx.fillStyle = tag === 'YOU' ? '#4ade80' : '#fca5a5';
  ctx.fillText(tag === 'YOU' ? 'YOU — attack right' : 'CPU — attack left', x - 60, y + 14);
}

// The stadium: stands and crowd around the pitch, floodlights, striped grass,
// line markings and the two goals. The crowd is a seeded dot field whose
// bounce follows the match excitement, so goals make the stands erupt.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROWD_COLORS = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#fb923c', '#a78bfa', '#facc15'];

export function makeCrowd(seed) {
  const rng = mulberry32(seed);
  const dots = [];
  // Stands ring: top, bottom, left, right bands around the pitch.
  const bands = [
    { x0: 30, y0: 18, x1: 1250, y1: 84 },
    { x0: 30, y0: 636, x1: 1250, y1: 702 },
    { x0: 30, y0: 84, x1: 84, y1: 636 },
    { x0: 1196, y0: 84, x1: 1250, y1: 636 },
  ];
  for (const b of bands) {
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    const n = Math.floor((w * h) / 130);
    for (let i = 0; i < n; i++) {
      dots.push({
        x: b.x0 + rng() * w,
        y: b.y0 + rng() * h,
        r: 2.4 + rng() * 2.2,
        color: CROWD_COLORS[(rng() * CROWD_COLORS.length) | 0],
        phase: rng() * Math.PI * 2,
        speed: 6 + rng() * 6,
      });
    }
  }
  return dots;
}

export function drawStadium(ctx, crowd, time, excitement) {
  // Arena surround.
  ctx.fillStyle = '#0d1f16';
  ctx.fillRect(0, 0, 1280, 720);
  // Stand base.
  ctx.fillStyle = '#1c2b23';
  roundRect(ctx, 22, 10, 1236, 700, 18); ctx.fill();
  ctx.fillStyle = '#223528';
  roundRect(ctx, 30, 18, 1220, 684, 14); ctx.fill();
  // Crowd dots, bouncing with excitement.
  for (const d of crowd) {
    const jump = excitement * Math.abs(Math.sin(time * d.speed + d.phase)) * 7;
    ctx.fillStyle = d.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath(); ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight glow in the four corners.
  const glow = ctx.createRadialGradient(70, 60, 10, 70, 60, 260);
  glow.addColorStop(0, 'rgba(255,250,205,0.20)');
  glow.addColorStop(1, 'rgba(255,250,205,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 340, 320);
  const glow2 = ctx.createRadialGradient(1210, 60, 10, 1210, 60, 260);
  glow2.addColorStop(0, 'rgba(255,250,205,0.20)');
  glow2.addColorStop(1, 'rgba(255,250,205,0)');
  ctx.fillStyle = glow2; ctx.fillRect(940, 0, 340, 320);
  const glow3 = ctx.createRadialGradient(70, 660, 10, 70, 660, 260);
  glow3.addColorStop(0, 'rgba(255,250,205,0.16)');
  glow3.addColorStop(1, 'rgba(255,250,205,0)');
  ctx.fillStyle = glow3; ctx.fillRect(0, 400, 340, 320);
  const glow4 = ctx.createRadialGradient(1210, 660, 10, 1210, 660, 260);
  glow4.addColorStop(0, 'rgba(255,250,205,0.16)');
  glow4.addColorStop(1, 'rgba(255,250,205,0)');
  ctx.fillStyle = glow4; ctx.fillRect(940, 400, 340, 320);
}

export function drawPitch(ctx, pitch) {
  const { x0, y0, x1, y1 } = pitch;
  const w = x1 - x0, h = y1 - y0;
  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(x0 + (w / stripes) * i, y0, w / stripes + 1, h);
  }
  // Touchline glow edge.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, w, h);
  // Line markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, w, h);
  ctx.beginPath(); ctx.moveTo((x0 + x1) / 2, y0); ctx.lineTo((x0 + x1) / 2, y1); ctx.stroke();
  ctx.beginPath(); ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath(); ctx.arc((x0 + x1) / 2, (y0 + y1) / 2, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes and six-yard boxes.
  const boxW = 150, boxH = 300, sixW = 62, sixH = 170;
  const cy = (y0 + y1) / 2;
  ctx.strokeRect(x0, cy - boxH / 2, boxW, boxH);
  ctx.strokeRect(x0, cy - sixH / 2, sixW, sixH);
  ctx.strokeRect(x1 - boxW, cy - boxH / 2, boxW, boxH);
  ctx.strokeRect(x1 - sixW, cy - sixH / 2, sixW, sixH);
  // Penalty spots and arcs.
  ctx.beginPath(); ctx.arc(x0 + 108, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x1 - 108, cy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x0 + 108, cy, 62, -Math.PI / 3.2, Math.PI / 3.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x1 - 108, cy, 62, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2); ctx.stroke();
  // Corner arcs.
  for (const [cx, cy2, a0] of [[x0, y0, 0], [x1, y0, Math.PI / 2], [x1, y1, Math.PI], [x0, y1, -Math.PI / 2]]) {
    ctx.beginPath(); ctx.arc(cx, cy2, 16, a0, a0 + Math.PI / 2); ctx.stroke();
  }
}

export function drawGoals(ctx, pitch) {
  const { x0, x1, mouthTop, mouthBottom } = pitch;
  const depth = 26;
  for (const side of ['left', 'right']) {
    const gx = side === 'left' ? x0 - depth : x1;
    // Net: white mesh on a dark frame.
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.fillRect(gx, mouthTop, depth, mouthBottom - mouthTop);
    ctx.strokeStyle = 'rgba(100,116,139,0.9)';
    ctx.lineWidth = 1;
    for (let y = mouthTop; y <= mouthBottom; y += 9) {
      ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + depth, y); ctx.stroke();
    }
    for (let x = gx; x <= gx + depth; x += 9) {
      ctx.beginPath(); ctx.moveTo(x, mouthTop); ctx.lineTo(x, mouthBottom); ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(side === 'left' ? x0 - 4 : x1, mouthTop - 4, 5, 9);
    ctx.fillRect(side === 'left' ? x0 - 4 : x1, mouthBottom - 5, 5, 9);
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Synthesised sound effects with WebAudio — no audio files, no network.
// The context is created lazily on the first user gesture; every call is safe before that.
let ctx = null;
let master = null;

export function ensureAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* audio is optional */ }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

function noiseBurst(dur, vol, filterFreq, type = 'bandpass') {
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = filterFreq; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  } catch { /* ignore */ }
}

export const sfx = {
  // Boot of the ball: thump scales with power.
  kick(power = 0.5) {
    tone(160 + power * 60, 0.12, 'sine', 0.5 + power * 0.4, 55);
    noiseBurst(0.07, 0.25 + power * 0.3, 900);
  },
  pass() { tone(220, 0.08, 'sine', 0.3, 90); noiseBurst(0.05, 0.15, 1400); },
  bounce() { tone(120, 0.06, 'sine', 0.18, 70); },
  tackle() { noiseBurst(0.12, 0.35, 500); tone(90, 0.1, 'triangle', 0.3, 50); },
  // Referee whistle: two blasts, or one short blast.
  whistle(blasts = 1) {
    if (!ctx) return;
    for (let i = 0; i < blasts; i++) {
      const delay = i * 0.35;
      setTimeout(() => {
        if (!ctx) return;
        try {
          const t = ctx.currentTime;
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = 'square';
          o.frequency.setValueAtTime(2350, t);
          const lfo = ctx.createOscillator();
          lfo.frequency.value = 28;
          const lg = ctx.createGain(); lg.gain.value = 180;
          lfo.connect(lg); lg.connect(o.frequency);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
          g.gain.setValueAtTime(0.16, t + 0.22);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
          o.connect(g); g.connect(master);
          o.start(t); lfo.start(t); o.stop(t + 0.32); lfo.stop(t + 0.32);
        } catch { /* ignore */ }
      }, delay * 1000);
    }
  },
  // Crowd roar: swelling filtered noise.
  cheer() {
    noiseBurst(1.8, 0.55, 800, 'bandpass');
    noiseBurst(1.2, 0.3, 2400, 'highpass');
  },
  // Goal horn: three-note stadium horn.
  horn() {
    tone(220, 0.7, 'sawtooth', 0.22, 220);
    tone(277, 0.7, 'sawtooth', 0.18, 277);
    tone(330, 0.7, 'sawtooth', 0.18, 330);
  },
  click() { tone(660, 0.05, 'square', 0.12, 520); },
};

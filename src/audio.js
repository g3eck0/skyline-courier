// All sound is synthesised: a sequenced score plus one-shot effects.
let ctx, master, music, noise, step = 0, next = 0, level = 0.4, on = true;

export function unlock() {
  if (ctx) return ctx.resume();
  ctx = new AudioContext();
  master = ctx.createDynamicsCompressor();
  const out = ctx.createGain();
  out.gain.value = 0.7;
  master.connect(out).connect(ctx.destination);
  music = ctx.createGain();
  music.gain.value = 0.42;
  music.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  next = ctx.currentTime + 0.1;
  setInterval(schedule, 60);
}
export const setIntensity = v => { level = v; };
export function toggleSound() { on = !on; if (ctx) on ? ctx.resume() : ctx.suspend(); return on; }

const hz = n => 440 * 2 ** ((n - 69) / 12);
function tone(freq, at, len, { type = 'sine', gain = 0.2, to, cut, bus = master, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  let tail = o;
  if (cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; tail = o.connect(f); }
  tail.connect(g).connect(bus);
  o.start(at);
  o.stop(at + len + 0.05);
}
function hiss(at, len, { from = 800, to = 800, q = 1, gain = 0.2, type = 'bandpass', bus = master, attack = 0.01 } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  s.connect(f).connect(g).connect(bus);
  s.start(at, Math.random());
  s.stop(at + len + 0.05);
}

// D minor to B flat, F, C: wide pads, a pulsing bass and an arpeggio that thickens as the shift heats up
const CHORDS = [[50, 57, 62, 65, 69], [46, 53, 62, 65, 70], [53, 57, 60, 65, 72], [48, 55, 60, 64, 67]];
function schedule() {
  if (ctx.state !== 'running') return;
  if (next < ctx.currentTime - 0.5) next = ctx.currentTime + 0.05;
  const beat = 60 / 112 / 4;
  while (next < ctx.currentTime + 0.2) {
    const bar = Math.floor(step / 32) % 4, s = step % 32, ch = CHORDS[bar], t = next;
    if (s === 0) for (const n of ch) { tone(hz(n), t, beat * 34, { type: 'sawtooth', gain: 0.035, cut: 500 + 900 * level, bus: music, attack: 0.7 }); tone(hz(n) * 1.004, t, beat * 34, { type: 'sawtooth', gain: 0.03, cut: 450 + 700 * level, bus: music, attack: 0.9 }); }
    if (s % 4 === 2 || (level > 0.6 && s % 4 === 3)) tone(hz(ch[0] - 12), t, beat * 1.8, { type: 'square', gain: 0.10, cut: 260 + 500 * level, bus: music });
    if (level > 0.3) tone(hz(ch[1 + ((step * 3) % 4)] + (s % 8 > 4 ? 12 : 0)), t, beat * 2.4, { type: 'triangle', gain: 0.035 + 0.05 * level, bus: music });
    if (level > 0.45 && s % 8 === 0) tone(150, t, 0.28, { to: 38, gain: 0.55, bus: music });
    if (level > 0.45 && s % 16 === 8) hiss(t, 0.2, { from: 1900, to: 900, gain: 0.2, bus: music });
    if (level > 0.55 && s % 2 === 0) hiss(t, 0.04, { from: 8000, to: 9000, gain: 0.06, type: 'highpass', bus: music });
    next += beat;
    step++;
  }
}

const FX = {
  pick: t => { tone(520, t, 0.09, { type: 'square', gain: 0.08 }); tone(780, t + 0.06, 0.12, { type: 'square', gain: 0.07 }); },
  place: t => { tone(110, t, 0.16, { to: 60, gain: 0.5 }); tone(660, t + 0.04, 0.2, { gain: 0.12 }); },
  route: t => { hiss(t, 0.7, { from: 300, to: 2600, q: 5, gain: 0.25 }); tone(220, t, 0.6, { to: 660, gain: 0.06, type: 'sawtooth', cut: 1200 }); },
  call: t => { tone(440, t, 0.1, { gain: 0.12 }); tone(587, t + 0.1, 0.16, { gain: 0.12 }); },
  dock: t => { hiss(t, 0.5, { from: 1800, to: 200, gain: 0.2 }); tone(90, t, 0.3, { to: 50, gain: 0.35 }); },
  launch: t => { hiss(t, 1.9, { from: 180, to: 3800, q: 0.8, gain: 0.45, attack: 0.25 }); tone(60, t, 1.6, { to: 190, type: 'sawtooth', gain: 0.22, cut: 700, attack: 0.2 }); },
  paid: t => [659, 784, 988, 1319].forEach((f, i) => tone(f, t + i * 0.07, 0.35, { type: 'triangle', gain: 0.16 })),
  bad: t => { tone(196, t, 0.22, { type: 'sawtooth', gain: 0.16, cut: 900 }); tone(147, t + 0.18, 0.4, { type: 'sawtooth', gain: 0.16, cut: 900 }); },
  hit: t => { hiss(t, 0.45, { from: 900, to: 90, gain: 0.7, type: 'lowpass' }); tone(120, t, 0.35, { to: 35, gain: 0.6 }); },
  alert: t => [880, 660, 880].forEach((f, i) => tone(f, t + i * 0.13, 0.12, { type: 'square', gain: 0.07, cut: 2500 })),
  boom: t => { tone(82, t, 2.4, { to: 27, gain: 0.95 }); hiss(t, 1.8, { from: 420, to: 45, gain: 0.7, type: 'lowpass' }); tone(hz(38), t, 3, { type: 'sawtooth', gain: 0.16, cut: 330 }); },
  rise: t => hiss(t, 2.4, { from: 200, to: 6000, q: 2, gain: 0.25, attack: 2.2 }),
  whoosh: t => hiss(t, 0.9, { from: 2400, to: 160, q: 1.2, gain: 0.4, attack: 0.22 }),
  ui: t => tone(740, t, 0.05, { type: 'square', gain: 0.05 }),
  step: t => hiss(t, 0.05, { from: 700, to: 300, gain: 0.07 }),
};
export function sfx(name) { if (ctx?.state === 'running') FX[name](ctx.currentTime); }

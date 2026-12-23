// All sound is synthesised: rain bed, city hum, a slow synth line, and one-shots.
let ac, master, noise, rainGain, musicGain;
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function hiss(t, d, peak, type, f0, f1, q = 1) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, Math.min(.05, d * .2), peak, d); s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + d + .1); }
function tone(t, d, peak, type, f0, f1 = f0, out = master) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, .008, peak, d); o.connect(g).connect(out); o.start(t); o.stop(t + d + .1); }
const big = { S: 0, M: 1, L: 2, XL: 3 };
const play = {
  thud: (t, k) => { const b = big[k]; tone(t, .16 + b * .06, .16 + b * .09, 'sine', 130 - b * 22, 42); hiss(t, .08, .10 + b * .03, 'lowpass', 1400 - b * 250, 300); },
  drop: (t, k) => { const b = big[k]; tone(t, .10, .10 + b * .04, 'sine', 170 - b * 24, 60); hiss(t, .06, .07, 'lowpass', 1800, 400); },
  grab: (t, k) => { hiss(t, .09, .05, 'bandpass', 1600, 900, 1.5); if (big[k] > 1) tone(t, .35, .05, 'sawtooth', 70, 210); },
  arrive: t => { hiss(t, 3.6, .11, 'lowpass', 300, 900); tone(t, 3.4, .05, 'sawtooth', 62, 88); }, dock: t => { hiss(t, .5, .08, 'highpass', 3000, 1200); tone(t, .12, .07, 'square', 96, 60); },
  depart: t => { hiss(t, 2.4, .12, 'lowpass', 400, 1900); tone(t, 2.0, .06, 'sawtooth', 70, 190); }, haul: t => { hiss(t, 2.2, .13, 'lowpass', 260, 700); tone(t, 2, .07, 'sawtooth', 44, 58); },
  cash: t => [880, 1320, 1760].forEach((f, i) => tone(t + i * .055, .18, .035, 'triangle', f)), bonus: t => [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(t + i * .07, .28, .04, 'triangle', f)),
  bad: t => { tone(t, .25, .06, 'square', 190, 110); }, tap: t => tone(t, .05, .03, 'triangle', 900, 700), pick: t => tone(t, .07, .035, 'triangle', 620, 930),
  build: t => { for (let i = 0; i < 4; i++) hiss(t + i * .11, .07, .10, 'bandpass', 2400, 900, 3); }, stage: t => { [110, 165, 220, 330, 440].forEach((f, i) => tone(t + i * .13, 1.4, .06, 'sawtooth', f)); },
  alarm: t => { for (let i = 0; i < 3; i++) tone(t + i * .22, .16, .055, 'square', 740, 520); }, thunder: t => { hiss(t, 3.2, .34, 'lowpass', 420, 60); tone(t, 2.2, .14, 'sine', 58, 30); },
};
export function sound(name, arg) { if (ac?.state === 'running') play[name]?.(ac.currentTime + .005, arg); }
export function startAudio() {
  if (ac) return void ac.resume();
  try { ac = new AudioContext(); } catch { return; }
  master = ac.createGain(); master.gain.value = .8; const comp = ac.createDynamicsCompressor(); master.connect(comp).connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); rainGain = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .35; rainGain.gain.value = .02; s.connect(f).connect(rainGain).connect(master); s.start();
  musicGain = ac.createGain(); musicGain.gain.value = .5; const lp = ac.createBiquadFilter(), echo = ac.createDelay(1), fb = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 900; echo.delayTime.value = .46; fb.gain.value = .42; musicGain.connect(lp).connect(master); lp.connect(echo).connect(fb).connect(echo); fb.connect(master);
  const chords = [[55, 110, 164.8, 261.6], [43.65, 87.3, 174.6, 220], [65.4, 130.8, 196, 246.9], [49, 98, 146.8, 233.1]]; let bar = 0;
  const loop = () => { if (ac.state === 'running' && !document.hidden) { const t = ac.currentTime + .1, c = chords[bar++ % 4]; tone(t, 7, .10, 'sawtooth', c[0], c[0], musicGain); c.slice(1).forEach(h => tone(t, 7, .035, 'sawtooth', h * (1 + Math.random() * .003), h, musicGain)); for (let i = 0; i < 8; i++) if (Math.random() < .62) tone(t + i * .92, .8, .035, 'triangle', c[1 + Math.floor(Math.random() * 3)] * 2, undefined, musicGain); } setTimeout(loop, 7360); };
  loop();
}
export const weather = storm => { if (rainGain) rainGain.gain.setTargetAtTime(storm ? .07 : .02, ac.currentTime, 2); };
export function mute(m) { if (master) master.gain.value = m ? 0 : .8; }

// Rain and thunder are recordings (see assets/CREDITS.md). Everything else is synthesised: a slow synth line and one-shots.
import light from '../assets/rain_light.mp3'; import heavy from '../assets/rain_heavy.mp3';
import t0 from '../assets/thunder0.mp3'; import t1 from '../assets/thunder1.mp3'; import t2 from '../assets/thunder2.mp3';
import { settings } from './settings.js';

const PAD = .1; // seconds of overlap at both ends of a loop, see tools/sounds.py
let ac, master, noise, rain = [], sky, musicGain, claps = [], wet = 0;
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
  tip: (t, streak) => [880, 1320, 1760, 2640].forEach((f, i) => tone(t + i * .05, .2, .04, 'triangle', f * 2 ** (Math.min(10, streak) / 24))), // a good streak rings higher
  award: t => { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(t + i * .1, .5, .05, 'triangle', f); tone(t + i * .1, .5, .02, 'sawtooth', f / 2); }); [523, 659, 784, 1047].forEach(f => tone(t + .55, 1.6, .035, 'triangle', f)); hiss(t + .5, 1.2, .04, 'highpass', 5000, 9000); },
  bad: t => { tone(t, .25, .06, 'square', 190, 110); }, tap: t => tone(t, .05, .03, 'triangle', 900, 700), pick: t => tone(t, .07, .035, 'triangle', 620, 930),
  scan: t => tone(t, .08, .03, 'square', 1900), clap: t => hiss(t, .07, .16, 'bandpass', 1900, 1100, 1.2),
  build: t => { for (let i = 0; i < 4; i++) hiss(t + i * .11, .07, .10, 'bandpass', 2400, 900, 3); }, stage: t => { [110, 165, 220, 330, 440].forEach((f, i) => tone(t + i * .13, 1.4, .06, 'sawtooth', f)); },
  alarm: t => { for (let i = 0; i < 3; i++) tone(t + i * .22, .16, .055, 'square', 740, 520); }, thunder: t => { // a clap from somewhere else each time
    if (!claps.length) return; const b = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner(); b.buffer = claps[Math.floor(Math.random() * claps.length)]; b.playbackRate.value = .86 + Math.random() * .22; g.gain.value = .35 + Math.random() * .55; p.pan.value = Math.random() * 1.2 - .6; b.connect(g).connect(p).connect(sky); b.start(t);
  },
  ready: t => { tone(t, .16, .10, 'triangle', 660, 660); tone(t + .13, .30, .10, 'triangle', 990, 990); },
  lift: t => { tone(t, 2.2, .05, 'sine', 180, 420); tone(t, 2.2, .025, 'triangle', 362, 846); hiss(t, 2.1, .03, 'bandpass', 500, 1400, 2); },
};
export function sound(name, arg) { if (ac?.state === 'running') play[name]?.(ac.currentTime + .005, arg); }
export function startAudio() {
  if (ac) return void ac.resume();
  try { ac = new AudioContext(); } catch { return; }
  const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  [master, sky, musicGain] = [0, 0, 0].map(() => { const g = ac.createGain(); g.connect(comp); return g; });
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const read = b => ac.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  Promise.all([light, heavy].map(read)).then(all => { rain = all.map(b => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = PAD; s.loopEnd = b.duration - PAD; g.gain.value = 0; s.connect(g).connect(sky); s.start(0, PAD); return g; }); weather(wet); });
  Promise.all([t0, t1, t2].map(read)).then(all => { claps = all; });
  const band = ac.createGain(); band.gain.value = .5; const lp = ac.createBiquadFilter(), echo = ac.createDelay(1), fb = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 900; echo.delayTime.value = .46; fb.gain.value = .42; band.connect(lp).connect(musicGain); lp.connect(echo).connect(fb).connect(echo); fb.connect(musicGain); volumes();
  const chords = [[55, 110, 164.8, 261.6], [43.65, 87.3, 174.6, 220], [65.4, 130.8, 196, 246.9], [49, 98, 146.8, 233.1]]; let bar = 0;
  const loop = () => { if (ac.state === 'running' && !document.hidden) { const t = ac.currentTime + .1, c = chords[bar++ % 4]; tone(t, 7, .10, 'sawtooth', c[0], c[0], band); c.slice(1).forEach(h => tone(t, 7, .035, 'sawtooth', h * (1 + Math.random() * .003), h, band)); for (let i = 0; i < 8; i++) if (Math.random() < .62) tone(t + i * .92, .8, .035, 'triangle', c[1 + Math.floor(Math.random() * 3)] * 2, undefined, band); } setTimeout(loop, 7360); };
  loop();
}
/** 0 dry, about a third for a shower, 1 for a storm. */
export function weather(w) { wet = w; rain.forEach((g, i) => g.gain.setTargetAtTime(i ? Math.max(0, w - .4) * 1.5 : Math.min(1, w * 2.4) * (w > .9 ? .5 : .9), ac.currentTime, 2.5)); }
/** Set every bus from the saved settings, 0 to 4 each. */
export function volumes() { if (!ac) return; for (const [g, k, top] of [[master, 'effects', .8], [musicGain, 'music', 1], [sky, 'weather', 1]]) g.gain.setTargetAtTime(top * (settings[k] / 4) ** 1.6, ac.currentTime, .05); }

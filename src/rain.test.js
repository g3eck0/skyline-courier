import test from 'node:test';
import assert from 'node:assert/strict';
import { rainLoop } from './rain.js';

const RATE = 44100, rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const peaky = x => { const m = rms(x); return x.reduce((s, v) => s + (v / m) ** 4, 0) / x.length; }; // 3 for steady noise, higher when separate drops stand out
test('rain is made of drops, not steady hiss, and loops without a click', () => {
  for (const [name, rate, murmur] of [['light', 150, .35], ['storm', 800, .6]]) {
    const t = performance.now(), [l, r] = rainLoop(RATE, 6, rate, murmur), ms = performance.now() - t;
    let same = 0, step = 0; for (let i = 0; i < l.length; i++) { same += l[i] * r[i]; if (i) step += Math.abs(l[i] - l[i - 1]); }
    console.log(name, 'peakiness', peaky(l).toFixed(1), 'left/right alike', (same / l.length / rms(l) / rms(r)).toFixed(2), 'made in', ms.toFixed(0), 'ms');
    assert.ok(l.every(Number.isFinite) && Math.abs(rms(l) - .1) < .02);
    assert.ok(peaky(l) > 5);
    assert.ok(Math.abs(l[0] - l[l.length - 1]) < .25);
  }
});

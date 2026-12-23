// Rain made of separate drops: small ticks on glass and metal, a few round plinks in puddles, and a low murmur from the street far below.
/** A seamless stereo loop at an even loudness. perSec sets how heavy the rain is. */
export function rainLoop(rate, secs, perSec, murmur, rnd = Math.random) {
  const n = Math.round(rate * secs), out = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < perSec * secs; i++) {
    const puddle = rnd() < .05, at = Math.floor(rnd() * n), pan = rnd(), far = rnd() ** 5; // most drops are far off, a few land close by
    const f = puddle ? 500 + 1100 * rnd() : 1300 * 4.5 ** rnd(), fade = puddle ? .010 + .018 * rnd() : .0012 + .0035 * rnd(), amp = (.04 + far) * (puddle ? .55 : 1);
    const len = Math.floor(fade * 6 * rate), l = amp * Math.cos(pan * 1.57), r = amp * Math.sin(pan * 1.57), up = puddle ? 9 : 0; let turn = 0;
    for (let k = 0; k < len; k++) {
      const t = k / rate; turn += 6.2832 * f * (1 + up * t) / rate; // a bubble closing in a puddle rises in pitch
      const v = Math.min(1, t / .0004) * Math.exp(-t / fade) * (Math.sin(turn) + (puddle || t > .002 ? 0 : (rnd() - .5) * 1.4)), j = (at + k) % n;
      out[0][j] += v * l; out[1][j] += v * r;
    }
  }
  for (const ch of out) {
    const hiss = new Float32Array(n).map(() => rnd() - .5), k = 1 - Math.exp(-6.2832 * 420 / rate), low = new Float32Array(n); let a = 0, b = 0;
    for (let i = 0; i < n * 2; i++) { a += (hiss[i % n] - a) * k; b += (a - b) * k; low[i % n] = b; } // twice round, so the ends meet
    const rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / n), g = murmur * rms(ch) / rms(low);
    for (let i = 0; i < n; i++) ch[i] += low[i] * g;
    const even = .1 / rms(ch); for (let i = 0; i < n; i++) ch[i] = Math.max(-1, Math.min(1, ch[i] * even));
  }
  return out;
}

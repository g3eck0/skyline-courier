// Shared by the tests.
import { settle } from './landing.js';

export const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** n boxes tipped in at each door: { x, z, yaw, size }, first those at the back. */
export const litter = (n, seed = 1, mix = ['S', 'M', 'L', 'XL', 'M']) => { const rnd = seeded(seed); return [0, 1].flatMap(k => { const out = []; for (let i = 0; i < n; i++) { const size = mix[(i + k * n) % mix.length]; out.push({ ...settle(size, k, out, undefined, rnd), size }); } return out; }); };

// Where a box tipped in from the alley comes to rest: anywhere, at any angle, as long as every box there can still be got at.
import { SIZES } from './sim.js';
import { PENS, WALLS } from './layout.js';
import { near2, standable, touches, rigHits, RIG } from './nav.js';

const C = .2, R = .29, GAP = .05, REACH = .33, HEAVY = RIG.far; // C, R: the grid findPath() uses, and what it takes to squeeze past. REACH, HEAVY: from the middle of a person to the near side of a box, by hand and with a lifter
const spin = (x, z, yaw, m) => ({ x: x - Math.sin(yaw) * m, z: z - Math.cos(yaw) * m });
const solid = b => { const [w, h, d] = SIZES[b.size].dims; return { x: b.x, z: b.z, hx: w / 2, hz: d / 2, yaw: b.yaw, top: h }; };

/** How many of these boxes nobody could walk up to from the aisle and take, with nothing else moved first. */
export function shutIn(boxes, k, solids = WALLS) {
  const pen = PENS[k], all = boxes.map(solid), rest = solids.filter(o => !o.moves), X = pen.x0 - .2, Z = Math.round(pen.z0 / C) * C - 1, W = Math.round((pen.x1 + .8 - X) / C), H = Math.round((pen.z1 + 1 - Z) / C) + 1;
  const open = new Uint8Array(W * H), at = n => ({ x: X + n % W * C, z: Z + Math.floor(n / W) * C }), todo = [], free = n => standable(at(n), rest, R) && standable(at(n), all, R), add = n => { if (open[n]) return; open[n] = free(n) ? 1 : 2; if (open[n] === 1) todo.push(n); };
  for (let j = 0; j < H; j++) add(j * W + W - 1);
  while (todo.length) { const n = todo.pop(), x = n % W; if (x) add(n - 1); if (x < W - 1) add(n + 1); if (n >= W) add(n - W); if (n < W * (H - 1)) add(n + W); }
  // the same cell findPath() would head for: if that's in a pocket, there's no way there
  const way = p => { let best = -1, low = 9; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = Math.round((p.x - X) / C) + i, z = Math.round((p.z - Z) / C) + j, n = z * W + x, d = Math.hypot(X + x * C - p.x, Z + z * C - p.z); if (x >= 0 && z >= 0 && x < W && z < H && d < low && (open[n] === 1 || !open[n] && free(n))) { low = d; best = n; } } return open[best] === 1; };
  return boxes.filter((b, i) => {
    const others = [...rest, ...all.filter((_, j) => j !== i)], { need, dims } = SIZES[b.size], off = (need ? HEAVY : REACH) + dims[2] / 2;
    return ![b.yaw, b.yaw + Math.PI].some(yaw => { const p = spin(b.x, b.z, yaw, off); return (need ? [0, .12, .5].every(m => !rigHits({ ...spin(b.x, b.z, yaw, off + m), yaw }, others, { half: RIG.half[need], low: true }, .08)) : standable({ ...p, yaw }, others)) && way(need ? spin(b.x, b.z, yaw, off + .12) : p); });
  }).length;
}
/** k: which door. others: { x, z, yaw, size } of the boxes there. solids: whatever else is in the way, now with people. Returns { x, z, yaw }. */
export function settle(size, k, others, solids = WALLS, rnd = Math.random) {
  const pen = PENS[k], [w, , d] = SIZES[size].dims, all = [...solids, ...others.map(solid)], was = shutIn(others, k, solids); let best = null, low = 1e9;
  for (let i = 0; i < 120 && low > 0; i++) {
    const yaw = (rnd() - .5) * Math.PI, c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), hx = (w * c + d * s) / 2, hz = (w * s + d * c) / 2;
    const p = { x: pen.x0 + hx + rnd() * (pen.x1 - pen.x0 - 2 * hx), z: pen.z0 + hz + rnd() * (pen.z1 - pen.z0 - 2 * hz), yaw }, on = all.filter(o => touches(p.x, p.z, w / 2 + GAP, d / 2 + GAP, yaw, o)).length;
    const cost = on ? 100 * on : shutIn([...others, { ...p, size }], k, solids) - was; if (cost < low) { low = cost; best = p; }
  }
  return best; // shortcut: on an overfull floor it may shut a box in, or touch one, until others are gone
}

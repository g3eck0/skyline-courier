// A* on a 0.2 m grid round whatever is standing on the floor.
const X0 = -6.8, Z0 = -4.8, W = 82, H = 81, C = .2;
const cx = x => Math.round((x - X0) / C), cz = z => Math.round((z - Z0) / C);

export const near2 = (o, x, z) => { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), dx = x - o.x, dz = z - o.z; return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - o.hx), Math.max(0, Math.abs(s * dx + c * dz) - o.hz)); };
/** With a yaw: to bend down there as well, which takes room for the knees on either side. */
export const standable = (p, solids, r = .27) => !solids.some(o => near2(o, p.x, p.z) < r || p.yaw !== undefined && touches(p.x + Math.sin(p.yaw) * .1, p.z + Math.cos(p.yaw) * .1, .5, .2, p.yaw, o));

/** Someone r wide can walk straight from a to b. */
export const lineClear = (a, b, solids, r) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .12); for (let i = 1; i < n; i++) if (!standable({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }, solids, r)) return false; return true; };
/** Walking along (ux, uz) with d metres to go to the next corner: how fast to step aside (metres a second, to the left if positive) and what's left of the pace, so that people pass each other without stopping. Both give half the room, each to their own right when they meet head on. Whoever is at work, or has a machine or trolley in hand, stays on their line and is walked round. */
export function dodge(me, people, fixed, ux, uz, d) {
  let side = 0, pace = 1, near = null, soon = 1.5, gap = 9; const v = Math.max(me.speed, .8);
  for (const w of people) {
    const big = w.rig || w.trolley, reach = big ? .75 : 0;
    const dx = w.pos.x + Math.sin(w.yaw) * reach - me.pos.x, dz = w.pos.z + Math.cos(w.yaw) * reach - me.pos.z, far = Math.hypot(dx, dz), ahead = dx * ux + dz * uz, need = big ? .95 : w.box || me.box ? .7 : .62; if (far > 3.6 || ahead < -.05 || ahead > d + need) continue;
    const rx = ux * v - w.vel.x, rz = uz * v - w.vel.z, t = Math.max(0, (dx * rx + dz * rz) / (rx * rx + rz * rz || 1)); if (t > 1.5) continue; // when they'd be closest, and how far apart then
    const mx = dx - rx * t, mz = dz - rz * t, miss = Math.hypot(mx, mz); if (miss >= need) continue;
    const left = mx * uz - mz * ux, hard = (need - miss) / Math.max(t, .3); /* the other's own step aside is in vel, so between them they make up just what's missing */ side += (left > .06 ? -1 : left < -.06 ? 1 : -1) * hard;
    if (t < soon) { soon = t; near = w; gap = miss; } const same = (w.vel.x * ux + w.vel.z * uz) / (w.speed || 1); if (same > .7 && w.speed > .05 && (ahead > .04 || me.rank > w.rank)) pace = Math.min(pace, Math.max(.1, Math.min(1, (far - .3) / .45))); // behind someone going the same way
    if (w.speed > .05 && !big && me.rank > w.rank && Math.abs(same) < .7) pace = Math.min(pace, .6); // crossing: the later arrival lets the other go first
  }
  if (!near) return null; side = Math.max(-1.1, Math.min(1.1, side)); const solids = fixed(), open = s => [[.05, .12], [.35, .2]].every(([f, k]) => standable({ x: me.pos.x + uz * s * k + ux * Math.min(f, d), z: me.pos.z - ux * s * k + uz * Math.min(f, d) }, solids, me.box ? .27 : .24));
  if (!open(Math.sign(side))) { if (open(-Math.sign(side))) side = -side; else { side = 0; if (soon < .7 && gap < .4 && !(me.push > 0) && (near.speed < .05 || near.rig || near.trolley || near.rank < me.rank)) pace = 0; } } // no room on either side: one of the two waits
  return { side, pace };
}
/** solids: [{ x, z, hx, hz, yaw }]. Returns waypoints after `from`, ending exactly at `to`, or null. */
export function findPath(from, to, solids, r) {
  const hit = (x, z, m = r) => solids.some(o => near2(o, x, z) < m);
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .08); for (let i = 1; i < n; i++) if (hit(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, r - .02)) return false; return true; };
  if (clear(from, to)) return [to];
  const free = (x, z) => x >= 0 && z >= 0 && x < W && z < H && !hit(X0 + x * C, Z0 + z * C);
  // start and goal may touch what's being picked up, so begin from the nearest free cell
  const near = p => { let best = null, bd = 9; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = cx(p.x) + i, z = cz(p.z) + j, d = Math.hypot(X0 + x * C - p.x, Z0 + z * C - p.z); if (d < bd && free(x, z)) { bd = d; best = [x, z]; } } return best; };
  const s = near(from), g = near(to);
  if (!s || !g) return null;
  const id = (x, z) => z * W + x, goal = id(...g), cost = new Float64Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), open = [[0, ...s]], ok = new Map(), done = new Set(); // cost in full precision: rounded, an equal way round looks shorter and is searched again and again
  cost[id(...s)] = 0;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [, x, z] = open.splice(k, 1)[0], me = id(x, z);
    if (done.has(me)) continue; done.add(me);
    if (me === goal) {
      const pts = [to];
      for (let i = goal; i >= 0; i = prev[i]) pts.push({ x: X0 + (i % W) * C, z: Z0 + Math.floor(i / W) * C });
      pts.reverse();
      const out = [];
      let at = from;
      while (at !== to) { let j = pts.length - 1; while (j > 0 && !clear(at, pts[j])) j--; at = pts[j]; out.push(at); pts.splice(0, j + 1); if (!pts.length && at !== to) { out.push(to); break; } }
      return out;
    }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue;
      const nx = x + i, nz = z + j, n = id(nx, nz);
      if (!ok.has(n)) ok.set(n, free(nx, nz));
      if (!ok.get(n)) continue;
      const c = cost[me] + Math.hypot(i, j);
      if (c < cost[n]) { cost[n] = c; prev[n] = me; open.push([c + Math.hypot(nx - g[0], nz - g[1]), nx, nz]); }
    }
  }
  return null;
}

// ------------------------------------------------------------------ with a lifter: a long shape that turns, so position and heading are planned together
/** Shape ahead of the person: the machine from its handle to the clamp, then the load, which travels at head height and passes over low things. */
export const RIG = { near: .40, far: 1.065, low: .70, carry: 1.42, half: { dolly: .31, grav: .40 } };
const N = 16, TURN = 2 * Math.PI / N, GAP = .03, Z1 = -4.7, H2 = 86, bend = a => Math.atan2(Math.sin(a), Math.cos(a));

/** Does a rectangle (centre x z, half width, half length, heading) touch a solid? Separating axes. */
export function touches(x, z, hx, hz, yaw, o) {
  const dx = o.x - x, dz = o.z - z, b = o.yaw || 0; if (Math.hypot(dx, dz) > Math.hypot(hx, hz) + Math.hypot(o.hx, o.hz)) return false;
  const s = Math.sin(yaw), c = Math.cos(yaw), t = Math.sin(b), d = Math.cos(b), same = Math.abs(c * d + s * t), cross = Math.abs(s * d - c * t);
  return Math.abs(dx * c - dz * s) < hx + o.hx * same + o.hz * cross && Math.abs(dx * s + dz * c) < hz + o.hx * cross + o.hz * same
    && Math.abs(dx * d - dz * t) < o.hx + hx * same + hz * cross && Math.abs(dx * t + dz * d) < o.hz + hx * cross + hz * same;
}
/** Smallest first: entries are [value, what]. */
function queue() {
  const heap = [];
  return {
    push(e) { let i = heap.push(e) - 1; while (i) { const u = (i - 1) >> 1; if (heap[u][0] <= e[0]) break; heap[i] = heap[u]; i = u; } heap[i] = e; },
    pop() { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= e[0]) break; heap[i] = heap[k]; i = k; } heap[i] = e; } return top; },
  };
}
/** rig: { half, load: [width, depth] or null, low: the clamp is down, so it can't pass over anything, far: how far ahead it reaches when it isn't a lifter } */
export function rigHits(p, solids, rig, gap = GAP) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), far = rig.far || RIG.far, mid = (RIG.near + far) / 2, at = f => [p.x + s * f, p.z + c * f];
  return solids.some(o => (!o.over && near2(o, p.x, p.z) < .25 + gap) || ((o.top ?? 9) > (rig.low ? .02 : RIG.low) && touches(...at(mid), rig.half + gap, (far - RIG.near) / 2 + (rig.low && !rig.far ? 0 : gap), p.yaw, o))
    || (rig.load && (o.top ?? 9) > RIG.carry && touches(...at(RIG.far + rig.load[1] / 2), rig.load[0] / 2 + gap, rig.load[1] / 2 + gap, p.yaw, o)));
}
// walking forwards is easiest, then sideways, then backwards
const effort = (a, b) => { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), turn = bend(b.yaw - a.yaw); return d * (1 + .6 * (1 - Math.cos(d < 1e-6 ? 0 : bend(Math.atan2(dx, dz) - a.yaw - turn / 2)))) + .45 * Math.abs(turn); };
export function rigClear(a, b, solids, rig) { const turn = bend(b.yaw - a.yaw), n = Math.ceil(Math.max(Math.hypot(b.x - a.x, b.z - a.z) / .07, Math.abs(turn) / .07)); for (let i = 1; i <= n; i++) if (rigHits({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n, yaw: a.yaw + turn * i / n }, solids, rig)) return false; return true; }
/** Poses { x, z, yaw } from one to the other, or null. A generator, so a long search is spread over several frames. */
export function* planRig(from, to, solids, rig) {
  if (rigClear(from, to, solids, rig) && effort(from, to) < Math.hypot(to.x - from.x, to.z - from.z) * 1.15 + .8) return [to];
  const pose = n => ({ x: X0 + n % W * C, z: Z1 + Math.floor(n / W) % H2 * C, yaw: Math.floor(n / W / H2) * TURN }), id = (x, z, a) => (a * H2 + z) * W + x, ok = new Map();
  const free = n => { let f = ok.get(n); if (f === undefined) ok.set(n, f = !rigHits(pose(n), solids, rig)); return f; };
  const near = p => { let best = -1, bd = 1e9; const cx = Math.round((p.x - X0) / C), cz = Math.round((p.z - Z1) / C), ca = Math.round(p.yaw / TURN); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -1; k <= 1; k++) { const x = cx + i, z = cz + j; if (x < 0 || z < 0 || x >= W || z >= H2) continue; const n = id(x, z, ((ca + k) % N + N) % N), q = pose(n), d = Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(bend(q.yaw - p.yaw)) * .5; if (d < bd && free(n) && rigClear(p, q, solids, rig)) { bd = d; best = n; } } return best; };
  const s = near(from), g = near(to); if (s < 0 || g < 0) return null;
  // how far it still is on foot, round everything: without that it would search every dead end between the racks
  const way = new Float64Array(W * H2).fill(Infinity), shut = new Uint8Array(W * H2), walk = queue(); { const c = g % (W * H2); way[c] = 0; walk.push([0, c]); }
  for (let e; (e = walk.pop());) { const [d, n] = e, x = n % W, z = Math.floor(n / W); if (d > way[n]) continue; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const u = x + i, v = z + j, m = v * W + u, c = d + Math.hypot(i, j) * C; if (u < 0 || v < 0 || u >= W || v >= H2 || c >= way[m] - 1e-9 || (shut[m] ||= solids.some(o => !o.over && near2(o, X0 + u * C, Z1 + v * C) < .25 + GAP) ? 2 : 1) > 1) continue; way[m] = c; walk.push([c, m]); } }
  yield; if (way[s % (W * H2)] === Infinity) return null;
  const end = pose(g), guess = (p, n) => way[n % (W * H2)] + .45 * Math.abs(bend(p.yaw - end.yaw)), cost = new Map([[s, 0]]), prev = new Map(), done = new Set(), open = queue(); open.push([guess(pose(s), s), s]);
  for (let e; (e = open.pop());) {
    const n = e[1]; if (done.has(n)) continue; done.add(n); if (done.size % 100 === 0) yield;
    if (n === g) {
      const pts = [to]; for (let q = g; q !== undefined; q = prev.get(q)) pts.push(pose(q)); pts.push(from); pts.reverse();
      const out = [], sum = [0]; for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + effort(pts[i - 1], pts[i]));
      for (let i = 0; i < pts.length - 1;) { let j = pts.length - 1; while (j > i + 1 && !(effort(pts[i], pts[j]) <= (sum[j] - sum[i]) * 1.05 + .02 && rigClear(pts[i], pts[j], solids, rig))) j--; out.push(pts[j]); i = j; yield; }
      return out;
    }
    const x = n % W, z = Math.floor(n / W) % H2, a = Math.floor(n / W / H2), p = pose(n), step = m => { if (done.has(m) || !free(m)) return; const c = cost.get(n) + effort(p, pose(m)); if (c < (cost.get(m) ?? 1e9) - 1e-9 && rigClear(p, pose(m), solids, rig)) { cost.set(m, c); prev.set(m, n); open.push([c + guess(pose(m), m), m]); } };
    // every step is tried all the way, or whoever walks it finds it blocked: a corner can stick out halfway, and in a turn the far end swings wide
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((i || j) && x + i >= 0 && x + i < W && z + j >= 0 && z + j < H2) step(id(x + i, z + j, a));
    for (const k of [1, N - 1]) step(id(x, z, (a + k) % N));
  }
  return null;
}

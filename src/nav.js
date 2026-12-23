// A* on a 0.2 m grid round whatever is standing on the floor.
const X0 = -6.8, Z0 = -4.8, W = 82, H = 39, C = .2;
const cx = x => Math.round((x - X0) / C), cz = z => Math.round((z - Z0) / C);

const near2 = (o, x, z) => { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), dx = x - o.x, dz = z - o.z; return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - o.hx), Math.max(0, Math.abs(s * dx + c * dz) - o.hz)); };
export const standable = (p, solids, r = .27) => p.z > -4.75 && p.x > -6.8 && !solids.some(o => near2(o, p.x, p.z) < r);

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
  const id = (x, z) => z * W + x, goal = id(...g), cost = new Float32Array(W * H).fill(1e9), prev = new Int32Array(W * H).fill(-1), open = [[0, ...s]], ok = new Map();
  cost[id(...s)] = 0;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [, x, z] = open.splice(k, 1)[0], me = id(x, z);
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

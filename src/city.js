// The city as the map shows it: straight roads with blocks of buildings between them, zones that wind across them, and the way through the streets from one place to another.
import { DISTRICTS } from './sim.js';

export const WIDE = 325, HIGH = 330;
const CELL = 25, N = 16, AVENUE = 4, X = x => 170 + x * 42, Y = y => 200 - y * 42; // one kilometre is 42 on the map. The grid sticks out a cell on every side
const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const shape = l => `M${l.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}z`;

export function createCity() {
  const r = seeded(21), id = (i, j) => j * (N + 1) + i, corners = [], roads = [], blocks = [], taken = new Set(), gone = new Set();
  const lines = () => [...Array(N + 1).keys()].map(i => ({ at: (i - 1.3) * CELL + (r() - .5) * 9, lean: (r() - .5) * .05 })), down = lines(), across = lines(); // every road is one straight line, each at its own slight angle
  for (const h of across) for (const v of down) { const y = (h.at + h.lean * v.at) / (1 - h.lean * v.lean); corners.push({ x: v.at + v.lean * y, y }); }
  const at = (i, j) => corners[id(i, j)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (taken.has(id(i, j))) continue;
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), k = r(), quad = [a, b, c, d];
    if (k < .22 && i + 1 < N && (i + 1) % AVENUE && !taken.has(id(i + 1, j))) { taken.add(id(i + 1, j)); gone.add(`${id(i + 1, j)},${id(i + 1, j + 1)}`); const e = at(i + 2, j), f = at(i + 2, j + 1); blocks.push({ edge: [a, b, e, f, c, d], quads: [quad, [b, e, f, c]] }); }
    else if (k < .42 && j + 1 < N && (j + 1) % AVENUE) { taken.add(id(i, j + 1)); gone.add(`${id(i, j + 1)},${id(i + 1, j + 1)}`); const e = at(i + 1, j + 2), f = at(i, j + 2); blocks.push({ edge: [a, b, c, e, f, d], quads: [quad, [d, c, e, f]] }); }
    else if (k < .54) { roads.push([id(i, j), id(i + 1, j + 1), 1]); blocks.push({ edge: [a, b, c], quads: [] }, { edge: [a, c, d], quads: [] }); } // a street cuts the corner
    else blocks.push({ edge: quad, quads: [quad] });
  }
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) for (const [u, v, main] of [[i + 1, j, j % AVENUE === 0], [i, j + 1, i % AVENUE === 0]]) if (u <= N && v <= N && !gone.has(`${id(i, j)},${id(u, v)}`)) roads.push([id(i, j), id(u, v), main ? .6 : 1]); // the last number: how slow a road is, so traffic keeps to the avenues
  const next = corners.map(() => []); for (const [a, b, slow] of roads) { const l = far(corners[a], corners[b]) * slow; next[a].push([b, l]); next[b].push([a, l]); }
  for (const b of blocks) {
    const m = { x: 0, y: 0 }; for (const p of b.edge) { m.x += p.x / b.edge.length; m.y += p.y / b.edge.length; }
    b.homes = [];
    if (!b.quads.length) b.homes.push(b.edge.map(p => mix(m, p, .5)));
    else if (r() > .06) for (const [p, q, s, t] of b.quads) { // the rest are squares with nothing on them
      const on = (u, v) => mix(mix(p, q, u), mix(t, s, u), v), cuts = n => [0, ...[...Array(n - 1).keys()].map(i => (i + 1 + (r() - .5) * .5) / n), 1].map(k => .17 + k * .66), us = cuts(1 + Math.floor(r() * 3)), vs = cuts(1 + Math.floor(r() * 2.6));
      for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) if (r() > .1) { const g = .025, [u0, u1, v0, v1] = [us[i - 1] + g, us[i] - g, vs[j - 1] + g, vs[j] - g]; b.homes.push(r() < .25 ? [on(u0, v0), on(u1, v0), on(u1, (v0 + v1) / 2), on((u0 + u1) / 2, (v0 + v1) / 2), on((u0 + u1) / 2, v1), on(u0, v1)] : [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)]); }
    }
  }

  // zones: whoever's centre is nearest, then everything bent the same way, so borders wind but still fit each other
  const bend = p => ({ x: p.x + 12 * Math.sin(p.y / 21) + 9 * Math.sin(p.y / 43 + 2), y: p.y + 12 * Math.sin(p.x / 23 + 1) + 9 * Math.sin(p.x / 47) }), zones = {};
  for (const d of DISTRICTS) {
    let l = [{ x: -60, y: -60 }, { x: WIDE + 60, y: -60 }, { x: WIDE + 60, y: HIGH + 60 }, { x: -60, y: HIGH + 60 }]; const c = { x: X(d.x), y: Y(d.y) };
    for (const e of DISTRICTS) if (e !== d) { const o = { x: X(e.x), y: Y(e.y) }, over = p => (far(p, c) ** 2 - far(p, o) ** 2); l = l.flatMap((p, i) => { const q = l[(i + 1) % l.length], a = over(p), b = over(q); return [...(a <= 0 ? [p] : []), ...(a * b < 0 ? [mix(p, q, a / (a - b))] : [])]; }); }
    zones[d.id] = l.flatMap((p, i) => { const q = l[(i + 1) % l.length], n = Math.ceil(far(p, q) / 5); return [...Array(n).keys()].map(k => bend(mix(p, q, k / n))); });
  }

  const memo = new Map(), keep = (key, make) => { if (!memo.has(key)) { if (memo.size > 600) memo.clear(); memo.set(key, make()); } return memo.get(key); };
  /** The kerb nearest to a place given in km from home. */
  const spot = p => keep(`${p.x},${p.y}`, () => {
    const o = { x: X(p.x), y: Y(p.y) }; let best = null;
    for (const [a, b] of roads) { const A = corners[a], B = corners[b], k = Math.max(0, Math.min(1, ((o.x - A.x) * (B.x - A.x) + (o.y - A.y) * (B.y - A.y)) / far(A, B) ** 2)), q = mix(A, B, k), d = far(o, q); if (!best || d < best.d) best = { ...q, a, b, d }; }
    return best;
  });
  /** The way from one place to another as points on the map: through the streets, or straight over them by air. */
  function way(from, to, air) {
    const p = spot(from), q = spot(to); if (air || p.a === q.a && p.b === q.b) return [p, q];
    return keep(`${from.x},${from.y},${to.x},${to.y}`, () => {
      const cost = corners.map(() => Infinity), via = [], open = new Set([p.a, p.b]); for (const e of open) cost[e] = far(p, corners[e]);
      while (open.size) { let n = -1; for (const e of open) if (n < 0 || cost[e] < cost[n]) n = e; open.delete(n); for (const [m, l] of next[n]) if (cost[n] + l < cost[m]) { cost[m] = cost[n] + l; via[m] = n; open.add(m); } }
      const list = [q]; for (let n = cost[q.a] + far(q, corners[q.a]) < cost[q.b] + far(q, corners[q.b]) ? q.a : q.b; n !== undefined; n = via[n]) list.unshift(corners[n]); return [p, ...list];
    });
  }
  /** What's left of a way once part k of it is done. It starts where you are then. */
  function rest(list, k) {
    let left = k * list.reduce((n, p, i) => n + (i ? far(p, list[i - 1]) : 0), 0);
    for (let i = 1; i < list.length; i++) { const l = far(list[i - 1], list[i]); if (left < l) return [mix(list[i - 1], list[i], left / l), ...list.slice(i)]; left -= l; }
    return list.slice(-1);
  }
  /** The drawing itself, with the zones you don't serve yet left dim. */
  function art(open) {
    const main = roads.filter(q => q[2] < 1).map(([a, b]) => `M${corners[a].x.toFixed(1)} ${corners[a].y.toFixed(1)}L${corners[b].x.toFixed(1)} ${corners[b].y.toFixed(1)}`).join('');
    const homes = blocks.flatMap(b => b.homes), cut = d => `<clipPath id="${d.id}"><path d="${shape(zones[d.id])}"/></clipPath>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${HIGH}"><defs>${DISTRICTS.map(cut).join('')}<g id="city"><path fill-opacity=".28" d="${blocks.map(b => shape(b.edge)).join('')}"/>${[.3, .45, .62].map((o, i) => `<path fill-opacity="${o}" d="${homes.filter((_, n) => n * 7 % 3 === i).map(shape).join('')}"/>`).join('')}</g></defs><path fill="#0d1829" d="M0 0h${WIDE}v${HIGH}H0z"/>`
      + DISTRICTS.map(d => `<use href="#city" fill="${d.color}" opacity="${open.includes(d.id) ? 1 : .4}" clip-path="url(#${d.id})"/>`).join('')
      + `<g fill="none" stroke-linejoin="round" stroke-linecap="round"><path stroke="#0d1829" stroke-width="4" d="${blocks.map(b => shape(b.edge)).join('')}"/><path stroke="#0d1829" stroke-width="7" d="${main}"/><path stroke="#2b4059" stroke-width="1.2" d="${main}"/></g>`
      + DISTRICTS.map(d => `<path fill="none" stroke="${d.color}" stroke-width="3.4" opacity="${open.includes(d.id) ? 1 : .4}" clip-path="url(#${d.id})" d="${shape(zones[d.id])}"/>`).join('') + '</svg>';
  }
  return { spot, way, rest, art, blocks, corners, zones };
}

// What the cursor can land on in the world: boxes, goods lifts, docks, wall screens, racks and rooms. Each has a volume to click, a row and the floor it's on.
import * as THREE from 'three';
import { GOODS, berth, RACK_AT, RACK_D, CELL_W, HALL, SHELVES, UNITS, floorsOf, roomAt } from './layout.js';
import { RACKS } from './sim.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), GROUPS = ['board', 'box', 'lift', 'dock', 'rack', 'bay'];
/** Rows from the front of the garage to the back, then the wall screens, three rows of racks, the units and the roof. */
const ROWS = [1.4, -.8, -2.2, -4.1], WALL = ROWS.length, ROOF = 99, rowAt = z => ROWS.reduce((best, r, i) => Math.abs(r - z) < Math.abs(ROWS[best] - z) ? i : best, 0);
const LONG = { bike: 3, van: 5.7, drone: 2.4, android: 4 };

export function listItems(sim, boxes) {
  const out = [], n = sim.s.stage;
  const add = (id, row, a, b, f = 0) => { const box = new THREE.Box3(V(...a), V(...b)); out.push({ id, row, f, box, c: box.getCenter(V()) }); };
  add('board:company', WALL, [-6.12, 1.33, -4.98], [-3.58, 2.27, -4.70]); add('board:jobs', WALL, [-3.56, 1.33, -4.98], [-2.24, 2.27, -4.70]);
  for (const b of boxes.values()) { const q = sim.find(b.id); if (!q || !['floor', 'bay'].includes(q.where) || q.job || !b.landed || b.by) continue; const [w, h, d] = b.dims, r = Math.max(w, d) / 2 + .05; add('box:' + b.id, rowAt(b.pos.z), [b.pos.x - r, 0, b.pos.z - r], [b.pos.x + r, h + .06, b.pos.z + r]); }
  if (sim.stage.store) ['up', 'down'].forEach((way, i) => add('lift:' + i, WALL - 1, [GOODS[way].x - .8, .02, GOODS.z - GOODS.d / 2], [GOODS[way].x + .8, 2.5, GOODS.z + GOODS.d / 2]));
  sim.s.docks.forEach((d, i) => { const v = sim.far(d) ? null : d; if (!sim.has(i) && (!n || i !== sim.s.yard)) return; const { x, y, z } = berth(sim, i), roof = sim.pad(i); add('dock:' + i, roof ? ROOF : rowAt(z), [x - .1, y, z - 1.12], [x + (v ? LONG[v.kind] : roof ? 2 : 4.6), y + (v ? (v.kind === 'van' ? 2.65 : 1.9) : .12), z + 1.12], roof ? floorsOf(sim) : 0); });
  if (sim.stage.store) RACKS.forEach((r, i) => { if (r.stage > n) return; const { x, z } = RACK_AT[i]; add('rack:' + i, z < -3 ? WALL + 3 : z < 0 ? WALL + 2 : WALL + 1, [x - .6, HALL, z - RACK_D / 2 - .05], [x + r.n * CELL_W - .5, HALL + (sim.s.racks[i] ? SHELVES[r.h - 1] + .7 : .1), z + RACK_D / 2 + .05], 1); });
  for (let i = 0; i < sim.rooms; i++) { const { x, y, f } = roomAt(i); add('bay:' + i, WALL + 2 + f, [x - 2.25, y + .08, -4.3], [x + 2.25, y + 1.05, 1.55], f); }
  return out;
}

/** Sideways to the next item along the row, up or down to the nearest one in the next row to x. Undefined at the edge. dy is down. */
export function steer(items, from, dx, dy, x = from.c.x) {
  if (dx) { const row = items.filter(i => i.row === from.row).sort((a, b) => a.c.x - b.c.x || a.c.z - b.c.z || (a.id < b.id ? -1 : 1)); return row[row.findIndex(i => i.id === from.id) + dx]; }
  const beyond = items.filter(i => (i.row - from.row) * -dy > 0); if (!beyond.length) return undefined;
  const next = Math.min(...beyond.map(i => Math.abs(i.row - from.row)));
  return beyond.filter(i => Math.abs(i.row - from.row) === next).reduce((a, b) => Math.abs(b.c.x - x) < Math.abs(a.c.x - x) ? b : a);
}
/** First item of the next group along: boxes, lifts, docks and so on. */
export function jump(items, id, d) {
  const g = GROUPS.filter(t => items.some(i => i.id.startsWith(t))), i = g.indexOf(id?.split(':')[0]);
  return items.find(q => q.id.startsWith(g[(i + d + g.length) % g.length]));
}

/** What a fingertip at x, y means: rects are { id, x, y, w, h } on screen, x and y their middles. Small things get a fingertip's worth of room and the nearest wins; exact is what's right under the finger, keep what it was on a moment ago. */
export const FINGER = 44;
export function touched(rects, x, y, exact, keep) {
  let best = 1, id = null;
  for (const r of rects) {
    const off = Math.max(Math.abs(x - r.x) / Math.max(FINGER, r.w), Math.abs(y - r.y) / Math.max(FINGER, r.h)) * 2; if (off > 1) continue;
    const score = off * (r.id === exact && r.w >= FINGER && r.h >= FINGER ? .5 : 1) * (r.id === keep ? .8 : 1); if (score < best) { best = score; id = r.id; }
  }
  return id;
}

export function createPick(gfx, stage, sim) {
  // corner brackets round whatever is selected
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .72, .12), transparent: true, depthTest: false, fog: false }), frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 24), m = new THREE.Matrix4(), size = V(), at = V(), c = V(), hit = V();
  frame.frustumCulled = false; frame.renderOrder = 9; frame.visible = false; gfx.scene.add(frame); gfx.hideInMirror.push(frame);
  let t = 0;
  return {
    list: () => listItems(sim, stage.boxes), here() { return this.list().filter(i => i.f === stage.view); },
    at(ray) { let best = 1e9, id = null; for (const it of this.here()) { const h = ray.intersectBox(it.box, hit), d = h ? h.distanceTo(ray.origin) : 1e9; if (d < best) { best = d; id = it.id; } } return id; },
    /** Where everything is on a screen of w by h. */
    rects(w, h) {
      return this.here().map(({ id, box: { min, max } }) => {
        let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
        for (let i = 0; i < 8; i++) { at.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).project(gfx.camera); const x = (at.x + 1) / 2 * w, y = (1 - at.y) / 2 * h; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
        return { id, x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t };
      });
    },
    mark(it, dt) {
      frame.visible = !!it; if (!it) return;
      t += dt; it.box.getSize(size).addScalar(.03 * Math.sin(t * 4)); it.box.getCenter(c);
      const far = gfx.span(c), thick = far * .0024; size.addScalar(.06 + Math.max(0, far - 12) * .009); // stands clear of small things seen from far off
      const len = Math.min(.45, Math.max(.1, Math.min(size.x, Math.max(size.y, .4), size.z) * .32)); let i = 0;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) {
        const l = Math.min(len, size.getComponent(a) / 2), s = [thick, thick, thick]; s[a] = l;
        at.set(x * size.x / 2, y * size.y / 2, z * size.z / 2); at.setComponent(a, at.getComponent(a) - Math.sign(at.getComponent(a)) * l / 2);
        frame.setMatrixAt(i++, m.makeScale(...s).setPosition(at.add(c)));
      }
      frame.instanceMatrix.needsUpdate = true;
    },
  };
}

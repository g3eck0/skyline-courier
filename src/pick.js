// What the cursor can land on in the world: boxes, lanes, docks, wall screens and rooms. Each has a volume to click and a camera view.
import * as THREE from 'three';
import { SIZES } from './sim.js';
import { LANE, DOCK, FLOOR_H } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), GROUPS = ['board', 'box', 'lane', 'dock', 'bay'];
const LONG = { bike: 3, van: 5.7, drone: 2.4, android: 4 };

export function listItems(sim, boxes) {
  const out = [], n = sim.s.stage, roof = (n + 1) * FLOOR_H;
  const add = (id, a, b, cam) => { const box = new THREE.Box3(V(...a), V(...b)), c = box.getCenter(V()); out.push({ id, box, c, cam: { p: c, yaw: .1, pitch: .16, ...cam } }); };
  add('board:crew', [-6.12, 1.33, -4.98], [-5.08, 2.27, -4.70], { dist: 6 }); add('board:fleet', [-4.62, 1.33, -4.98], [-3.58, 2.27, -4.70], { dist: 6 });
  add('board:gear', [1.5, 1.26, -4.98], [3.7, 1.72, -4.8], { dist: 6 }); add('board:jobs', [5.3, 0, -5], [6.75, 1.95, -4.3], { dist: 6 });
  add('board:build', [-4.25, roof + .9, .2], [4.25, roof + 3.5, .6], { dist: 15, pitch: .02 });
  for (const b of boxes.values()) { const q = sim.find(b.id); if (!q || q.where !== 'floor' || q.job || !b.landed || b.by) continue; const [w, h, d] = b.dims, r = Math.max(w, d) / 2 + .05; add('box:' + b.id, [b.pos.x - r, 0, b.pos.z - r], [b.pos.x + r, h + .06, b.pos.z + r], { dist: SIZES[b.size].need ? 6.5 : 5.2, pitch: .30 }); }
  for (let i = 0; i < sim.stage.lanes; i++) add('lane:' + i, [LANE.x0 - .1, .05, LANE.z[i] - .64], [LANE.x1 + .1, 1.0, LANE.z[i] + .64], { dist: 7.5, pitch: .36 });
  sim.s.docks.forEach((v, i) => add('dock:' + i, [DOCK.x - .1, 0, DOCK.z[i] - 1.12], [DOCK.x + (v ? LONG[v.kind] : 4.6), v ? (v.kind === 'van' ? 2.65 : 1.9) : .12, DOCK.z[i] + 1.12], { p: V(DOCK.x + 2.1, 1.1, DOCK.z[i]), dist: 9, yaw: -.1, pitch: .24 }));
  if (n) for (let i = 0; i < sim.stage.rooms; i++) { const x = (i % 3 - 1) * 4.72, y = (Math.floor(i / 3) + 1) * FLOOR_H; add('bay:' + i, [x - 2.25, y + .08, 1.35], [x + 2.25, y + 3.3, 1.6], { p: V(x, y + 1.6, -.6), dist: 9.5, pitch: .06 }); }
  return out;
}

/** The nearest item in a direction (dx right, dy down) as seen from the street, or undefined at the edge. */
export function steer(items, from, dx, dy) {
  const u = p => p.x, v = p => -(p.y - p.z * .45); let win, best = 1e9;
  for (const it of items) { const ex = u(it.c) - u(from), ey = v(it.c) - v(from), along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < .12) continue; const s = along + off * 2.2; if (s < best) { best = s; win = it; } }
  return win;
}
/** Next or previous item in reading order, for a mouse wheel. */
export function cycle(items, id, d) {
  const k = i => { const [t] = i.id.split(':'); return GROUPS.indexOf(t) * 1e4 + (t === 'box' ? Math.round(i.c.z) * 100 + i.c.x : i.id.charCodeAt(i.id.length - 1)); }, all = [...items].sort((a, b) => k(a) - k(b)), i = all.findIndex(q => q.id === id);
  return all[i < 0 ? 0 : (i + d + all.length) % all.length];
}
/** First item of the next group along: boxes, lanes, docks and so on. */
export function jump(items, id, d) {
  const g = GROUPS.filter(t => items.some(i => i.id.startsWith(t))), i = g.indexOf(id?.split(':')[0]);
  return items.find(q => q.id.startsWith(g[(i + d + g.length) % g.length]));
}

export function createPick(gfx, stage, sim) {
  // corner brackets round whatever is selected
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .72, .12), transparent: true, depthTest: false, fog: false }), frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, 24), m = new THREE.Matrix4(), size = V(), at = V(), c = V(), hit = V();
  frame.frustumCulled = false; frame.renderOrder = 9; frame.visible = false; gfx.scene.add(frame); gfx.hideInMirror.push(frame);
  let t = 0;
  return {
    list: () => listItems(sim, stage.boxes),
    at(ray) { let best = 1e9, id = null; for (const it of this.list()) { const h = ray.intersectBox(it.box, hit), d = h ? h.distanceTo(ray.origin) : 1e9; if (d < best) { best = d; id = it.id; } } return id; },
    mark(it, dt) {
      frame.visible = !!it; if (!it) return;
      t += dt; it.box.getSize(size).addScalar(.06 + .03 * Math.sin(t * 4)); it.box.getCenter(c);
      const thick = c.distanceTo(gfx.camera.position) * .0024, len = Math.min(.45, Math.max(.1, Math.min(size.x, Math.max(size.y, .4), size.z) * .32)); let i = 0;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (let a = 0; a < 3; a++) {
        const l = Math.min(len, size.getComponent(a) / 2), s = [thick, thick, thick]; s[a] = l;
        at.set(x * size.x / 2, y * size.y / 2, z * size.z / 2); at.setComponent(a, at.getComponent(a) - Math.sign(at.getComponent(a)) * l / 2);
        frame.setMatrixAt(i++, m.makeScale(...s).setPosition(at.add(c)));
      }
      frame.instanceMatrix.needsUpdate = true;
    },
  };
}

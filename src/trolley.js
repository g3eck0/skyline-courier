// Floating trolleys. They hold the boxes up, but somebody has to push them, and put every box on and take it off.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rigHits, standable } from './nav.js';
import { CARTS, CART, PENS, GOODS, alongside, quay, bayAreas } from './layout.js';

// ways that have to stay open on either floor: out of the lift
const OPEN = [[{ x: 6.1, z: -3.2 }], [{ x: 5.9, z: -3.0 }]];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Where someone stands to push a trolley that's at q, and which way they face. */
export const pusher = q => ({ x: q.x + Math.sin(q.yaw) * CART.push, z: q.z + Math.cos(q.yaw) * CART.push, yaw: wrap(q.yaw + Math.PI) });
/** What the path planner sees of a trolley with someone behind it. */
export const PUSHED = { half: CART.w / 2 + .03, far: CART.push + CART.l / 2 + .04, load: null, low: true };

/** The bed on its lift pods, with a handle at one end (+z). */
export function trolleyModel(mats) {
  const parts = {}, put = (mat, g, x, y, z, rx = 0) => { const i = g.index ? g.toNonIndexed() : g; i.rotateX(rx); i.translate(x, y, z); (parts[mat] ||= []).push(i); }, { w, l, y } = CART;
  const slab = (mat, a, b, c, x, h, z, r = .02) => put(mat, new RoundedBoxGeometry(a, b, c, 3, r), x, h, z), rod = (mat, r, len, x, h, z, rx = 0) => put(mat, new THREE.CylinderGeometry(r, r, len, 14), x, h, z, rx);
  slab('rust_yellow', w, .07, l, 0, y - .055, 0, .025); slab('paint_black', w - .05, .02, l - .05, 0, y - .01, 0, .006); slab('paint_dark', w * .62, .13, l * .72, 0, y - .15, 0, .04);
  for (const s of [-1, 1]) { slab('plate_dark', .03, .05, l + .03, s * (w / 2 + .004), y - .06, 0, .012); slab('glow_cyan', .008, .014, l * .6, s * (w / 2 + .021), y - .055, 0, .003); rod('paint_dark', .115, .09, 0, y - .235, s * l * .27); rod('glow_thrust', .085, .012, 0, y - .283, s * l * .27); }
  for (const s of [-1, 1]) { rod('paint_steel', .014, .52, s * w * .36, y + .2, l / 2 + .075, .16); rod('plate_dark', .022, .07, s * w * .36, y - .03, l / 2 + .03, .3); }
  const bar = new THREE.CylinderGeometry(.017, .017, w * .84, 14).toNonIndexed(); bar.rotateZ(Math.PI / 2); bar.translate(0, y + .455, l / 2 + .117); (parts.paint_black ||= []).push(bar); slab('paint_dark', .15, .09, .03, 0, y + .36, l / 2 + .1, .01); slab('glow_screen', .11, .055, .006, 0, y + .365, l / 2 + .083, .002);
  const o = new THREE.Group(); for (const [mat, list] of Object.entries(parts)) { const m = new THREE.Mesh(mergeGeometries(list), mats[mat]); m.castShadow = m.receiveShadow = !mat.startsWith('glow'); o.add(m); }
  return o;
}

/** world: solids, level and spot as workers see them. people: everyone who walks about. */
export function createTrolleys({ scene, mats, weld }, world, people, heights) {
  const all = [[], []], on = f => all.flat().filter(c => c.floor === f), base = weld(trolleyModel(mats));
  function add(base_) {
    const home = CARTS[base_][all[base_].length], model = base.clone(), pos = { x: home.x, z: home.z }; scene.add(model);
    const c = {
      floor: base_, base: base_, lift: null, home, model, pos, yaw: home.yaw, by: null, items: [], v: 0, t: Math.random() * 9,
      solid: () => ({ x: pos.x, z: pos.z, hx: .19, hz: CART.l / 2, yaw: c.yaw, top: 1.15, cart: c }),
      get at() { return { x: pos.x, z: pos.z, yaw: c.yaw }; },
      /** Bottom middle of place k: two along the bed, then two on top of those, and two more. */
      spot(k) { const off = k % 2 ? -CART.off : CART.off; return { x: pos.x + Math.sin(c.yaw) * off, y: c.y + CART.y + c.items.reduce((h, b, i) => h + (i < k && i % 2 === k % 2 ? b.dims[1] : 0), 0), z: pos.z + Math.cos(c.yaw) * off }; },
      /** Height of whatever it's on. lift: the cabin's, while it's in there. */
      get y() { return c.lift ?? heights[c.floor]; },
      /** A place within a step or two of the next box, and handy for the ones after it, with room to push it there and to work at each. Null when it's fine where it is. */
      near(boxes, w) {
        const stands = boxes.map(b => w.reach(b, b.where === 'store' ? .42 : 0).at), far = p => Math.hypot(p.x - stands[0].x, p.z - stands[0].z); if (far(pos) < 2.4 && stands.every(s => Math.hypot(pos.x - s.x, pos.z - s.z) > .85)) return null;
        const solids = [...world.solids({ pos: { y: heights[c.floor] }, trolley: c }), ...(c.floor ? [] : bayAreas())]; let best = null, low = 1e9; // never where boxes are put down
        for (let x = stands[0].x - 3; x <= stands[0].x + 3; x += .3) for (let z = stands[0].z - 3; z <= stands[0].z + 3; z += .3) {
          const p = { x, z }, d = far(p); if (d < .95 || !c.floor && PENS.some(p => x > p.x0 - .4 && x < p.x1 + .4 && z > p.z0 - .4 && z < p.z1 + .4) || OPEN[c.floor].some(s => Math.hypot(s.x - x, s.z - z) < 1.25) || stands.some(s => Math.hypot(s.x - x, s.z - z) < .9)) continue;
          const score = d + (stands.length > 1 ? stands.slice(1).reduce((a, s) => a + Math.hypot(s.x - x, s.z - z), 0) / (stands.length - 1) * .6 : 0) + Math.hypot(x - pos.x, z - pos.z) * .08; if (score >= low) continue;
          for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) { const yaw = wrap(Math.round(c.yaw / (Math.PI / 2)) * Math.PI / 2 + turn), cost = score + Math.abs(turn) * .15; if (cost < low && [-.55, .55].some(k => standable({ x: x + Math.cos(yaw) * k, z: z - Math.sin(yaw) * k }, solids, .3)) && !rigHits(pusher({ x, z, yaw }), solids, PUSHED)) { low = cost; best = { x, z, yaw }; } }
        }
        return best; // with nowhere to stand it stays where it is, and the walk is longer
      },
      /** Where it stands to work at places on a belt: alongside, nearer the lift if a rack is in the way there, or else at the end. */
      along(way, places) {
        const solids = world.solids({ pos: { y: heights[c.floor] }, trolley: c }).filter(o => !o.moves);
        return [alongside(way, places.reduce((n, p) => n + p.z, 0) / places.length), alongside(way, GOODS[way].from)].find(q => !rigHits(pusher(q), solids, PUSHED)) || quay(way);
      },
      /** Nobody has it any more, and it's in its place. */
      free() { c.by = c.lift = null; c.v = 0; c.floor = c.base; pos.x = home.x; pos.z = home.z; c.yaw = home.yaw; },
    };
    all[base_].push(c); return c;
  }
  return {
    all, on, add,
    /** One that nobody is using on a floor. */
    idle: f => all[f].find(c => !c.by),
    /** A trolley stands in the way of someone about to walk d metres further. */
    barred(w, dx, dz, d) { const f = world.level(w.pos); return on(f).some(c => c.v < 1.2 && [.25, d].some(k => !standable({ x: w.pos.x + dx * k, z: w.pos.z + dz * k }, [c.solid()], .22) && standable(w.pos, [c.solid()], .2))); },
    /** Somebody else's is still standing there. f: on that floor. */
    at: (me, q, f) => on(f).some(c => c.by && c.by !== me && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 1.3),
    /** One is rolling just ahead of someone walking that way. */
    rolling(w, dx, dz) { return on(world.level(w.pos)).some(c => { if (c === w.trolley) return false; const x = c.pos.x - w.pos.x, z = c.pos.z - w.pos.z; return c.v > .1 && Math.hypot(x, z) < 1.15 && x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < .62; }); },
    update(dt) {
      for (const c of all.flat()) {
        c.t += dt; c.model.position.set(c.pos.x, c.y + .012 * Math.sin(c.t * 5) * Math.min(1, c.v), c.pos.z); c.model.rotation.y = c.yaw;
        c.items.forEach((b, k) => { const p = c.spot(k); b.pos.set(p.x, p.y, p.z); b.yaw = c.yaw + Math.PI / 2; });
      }
    },
  };
}

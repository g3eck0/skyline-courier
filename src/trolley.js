// Floating trolleys. Each drives itself: to its user's work, on to a lift or a vehicle, and back to its place when it's done.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { findPath, standable } from './nav.js';
import { CARTS, CART, SLOTS } from './layout.js';

// ways that have to stay open: into the narrow aisle from either side, and out of the lift
const OPEN = [[{ x: 6.1, z: -3.2 }], [{ x: -1.35, z: .05 }, { x: 3.4, z: .05 }, { x: 5.9, z: -3.0 }]];
const { damp } = THREE.MathUtils, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ROUND = .6; // clear of everything whichever way it turns

/** The bed on its lift pods, with a handle at the front (+z) for show and for shoving it by hand. */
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
      floor: base_, base: base_, lift: null, home, model, pos, yaw: home.yaw, by: null, items: [], path: null, goal: null, there: true, v: 0, wait: 0, t: Math.random() * 9,
      solid: () => ({ x: pos.x, z: pos.z, hx: .19, hz: CART.l / 2, yaw: c.yaw, top: 1.15, cart: c }),
      /** Bottom middle of place k: two along the bed, then two on top of those. */
      spot(k) { const off = k % 2 ? -CART.off : CART.off; return { x: pos.x + Math.sin(c.yaw) * off, y: c.y + CART.y + (k > 1 ? c.items[k - 2]?.dims[1] || 0 : 0), z: pos.z + Math.cos(c.yaw) * off }; },
      /** Height of whatever it's on. lift: the cabin's, while it's in there. */
      get y() { return c.lift ?? heights[c.floor]; },
      /** Go somewhere. A yaw of null keeps whichever way it arrives. */
      send(q) { c.goal = { x: q.x, z: q.z, yaw: q.yaw ?? null }; c.path = null; c.there = false; c.wait = 0; },
      /** Slide through these points without turning, where there's no room to: in and out of the crew's lift, and on the roof. */
      roll(points) { c.goal = { ...points.at(-1), yaw: c.yaw, slide: true }; c.path = [...points]; c.there = false; c.wait = 0; },
      /** Stand within a step or two of the next box, and handy for the ones after it, leaving room to work at each. */
      near(boxes, w) {
        const stands = boxes.map(b => w.reach(b, b.where === 'store' ? .42 : 0).at), far = p => Math.hypot(p.x - stands[0].x, p.z - stands[0].z), at = c.goal || pos; if (far(at) < 1.9 && stands.every(s => Math.hypot(at.x - s.x, at.z - s.z) > .85)) return;
        const solids = world.solids({ pos: { y: heights[c.floor] } }).filter(o => o.cart !== c); let best = null, low = 1e9;
        for (let x = stands[0].x - 3; x <= stands[0].x + 3; x += .3) for (let z = stands[0].z - 3; z <= stands[0].z + 3; z += .3) {
          const p = { x, z }, d = far(p); if (d < .95 || !c.floor && SLOTS.some(s => Math.hypot(s.x - x, s.z - z) < .9) || OPEN[c.floor].some(s => Math.hypot(s.x - x, s.z - z) < 1.25) || stands.some(s => Math.hypot(s.x - x, s.z - z) < .9)) continue;
          const score = d + (stands.length > 1 ? stands.slice(1).reduce((a, s) => a + Math.hypot(s.x - x, s.z - z), 0) / (stands.length - 1) * .6 : 0) + Math.hypot(x - pos.x, z - pos.z) * .08; if (score < low && standable(p, solids, ROUND)) { low = score; best = p; }
        }
        if (best) c.send(best); // with nowhere to stand it stays where it is, and the walk is longer
      },
      free() { c.by = c.lift = null; if (c.floor !== c.base) { c.floor = c.base; pos.x = home.x; pos.z = home.z; } c.send(home); },
    };
    all[base_].push(c); return c;
  }
  const near = (c, r) => [...people.values()].filter(w => world.level(w.pos) === c.floor && Math.hypot(w.pos.x - c.pos.x, w.pos.z - c.pos.z) < r);
  function drive(c, dt) {
    if (!c.goal || c.there) { c.v = 0; return; }
    if (!c.path) {
      const { x, z } = c.goal, solids = world.solids({ pos: { y: heights[c.floor] } }).filter(o => o.cart !== c); if (c.wait) for (const w of near(c, 3)) { solids.push({ x: w.pos.x, z: w.pos.z, hx: .16, hz: .16 }); if (w.rig) solids.push({ x: w.pos.x + Math.sin(w.yaw) * .95, z: w.pos.z + Math.cos(w.yaw) * .95, hx: .42, hz: .85, yaw: w.yaw }); } for (const r of [.6, .5, .4, .32]) if ((c.path = findPath(c.pos, { x, z }, solids, r))) break;
      if (!c.path) { if ((c.wait += dt) < 3) return; c.path = [{ x, z }]; } // shortcut: walled in for 3 s it goes straight there, better than keeping someone waiting for good
    }
    const p = c.path[0]; if (p) {
      const dx = p.x - c.pos.x, dz = p.z - c.pos.z, d = Math.hypot(dx, dz), last = c.path.length === 1; if (d < (last ? .01 : .08)) { c.path.shift(); return; }
      const ahead = (p, side = .6) => { const x = p.x - c.pos.x, z = p.z - c.pos.z; return x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < side * d; }, was = c.wait, block = c.wait < 8 && (near(c, 1.9).some(w => ahead(w.pos, w.rig ? .95 : .6) && (w.rig || Math.hypot(w.pos.x - c.pos.x, w.pos.z - c.pos.z) < .95)) || on(c.floor).some(o => o !== c && Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) < 1.35 && ahead(o.pos, .8) && (o.v < .1 || on(c.floor).indexOf(o) < on(c.floor).indexOf(c)))); c.wait = block ? c.wait + dt : Math.max(0, c.wait - dt * .5); if (was < 1 && c.wait >= 1 && !c.goal.slide) { c.path = null; return; } // people go first. Round them if they stay
      c.v = damp(c.v, block ? 0 : last ? Math.min(2, .12 + d * 2.4) : 2, block ? 14 : 5, dt); const go = Math.min(d, c.v * dt); c.pos.x += dx / d * go; c.pos.z += dz / d * go;
      if (!c.goal.slide && (!last || d > .3)) c.yaw += wrap(Math.atan2(dx, dz) - c.yaw) * (1 - Math.exp(-5 * dt)); return;
    }
    const turn = c.goal.yaw === null ? 0 : wrap(c.goal.yaw - c.yaw), short = c.goal === c.home || c.by === null ? turn : Math.atan2(Math.sin(turn * 2), Math.cos(turn * 2)) / 2; // either end will do, except at home
    if (Math.abs(short) < .01) { c.yaw += short; c.there = true; c.v = 0; } else c.yaw += Math.sign(short) * Math.min(Math.abs(short), 2.6 * dt);
  }
  return {
    all, on, add,
    /** One that nobody is using on a floor. */
    idle: f => all[f].find(c => !c.by),
    /** A trolley stands in the way of someone about to walk d metres further. */
    barred(w, dx, dz, d) { const f = world.level(w.pos); return on(f).some(c => c.v < 1.2 && [.25, d].some(k => !standable({ x: w.pos.x + dx * k, z: w.pos.z + dz * k }, [c.solid()], .22) && standable(w.pos, [c.solid()], .2))); },
    /** Somebody else's is still standing there. */
    at: (me, q) => on(world.level(me.pos)).some(c => c.by && c.by !== me && Math.hypot(c.pos.x - q.x, c.pos.z - q.z) < 1.3),
    /** One is rolling just ahead of someone walking that way. */
    rolling(w, dx, dz) { return on(world.level(w.pos)).some(c => { const x = c.pos.x - w.pos.x, z = c.pos.z - w.pos.z; return c.v > .1 && Math.hypot(x, z) < 1.15 && x * dx + z * dz > 0 && Math.abs(x * dz - z * dx) < .62; }); },
    update(dt) {
      for (const c of all.flat()) {
        c.t += dt; drive(c, dt); c.model.position.set(c.pos.x, c.y + (c.there ? 0 : .012 * Math.sin(c.t * 5)), c.pos.z); c.model.rotation.y = c.yaw;
        c.items.forEach((b, k) => { const p = c.spot(k); b.pos.set(p.x, p.y, p.z); b.yaw = c.yaw + Math.PI / 2; });
      }
    },
  };
}

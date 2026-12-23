// Walks a person through real jobs and measures how far any part of the body sinks into any box.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3, Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Worker } from './worker.js';
import { standable } from './nav.js';
import { SIZES } from './sim.js';
import { SLOTS, LANE, DOCK, RIGS, BEDS, HOME } from './layout.js';

globalThis.self ??= globalThis;
const file = readFileSync(new URL('../assets/world.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
const person = scene.children.find(o => o.name === 'person');
person.traverse(o => { if (o.name.startsWith('head_') && o.name !== 'head_crop') o.visible = false; });

function stage() {
  const root = new Group(), boxes = [];
  const world = {
    boxes, solids: (me, skip) => [...boxes.filter(b => !b.by && b.pos.y < .2 && b !== skip).map(b => ({ x: b.pos.x, z: b.pos.z, hx: b.dims[0] / 2, hz: b.dims[2] / 2, yaw: b.yaw })), ...LANE.z.map(z => ({ x: 2.4, z, hx: 2.2, hz: .64 }))],
    standable: (at, box) => standable(at, world.solids({}, box)), yields: () => false, take(b, by) { b.by = by; b.lane = undefined; }, drop(b) { b.by = null; b.pos.copy(b.goal); },
    spot(d, b) { const s = d.to === 'lane' ? { x: LANE.x0 + b.dims[2] / 2 + .02, y: LANE.y, z: LANE.z[d.n] } : { x: DOCK.x + b.dims[2] / 2 + .02, y: BEDS[d.kind].y, z: DOCK.z[0] }; b.goal = new Vector3(s.x, s.y, s.z); return s; },
    rigs: Object.fromEntries(Object.entries(RIGS).map(([k, home]) => [k, { home, y: 1, by: null, model: new Group(), mast: new Group() }])),
  };
  const body = clone(person);
  root.add(body);
  const me = new Worker('you', body, world, HOME);
  me.walkRate = 1.6; me.handRate = 2.2; // faster than a new player, slower limbs are easier
  return { world, root, me };
}
const put = (w, size, x, z, yaw = 0, y = 0) => { const b = { size, dims: SIZES[size].dims, pos: new Vector3(x, y, z), yaw }; w.boxes.push(b); return b; };

const v = new Vector3();
function depth(me, boxes) { // deepest vertex inside a box, and which mesh it belongs to
  let worst = { d: 0 };
  me.model.updateMatrixWorld(true);
  me.model.traverse(o => {
    if (!o.isSkinnedMesh || !o.visible || (o.parent && !o.parent.visible)) return;
    o.skeleton.update();
    const n = o.geometry.attributes.position.count, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < n; i += 2) {
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      for (const b of boxes) {
        const dx = v.x - b.pos.x, dz = v.z - b.pos.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), [w, h, d] = b.dims;
        const in_ = Math.min(w / 2 - Math.abs(c * dx - s * dz), d / 2 - Math.abs(s * dx + c * dz), v.y - b.pos.y, b.pos.y + h - v.y);
        if (in_ > worst.d) { let q = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, q)) q = j; worst = { d: in_, bone: o.skeleton.bones[si.getComponent(i, q)].name, y: +v.y.toFixed(2), box: b.size, held: !!b.by }; }
      }
    }
  });
  return worst;
}
function perform(me, world, box, dest) {
  let worst = { d: 0 }, slide = 0, stretch = 0, t = 0, late = 0;
  me.target = box; me.start(me.carry(box, dest));
  const was = {};
  let still = false;
  while (me.busy && t < 40) {
    me.update(1 / 60); t += 1 / 60;
    for (const k of ['l', 'r']) { const f = me.feet[k], p = f.p.clone(); if (me.speed < .05 && still && f.t >= 1 && was[k]) slide = Math.max(slide, p.distanceTo(was[k])); was[k] = f.t >= 1 ? p : null; }
    still = me.speed < .05;
    if (me.grip > .95) stretch = Math.max(stretch, me.body.stretch);
    if (Math.round(t * 60) % 3 === 0) { const d = depth(me, world.boxes); if (d.d > worst.d) worst = { ...d, t: +t.toFixed(2), bend: +me.body.bend.toFixed(2), grip: +me.grip.toFixed(2) }; }
  }
  assert.ok(!me.busy, 'job never finished'); late = t;
  return { worst, slide, stretch, secs: late };
}

test('nobody passes through a box, feet stay put, hands stay on', () => {
  const rows = [];
  let bad = 0;
  for (const [size, dest, slot] of [['S', { to: 'lane', n: 1 }, 5], ['M', { to: 'lane', n: 0 }, 9], ['S', { to: 'dock', kind: 'bike' }, 13], ['M', { to: 'dock', kind: 'van' }, 1], ['M', { to: 'dock', kind: 'drone' }, 6], ['L', { to: 'lane', n: 2 }, 2], ['L', { to: 'dock', kind: 'van' }, 9], ['XL', { to: 'lane', n: 0 }, 0], ['XL', { to: 'dock', kind: 'van' }, 12]]) {
    const { world, me } = stage();
    SLOTS.forEach((p, i) => { if (i !== slot) put(world, ['S', 'M', 'L', 'XL', 'M'][i % 5], p.x, p.z, i % 5 < 2 ? .3 : 0); });
    const b = put(world, size, SLOTS[slot].x, SLOTS[slot].z, SIZES[size].need ? 0 : .4), r = perform(me, world, b, dest);
    rows.push(`${size.padEnd(2)} to ${(dest.kind || 'lane').padEnd(5)} ${r.secs.toFixed(1)} s, deepest ${(r.worst.d * 100).toFixed(1)} cm ${JSON.stringify(r.worst)}, foot slide ${(r.slide * 100).toFixed(1)} cm, reach short by ${(r.stretch * 100).toFixed(1)} cm`);
    if (r.worst.d > .012 || r.slide > .01 || r.stretch > .012) bad++;
  }
  for (const size of ['S', 'M', 'L', 'XL']) { // off the front of a lane
    const { world, me } = stage(), d = SIZES[size].dims, b = put(world, size, LANE.x1 - d[2] / 2 - .03, LANE.z[1], -Math.PI / 2, LANE.y);
    b.lane = 1;
    const r = perform(me, world, b, { to: 'dock', kind: 'van' });
    rows.push(`${size.padEnd(2)} lane>van ${r.secs.toFixed(1)} s, deepest ${(r.worst.d * 100).toFixed(1)} cm ${JSON.stringify(r.worst)}, foot slide ${(r.slide * 100).toFixed(1)} cm, reach short by ${(r.stretch * 100).toFixed(1)} cm`);
    if (r.worst.d > .012 || r.slide > .01 || r.stretch > .012) bad++;
  }
  console.log(rows.join('\n'));
  assert.equal(bad, 0);
});

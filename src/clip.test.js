// Walks a person through real jobs and measures how far any part of the body sinks into any box.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3, Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Worker } from './worker.js';
import { standable, dodge, lineClear } from './nav.js';
import { pusher } from './trolley.js';
import { SIZES, CELLS, RACKS } from './sim.js';
import { litter } from './testing.js';
import { shutIn } from './landing.js';
import { GOODS, setBelts, liftYaw, BAY, deckSpot, baySpot, cellAt, hallWalls, HALL, RACK_AT, RACK_D, CELL_W, SHELVES, DOCK, RIGS, parkedRig, BEDS, HOME, WALLS, SHELF, HULLS } from './layout.js';

globalThis.self ??= globalThis; setBelts(+process.env.ROWS || 7); // the longest belts leave the least room
const file = readFileSync(new URL('../assets/world.glb', import.meta.url));
const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
const person = scene.children.find(o => o.name === 'person');
person.traverse(o => { if (o.name.startsWith('head_') && o.name !== 'head_crop') o.visible = false; });

function lifter(k) { const model = clone(scene.getObjectByName(k)); model.position.set(0, 0, 0); return { model, mast: model.getObjectByName(k + '_mast') }; }
const up = p => p.y > 3 ? 1 : 0, DECKS = Object.values(GOODS).filter(g => g.x !== undefined).map(g => ({ x: g.x, z: g.z, hx: GOODS.w / 2, hz: GOODS.d / 2, top: 1.4 })), hall = hallWalls(RACKS.map(() => true));
/** The building without its lifts moving. floor: where the worker starts. */
function stage(floor = 0, owned = 1) { // owned: how many lifters of each kind
  const root = new Group(), boxes = [];
  const world = {
    boxes, van: false, level: up, side: (where, n, at, size) => where === 'dock' ? Math.PI / 2 : GOODS[where] ? liftYaw(where, size) : (where === 'bay' ? BAY.face[n] : where === 'store' ? RACK_AT[CELLS[n].bay].face : 1) > 0 ? Math.PI : 0,
    solids: (me, skip) => [...(floor ? hall : WALLS), ...DECKS, ...Object.values(world.rigs[floor]).flatMap(b => b.parked.flatMap(r => parkedRig(r.home))), ...(me.rig && !floor ? [SHELF] : []), ...(world.van ? [{ x: DOCK.x + HULLS.van[0] + HULLS.van[1] / 2, z: DOCK.z[1], hx: HULLS.van[1] / 2, hz: HULLS.van[2], top: 9 }] : []), ...boxes.filter(b => !b.by && b.pos.y < .2 && b !== skip).map(b => ({ x: b.pos.x, z: b.pos.z, hx: b.dims[0] / 2, hz: b.dims[2] / 2, yaw: b.yaw, top: b.dims[1] }))],
    standable: (at, box) => standable(at, world.solids({}, box)), yields: () => false, take(b, by) { b.by = by; }, drop(b) { b.by = null; b.pos.copy(b.goal); b.where = 'done'; },
    spot(d, b) { const s = d.to === 'dock' ? { x: DOCK.x + b.dims[2] / 2 + .02, y: BEDS[d.kind].y, z: DOCK.z[1] } : d.to === 'store' ? cellAt(d.n, b.size) : d.to === 'bay' ? baySpot(d.n, b.size, d.spot || 0) : deckSpot(d.to, floor, b.size, d.spot || 0, true); b.goal = new Vector3(s.x, s.y, s.z); return s; },
    rigs: RIGS.map(set => Object.fromEntries(Object.entries(set).map(([kind, homes]) => { const bay = { kind, homes, by: null }; bay.parked = homes.slice(0, owned).map(home => ({ bay, home, y: 1, ...lifter(kind) })); return [kind, bay]; }))),
  };
  const body = clone(person);
  root.add(body);
  const me = new Worker('you', body, world, floor ? { x: 1, y: HALL, z: -1.2 } : HOME);
  me.walkRate = 1.6; me.handRate = 2.2; // faster than a new player, slower limbs are easier
  return { world, root, me };
}
const put = (w, size, x, z, yaw = 0, y = 0, where = 'floor', n = 0) => { const b = { where, n, size, dims: SIZES[size].dims, pos: new Vector3(x, y, z), yaw }; w.boxes.push(b); return b; };

const v = new Vector3(), SPOT = { x: 4.5, z: 7 }; // open floor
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
function perform(me, world, box, dest, top) {
  let worst = { d: 0 }, slide = 0, stretch = 0, t = 0, late = 0;
  me.target = box; me.start(me.carry(box, dest, top));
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

// what a lifter could hit, from the model: [x0, x1, y0, y1, z0, z1]
const VAN = [[7.64, 13, .5, 2.5, DOCK.z[1] - 1.2, DOCK.z[1] - .92], [7.64, 13, .5, 2.5, DOCK.z[1] + .92, DOCK.z[1] + 1.2], [7.64, 13, 2.38, 3.2, DOCK.z[1] - 1.2, DOCK.z[1] + 1.2]];
const DECK = f => DECKS.map(o => [o.x - o.hx, o.x + o.hx, f * HALL, f * HALL + GOODS.y - .02, o.z - o.hz, o.z + o.hz]);
const FIXED = [[...WALLS.map(o => [o.x - o.hx, o.x + o.hx, 0, o.top, o.z - o.hz, o.z + o.hz]).filter(q => q[5] > -4.6 || q[0] > 3), ...DECK(0), [SHELF.x - SHELF.hx, SHELF.x + SHELF.hx, 1.75, 2.35, -5, SHELF.z + SHELF.hz]],
  [[-9, 9, HALL, 9, -6, -4.98], ...DECK(1), ...RACK_AT.flatMap(({ x, z }, i) => [...SHELVES.slice(0, RACKS[i].h).map(y => [x - CELL_W / 2, x + CELL_W * (RACKS[i].n - .5), HALL + y - .06, HALL + y - .01, z - RACK_D / 2, z + RACK_D / 2]), ...Array.from({ length: RACKS[i].n + 1 }, (_, k) => [x + CELL_W * (k - .5) - .03, x + CELL_W * (k - .5) + .03, HALL, HALL + 1.9, z - RACK_D / 2, z + RACK_D / 2])])]];
function hits(me, world, solids) { // deepest any point of the machine or its load gets into something
  let worst = { d: 0 }; const see = (p, what) => {
    for (const [i, [a, b, c, e, f, g]] of solids.entries()) { const d = Math.min(p.x - a, b - p.x, p.y - c, e - p.y, p.z - f, g - p.z); if (d > worst.d) worst = { d, what, solid: i, at: p.toArray().map(n => +n.toFixed(2)) }; }
    for (const o of world.boxes) { if (o === me.box || o === me.target) continue; const dx = p.x - o.pos.x, dz = p.z - o.pos.z, s = Math.sin(o.yaw), q = Math.cos(o.yaw), d = Math.min(o.dims[0] / 2 - Math.abs(q * dx - s * dz), o.dims[2] / 2 - Math.abs(s * dx + q * dz), p.y - o.pos.y, o.pos.y + o.dims[1] - p.y); if (d > worst.d) worst = { d, what, box: o.size, at: p.toArray().map(n => +n.toFixed(2)) }; }
  };
  me.rig.model.updateMatrixWorld(true);
  me.rig.model.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) see(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld), 'machine'); });
  if (me.box) { const [w, h, d] = me.box.dims, s = Math.sin(me.box.yaw), c = Math.cos(me.box.yaw); for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4; k++) { const x = (i / 4 - .5) * w, z = (k / 4 - .5) * d; see(v.set(me.box.pos.x + c * x + s * z, me.box.pos.y + .01 + h * .98 * j / 4, me.box.pos.z - s * x + c * z), 'load'); } }
  return worst;
}
// floors as they'd be with 18 boxes on them, none of them shut in
const FLOORS = [...Array(40).keys()].map(seed => litter(9, seed, ['S', 'M', 'L', 'S', 'XL', 'M', 'S'])).filter(f => ![0, 1].some(k => shutIn(f.slice(k * 9, k * 9 + 9), k))).slice(0, 8);
const crowd = (world, boxes, skip) => boxes.forEach((p, i) => { if (i !== skip) put(world, p.size, p.x, p.z, p.yaw); });
const low = [...CELLS.keys()].filter(i => !CELLS[i].h && !RACKS[CELLS[i].bay].light && [0, RACKS[CELLS[i].bay].n - 1].includes(CELLS[i].k)); // both ends of every bay
test('a lifter and its load never go through walls, racks, decks, boxes or the van', () => {
  const bad = []; let slowest = 0;
  let turn = 0; const run = (name, size, floor, from, dest, slot, boxes = FLOORS[0]) => {
    const owned = turn++ % 3 + 1, { world, me } = stage(floor, owned), parked = Object.values(RIGS[floor]).flatMap(homes => homes.slice(0, owned)), others = () => parked.filter(p => p !== me.rig.home).map(({ x, z, yaw }) => { const s = Math.cos(yaw), a = z + .02 * s, b = z + .62 * s; return [x - .36, x + .36, floor * HALL, floor * HALL + 1.2, Math.min(a, b), Math.max(a, b)]; }); if (!floor) { world.van = true; crowd(world, boxes, slot); }
    const b = put(world, size, from.x, from.z, from.yaw ?? (GOODS[from.where] && !SIZES[size].need ? Math.PI / 2 : 0), from.y || 0, from.where, from.n); let worst = { d: 0 }, t = 0;
    me.target = b; me.start((function* () { yield* me.carry(b, dest); yield* me.park(); })());
    while (me.busy && t < 60) { me.update(1 / 30); t += 1 / 30; if (me.rig && Math.round(t * 30) % 2 === 0) { const h = hits(me, world, [...FIXED[floor], ...(floor ? [] : VAN), ...others()]); if (h.d > worst.d) worst = { ...h, t: +t.toFixed(1) }; } }
    slowest = Math.max(slowest, t); if (worst.d > .03 || me.busy) bad.push(`${size} ${name}: ${JSON.stringify(worst)} ${t.toFixed(0)} s`);
  };
  FLOORS.forEach((f, k) => f.forEach((p, i) => { if (SIZES[p.size].need) run(`from ${k}.${i}`, p.size, 0, p, i % 2 ? { to: 'dock', kind: 'van' } : { to: 'up', n: 0 }, i, f); }));
  for (const size of ['L', 'XL']) {
    for (const n of [0, 1, 2, 3, 4, 5]) for (const spot of size === 'L' ? [0, 2] : [0, 1]) { const at = { ...baySpot(n, size, spot), where: 'bay', n }; run(`from bay ${n}.${spot}`, size, 0, at, { to: 'dock', kind: 'van' }); run(`to bay ${n}.${spot}`, size, 0, { ...deckSpot('down', 0, size, 0, true), where: 'down' }, { to: 'bay', n, spot }); }
    run('lift to lift', size, 1, { ...deckSpot('up', 1, size, 0, true), where: 'up' }, { to: 'down', n: 0 });
    run('off the lift', size, 0, { ...deckSpot('down', 0, size, 0, true), where: 'down' }, { to: 'dock', kind: 'van' });
    for (const n of low) { run(`into cell ${n}`, size, 1, { ...deckSpot('up', 1, size, 0, true), where: 'up' }, { to: 'store', n }); run(`out of cell ${n}`, size, 1, { ...cellAt(n, size), where: 'store', n }, { to: 'down', n: 0 }); }
  }
  console.log(`longest lifter job, there and back: ${slowest.toFixed(0)} s`); assert.deepEqual(bad, []);
});

test('nobody passes through a box, feet stay put, hands stay on', () => {
  const rows = [];
  let bad = 0;
  const run = (size, floor, from, dest, slot, boxes = FLOORS[0]) => {
    const { world, me } = stage(floor); if (!floor) crowd(world, boxes, slot);
    const b = put(world, size, from.x, from.z, from.yaw ?? (GOODS[from.where] && !SIZES[size].need ? Math.PI / 2 : 0), from.y || 0, from.where, from.n), r = perform(me, world, b, dest);
    rows.push(`${size.padEnd(2)} ${from.where || 'floor'}${from.n ?? ''} to ${dest.kind || dest.to + (dest.n ?? '')} ${r.secs.toFixed(1)} s, deepest ${(r.worst.d * 100).toFixed(1)} cm ${JSON.stringify(r.worst)}, foot slide ${(r.slide * 100).toFixed(1)} cm, reach short by ${(r.stretch * 100).toFixed(1)} cm`);
    if (r.worst.d > .012 || r.slide > .01 || r.stretch > .012) bad++;
  };
  FLOORS.slice(0, 2).forEach(f => f.forEach((p, i) => run(p.size, 0, p, i % 2 ? { to: 'up' } : { to: 'dock', kind: SIZES[p.size].need || i % 4 ? 'van' : 'bike' }, i, f)));
  for (const size of ['S', 'M', 'L', 'XL']) { // off the lift, onto a bay and off it again
    run(size, 0, { ...deckSpot('down', 0, size, 2, true), where: 'down' }, { to: 'bay', n: 1 }); run(size, 0, { ...baySpot(0, size, 0), where: 'bay', n: 0 }, { to: 'dock', kind: 'van' });
    run(size, 1, { ...deckSpot('up', 1, size, 2, true), where: 'up' }, { to: 'down', n: 0 }); run(size, 0, FLOORS[0].find(p => p.size === size) || { x: -3.8, z: 5.1 }, { to: 'bay', n: 1 }, FLOORS[0].findIndex(p => p.size === size)); // what loaders take straight from one lift to the other, or from the floor to a bay
    for (const n of SIZES[size].need ? [2, 17] : [2, 7, 12, 17, 32, 36]) { run(size, 1, { ...deckSpot('up', 1, size, 2, true), where: 'up' }, { to: 'store', n }); run(size, 1, { ...cellAt(n, size), where: 'store', n }, { to: 'down', n: 0 }); } // every shelf height, both ways round
  }
  for (const [floor, a, b, da, db] of [ // two parcels at once: a goes on top of b
    [0, { x: -3.8, z: 5.1 }, { x: -6.1, z: -.3 }, { to: 'up', spot: 2 }, { to: 'up', spot: 0 }], [0, { x: -3.8, z: 5.1 }, { x: -6.1, z: -.3 }, { to: 'bay', n: 1, spot: 1 }, { to: 'bay', n: 1, spot: 0 }], [0, { x: -3.8, z: 5.1 }, { x: -6.1, z: -.3 }, { to: 'bay', n: 1, spot: 3 }, { to: 'bay', n: 1, spot: 0 }], [1, { ...deckSpot('up', 1, 'S', 3, true), where: 'up' }, { ...deckSpot('up', 1, 'S', 5, true), where: 'up' }, { to: 'store', n: 12 }, { to: 'store', n: 7 }],
    [1, { ...cellAt(12, 'S'), where: 'store', n: 12 }, { ...cellAt(2, 'S'), where: 'store', n: 2 }, { to: 'down', n: 0, spot: 2 }, { to: 'down', n: 0, spot: 0 }], [1, { ...cellAt(2, 'S'), where: 'store', n: 2 }, { ...cellAt(7, 'S'), where: 'store', n: 7 }, { to: 'down', n: 0, spot: 2 }, { to: 'down', n: 0, spot: 0 }],
    [0, { ...baySpot(0, 'S', 3), where: 'bay', n: 0 }, { ...baySpot(0, 'S', 4), where: 'bay', n: 0 }, { to: 'up', spot: 2 }, { to: 'up', spot: 0 }]]) {
    const { world, me } = stage(floor), [top, low] = [a, b].map(p => put(world, 'S', p.x, p.z, p.yaw ?? 0, p.y || 0, p.where, p.n)), r = perform(me, world, low, db, { box: top, dest: da });
    rows.push(`2S ${b.where || 'floor'}${b.n ?? ''} to ${db.to}${db.n ?? ''} ${r.secs.toFixed(1)} s, deepest ${(r.worst.d * 100).toFixed(1)} cm ${JSON.stringify(r.worst)}, foot slide ${(r.slide * 100).toFixed(1)} cm, reach short by ${(r.stretch * 100).toFixed(1)} cm`);
    if (r.worst.d > .012 || r.slide > .01 || r.stretch > .012 || top.by || low.by) bad++;
  }
  console.log(rows.join('\n'));
  assert.equal(bad, 0);
});

test('someone who puts a lifter away before a trolley run keeps the trolley', () => {
  const { me } = stage(1), box = { size: 'S', dims: [.34, .26, .28], where: 'store', n: 0, pos: { x: 0, z: 0 } }, cart = { floor: 1, home: {}, freed: 0, free() { this.freed++; } }; me.rig = { bay: { by: null, homes: [{ x: 0, z: 0, yaw: 0 }], parked: [] } }; me.shove = function* () {}; me.drive = function* () { yield; }; // stops at the lifter's place
  me.start(me.haul([{ box, dest: { to: 'down', n: 0 } }], cart)); assert.equal(cart.freed, 0);
});
test('the night shift rides an empty trolley on its bed and back off it, and two palms meet in a high five', () => {
  const { me } = stage(1), cart = { pos: { x: 1.8, z: -.6 }, yaw: 0, items: [], get at() { return { x: this.pos.x, z: this.pos.z, yaw: this.yaw }; } }, to = { x: -3, z: 2.8, yaw: Math.PI / 2 }; me.late = true; let rode = 0, off = 0;
  me.start(me.shove(cart, to, true));
  for (let t = 0; me.busy && t < 40; t += 1 / 60) { me.update(1 / 60); if (me.surf === 1) { rode++; off = Math.max(off, Math.hypot(me.model.position.x - cart.pos.x, me.model.position.z - cart.pos.z), Math.abs(me.model.position.y - me.pos.y - .5), me.body.stretch); } }
  assert.ok(!me.busy && rode > 60, `rode ${rode} frames`); assert.ok(off < .06, `off the bed or out of reach by ${off}`); assert.equal(me.surf, 0);
  const p = pusher(to); assert.ok(Math.hypot(me.pos.x - p.x, me.pos.z - p.z) < .02);
  for (const far of [.55, .75, .95]) {
    const other = stage(1).me; other.pos.set(me.pos.x + far * .6, me.pos.y, me.pos.z + far * .8); const yaw = other.yaw; let gap = 9, bend = 0; const palm = w => { w.model.updateMatrixWorld(true); return w.body.bones.hand_r.o.getWorldPosition(new Vector3()); };
    me.greet(other, () => { gap = -1; }); other.greet(me);
    for (let t = 0; me.aside && t < 5; t += 1 / 60) { me.update(1 / 60); other.update(1 / 60); bend = Math.max(bend, me.body.bend, other.body.bend); if (gap === -1) gap = palm(me).distanceTo(palm(other)); }
    assert.ok(gap < .12 && bend < .02, `${far} m: wrists ${gap} apart, bent ${bend}`); assert.ok(!me.aside && !other.aside && me.grip === 0 && Math.abs(other.yaw - yaw) < 1e-6);
  }
});
test('two people who meet both step aside and walk on without touching or stopping', () => {
  for (const [name, from, to] of [['head on', [-2, 0], [2, 0]], ['a little off', [-2, .15], [2, .15]], ['crossing', [0, -2], [0, 2]]]) {
    const { world, me } = stage(), other = stage().me, both = [me, other], at = ([x, z]) => ({ x: SPOT.x + x, z: SPOT.z + z }), aside = [0, 0]; other.world = world; me.rank = 0; other.rank = 1;
    world.dodge = (w, ux, uz, d) => dodge(w, both.filter(o => o !== w), () => world.solids(w), ux, uz, d); world.open = (w, p) => lineClear(w.pos, p, world.solids(w), .25);
    Object.assign(me.pos, at([2, 0])); Object.assign(other.pos, at(from)); me.start(me.walk(at([-2, 0]))); other.start(other.walk(at(to))); let gap = 9, still = 0, t = 0;
    for (; both.some(w => w.busy) && t < 20; t += 1 / 60) { both.forEach((w, i) => { w.update(1 / 60); aside[i] = Math.max(aside[i], Math.abs(i && name === 'crossing' ? w.pos.x - SPOT.x : w.pos.z - SPOT.z - (i ? from[1] : 0))); if (t > .3 && t < 1.6 && w.speed < .05) still += 1 / 60; }); gap = Math.min(gap, Math.hypot(me.pos.x - other.pos.x, me.pos.z - other.pos.z)); }
    assert.ok(t < 20 && gap > .45, `${name}: came within ${gap} m`); assert.equal(still, 0, `${name}: stood still`); if (name !== 'crossing') assert.ok(Math.min(...aside) > .1, `${name}: stepped aside ${aside}`);
  }
});

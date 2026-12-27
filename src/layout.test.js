import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKS, CELLS, SIZES, TODAY } from './sim.js';
import { cellAt, deckSpot, baySpot, RACK_AT, CELL_W, RACK_D, SHELVES, GOODS, BAY, DOCK, PENS, LIFT, WALLS, RIGS, CARTS, CART, SHAFTS, WAYS, setBelts, liftYaw, hallWalls, HOME, HOMEWARD, CORNER, alongside } from './layout.js';
import { findPath, standable, rigHits, touches } from './nav.js';
import { pusher, PUSHED, createTrolleys } from './trolley.js';
import { shutIn } from './landing.js';
import { litter } from './testing.js';

const rect = (x, z, w, d) => [x - w / 2, x + w / 2, z - d / 2, z + d / 2], hit = (a, b) => a[0] < b[1] - 1e-6 && b[0] < a[1] - 1e-6 && a[2] < b[3] - 1e-6 && b[2] < a[3] - 1e-6;
const BAYS = [...DOCK.z.keys(), ...TODAY], left = n => TODAY.includes(n) ? BAY.today : BAY.x;
const bay = n => [left(n), left(n) + BAY.dx * 3, ...[BAY.z[n] - BAY.face[n] * BAY.dz / 2, BAY.z[n] + BAY.face[n] * BAY.dz * 1.5].sort((a, b) => a - b)];
const deck = way => rect(GOODS[way].x, GOODS[way].z, GOODS.w, GOODS.d), wall = WALLS.map(w => rect(w.x, w.z, w.hx * 2, w.hz * 2));
const clear = parts => { for (const [i, a] of parts.entries()) for (const b of parts.slice(0, i)) assert.ok(!hit(a[1], b[1]), `${a[0]} touches ${b[0]}`); };

// a parked lifter from its handle to its clamp
const gear = f => Object.entries(RIGS[f]).flatMap(([k, homes]) => homes.map((p, i) => [k + i, rect(p.x, p.z + .33 * Math.cos(p.yaw), k === 'dolly' ? .5 : .8, .68)])).concat(CARTS[f].map((c, i) => ['trolley ' + i, rect(c.x, c.z, CART.w, CART.l)]), SHAFTS.map((s, i) => ['shaft ' + i, rect(s.x, s.z, s.hx * 2, s.hz * 2)]));

test('nothing on the ground floor stands in anything else, with belts of any length', () => {
  for (const rows of [3, 5, 7]) { setBelts(rows);
  clear([...PENS.map((p, i) => ['pen ' + i, [p.x0, p.x1, p.z0, p.z1]]), ['up', deck('up')], ['down', deck('down')], ...BAYS.map(n => ['bay ' + n, bay(n)]), ...gear(0), ['lift door', rect(LIFT.x, -3.9, LIFT.wide - .2, .9)]]); }
  setBelts(3);
});
test('boxes stay where they land: inside the pen, clear of each other, and nearly always within reach', () => {
  let shut = 0; for (let seed = 1; seed <= 8; seed++) for (const n of [6, 9]) { const all = litter(n, seed, ['S', 'M', 'S', 'L', 'M', 'S', 'XL', 'M', 'S']);
    for (const k of [0, 1]) { const boxes = all.slice(k * n, k * n + n), p = PENS[k]; shut += shutIn(boxes, k);
      for (const [i, b] of boxes.entries()) { const [w, , d] = SIZES[b.size].dims, c = Math.abs(Math.cos(b.yaw)), s = Math.abs(Math.sin(b.yaw)), hx = (w * c + d * s) / 2 - 1e-6, hz = (w * s + d * c) / 2 - 1e-6; assert.ok(b.x - hx >= p.x0 && b.x + hx <= p.x1 && b.z - hz >= p.z0 && b.z + hz <= p.z1);
        for (const o of boxes.slice(0, i)) assert.ok(!touches(b.x, b.z, w / 2, d / 2, b.yaw, { x: o.x, z: o.z, yaw: o.yaw, hx: SIZES[o.size].dims[0] / 2, hz: SIZES[o.size].dims[2] / 2 })); } } }
  assert.ok(shut <= 3, `${shut} of 240 shut in`); const wall = [-6, -5, -4].map(x => ({ x, z: 0, yaw: 0, size: 'XL' })); assert.equal(shutIn([...wall, { x: -5, z: 1, yaw: 0, size: 'S' }], 0), 0); assert.equal(shutIn([{ x: -6, z: -1, yaw: 0, size: 'S' }, { x: -5.2, z: -1, yaw: 0, size: 'XL' }, { x: -6, z: -.1, yaw: 0, size: 'XL' }, { x: -6, z: -1.9, yaw: 0, size: 'XL' }], 0) > 0, true);
});
test('racks, decks and lifting gear upstairs keep apart, with room to work', () => {
  const rack = RACKS.map((r, i) => rect(RACK_AT[i].x + (r.n - 1) * CELL_W / 2, RACK_AT[i].z, r.n * CELL_W, RACK_D));
  for (const rows of [3, 5, 7]) { setBelts(rows); clear([...rack.map((r, i) => [RACKS[i].name, r]), ['up', deck('up')], ['down', deck('down')], ...gear(1), ['lift door', rect(LIFT.x, -3.9, LIFT.wide - .2, .9)]]); } setBelts(3);
  RACKS.forEach((r, i) => { const front = rack[i][RACK_AT[i].face > 0 ? 3 : 2], need = r.light ? 1.1 : 2.3, lane = [rack[i][0], rack[i][1], ...(RACK_AT[i].face > 0 ? [front, front + need] : [front - need, front])]; for (const [j, o] of rack.entries()) assert.ok(j === i || !hit(lane, o), `${r.name} has no aisle past ${RACKS[j].name}`); });
});
test('every floor bay is painted in front of its own dock', () => { DOCK.z.forEach((z, n) => { const b = bay(n); assert.ok(Math.abs((b[2] + b[3]) / 2 - z) < .25, `${n}`); }); });
test('lifting gear has 1.7 m in front of every floor bay', () => { DOCK.z.forEach((_, n) => { const b = bay(n), front = BAY.face[n] > 0 ? [b[0], b[1], b[3], b[3] + 1.7] : [b[0], b[1], b[2] - 1.7, b[2]]; DOCK.z.forEach((_, m) => assert.ok(m === n || !hit(front, bay(m)), `${n} ${m}`)); }); });
test('boxes fit their cells, lift decks and floor bays without touching', () => {
  const at = (p, s) => rect(p.x, p.z, SIZES[s].dims[0], SIZES[s].dims[2]), on = (s, i) => { const p = deckSpot('up', 0, s, i), [w, , d] = SIZES[s].dims; return SIZES[s].need ? rect(p.x, p.z, w, d) : rect(p.x, p.z, d, w); };
  CELLS.forEach((c, i) => { const p = cellAt(i, 'M'); assert.ok(p.z > -5 && p.z < 10 && Math.abs(p.x) < 7); });
  assert.ok(SHELVES[0] + SIZES.XL.dims[1] < SHELVES[1] && SHELVES[1] + SIZES.M.dims[1] < SHELVES[2] && SIZES.XL.dims[0] < CELL_W);
  clear([0, 1, 2, 3].map(i => ['m' + i, on('M', i)])); clear([['l0', on('L', 0)], ['l2', on('L', 2)]]); clear([['l0', on('L', 0)], ['m2', on('M', 2)], ['m3', on('M', 3)]]);
  clear([0, 1, 2, 3, 4, 5].map(i => ['l' + i, at(baySpot(0, 'L', i), 'L')])); clear([['xl', at(baySpot(0, 'XL', 0), 'XL')], ['l2', at(baySpot(0, 'L', 2), 'L')], ['l5', at(baySpot(0, 'L', 5), 'L')]]);
});
test('every dock, its floor bay and the pavement can be reached on foot, with boxes all over the place', () => {
  const solids = [...WALLS, ...Object.values(GOODS).filter(g => g.x !== undefined).map(g => ({ x: g.x, z: g.z, hx: GOODS.w / 2, hz: GOODS.d / 2 })), ...litter(12).map(b => ({ ...b, hx: SIZES[b.size].dims[0] / 2, hz: SIZES[b.size].dims[2] / 2 })), ...BAYS.flatMap(n => [0, 1, 2, 3, 4, 5].map(i => ({ ...baySpot(n, 'M', i), hx: .25, hz: .25 })))];
  for (const r of [.27, .37]) for (const from of [HOME, { x: 6.6, z: -1.9 }, { x: -6.2, z: 10 }]) {
    for (const [n, z] of DOCK.z.entries()) { assert.ok(findPath(from, { x: 7, z }, solids, r), `dock ${n}`); const b = baySpot(n, 'M', 4); assert.ok(findPath(from, { x: b.x, z: b.z + BAY.face[n] * .8 }, solids, r), `bay ${n}`); }
    for (const c of CORNER) assert.ok(findPath(from, { x: c.x, z: HOMEWARD.edge }, solids, r));
  }
});
test('every rack, both belts and the lifts can be reached on foot among the racks', () => {
  const solids = [...hallWalls(RACKS.map(() => true)), ...['up', 'down'].map(way => ({ x: GOODS[way].x, z: GOODS[way].z, hx: GOODS.w / 2, hz: GOODS.d / 2 })), ...CARTS[1].map(c => ({ x: c.x, z: c.z, hx: .19, hz: CART.l / 2 }))];
  for (const r of [.29, .37]) for (const to of [...CELLS.map((_, i) => { const c = cellAt(i, 'M'); return { x: c.x, z: RACK_AT[CELLS[i].bay].z + c.face * 1.0 }; }), ...['up', 'down'].map(way => ({ x: GOODS[way].x, z: GOODS[way].z + GOODS[way].dir * 1.7 }))]) assert.ok(findPath({ x: LIFT.x, z: LIFT.out }, to, solids, r), JSON.stringify(to));
});
test('someone can stand at the open side of both belts, at every row, on both floors', () => {
  for (const rows of [3, 5, 7]) { setBelts(rows);
    const belts = WAYS.map(way => ({ x: GOODS[way].x, z: GOODS[way].z, hx: GOODS.w / 2, hz: GOODS.d / 2 })), [w, , d] = SIZES.XL.dims;
    const floors = [[HOME, [...WALLS, ...belts, ...litter(12).map(b => ({ ...b, hx: SIZES[b.size].dims[0] / 2, hz: SIZES[b.size].dims[2] / 2 })), ...BAYS.flatMap(n => [0, 1, 2, 3, 4, 5].map(i => ({ ...baySpot(n, 'M', i), hx: .25, hz: .2 })))]], [{ x: LIFT.x, z: LIFT.out }, [...hallWalls(RACKS.map(() => true)), ...belts]]];
    for (const [f, [from, solids]] of floors.entries()) for (const way of WAYS) for (let i = 0; i < rows * 2; i++) { const p = deckSpot(way, f, 'M', i, true), yaw = liftYaw(way, 'M'), at = { x: p.x - Math.sin(yaw) * (.35 + SIZES.M.dims[2] / 2), z: p.z }; assert.ok(Math.abs(at.x - GOODS[way].x) > GOODS.w / 2 + .25); assert.ok(standable(at, solids, .25), `${way} ${f} ${i} of ${rows}`); assert.ok(rows < 7 || findPath(from, at, solids, .27), `${way} ${f} ${i} of ${rows}`); }
  }
  setBelts(3);
});
test('a trolley for a floor bay is left next to it, never on a marked area', () => {
  const carts = createTrolleys({ scene: { add() {} }, mats: {}, weld: m => m }, { solids: () => WALLS }, new Map(), [0, 4]), c = carts.add(0);
  for (const n of BAYS) { const w = { reach: b => ({ at: { x: b.pos.x, z: b.pos.z + BAY.face[n] * .8 } }) }, q = c.near([0, 1, 2, 3, 4, 5].map(i => ({ where: 'bay', n, pos: baySpot(n, 'M', i) })), w); assert.ok(q, `${n}`); assert.ok(Math.hypot(q.x - bay(n)[0], q.z - BAY.z[n]) < 5);
    for (const m of BAYS) { const [x0, x1, z0, z1] = bay(m), along = Math.abs(Math.sin(q.yaw)) > .5, hx = (along ? CART.l : CART.w) / 2, hz = (along ? CART.w : CART.l) / 2; assert.ok(q.x + hx <= x0 || q.x - hx >= x1 || q.z + hz <= z0 || q.z - hz >= z1, `${n} on ${m}`); } }
});
test('a trolley fits alongside a belt, with room to stand between them at every row', () => {
  for (const rows of [3, 5, 7]) { setBelts(rows); for (const [f, walls] of [WALLS, hallWalls(RACKS.map(() => true))].entries()) for (const way of WAYS) for (let k = 0; k < rows; k++) {
    const belts = WAYS.map(w => ({ x: GOODS[w].x, z: GOODS[w].z, hx: GOODS.w / 2, hz: GOODS.d / 2 })), s = deckSpot(way, f, 'M', k * 2, true), name = `${rows} ${f} ${way} ${k}`, q = [alongside(way, s.z), alongside(way, GOODS[way].from)].find(q => !rigHits(pusher(q), [...walls, ...belts], PUSHED));
    assert.ok(q, name); assert.ok(standable({ x: s.x + GOODS[way].dir * .53, z: s.z }, [...walls, ...belts, { x: q.x, z: q.z, hx: CART.w / 2, hz: CART.l / 2 }], .26), name);
  } } setBelts(3);
});

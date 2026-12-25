import test from 'node:test';
import assert from 'node:assert/strict';
import { RACKS, CELLS, SIZES } from './sim.js';
import { cellAt, deckSpot, baySpot, RACK_AT, CELL_W, RACK_D, SHELVES, GOODS, BAY, DOCK, SLOTS, LIFT, WALLS, RIGS, HOME, HOMEWARD, CORNER } from './layout.js';
import { findPath } from './nav.js';

const rect = (x, z, w, d) => [x - w / 2, x + w / 2, z - d / 2, z + d / 2], hit = (a, b) => a[0] < b[1] - 1e-6 && b[0] < a[1] - 1e-6 && a[2] < b[3] - 1e-6 && b[2] < a[3] - 1e-6;
const bay = n => [BAY.x, BAY.x + BAY.dx * 3, ...[BAY.z[n] - BAY.face[n] * BAY.dz / 2, BAY.z[n] + BAY.face[n] * BAY.dz * 1.5].sort((a, b) => a - b)];
const deck = way => rect(GOODS[way].x, GOODS.z, GOODS.w, GOODS.d), wall = WALLS.map(w => rect(w.x, w.z, w.hx * 2, w.hz * 2));
const clear = parts => { for (const [i, a] of parts.entries()) for (const b of parts.slice(0, i)) assert.ok(!hit(a[1], b[1]), `${a[0]} touches ${b[0]}`); };

// a parked lifter from its handle to its clamp
const gear = f => Object.entries(RIGS[f]).flatMap(([k, homes]) => homes.map((p, i) => [k + i, rect(p.x, p.z + .33 * Math.cos(p.yaw), k === 'dolly' ? .5 : .8, .68)]));

test('nothing on the ground floor stands in anything else', () => {
  const [w, , d] = SIZES.XL.dims;
  clear([...SLOTS.map((p, i) => ['slot ' + i, rect(p.x, p.z, w, d)]), ['up', deck('up')], ['down', deck('down')], ...DOCK.z.map((_, n) => ['bay ' + n, bay(n)]), ...gear(0), ['lift door', rect(LIFT.x, -3.9, LIFT.wide - .2, .9)]]);
});
test('racks, decks and lifting gear upstairs keep apart, with room to work', () => {
  const rack = RACKS.map((r, i) => rect(RACK_AT[i].x + (r.n - 1) * CELL_W / 2, RACK_AT[i].z, r.n * CELL_W, RACK_D));
  clear([...rack.map((r, i) => [RACKS[i].name, r]), ['up', deck('up')], ['down', deck('down')], ...gear(1), ['lift door', rect(LIFT.x, -3.9, LIFT.wide - .2, .9)]]);
  RACKS.forEach((r, i) => { const front = rack[i][RACK_AT[i].face > 0 ? 3 : 2], need = r.light ? 1.1 : 2.3, lane = [rack[i][0], rack[i][1], ...(RACK_AT[i].face > 0 ? [front, front + need] : [front - need, front])]; for (const [j, o] of rack.entries()) assert.ok(j === i || !hit(lane, o), `${r.name} has no aisle past ${RACKS[j].name}`); });
});
test('lifting gear has 1.7 m in front of every floor bay', () => { DOCK.z.forEach((_, n) => { const b = bay(n), front = BAY.face[n] > 0 ? [b[0], b[1], b[3], b[3] + 1.7] : [b[0], b[1], b[2] - 1.7, b[2]]; DOCK.z.forEach((_, m) => assert.ok(m === n || !hit(front, bay(m)), `${n} ${m}`)); }); });
test('boxes fit their cells, lift decks and floor bays without touching', () => {
  const at = (p, s) => rect(p.x, p.z, SIZES[s].dims[0], SIZES[s].dims[2]);
  CELLS.forEach((c, i) => { const p = cellAt(i, 'M'); assert.ok(Math.abs(p.z) < 5 && Math.abs(p.x) < 7); });
  assert.ok(SHELVES[0] + SIZES.XL.dims[1] < SHELVES[1] && SHELVES[1] + SIZES.M.dims[1] < SHELVES[2] && SIZES.XL.dims[0] < CELL_W);
  clear([0, 1, 2, 3].map(i => ['m' + i, at(deckSpot('up', 0, 'M', i), 'M')])); clear([['l0', at(deckSpot('up', 0, 'L', 0), 'L')], ['l2', at(deckSpot('up', 0, 'L', 2), 'L')]]); clear([['l0', at(deckSpot('up', 0, 'L', 0), 'L')], ['m2', at(deckSpot('up', 0, 'M', 2), 'M')], ['m3', at(deckSpot('up', 0, 'M', 3), 'M')]]);
  clear([0, 1, 2, 3, 4, 5].map(i => ['l' + i, at(baySpot(0, 'L', i), 'L')])); clear([['xl', at(baySpot(0, 'XL', 0), 'XL')], ['l2', at(baySpot(0, 'L', 2), 'L')], ['l5', at(baySpot(0, 'L', 5), 'L')]]);
});
test('every dock, its floor bay and the pavement can be reached on foot, with boxes all over the place', () => {
  const [w, , d] = SIZES.XL.dims, solids = [...WALLS, ...Object.values(GOODS).filter(g => g.x !== undefined).map(g => ({ x: g.x, z: GOODS.z, hx: GOODS.w / 2, hz: GOODS.d / 2 })), ...SLOTS.map(p => ({ ...p, hx: w / 2, hz: d / 2 })), ...DOCK.z.flatMap((_, n) => [0, 1, 2, 3, 4, 5].map(i => ({ ...baySpot(n, 'M', i), hx: .25, hz: .25 })))];
  for (const r of [.27, .37]) for (const from of [HOME, { x: 6.6, z: -1.9 }, { x: -6.2, z: 10 }]) {
    for (const [n, z] of DOCK.z.entries()) { assert.ok(findPath(from, { x: 7, z }, solids, r), `dock ${n}`); const b = baySpot(n, 'M', 4); assert.ok(findPath(from, { x: b.x, z: b.z + BAY.face[n] * .8 }, solids, r), `bay ${n}`); }
    for (const c of CORNER) assert.ok(findPath(from, { x: c.x, z: HOMEWARD.edge }, solids, r));
  }
});

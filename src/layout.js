// Where things are, in metres. three.js axes: x right, y up, z towards the camera. Must match tools/build_assets.py.
import { SIZES, CARRIERS, CELLS, RACKS, YARD, decks } from './sim.js';

export const FLOOR_H = 3.7;
/** Garage on the ground, racks on the first floor, units from the second up once there's an office floor. The garage alone has neither. */
export const UNITS = 2, floorsOf = sim => sim.s.stage ? UNITS + sim.s.floors : 1;
/** Middle of a unit, on its floor. */
export const roomAt = i => ({ x: (i % 3 - 1) * 4.72, y: (UNITS + Math.floor(i / 3)) * FLOOR_H, f: UNITS + Math.floor(i / 3) });
const COLS = [-6.1, -4.85, -3.6, -2.35];
// first the rows by an open aisle, so freight never lands in a corner
export const SLOTS = [1.75, -.65, -1.75, -4.13].flatMap(z => COLS.map(x => ({ x, z })));
/** Where floor box n lies. Any beyond the marked places lie between them. */
export const slotAt = n => SLOTS[n] || { x: SLOTS[n % SLOTS.length].x + .62, z: SLOTS[n % SLOTS.length].z };
/** Goods lifts in the back wall. Each has a roller deck in front of it on both floors: middle and size of the deck, its height, and the middle of the cage behind the wall. */
export const GOODS = { up: { x: -.2 }, down: { x: 2.1 }, z: -4.2, w: 1.34, d: 1.42, y: .5, cage: -6.03 };
/** Bottom middle of a box on a lift's deck. floor: 0 or 1. row: 'back' or 'front' puts it against that edge of the deck, whatever its place. */
export function deckSpot(way, floor, size, spot, row = spot < 2 ? 'back' : 'front') { const [w, , d] = SIZES[size].dims, end = GOODS.d / 2 - .04 - d / 2; return { x: GOODS[way].x + (w > .6 ? 0 : spot % 2 ? .33 : -.33), y: (floor ? HALL : 0) + GOODS.y, z: GOODS.z + (row === 'back' ? -end : end) }; }
/** Floor bays, one in front of each street dock: left edge, middle of the back row, the way it faces, and how far apart the places are. */
export const BAY = { x: 2.95, z: [-.6, -4.5, 2.6], face: [-1, 1, -1], dx: .75, dz: .7 };
export const baySpot = (n, size, spot) => ({ x: BAY.x + BAY.dx * (spot % 3 + (size === 'XL' ? 1 : .5)), y: 0, z: BAY.z[n] + BAY.face[n] * BAY.dz * (size === 'XL' ? .5 : Math.floor(spot / 3)) });
export const DOCK = { x: 7.9, z: [-.6, -3.4, 2.2] };
// Drones land on a deck over the roof. y is above the roof, which is the top of the building. Must match lift() in tools/build_assets.py
export const PADS = [{ x: 5.7, z: -.55 }, { x: 9.6, z: -.55 }], DECK = .7;
/** The crew's lift in the back wall, beside the docks: middle of the cabin, where you stand in it, just outside it on any floor, and where you wait. */
export const LIFT = { x: 6.17, z: -5.05, stand: -5.29, out: -3.45, gate: -4.42, wait: [{ x: 6.0, z: -1.85 }, { x: 5.2, z: -2.7 }] };
/** The tail of whatever is parked at a dock. */
export const berth = (sim, n) => sim.pad(n) ? { ...PADS[n - YARD], y: floorsOf(sim) * FLOOR_H + DECK } : { x: DOCK.x, y: 0, z: DOCK.z[n] };
// lifting gear, one set on the ground and one among the racks
export const RIGS = [{ dolly: { x: .3, z: 1.92, yaw: 0 }, grav: { x: 1.7, z: 1.92, yaw: 0 } }, { dolly: { x: 3.5, z: -4.1, yaw: Math.PI }, grav: { x: 4.6, z: -4.1, yaw: Math.PI } }];
// Everything fixed that a person or a lifter could run into, measured from the model: from x0 to x1, z0 to z1, up to a height
export const WALLS = [[-9, -6.95, -6, 5, 9], [-7, -6.6, -4.95, -2.97, 9], [-7, -6.81, -2.97, -2.45, 9], [-7, -6.8, 1.53, 3.2, 9], [-9, 5.45, -6, -4.64, 9], [5.45, 6.9, -6, -4.36, 9], [6.9, 7.56, -6, -4.41, 9], [6.85, 7.5, 2.72, 3.2, 9], [7.44, 7.56, -2.25, -1.75, .34], [7.44, 7.56, .55, 1.05, .34]]
  .map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top }));
/** The shelf above the back floor bay. A person fits under it, a raised load doesn't. */
export const SHELF = { x: 3.95, z: -5.2, hx: 1.0, hz: .76, top: 9, over: true };
/** Hulls as a lifter sees them, measured from the tail: start, length, half width, height. */
export const HULLS = { van: [-.27, 5.9, 1.21, 3.2], bike: [0, 2.8, .42, 1.23], drone: [-.56, 2.9, 1.56, 1.54], android: [0, 3.9, .66, 1.9] };
export const HOME = { x: -.52, z: 2.35 };
/** Trolleys: where each stands when nobody needs it, on the ground and among the racks. yaw is the way its handle points. Size of the bed and its height; two boxes along it and two on top. */
export const CARTS = [[{ x: -1.3, z: 1.95, yaw: Math.PI }, { x: 2.5, z: 1.95, yaw: Math.PI }], [{ x: -.98, z: -.98, yaw: Math.PI }, { x: 3.04, z: -.98, yaw: Math.PI }]], CART = { w: .46, l: 1.12, y: .5, off: .275 };
/** Where a trolley stands to hand boxes over by itself, and where its user stands meanwhile. */
export const quay = (where, n) => where === 'dock' ? { x: 6.95, z: DOCK.z[n], yaw: 0, by: { x: 6.05, z: DOCK.z[n] + (n === 1 ? .8 : 0) } } : { x: GOODS[where].x, z: -2.86, yaw: Math.PI / 2, by: { x: GOODS[where].x + .25, z: -2.05 } };
// y is above the second floor. The office is the right-hand room, where the lift comes up
export const OFFICE = { boss: { x: 4.82, z: -3.45, y: .16 }, sales: [{ x: 3.27, z: -2.05, y: .06 }, { x: 3.27, z: -.30, y: .06 }], manager: [{ x: 5.07, z: -.95, y: .06 }], desk: 1.03 };
// the automation desk, measured from the middle of whichever room it's in
export const CONSOLE = { x: -1.2, z: -1.10, y: .06, top: .84 };
// top and up: length and height of the upper deck. bed height, usable depth, sideways offset of the two columns of small boxes. Mirrors CARRIERS in sim.js
export const BEDS = { bike: { y: .785, len: 1.0, off: .205, wide: .8 }, van: { y: .625, len: 3.4, off: .4, wide: 1.4, top: CARRIERS.van.top, up: .92 }, drone: { y: .505, len: 1.0, off: .185, wide: .74 }, android: { y: .455, len: 2.75, off: .3, wide: 1.2 } };

/** Centres of boxes packed two abreast from one end: [{ s, off }], s metres from that end. */
export function pack(sizes, off, wide = 1.2, cols = [], top = 0) {
  const load = decks(wide, top);
  return sizes.map((k, i) => {
    const [w, , d] = SIZES[k].dims, { up, was: [a, b] } = load.add(k, cols[i]);
    if (w * 2 + .05 > wide) return { s: Math.max(a, b) + d / 2 + .03, off: 0, up };
    const left = cols[i] === undefined ? a <= b : cols[i] === 0, s = left ? a : b;
    return { s: s + d / 2 + .03, off: left ? -off : off, up };
  });
}

// the rack hall. Where each bay's first cell is, and the shelves. People work from the aisle beside it: face is the side they stand on. Must match RACKS and SHELVES in tools/build_assets.py
export const RACK_AT = [{ x: -6.3, z: -4.5, face: 1 }, { x: -6.3, z: -1, face: -1 }, { x: -6.3, z: 1.1, face: -1 }, { x: 3.95, z: -1, face: -1 }, { x: -1.8, z: 1.1, face: -1 }, { x: 2.7, z: 1.1, face: -1 }], CELL_W = 1.1, RACK_D = .94;
export const HALL = FLOOR_H + .06, SHELVES = [.14, 1.18, 1.76];
/** Bottom middle of a box in a cell, up against the side people work from. */
export const cellAt = (i, size) => { const c = CELLS[i], r = RACK_AT[c.bay]; return { x: r.x + c.k * CELL_W, y: HALL + SHELVES[c.h], z: r.z + r.face * (RACK_D / 2 - .04 - SIZES[size].dims[2] / 2), face: r.face }; };
/** Fixed things on the rack floor: the outer walls, the lift, and the racks that have been built. */
export const hallWalls = racks => [[-9, -6.95, -6, 4, 9], [6.95, 9, -6, 4, 9], [-9, 9, -6, -4.95, 9], [-9, 9, 1.62, 5, 9], [5.45, 6.9, -6, -4.36, 9], ...RACK_AT.flatMap((r, i) => racks[i] ? [[r.x - CELL_W / 2, r.x + CELL_W * (RACKS[i].n - .5), r.z - RACK_D / 2, r.z + RACK_D / 2, 9]] : [])].map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top }));

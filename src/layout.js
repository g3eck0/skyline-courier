// Where things are, in metres. three.js axes: x right, y up, z towards the camera. Must match tools/build_assets.py.
import { SIZES, CARRIERS, CELLS, RACKS, YARD, decks } from './sim.js';

export const FLOOR_H = 3.7;
/** How far the forecourt, with docks 4 to 6, reaches beyond the front of the building. Must match FRONT in tools/build_assets.py */
export const FRONT = 8.4;
/** Garage on the ground, racks on the first floor, units from the second up once there's an office floor. The garage alone has neither. */
export const UNITS = 2, floorsOf = sim => sim.s.stage ? UNITS + sim.s.floors : 1;
/** Middle of a unit, on its floor. */
export const roomAt = i => ({ x: (i % 3 - 1) * 4.72, y: (UNITS + Math.floor(i / 3)) * FLOOR_H, f: UNITS + Math.floor(i / 3) });
const COLS = [-6.1, -4.85, -3.6, -2.35];
// first the rows by an open aisle, so freight never lands in a corner
export const SLOTS = [1.75, -.65, -1.75, -4.13].flatMap(z => COLS.map(x => ({ x, z })));
/** Where floor box n lies. Any beyond the marked places lie between them. */
export const slotAt = n => SLOTS[n] || { x: SLOTS[n % SLOTS.length].x + .62, z: SLOTS[n % SLOTS.length].z };
/** Goods lifts in the back wall. Each has a belt in front of it on both floors: middle and size of the belt, its height, and the middle and depth of the cage behind the wall. */
export const GOODS = { up: { x: -.2 }, down: { x: 2.1 }, z: -3.86, w: 1.34, d: 2.1, y: .5, cage: -6.03, deep: 1.42 };
/** Bottom middle of a box on a lift's belt. floor: 0 or 1. row: 'front' puts it against that edge, whatever its place. */
export function deckSpot(way, floor, size, spot, row = spot < 2 ? 'back' : spot > 3 || size === 'XL' ? 'front' : 'middle') { const [w, , d] = SIZES[size].dims, end = GOODS.d / 2 - .04 - d / 2; return { x: GOODS[way].x + (w > .6 ? 0 : spot % 2 ? .33 : -.33), y: (floor ? HALL : 0) + GOODS.y, z: GOODS.z + (row === 'back' ? -end : row === 'front' ? end : 0) }; }
/** The same for its place in the lift itself, which holds two rows. */
export const cageZ = (size, spot) => GOODS.cage + (GOODS.deep / 2 - .04 - SIZES[size].dims[2] / 2) * (spot < 2 ? -1 : 1);
/** Floor bays, one in front of each street dock: left edge, middle of the back row, the way it faces, and how far apart the places are. */
export const BAY = { x: 2.95, z: [-.6, -4.5, 2.6, 3.65, 7.65, 8.45], face: [-1, 1, -1, 1, -1, 1], dx: .75, dz: .7 };
export const baySpot = (n, size, spot) => ({ x: BAY.x + BAY.dx * (spot % 3 + (size === 'XL' ? 1 : .5)), y: 0, z: BAY.z[n] + BAY.face[n] * BAY.dz * (size === 'XL' ? .5 : Math.floor(spot / 3)) });
export const DOCK = { x: 7.9, z: [-.6, -3.4, 2.2, 5, 7.8, 10.6] };
// Drones land on a deck over the roof. y is above the roof, which is the top of the building. Must match lift() in tools/build_assets.py
export const PADS = [{ x: 5.7, z: -.55 }, { x: 9.6, z: -.55 }], DECK = .7;
/** The crew's lift in the back wall, beside the docks: middle of the cabin, where you stand in it, just outside it on any floor, and where you wait. */
export const LIFT = { x: 6.07, z: -5.175, stand: -5.29, out: -3.45, gate: -4.42, wide: 1.64, deep: 1.22, cart: -.19, side: .4, // wide: between the posts of the shaft. deep: how much deeper than the model, so a trolley fits. cart and side: where that and its user stand, from the middle
  wait: [{ x: 6.0, z: -1.85 }, { x: 5.2, z: -2.7 }],
  // up to six people ride together: where they line up on each floor, first in line first, and where they stand inside, the back filled first
  line: [[[6.07, -3.45], [5.6, -2.75], [4.85, -2.5], [4.1, -2.4], [3.45, -2.35], [2.8, -2.3]], [[6.07, -3.45], [5.5, -2.85], [4.75, -2.6], [4.0, -2.4], [3.35, -2.35], [2.7, -2.3]], [[6.07, -3.45], [6.05, -2.65], [6.05, -1.85], [6.05, -1.05], [6.05, -.35], [6.05, .35]]].map(l => l.map(([x, z]) => ({ x, z }))), inside: [[-.36, -5.56], [.36, -5.56], [0, -5.29], [-.36, -5.02], [.36, -5.02], [0, -4.75]].map(([x, z]) => ({ x: 6.07 + x, z })) };
/** Spaces along the kerb where your own vehicles wait for their dock: the tail of each, nose to the right. */
export const KERB = [-6.2, .4, 7].map(x => ({ x, y: -.15, z: 6.7 + FRONT }));
/** The tail of whatever is parked at a dock. */
export const berth = (sim, n) => sim.pad(n) ? { ...PADS[n - YARD], y: floorsOf(sim) * FLOOR_H + DECK } : { x: DOCK.x, y: 0, z: DOCK.z[n] };
// lifting gear on the ground and among the racks: up to three of each, by where the handle is. The clamps stand one before the other between the goods lifts' belts, so they're filled in this order and leave in the opposite one. The rigs stand side by side, on the 0.2 m grid lifters are steered by: there is no room to be off it
const LANE = [-3.93, -3.21, -2.49].map(z => ({ x: .95, z, yaw: Math.PI }));
export const RIGS = [{ dolly: LANE, grav: [1.8, 1, .2].map(x => ({ x, z: 1.92, yaw: 0 })) }, { dolly: LANE, grav: [4.8, 4, 3.2].map(x => ({ x, z: -4.1, yaw: Math.PI })) }];
/** Just outside the lane: nobody else goes in until whoever is there has come out to here. */
export const LANE_OUT = { x: .95, z: -1.5, yaw: Math.PI };
/** What a parked lifter blocks: its body, and the mast. */
export const parkedRig = ({ x, z, yaw }) => { const s = Math.cos(yaw); return [{ x, z: z + .4 * s, hx: .28, hz: .36, top: 1.21 }, { x, z: z + .5 * s, hx: .36, hz: .13, top: 2 }]; };
// Everything fixed that a person or a lifter could run into, measured from the model: from x0 to x1, z0 to z1, up to a height
export const WALLS = [[-9, -6.95, -6, 5, 9], [-7, -6.6, -4.95, -2.97, 9], [-7, -6.81, -2.97, -2.45, 9], [-7, -6.8, 1.53, 3.2, 9], [-9, 5.25, -6, -4.64, 9], [5.25, 6.9, -6, -4.36, 9], [6.9, 7.56, -6, -4.41, 9], [6.85, 7.5, 2.72, 3.2, 9], [7.44, 7.56, -2.25, -1.75, .34], [7.44, 7.56, .55, 1.05, .34], [7.44, 7.56, 6.15, 6.65, .34], [7.44, 7.56, 8.95, 9.45, .34], [6.85, 7.5, 11.12, 11.6, 9], [-9, -6.95, 3.2, 11.6, 9]]
  .map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top }));
/** The shelf above the back floor bay. A person fits under it, a raised load doesn't. */
export const SHELF = { x: 3.95, z: -5.2, hx: 1.0, hz: .76, top: 9, over: true };
/** Hulls as a lifter sees them, measured from the tail: start, length, half width, height. */
export const HULLS = { van: [-.27, 5.9, 1.21, 3.2], bike: [0, 2.8, .42, 1.23], drone: [-.56, 2.9, 1.56, 1.54], android: [0, 3.9, .66, 1.9] };
export const HOME = { x: -.52, z: 2.35 };
/** Trolleys: where each stands when nobody needs it, on the ground and among the racks. yaw is the way its handle points. Size of the bed and its height; two boxes along it, three high. */
export const CARTS = [[{ x: -1.3, z: 1.95, yaw: Math.PI }, { x: 2.5, z: 1.95, yaw: Math.PI }], [{ x: -.98, z: -.75, yaw: Math.PI }, { x: 3.04, z: -.98, yaw: Math.PI }]], CART = { w: .46, l: 1.12, y: .5, off: .275, bar: .955, push: 1.097 }; // bar: height of the handle. push: from the middle of the bed to whoever is pushing it
/** Where people with a box wait until a goods lift has room for it, or for whoever is just loading at a dock. */
export const QUEUE = { up: [[-1.2, -2.7], [-1.3, -1.1], [.2, -1.0], [1.2, -.6]], down: [[1.8, -.75], [1.2, -.75], [.6, -.75], [0, -.75]], cart: [[2.9, -2.0]], ...Object.fromEntries(DOCK.z.map((z, n) => ['dock' + n, n === 1 ? [[5.95, z + 1.0], [5.3, z + .75]] : [[5.95, z + .95], [5.95, z - .95]]])) };
/** Where a trolley stands while its user works at a belt, a vehicle or, on the roof, by the lift: the deck is too narrow to turn one. There's room to walk between it and the belt or the tail. */
export const MOUTH = { x: LIFT.x + LIFT.cart, z: -3.5, yaw: 0 };
export const quay = (where, n) => where === 'dock' ? n >= YARD ? MOUTH : { x: 6.6, z: DOCK.z[n] + (n === 2 || n === 5 ? -.8 : .8), yaw: -Math.PI / 2 } : { x: where === 'up' ? -.1 : 2.15, z: -1.75, yaw: -Math.PI / 2 };
/** Fixed things on the roof: the rails, the top of the lift, and round a drone its fans and the body between them. */
const block = ([a, b, c, d]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top: 9 });
export const ROOF = [[3, 4.36, -4, 2], [3, 13, 1.2, 2], [3, 5.26, -6, -3.23], [6.79, 13, -6, -3.23], [5.25, 6.9, -6, -4.36]].map(block);
export const perch = ({ x, z }) => [[x - .56, x + 2.34, z - 1.56, z - .5], [x - .56, x + 2.34, z + .5, z + 1.56], [x + .05, x + 2.34, z - .5, z + .5]].map(block);
/** The way along the front of an office floor, through the gaps in the units' walls: one lane out from the lift and one back to it. Then the middle of the clear strip to the lift. Must match shell() in tools/build_assets.py */
export const WAY = { out: 1.22, back: .8, x: 6.05 };
// y is above the second floor. The office is the right-hand room, where the lift comes up
export const OFFICE = { boss: { x: 4.82, z: -3.45, y: .16 }, sales: [{ x: 3.27, z: -2.05, y: .06, way: [[6.05, -2.05]] }, { x: 3.27, z: -.30, y: .06, way: [[6.05, -1.75], [4.55, -1.65], [4.2, -.85], [3.5, -.72]] }], manager: [{ x: 5.07, z: -.95, y: .06, way: [[6.05, -1.75], [5.3, -1.5]] }], desk: 1.03 };
// the automation desk, measured from the middle of whichever room it's in
// places to rest in the lounge, measured from the middle of the room: where you stand, the way you face, and how you get there from the front. The first three are on the sofa
export const REST = [[.24, -2.35, 0, [[.6, -.9], [.24, -1.82]]], [-.5, -2.35, 0, [[.6, -.9], [.4, -1.82], [-.5, -1.82]]], [-1.24, -2.35, 0, [[.6, -.9], [.4, -1.82], [-1.24, -1.82]]], [1.45, -3.0, Math.PI, [[.6, -.9], [.7, -1.85], [1.4, -2.4]]], [-.95, -.3, Math.PI, []], [-.05, -.3, Math.PI, []], [-1.52, -1.15, Math.PI / 2, []], [1.7, .3, -1.9, []]].map(([x, z, yaw, way], i) => ({ x, z, yaw, way, seat: i < 3 }));
/** Where the crew goes out for a vape: on the pavement, clear of the way home and of where deliveries come in. */
export const CORNER = [{ x: -5.5, z: 3.95 + FRONT, yaw: .5 }, { x: -4.6, z: 3.95 + FRONT, yaw: -.5 }];
/** The crew walks home along the pavement in three lanes, until they're out of sight. */
export const HOMEWARD = { edge: 3.25 + FRONT, z: [4.6 + FRONT, 5.02 + FRONT, 5.44 + FRONT], far: -25, y: -.04 };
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
export const hallWalls = racks => [[-9, -6.95, -6, 4, 9], [6.95, 9, -6, 4, 9], [-9, 9, -6, -4.95, 9], [-9, 9, 1.62, 5, 9], [5.25, 6.9, -6, -4.36, 9], ...RACK_AT.flatMap((r, i) => racks[i] ? [[r.x - CELL_W / 2, r.x + CELL_W * (RACKS[i].n - .5), r.z - RACK_D / 2, r.z + RACK_D / 2, 9]] : [])].map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top }));

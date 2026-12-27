// Where things are, in metres. three.js axes: x right, y up, z towards the camera. Must match tools/build_assets.py.
import { SIZES, CARRIERS, CELLS, RACKS, YARD, TODAY, decks } from './sim.js';

export const FLOOR_H = 3.7;
/** How much deeper the building is than one row of units: docks 4 to 6, the front of the warehouse and a second row of units. Must match FRONT in tools/build_assets.py */
export const FRONT = 8.4;
/** Garage on the ground, racks on the first floor, units from the second up once there's an office floor. The garage alone has neither. */
export const UNITS = 2, floorsOf = sim => sim.s.stage ? UNITS + sim.s.floors : 1;
/** Units on an office floor: three along the back and three along the front, with a corridor between. */
export const PER_FLOOR = 6;
/** Middle of a unit, on its floor. front: it's in the front row. z: how far that row is from the back one. */
export const roomAt = i => { const f = UNITS + Math.floor(i / PER_FLOOR), front = i % PER_FLOOR > 2; return { x: (i % 3 - 1) * 4.72, y: f * FLOOR_H, z: front ? FRONT : 0, f, front }; };
/** Middle of the two doors to the alley, where loads are tipped in: one into each drop area. The way between those, to the lift up, stays clear. */
export const GATES = [-.5, 6.9];
/** Where boxes may come to rest inside each door, a little inside the lines painted on the floor: see area() in sim.js. */
export const PENS = [{ x0: -6.6, x1: -3.2, z0: -3.2, z1: 1.25 }, { x0: -6.6, x1: -3.2, z0: 4.65, z1: 9.1 }];
/** Goods lifts in the middle of the building, side by side and touching: the one up on the drop zone's side, with its belt running to the back, the one down on the docks' side, with its belt running to the front. Each has the same belt on both floors, two boxes wide and three to seven rows long: setBelts() makes them longer when the company pays for it.
 *  x, z: middle of its belt. dir: which way along z it runs from the lift, and which way along x the side is that people work at: the other one is shut in by the other lift. from: where the belt starts. w, d, y: width, length and height of a belt. cage, deep: how far behind the middle of the belt the cage is, and its depth. */
export const GOODS = { up: { x: -.86, z: 0, from: 6.32, dir: -1 }, down: { x: .86, z: 0, from: 3.4, dir: 1 }, row: .7, w: 1.34, d: 0, y: .5, cage: 0, deep: 1.42 }, WAYS = ['up', 'down'];
export function setBelts(rows) { GOODS.d = rows * GOODS.row; GOODS.cage = GOODS.d / 2 + 1.12; for (const way of WAYS) GOODS[way].z = GOODS[way].from + GOODS[way].dir * GOODS.d / 2; }
setBelts(3);
/** The way to face to work at a lift's belt: freight goes on and off at its end, light boxes at its open side. */
export const liftYaw = (way, size) => size && SIZES[size].need ? GOODS[way].dir > 0 ? Math.PI : 0 : -GOODS[way].dir * Math.PI / 2;
const row = (size, spot) => Math.floor(spot / 2) + (size === 'XL' ? 1 : .5);
/** Bottom middle of a box on a lift's belt. Even places are the column by the other lift, odd ones the column people can reach. floor: 0 or 1. end: where it's set down and picked up, whatever its place: freight at the end, light boxes in the near column. The belt does the rest. */
export function deckSpot(way, floor, size, spot, end) { const [, , d] = SIZES[size].dims, { x, z, dir } = GOODS[way], heavy = !!SIZES[size].need, last = GOODS.d / 2 - .04 - d / 2, at = row(size, spot) * GOODS.row - GOODS.d / 2; return { x: x + (heavy ? 0 : dir * (end || spot % 2 ? 1 : -1) * (GOODS.w / 2 - .04 - d / 2)), y: (floor ? HALL : 0) + GOODS.y, z: z + dir * (heavy ? end ? last : Math.min(at, last) : at) }; }
/** The same for its place in the lift itself, which holds two rows. */
export const cageZ = (way, size, spot) => GOODS[way].from + GOODS[way].dir * (row(size, spot) * GOODS.row - 1.82);
/** The shafts behind the belts, which nobody can walk through on either floor. */
export const SHAFTS = WAYS.map(way => ({ x: GOODS[way].x, z: GOODS[way].from - GOODS[way].dir * 1.01, hx: .84, hz: .99, top: 9 }));
/** Floor bays, one in front of each street dock, and after those for the pads the two rows of the same-day area behind the lift down: left edge, middle of the back row, the way it faces, and how far apart the places are. today: left edge of the same-day area. */
export const BAY = { x: 2.95, today: .4, z: [-3.9, -.1, 1.7, 5.5, 7.25, 11.05, , , -.35, .35], face: [1, -1, 1, -1, 1, -1, , , -1, 1], dx: .75, dz: .7 };
export const baySpot = (n, size, spot) => ({ x: (TODAY.includes(n) ? BAY.today : BAY.x) + BAY.dx * (spot % 3 + (size === 'XL' ? 1 : .5)), y: 0, z: BAY.z[n] + BAY.face[n] * BAY.dz * (size === 'XL' ? .5 : Math.floor(spot / 3)) });
/** The marked floor of every floor bay and the same-day area. */
export const bayAreas = () => [...DOCK.z.keys(), ...TODAY].map(n => ({ x: baySpot(n, 'S', 1).x, z: BAY.z[n] + BAY.face[n] * BAY.dz / 2, hx: BAY.dx * 1.5, hz: BAY.dz, top: 1 }));
export const DOCK = { x: 7.9, z: [-3.4, -.6, 2.2, 5, 7.8, 10.6] };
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
// lifting gear on the ground and among the racks: up to three of each, side by side, by where the handle is. They're on the 0.2 m grid lifters are steered by, with nothing beside them that they could get stuck on
const line = (xs, z, yaw) => xs.map(x => ({ x, z, yaw }));
export const RIGS = [{ dolly: line([-2, -1.2, -.4], -3.8, Math.PI), grav: line([.6, 1.4, 2.2], -3.8, Math.PI) }, { dolly: line([0, 1, 2], -4.1, Math.PI), grav: line([4.8, 4, 3.2], -4.1, Math.PI) }];
/** What a parked lifter blocks: its body, and the mast. */
export const parkedRig = ({ x, z, yaw }) => { const s = Math.cos(yaw); return [{ x, z: z + .4 * s, hx: .28, hz: .36, top: 1.21 }, { x, z: z + .5 * s, hx: .36, hz: .13, top: 2 }]; };
// Everything fixed that a person or a lifter could run into, measured from the model: from x0 to x1, z0 to z1, up to a height
export const WALLS = [[-9, -6.95, -6, 5, 9], [-7, -6.6, -4.95, -2.97, 9], [-7, -6.81, -2.97, -2.45, 9], ...GATES.flatMap(z => [z - 1.9, z + 1.9]).map(z => [-7, -6.8, z - .12, z + .12, 9]), [-9, 5.25, -6, -4.64, 9], [5.25, 6.9, -6, -4.36, 9], [6.9, 7.56, -6, -4.41, 9], [6.85, 7.5, 2.72, 3.2, 9], [7.44, 7.56, -2.25, -1.75, .34], [7.44, 7.56, .55, 1.05, .34], [7.44, 7.56, 6.15, 6.65, .34], [7.44, 7.56, 8.95, 9.45, .34], [6.85, 7.5, 11.12, 11.6, 9], [-9, -6.95, 3.2, 11.6, 9], [-9, -6.75, 11.12, 11.6, 9]]
  .map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top })).concat(SHAFTS);
/** The shelf above the back floor bay. A person fits under it, a raised load doesn't. */
export const SHELF = { x: 3.95, z: -5.2, hx: 1.0, hz: .76, top: 9, over: true };
/** Hulls as a lifter sees them, measured from the tail: start, length, half width, height. */
export const HULLS = { van: [-.27, 5.9, 1.21, 3.2], bike: [0, 2.8, .42, 1.23], drone: [-.56, 2.9, 1.56, 1.54], android: [0, 3.9, .66, 1.9] };
export const HOME = { x: -2.4, z: 9.2 };
/** Trolleys: where each stands when nobody needs it, on the ground and among the racks. yaw is the way its handle points. Size of the bed and its height; two boxes along it, three high. */
export const CARTS = [[{ x: -.75, z: 9, yaw: 0 }, { x: -1.4, z: 9, yaw: 0 }], [{ x: 1.8, z: -.6, yaw: 0 }, { x: 1.2, z: -.6, yaw: 0 }]], CART = { w: .46, l: 1.12, y: .5, off: .275, bar: .955, push: 1.097 }; // bar: height of the handle. push: from the middle of the bed to whoever is pushing it
/** Where people with a box wait until a goods lift has room for it, or for whoever is just loading at a dock. */
export const QUEUE = { up: [[-3.6, 3.8], [-4.2, 3.8], [-4.8, 3.8], [-5.4, 3.8]], down: [[3.6, 3.1], [4.2, 3.1], [4.8, 3.1], [5.4, 3.1]], cart: [[3.9, 4]], ...Object.fromEntries(DOCK.z.map((z, n) => ['dock' + n, n === 0 ? [[5.95, z + 1.0], [5.3, z + .75]] : [[5.95, z + .95], [5.95, z - .95]]])) };
/** Where a trolley stands while its user works at a belt, a vehicle or, on the roof, by the lift: the deck is too narrow to turn one. There's room to walk between it and the belt or the tail. */
export const MOUTH = { x: LIFT.x + LIFT.cart, z: -3.5, yaw: 0 };
/** Alongside a belt: a trolley there leaves just enough room to stand between the two and turn round with a box. z: about where along the belt. */
export const alongside = (way, z = GOODS[way].z) => { const { x, from, dir } = GOODS[way], at = Math.max(.9, Math.min(Math.max(1.9, GOODS.d - 1.2), (z - from) * dir)); return { x: x + dir * (GOODS.w / 2 + .83), z: from + dir * at, yaw: dir > 0 ? Math.PI : 0 }; };
export const quay = (where, n) => where === 'dock' ? n >= YARD ? MOUTH : { x: 6.6, z: DOCK.z[n] + (n === 2 || n === 5 ? -.8 : .8), yaw: -Math.PI / 2 } : { x: GOODS[where].x, z: GOODS[where].z + GOODS[where].dir * (GOODS.d / 2 + 1.06), yaw: GOODS[where].dir * Math.PI / 2 };
/** Fixed things on the roof: the rails, the top of the lift, and round a drone its fans and the body between them. */
const block = ([a, b, c, d]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top: 9 });
export const ROOF = [[3, 4.36, -4, 2], [3, 13, 1.2, 2], [3, 5.26, -6, -3.23], [6.79, 13, -6, -3.23], [5.25, 6.9, -6, -4.36]].map(block);
export const perch = ({ x, z }) => [[x - .56, x + 2.34, z - 1.56, z - .5], [x - .56, x + 2.34, z + .5, z + 1.56], [x + .05, x + 2.34, z - .5, z + .5]].map(block);
/** The way along the front of an office floor, through the gaps in the units' walls: one lane out from the lift and one back to it. Then the middle of the clear strip to the lift. Must match shell() in tools/build_assets.py */
export const WAY = { out: 1.22, back: .8, x: 6.05 };
// y is above the second floor. The office is the right-hand room, where the lift comes up
export const OFFICE = { boss: { x: 4.82, z: -3.45, y: .16 }, sales: [{ x: 3.27, z: -2.05, y: .06, way: [[6.05, -2.05]] }, { x: 3.27, z: -.30, y: .06, way: [[6.05, -1.75], [4.55, -1.65], [4.2, -.85], [3.5, -.72]] }], manager: [{ x: 5.07, z: -.95, y: .06, way: [[6.05, -1.75], [5.3, -1.5]] }], desk: 1.03 };
// the automation desk, measured from the middle of whichever room it's in
// the three seats on the sofa in the lounge, measured from the middle of the room: where you stand, the way you face, and how you get there from the front. No more than that go up: the crew's lift can't bring a whole crowd back down when there's work
export const REST = [[.24, -2.35, 0, [[.6, -.9], [.24, -1.82]]], [-.5, -2.35, 0, [[.6, -.9], [.4, -1.82], [-.5, -1.82]]], [-1.24, -2.35, 0, [[.6, -.9], [.4, -1.82], [-1.24, -1.82]]]].map(([x, z, yaw, way]) => ({ x, z, yaw, way }));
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
export const RACK_AT = [{ x: -6.3, z: -4.5, face: 1 }, { x: -6.3, z: -1, face: -1 }, { x: -6.3, z: 0, face: 1 }, { x: 3.95, z: -1, face: -1 }, { x: -6.3, z: 9.5, face: -1 }, { x: 3.1, z: 0, face: 1 }, { x: 4.1, z: 2.45, face: 1 }, { x: -6.3, z: 5.65, face: 1 }, { x: 3.1, z: 6, face: -1 }, { x: 3.1, z: 9.5, face: -1 }], CELL_W = 1.1, RACK_D = .94;
export const HALL = FLOOR_H + .06, SHELVES = [.14, 1.18, 1.76];
/** Bottom middle of a box in a cell, up against the side people work from. */
export const cellAt = (i, size) => { const c = CELLS[i], r = RACK_AT[c.bay]; return { x: r.x + c.k * CELL_W, y: HALL + SHELVES[c.h], z: r.z + r.face * (RACK_D / 2 - .04 - SIZES[size].dims[2] / 2), face: r.face }; };
/** Fixed things on the rack floor: the outer walls, the lift, and the racks that have been built. */
export const hallWalls = racks => [[-9, -6.95, -6, 12, 9], [6.95, 9, -6, 12, 9], [-9, 9, -6, -4.95, 9], [-9, 9, 1.62 + FRONT, 13, 9], [5.25, 6.9, -6, -4.36, 9], ...RACK_AT.flatMap((r, i) => racks[i] ? [[r.x - CELL_W / 2, r.x + CELL_W * (RACKS[i].n - .5), r.z - RACK_D / 2, r.z + RACK_D / 2, 9]] : [])].map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top })).concat(SHAFTS);

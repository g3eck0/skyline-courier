// Where things are, in metres. three.js axes: x right, y up, z towards the camera. Must match tools/build_assets.py.
import { SIZES } from './sim.js';

export const FLOOR_H = 3.7;
const COLS = [-6.1, -4.85, -3.6, -2.35];
// first the rows by an open aisle, so freight never lands in a corner
export const SLOTS = [1.75, -.65, -1.75, -4.13].flatMap(z => COLS.map(x => ({ x, z })));
export const LANE = { x0: .2, x1: 4.6, y: .5, z: [-4.1, -2.6, -1.1, .4] };
export const DOCK = { x: 7.9, z: [-.6, -3.4, 2.2] };
// Drones land on a deck over the roof. y is above the roof, which is a floor above the top rooms. Must match lift() in tools/build_assets.py
export const PADS = [{ x: 5.7, z: -.55 }, { x: 9.6, z: -.55 }], DECK = .7;
/** The lift in the back wall, between the lanes and the docks: middle of the cabin, where you stand in it, just outside it on any floor, and where you wait. */
export const LIFT = { x: 6.17, z: -5.05, stand: -5.29, out: -3.45, gate: -4.42, wait: { x: 6.0, z: -1.85 } };
/** The tail of whatever is parked at a dock. */
export const berth = (sim, n) => sim.pad(n) ? { ...PADS[n - sim.stage.docks], y: (sim.s.stage + 1) * FLOOR_H + DECK } : { x: DOCK.x, y: 0, z: DOCK.z[n] };
export const RIGS = { dolly: { x: 1.0, z: 1.92 }, grav: { x: 2.9, z: 1.92 } };
// Everything fixed that a person or a lifter could run into, measured from the model: from x0 to x1, z0 to z1, up to a height
export const WALLS = [[-9, -6.95, -6, 5, 9], [-7, -6.6, -4.95, -2.97, 9], [-7, -6.81, -2.97, -2.45, 9], [-7, -6.8, 1.53, 3.2, 9], [-9, 5.45, -6, -4.64, 9], [5.45, 6.9, -6, -4.36, 9], [6.9, 7.56, -6, -4.41, 9], [6.85, 7.5, 2.72, 3.2, 9], [7.44, 7.56, -2.25, -1.75, .34], [7.44, 7.56, .55, 1.05, .34]]
  .map(([a, b, c, d, top]) => ({ x: (a + b) / 2, z: (c + d) / 2, hx: (b - a) / 2, hz: (d - c) / 2, top }));
/** The shelf above the back lane. A person fits under it, a raised load doesn't. */
export const SHELF = { x: 2.5, z: -5.2, hx: 2.22, hz: .76, top: 9, over: true };
/** Hulls as a lifter sees them, measured from the tail: start, length, half width, height. */
export const HULLS = { van: [-.27, 5.9, 1.21, 3.2], bike: [0, 2.8, .42, 1.23], drone: [-.56, 2.9, 1.56, 1.54], android: [0, 3.9, .66, 1.9] };
export const HOME = { x: -.8, z: 2.2 };
// y is above the first floor. The office is the right-hand room, where the lift comes up
export const OFFICE = { boss: { x: 4.82, z: -3.45, y: .16 }, sales: [{ x: 3.27, z: -2.05, y: .06 }, { x: 3.27, z: -.30, y: .06 }], manager: [{ x: 5.07, z: -.95, y: .06 }], desk: 1.03 };
// the automation desk, measured from the middle of whichever room it's in
export const CONSOLE = { x: -1.2, z: -1.10, y: .06, top: .84 };
// bed height, usable depth, sideways offset of the two columns of small boxes. Mirrors CARRIERS in sim.js
export const BEDS = { bike: { y: .785, len: 1.0, off: .205, wide: .8 }, van: { y: .625, len: 3.4, off: .4, wide: 1.4 }, drone: { y: .505, len: 1.0, off: .185, wide: .74 }, android: { y: .455, len: 2.75, off: .3, wide: 1.2 } };

/** Centres of boxes packed two abreast from one end: [{ s, off }], s metres from that end. */
export function pack(sizes, off, wide = 1.2, cols = []) {
  let a = 0, b = 0;
  return sizes.map((k, i) => {
    const [w, , d] = SIZES[k].dims;
    if (w * 2 + .05 > wide) { const s = Math.max(a, b); a = b = s + d + .06; return { s: s + d / 2 + .03, off: 0 }; }
    const left = cols[i] === undefined ? a <= b : cols[i] === 0, s = left ? a : b;
    if (left) a += d + .06; else b += d + .06;
    return { s: s + d / 2 + .03, off: left ? -off : off };
  });
}

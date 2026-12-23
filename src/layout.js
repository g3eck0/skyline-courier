// Where things are, in metres. three.js axes: x right, y up, z towards the camera. Must match tools/build_assets.py.
import { SIZES } from './sim.js';

const COLS = [-6.1, -4.85, -3.6, -2.35];
// first the rows by an open aisle, so freight never lands in a corner
export const SLOTS = [1.75, -.65, -1.75, -4.2].flatMap(z => COLS.map(x => ({ x, z })));
export const LANE = { x0: .2, x1: 4.6, y: .5, z: [-4.1, -2.6, -1.1, .4] };
export const DOCK = { x: 7.9, z: [-.6, -3.4, 2.2] };
export const RIGS = { dolly: { x: 1.0, z: 1.92 }, grav: { x: 2.9, z: 1.92 } };
export const HOME = { x: -.8, z: 2.2 };
export const FLOOR_H = 3.7;
// bed height, usable depth, sideways offset of the two columns of small boxes. Mirrors CARRIERS in sim.js
export const BEDS = { bike: { y: .785, len: 1.0, off: .205, wide: .8 }, van: { y: .625, len: 3.4, off: .3, wide: 1.7 }, drone: { y: .505, len: 1.0, off: .19, wide: .7 }, android: { y: .455, len: 2.75, off: .3, wide: 1.2 } };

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

// Depot floor plan in three.js axes (x east, y up, z south). Keep in step with tools/build_assets.py.
export const TOWER = { x: 0, z: -40 };
export const SOCKETS = {
  A: { x: -17, y: 0, z: 0, from: [-4.5, 0, 0] },
  B: { x: 17, y: 0, z: 0, from: [4.5, 0, 0] },
  C: { x: -17, y: -1.6, z: 19, from: [-4.5, 0, 19] },
  D: { x: 17, y: -1.6, z: 19, from: [4.5, 0, 19] },
  E: { x: 0, y: -2, z: 36.5, from: [0, 0, 24] },
  F: { x: -41, y: 1, z: -24, from: [-27.7, 0, -29.2] },
};
export const ARM = { x: 14, z: -19.5 }, LAUNCHER = { x: 14.6, z: -16.2 };
export const CONSOLES = { arm: { x: 11.2, z: -21.4 }, crane: { x: -3.3, z: -8.2 } };
export const BELT = { x0: 17, x1: 66, y: 0.95, z: -24, gap: 1.45 };
export const PAD_R = 6.7;

const BLOCKS = [[CONSOLES.arm, 0.75], [CONSOLES.crane, 0.75], [LAUNCHER, 1.7], [ARM, 1.5]];
const walks = Object.values(SOCKETS).map(s => {
  const [x, y, z] = s.from, dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
  return { x, y, z, ux: dx / d, uz: dz / d, len: d - 7, rise: s.y - y };
});

/** Floor height under a point, or null where there is nothing to stand on. */
export function ground(x, z) {
  for (const [p, r] of BLOCKS) if (Math.hypot(x - p.x, z - p.z) < r) return null;
  if (x > BELT.x0 - 0.9 && Math.abs(z - BELT.z) < 1.35) return null;
  for (const s of Object.values(SOCKETS)) if (Math.hypot(x - s.x, z - s.z) < PAD_R) return s.y + 0.03;
  if (Math.abs(x) < 4.1 && z > -13 && z < 23.7) return 0.01;
  const r = Math.hypot(x - TOWER.x, z - TOWER.z);
  if (r > 18.3 && r < 27.6) return 0;
  for (const w of walks) {
    const a = (x - w.x) * w.ux + (z - w.z) * w.uz, b = (z - w.z) * w.ux - (x - w.x) * w.uz;
    if (a > -2.5 && a < w.len + 1 && Math.abs(b) < 1.3) return w.y + w.rise * Math.min(1, Math.max(0, a / w.len));
  }
  return null;
}

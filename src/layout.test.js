// The shuttle's ways to and from every cell must stay clear of the racks, the walls and the lift, with the biggest box in its clamps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CELLS, RACKS } from './sim.js';
import { RACK_AT, CELL_W, HALL, SHELVES, LIFT, flight } from './layout.js';

test('the shuttle never flies through a rack, a wall or the lift', () => {
  const solid = RACKS.map((r, i) => ({ name: r.name, x0: RACK_AT[i].x - .6, x1: RACK_AT[i].x + r.n * CELL_W - .5, z0: RACK_AT[i].z - .5, z1: RACK_AT[i].z + .53, y1: HALL + SHELVES[r.h - 1] + (r.cold ? 1.3 : .35) }));
  solid.push({ name: 'lift', x0: LIFT.x - .7, x1: LIFT.x + .7, z0: -6, z1: LIFT.gate, y1: 99 }, { name: 'back wall', x0: -9, x1: 9, z0: -6, z1: -5.05, y1: 99 }, { name: 'left wall', x0: -9, x1: -7.02, z0: -6, z1: 2, y1: 99 });
  assert.ok(CELLS.length > 0 && solid.every(s => Object.values(s).every(v => typeof v === 'string' || Number.isFinite(v))));
  for (let i = 0; i < CELLS.length; i++) {
    const way = flight(i).slice(0, -1), turned = way.length - 2; // the last leg is the box sliding in by itself
    for (let k = 0; k < way.length - 1; k++) for (let f = 0; f <= 1; f += .02) {
      const a = way[k], b = way[k + 1], x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f; if (y < HALL - .5) continue;
      for (const s of solid) assert.ok(x + .5 < s.x0 || x - .5 > s.x1 || z + .48 < s.z0 || z - .48 > s.z1 || y > s.y1, `cell ${i} hits ${s.name} on leg ${k} of ${turned} at ${[x, y, z].map(v => v.toFixed(2))}`);
    }
  }
});

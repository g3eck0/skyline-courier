// Whatever is on the floor, the stick must be able to reach everything from anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim, newSave, SIZES } from './sim.js';
import { SLOTS } from './layout.js';
import { listItems, steer } from './pick.js';

function world(stage, full) {
  const s = { ...newSave(), stage }; s.docks = Array(stage + 1).fill(null);
  const sim = new Sim(s), boxes = new Map();
  if (full) SLOTS.slice(0, sim.stage.slots).forEach((p, i) => { const size = ['S', 'M', 'L', 'XL'][i % 4]; s.packages.push({ id: 100 + i, size, where: 'floor', n: i, seq: i }); boxes.set(100 + i, { id: 100 + i, size, dims: SIZES[size].dims, pos: new Vector3(p.x, 0, p.z), landed: true }); });
  return listItems(sim, boxes);
}
for (const stage of [0, 1, 2]) for (const full of [false, true]) test(`every item can be reached at stage ${stage}${full ? ' with a full floor' : ''}`, () => {
  const items = world(stage, full);
  for (const start of items) {
    const seen = new Set([start]), todo = [start];
    while (todo.length) { const a = todo.pop(); for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = steer(items, a.c, ...d); if (b && !seen.has(b)) { seen.add(b); todo.push(b); } } }
    assert.deepEqual(items.filter(i => !seen.has(i)).map(i => i.id), [], `from ${start.id}`);
  }
});

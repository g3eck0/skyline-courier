// Whatever is on the floor, the stick must be able to reach everything from anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Sim, newSave, SIZES } from './sim.js';
import { SLOTS } from './layout.js';
import { listItems, steer, touched } from './pick.js';

function world(stage, full) {
  const s = { ...newSave(), stage }; s.docks = Array(stage + 1).fill(null); if (stage > 1) s.yard = 6;
  const sim = new Sim(s), boxes = new Map();
  if (full) SLOTS.slice(0, sim.stage.slots).forEach((p, i) => { const size = ['S', 'M', 'L', 'XL'][i % 4]; s.packages.push({ id: 100 + i, size, where: 'floor', n: i, seq: i }); boxes.set(100 + i, { id: 100 + i, size, dims: SIZES[size].dims, pos: new Vector3(p.x, 0, p.z), landed: true }); });
  return listItems(sim, boxes);
}
for (const stage of [0, 1, 2]) for (const full of [false, true]) test(`every item can be reached at stage ${stage}${full ? ' with a full floor' : ''}`, () => {
  const items = world(stage, full);
  for (const start of items) {
    const seen = new Set([start]), todo = [start];
    while (todo.length) { const a = todo.pop(); for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const b = steer(items, a, ...d); if (b && !seen.has(b)) { seen.add(b); todo.push(b); } } }
    assert.deepEqual(items.filter(i => !seen.has(i)).map(i => i.id), [], `from ${start.id}`);
  }
});

test('left and right stay on a row, up and down leave it', () => {
  const items = world(2, true);
  for (const a of items) {
    for (const d of [-1, 1]) { const b = steer(items, a, d, 0); if (b) { assert.equal(b.row, a.row); assert.ok((b.c.x - a.c.x) * d >= 0); } }
    for (const d of [-1, 1]) { const b = steer(items, a, 0, d); if (b) assert.ok((b.row - a.row) * -d > 0); }
  }
  const back = items.filter(i => i.row === 6).sort((a, b) => a.c.x - b.c.x).map(i => i.id.split(':')[0]);
  assert.deepEqual(back, ['box', 'box', 'box', 'box', 'lift', 'lift', 'dock'], 'boxes, then the lifts, then a dock');
});

test('a fingertip finds the nearest small thing, but not at the cost of a big one under it', () => {
  const r = [{ id: 'a', x: 100, y: 100, w: 14, h: 12 }, { id: 'b', x: 130, y: 100, w: 14, h: 12 }, { id: 'room', x: 120, y: 40, w: 120, h: 84 }];
  assert.equal(touched(r, 108, 106, null), 'a'); assert.equal(touched(r, 121, 95, null), 'b'); assert.equal(touched(r, 116, 100, null, 'a'), 'a'); // stays put near the middle
  assert.equal(touched(r, 110, 80, 'room'), 'room'); assert.equal(touched(r, 300, 300, null), null);
});

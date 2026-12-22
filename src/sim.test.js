import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, autoplay, SHIFTS, BLITZ, SANDBOX, newSave, buy, swapSockets, SECTORS } from './sim.js';
import { ground, SOCKETS, CONSOLES } from './layout.js';

const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** A dispatcher who takes `think` seconds per action and walks between them at `pace` m/s, with a detour factor for corners. */
function play(shift, save, think, seed, pace = Infinity) {
  const sim = new Sim(shift, save, { rnd: seeded(seed) });
  let wait = 0, at = { x: 0, z: 4 };
  while (!sim.over && sim.t < 600) {
    sim.step(1 / 30);
    if ((wait -= 1 / 30) > 0) continue;
    const to = autoplay(sim, at);
    if (to) { wait = think + 1.25 * Math.hypot(to.x - at.x, to.z - at.z) / pace; at = to; }
  }
  return sim;
}
test('a slow player on foot can win every shift with stock equipment', () => {
  // 8 seconds of hesitation per action at a gentle jog: someone still learning, on a phone
  for (const shift of SHIFTS) {
    const runs = Array.from({ length: 20 }, (_, i) => play(shift, newSave(), 8, i + 1, 5.5)), won = runs.filter(s => s.over.won).length;
    console.log(shift.name.padEnd(16), `won ${won}/20, average $${Math.round(runs.reduce((n, s) => n + s.over.earned, 0) / 20)}, quota $${shift.quota}`);
    assert.ok(won >= 15, shift.name);
  }
});

test('an idle player fails', () => {
  const sim = new Sim(SHIFTS[2], newSave(), { rnd: seeded(3) });
  while (!sim.over && sim.t < 600) sim.step(1 / 30);
  assert.equal(sim.over.won, false);
});

test('blitz pays more and jams a pad on a misroute; sandbox never ends', () => {
  const sim = new Sim(BLITZ, newSave(), { rnd: seeded(2) });
  while (!sim.stations.arm.queue.length) sim.step(1 / 30);
  const c = sim.stations.arm.queue[0], wrong = sim.pads.find(p => p.tier !== c.tier);
  assert.ok(sim.take(c));
  assert.equal(sim.drop(wrong), false);
  assert.ok(wrong.jam > 0 && !sim.room(wrong));
  assert.ok(sim.stations.arm.queue.includes(c), 'the crate goes back on the belt');
  assert.equal(play(SANDBOX, newSave(), 2, 4).over, null);
});

test('containers only fit drones and a vehicle serves one sector', () => {
  const sim = new Sim(SHIFTS[4], newSave(), { rnd: seeded(5) });
  const crate = (sector, box) => ({ box, kg: 50, order: { sector } });
  assert.equal(sim.fits({ type: 'van', cargo: [], sector: null }, crate(0, true)), false);
  assert.equal(sim.fits({ type: 'drone', cargo: [], sector: null }, crate(0, true)), true);
  assert.equal(sim.fits({ type: 'van', cargo: [crate(0)], sector: 0 }, crate(1)), false);
});

test('a lost order leaves no crates behind', () => {
  const sim = new Sim(SHIFTS[0], newSave(), { rnd: seeded(6) });
  while (!sim.orders.length) sim.step(1 / 30);
  const o = sim.orders[0];
  sim.take(sim.stations.arm.queue[0]);
  o.left = -41;
  sim.step(1 / 30);
  assert.ok(!sim.orders.includes(o) && !sim.held && !sim.stations.arm.queue.some(c => c.order === o));
});

test('buying and moving pads keeps the layout valid', () => {
  const save = newSave();
  assert.equal(buy(save, 'pad'), false, 'no money');
  save.cash = 9999;
  assert.ok(buy(save, 'pad') && buy(save, 'pad') && !buy(save, 'pad'));
  assert.equal(Object.keys(save.layout.pads).length, 6);
  buy(save, 'rack');
  const fresh = newSave();
  swapSockets(fresh.layout, 'A', 'E');
  assert.deepEqual(fresh.layout.pads, { B: 1, C: 2, D: 3, E: 0 });
  assert.equal(fresh.layout.express, 'E');
});

test('every pad and console can be reached on foot from the spawn point', () => {
  const seen = new Set(), todo = [[0, 4]], step = 0.5;
  while (todo.length) {
    const [x, z] = todo.pop(), k = `${x},${z}`;
    if (seen.has(k) || ground(x, z) === null) continue;
    seen.add(k);
    for (const [a, b] of [[step, 0], [-step, 0], [0, step], [0, -step]]) todo.push([x + a, z + b]);
  }
  const near = (p, r) => [...seen].some(k => { const [x, z] = k.split(',').map(Number); return Math.hypot(x - p.x, z - p.z) < r; });
  for (const [n, s] of Object.entries(SOCKETS)) assert.ok(near(s, 1), `pad ${n}`);
  for (const [n, c] of Object.entries(CONSOLES)) assert.ok(near(c, 1.6), n);
  assert.equal(SECTORS.length, 3);
});

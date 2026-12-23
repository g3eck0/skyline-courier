import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, newSave, autoplay, SIZES, STAGES, SHIFT, layLane, LANE_LEN } from './sim.js';

const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const make = (seed = 1, over = {}) => new Sim(Object.assign(newSave(), over), seeded(seed));
const run = (sim, secs) => { for (let t = 0; t < secs; t += .25) sim.tick(.25); };
const box = (sim, size, d, x, y, over = {}) => { const p = { id: sim.s.nextId++, size, d, x, y, kg: 1, pay: 20, contract: -1, where: 'floor', n: 0, seq: sim.s.nextId, due: 1e9, job: null, ...over }; sim.s.packages.push(p); return p; };
function play(seed, mins, sloppy) {
  const sim = make(seed), bot = { busy: 0, sloppy }, at = {}, pay = sim.pay.bind(sim);
  sim.running = 0; // money made by deliveries alone, before spending it on the company
  sim.pay = (n, why) => { if (!['building', 'equipment', 'upgrade', 'vehicle', 'room', 'sold', 'wages'].includes(why)) sim.running += n; pay(n, why); };
  for (let t = 0; t < mins * 60; t += .25) {
    sim.tick(.25); bot.busy -= .25; autoplay(sim, bot);
    for (const m of sim.s.crew) if (m.role === 'handler') { // staff work at walking pace too
      m.wait = (m.wait || 0) - .25;
      if (m.wait <= 0) { if (m.box) { if (sim.find(m.box)?.job) sim.move(sim.find(m.box)); m.box = null; } const p = sim.chore(m.id); if (p) { m.box = p.id; m.wait = 9; } else m.wait = 1; }
    }
    if (at[sim.s.stage] === undefined) at[sim.s.stage] = t / 60;
  }
  return { sim, at };
}

test('heavy contracts stay locked until the equipment is bought', () => {
  const sim = make(1, { cash: 500 }), o = { id: 99, client: 'x', items: [{ size: 'L', d: 'strip', x: 1, y: 1, kg: 50, pay: 60 }], bonus: 0, pay: 60, secs: 200, ttl: 99 };
  sim.s.offers.push(o);
  assert.match(sim.blocked(o), /Grav-clamp/);
  assert.equal(sim.accept(99), false);
  sim.buyEquip('dolly');
  assert.equal(sim.accept(99), true);
  assert.equal(sim.at('floor').length, 1);
});

test('mixed districts and a bad stop order cost more', () => {
  const sim = make(), a = [box(sim, 'S', 'strip', 1.5, .6), box(sim, 'S', 'strip', 1.7, .8)], b = [box(sim, 'S', 'docks', 2.7, -1.9), box(sim, 'S', 'docks', 2.5, -1.7)];
  const sorted = sim.route('bike', a).cost + sim.route('bike', b).cost, zigzag = sim.route('bike', [a[0], b[0], a[1], b[1]]);
  assert.ok(zigzag.cost > sim.best('bike', [a[0], b[0], a[1], b[1]]).cost);
  assert.ok(sim.route('bike', [a[0], b[0]]).cost + sim.route('bike', [a[1], b[1]]).cost > sorted);
});

test('the right vehicle depends on the load', () => {
  const sim = make(), one = [box(sim, 'S', 'strip', 1.5, .6)], big = Array.from({ length: 8 }, () => box(sim, 'M', 'docks', 2.7, -1.9));
  assert.ok(sim.route('bike', one).cost < sim.route('van', one).cost);
  assert.ok(sim.route('van', big).cost < 4 * sim.route('bike', big.slice(0, 2)).cost);
});

test('capacity, size and lane order are enforced', () => {
  const sim = make(1, { equip: { dolly: true, grav: true } }), n = sim.call('bike');
  run(sim, 5);
  const xs = [0, 1, 2].map(() => box(sim, 'M', 'strip', 1.5, .6)), big = box(sim, 'L', 'strip', 1, 1);
  assert.match(sim.cant(big, 'dock', n), /Too big/);
  for (const p of xs.slice(0, 2)) { assert.equal(sim.claim(p, 'dock', n), null); sim.move(p); }
  assert.match(sim.cant(xs[2], 'dock', n), /not fit/);
  const l = [box(sim, 'S', 'strip', 1, 1), box(sim, 'S', 'strip', 1, 1)];
  for (const p of l) { sim.claim(p, 'lane', 0); sim.move(p); }
  assert.match(sim.cant(l[1], 'dock', n), /front/);
  let a = 0, b = 0, k = 0;
  while (Math.max(...layLane(a, b, 'XL')) <= LANE_LEN) { [a, b] = layLane(a, b, 'XL'); k++; }
  assert.ok(k >= 4);
});

test('underpaid staff lose heart and quit; paid staff stay', () => {
  const sim = make(1, { stage: 1, cash: 1e5, docks: [null, null] });
  const m = (id, k) => ({ id, name: 'n' + id, role: 'driver', trait: 'fast', skill: 5, mood: 80, wage: Math.round(101 * k) });
  sim.s.crew.push(m(901, .5), m(902, 1));
  run(sim, SHIFT * 3 + 1);
  assert.deepEqual(sim.s.crew.map(c => c.id), [902]);
});

test('experience makes a driver faster and dearer', () => {
  const sim = make(1, { stage: 1 }), d = { id: 901, name: 'n', role: 'driver', trait: 'loyal', skill: 1, mood: 80, wage: 40 }, v = { owned: true, driver: 901 };
  sim.s.crew.push(d);
  const list = [box(sim, 'S', 'docks', 2.7, -1.9)], slow = sim.route('bike', list, v).secs, ask = sim.ask(d);
  for (let i = 0; i < 60; i++) sim.learn(901, .2);
  assert.ok(d.skill > 3 && sim.route('bike', list, v).secs < slow && sim.ask(d) > ask);
});

test('hot rooms hurt neighbours until cooled', () => {
  const sim = make(1, { stage: 2, cash: 1e5 });
  sim.setRoom(0, 'generator'); sim.setRoom(1, 'server');
  assert.equal(sim.room('server'), .5);
  sim.setRoom(4, 'cooler');
  assert.equal(sim.room('server'), 1);
});

test('no box is ever lost track of', () => {
  const { sim } = play(5, 40);
  for (const p of sim.s.packages) {
    assert.ok(['floor', 'lane', 'dock', 'trip'].includes(p.where));
    if (p.where === 'trip') assert.ok(sim.s.trips.some(t => t.id === p.n));
    if (p.where === 'dock') assert.ok(sim.s.docks[p.n]);
    assert.ok(sim.s.contracts.some(c => c.id === p.contract));
  }
  const slots = sim.at('floor').map(p => p.n);
  assert.equal(new Set(slots).size, slots.length);
});

test('pacing: nobody goes broke, and careful sorting pays', () => {
  const rows = [], times = { 1: [], 2: [] };
  let neat = 0, messy = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const a = play(seed, 60), b = play(seed, 12, true), c = play(seed, 12);
    for (const k of [1, 2]) times[k].push(a.at[k] ?? 99);
    neat += c.sim.running; messy += b.sim.running;
    rows.push(`seed ${seed}: stage 1 at ${a.at[1]?.toFixed(0)} min, stage 2 at ${a.at[2]?.toFixed(0)} min, cash ${a.sim.s.cash}, delivered ${a.sim.s.delivered}, late ${a.sim.s.stats.late}, lost ${a.sim.s.stats.lost}, crew ${a.sim.s.crew.length}`);
    assert.ok(a.sim.s.cash > 0, `seed ${seed} went broke`);
  }
  console.log(rows.join('\n'), '\nnet after 12 min, sorted', neat, 'unsorted', messy);
  const mid = k => times[k].sort((x, y) => x - y)[6];
  assert.ok(neat > messy * 1.1);
  assert.ok(mid(1) > 5 && mid(1) < 20, `stage 1 at ${mid(1)}`);
  assert.ok(mid(2) > 22 && mid(2) < 60, `stage 2 at ${mid(2)}`);
});

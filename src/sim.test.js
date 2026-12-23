import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, newSave, autoplay, SIZES, STAGES, SHIFT, layLane, LANE_LEN, AWARDS, JOBS, DAY, level, IN, RACKS, HOUR, CARRIERS, DISTRICTS, holds, volume } from './sim.js';
import { pack, BEDS } from './layout.js';

const seeded = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const EIGHT = 700; // eight in the morning, with the roads open
const make = (seed = 1, over = {}) => new Sim(Object.assign(newSave(), { time: EIGHT, shut: false }, structuredClone(over)), seeded(seed));
const run = (sim, secs) => { for (let t = 0; t < secs; t += .25) sim.tick(.25); };
const box = (sim, size, d, x, y, over = {}) => { const p = { id: sim.s.nextId++, size, d, x, y, kg: 1, pay: 20, contract: -1, where: 'floor', n: 0, seq: sim.s.nextId, due: 1e9, job: null, ...over }; sim.s.packages.push(p); return p; };
function play(seed, mins, sloppy, solo) {
  const sim = make(seed), bot = { busy: 0, sloppy, solo }, at = {}, pay = sim.pay.bind(sim);
  sim.net = 0; // money made by deliveries alone, before spending it on the company
  sim.pay = (n, why) => { if (!['building', 'equipment', 'upgrade', 'vehicle', 'room', 'sold', 'wages'].includes(why)) sim.net += n; pay(n, why); };
  for (let t = 0; t < mins * 60; t += .25) {
    sim.tick(.25); bot.busy -= .25; autoplay(sim, bot);
    for (const m of sim.s.crew) if (m.role === 'sorter' || m.role === 'loader') { // staff work at walking pace too
      m.wait = (m.wait || 0) - .25;
      if (m.wait <= 0) { if (m.box) { if (sim.find(m.box)?.job) sim.move(sim.find(m.box)); m.box = null; } const p = sim.chore(m.id, m.role); if (p) { m.box = p.id; m.wait = 9; } else m.wait = 1; }
    }
    if (at[sim.s.stage] === undefined) at[sim.s.stage] = t / 60;
  }
  return { sim, at };
}

test('heavy contracts stay locked until the equipment is bought', () => {
  const sim = make(1, { cash: 500 }), o = { id: 99, client: 'x', items: [{ size: 'L', d: 'strip', x: 1, y: 1, kg: 50, pay: 60 }], pay: 60, svc: 'same', ttl: 99 };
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
  const m = (id, k) => ({ id, name: 'n' + id, role: 'driver', knack: 'driver', trait: 'fast', skill: 5, mood: 80, wage: Math.round(68 * k) });
  sim.s.crew.push(m(901, .5), m(902, 1));
  run(sim, SHIFT * 3 + 1);
  assert.deepEqual(sim.s.crew.map(c => c.id), [902]);
});

test('experience makes a driver faster and dearer', () => {
  const sim = make(1, { stage: 1 }), d = { id: 901, name: 'n', role: 'driver', knack: 'driver', trait: 'loyal', skill: 1, mood: 80, wage: 40 }, v = { owned: true, driver: 901 };
  sim.s.crew.push(d);
  const list = [box(sim, 'S', 'docks', 2.7, -1.9)], slow = sim.route('bike', list, v).secs, ask = sim.ask(d);
  for (let i = 0; i < 60; i++) sim.learn(901, .2);
  assert.ok(d.skill > 3 && sim.route('bike', list, v).secs < slow && sim.ask(d) > ask);
});

test('a box earns a melting tip, then full price, then $1 less a minute', () => {
  const sim = make(), p = box(sim, 'S', 'strip', 1.5, .6, { pay: 20, tip: 10, secs: 200, due: 200 }), at = t => sim.worth(p, t).all;
  assert.deepEqual([0, 90, 150, 200, 259, 260, 440, 9999].map(at), [30, 25, 20, 20, 20, 19, 16, 0]);
  sim.s.streak = 30;
  assert.equal(at(0), 40);
  assert.equal(sim.worth({ pay: 20, due: 50 }, 0).all, 20); // a box from an older save has no tip
});

test('tips cheer the driver, streaks grow and only halve, awards pay once', () => {
  const sim = make(1, { stage: 1, streak: 7 }), s = sim.s, trip = { driver: 901 }, c = (id, over) => s.contracts.push({ id, client: 'x', left: 1, clean: true, got: 0, ...over });
  s.crew.push({ id: 901, name: 'n', role: 'driver', knack: 'driver', trait: 'fast', skill: 1, mood: 50, wage: 40 });
  c(1); sim.drop(trip, box(sim, 'S', 'strip', 1, 1, { contract: 1, tip: 10, secs: 100, due: s.time + 100 }));
  assert.ok(s.crew[0].mood > 50); assert.equal(s.streak, 8);
  c(2); sim.drop(trip, box(sim, 'S', 'strip', 1, 1, { contract: 2, tip: 10, secs: 100, due: -1 }));
  assert.equal(s.streak, 4); assert.equal(s.stats.streak, 8);
  sim.log.length = 0; run(sim, 2);
  assert.equal(sim.log.filter(e => e.type === 'award' && e.k === 'first').length, 1);
  assert.equal(sim.log.filter(e => e.type === 'award').length, Object.keys(AWARDS).filter(k => s.awards[k]).length);
});

test('one of each unit, the office stays, and units that no longer exist are paid back', () => {
  const sim = make(1, { stage: 2, cash: 1000, rooms: ['generator', 'server', 'office', 'cooler'] });
  assert.equal(sim.s.cash, 1850); assert.deepEqual(sim.s.rooms, [null, 'server', 'office', null]);
  assert.equal(sim.setRoom(2, 'lounge'), false); assert.equal(sim.setRoom(0, 'server'), false);
  assert.ok(sim.setRoom(0, 'lounge')); assert.equal(sim.s.cash, 1400);
});

test('pay follows the scale and stops at the cap; a new trade starts lower', () => {
  const sim = make(1, { stage: 1 }), m = { id: 901, name: 'n', role: 'loader', knack: 'loader', trait: 'fast', skill: 1, mood: 80, wage: 30 }, seen = new Set();
  sim.s.crew.push(m);
  for (; m.skill < 10; m.skill += .5) { sim.raise(901); seen.add(m.wage); }
  assert.deepEqual([...seen], JOBS.loader.pay);
  sim.raise(901); assert.equal(m.wage, JOBS.loader.pay.at(-1));
  assert.ok(sim.assignJob(901, 'sales')); assert.ok(level(m) < m.skill && m.wage <= JOBS.sales.pay.at(-1));
  sim.s.crew.push({ ...m, id: 902, role: 'driver' }); assert.equal(sim.assignJob(902, 'sales'), false); // one desk at this stage
});

test('a fixed-term deal pays by the day and a prize if no day is missed', () => {
  const sim = make(1, { docks: [null] }), s = sim.s, ship = () => { for (const p of [...s.packages]) sim.drop({}, p); };
  s.deals.push({ id: 5, client: 'x', d: 'strip', size: 'S', batch: 3, perDay: 6, days: 2, each: 10, bonus: 50, prize: 100, ttl: 99 });
  assert.ok(sim.sign(5)); assert.equal(sim.sign(5), false);
  for (let t = 0; t < DAY * 3; t++) { sim.tick(1); ship(); } // the first day runs to closing time tomorrow
  assert.equal(s.stats.days, 2); assert.equal(s.stats.terms, 1); assert.equal(s.terms.length, 0);
  assert.equal(s.cash, 60 + 12 * 10 + 2 * 50 + 100 + Object.keys(s.awards).reduce((n, k) => n + AWARDS[k].cash, 0));
  s.deals.push({ id: 6, client: 'y', d: 'strip', size: 'S', batch: 3, perDay: 6, days: 1, each: 10, bonus: 50, prize: 100, ttl: 99 }); sim.sign(6);
  run(sim, DAY * 2 + 2); assert.equal(s.stats.terms, 1); // nothing delivered, no prize
});

const STAFF = { stage: 1, docks: [null, null], rooms: ['dispatch', null, 'office'] }, hand = (id, role, skill = 3) => ({ id, name: 'c' + id, role, knack: role, trait: 'steady', skill, mood: 100, wage: 200 });
test('a vehicle keeps its lane until it leaves, and two loaders take turns', () => {
  const sim = make(1, STAFF), s = sim.s, put = (n, seq, size = 'S') => box(sim, size, 'strip', 1.5, .6, { where: 'lane', n, seq });
  for (let i = 0; i < 3; i++) put(0, i); put(1, 7);
  const n = sim.call('bike', 0); run(sim, 5);
  const a = sim.chore(1, 'loader'), b = sim.chore(2, 'loader'); assert.ok(a && b && a !== b && a.job.col !== b.job.col); sim.move(a); sim.move(b); sim.move(sim.chore(1, 'loader')); run(sim, .5);
  assert.equal(sim.loadNext('you'), null); assert.equal(sim.waiting(n), 'empty'); assert.ok(s.docks[n]);
  assert.equal(s.docks[n].lane, 0); put(0, 9); assert.equal(sim.waiting(n), null); s.packages.pop(); // more for its lane, and it carries on
  sim.order(n, 'all'); assert.equal(sim.waiting(n), null); sim.move(sim.loadNext('you')); run(sim, .5); assert.equal(sim.waiting(n), 'full'); assert.ok(s.docks[n]); assert.ok(sim.send(n));
  sim.call('bike'); assert.equal(s.docks[n].lane, null); // the next one starts fresh
});

test('drones use the roof pads, everything else the yard', () => {
  const sim = make(1, { stage: 2, cash: 1e5, docks: [null, null, null], rooms: [null, null, 'office'] }), s = sim.s; assert.equal(s.docks.length, 5); // an older save gains its pads
  assert.equal(sim.call('drone', undefined, 0), -1); assert.equal(sim.call('van', undefined, 3), -1); assert.equal(sim.call('drone'), 3); assert.equal(sim.call('drone'), 4); assert.equal(sim.cantCall('drone'), 'No free pad'); assert.equal(sim.cantCall('van'), null);
  s.docks[4] = null; assert.ok(sim.buyVehicle('drone')); assert.equal(s.fleet[0].bay, 4); assert.match(sim.cantBuy('drone'), /No pad/); assert.ok(sim.buyVehicle('van')); assert.ok(sim.buyVehicle('bike')); assert.match(sim.cantBuy('van'), /No dock/); assert.equal(sim.home(0), undefined);
  assert.ok(sim.sellVehicle(s.fleet[0].id)); assert.equal(sim.home(4), undefined);
  const old = { ...newSave(), stage: 2, docks: [{ id: 5, kind: 'drone', state: 'ready', t: 0, lane: null }, null, null], packages: [{ id: 1, size: 'S', d: 'strip', where: 'dock', n: 0, seq: 1 }] }, o = new Sim(old); assert.equal(o.s.docks[0], null); assert.equal(o.at('floor').length, 1);
});
test('docks automate only what you set, and only with someone at the desk', () => {
  const sim = make(1, { ...STAFF, cash: 500 }), s = sim.s, put = (n, seq) => box(sim, 'S', 'strip', 1.5, .6, { where: 'lane', n, seq }), haul = () => { run(sim, 8); for (let p; (p = sim.loadNext('you'));) sim.move(p); run(sim, 8); };
  s.boss = 'loader'; s.crew.push(hand(900, 'operator')); for (let i = 0; i < 4; i++) put(1, i);
  haul(); assert.deepEqual(s.docks, [null, null]); // nothing set, nothing happens
  Object.assign(sim.rule(1), { load: 'best', call: 'bike' }); haul(); assert.equal(s.docks[0], null); assert.equal(sim.at('dock', 1).length, 4); assert.equal(sim.waiting(1), 'full'); // asks
  sim.rule(1).send = 'full'; run(sim, 8); assert.equal(s.trips.length, 1); assert.equal(s.docks[1], null);
  put(1, 10); haul(); assert.equal(sim.waiting(1), 'empty'); assert.ok(s.docks[1]); sim.rule(1).send = 'empty'; run(sim, 8); assert.equal(s.docks[1], null);
  sim.log.length = 0; sim.fire(900, true); put(1, 11); haul(); assert.deepEqual(s.docks, [null, null]); assert.ok(sim.log.some(e => e.type === 'auto' && !e.on)); // operator gone, all of it stops
  s.boss = 'operator'; haul(); assert.ok(s.docks[1] || s.trips.length); assert.ok(sim.log.some(e => e.type === 'auto' && e.on));
});
test('the desk picks a lane for each vehicle, and leaves yours alone', () => {
  const sim = make(1, { ...STAFF, cash: 500 }), s = sim.s, put = (n, seq) => box(sim, 'S', 'strip', 1.5, .6, { where: 'lane', n, seq });
  s.crew.push(hand(900, 'operator')); put(0, 1); put(1, 2); put(1, 3); sim.rule(0).load = 'best'; sim.rule(1).load = 'best';
  sim.call('bike', undefined, 0); run(sim, 12); assert.equal(s.docks[0].lane, 1); // the fullest
  sim.call('bike', undefined, 1); run(sim, 12); assert.equal(s.docks[1].lane, 0); // not the one that's taken
  sim.order(1, null); run(sim, 12); assert.equal(s.docks[1].lane, null); // you said stop
  const old = new Sim({ ...newSave(), rules: [{ lane: 2, call: 'best', send: 'full' }, { lane: 'all', call: null, send: 'ask' }, null] }); assert.deepEqual(old.s.rules.map(r => r?.load), ['best', 'all', undefined]);
});

test('you fill whatever job is empty, and drive when nobody else can', () => {
  const sim = make(1, STAFF), s = sim.s, roles = ['sorter', 'loader', 'operator', 'sales', 'manager'], seen = [sim.duty];
  roles.forEach((role, i) => { s.crew.push(hand(900 + i, role)); seen.push(sim.duty); });
  assert.deepEqual(seen, ['floor', 'floor', 'operator', 'sales', 'manager', 'lead']);
  s.cash = 1e4; assert.ok(sim.buyVehicle('bike')); assert.match(sim.cantBuy('bike'), /No dock/); run(sim, 6); const p = box(sim, 'S', 'strip', 1.5, .6), v = s.docks[1]; assert.equal(v.driver, 'you'); assert.ok(v.owned); // one dock always stays free
  sim.claim(p, 'dock', 1); sim.move(p); assert.ok(sim.send(1)); assert.ok(sim.away); assert.equal(sim.duty, 'driver');
  while (sim.away) { sim.tick(.25); if (sim.away) assert.equal(s.docks[1], null); } run(sim, 6); assert.equal(s.docks[1].fleet, s.fleet[0].id); // home only once the run is done
  assert.equal(sim.dismiss(1), false); const q = box(sim, 'S', 'strip', 1.5, .6); sim.claim(q, 'dock', 1); sim.move(q); s.boss = 'sales'; run(sim, .5); assert.equal(sim.cantSend(1), 'Needs a driver');
});

test('older saves open: jobs are split, pay is capped, the office takes its room', () => {
  const s = { ...newSave(), stage: 1, cash: 0, rooms: ['server', null, 'lounge'], docks: [null, null], crew: [{ id: 1, name: 'a', role: 'handler', trait: 'fast', skill: 9, mood: 80, wage: 400 }, { id: 2, name: 'b', role: 'handler', trait: 'fast', skill: 2, mood: 80, wage: 40 }] };
  s.fleet = [{ id: 5, kind: 'bike', driver: null, busy: false, km: 0 }, { id: 6, kind: 'van', driver: null, busy: false, km: 0 }];
  delete s.set; delete s.terms; const sim = new Sim({ ...newSave(), ...s }, seeded(1));
  assert.deepEqual(sim.s.crew.map(m => m.role).sort(), ['loader', 'sorter']); assert.equal(sim.s.crew[0].wage, 90); assert.deepEqual(sim.s.rooms, ['server', 'lounge', 'office']); assert.ok(sim.staffed);
  assert.equal(sim.s.fleet.length, 1); assert.equal(sim.s.fleet[0].bay, 1); assert.equal(sim.s.cash, 2100); // no bay for the van, so it's bought back
});

test('no box is ever lost track of', () => {
  const { sim } = play(5, 40);
  for (const p of sim.s.packages) {
    assert.ok(['floor', 'lane', 'store', 'dock', 'trip'].includes(p.where));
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
    const a = play(seed, 60), b = play(seed, 12, true, true), c = play(seed, 12, false, true); // alone, because staff sort for you
    for (const k of [1, 2]) times[k].push(a.at[k] ?? 99);
    neat += c.sim.net; messy += b.sim.net;
    rows.push(`seed ${seed}: stage 1 at ${a.at[1]?.toFixed(0)} min, stage 2 at ${a.at[2]?.toFixed(0)} min, cash ${a.sim.s.cash}, delivered ${a.sim.s.delivered}, late ${a.sim.s.stats.late}, lost ${a.sim.s.stats.lost}, days ${a.sim.s.stats.days}, terms ${a.sim.s.stats.terms}, crew ${a.sim.s.crew.map(m => m.role).join(' ')}`);
    assert.ok(a.sim.s.cash > 0, `seed ${seed} went broke`);
  }
  console.log(rows.join('\n'), '\nnet after 12 min, sorted', neat, 'unsorted', messy);
  const mid = k => times[k].sort((x, y) => x - y)[6];
  assert.ok(neat > messy * 1.03); // in the garage, where districts are close; it matters more further out
  assert.ok(mid(1) > 5 && mid(1) < 20, `stage 1 at ${mid(1)}`);
  assert.ok(mid(2) > 22 && mid(2) < 60, `stage 2 at ${mid(2)}`);
});

const depot = (over = {}) => { const sim = make(3, { stage: 1, cash: 5000, ...over }); sim.s.offers.length = sim.s.packages.length = sim.s.contracts.length = 0; sim.accept = () => false; return sim; };

test('storage: next-day boxes go up, one to a cell, and come down in time', () => {
  const sim = depot(), s = sim.s; assert.ok(s.racks[0]);
  for (let i = 0; i < 6; i++) box(sim, 'S', 'strip', 1, 1, { svc: 'next', due: s.time + 1300 });
  for (let i = 0; i < 6; i++) { const p = sim.sortNext('you'); assert.equal(p.job.n, IN); sim.move(p); }
  assert.equal(sim.sortNext('you'), null); run(sim, 60);
  const up = sim.at('store'); assert.equal(up.length, 6); assert.equal(new Set(up.map(p => p.n)).size, 6); assert.match(sim.cant(up[0], 'lane', 0), /storage/);
  run(sim, 600); assert.equal(sim.at('store').length, 6); run(sim, 200); // twelve hours before they're due
  assert.equal(sim.at('store').length, 0); assert.equal(sim.at('lane').filter(p => p.n !== IN).length, 6);
});

test('storage: the shuttle waits while someone is in its way, and full racks say so', () => {
  const sim = depot(), s = sim.s, p = box(sim, 'S', 'strip', 1, 1, { svc: 'next', due: s.time + 900 });
  p.where = 'lane'; p.n = IN; run(sim, .5); assert.ok(s.shuttle); sim.hold = true; const t = s.shuttle.t; run(sim, 5); assert.equal(s.shuttle.t, t); sim.hold = false; run(sim, 10); assert.equal(s.shuttle, null);
  while (sim.space() > 0) { const q = box(sim, 'S', 'strip', 1, 1); q.n = sim.cells(false)[0]; q.where = 'store'; }
  const extra = box(sim, 'S', 'strip', 1, 1); assert.match(sim.cant(extra, 'lane', IN), /full/);
  const cash = s.cash; assert.ok(sim.buyRack(1)); assert.equal(s.cash, cash - RACKS[1].cost); assert.equal(sim.cantRack(1), 'Built'); assert.equal(sim.cant(extra, 'lane', IN), null);
  assert.match(sim.cantRack(3), /Needs/); assert.equal(sim.buyRack(3), false);
});

test('services: deadlines, a late rush pays half, and chilled tips last in the cold store', () => {
  const sim = depot(), s = sim.s; assert.equal(Math.round(sim.dueBy('rush') - s.time), 100); assert.ok(sim.dueBy('next') - sim.dueBy('same') >= DAY - 1 || sim.dueBy('next') === sim.dueBy('same'));
  const rush = { pay: 100, tip: 50, svc: 'rush', due: 100, secs: 100 }; assert.equal(sim.worth(rush, 101).all, 50); assert.ok(sim.worth(rush, 10).all > 140);
  s.racks[5] = true; const p = box(sim, 'S', 'strip', 1, 1, { cold: true, tip: 50, svc: 'next', due: s.time + 5000, secs: 5000 }), q = box(sim, 'S', 'strip', 1, 1, { cold: true, tip: 50, svc: 'next', due: s.time + 5000, secs: 5000 });
  p.n = sim.cells(true)[0]; p.where = 'store'; run(sim, 80); assert.equal(sim.worth(p).tip, 50); assert.ok(sim.worth(q).tip < 30);
});

test('a rush box skips the lanes, and its vehicle leaves without waiting to fill up', () => {
  const sim = depot(), s = sim.s; s.contracts.push({ id: 7, client: 'x', svc: 'rush', rush: true, got: 0, left: 1, clean: true, due: s.time + 100, secs: 100 });
  box(sim, 'S', 'strip', 1, 1); const p = box(sim, 'S', 'strip', 1, 1, { contract: 7, svc: 'rush', due: s.time + 100, secs: 100 }), n = sim.call('bike', 'all'); run(sim, 5);
  assert.equal(sim.loadNext('you'), p); assert.equal(p.job.to, 'dock'); sim.move(p); assert.equal(sim.waiting(n), 'rush');
});

test('a round in one district takes two to four hours, and every further district adds at least one', () => {
  const sim = make(5, { stage: 2 }), near = (d, n) => Array.from({ length: n }, () => sim.makeBox('S', d));
  for (const kind of Object.keys(CARRIERS)) for (const d of DISTRICTS) for (const n of [1, CARRIERS[kind].cap]) {
    const one = sim.route(kind, near(d, n)), h = one.secs / HOUR; assert.ok(h >= 2 && h <= 4.001, `${kind} to ${d.id}: ${h}`);
    assert.ok(one.stops.at(-1) < one.secs && one.stops.every((t, i) => t > (one.stops[i - 1] || 0)));
  }
  const [a, b, c] = DISTRICTS, trip = (...ds) => { sim.rnd = () => .5; return sim.route('van', ds.map(d => sim.makeBox('S', d))).secs / HOUR; };
  assert.ok(trip(a, b) >= trip(a, a) + 1 && trip(a, b, c) >= trip(a, b) + 1 && trip(a, b, a) >= trip(a, a, b) + 1);
});

test('nothing is delivered at night, but sorting, loading, signing and buying go on', () => {
  const sim = make(3, { stage: 1, cash: 5000, time: 24 * HOUR + 4.5 * HOUR }), s = sim.s; s.contracts.length = s.packages.length = 0; // half past ten
  assert.ok(sim.shut); box(sim, 'S', 'strip', 1, 1); const n = sim.call('bike', 0); run(sim, 6);
  let p = sim.sortNext('you'); sim.move(p); p = sim.loadNext('you'); assert.equal(p.job.to, 'dock'); sim.move(p);
  assert.match(sim.cantSend(n), /06:00/); assert.equal(sim.send(n), false); assert.equal(sim.waiting(n), null);
  const o = { id: 99, client: 'x', items: [{ size: 'S', d: 'strip', x: 1, y: 1, kg: 2, pay: 60 }], pay: 60, svc: 'next', ttl: 99 }; s.offers.push(o); assert.ok(sim.accept(99)); assert.ok(sim.buyEquip('dolly'));
  assert.ok(!s.offers.some(o => o.svc === 'rush'));
  while (sim.hour > 12 || sim.hour < 6) sim.tick(.25); assert.equal(sim.cantSend(n), null); assert.ok(sim.send(n));
});

test('every drop is made before closing time, whenever the vehicle is loaded', () => {
  for (let h = 0; h < 24; h += .5) { const sim = make(7, { stage: 1, time: DAY * 2 + h * HOUR }), go = sim.departure([3 * HOUR]), at = (18 + (sim.s.time + go) / HOUR) % 24; assert.ok(at >= 6 - 1e-6 && at + 3 <= 22 + 1e-6, `${h}: ${at}`); }
});

test('heavy boxes wait upstairs when there is time, whatever was promised, and rush never does', () => {
  const sim = depot(), s = sim.s, put = (size, svc, h) => box(sim, size, 'strip', 1, 1, { svc, due: s.time + h * HOUR });
  assert.ok(sim.keep(put('XL', 'same', 16))); assert.ok(sim.keep(put('L', 'same', 16))); assert.ok(!sim.keep(put('S', 'same', 16))); assert.ok(!sim.keep(put('XL', 'same', 6))); assert.ok(!sim.keep(put('L', 'rush', 16)));
  s.packages.splice(1); assert.equal(sim.sortNext('you').job.n, IN);
});

test('any load a van will take fits on its two decks without boxes touching', () => {
  const rnd = seeded(11), bed = BEDS.van; let most = 0;
  for (let k = 0; k < 400; k++) {
    const load = []; for (let miss = 0; miss < 12;) { const p = { size: k % 5 === 4 ? 'S' : k % 5 === 3 ? 'L' : ['S', 'M', 'L', 'XL'][Math.floor(rnd() * 4)] }; if (holds('van', [...load, p])) load.push(p); else miss++; }
    most = Math.max(most, volume(load)); const at = pack(load.map(p => p.size), bed.off, bed.wide, [], bed.top).map((q, i) => { const [w, h, d] = SIZES[load[i].size].dims, y = q.up ? bed.up : 0; return { s0: q.s - d / 2, s1: q.s + d / 2, z0: q.off - w / 2, z1: q.off + w / 2, y0: y, y1: y + h }; });
    for (const [i, a] of at.entries()) { assert.ok(a.s0 >= 0 && a.s1 <= bed.len + .06, `${load.map(p => p.size)}: ${a.s1}`); for (const b of at.slice(0, i)) assert.ok(a.s1 <= b.s0 || b.s1 <= a.s0 || a.z1 <= b.z0 || b.z1 <= a.z0 || a.y1 <= b.y0 || b.y1 <= a.y0, `${load.map(p => p.size)}`); }
  }
  assert.equal(most, CARRIERS.van.cap);
});

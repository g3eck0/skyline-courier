import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity } from './city.js';
import { Sim, newSave, autoplay, SIZES, STAGES, SHIFT, AWARDS, JOBS, DAY, level, RACKS, CELLS, HOUR, CARRIERS, DISTRICTS, holds, volume, area, HIRE, TODAY, NEAR } from './sim.js';
import { pack, BEDS } from './layout.js';

import { seeded } from './testing.js';
const EIGHT = 14 * HOUR; // eight in the morning, in the delivery window
const make = (seed = 1, over = {}) => new Sim(Object.assign(newSave(), { time: EIGHT, shut: false }, structuredClone(over)), seeded(seed));
const run = (sim, secs) => { for (let t = 0; t < secs; t += .25) sim.tick(.25); };
const box = (sim, size, d, x, y, over = {}) => { const p = { id: sim.s.nextId++, size, d, x, y, kg: 1, pay: 20, contract: -1, where: 'floor', n: 0, seq: sim.s.nextId, due: 1e9, job: null, ...over }; sim.s.packages.push(p); return p; };
const ORDER = (...zones) => ({ what: 'all', zones: zones.length ? zones : ['strip'] });
function play(seed, mins) {
  const sim = make(seed), bot = { busy: 0 }, at = {}, pay = sim.pay.bind(sim);
  sim.net = 0; // money made by deliveries alone, before spending it on the company
  sim.pay = (n, why) => { if (!['building', 'equipment', 'upgrade', 'vehicle', 'room', 'sold', 'wages'].includes(why)) sim.net += n; pay(n, why); };
  for (let t = 0; t < mins * 60; t += .25) {
    sim.tick(.25); bot.busy -= .25; autoplay(sim, bot);
    for (const m of sim.s.crew) if (['sorter', 'loader', 'warehouse'].includes(m.role)) { // staff work at walking pace too
      m.wait = (m.wait || 0) - .25;
      if (m.wait <= 0) { if (m.box) { if (sim.find(m.box)?.job) sim.move(sim.find(m.box)); m.box = null; } const p = sim.chore(m.id, m.role, false, m.at || 0); if (p) m.at = ['store', 'down'].includes(p.job.to) ? 1 : 0; if (p) { m.box = p.id; m.wait = 9; } else m.wait = 1; }
    }
    if (at[sim.s.stage] === undefined) at[sim.s.stage] = t / 60;
  }
  return { sim, at };
}

test('the night shift works only from five in the afternoon to five in the morning', () => {
  const sim = make(1, STAFF), s = sim.s; s.packages.length = 0; s.crew = [hand(80, 'sorter'), { ...hand(81, 'sorter'), night: true }]; box(sim, 'S', 'strip', 1, 1);
  for (const h of [5, 12, 16.9]) { at(sim, h); assert.equal(sim.chore(81, 'sorter'), null); }
  for (const h of [17, 0, 4.9]) { at(sim, h); assert.equal(sim.chore(80, 'sorter'), null); const p = sim.chore(81, 'sorter'); assert.equal(p.job.to, 'up'); sim.release(p); }
});

test('the night shift has every job of the day crew but driving, with its own places, the same pay and its own people at the desks', () => {
  const sim = make(1, { ...STAFF, stage: 2, rooms: ['dispatch', 'workshop', 'office'], floors: 1, cash: 1e5 }), s = sim.s, jobs = night => s.applicants.filter(m => !!m.night === night).map(m => m.role).sort(); s.crew = [];
  sim.recruit(true); assert.deepEqual(jobs(false), Object.keys(JOBS).sort()); assert.deepEqual(jobs(true), jobs(false).filter(r => r !== 'driver')); assert.ok(s.applicants.every(m => m.name));
  s.crew = Array.from({ length: sim.places() }, (_, i) => hand(100 + i, 'loader')); const id = s.applicants.find(m => m.night && m.role === 'loader').id; assert.match(sim.cantTake('loader'), /Only/); assert.ok(sim.hire(id)); // a full day crew leaves the night's places alone
  const m = s.crew.at(-1); assert.equal(sim.ask({ ...m, night: false }), sim.ask(m)); m.skill = 10; for (let i = 0; i < 9; i++) sim.raise(id); assert.equal(sim.nextPay(m), undefined);
  s.crew = [hand(80, 'operator'), hand(81, 'sales')]; at(sim, 12); assert.ok(sim.running); const day = sim.rate(); at(sim, 1); assert.ok(!sim.running && sim.rate() < day);
  s.crew.push({ ...hand(82, 'operator'), night: true }, { ...hand(83, 'sales'), night: true }); assert.ok(sim.running); assert.equal(sim.rate(), day); at(sim, 12); assert.equal(sim.rate(), day); // not twice as good
  s.crew = [{ ...hand(84, 'loader'), night: true }]; assert.equal(sim.assignJob(84, 'driver'), false); for (const [h, on] of [[5.9, false], [6, true], [17.9, true], [18, false]]) { at(sim, h); assert.equal(sim.driving, on); }
  const old = make(1, { ...STAFF, crew: [{ ...hand(85, 'driver'), night: true }, hand(86, 'driver')], applicants: [{ ...hand(87, 'driver'), night: true }] }).s; assert.deepEqual(old.crew.map(m => m.role), ['loader', 'driver']); assert.ok(!old.applicants.some(m => m.night && m.role === 'driver')); // a save from when there were night drivers
});

test('a shift has a place for everyone its jobs can take, and a driver applies as soon as a vehicle has none', () => {
  const sim = make(2, { stage: 2, floors: 1, rooms: ['dispatch', 'workshop', 'office'], cash: 1e5, yard: 4 }), s = sim.s; s.crew = [hand(200, 'driver'), hand(201, 'driver')]; s.fleet = []; s.applicants = [];
  for (let i = 0; i < 3; i++) assert.ok(sim.buyVehicle('bike')); assert.equal(sim.undriven, s.fleet[2]);
  const third = s.applicants.find(m => m.role === 'driver'); assert.ok(sim.hire(third.id)); assert.equal(s.fleet[2].driver, third.id); assert.equal(sim.undriven, undefined);
  for (let i = 0; i < 6; i++) { sim.recruit(); for (const m of [...s.applicants]) assert.ok(sim.hire(m.id)); } // nobody who applies is turned away
  for (const night of [false, true]) assert.equal(s.crew.filter(m => !!m.night === night).length, sim.places(night)); assert.equal(sim.places(), 21);
});

test('a save from when nights paid less than half brings them level once, and leaves the day crew alone', () => {
  const old = { ...newSave(), stage: 1, crew: [{ ...hand(80, 'sorter'), night: true, wage: 25 }, { ...hand(81, 'sorter'), wage: 25 }], applicants: [{ ...hand(82, 'loader'), night: true, wage: 25 }] }; delete old.even;
  const sim = new Sim(old), s = sim.s, ask = sim.ask(s.crew[0]); assert.ok(ask > 25); assert.deepEqual([...s.crew, ...s.applicants.filter(m => m.id === 82)].map(m => m.wage), [ask, 25, ask]);
  s.crew[0].wage = 25; assert.equal(new Sim(s).s.crew[0].wage, 25);
});

test('a save from when the night shift was one job keeps its people', () => {
  const sim = make(1, { ...STAFF, crew: [1, 2, 3].map(i => ({ ...hand(80 + i, 'night'), wage: 25 })), applicants: [hand(90, 'night')] }), s = sim.s;
  assert.deepEqual(s.crew.map(m => [m.role, m.knack, m.night, m.wage]), ['loader', 'warehouse', 'sorter'].map(r => [r, r, true, 25])); assert.ok(s.applicants.every(m => JOBS[m.role]));
});

const at = (sim, hour) => { sim.s.time = DAY * 9 + ((hour + 6) % 24) * HOUR; };
test('the crew works from five to five, you never stop', () => {
  const sim = make(1, STAFF), s = sim.s; s.crew = [hand(80, 'sorter'), hand(81, 'warehouse'), hand(82, 'loader')]; at(sim, 16.9); box(sim, 'S', 'strip', 1, 1);
  assert.ok(sim.onShift); const p = sim.chore(s.crew.find(m => m.role === 'sorter').id, 'sorter'); assert.ok(p); sim.release(p);
  at(sim, 17); assert.ok(!sim.onShift); assert.equal(sim.duty, 'floor');
  for (const m of s.crew) assert.equal(sim.chore(m.id, m.role), null);
  const q = sim.chore('you', 'floor'); assert.ok(q); sim.release(q);
  s.rooms[0] = 'dispatch'; s.crew.push({ id: 90, name: 'o', role: 'operator', trait: 'steady', skill: 3, mood: 80, wage: 50 }); assert.ok(!sim.running); at(sim, 5); assert.ok(sim.onShift && sim.running);
  const seen = []; sim.emit = (type, e) => seen.push([type, e?.on]); at(sim, 16.999); sim.tick(1); sim.tick(1); at(sim, 4.999); sim.tick(1); sim.tick(1); assert.deepEqual(seen.filter(([t]) => t === 'shift'), [['shift', false], ['shift', true]]);
});

test('a manager signs nothing while a box is late', () => {
  const sim = make(1, STAFF), s = sim.s; at(sim, 10); s.crew.push({ id: 91, name: 'm', role: 'manager', trait: 'steady', skill: 3, mood: 80, wage: 500 }); s.set.sign = true;
  s.offers = [{ id: 99, client: 'x', items: [{ size: 'S', d: 'strip', x: 1, y: 1, kg: 5, pay: 60 }], pay: 60, svc: 'same', ttl: 99 }];
  const p = box(sim, 'S', 'strip', 1, 1, { due: s.time - 1 }), go = () => { s.desk = 0; sim.manage(.1); return s.offers.some(o => o.id === 99); };
  assert.ok(go()); p.due = s.time + 500; assert.ok(!go());
});

test('late boxes: the manager and the operator find them a vehicle, make room if they have to, and everyone hurries', () => {
  const fresh = (roles = ['manager', 'operator']) => { const sim = depot({ rooms: ['dispatch', null, 'office'], floors: 1, yard: 2, cash: 5000 }), s = sim.s; at(sim, 10); s.weatherIn = 1e9; s.boss = 'loader'; roles.forEach((r, i) => s.crew.push(hand(900 + i, r))); return { sim, s, late: (over) => box(sim, 'S', 'strip', 1, 1, { due: s.time - 1, ...over }), types: () => sim.log.splice(0).map(e => e.type) }; };
  const go = sim => { sim.s.desk = 0; sim.manage(.1); };
  for (const roles of [['manager'], ['operator']]) { const { sim, s, late, types } = fresh(roles); late(); sim.foresee(); go(sim); assert.ok(!s.alarm && !types().includes('late') && s.docks.every(v => !v)); } // it takes both
  { const { sim, s, late, types } = fresh(), p = late(); let there = false; sim.visiting = () => there; sim.foresee(); assert.deepEqual(types().filter(k => k === 'late'), ['late']); go(sim); assert.ok(s.docks.every(v => !v)); assert.equal(s.alarm.told, false); // still walking over
    there = true; go(sim); assert.equal(s.alarm.told, true); const v = s.docks[p.dock]; assert.ok(v.urgent); assert.equal(v.order.what, 'rush'); assert.ok(types().includes('rescue')); go(sim); assert.equal(s.docks.filter(Boolean).length, 1); // one is enough
    const { dock: n } = p, slow = box(sim, 'S', 'strip', 1, 1); run(sim, 6); assert.equal(sim.add(n, slow), true); assert.match(sim.cant(slow, 'dock', n), /late boxes/); const q = sim.chore(1, 'sorter'); assert.equal(q, p); sim.move(p); assert.equal(sim.reason(n), 'late'); assert.ok(sim.handled(n, 'rush')); run(sim, 6); assert.equal(p.where, 'trip'); assert.equal(s.alarm, null); assert.ok(types().includes('calm')); assert.equal(slow.dock, undefined); }
  { const { sim, s, late, types } = fresh(), full = (n, k) => { s.docks[n] = { id: 70 + n, kind: 'bike', state: 'ready', t: 0, order: ORDER('docks'), skip: [], mine: true }; for (let i = 0; i < k; i++) box(sim, 'S', 'docks', 1, 1, { where: 'dock', n, dock: n, col: i % 2, due: s.time + 5e3 + i }); }; full(0, 4); full(1, 4);
    const p = late(); sim.foresee(); go(sim); assert.ok(types().includes('unload')); const n = p.dock, off = sim.at('dock', n).filter(q => q.off); assert.equal(off.length, 1); assert.equal(sim.at('dock', 1 - n).filter(q => q.off).length, 0);
    const a = sim.chore(1, 'sorter'); assert.equal(a, off[0]); assert.equal(a.job.to, 'bay'); sim.move(a); const b = sim.chore(1, 'sorter'); assert.equal(b, p); sim.move(b); assert.equal(sim.reason(n), 'late'); assert.ok(sim.send(n)); }
});

test('a manager signs illegal contracts only if you allow it', () => {
  const sim = make(1, STAFF), s = sim.s; at(sim, 10); s.packages.length = 0; s.crew.push({ id: 91, name: 'm', role: 'manager', trait: 'steady', skill: 3, mood: 80, wage: 500 }); s.set.sign = true; assert.equal(s.set.shady, false);
  s.offers = [{ id: 99, client: 'x', shady: true, items: [{ size: 'S', d: 'strip', x: 1, y: 1, kg: 5, pay: 60 }], pay: 60, svc: 'same', ttl: 99 }]; const go = () => { s.desk = 0; sim.manage(.1); return s.offers.some(o => o.id === 99); };
  assert.ok(go()); s.set.shady = true; assert.ok(!go());
});
test('standard shipping is the most common job, has three days and pays least', () => {
  const sim = make(5, STAFF), by = {}; at(sim, 10); assert.ok(sim.dueBy('std') - sim.dueBy('next') === 2 * DAY);
  for (let k = 0; k < 2000; k++) { at(sim, k % 24); const o = sim.makeOffer(); (by[o.svc] ||= []).push(o); }
  for (const k of ['rush', 'same', 'next']) assert.ok(by.std.length > 1.5 * by[k].length, k);
  const each = l => l.filter(o => !o.shady).reduce((n, o) => n + o.pay / o.items.length, 0) / l.length; for (const k of ['rush', 'same', 'next']) assert.ok(each(by.std) < each(by[k]), k);
});

test('two loads can be on their way to a goods lift, and places on it go to whoever brings theirs first', () => {
  const sim = depot(), s = sim.s; s.packages.length = 0; for (const v of s.docks.keys()) s.docks[v] = null; sim.hold = () => false; at(sim, 10);
  s.docks[0] = { id: 1, kind: 'van', state: 'ready', order: null, skip: [] }; const l = Array.from({ length: 11 }, (_, i) => box(sim, 'S', 'strip', 1, 1, { where: 'store', n: i, cell: i, dock: 0 }));
  assert.deepEqual(l.map((p, i) => sim.claim(p, 'down', 0, i < 6 ? 1 : 2)).filter(Boolean), ['The lift is full']);
  const [a, b] = [l.slice(0, 6), l.slice(6, 10)]; for (const p of [...a, ...b]) p.job.cart = true; assert.ok(sim.seat(b)); assert.ok(!sim.seat(a)); assert.equal(new Set(b.map(p => p.job.spot)).size, 4); // the second pair of hands was quicker
  for (const p of b) sim.move(p); assert.ok(!sim.seat(a)); run(sim, 3); assert.ok(sim.seat(a)); // the lift has gone with the first load
});

test('the lounge always ends up on the floor where the lift stops', () => {
  const sim = make(1, STAFF), s = sim.s; s.cash = 1e6; s.floors = 2; s.rooms = ['server', 'dispatch', 'office'];
  assert.ok(sim.setRoom(4, 'lounge')); assert.ok(s.rooms.indexOf('lounge') < 2); assert.deepEqual([...s.rooms].filter(Boolean).sort(), ['dispatch', 'lounge', 'office', 'server']);
  const d = s.rooms.indexOf('dispatch'); assert.ok(sim.beside(d).some(j => s.rooms[j] === 'server')); // still next to each other
});

test('heavy contracts stay locked until the equipment is bought', () => {
  const sim = make(1, { cash: 500 }), o = { id: 99, client: 'x', items: [{ size: 'L', d: 'strip', x: 1, y: 1, kg: 50, pay: 60 }], pay: 60, svc: 'same', ttl: 99 };
  sim.s.offers.push(o);
  assert.match(sim.blocked(o), /Grav-clamp/);
  assert.equal(sim.accept(99), false);
  sim.buyEquip('dolly');
  assert.equal(sim.accept(99), true);
  assert.equal(sim.at('floor').length, 1);
});

test('a load is driven one zone at a time, rush first, and mixed zones cost more', () => {
  const sim = make(), a = [box(sim, 'S', 'strip', 1.5, .6), box(sim, 'S', 'strip', 1.7, .8)], b = [box(sim, 'S', 'docks', 2.7, -1.9), box(sim, 'S', 'docks', 2.5, -1.7, { svc: 'rush' })], zigzag = [a[0], b[0], a[1], b[1]];
  const tour = sim.tour(zigzag); assert.equal(new Set(tour).size, 4); assert.deepEqual(tour.map(p => p.d), ['docks', 'docks', 'strip', 'strip']); assert.equal(tour[0], b[1]);
  assert.ok(sim.route('bike', zigzag).cost > sim.route('bike', tour).cost); assert.ok(sim.route('bike', tour).secs > sim.route('bike', a).secs + HOUR * .9);
});
test('the right vehicle depends on the load', () => {
  const sim = make(), one = [box(sim, 'S', 'strip', 1.5, .6)], big = Array.from({ length: 8 }, () => box(sim, 'M', 'docks', 2.7, -1.9));
  assert.ok(sim.route('bike', one).cost < sim.route('van', one).cost);
  assert.ok(sim.route('van', big).cost < 4 * sim.route('bike', big.slice(0, 2)).cost);
});

test('capacity and size are enforced', () => {
  const sim = make(1, { equip: { dolly: true, grav: true } }), n = sim.call('bike');
  run(sim, 5);
  const xs = [0, 1, 2].map(() => box(sim, 'M', 'strip', 1.5, .6)), big = box(sim, 'L', 'strip', 1, 1);
  assert.match(sim.cant(big, 'dock', n), /Too big/); assert.match(sim.cant(xs[0], 'up', 0), /No storage/);
  for (const p of xs.slice(0, 2)) { assert.equal(sim.claim(p, 'dock', n), null); sim.move(p); }
  assert.match(sim.cant(xs[2], 'dock', n), /not fit/); assert.match(sim.cantAdd(n, xs[2]), /not fit/);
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
  assert.ok(sim.setRoom(0, 'lounge')); assert.equal(sim.s.cash, 450);
});

test('pay follows the scale and stops at the cap; a new trade starts lower', () => {
  const sim = make(1, { stage: 1 }), m = { id: 901, name: 'n', role: 'loader', knack: 'loader', trait: 'fast', skill: 1, mood: 80, wage: 30 }, seen = new Set();
  sim.s.crew.push(m);
  for (; m.skill < 10; m.skill += .5) { if (m.wage < sim.ask(m)) sim.raise(901); seen.add(m.wage); }
  assert.deepEqual([...seen], JOBS.loader.pay);
  sim.raise(901); assert.equal(m.wage, JOBS.loader.pay.at(-1)); assert.equal(sim.nextPay(m), undefined);
  m.skill = 1; m.wage = JOBS.loader.pay[0]; m.mood = 50; sim.raise(901); assert.equal(m.wage, JOBS.loader.pay[1]); assert.equal(m.mood, 68); m.skill = 10; m.wage = JOBS.loader.pay.at(-1); // more than they're due is fine too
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
test('an order holds until the vehicle leaves, loads the most urgent first and shares the work', () => {
  const sim = make(1), s = sim.s, put = (d, due, over) => box(sim, 'S', d, 1.5, .6, { due: s.time + due, ...over }), late = put('strip', 9e3), soon = put('strip', 100), far = put('docks', 50); put('strip', 5e3);
  const n = sim.call('bike', ORDER('strip')); run(sim, 5); assert.equal(sim.rest(n).length, 3); assert.equal(far.dock, undefined);
  const a = sim.chore(1, 'loader'), b = sim.chore(2, 'loader'); assert.equal(a, soon); assert.ok(b && b !== a && a.job.col !== b.job.col); sim.move(a); sim.move(b); assert.equal(sim.waiting(n), null); sim.move(sim.chore(1, 'loader')); run(sim, .5);
  assert.equal(sim.load('you'), null); assert.equal(sim.waiting(n), 'empty'); put('strip', 1e4); run(sim, 1.5); assert.equal(sim.waiting(n), null); // more for it, and it carries on
  sim.move(sim.load('you')); put('strip', 1e4); run(sim, 1.5); assert.equal(sim.waiting(n), 'full'); assert.ok(sim.send(n)); assert.ok(late.where === 'trip' && !s.packages.some(p => p.dock !== undefined));
  sim.call('bike'); assert.equal(s.docks[n].order, null); // the next one starts fresh
});
test('what an order takes: rush only, everything due today, or all of it, topped up only if asked', () => {
  const sim = make(1, { stage: 1 }), s = sim.s; s.packages.length = 0; const put = (d, svc, due) => box(sim, 'S', d, 1, 1, { svc, due }), r = put('strip', 'rush', s.time + 90), t = put('strip', 'same', sim.today), m = put('strip', 'next', sim.today + DAY), o = put('docks', 'next', sim.today + DAY);
  const of = (what, top, ...z) => sim.pool({ what, zones: z.length ? z : ['strip'], top }, 0).map(p => p.id);
  assert.deepEqual(of('rush'), [r.id]); assert.deepEqual(of('same'), [r.id, t.id]); assert.deepEqual(of('all'), [r.id, t.id, m.id]); assert.deepEqual(of('all', null, 'strip', 'docks'), [r.id, t.id, m.id, o.id]);
  assert.deepEqual(of('rush', 'zone'), [r.id, t.id, m.id]); assert.deepEqual(of('rush', 'any'), [r.id, t.id, m.id, o.id]);
  const q = sim.quote('van', { what: 'all', zones: ['strip', 'docks'] }, 0); assert.equal(q.load.length, 4); assert.equal(q.left, 0); assert.equal(sim.quote('bike', { what: 'all', zones: ['strip'] }, 0).vol, 3); assert.ok(q.cost > 0 && q.secs > 3 * HOUR);
});
test('single boxes can be put on the list or taken off it, even once they are aboard', () => {
  const sim = make(1), s = sim.s; s.packages.length = 0; const a = box(sim, 'S', 'strip', 1, 1), b = box(sim, 'S', 'docks', 1, 1), n = sim.call('van', ORDER('strip')); run(sim, 5);
  assert.ok(sim.add(n, b)); assert.equal(sim.add(n, b), false); sim.move(sim.load('you')); sim.move(sim.load('you')); assert.equal(sim.at('dock', n).length, 2);
  assert.ok(sim.remove(n, a)); assert.equal(sim.cantSend(n), 'Still unloading'); const p = sim.load('you'); assert.equal(p, a); assert.equal(p.job.to, 'bay'); sim.move(p); run(sim, 2);
  assert.equal(a.where, 'bay'); assert.equal(a.dock, undefined); assert.equal(sim.load('you'), null); assert.ok(sim.add(n, a)); assert.equal(sim.load('you'), a); sim.release(a); assert.ok(sim.remove(n, a)); assert.ok(sim.send(n)); assert.equal(a.where, 'bay');
});
test('drones are bought for a roof pad, everything else uses the yard', () => {
  const sim = make(1, { stage: 2, cash: 1e5, docks: [null, null, null], rooms: [null, null, 'office'] }), s = sim.s; assert.equal(s.docks.length, 8); assert.deepEqual([s.yard, s.pads, s.floors, s.droid], [3, 2, 2, 1]); // an older save keeps what its stage used to bring
  assert.equal(sim.call('drone', undefined, 6), -1); assert.equal(sim.call('van', undefined, 6), -1); assert.ok(!sim.options().some(o => o.kind === 'drone')); assert.match(sim.cantBuy('drone'), /workshop/); assert.ok(sim.setRoom(0, 'workshop'));
  assert.ok(sim.buyVehicle('drone')); assert.ok(sim.buyVehicle('drone')); assert.deepEqual(s.fleet.map(f => f.bay), [6, 7]); assert.match(sim.cantBuy('drone'), /drone pad/); assert.ok(sim.buyVehicle('van')); assert.ok(sim.buyVehicle('bike')); assert.match(sim.cantBuy('van'), /another dock/); assert.equal(sim.home(0), undefined);
  const old = { ...newSave(), stage: 2, docks: [{ id: 5, kind: 'drone', state: 'ready', t: 0, order: null, skip: [] }, null, null], packages: [{ id: 1, size: 'S', d: 'strip', where: 'dock', n: 0, seq: 1 }] }, o = new Sim(old); assert.equal(o.s.docks[0], null); assert.equal(o.at('floor').length, 1);
});
// everyone working at once, instantly, for tests that aren't about time
const work = (sim, secs = 60) => { for (let k = 0; k < secs; k++) { run(sim, 1); for (let p; (p = sim.chore('you', 'floor', false, k % 2));) sim.move(p); } };
test('the desk does only what you set at each dock, and only with someone at it', () => {
  const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s, put = k => { while (k--) box(sim, 'S', 'strip', 1.5, .6, { due: s.time + 2e3 }); }; sim.accept = () => false; s.packages.length = 0;
  s.boss = 'loader'; s.crew.push(hand(900, 'operator')); put(8); work(sim, 40); assert.ok(s.docks.every(v => !v)); assert.equal(sim.at('store').length, 8); // sorted and stored, nothing hired
  Object.assign(sim.rule(1), { on: true, call: 'bike', zones: ['strip'], full: false, late: false, empty: false }); work(sim); assert.equal(s.docks[0], null); assert.equal(sim.at('dock', 1).length, 4); assert.equal(sim.waiting(1), 'full'); assert.equal(sim.reason(1), null); // asks
  sim.rule(1).full = true; run(sim, 8); assert.equal(s.trips.length, 1); assert.equal(sim.meant(1).length, 4); // the next one comes for the other four at once
  s.docks[1] = null; s.packages = s.packages.filter(p => p.where === 'trip'); assert.equal(sim.call('bike', ORDER(), 1), 1); put(1); work(sim, 40); assert.equal(sim.waiting(1), 'empty'); assert.equal(sim.reason(1), null); sim.rule(1).empty = true; assert.equal(sim.reason(1), 'empty'); run(sim, 8); assert.equal(s.docks[1], null);
  sim.log.length = 0; sim.fire(900, true); put(8); work(sim, 40); assert.ok(s.docks.every(v => !v)); assert.ok(sim.log.some(e => e.type === 'auto' && !e.on)); // operator gone, all of it stops
  s.boss = 'operator'; work(sim, 40); assert.ok(s.docks[1] || s.trips.length); assert.ok(sim.log.some(e => e.type === 'auto' && e.on));
});
test('a dock can send at a set hour, or before a box would be late', () => {
  const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s; s.packages.length = 0; s.crew.push(hand(900, 'operator')); Object.assign(sim.rule(0), { full: false, late: false, empty: false }); const p = box(sim, 'S', 'strip', 1.5, .6, { where: 'dock', dock: 0, n: 0, due: s.time + 400 });
  s.docks[0] = { id: 77, kind: 'bike', state: 'ready', t: 0, order: ORDER(), skip: [], mine: true }; assert.equal(sim.reason(0), null); sim.rule(0).at = Math.floor(sim.hour); assert.equal(sim.reason(0), 'time'); sim.rule(0).at = null;
  sim.rule(0).late = true; assert.equal(sim.reason(0), null); while (!sim.reason(0)) s.time += 1; const left = p.due - s.time - sim.route('bike', [p]).stops[0]; assert.equal(sim.reason(0), 'late'); assert.ok(left > 30 && left < 40, `${left}`);
});
test('any one of the reasons to send is enough, and when it is time nobody sets out with another box', () => {
  const at = over => { const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s; sim.accept = () => false; s.packages.length = 0; s.crew.push(hand(900, 'operator')); Object.assign(sim.rule(0), { full: false, late: false, empty: false, ...over }); s.docks[0] = { id: 77, kind: 'bike', state: 'ready', t: 0, order: { ...ORDER(), top: 'full' }, skip: [], mine: true }; box(sim, 'S', 'strip', 1.5, .6, { where: 'dock', dock: 0, n: 0, due: over.due ?? s.time + 9e4 }); return sim; };
  assert.equal(at({ empty: true }).reason(0), 'empty'); assert.equal(at({ full: true, late: true }).reason(0), null); assert.equal(at({ full: true, late: true, due: EIGHT + 60 }).reason(0), 'late'); // told to fill up, or already too late: it goes all the same
  const sim = at({ full: true }), s = sim.s; sim.rule(0).at = Math.floor(sim.hour); const [a, b] = [1, 2].map(() => box(sim, 'S', 'strip', 1, 1, { dock: 0, where: 'bay', n: 0, spot: 0, due: s.time + 9e4 })); b.spot = 1;
  assert.equal(sim.claim(a, 'dock', 0), null); assert.equal(sim.reason(0), null); s.look = 0; s.think = 99; sim.tick(.25); assert.match(sim.cant(b, 'dock', 0), /About to leave/); sim.move(a); assert.equal(sim.reason(0), 'time');
});
test('the standing order goes to every vehicle at that dock, but leaves yours alone', () => {
  const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s; s.packages.length = 0; s.crew.push(hand(900, 'operator')); Object.assign(sim.rule(0), { on: true, what: 'same', zones: ['strip'], top: 'zone' }); Object.assign(sim.rule(1), { on: true });
  sim.call('bike', null, 0); run(sim, 12); assert.deepEqual(s.docks[0].order, { what: 'same', zones: ['strip'], top: 'zone' });
  sim.call('bike', ORDER('docks'), 1); run(sim, 12); assert.deepEqual(s.docks[1].order.zones, ['docks']); sim.order(1, null); run(sim, 12); assert.equal(s.docks[1].order, null); // you said stop
});
test('changing a standing order changes what is being loaded there, and with nobody at the desk it is counted as stopped', () => {
  const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s; s.packages.length = 0; s.boss = 'loader'; s.rules = []; sim.rule(1); assert.equal(sim.unmanned, 0); sim.rule(0).on = true; assert.equal(sim.unmanned, 1);
  sim.call('bike', ORDER('docks'), 0); const p = box(sim, 'S', 'strip', 1, 1), o = { what: 'all', zones: ['strip'], top: null }; sim.choose(0, o); assert.deepEqual(s.docks[0].order, o); assert.equal(s.docks[0].mine, true); assert.equal(p.dock, 0); assert.deepEqual(sim.rule(0).zones, ['strip']); // nobody at the desk, so the vehicle keeps it as your order
  s.boss = 'operator'; assert.equal(sim.unmanned, 0); s.boss = 'loader'; s.crew.push(hand(900, 'operator')); assert.equal(sim.unmanned, 0); sim.choose(0, { ...o, what: 'same' }); assert.equal(s.docks[0].order.what, 'same'); assert.equal(s.docks[0].mine, false);
  sim.order(0, null); sim.choose(0, o); assert.equal(s.docks[0].order, null); sim.choose(0, { ...o, top: 'full' }, true); assert.equal(s.docks[0].order.top, 'full'); // stopped stays stopped, until it's told to fill up
  s.crew[0].night = true; assert.equal(sim.unmanned, 1);
});
test('you fill whatever job is empty, and drive when nobody else can', () => {
  const sim = make(1, STAFF), s = sim.s, roles = ['sorter', 'warehouse', 'loader', 'operator', 'sales', 'manager'], seen = [sim.duty];
  roles.forEach((role, i) => { s.crew.push(hand(900 + i, role)); seen.push(sim.duty); });
  assert.deepEqual(seen, ['floor', 'floor', 'floor', 'operator', 'sales', 'manager', 'lead']);
  s.cash = 1e4; s.packages.length = 0; assert.ok(sim.buyVehicle('bike')); assert.match(sim.cantBuy('bike'), /another dock/); run(sim, 6); const p = box(sim, 'S', 'strip', 1.5, .6), v = s.docks[1]; assert.equal(v.driver, 'you'); assert.ok(v.owned); // one dock always stays free
  sim.claim(p, 'dock', 1); sim.move(p); assert.ok(sim.send(1)); assert.ok(sim.away); assert.equal(sim.duty, 'driver');
  while (sim.away) { sim.tick(.25); if (sim.away) assert.equal(s.docks[1], null); } run(sim, 6); assert.equal(s.docks[1].fleet, s.fleet[0].id); // home only once the run is done
  assert.equal(sim.dismiss(1), false); const q = box(sim, 'S', 'strip', 1.5, .6); sim.claim(q, 'dock', 1); sim.move(q); s.boss = 'sales'; run(sim, .5); assert.equal(sim.cantSend(1), 'Needs a driver');
});

test('older saves open: jobs are split, pay is capped, the office takes its room', () => {
  const s = { ...newSave(), stage: 1, cash: 0, rooms: ['server', null, 'lounge'], docks: [null, null], crew: [{ id: 1, name: 'a', role: 'handler', trait: 'fast', skill: 9, mood: 80, wage: 400 }, { id: 2, name: 'b', role: 'handler', trait: 'fast', skill: 2, mood: 80, wage: 40 }] };
  s.fleet = [{ id: 5, kind: 'bike', driver: null, busy: false, km: 0 }, { id: 6, kind: 'van', driver: null, busy: false, km: 0 }];
  delete s.set; delete s.terms; const sim = new Sim({ ...newSave(), ...s }, seeded(1));
  assert.deepEqual(sim.s.crew.map(m => m.role).sort(), ['loader', 'sorter']); assert.equal(sim.s.crew[0].wage, 90); assert.deepEqual(sim.s.rooms, ['server', 'lounge', 'office']); assert.ok(!sim.staffed);
  assert.equal(sim.s.fleet.length, 1); assert.equal(sim.s.fleet[0].bay, 1); assert.equal(sim.s.cash, CARRIERS.van.price); // no bay for the van, so it's bought back
});

test('saves with lanes and a shuttle open: boxes go to the racks, orders and rules carry over, the shuttle is paid back', () => {
  const b = (id, size, where, n, over) => ({ id, size, d: 'strip', where, n, seq: id, due: 2e3, contract: 1, job: null, ...over }), s = { ...newSave(), stage: 1, cash: 100, up: { shuttle: 2 }, shuttle: { id: 3 }, rooms: ['dispatch', null, 'office'], racks: [true], contracts: [{ id: 1, svc: 'next', left: 6 }],
    docks: [{ id: 50, kind: 'van', state: 'ready', t: 0, lane: 'all' }, { id: 51, kind: 'bike', state: 'ready', t: 0, lane: null }], rules: [{ load: 'best', call: 'best', send: 'full' }, { load: null, call: null, send: 'ask' }],
    packages: [b(1, 'S', 'lane', 0), b(2, 'XL', 'lane', 3), b(3, 'XL', 'store', 12, { out: 1 }), b(4, 'S', 'store', 0), b(5, 'S', 'dock', 0), b(6, 'S', 'floor', 2)] }; delete s.lifts; delete s.plans;
  const sim = new Sim(s, seeded(1)); assert.equal(s.cash, 100 + 160 + 280); assert.deepEqual(['store', 'store', 'store', 'store', 'dock', 'floor'], s.packages.map(p => p.where)); assert.equal(new Set(sim.at('store').map(p => p.n)).size, 4);
  for (const p of sim.at('store')) assert.ok(p.cell === p.n && (p.size === 'S' || CELLS[p.n].h === 0)); assert.equal(s.docks[0].order.what, 'all'); assert.equal(s.docks[1].order, null); assert.deepEqual([s.rules[0].on, s.rules[0].call, s.rules[0].full, s.rules[1].on, s.rules[1].full], [true, 'best', true, false, false]); assert.equal(sim.crew('warehouse').length, 1);
  new Sim(s, seeded(1)); assert.equal(s.cash, 540); assert.equal(sim.crew('warehouse').length, 1); run(sim, 5); // opening it again changes nothing
});
test('no box is ever lost track of', () => {
  const { sim } = play(5, 40);
  for (const p of sim.s.packages) {
    assert.ok(['floor', 'up', 'store', 'down', 'bay', 'dock', 'trip'].includes(p.where));
    if (p.where === 'trip') assert.ok(sim.s.trips.some(t => t.id === p.n));
    if (p.where === 'dock') assert.ok(sim.s.docks[p.n]);
    assert.ok(sim.s.contracts.some(c => c.id === p.contract));
  }
  const slots = sim.at('floor').map(p => p.n);
  assert.equal(new Set(slots).size, slots.length);
});

test('pacing: nobody goes broke, and the company grows at a steady rate', () => {
  const rows = [], times = { 1: [], 2: [] };
  for (let seed = 1; seed <= 6; seed++) {
    const a = play(seed, 240); for (const k of [1, 2]) times[k].push(a.at[k] ?? 999);
    rows.push(`seed ${seed}: stage 1 at ${a.at[1]?.toFixed(0)} min, stage 2 at ${a.at[2]?.toFixed(0)} min, cash ${a.sim.s.cash}, delivered ${a.sim.s.delivered}, late ${a.sim.s.stats.late}, lost ${a.sim.s.stats.lost}, days ${a.sim.s.stats.days}, terms ${a.sim.s.stats.terms}, crew ${a.sim.s.crew.map(m => m.role).join(' ')}`);
    assert.ok(a.sim.s.cash > 0, `seed ${seed} went broke`);
  }
  console.log(rows.join('\n')); const mid = k => times[k].sort((x, y) => x - y)[3];
  assert.ok(mid(1) > 5 && mid(1) < 30, `stage 1 at ${mid(1)}`); assert.ok(mid(2) > 135 && mid(2) < 260, `stage 2 at ${mid(2)}`);
});

const depot = (over = {}) => { const sim = make(3, { stage: 1, cash: 5000, ...over }); sim.s.offers.length = sim.s.packages.length = sim.s.contracts.length = 0; sim.accept = () => false; return sim; };

test('every box goes up the lift and into the racks, each zone in its own columns, heavy ones at the bottom', () => {
  const sim = depot({ equip: { dolly: true, grav: true } }), s = sim.s; assert.ok(s.racks[0]); for (let i = 0; i < 4; i++) for (const d of ['strip', 'docks']) box(sim, 'S', d, 1, 1); box(sim, 'XL', 'strip', 1, 1); box(sim, 'L', 'docks', 1, 1);
  const p = sim.scan('you'); assert.equal(p.job.to, 'up'); assert.match(sim.cant(p, 'up', 0), /moved/); sim.move(p); assert.match(sim.cant(p, 'store', p.cell), /In the lift/);
  work(sim, 90); const up = sim.at('store'); assert.equal(up.length, 10); assert.equal(new Set(up.map(p => p.n)).size, 10); assert.ok(up.every(p => p.n === p.cell)); for (const p of up) if (['L', 'XL'].includes(p.size)) assert.equal(CELLS[p.n].h, 0);
  const cols = {}; for (const p of up) (cols[CELLS[p.n].bay * 10 + CELLS[p.n].k] ||= new Set()).add(p.d); assert.ok(Object.values(cols).every(c => c.size === 1)); assert.match(sim.cant(up[0], 'dock', 0), /No vehicle/);
});
test('an order brings its boxes down the second lift, onto the bay if there is no vehicle yet, and leftovers go back only if nobody wants them', () => {
  const sim = depot({ rooms: [null, null, 'office'] }), s = sim.s; for (let i = 0; i < 3; i++) box(sim, 'S', 'strip', 1, 1); box(sim, 'S', 'docks', 1, 1); work(sim, 40); assert.equal(sim.at('store').length, 4);
  const n = sim.call('van', ORDER()); s.docks[n].t = 60; work(sim, 40); assert.equal(sim.at('bay', n).length, 3); assert.equal(sim.at('store').length, 1); work(sim, 30); assert.equal(sim.at('dock', n).length, 3); assert.ok(sim.send(n));
  const m = sim.call('van', ORDER('docks')); s.docks[m].t = 60; work(sim, 40); const p = sim.at('bay', m)[0]; s.docks[m].state = 'ready'; sim.dismiss(m); assert.equal(p.dock, undefined); assert.equal(sim.back('you'), null); // waits for the next one
  assert.equal(sim.call('bike', ORDER('stacks'), m), m); work(sim, 20); assert.equal(p.where, 'store'); // it isn't wanted there
});
test('your own vehicle can be given its next order while it is out', () => {
  const sim = depot({ rooms: [null, null, 'office'] }), s = sim.s; assert.ok(sim.buyVehicle('bike')); run(sim, 6); const a = box(sim, 'S', 'strip', 1, 1); sim.order(1, ORDER()); work(sim, 40); assert.ok(sim.send(1)); assert.equal(s.docks[1], null);
  box(sim, 'S', 'docks', 1, 1); assert.ok(sim.order(1, ORDER('docks'))); work(sim, 40); assert.equal(sim.at('bay', 1).length, 1); assert.equal(a.where === 'trip' || !s.packages.includes(a), true);
  while (!s.docks[1]) run(sim, 1); assert.deepEqual(s.docks[1].order.zones, ['docks']); assert.equal(s.plans[1], null); work(sim, 10); assert.equal(sim.at('dock', 1).length, 1);
});
test('a lift puts its boxes on the far belt as long as there is room, and only waits when six stand there', () => {
  const sim = depot(), s = sim.s, put = (size, leg, spot) => Object.assign(box(sim, size, 'strip', 1, 1), { where: 'down', leg, spot, dock: 0, n: 0 }), spots = () => sim.at('down').filter(p => p.leg === 2).flatMap(p => sim.covers(p)).sort().join('');
  const old = put('S', 2, 0), l = [0, 1, 2, 3].map(i => put('M', 0, i)); run(sim, 12);  assert.ok(l.every(p => p.leg === 2)); assert.equal(old.spot, 5); assert.equal(spots(), '12345'); // one left over doesn't hold up the next four
  const more = [0, 1, 2].map(i => put('S', 0, i)); run(sim, 12); assert.equal(more.filter(p => p.leg === 2).length, 1); assert.equal(spots(), '012345'); assert.equal(s.lifts.down.away, false);
  s.packages = s.packages.filter(p => p !== old && p !== l[2]); run(sim, 6); assert.ok(more.every(p => p.leg === 2)); assert.equal(spots(), '012345');
  s.packages = [put('L', 2, 4), put('XL', 0, 0)]; run(sim, 12); assert.equal(spots(), '012345'); assert.equal(s.packages[1].leg, 2);
  s.packages = [0, 1, 2, 3, 4, 5].map(i => put('S', 0, i)); sim.lifted = () => false; run(sim, 3); assert.deepEqual(s.packages.map(p => p.leg), [1, 1, 1, 1, 0, 0]); assert.deepEqual(s.packages.slice(4).map(p => p.spot), [0, 1]); // the rest roll up to the lift
});
test('with nobody to clear the far belt, everything on its way to a lift still finds a place', () => {
  for (const sizes of ['M'.repeat(40), 'LMMLMSLMSSLM'.repeat(3), 'MSXL'.repeat(8).match(/XL|./g).join()].map(t => t.includes(',') ? t.split(',') : [...t])) {
    const sim = depot(), s = sim.s; sim.hold = () => false; let kept = 0; s.equip.grav = s.equip.dolly = true;
    const all = sizes.map((size, i) => Object.assign(box(sim, size, 'strip', 1, 1), { where: 'store', dock: i % 3 }));
    for (let round = 0; round < 6; round++) { const out = all.filter(p => p.where === 'store' && !p.job && !sim.claim(p, 'down', p.dock, p.id)); kept += out.length; for (let t = 0; t < 40; t++) { for (const p of out) if (p.job && sim.seat([p])) sim.move(p); run(sim, 1); } assert.ok(out.every(p => p.where === 'down'), sizes.join('')); }
    assert.ok(kept < all.length && kept > 2);
  }
});
test('storage: a lift waits while someone reaches over its deck, and with full racks boxes go straight from the floor', () => {
  const sim = depot(), s = sim.s, p = box(sim, 'S', 'strip', 1, 1); sim.move(sim.scan('you')); sim.hold = () => true; run(sim, 10); assert.equal(p.leg, 0); sim.hold = null; run(sim, 3); assert.equal(p.leg, 1); run(sim, 6); assert.equal(p.leg, 2);
  for (;;) { const q = box(sim, 'S', 'docks', 1, 1), c = sim.cellFor(q); if (c === undefined) { s.packages.pop(); break; } q.where = 'store'; q.n = q.cell = c; }
  const extra = box(sim, 'S', 'strip', 1, 1); assert.match(sim.cant(extra, 'up', 0), /full/); const n = sim.call('bike', ORDER()); run(sim, 5); assert.ok(sim.direct(extra)); assert.equal(sim.load('you'), extra); sim.release(extra); sim.order(n, null);
  const cash = s.cash; assert.ok(sim.buyRack(1)); assert.equal(s.cash, cash - RACKS[1].cost); assert.equal(sim.cantRack(1), 'Built'); assert.equal(sim.cant(extra, 'up', 0), null);
  assert.match(sim.cantRack(3), /Needs/); assert.equal(sim.buyRack(3), false);
});

test('services: deadlines, a late rush pays half, and chilled tips last in the cold store', () => {
  const sim = depot(), s = sim.s; assert.equal(Math.round(sim.dueBy('rush') - s.time), 120); assert.ok(sim.dueBy('next') - sim.dueBy('same') >= DAY - 1 || sim.dueBy('next') === sim.dueBy('same'));
  const rush = { pay: 100, tip: 50, svc: 'rush', due: 100, secs: 100 }; assert.equal(sim.worth(rush, 101).all, 50); assert.ok(sim.worth(rush, 10).all > 140);
  s.racks[5] = true; const p = box(sim, 'S', 'strip', 1, 1, { cold: true, tip: 50, svc: 'next', due: s.time + 5000, secs: 5000 }), q = box(sim, 'S', 'strip', 1, 1, { cold: true, tip: 50, svc: 'next', due: s.time + 5000, secs: 5000 });
  p.n = p.cell = sim.cellFor(p); p.where = 'store'; assert.ok(RACKS[CELLS[p.n].bay].cold); run(sim, 80); assert.equal(sim.worth(p).tip, 50); assert.ok(sim.worth(q).tip < 30);
});

test('a rush box skips the racks when a vehicle is taking it, and is ready to go without waiting to fill up', () => {
  const sim = depot(), s = sim.s; s.contracts.push({ id: 7, client: 'x', svc: 'rush', rush: true, got: 0, left: 1, clean: true, due: s.time + 100, secs: 100 });
  const slow = box(sim, 'S', 'strip', 1, 1), p = box(sim, 'S', 'strip', 1, 1, { contract: 7, svc: 'rush', due: s.time + 100, secs: 100 }); assert.equal(sim.scan('you'), p); assert.equal(p.job.to, 'bay'); sim.release(p);
  const n = sim.call('bike', { what: 'rush', zones: ['strip'] }); run(sim, 5); assert.equal(slow.dock, undefined); assert.equal(sim.load('you'), p); assert.equal(p.job.to, 'dock'); sim.move(p); assert.equal(sim.waiting(n), 'rush');
});
test('loaders never sort or fill racks: they fetch what is ordered from anywhere, and start loads when nothing is', () => {
  const sim = depot({ rooms: [null, null, 'office'] }), s = sim.s, next = at => sim.chore(1, 'loader', false, at), all = () => { for (let k = 0; k < 40; k++) { run(sim, 1); for (let p; (p = next(k % 2));) { assert.ok(!['up', 'store'].includes(p.job.to)); sim.move(p); } } };
  s.crew.push(hand(1, 'loader')); const [a, b] = [0, 1].map(() => box(sim, 'S', 'strip', 1, 1)); all(); assert.equal(a.where, 'floor'); assert.equal(sim.tote(1, false, false), null); // sorting is for others
  assert.equal(sim.claim(a, 'up', 0), null); sim.move(a); run(sim, 30); assert.equal(a.leg, 2); const n = sim.call('van', ORDER()); s.docks[n].t = 60; const p = next(1); assert.equal(p, a); assert.equal(p.job.to, 'down'); sim.move(p); assert.equal(p.cell, undefined); // straight off the lift up, and its rack place is free again
  all(); assert.ok([a, b].every(q => q.where === 'bay' && q.n === n)); all(); assert.ok([a, b].every(q => q.where === 'dock' && q.n === n)); assert.ok(sim.send(n)); // ready before the van is there
  for (let i = 0; i < 12; i++) box(sim, 'S', i % 2 ? 'strip' : 'docks', 1, 1, { due: s.time + 9e4 + i }); box(sim, 'S', 'stacks', 1, 1, { due: s.time + 9e5 }); work(sim, 60); assert.equal(sim.at('store').length, 13); Object.assign(sim.rule(0), { on: true, zones: ['strip'] }); all();
  for (const k of [0, 1]) { const l = sim.at('bay', k); assert.equal(l.length, 3); assert.ok(l.every(q => q.d === l[0].d && q.spot < 3 && q.dock === undefined)); } assert.equal(sim.at('bay', 0)[0].d, 'strip'); assert.equal(next(0), null); // one zone each, and no more than the back row
  const m = sim.call('bike', ORDER('strip'), 0); assert.equal(m, 0); all(); assert.equal(sim.at('dock', 0).length, 4); assert.equal(sim.at('bay', 0).length, 0);
});
test('a priority box never goes to the racks: it waits on the floor bay of an empty dock, where any vehicle can take it', () => {
  const sim = depot(), s = sim.s, rush = d => box(sim, 'S', d, 1, 1, { svc: 'rush', due: s.time + 5e3, secs: 5e3 }), n = sim.call('bike', ORDER('docks')); run(sim, 6);
  const l = Array.from({ length: 8 }, (_, i) => rush(i % 2 ? 'strip' : 'stacks')), other = 1 - n; assert.match(sim.cant(l[0], 'up', 0), /Priority/); assert.match(sim.cant(l[0], 'store', 0), /Priority/);
  sim.move(sim.scan('you')); assert.ok(l.some(p => p.where === 'bay' && p.n === other)); // the one without a vehicle
  for (let p; (p = sim.scan('you') || sim.tote('you'));) sim.move(p); assert.equal(sim.at('bay', 0).length + sim.at('bay', 1).length, 6); assert.equal(TODAY.reduce((k, n) => k + sim.at('bay', n).length, 0), 2); // a full bay leaves the rest for the same-day area
  assert.ok(sim.at('bay').every(p => !sim.before(p))); const d = l.find(p => p.where === 'bay' && p.n === other).d;
  sim.order(n, ORDER(d)); for (let p; (p = sim.load('you'));) sim.move(p); assert.ok(sim.at('dock', n).length > 0 && sim.at('dock', n).every(p => p.d === d)); assert.equal(sim.at('store').length, 0);
});
test('the crew takes the box that is due soonest first, whichever came first or is promised to a vehicle', () => {
  const sim = depot(), add = (due, over) => box(sim, 'S', 'strip', 1, 1, { due, ...over }), c = add(3e4), a = add(1e4), b = add(2e4); for (const p of [a, b, c]) { assert.equal(sim.scan('w'), p); sim.move(p); }
  const up = (due, spot, over) => add(due, { where: 'up', leg: 2, spot, ...over }), late = up(3e4, 3, { dock: 0 }), soon = up(1e4, 1); late.cell = 0; soon.cell = 1; assert.equal(sim.shelve('x'), soon); assert.equal(sim.shelve('y'), late);
});
test('load until full: any box that comes in goes along, and it does not ask to leave before it is full or has to', () => {
  for (const top of [null, 'full']) {
    const sim = depot(), s = sim.s, fill = () => { run(sim, 1.5); for (let p; (p = sim.load('you'));) sim.move(p); }; box(sim, 'S', 'strip', 1, 1, { svc: 'rush', due: s.time + 5e3, secs: 5e3 }); const n = sim.call('bike', { ...ORDER(), top }); run(sim, 6); fill(); assert.equal(sim.waiting(n), 'rush');
    s.packages[0].svc = 'std'; assert.equal(sim.waiting(n), top ? null : 'empty'); s.packages[0].svc = 'rush'; for (let i = 0; i < 5; i++) box(sim, 'S', 'docks', 1, 1); fill();
    assert.equal(sim.at('dock', n).length, top ? CARRIERS.bike.cap : 1); assert.equal(sim.waiting(n), top ? 'full' : 'rush');
  }
  const sim = make(1, { ...STAFF, cash: 5000 }), s = sim.s; sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; s.crew.push(hand(900, 'operator')); // the desk does it too
  Object.assign(sim.rule(1), { on: true, call: 'bike', zones: ['strip'], empty: true }); sim.choose(1, { what: 'all', zones: ['strip'], top: 'full' }); assert.equal(sim.rule(1).empty, false); box(sim, 'S', 'strip', 1, 1, { due: s.time + 4 * HOUR }); work(sim, 30); assert.equal(sim.at('dock', 1).length, 1); assert.equal(s.trips.length, 0);
  for (let i = 0; i < 3; i++) box(sim, 'S', 'stacks', 1, 1, { due: s.time + 6 * HOUR }); work(sim, 30); assert.equal(s.trips.length, 1); assert.equal(sim.at('trip').length, 4);
});
test('a contract goes on one vehicle: what fits, boxes nobody is meant to take first, and only its own', () => {
  const sim = depot(), s = sim.s, add = (size, contract) => box(sim, size, 'strip', 1, 1, { contract, due: s.time + 9e4 }), l = ['M', 'M', 'M', 'M'].map(z => add(z, 7)), other = add('S', 8); s.contracts.push({ id: 7, client: 'x', svc: 'std', got: 0, left: 4, clean: true, due: s.time + 9e4, secs: 9e4 });
  const van = sim.call('van', null); assert.ok(van >= 0); sim.add(van, l[0]); assert.deepEqual(sim.picks(7, 'van', van), l.slice(1)); const fresh = sim.picks(7, 'bike'); assert.equal(fresh[0], l[1]); assert.ok(sim.fare('bike', fresh).cost > 0);
  assert.ok(volume(fresh) <= CARRIERS.bike.cap); const n = sim.call('bike', null); sim.picks(7, 'bike', n).forEach(p => assert.ok(sim.add(n, p))); assert.equal(sim.meant(n).length, fresh.length); assert.equal(other.dock, undefined);
  run(sim, 6); l[0].job = null; for (let p; (p = sim.load('you'));) sim.move(p); assert.ok(sim.at('dock', n).every(p => p.contract === 7)); assert.ok(!sim.picks(7, 'van', van).some(p => p.where === 'dock')); assert.ok(sim.send(n)); assert.ok(!sim.picks(7, 'van', van).some(p => p.where === 'trip'));
});
test('a box that is nearly due and on no vehicle list becomes a priority box, and a vehicle waiting for those takes it', () => {
  const sim = depot(), s = sim.s, n = sim.call('van', { what: 'rush', zones: ['strip'] }), m = sim.call('van', null), add = due => box(sim, 'S', 'strip', 1, 1, { svc: 'std', due: s.time + due, where: 'store', n: 0 }), soon = add(NEAR + 5), later = add(NEAR + 900), listed = add(NEAR + 5); sim.add(m, listed);
  run(sim, 3); assert.ok(!sim.hurried(soon)); assert.equal(soon.dock, undefined); run(sim, 5); assert.ok(sim.hurried(soon)); assert.equal(soon.dock, n); assert.ok(!sim.hurried(later)); assert.equal(later.dock, undefined); assert.ok(!sim.hurried(listed)); assert.equal(listed.dock, m);
  sim.remove(m, listed); run(sim, 2.5); assert.equal(listed.dock, n); // taken off a list it counts too
});
test('sorters scan every box: to the bay of the dock that wants it, to the same-day area if it is due today, else up', () => {
  const sim = depot(), s = sim.s, n = sim.call('van', ORDER('strip')), a = box(sim, 'S', 'strip', 1, 1, { due: s.time + 9e5 }), b = box(sim, 'M', 'docks', 1, 1, { due: sim.today + 1 }), c = box(sim, 'S', 'docks', 1, 1, { due: s.time + 9e5 }); run(sim, 1.5); s.crew.push(hand(1, 'sorter'));
  assert.equal(sim.load(9, false, false), null); assert.equal(sim.ready(9, false, false), null); s.crew.push(hand(2, 'loader')); assert.equal(sim.chore(2, 'loader'), a); sim.release(a); // the loaders leave them to the sorter, unless they have nothing else to do
  for (const [p, to, at] of [[b, 'bay', TODAY], [a, 'bay', [n]], [c, 'up']].sort((x, y) => x[0].due - y[0].due)) { assert.equal(sim.scan(1), p); assert.equal(p.job.to, to); if (at) assert.ok(at.includes(p.job.n)); sim.move(p); }
  s.docks[n].order = ORDER('strip', 'docks'); run(sim, 1.5); assert.equal(b.dock, n); s.docks[n].t = 0; run(sim, 5); for (let p; (p = sim.load(9, false, false));) sim.move(p); assert.ok([a, b].every(p => p.where === 'dock' && p.n === n)); // both ready for the loaders
  const big = box(sim, 'L', 'stacks', 1, 1, { due: sim.today + 1 }); assert.match(sim.cant(big, 'bay', TODAY[1]) || '', /./); assert.equal(sim.scan(1), big); assert.equal(big.job.n, TODAY[0]); sim.move(big); assert.equal(big.where, 'bay');
});
test('a sorter takes the closest box, whatever it is, and a trolley for the racks leaves out what is due today', () => {
  const sim = depot(), s = sim.s, add = (gap, over) => box(sim, 'S', 'strip', 1, 1, { due: s.time + 9e5, gap, ...over }), far = add(9, { svc: 'rush', due: s.time + 5e3 }), l = [3, 1, 2].map(g => add(g)), today = add(1.5, { due: sim.today }); sim.far = p => p.gap;
  const p = sim.scan(1); assert.equal(p, l[1]); assert.deepEqual(sim.more(p, 1).map(q => q.gap), [1, 2, 3]); assert.equal(sim.scan(2), today); assert.ok(TODAY.includes(today.job.n)); assert.equal(sim.scan(3), far); assert.equal(far.job.to, 'bay');
  const m = 1 - far.job.n, van = sim.call('van', ORDER('docks'), m), load = [5, 4, 6, 7].map(g => add(g, { d: 'docks' })); run(sim, 1.5); assert.equal(van, m); const first = sim.scan(4), list = sim.more(first, 4); // for one dock together, the back row first
  assert.equal(first, load[1]); assert.deepEqual(list.map(q => [q.gap, q.job.to, q.job.n, q.job.spot]), [4, 5, 6, 7].map((g, i) => [g, 'bay', m, i]));
});
test('any box skips the racks when a vehicle at a dock is asking for it', () => {
  const sim = depot(), s = sim.s, n = sim.call('bike', ORDER('strip')); run(sim, 6); assert.equal(s.docks[n].state, 'ready');
  const p = box(sim, 'S', 'strip', 1, 1), other = box(sim, 'S', 'docks', 1, 1); run(sim, 1.5); assert.equal(p.dock, n); assert.equal(other.dock, undefined);
  assert.equal(sim.load('b'), p); assert.equal(p.job.to, 'dock'); sim.move(p); assert.equal(sim.scan('a'), other); assert.equal(other.job.to, 'up');
  s.docks[n].order = ORDER('strip', 'docks'); run(sim, 1.5); assert.equal(other.dock, undefined); // already on its way up
  p.svc = 'rush'; const late = box(sim, 'S', 'strip', 1, 1); run(sim, 1.5); assert.equal(late.dock, undefined); // nothing more once a rush box is aboard
});
test('nobody queues for a machine: with the clamp in use the next person takes a light box', () => {
  const sim = depot({ equip: { dolly: true, grav: true } }), a = box(sim, 'L', 'strip', 1, 1, { due: 1 }), b = box(sim, 'L', 'strip', 1, 1, { due: 2 }), c = box(sim, 'S', 'strip', 1, 1);
  sim.call('van', ORDER()); run(sim, 6); assert.equal(sim.load('a'), a); assert.equal(sim.load('b'), c); assert.equal(sim.load('c'), null); sim.move(a); assert.equal(sim.load('a'), b);
});
test('up to three machines of each kind on each floor, and as many people can use them at once', () => {
  const sim = depot({ equip: {} }), s = sim.s; s.cash = 1e5; assert.equal(sim.rigs('dolly', 0), 0); assert.match(sim.cantPart('dolly0'), /Needs the Grav-clamp/);
  assert.ok(sim.buyEquip('dolly')); assert.ok(sim.buyEquip('grav')); assert.deepEqual([0, 1].map(f => sim.rigs('dolly', f)), [1, 1]);
  const l = [1, 2, 3, 4].map(due => box(sim, 'L', 'strip', 1, 1, { due })); sim.call('van', ORDER()); run(sim, 6);
  assert.equal(sim.load('a'), l[0]); assert.equal(sim.load('b'), null);
  assert.ok(sim.buyPart('dolly1')); assert.equal(sim.load('b'), null); // that one is upstairs
  assert.ok(sim.buyPart('dolly0')); assert.equal(sim.load('b'), l[1]); assert.equal(sim.load('c'), null);
  assert.ok(sim.buyPart('dolly0')); assert.equal(sim.load('c'), l[2]); assert.equal(sim.load('d'), null);
  assert.equal(sim.cantPart('dolly0'), 'Built'); assert.ok(!sim.buyPart('dolly0')); assert.deepEqual([sim.rigs('dolly', 0), sim.rigs('dolly', 1), sim.rigs('grav', 0)], [3, 2, 1]);
  const again = new Sim(JSON.parse(JSON.stringify(s))); assert.equal(again.rigs('dolly', 0), 3); // the save keeps them
});
test('light boxes go by the crew\'s lift when a goods lift is full, one load at a time, and a trolley goes along to the roof', () => {
  const sim = depot({ pads: 1 }), s = sim.s, l = [1, 2, 3, 4, 5].map(due => box(sim, 'S', 'strip', 1, 1, { due: s.time + 1e4 + due })), cant = sim.cant.bind(sim); assert.equal(sim.tote('a'), null); // there's room on the belt
  sim.cant = (p, to, ...a) => to === 'up' ? 'The lift is full' : cant(p, to, ...a); const p = sim.chore('a', 'sorter'); assert.equal(p, l[0]); assert.equal(p.job.to, 'store');
  const list = sim.more(p, 'a'); assert.equal(list.length, 5); assert.equal(new Set(list.map(q => q.cell)).size, 5); assert.equal(sim.chore('b', 'sorter'), null); // the lift is taken
  sim.release(list.pop()); assert.equal(l[4].cell, undefined); list.forEach(q => sim.move(q)); assert.ok(list.every(q => q.where === 'store' && q.n === q.cell)); assert.equal(sim.chore('b', 'sorter'), l[4]); sim.release(l[4]);
  assert.match(cant(box(sim, 'L', 'strip', 1, 1), 'store', 0), /lift/);
  s.docks[6] = { id: 9, kind: 'drone', state: 'ready', t: 0, skip: [] }; for (const q of list) q.dock = 6; const d = sim.gather('a'); assert.equal(d.job.to, 'dock'); assert.equal(sim.more(d, 'a').length, 4); assert.deepEqual(list.map(q => q.job.col).sort(), [0, 0, 1, 1]);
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
  const sim = make(3, { stage: 1, cash: 5000, time: 23.5 * HOUR }), s = sim.s; s.contracts.length = s.packages.length = 0; // half past five in the evening
  assert.ok(sim.shut); box(sim, 'S', 'strip', 1, 1); const n = sim.call('bike', ORDER()); run(sim, 6); work(sim, 40); assert.equal(sim.at('dock', n).length, 1);
  assert.match(sim.cantSend(n), /06:00/); assert.equal(sim.send(n), false); assert.ok(sim.waiting(n));
  const o = { id: 99, client: 'x', items: [{ size: 'S', d: 'strip', x: 1, y: 1, kg: 2, pay: 60 }], pay: 60, svc: 'next', ttl: 99 }; s.offers.push(o); assert.ok(sim.accept(99)); assert.ok(sim.buyEquip('dolly'));
  assert.ok(!s.offers.some(o => o.svc === 'rush'));
  while (sim.hour > 12 || sim.hour < 6) sim.tick(.25); assert.equal(sim.cantSend(n), null); assert.ok(sim.send(n)); assert.equal(sim.book(n), false);
});

test('a vehicle told at night to leave at 6am goes by itself, unless that is taken back', () => {
  for (const back of [false, true]) {
    const sim = make(3, { stage: 1, cash: 5000, time: 23.5 * HOUR }), s = sim.s; s.contracts.length = s.packages.length = 0;
    box(sim, 'S', 'strip', 1, 1); const n = sim.call('bike', ORDER()); run(sim, 6); work(sim, 40); assert.ok(sim.book(n)); assert.equal(sim.waiting(n), null); if (back) sim.book(n);
    while (sim.hour > 12 || sim.hour < 5.9) sim.tick(.25); assert.equal(s.trips.length, 0);
    while (sim.hour < 6.1) sim.tick(.25); assert.equal(s.trips.length, back ? 0 : 1);
  }
});

test('a vehicle hired at night drives in right away and is loaded, but leaves only when the delivery window is open', () => {
  const sim = make(3, { stage: 1, cash: 5000, time: DAY + 4 * HOUR }), s = sim.s; s.contracts.length = s.packages.length = 0; box(sim, 'S', 'strip', 1, 1); sim.log = [];
  const n = sim.call('bike', ORDER()); assert.ok(sim.log.some(e => e.type === 'arrive')); run(sim, 6); assert.equal(s.docks[n].state, 'ready'); work(sim, 40); assert.equal(sim.at('dock', n).length, 1); assert.ok(sim.shut && !sim.send(n));
  const old = make(3, { stage: 1, docks: [{ id: 1, kind: 'bike', state: 'arriving', t: 400, owned: false }] }); assert.ok(old.s.docks[0].t < 12); // from a save in which it would have come at 6am
});

test('a save from when days were shorter and ended at 22:00 keeps its hour and its boxes on time', () => {
  const sim = make(3, { pace: undefined, time: 1200 + 850, rules: [{ at: 18 }], packages: [{ id: 1, where: 'floor', n: 0, size: 'S', d: 'strip', svc: 'same', due: 2600, secs: 600, seq: 1 }, { id: 2, where: 'floor', n: 1, size: 'S', d: 'strip', svc: 'rush', due: 2100, secs: 100, seq: 2 }] }), [p, q] = sim.s.packages;
  assert.equal(sim.hour, 11); assert.equal(p.due, DAY * 3); assert.equal((q.due - sim.s.time) / HOUR, 1); assert.equal(sim.s.rules[0].at, 14); assert.equal(sim.s.pace, DAY);
  const t = sim.s.time; new Sim(sim.s); assert.equal(sim.s.time, t);
});

test('every drop is made before closing time, whenever the vehicle is loaded', () => {
  for (let h = 0; h < 24; h += .5) { const sim = make(7, { stage: 1, time: DAY * 2 + h * HOUR }), go = sim.departure([3 * HOUR]), at = (18 + (sim.s.time + go) / HOUR) % 24; assert.ok(at >= 6 - 1e-6 && at + 3 <= 18 + 1e-6, `${h}: ${at}`); }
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

test('nobody is sent to put a box in front of one that is still on its way there', () => {
  const s = { ...newSave(), stage: 1, racks: [true], docks: [null, null], offers: [{ svc: 'same', items: [], ttl: 1e9 }], equip: { dolly: true } }, sim = new Sim(s);
  s.packages = ['L', 'M', 'S'].map((size, i) => ({ id: i + 1, size, d: 'strip', where: 'floor', n: i, seq: i, due: 9e9, svc: 'next', job: null }));
  const [a, b] = s.packages; assert.equal(sim.claim(a, 'up', 0), null); assert.equal(sim.cant(b, 'up', 0), 'The lift is full');
  sim.move(a); assert.equal(sim.claim(b, 'up', 0), null); assert.equal(b.job.spot, 2);
});

test('a dock lends itself to a hired vehicle while its own is out, and its own waits on the street until that one has gone', () => {
  const sim = make(1, { ...STAFF, stage: 2, yard: 6, cash: 1e5 }), s = sim.s, busy = (f, secs) => { s.docks[f.bay] = null; f.busy = true; s.trips.push({ id: 7000 + f.id, kind: f.kind, owned: true, fleet: f.id, driver: null, t: 0, secs, km: 1, cost: 0, load: 0, stops: [], hold: 0 }); };
  sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; s.crew.push(hand(900, 'operator')); for (let k = 0; k < 5; k++) assert.ok(sim.buyVehicle('van')); run(sim, 6); const [f] = s.fleet, fill = k => { while (k--) box(sim, 'S', 'strip', 1.5, .6); };
  Object.assign(sim.rule(1), { on: true, call: 'best', zones: ['strip'], full: false, late: false }); fill(9); run(sim, 12); assert.ok(s.docks[1].owned); // yours is in, so nothing is hired
  sim.order(1, null); busy(f, HOUR / 2); run(sim, 12); assert.equal(s.docks[1], null); assert.ok(s.plans[1].desk); // nearly back: worth waiting for
  s.trips[0].secs = s.trips[0].t + HOUR * .75; run(sim, 12); const hired = s.docks[1]; assert.ok(hired && !hired.owned); assert.equal(s.plans[1], null); assert.equal(sim.waiter(1), null); assert.ok(sim.meant(1).length > 0);
  s.trips[0].t = s.trips[0].secs; sim.log.length = 0; run(sim, 1); assert.equal(sim.waiter(1), f); assert.equal(f.wait, 0); assert.ok(sim.log.some(e => e.type === 'park' && e.id === f.id)); assert.equal(s.docks[1], hired);
  const again = new Sim(JSON.parse(JSON.stringify(s))); again.tick(.25); assert.equal(again.s.fleet[0].wait, 0); // also after a reload
  const kept = sim.meant(1).length; fill(3); run(sim, 4); assert.equal(sim.meant(1).length, kept); // it gets nothing more
  while (s.docks[1] === hired) work(sim, 1); sim.log.length = 0; run(sim, 6); assert.equal(s.docks[1].fleet, f.id); assert.equal(f.wait, undefined); assert.equal(s.trips.filter(t => !t.owned).length, 1);
  // never more on loan than there are spaces to wait in
  s.docks[1] = null; s.trips.length = 0; s.packages.length = 0; for (const g of s.fleet) { busy(g, HOUR * 3); Object.assign(sim.rule(g.bay), { on: true, call: 'best', zones: ['strip'], full: false, late: false }); s.plans[g.bay] = null; } fill(200); run(sim, 30);
  assert.equal([1, 2, 3, 4, 5].filter(n => s.docks[n]).length, 3); for (const t of s.trips) t.t = t.secs; run(sim, 2); assert.deepEqual(s.fleet.map(g => g.wait).filter(k => k !== undefined).sort(), [0, 1, 2]); assert.equal(s.docks.filter(v => v?.owned).length, 2);
  const w = s.fleet.find(g => g.wait === 1); assert.ok(sim.sellVehicle(w.id)); assert.ok(sim.log.some(e => e.type === 'unpark' && e.id === w.id));
});
test('you can hire for any empty dock, also when your own is nearly back, and the desk only when it is not', () => {
  const sim = make(1, { ...STAFF, yard: 2, cash: 1e5 }), s = sim.s; sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; assert.ok(sim.buyVehicle('bike')); run(sim, 6); const [f] = s.fleet, n = f.bay;
  assert.equal(sim.call('van', ORDER(), n), -1); assert.equal(s.docks[n].fleet, f.id); // it's standing there
  s.docks[n] = null; f.busy = true; s.trips.push({ id: 7000, kind: 'bike', owned: true, fleet: f.id, driver: null, t: 0, secs: 20, km: 1, cost: 0, load: 0, stops: [], hold: 0 });
  const list = [box(sim, 'S', 'strip', 1.5, .6), box(sim, 'S', 'strip', 1.5, .6)]; sim.order(n, ORDER()); assert.deepEqual(sim.meant(n), list); assert.equal(sim.quote('van', ORDER(), n).load.length, 2); // what was picked for yours goes with the hired one
  assert.equal(sim.lends(n), false); assert.equal(sim.call('van', ORDER(), n), n); assert.deepEqual(sim.meant(n), list); assert.equal(s.plans[n], null);
});
test('a save from when the yard had three docks keeps its drones on the roof', () => {
  const old = { ...newSave(), stage: 2, yard: 3, pads: 2, rooms: ['workshop', null, 'office'], docks: [null, { id: 5, kind: 'van', state: 'ready', t: 0, owned: true, fleet: 8, order: null, skip: [] }, null, { id: 6, kind: 'drone', state: 'ready', t: 0, owned: true, fleet: 9, order: null, skip: [] }, null],
    fleet: [{ id: 8, kind: 'van', bay: 1, wear: 0 }, { id: 9, kind: 'drone', bay: 3, wear: 0 }], rules: [null, { on: true }, null, { on: true, what: 'rush' }], plans: [null, null, null, null, { set: true, what: 'all', zones: ['strip'], skip: [] }],
    packages: [{ id: 1, size: 'S', d: 'strip', where: 'dock', n: 3, dock: 3, seq: 1, due: 1e9 }, { id: 2, size: 'S', d: 'strip', where: 'store', n: 3, cell: 3, dock: 4, seq: 2, due: 1e9 }, { id: 3, size: 'S', d: 'strip', where: 'dock', n: 1, dock: 1, seq: 3, due: 1e9 }] };
  const { s } = new Sim(structuredClone(old)), check = s => { assert.deepEqual(s.docks.map(v => v?.kind), [undefined, 'van', undefined, undefined, undefined, undefined, 'drone', undefined]); assert.deepEqual(s.fleet.map(f => f.bay), [1, 6]); assert.deepEqual(s.packages.map(p => [p.where, p.n, p.dock]), [['dock', 6, 6], ['store', 3, 7], ['dock', 1, 1]]); assert.equal(s.rules[6].what, 'rush'); assert.ok(s.plans[7].set); };
  check(s); check(new Sim(JSON.parse(JSON.stringify(s))).s); // and only once
});
test('a box that is late becomes a priority box', () => {
  const sim = depot(), s = sim.s, p = box(sim, 'S', 'strip', 1, 1, { svc: 'std', due: s.time + 10 }), fresh = box(sim, 'S', 'strip', 1, 1, { svc: 'same', due: s.time + 900 }); assert.ok(!sim.hurried(p)); run(sim, 11); assert.ok(sim.hurried(p) && !sim.hurried(fresh));
  assert.match(sim.cant(p, 'up', 0), /Priority/); assert.equal(sim.scan('you'), p); assert.equal(p.job.to, 'bay'); sim.move(p); assert.deepEqual(sim.pool({ what: 'rush', zones: ['strip'] }, 0), [p]);
  const n = sim.call('bike', { what: 'rush', zones: ['strip'] }); run(sim, 6); assert.equal(p.dock, n); assert.equal(fresh.dock, undefined);
});
test('the desk can hire only while all your own vehicles are out', () => {
  const sim = make(1, { ...STAFF, yard: 2, cash: 5000 }), s = sim.s; sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; s.crew.push(hand(900, 'operator'), hand(901, 'driver')); assert.ok(sim.buyVehicle('bike')); run(sim, 6);
  Object.assign(sim.rule(0), { on: true, call: 'spare', zones: ['strip'] }); Object.assign(sim.rule(1), { on: true, zones: ['strip'] }); for (let k = 0; k < 9; k++) box(sim, 'S', 'strip', 1.5, .6); run(sim, 12); assert.equal(s.docks[0], null); // yours is in
  const own = s.docks[1], f = s.fleet[0]; assert.equal(sim.allOut, false); own.driver = null; assert.equal(sim.allOut, true); own.driver = 901; // nobody to drive it
  sim.order(1, ORDER('docks')); assert.equal(sim.allOut, true); sim.order(1, ORDER()); assert.equal(sim.allOut, false); sim.order(1, null); assert.equal(sim.allOut, true); // nothing here for it, or nobody told it to load
  sim.order(1, ORDER()); s.docks[1] = null; assert.equal(sim.useful(f), true); // it's on the street
  s.docks[1] = null; s.fleet[0].busy = true; run(sim, 12); assert.ok(s.docks[0] && !s.docks[0].owned);
});
test('the desk hires what delivers soonest, for a single box too, and fills your own vehicles first', () => {
  const sim = make(1, { ...STAFF, yard: 3, cash: 1e5 }), s = sim.s, f = { ...ORDER(), top: null }; sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; s.crew.push(hand(900, 'operator'));
  for (let k = 0; k < 4; k++) box(sim, 'S', 'strip', 1.5, .6, { due: s.time + 9e3 }); assert.equal(sim.advise(f, 0, 'best').kind, 'bike'); // quicker to load and to drive
  for (let k = 0; k < 40; k++) box(sim, 'S', 'strip', 1.5, .6, { due: s.time + 9e3 }); assert.equal(sim.advise(f, 0, 'best').kind, 'van'); // ten rounds by bike would take longer
  s.packages.length = 0; box(sim, 'S', 'strip', 1.5, .6, { due: s.time + 3000 }); Object.assign(sim.rule(0), { on: true, call: 'best', zones: ['strip'] }); run(sim, 6); assert.equal(s.docks[0]?.kind, 'bike'); assert.equal(sim.meant(0).length, 1);
  // with one of yours in, it gets the boxes though its dock comes later, and nothing is hired
  s.docks[0] = null; s.packages.length = 0; assert.ok(sim.buyVehicle('van')); s.crew.push(hand(901, 'driver')); s.fleet[0].driver = 901; run(sim, 6); Object.assign(sim.rule(1), { on: true, zones: ['strip'] }); for (let k = 0; k < 6; k++) box(sim, 'S', 'strip', 1.5, .6, { due: s.time + 3000 });
  run(sim, 6); assert.equal(s.docks[0], null); assert.equal(sim.meant(1).length, 6);
  // while it's out for long nothing is kept for it. Nearly back it is, but not a priority box
  sim.order(1, null); s.docks[1] = null; s.fleet[0].busy = true; s.trips.push({ id: 7000, kind: 'van', owned: true, fleet: s.fleet[0].id, driver: 901, t: 0, secs: HOUR * 3, km: 1, cost: 0, load: 0, stops: [], hold: 0 }); run(sim, 6); assert.ok(!s.plans[1]); assert.ok(s.docks[0] && sim.meant(0).length > 0);
  s.trips[0].t = HOUR * 2.5; sim.unplan(0); s.docks[0] = { ...s.docks[0], kind: 'van', state: 'arriving', t: 1e9, order: null }; const hot = box(sim, 'S', 'strip', 1.5, .6, { svc: 'rush', due: s.time + 120 }); run(sim, 6); assert.ok(s.plans[1].desk); assert.equal(sim.meant(1).length, 6); assert.equal(hot.dock, undefined);
});
test('you choose the dock a vehicle lives at, and one dock still stays free', () => {
  const sim = make(1, { ...STAFF, stage: 2, yard: 3, pads: 1, cash: 1e5 }), s = sim.s; sim.accept = () => false; s.packages.length = 0; s.boss = 'loader'; assert.ok(sim.buyVehicle('van')); assert.ok(sim.buyVehicle('bike')); run(sim, 6); const [van, bike] = s.fleet; assert.deepEqual([van.bay, bike.bay], [1, 2]);
  assert.ok(sim.moveVehicle(van.id, 0)); assert.equal(s.docks[1], null); run(sim, 6); assert.equal(s.docks[0].fleet, van.id); assert.equal(s.docks[1], null); assert.match(sim.cantBuy('van'), /another dock/); // dock 2 is the free one now
  assert.ok(sim.moveVehicle(van.id, 2)); run(sim, 6); assert.deepEqual([van.bay, bike.bay, s.docks[2].fleet, s.docks[0].fleet], [2, 0, van.id, bike.id]); // swapped
  assert.ok(sim.cantMove(van, 6) && sim.cantMove(van, 4) && sim.cantMove(van, 2)); const p = box(sim, 'S', 'strip', 1.5, .6, { where: 'dock', dock: 2, n: 2 }); assert.match(sim.cantMove(van, 1), /Unload/); assert.match(sim.cantMove(bike, 2), /Unload/); assert.ok(!sim.moveVehicle(bike.id, 2)); assert.equal(bike.bay, 0); s.packages.splice(s.packages.indexOf(p), 1);
  // out on the road, it comes back to the new one, and waits outside while a hired one is there
  s.docks[2] = null; van.busy = true; sim.order(2, ORDER()); assert.ok(sim.moveVehicle(van.id, 1)); assert.ok(!s.plans[2]); sim.call('bike', ORDER(), 1); van.busy = false; run(sim, 6); assert.equal(sim.waiter(1), van); assert.equal(van.wait, 0); s.docks[1] = null; run(sim, 6); assert.equal(s.docks[1].fleet, van.id);
  assert.deepEqual(new Sim(JSON.parse(JSON.stringify(s))).s.fleet.map(f => f.bay), [1, 0]);
});
test('each stage unlocks a faster pace, and after the fastest it goes back to normal', () => {
  const steps = stage => { const sim = make(1, { stage }), seen = []; let v = 1; do seen.push(v = sim.faster(v)); while (v > 1); return seen; };
  assert.deepEqual([0, 1, 2].map(steps), [[3, 1], [3, 5, 1], [3, 5, 10, 1]]);
});
test('a save from when the desk waited for a full load now sends what is loaded, and only the first time', () => {
  const old = { ...newSave(), stage: 1, rules: [{ on: true, what: 'all', zones: ['strip'], top: null, call: 'van', full: true, late: true, empty: false, at: null }] }; delete old.prompt;
  const s = new Sim(old).s; assert.deepEqual([s.rules[0].empty, s.rules[0].call], [true, 'van']); s.rules[0].empty = false; assert.equal(new Sim(JSON.parse(JSON.stringify(s))).s.rules[0].empty, false);
});
test('docks, pads, office floors, trolleys and androids are bought one at a time', () => {
  const sim = make(1, { cash: 0, delivered: 30 }), s = sim.s; assert.deepEqual([s.yard, s.pads, s.floors, s.droid, s.cart0], [1, 0, 0, 0, 0]); assert.equal(sim.cantPart('yard'), 'Needs the Shopfront'); assert.ok(!sim.options().some(o => o.kind === 'android'));
  s.cash = 1e5; assert.ok(sim.grow()); assert.deepEqual([s.yard, s.pads, s.floors], [1, 0, 0]); assert.deepEqual(s.crew.map(m => m.role), ['warehouse']); assert.ok(s.racks[0]); assert.equal(sim.rooms, 0); assert.ok(!sim.setRoom(0, 'server')); assert.match(sim.cantBuy('van'), /another dock/); assert.match(sim.cantTake('sales'), /office/);
  assert.ok(sim.call('van') === 0); assert.equal(sim.call('van'), -1); for (const n of [1, 2]) { assert.ok(!sim.has(n)); assert.ok(sim.buyPart('yard')); assert.equal(sim.call('bike'), n); } assert.equal(sim.cantPart('yard'), 'Needs the Depot');
  assert.ok(!sim.has(6)); assert.ok(sim.buyPart('pads')); assert.ok(sim.has(6) && !sim.has(7)); assert.ok(sim.buyPart('floors')); assert.equal(s.rooms[2], 'office'); assert.equal(sim.rooms, 6); assert.equal(sim.cantPart('floors'), 'Needs the Depot'); assert.ok(sim.buyPart('droid')); assert.ok(sim.options().some(o => o.kind === 'android'));
  assert.ok(sim.setRoom(0, 'workshop')); assert.ok(sim.buyVehicle('drone')); assert.equal(s.fleet[0].bay, 6);
  s.stage = 2; for (const n of [3, 4, 5]) { assert.ok(!sim.has(n)); assert.ok(sim.buyPart('yard')); assert.equal(sim.call('van'), n); } assert.equal(sim.cantPart('yard'), 'Built');
});
test('drones wear out, slow down and stop until they are serviced', () => {
  const sim = make(1, { stage: 1, cash: 1e5, pads: 1, rooms: ['workshop', null, 'office'], delivered: 0 }), s = sim.s; s.packages.length = 0; assert.ok(sim.buyVehicle('drone')); run(sim, 6); const f = s.fleet[0], load = () => { const p = box(sim, 'S', 'strip', 1.5, .6); sim.order(6, ORDER()); p.where = 'dock'; p.n = p.dock = 6; p.col = 0; return p; };
  const p = load(), fresh = sim.route('drone', [p], s.docks[6]).secs; f.wear = 90; assert.ok(sim.route('drone', [p], s.docks[6]).secs >= fresh); assert.equal(sim.worn, null); // not with a box aboard
  assert.ok(sim.send(6)); while (s.trips.length) sim.tick(.5); assert.ok(f.wear > 90); f.wear = 100; run(sim, 6); assert.match(sim.cantSend(6), /Nothing loaded/); const q = box(sim, 'S', 'strip', 1.5, .6, { where: 'store', cell: 0 }); sim.order(6, ORDER()); assert.equal(q.dock, undefined); // nothing is planned for a worn-out drone
  assert.equal(sim.service('you'), f); assert.equal(sim.unfit(6), 'Being serviced'); assert.equal(sim.service('someone'), null); while (!sim.mend(f, 1, 4)); assert.equal(f.wear, 0); assert.equal(f.fix, null); run(sim, 3); assert.equal(q.dock, 6); // back to work by itself
  sim.setRoom(0, null); f.wear = 80; assert.equal(sim.worn, null); assert.match(sim.cantTake('mechanic'), /workshop/);
});
test('a trolley takes three to six light boxes the same way, back row first', () => {
  const sim = make(1, { stage: 1, racks: [true] }), s = sim.s; s.packages.length = 0; for (let i = 0; i < 6; i++) box(sim, i % 2 ? 'M' : 'S', 'strip', 1, 1); box(sim, 'L', 'strip', 1, 1); s.packages.sort((a, b) => a.id - b.id);
  const p = sim.scan('a'), up = sim.more(p, 'a'); assert.equal(up.length, 6); assert.deepEqual(up.map(q => q.job.spot), [0, 1, 2, 3, 4, 5]); assert.ok(up.every(q => q.size !== 'L')); assert.equal(sim.scan('b'), null); // the lift is spoken for
  up.forEach(q => sim.move(q)); run(sim, 20); assert.ok(up.every(q => q.leg === 2)); const first = sim.shelve('b'), all = sim.more(first, 'b'); assert.equal(all.length, 6); assert.equal(new Set(all.map(q => q.cell)).size, 6); all.forEach(q => sim.move(q)); assert.equal(sim.at('store').length, 6);
  s.packages = s.packages.filter(q => q.where !== 'floor'); const n = sim.call('van', ORDER()); run(sim, 6); const g = sim.more(sim.gather('b'), 'b'); assert.equal(g.length, 6); g.forEach(q => sim.move(q)); run(sim, 20); const l = sim.more(sim.load('c'), 'c'); assert.equal(l.length, 6); assert.ok(l.every(q => q.job.to === 'dock' && q.job.n === n)); l.forEach(q => sim.move(q)); assert.equal(sim.at('dock', n).length, 6);
  sim.letGo('x'); const one = box(sim, 'S', 'strip', 1, 1); s.packages = [one]; assert.equal(sim.more(sim.scan('a'), 'a').length, 1); assert.ok(!one.job.cart);
});
test('two parcels are carried by hand, three light boxes or more go on the trolley if there is one', () => {
  const sim = make(1, { stage: 1, racks: [true] }), s = sim.s, take = (cart, ...sizes) => { s.packages.length = 0; sizes.forEach(k => box(sim, k, 'strip', 1, 1)); return sim.more(sim.scan('a'), 'a', cart).map(q => q.size).join(''); };
  assert.equal(take(true, 'S', 'S'), 'SS'); assert.equal(take(true, 'S', 'S', 'S').length, 3); assert.equal(take(false, 'S', 'S', 'S'), 'SS'); assert.equal(s.packages.filter(q => q.job).length, 2); assert.equal(s.packages.filter(q => q.cell !== undefined).length, 2);
  assert.equal(take(true, 'M', 'S'), 'M'); assert.equal(take(true, 'S', 'M'), 'S'); assert.equal(take(false, 'M', 'M', 'M'), 'M'); assert.equal(s.packages.filter(q => q.job).length, 1);
  const n = sim.call('van', ORDER()), pair = (a, b) => { s.packages.length = 0; for (const c of [a, b]) box(sim, 'S', 'strip', 1, 1, { where: 'store', n: c, cell: c, dock: n }); return sim.more(sim.gather('b'), 'b').map(q => q.n); }, high = i => CELLS[i].h > 1; run(sim, 6);
  const top = CELLS.findIndex((c, i) => high(i)); assert.deepEqual(pair(0, top), [top, 0]); assert.deepEqual(pair(top, 0), [top, 0]); assert.equal(pair(top, top + 1).length, 1); // the lower one of the pair is never up on the top shelf
});
test('someone looks for work in every job that has a place', () => {
  const sim = make(1, { stage: 1, floors: 0, crew: [] }), s = sim.s, roles = () => s.applicants.filter(m => !m.night).map(m => m.role).sort(); assert.deepEqual(roles(), ['driver', 'loader', 'sorter', 'warehouse']); const id = s.applicants.find(m => m.role === 'sorter').id;
  assert.ok(sim.hire(id)); assert.ok(!roles().includes('sorter')); s.cash = 1e5; sim.buyPart('floors'); assert.ok(roles().includes('sales') && roles().includes('manager') && roles().includes('sorter')); sim.payday(); assert.equal(new Set([...s.crew, ...s.applicants].map(m => m.name)).size, s.crew.length + s.applicants.length);
});
test('the map follows a vehicle from home past its stops and back to where it belongs, also when it has to take the long way round', () => {
  const sim = depot(), s = sim.s, n = sim.call('van', ORDER()); run(sim, 6); s.trace = 0; box(sim, 'S', 'strip', 1.5, .6, { where: 'dock', n, dock: n }); box(sim, 'S', 'stacks', -1.3, 1.5, { where: 'dock', n, dock: n }); assert.ok(sim.send(n));
  const t = s.trips[0], near = (a, b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .05, `${a.x}, ${a.y}`), [a, b] = t.stops; t.ev = null;
  near(sim.where(t), { x: 0, y: 0 }); assert.equal(sim.where(t).next, a.d); assert.equal(sim.where(t).way.length, 3);
  t.t = a.at / 2; near(sim.where(t), { x: a.x / 2, y: a.y / 2 }); const { x, y } = sim.where(t), secs = t.secs; s.event = { kind: 'ambush', trip: t.id, fee: 1, left: 9 }; sim.answer('reroute'); assert.ok(t.secs > secs); near(sim.where(t), { x, y }); assert.equal(sim.where(t).next, a.d);
  t.t = a.at; near(sim.where(t), a); assert.equal(sim.where(t).next, b.d); t.t = b.at; near(sim.where(t), b); assert.equal(sim.where(t).next, undefined); t.t = t.secs; near(sim.where(t), HIRE); t.owned = true; near(sim.where(t), { x: 0, y: 0 }); t.owned = false; // a hired one goes back to the hire place
  t.t = 0; delete t.stops; assert.deepEqual(sim.where(t).way.map(w => w.d).sort(), ['stacks', 'strip', undefined]); // a trip from an older save
});
test('on the map every place can be reached through the streets, blocks don\'t fold over and each zone hangs together', () => {
  const city = createCity(), area = l => l.reduce((n, p, i) => { const q = l[(i + 1) % l.length]; return n + p.x * q.y - q.x * p.y; }, 0) / 2, places = DISTRICTS.flatMap(d => [-.55, 0, .55].map(k => ({ x: d.x + k, y: d.y - k }))), streets = new Set(city.corners);
  assert.ok(city.blocks.every(b => area(b.edge) > 40), 'folded');
  for (const p of places) { const w = city.way({ x: 0, y: 0 }, p); assert.ok(w.length > 2 && w.slice(1, -1).every(q => streets.has(q)), 'off the street'); assert.deepEqual(w.at(-1), city.spot(p)); assert.deepEqual(city.rest(w, 0)[0], { x: w[0].x, y: w[0].y }); const end = city.rest(w, 1)[0]; assert.ok(Math.hypot(end.x - w.at(-1).x, end.y - w.at(-1).y) < .01); }
  for (const d of DISTRICTS) { const mine = city.blocks.filter(b => b.zone === d.id), seen = [mine[0]]; for (const b of seen) for (const o of mine) if (!seen.includes(o) && o.edge.some(p => b.edge.includes(p))) seen.push(o); assert.equal(seen.length, mine.length, d.id); }
});

test('floors have six units: a save from when they had three keeps each unit on its floor, and a second server room adds half', () => {
  const { wide, ...old } = newSave(), sim = new Sim({ ...old, stage: 2, floors: 2, cash: 1e5, rooms: ['server', 'lounge', 'office', 'workshop', null, 'dispatch'], docks: [null, null, null] }), s = sim.s;
  assert.deepEqual([0, 1, 2, 6, 8].map(i => s.rooms[i]), ['server', 'lounge', 'office', 'workshop', 'dispatch']); assert.equal(sim.rooms, 12);
  const again = new Sim(structuredClone(s)); assert.deepEqual(again.s.rooms, s.rooms); // only once
  assert.equal(sim.room('server'), 1); assert.ok(sim.setRoom(3, 'server')); assert.equal(sim.room('server'), 1.5); assert.ok(!sim.setRoom(4, 'server')); assert.ok(!sim.setRoom(4, 'dispatch')); assert.ok(sim.beside(3).includes(0) && !sim.beside(3).includes(6));
});

test('light boxes go on and off a belt at its open side, freight at its end, and longer belts hold more', () => {
  const sim = depot(), s = sim.s; s.packages.length = 0; for (const n of s.docks.keys()) s.docks[n] = null; sim.hold = () => false; s.cash = 1e5; s.equip.grav = true;
  const put = (size, spot, extra) => Object.assign(box(sim, size, 'strip', 1, 1, { where: 'up', n: 0 }), { leg: 2, spot, ...extra }), big = put('XL', 0), a = put('S', 5), b = put('M', 4);
  assert.equal(sim.cant(big, 'store', 0), 'Behind another box'); assert.equal(sim.cant(b, 'store', 0), 'Behind another box'); assert.ok(!sim.claim(a, 'store', 0, 1));
  a.job.cart = true; assert.ok(!sim.claim(b, 'store', 0, 1)); sim.roll('up', 2); assert.deepEqual([a.spot, b.spot, big.spot], [5, 4, 0]); // on one trolley both can go
  s.packages = s.packages.filter(p => p !== a); sim.roll('up', 2); assert.deepEqual([b.spot, big.spot], [5, 0]); // it comes over to this side, but stays in its row: someone is coming for it
  s.packages.length = 0; const load = n => Array.from({ length: n }, () => box(sim, 'S', 'strip')), fit = l => l.filter(p => !sim.claim(p, 'up', 0, 'you')).length;
  assert.equal(fit(load(16)), 10); assert.ok(sim.buyPart('belt')); s.packages.length = 0; assert.equal(fit(load(16)), 12); assert.equal(sim.rows, 4);
  s.stage = 2; s.racks[1] = true; for (let i = 0; i < 3; i++) assert.ok(sim.buyPart('belt')); assert.equal(sim.rows, 7); assert.ok(!sim.buyPart('belt')); s.packages.length = 0; assert.equal(fit(load(20)), 18);
  const l = s.packages.filter(p => p.job).slice(0, 4), [c, d, e, f] = l; for (const p of s.packages) if (!l.includes(p)) p.job = null; assert.ok(sim.seat(l)); assert.deepEqual(l.map(p => p.job.spot), [0, 1, 2, 3]); // the far place of a row first
  sim.move(d); assert.deepEqual([d.spot, c.job.spot], [0, 1]); sim.roll('up', 0); sim.move(f); sim.roll('up', 0); assert.deepEqual([f.spot, e.job.spot], [2, 3]); sim.move(e); sim.move(c); assert.deepEqual([c.spot, e.spot], [1, 3]); // whoever comes first gets it
});

test('a load lands in one drop area, the emptier one, and only spills over when it has to', () => {
  const sim = make(3, { stage: 2 }), s = sim.s, drop = n => { const id = s.nextId++; s.offers.push({ id, client: 'x', items: Array.from({ length: n }, () => ({ size: 'S', d: 'strip', x: 1, y: 1, kg: 2, pay: 60 })), pay: 60, svc: 'next', ttl: 99 }); assert.ok(sim.accept(id)); return s.packages.filter(p => p.contract === id).map(p => area(p.n)); };
  s.packages.length = 0; assert.deepEqual(drop(3), [0, 0, 0]); assert.deepEqual(drop(4), [1, 1, 1, 1]);
  const l = drop(8); assert.equal(new Set(l.slice(0, 5)).size, 1); assert.equal(new Set(s.packages.map(p => p.n)).size, 15);
});
test('a box that can no longer be on time says why, once for each contract', () => {
  const fresh = (over = {}) => { const sim = depot({ rooms: [null, null, 'office'], yard: 2, ...over }), s = sim.s; s.weatherIn = 1e9; at(sim, 10); s.contracts.push({ id: 7, client: 'Acme', left: 1, due: 0, clean: true }); return { sim, s, one: (hours, d = 'strip', over) => box(sim, 'S', d, 1, 1, { contract: 7, due: s.time + hours * HOUR, ...over }) }; };
  { const { sim, s, one } = fresh(), p = one(5); sim.foresee(); assert.equal(p.risk, undefined); p.due = s.time + .3 * HOUR; sim.log.length = 0; sim.foresee(); sim.foresee(); assert.match(p.risk, /No vehicle was ordered/); assert.deepEqual(sim.log.filter(e => e.type === 'risk').map(e => [e.client, e.n, e.why]), [['Acme', 1, p.risk]]);
    s.boss = 'sales'; s.floors = 1; sim.foresee(); assert.match(p.risk, /Nobody to load/); s.boss = 'auto'; for (const n of [0, 1]) sim.call('bike', ORDER('docks'), n); for (const v of s.docks) if (v) v.kind = 'bike'; for (let i = 0; i < 8; i++) box(sim, 'S', 'docks', 1, 1, { where: 'dock', n: i % 2, dock: i % 2 }); sim.foresee(); assert.match(p.risk, /Every dock is taken/);
    p.due = s.time + 5 * HOUR; sim.foresee(); assert.equal(p.risk, undefined); p.due = s.time - 1; sim.foresee(); assert.ok(p.risk); } // back on time, and then late after all
  { const { sim, one } = fresh(); at(sim, 17.5); const p = one(2); sim.foresee(); assert.match(p.risk, /between 18:00 and 06:00/); }
  { const { sim, s, one } = fresh(), n = sim.call('van', ORDER('strip', 'docks'), 0); s.docks[n].state = 'ready'; const a = one(9, 'docks'), b = one(9); for (const p of [a, b]) Object.assign(p, { where: 'dock', n, dock: n }); const { stops } = sim.route('van', sim.drops(n), s.docks[n]), last = sim.drops(n)[1];
    last.due = s.time + (stops[0] + stops[1]) / 2; sim.foresee(); assert.match(last.risk, /Other stops come first for the van/); last.due = s.time + .1 * HOUR; sim.foresee(); assert.match(last.risk, /sent in time/);
    last.due = s.time + 9 * HOUR; assert.ok(sim.send(n)); sim.foresee(); assert.equal(last.risk, undefined); s.event = { kind: 'scan', trip: s.trips[0].id, fee: 1, left: 9 }; last.due = s.time + last.eta + 1; sim.foresee(); assert.equal(last.risk, undefined); sim.answer('reroute'); sim.foresee(); assert.match(last.risk, /long way/); }
  { const { sim, s, one } = fresh({ cash: 1e5 }); assert.ok(sim.buyVehicle('van')); run(sim, 6); const n = s.fleet[0].bay, p = one(.1); Object.assign(p, { where: 'dock', n, dock: n }); s.docks[n].driver = null; assert.match(sim.risk(p), /Nobody to drive your hover-van/); }
});

// The whole game as numbers: no DOM, no three.js. main.js draws it, ui.js talks to it, sim.test.js plays it.
import { SOCKETS, CONSOLES } from './layout.js';

export const TIERS = [
  { name: 'Standard', pad: 'Amber', color: '#ff9a1f', pay: 90, due: 170 },
  { name: 'Fragile', pad: 'Teal', color: '#19e0c8', pay: 150, due: 165 },
  { name: 'Priority', pad: 'Magenta', color: '#ff3fc0', pay: 190, due: 135 },
  { name: 'Hazmat', pad: 'Cobalt', color: '#4d7dff', pay: 230, due: 175 },
];
export const SECTORS = [
  { code: 'S7', name: 'Sky-Spires', length: 520 },
  { code: 'S3', name: 'Solar Terraces', length: 560 },
  { code: 'S5', name: 'Transit Ring', length: 540 },
];
// wind: how hard gusts push it. Only the drone lifts containers.
export const FLEET = {
  van: { name: 'Hover-Van', slots: 6, kg: 800, speed: 27, wind: 0.5 },
  car: { name: 'Courier Car', slots: 2, kg: 200, speed: 46, wind: 0.8 },
  drone: { name: 'Heavy Drone', slots: 2, kg: 3000, speed: 22, wind: 1.3 },
};
export const LANES = ['Low', 'Mid', 'High'];

export const SHIFTS = [
  { name: 'First Light', sectors: [0], tiers: [0, 1], secs: 200, every: 24, quota: 350, events: [], box: 0, quirk: 'Sky-Spires opens its docks. Learn the floor.' },
  { name: 'Penthouse Rush', sectors: [0], tiers: [0, 1, 2], secs: 220, every: 23, quota: 450, events: ['rush', 'flash'], box: 0, vip: 0.35, due: 0.85, quirk: 'Spire clients pay VIP rates and hate waiting.' },
  { name: 'Harvest Lift', sectors: [0, 1], tiers: [0, 1, 2], secs: 230, every: 22, quota: 550, events: ['wind', 'flash'], box: 0.25, bias: 1, quirk: 'Solar Terraces ships soft fruit and heavy planters. Crosswinds.' },
  { name: 'Heat Haze', sectors: [0, 1], tiers: [0, 1, 2, 3], secs: 240, every: 21, quota: 600, events: ['wind', 'nofly', 'flash'], box: 0.3, drain: 1.8, quirk: 'Hot air. Drone batteries drain almost twice as fast.' },
  { name: 'Interchange', sectors: [0, 1, 2], tiers: [0, 1, 2, 3], secs: 250, every: 20, quota: 650, events: ['rush', 'rush', 'nofly', 'flash'], box: 0.22, bulk: true, quirk: 'Transit Ring orders in bulk, and its lanes jam at rush hour.' },
  { name: 'Overbooked', sectors: [0, 1, 2], tiers: [0, 1, 2, 3], secs: 260, every: 18, quota: 700, events: ['rush', 'wind', 'nofly', 'flash', 'convoy'], box: 0.25, vip: 0.2, due: 0.9, quirk: 'Every client at once, and a VIP convoy closing lanes.' },
];
export const BLITZ = { name: 'Corporate Blitz', sectors: [0, 1, 2], tiers: [0, 1, 2, 3], secs: 180, every: 14, quota: 1500, events: ['rush', 'flash', 'wind'], box: 0.2, payX: 2, jam: 10, stake: 400, quirk: 'Double pay. A misrouted crate jams the pad for ten seconds.' };
export const SANDBOX = { name: 'Sandbox', sectors: [0, 1, 2], tiers: [0, 1, 2, 3], secs: Infinity, every: 18, quota: 0, events: ['rush', 'wind', 'nofly', 'flash'], box: 0.25, quirk: 'No clock, no failing. Tune the floor for zero delay.' };

export const UPGRADES = {
  van: { name: 'Hover-Van', info: 'One more van in the hangar', cost: [700, 1300] },
  car: { name: 'Courier Car', info: 'One more car in the hangar', cost: [600, 1100] },
  drone: { name: 'Heavy Drone', info: 'One more drone in the hangar', cost: [900, 1600] },
  pad: { name: 'Cantilevered pad', info: 'Adds a second Amber pad, then a second Teal', cost: [1000, 1500] },
  crane: { name: 'Faster lines', info: 'Crane and arm move 30% faster', cost: [500, 900, 1500] },
  sorter: { name: 'Auto-sorter', info: 'The arm routes crates by itself', cost: [1200, 2000] },
  battery: { name: 'Drone cells', info: 'Drones drain 25% slower', cost: [400, 800] },
  boots: { name: 'Mag-boots', info: 'Run 12% faster', cost: [350, 700] },
  rack: { name: 'Buffer rack', info: 'A pad with a rack stages 4 more crates', cost: [300, 600, 900] },
};

export const newSave = () => ({
  cash: 0, shift: 0, best: {}, up: Object.fromEntries(Object.keys(UPGRADES).map(k => [k, 0])),
  // pads: socket -> tier. racks: sockets with a buffer rack. express: the socket the crane reaches in half the time.
  layout: { pads: { A: 0, B: 1, C: 2, D: 3 }, racks: [], express: 'A' },
});

export function buy(save, key) {
  const cost = UPGRADES[key].cost[save.up[key]];
  if (cost === undefined || save.cash < cost) return false;
  save.cash -= cost;
  save.up[key]++;
  if (key === 'pad') save.layout.pads[Object.keys(SOCKETS).find(s => !(s in save.layout.pads))] = save.up.pad - 1;
  if (key === 'rack') save.layout.racks.push(Object.keys(SOCKETS).find(s => s in save.layout.pads && !save.layout.racks.includes(s)));
  return true;
}

/** Swap whatever stands on two sockets, racks included. */
export function swapSockets(layout, a, b) {
  const p = layout.pads, pa = p[a], pb = p[b];
  delete p[a]; delete p[b];
  if (pb !== undefined) p[a] = pb;
  if (pa !== undefined) p[b] = pa;
  layout.racks = layout.racks.map(s => (s === a ? b : s === b ? a : s));
  if (!(layout.express in p)) layout.express = layout.express === a ? b : a;
}

export const gradeOf = sla => (sla >= 0.95 ? 'S' : sla >= 0.85 ? 'A' : sla >= 0.7 ? 'B' : sla >= 0.5 ? 'C' : 'D');

export class Sim {
  constructor(shift, save, { rnd = Math.random, emit = () => {} } = {}) {
    Object.assign(this, { shift, up: save.up, rnd, emit, t: 0, earned: 0, rep: 4, combo: 0, bestCombo: 0, over: null, nextId: 1 });
    this.orders = [];
    this.held = null;
    this.stations = { arm: { queue: [], move: null, auto: 0 }, crane: { queue: [], move: null } };
    this.pads = Object.entries(save.layout.pads).map(([socket, tier]) => ({
      socket, tier, crates: [], vehicle: null, jam: 0, load: 0,
      max: save.layout.racks.includes(socket) ? 10 : 6, express: save.layout.express === socket,
    }));
    this.fleet = [];
    for (const [type, n] of [['van', 2], ['car', 2], ['drone', 1]])
      for (let i = 0; i < n + save.up[type]; i++) this.fleet.push({ id: this.nextId++, type, state: 'hangar', battery: 1, cargo: [], p: 0, lane: 1, hp: 100 });
    this.lanes = SECTORS.map(() => LANES.map(() => ({ base: 0.15 + 0.2 * rnd(), c: 0.2, spike: 0, closed: 0, why: '' })));
    this.wind = { x: 0, z: 0, power: 0, left: 0 };
    this.stats = { onTime: 0, late: 0, lost: 0, delivered: 0, misroutes: 0, fines: 0, delay: 0 };
    this.spawnIn = 2;
    this.eventIn = 22;
  }

  get sla() { const s = this.stats, n = s.onTime + s.late + s.lost; return n ? s.onTime / n : 1; }
  get multiplier() { return 1 + Math.min(this.combo, 10) * 0.1; }
  get lineSpeed() { return 1 + this.up.crane * 0.3; }
  pick_(a) { return a[Math.floor(this.rnd() * a.length)]; }
  rate(d) { this.rep = Math.min(5, this.rep + d); }
  fine(n, why) { this.earned -= n; this.stats.fines += n; this.emit('fine', { n, why }); }

  // ---------------------------------------------------------------- orders
  spawn(flash = false) {
    const s = this.shift, box = !flash && this.rnd() < s.box;
    const q = this.stations[box ? 'crane' : 'arm'].queue;
    const bulk = !box && !flash && this.rnd() < (s.bulk ? 0.55 : 0.3);
    const n = box ? 1 : bulk ? 3 + Math.floor(this.rnd() * 2) : 1 + Math.floor(this.rnd() * 2);
    if (q.length + n > (box ? 3 : 12)) return false;
    const tier = flash ? 2 : s.bias !== undefined && this.rnd() < 0.3 ? s.bias : this.pick_(s.tiers);
    const T = TIERS[tier], vip = !flash && this.rnd() < (s.vip || 0);
    const due = T.due * (s.due || 1) * (flash ? 0.7 : 1) + (bulk ? 15 : 0) + (box ? 15 : 0);
    const o = {
      id: this.nextId++, tier, sector: this.pick_(s.sectors), n, box, vip, flash, left: due, due, done: 0,
      pay: Math.round(T.pay * (box ? 2.4 : 0.55 + 0.45 * n) * (flash ? 2.5 : 1) * (vip ? 1.6 : 1) * (s.payX || 1)),
    };
    this.orders.push(o);
    for (let i = 0; i < n; i++) q.push({ id: this.nextId++, order: o, tier, box, kg: box ? 900 + Math.round(this.rnd() * 6) * 100 : 40 + Math.round(this.rnd() * 6) * 10, hp: 100 });
    this.emit('order', o);
    return true;
  }

  dropOrder(o) {
    const keep = c => c.order !== o;
    for (const s of Object.values(this.stations)) { s.queue = s.queue.filter(keep); if (s.move && !keep(s.move.crate)) s.move = null; }
    for (const p of this.pads) p.crates = p.crates.filter(keep);
    for (const v of this.fleet) if (v.state === 'docked') v.cargo = v.cargo.filter(keep);
    if (this.held && !keep(this.held)) this.held = null;
    this.orders.splice(this.orders.indexOf(o), 1);
  }

  // ---------------------------------------------------------------- floor work
  take(crate) {
    if (this.held || crate.box) return false;
    const q = this.stations.arm.queue, i = q.indexOf(crate);
    if (i < 0) return false;
    this.held = q.splice(i, 1)[0];
    this.emit('take', crate);
    return true;
  }

  /** Put a crate on a pad. A wrong colour goes back to its line with a fine. */
  place(crate, pad) {
    if (crate.tier !== pad.tier) {
      this.stats.misroutes++;
      this.combo = 0;
      if (this.shift.jam) pad.jam = this.shift.jam;
      this.stations[crate.box ? 'crane' : 'arm'].queue.push(crate);
      this.fine(20, 'Misroute');
      this.emit('misroute', pad);
      return false;
    }
    pad.crates.push(crate);
    this.emit('place', { crate, pad });
    return true;
  }

  room(pad) { return pad.jam <= 0 && pad.crates.length < pad.max; }

  drop(pad) {
    if (!this.held || !this.room(pad)) return false;
    const c = this.held;
    this.held = null;
    return this.place(c, pad);
  }

  /** Fragile crates suffer when you run with them. */
  jostle(dt) {
    if (this.held?.tier === 1) this.held.hp = Math.max(20, this.held.hp - 9 * dt);
  }

  route(key, pad) {
    const s = this.stations[key];
    if (s.move || !s.queue.length || !this.room(pad)) return false;
    const base = key === 'crane' ? (pad.express ? 3.5 : 7) : 2.6;
    s.move = { crate: s.queue.shift(), pad, t: 0, secs: base / this.lineSpeed };
    this.emit('route', { key, pad });
    return true;
  }

  // ---------------------------------------------------------------- fleet
  free(type) { return this.fleet.filter(v => v.type === type && v.state === 'hangar').length; }

  call(pad, type) {
    const old = pad.vehicle;
    if (pad.jam > 0 || (old && (old.type === type || old.state !== 'docked' || old.cargo.length))) return false;
    const v = this.fleet.find(v => v.type === type && v.state === 'hangar');
    if (!v) return false;
    if (old) Object.assign(old, { state: 'hangar', pad: null });
    Object.assign(v, { state: 'arriving', wait: 2.6, pad, p: 0, hp: 100, cargo: [], sector: null });
    pad.vehicle = v;
    this.emit('call', v);
    return true;
  }

  fits(v, c) {
    const F = FLEET[v.type];
    return (!c.box || v.type === 'drone') && (v.sector == null || v.sector === c.order.sector) && v.cargo.length < F.slots && v.cargo.reduce((k, c) => k + c.kg, c.kg) <= F.kg;
  }

  dispatch(pad, lane) {
    const v = pad.vehicle;
    if (!v || v.state !== 'docked' || !v.cargo.length) return false;
    Object.assign(v, { state: 'flying', lane, p: 0, boost: 1, piloted: false, stall: 0, fined: false });
    pad.vehicle = null;
    this.emit('launch', v);
    return true;
  }

  hit(v, dmg, why = 'Collision') {
    const haz = v.cargo.some(c => c.tier === 3) ? 2 : 1;
    v.hp = Math.max(0, v.hp - dmg);
    for (const c of v.cargo) c.hp = Math.max(0, c.hp - dmg * (c.tier === 1 ? 1.8 : 1));
    if (haz > 1) this.fine(30, 'Hazmat shaken');
    this.emit('hit', { v, why });
  }

  fly(v, dt) {
    const F = FLEET[v.type], L = SECTORS[v.sector].length, lane = this.lanes[v.sector][v.lane];
    if (v.stall > 0) { v.stall -= dt; return; }
    let k = v.piloted ? v.boost : 1 - 0.55 * lane.c;
    k *= 1 - 0.18 * this.wind.power * F.wind;
    if (v.type === 'drone') {
      v.battery = Math.max(0, v.battery - dt * 0.026 * (this.shift.drain || 1) * (1 - 0.25 * this.up.battery) * (v.piloted ? v.boost : 1));
      if (!v.battery) k *= 0.4;
    }
    v.p += (k * F.speed * dt) / L;
    if (!v.piloted && lane.c > 0.72 && this.rnd() < 0.07 * dt * 2) { v.stall = 2.5; this.hit(v, 10, 'Stalled in traffic'); }
    if (lane.closed > 0 && v.p > 0.45 && v.p < 0.55 && !v.fined) { v.fined = true; this.fine(120, `Airspace breach: ${lane.why}`); this.rate(-0.15); }
    if (v.p >= 1) this.deliver(v);
  }

  deliver(v) {
    let pay = 0, late = false, hurt = false;
    for (const c of v.cargo) {
      const o = c.order, on = o.left > 0;
      late ||= !on;
      hurt ||= c.hp < 50;
      pay += (o.pay / o.n) * (0.3 + 0.7 * c.hp / 100) * (on ? 1 : 0.4);
      this.stats.delivered++;
      if (++o.done === o.n) {
        this.stats[on ? 'onTime' : 'late']++;
        this.stats.delay += Math.max(0, -o.left);
        this.rate(on ? (o.vip || o.flash ? 0.25 : 0.12) : -0.1);
        this.orders.splice(this.orders.indexOf(o), 1);
      }
    }
    if (hurt) this.rate(-0.12);
    if (late || hurt) this.combo = 0;
    else this.bestCombo = Math.max(this.bestCombo, ++this.combo);
    pay = Math.round(pay * this.multiplier);
    this.earned += pay;
    this.emit('paid', { v, pay, late, hurt, combo: this.combo });
    Object.assign(v, { state: 'returning', wait: 5, cargo: [], piloted: false });
  }

  // ---------------------------------------------------------------- city pressure
  event(kind = this.pick_(this.shift.events)) {
    const s = this.pick_(this.shift.sectors), l = Math.floor(this.rnd() * 3), lane = this.lanes[s][l], at = `${SECTORS[s].code} ${LANES[l]}`;
    if (kind === 'flash') return this.spawn(true);
    if (kind === 'wind') {
      const a = this.rnd() * Math.PI * 2;
      this.wind = { x: Math.cos(a), z: Math.sin(a), power: 0.6 + 0.4 * this.rnd(), left: 14 };
      this.emit('event', { kind, text: 'Crosswind. Drones slow, cars drift.' });
    } else if (kind === 'rush') {
      lane.spike = 18;
      this.emit('event', { kind, text: `Rush hour in ${at} lane` });
    } else {
      if (this.lanes[s].some(x => x.closed > 0)) return false; // always leave two lanes open
      lane.closed = kind === 'convoy' ? 16 : 24;
      lane.why = kind === 'convoy' ? 'VIP convoy' : 'no-fly zone';
      this.emit('event', { kind, text: `${lane.why === 'VIP convoy' ? 'VIP convoy closes' : 'No-fly zone over'} ${at} lane` });
    }
    return true;
  }

  step(dt) {
    if (this.over) return;
    this.t += dt;
    const s = this.shift, left = s.secs - this.t;
    if ((this.spawnIn -= dt) <= 0) {
      const ramp = 1 - 0.3 * Math.min(1, this.t / (Number.isFinite(s.secs) ? s.secs : 300));
      this.spawnIn = left < 35 || !this.spawn() ? 3 : s.every * ramp * (0.8 + 0.4 * this.rnd());
    }
    if (s.events.length && (this.eventIn -= dt) <= 0) { this.eventIn = 13 + 9 * this.rnd(); if (left > 30) this.event(); }

    for (const row of this.lanes) for (const l of row) {
      l.spike = Math.max(0, l.spike - dt);
      l.closed = Math.max(0, l.closed - dt);
      l.c += ((l.spike ? 0.95 : l.base + 0.12 * Math.sin(this.t * 0.2 + l.base * 40)) - l.c) * Math.min(1, dt * 0.6);
    }
    if ((this.wind.left -= dt) <= 0) this.wind.power = Math.max(0, this.wind.power - dt * 0.5);

    for (const o of [...this.orders]) {
      o.left -= dt;
      const flying = this.fleet.some(v => v.state === 'flying' && v.cargo.some(c => c.order === o));
      if (o.left < -40 && !flying) {
        this.stats.lost++;
        this.combo = 0;
        this.rate(-0.25);
        this.fine(30, 'Order lost');
        this.dropOrder(o);
      }
    }

    const arm = this.stations.arm;
    if (this.up.sorter && !arm.move && arm.queue.length && (arm.auto -= dt) <= 0) {
      arm.auto = this.up.sorter > 1 ? 1.5 : 4;
      const pad = this.pads.filter(p => p.tier === arm.queue[0].tier && this.room(p)).sort((a, b) => a.crates.length - b.crates.length)[0];
      if (pad) this.route('arm', pad);
    }
    for (const st of Object.values(this.stations)) if (st.move && (st.move.t += dt / st.move.secs) >= 1) {
      const { crate, pad } = st.move;
      st.move = null;
      this.place(crate, pad);
    }

    for (const p of this.pads) {
      p.jam = Math.max(0, p.jam - dt);
      const v = p.vehicle;
      if (v?.state !== 'docked' || (p.load -= dt) > 0) continue;
      const i = p.crates.findIndex(c => this.fits(v, c));
      if (i < 0) continue;
      p.load = 0.45;
      const c = p.crates.splice(i, 1)[0];
      v.cargo.push(c);
      v.sector = c.order.sector;
      this.emit('load', { v, c, pad: p });
    }

    for (const v of this.fleet) {
      if (v.state === 'flying') this.fly(v, dt);
      else if (v.state === 'arriving' && (v.wait -= dt) <= 0) { v.state = 'docked'; this.emit('dock', v); }
      else if (v.state === 'returning' && (v.wait -= dt) <= 0) v.state = v.type === 'drone' && v.battery < 0.5 ? 'charging' : 'hangar';
      else if (v.state === 'hangar') v.battery = Math.min(1, v.battery + dt * 0.03);
      else if (v.state === 'charging' && (v.battery = Math.min(1, v.battery + dt * 0.07)) >= 1) v.state = 'hangar';
    }

    if (this.rep <= 0 && Number.isFinite(s.secs)) this.finish('fired');
    else if (left <= 0) this.finish('time');
  }

  finish(why) {
    if (this.over) return;
    const sla = this.sla, won = why !== 'fired' && this.earned >= this.shift.quota;
    this.over = { why, won, sla, grade: won ? gradeOf(sla) : 'F', earned: this.earned, stats: this.stats, bestCombo: this.bestCombo };
    this.emit('over', this.over);
  }
}

/**
 * One sensible move by a computer dispatcher; returns where it had to stand, or null. Runs the depot behind the title screen, and the tests.
 * Given a position it does the nearest job first, as a person on foot would.
 */
export function autoplay(sim, from) {
  const jobs = [];
  for (const p of sim.pads) {
    const v = p.vehicle, at = SOCKETS[p.socket];
    if (v?.state === 'docked' && v.cargo.length && !p.crates.some(c => sim.fits(v, c)) && (v.cargo.length >= 2 || v.cargo[0].box || v.cargo[0].order.n === 1 || v.cargo[0].order.left < 45)) {
      const lanes = sim.lanes[v.sector], open = [0, 1, 2].filter(i => !lanes[i].closed).sort((a, b) => lanes[a].c - lanes[b].c);
      jobs.push([at, () => sim.dispatch(p, open[0])]);
    } else if (p.crates.length && (!v || (v.state === 'docked' && !v.cargo.length))) {
      const want = p.crates[0].box ? ['drone'] : p.crates.length > 2 ? ['van', 'car'] : ['car', 'van'];
      jobs.push([at, () => want.some(t => sim.call(p, t))]);
    }
  }
  for (const k of ['arm', 'crane']) {
    const c = sim.stations[k].queue[0];
    if (c) jobs.push([CONSOLES[k], () => sim.pads.some(p => p.tier === c.tier && sim.route(k, p))]);
  }
  const far = at => Math.hypot(at.x - from.x, at.z - from.z);
  if (from) jobs.sort((a, b) => far(a[0]) - far(b[0]));
  return jobs.find(([, run]) => run())?.[0] || null;
}

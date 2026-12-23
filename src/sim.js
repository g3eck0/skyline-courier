// Night Shift rules. No graphics here: the 3D layer moves the people and calls move() when a box is actually put down.
export const SHIFT = 300;      // seconds in a shift, and between paydays
export const MIN = 2;          // game minutes per second
export const LANE_LEN = 4.4;   // metres of conveyor

// dims are width, height, depth in metres. need = equipment that must be owned before such a contract can be taken
export const SIZES = {
  S: { name: 'Parcel', vol: 1, dims: [.34, .26, .28], kg: [1, 5], pay: 25 },
  M: { name: 'Carton', vol: 2, dims: [.5, .36, .4], kg: [5, 14], pay: 42 },
  L: { name: 'Crate', vol: 4, dims: [.72, .62, .62], kg: [35, 70], pay: 102, need: 'dolly' },
  XL: { name: 'Freight', vol: 8, dims: [1.0, .85, .9], kg: [140, 280], pay: 245, need: 'grav' },
};
const RANK = ['S', 'M', 'L', 'XL'];
export const EQUIP = {
  dolly: { name: 'Grav-clamp', cost: 160, text: 'Grips and floats crates up to 70 kg. Opens crate contracts.' },
  grav: { name: 'Freight rig', cost: 1100, text: 'A bigger clamp for freight up to 280 kg. Opens freight contracts.' },
};
// x, y in km from the garage. slow: time multiplier per vehicle
export const DISTRICTS = [
  { id: 'strip', name: 'Neon Strip', tag: 'NS', x: 1.5, y: .6, stage: 0, pay: 1, slow: { van: 1.35 }, text: 'Close by. Vans crawl through the crowds.', color: '#f0592b' },
  { id: 'stacks', name: 'Kowloon Stacks', tag: 'KS', x: -1.3, y: 1.5, stage: 0, pay: 1.05, slow: { van: 1.5, android: .8 }, text: 'Stairwells and alleys. Good for bikes and androids.', color: '#2fb3a6' },
  { id: 'docks', name: 'Drydocks', tag: 'DD', x: 2.7, y: -1.9, stage: 0, pay: 1.1, scan: 2, text: 'Customs scanners. Risky for hot cargo.', color: '#f2b233' },
  { id: 'rust', name: 'Rustyards', tag: 'RY', x: -3.1, y: -1.5, stage: 1, pay: 1.3, ambush: 3, text: 'Good pay, bad neighbours. Ambushes.', color: '#b5303a' },
  { id: 'crown', name: 'Arcology Crown', tag: 'AC', x: .8, y: 3.9, stage: 2, pay: 1.7, slow: { drone: .75 }, text: 'Rich and far away. Air traffic gets priority.', color: '#8f6bb8' },
];
// fee, km and min are hire prices. own is the running cost per km once it's yours
export const CARRIERS = {
  bike: { name: 'Bike courier', own: 'Hoverbike', cap: 4, max: 'M', speed: .16, fee: 9, km: 2.1, min: .1, run: .5, price: 520, stage: 1, driver: true, text: 'Cheap and quick. Four small parcels.' },
  van: { name: 'Van courier', own: 'Hover-van', cap: 16, max: 'XL', speed: .125, fee: 26, km: 3.3, min: .16, run: 1.1, price: 2100, stage: 1, driver: true, text: 'Carries anything, but only pays off when full.' },
  drone: { name: 'Drone', own: 'Cargo drone', cap: 2, max: 'M', speed: .3, fee: 12, km: 1.3, min: .1, run: .35, price: 1300, stage: 2, power: 1, air: true, text: 'Flies straight and fast. Grounded in storms.' },
  android: { name: 'Android', own: 'Porter android', cap: 8, max: 'L', speed: .085, fee: 15, km: 1.2, min: .09, run: .3, price: 1700, stage: 2, power: 1, text: 'Slow, strong and cheap. Slow means smaller tips.' },
};
export const STAGES = [
  { name: 'Garage', lanes: 2, docks: 1, slots: 8, cost: 0, need: 0, text: 'One room, one dock, one of you.' },
  { name: 'Shopfront', lanes: 3, docks: 2, slots: 12, cost: 900, need: 20, power: 4, rooms: 3, text: 'A floor of rooms, a second dock, staff and your own vehicles.' },
  { name: 'Depot', lanes: 4, docks: 3, slots: 16, cost: 5000, need: 90, power: 6, rooms: 6, text: 'Another floor, a third dock, drones and androids.' },
];
// hot rooms cripple a server or lounge next door, unless a cooler touches the hot room or its victim
export const ROOMS = {
  generator: { name: 'Generator', cost: 500, power: 8, hot: true, text: '+8 power. Runs hot: halves a server or lounge next door.' },
  cooler: { name: 'Coolant plant', cost: 350, power: -1, text: 'Cancels heat for the rooms on either side, above and below.' },
  server: { name: 'Server room', cost: 900, power: -3, frail: true, text: 'Route software. Trips are driven 20% shorter.' },
  lounge: { name: 'Crew lounge', cost: 450, power: -1, frail: true, text: 'Staff ask for 15% less pay and cheer up faster.' },
  workshop: { name: 'Workshop', cost: 800, power: -2, text: 'Your own vehicles run 30% cheaper and 10% faster.' },
  dispatch: { name: 'Dispatch desk', cost: 1500, power: -2, text: 'Calls vehicles and sends full lanes by itself. Better beside a server.' },
};
export const UPGRADES = {
  grip: { name: 'Grip gloves', cost: 60, max: 6, text: 'Pick up and put down 12% faster.' },
  boots: { name: 'Mag boots', cost: 70, max: 6, text: 'Walk 10% faster.' },
  haggle: { name: 'Haggling', cost: 120, max: 10, text: 'Contracts pay 6% more.' },
  broker: { name: 'Data broker', cost: 200, max: 3, text: 'One more contract on the board.' },
  clean: { name: 'Clean plates', cost: 260, max: 4, text: 'Police trace fades 40% faster.' },
};
export const TRAITS = {
  steady: { name: 'Steady', text: 'Keeps a cool head. Fewer incidents.', risk: .5 },
  fast: { name: 'Lead foot', text: 'Drives 15% faster, draws more attention.', speed: 1.15, risk: 1.4 },
  loyal: { name: 'Loyal', text: 'Slow to complain about pay.', mood: .45 },
  hungry: { name: 'Ambitious', text: 'Learns twice as fast, and wants paying for it.', xp: 2, ask: 1.15 },
  local: { name: 'Street kid', text: 'Knows shortcuts. Trips 8% shorter.', km: .92 },
};
// Each pays out once. at(s) is checked against the save, so nothing earned is ever missed
export const AWARDS = {
  first: { name: 'First drop', text: 'Deliver your first box.', cash: 10, at: s => s.delivered >= 1 },
  early: { name: 'Early bird', text: 'Earn tips on 25 boxes.', cash: 50, at: s => s.stats.early >= 25 },
  hot: { name: 'Still warm', text: 'Deliver a box with its whole tip intact.', cash: 40, at: s => s.stats.hot >= 1 },
  roll: { name: 'On a roll', text: 'Finish 5 contracts in a row on time.', cash: 60, at: s => s.stats.streak >= 5 },
  route: { name: 'Clean line', text: 'Send 4 or more boxes in the best possible order.', cash: 60, at: s => s.stats.neat >= 1 },
  packed: { name: 'Packed tight', text: 'Send a van with no space left.', cash: 80, at: s => s.stats.full >= 1 },
  tips: { name: 'Keep the change', text: 'Earn $500 in tips.', cash: 100, at: s => s.stats.tips >= 500 },
  storm: { name: 'Rain or shine', text: 'Deliver 20 boxes in a storm.', cash: 100, at: s => s.stats.wet >= 20 },
  hundred: { name: 'Regular round', text: 'Deliver 100 boxes.', cash: 150, at: s => s.delivered >= 100 },
  heavy: { name: 'Heavy lifter', text: 'Deliver 10 pieces of freight.', cash: 200, at: s => s.stats.heavy >= 10 },
  unstoppable: { name: 'Unstoppable', text: 'Finish 20 contracts in a row on time.', cash: 250, at: s => s.stats.streak >= 20 },
  crew: { name: 'Happy ship', text: 'Have 4 staff, all in high spirits.', cash: 250, at: s => s.crew.length >= 4 && s.crew.every(m => m.mood >= 90) },
  fivehundred: { name: 'City runs on you', text: 'Deliver 500 boxes.', cash: 500, at: s => s.delivered >= 500 },
  legend: { name: 'Night legend', text: 'Finish 50 contracts in a row on time.', cash: 1000, at: s => s.stats.streak >= 50 },
};
const NAMES = ['Juno Vale', 'Kaz Oduya', 'Mika Renn', 'Dex Halloran', 'Suri Tan', 'Ro Castellan', 'Ines Quill', 'Teo Marsh', 'Nyx Adeyemi', 'Bram Solis', 'Yuki Arden', 'Pax Moreau', 'Lio Ferreira', 'Zed Okafor', 'Remy Volk', 'Asha Dorn'];
const CLIENTS = ['Halcyon Noodle', 'Mirrorbyte', 'Ohm & Daughters', 'Pale Lotus Clinic', 'Vantablack Records', 'Kestrel Optics', 'Saltwater Bank', 'Tin Saint Prosthetics', 'Nightjar Florist', 'Copperline Tools', 'Umbra Tailors', 'Little Mercury Pharmacy'];
const SHADY = ['No Name Given', 'The Quiet Room', 'Red Thread', 'A Friend of a Friend'];

const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const fits = (kind, size) => RANK.indexOf(size) <= RANK.indexOf(CARRIERS[kind].max);
export const volume = list => list.reduce((n, p) => n + SIZES[p.size].vol, 0);

export const newSave = () => ({
  cash: 60, stage: 0, delivered: 0, rep: 1, trace: 0, time: 0, shift: 1, nextId: 1, equip: {}, up: {}, rooms: [], crew: [], fleet: [], offers: [], applicants: [],
  contracts: [], packages: [], docks: [null], trips: [], storm: 0, weatherIn: 150, offerIn: 0, event: null, stats: { earned: 0, spent: 0, late: 0, lost: 0, tips: 0, early: 0, hot: 0, neat: 0, full: 0, wet: 0, heavy: 0, streak: 0 }, streak: 0, awards: {}, income: 0, seen: 0,
});

export class Sim {
  constructor(save, rnd = Math.random) { this.s = save; save.stats = { ...newSave().stats, ...save.stats }; this.rnd = rnd; this.log = []; if (!save.offers.length) this.refill(); if (!save.applicants.length) this.recruit(); }
  get stage() { return STAGES[this.s.stage]; }
  emit(type, data = {}) { this.log.push({ type, ...data }); }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  between(a, b) { return a + (b - a) * this.rnd(); }
  up(k) { return this.s.up[k] || 0; }
  pay(n, why) { this.s.cash += n; this.s.stats[n > 0 ? 'earned' : 'spent'] += Math.abs(n); if (n) this.emit('cash', { n, why }); }
  find(id) { return this.s.packages.find(p => p.id === id); }
  at(where, n) { return this.s.packages.filter(p => p.where === where && (n === undefined || p.n === n)).sort((a, b) => a.seq - b.seq); }

  // ------------------------------------------------------------ contracts
  makeOffer() {
    const s = this.s, open = DISTRICTS.filter(d => d.stage <= s.stage), first = s.nextId === 1;
    const shady = !first && s.delivered > 8 && this.rnd() < .18;
    // sizes on offer run one step ahead of the equipment, so there's always a reason to buy it
    const top = s.stage > 0 || s.equip.dolly ? 3 : s.delivered > 5 ? 2 : 1;
    const heavy = this.rnd() < (top === 3 ? .45 : .3), n = first ? 3 : 2 + Math.floor(this.rnd() * (3 + s.stage * 2));
    const ds = first ? [open[0]] : this.rnd() < .5 ? [this.pick(open)] : [this.pick(open), this.pick(open)];
    const items = [];
    let kg = 0, pay = 0, far = 0;
    for (let i = 0; i < n; i++) {
      const size = first ? ['S', 'M', 'S'][i] : heavy && i === 0 ? (top === 3 && this.rnd() < .4 ? 'XL' : top >= 2 ? 'L' : 'M') : heavy && top >= 2 && this.rnd() < .25 ? 'L' : this.rnd() < .55 ? 'S' : 'M';
      const d = ds[i % ds.length], z = SIZES[size];
      const it = { size, kg: Math.round(this.between(...z.kg)), d: d.id, x: +(d.x + this.between(-.55, .55)).toFixed(2), y: +(d.y + this.between(-.55, .55)).toFixed(2), look: Math.floor(this.rnd() * 4) };
      const km = Math.hypot(it.x, it.y);
      it.pay = Math.round(z.pay * (.62 + .2 * km) * d.pay * (shady ? 2 : 1));
      items.push(it); kg += it.kg; pay += it.pay; far = Math.max(far, km);
    }
    const rush = !first && this.rnd() < .2;
    return { id: s.nextId++, client: this.pick(shady ? SHADY : CLIENTS), items, kg, shady, rush, pay,
      secs: Math.round((190 + n * 28 + far * 24) * (rush ? .6 : 1)), ttl: first ? Infinity : this.between(70, 160) };
  }
  refill() { const s = this.s, want = 3 + this.up('broker'); while (s.offers.length < want) s.offers.push(this.makeOffer()); }
  needs(offer) { return [...new Set(offer.items.map(i => SIZES[i.size].need).filter(n => n && !this.s.equip[n]))]; }
  freeSlots() { const used = new Set(this.at('floor').map(p => p.n)); return [...Array(this.stage.slots).keys()].filter(i => !used.has(i)); }
  /** What a box earns if it's handed over at a given time: a tip that melts away, then full price, then $1 less for each minute overdue. */
  worth(p, at = this.s.time) {
    const left = (p.due - at) / (p.secs || 1), fresh = Math.max(0, Math.min(1, (left - .25) / .6)); // the whole tip lasts a moment, so a quick start isn't punished
    const tip = Math.round((p.tip || 0) * fresh * this.tipRate()), price = Math.max(0, p.pay - Math.floor(Math.max(0, at - p.due) / 60));
    return { tip, price, fresh, all: price + tip };
  }
  /** Contracts finished on time in a row raise every tip, up to double. */
  tipRate() { return 1 + .1 * Math.min(10, this.s.streak); }
  /** null when the contract can be taken, otherwise the reason it can't */
  blocked(offer) {
    const need = this.needs(offer);
    if (need.length) return `Needs ${need.map(n => EQUIP[n].name).join(' and ')}`;
    if (this.freeSlots().length < offer.items.length) return 'No room on the floor';
    return null;
  }
  accept(id) {
    const s = this.s, i = s.offers.findIndex(o => o.id === id), o = s.offers[i];
    if (!o || this.blocked(o)) return false;
    s.offers.splice(i, 1);
    const free = this.freeSlots(), pay = 1 + .06 * this.up('haggle');
    s.contracts.push({ id: o.id, client: o.client, shady: o.shady, got: 0, left: o.items.length, clean: true, due: s.time + o.secs, secs: o.secs });
    // heavy boxes take the roomy slots by the aisle
    const items = [...o.items].sort((a, b) => RANK.indexOf(b.size) - RANK.indexOf(a.size));
    for (const it of items) s.packages.push({ ...it, pay: Math.round(it.pay * pay), id: s.nextId++, contract: o.id, where: 'floor', n: free.shift(), seq: s.nextId, due: s.time + o.secs, secs: o.secs, tip: it.pay * pay * (o.rush ? 1 : .5), job: null });
    this.emit('dump', { contract: o.id, ids: s.packages.filter(p => p.contract === o.id).map(p => p.id) });
    if (s.offerIn <= 0) s.offerIn = 14;
    return true;
  }

  // ------------------------------------------------------------ handling
  laneCols(n) { // length of each column. A box keeps its side of the lane for good
    let a = 0, b = 0;
    for (const p of this.at('lane', n).concat(this.s.packages.filter(p => p.job && p.job.to === 'lane' && p.job.n === n))) [a, b] = layLane(a, b, p.size, p.col);
    return [a, b];
  }
  /** Why this box can't go there, or null. Boxes leave a lane from the front, in the order they went in. */
  cant(p, to, n) {
    const s = this.s;
    if (!p || p.job) return 'Already being moved';
    if (p.where === 'lane' && this.at('lane', p.n).filter(q => !q.job)[0] !== p) return 'Boxes leave the lane from the front';
    if (p.where === 'lane' && this.at('lane', p.n).some(q => q.job && q.seq > p.seq)) return 'Wait for the box behind it';
    if (!['floor', 'lane'].includes(p.where)) return 'Already loaded';
    if (to === 'lane') {
      if (p.where === 'lane') return 'Already in a lane';
      if (n >= this.stage.lanes) return 'No such lane';
      return Math.max(...layLane(...this.laneCols(n), p.size)) <= LANE_LEN ? null : 'Lane is full';
    }
    const v = s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle there yet';
    if (!fits(v.kind, p.size)) return `Too big for a ${CARRIERS[v.kind].name.toLowerCase()}`;
    const load = this.at('dock', n).concat(s.packages.filter(q => q.job && q.job.to === 'dock' && q.job.n === n));
    return volume(load) + SIZES[p.size].vol > CARRIERS[v.kind].cap ? 'It would not fit' : null;
  }
  claim(p, to, n, who = 'you') { const no = this.cant(p, to, n); if (!no) { if (to === 'lane') { const [a, b] = this.laneCols(n); p.col = a <= b ? 0 : 1; } p.job = { to, n, who }; } return no; }
  release(p) { p.job = null; }
  /** The box has been put down. */
  move(p, to = p.job.to, n = p.job.n) { p.job = null; p.where = to; p.n = n; p.seq = this.s.nextId++; this.emit('placed', { id: p.id, to, n }); }

  // ------------------------------------------------------------ vehicles
  route(kind, list, v = {}) {
    const c = CARRIERS[kind], who = v.driver && this.s.crew.find(m => m.id === v.driver), trait = who ? TRAITS[who.trait] : {};
    let at = { x: 0, y: 0 }, km = 0, secs = 0;
    const speed = c.speed * (who ? .82 + .035 * who.skill : 1) * (trait.speed || 1) * (v.owned ? 1 + .1 * this.room('workshop') : 1) * (this.s.storm > 0 ? .85 : 1);
    const wind = c.air ? 1.04 : 1.3 , cut = (1 - .2 * this.room('server')) * (trait.km || 1), stops = [];
    for (const p of [...list, { x: 0, y: 0 }]) {
      const d = DISTRICTS.find(d => d.id === p.d), leg = hyp(at, p) * wind * cut;
      km += leg; secs += leg / speed * (d?.slow?.[kind] || 1);
      if (p.d) { secs += 2; stops.push(secs); }
      at = p;
    }
    const run = c.run * (1 - .3 * this.room('workshop'));
    const cost = v.owned ? km * run : c.fee + km * c.km + secs * MIN * c.min;
    return { km, secs, cost: Math.round(cost), stops };
  }
  /** The same boxes in the cheapest order, to show what better sorting would save. */
  best(kind, list, v) {
    if (list.length < 2) return this.route(kind, list, v);
    const left = [...list], out = [];
    let at = { x: 0, y: 0 };
    while (left.length) { left.sort((a, b) => hyp(at, a) - hyp(at, b)); out.push(at = left.shift()); }
    for (let better = true; better;) { // 2-opt
      better = false;
      for (let i = 0; i < out.length - 1; i++) for (let j = i + 1; j < out.length; j++) {
        const t = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (this.route(kind, t, v).km < this.route(kind, out, v).km - 1e-6) { out.splice(0, out.length, ...t); better = true; }
      }
    }
    const a = this.route(kind, out, v), b = this.route(kind, list, v);
    return a.cost <= b.cost ? a : b;
  }
  cantCall(kind, fleetId) {
    const s = this.s, c = CARRIERS[kind];
    if (!s.docks.includes(null)) return 'Every dock is taken';
    if (c.air && s.storm > 0) return 'Grounded by the storm';
    if (fleetId) {
      const f = s.fleet.find(f => f.id === fleetId);
      if (!f || f.busy) return 'Out on a job';
      if (c.driver && !s.crew.some(m => m.id === f.driver)) return 'Needs a driver';
      if (c.power && this.power().free < 0) return 'Not enough power';
    }
    return null;
  }
  call(kind, fleetId) {
    if (this.cantCall(kind, fleetId)) return -1;
    const s = this.s, n = s.docks.indexOf(null), f = s.fleet.find(f => f.id === fleetId);
    if (f) f.busy = true;
    s.docks[n] = { id: s.nextId++, kind, state: 'arriving', t: 4.5, owned: !!f, fleet: fleetId || null, driver: f?.driver || null };
    this.emit('arrive', { n, kind });
    return n;
  }
  dismiss(n) {
    const v = this.s.docks[n];
    if (!v || this.at('dock', n).length || this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return false;
    const f = this.s.fleet.find(f => f.id === v.fleet);
    if (f) f.busy = false;
    this.s.docks[n] = null;
    this.emit('leave', { n, id: v.id });
    return true;
  }
  cantSend(n) {
    const v = this.s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle';
    const load = this.at('dock', n);
    if (!load.length) return 'Nothing loaded';
    if (this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return 'Still loading';
    return CARRIERS[v.kind].air && this.s.storm > 0 ? 'Grounded by the storm' : null;
  }
  send(n) {
    if (this.cantSend(n)) return false;
    const s = this.s, v = s.docks[n], list = this.at('dock', n), r = this.route(v.kind, list, v);
    if (list.length > 3 && r.cost <= this.best(v.kind, list, v).cost) s.stats.neat++;
    if (v.kind === 'van' && volume(list) === CARRIERS.van.cap) s.stats.full++;
    this.pay(-r.cost, v.owned ? 'fuel' : 'courier'); // hire goes on account, so a broke player can still send the load that pays
    list.forEach((p, i) => { p.where = 'trip'; p.n = v.id; p.eta = r.stops[i]; });
    // one roll per trip, for the riskiest district on the route
    const ds = list.map(p => DISTRICTS.find(d => d.id === p.d)), hot = list.some(p => s.contracts.find(c => c.id === p.contract)?.shady);
    const who = s.crew.find(m => m.id === v.driver), calm = who ? TRAITS[who.trait].risk || 1 : 1;
    const ambush = .035 * Math.max(...ds.map(d => d.ambush || 0)) * calm, scan = ((hot ? .12 : .01) * Math.max(...ds.map(d => d.scan || 1)) + s.trace * .0025) * calm;
    const x = this.rnd(), ev = s.delivered < 6 ? null : x < ambush ? 'ambush' : x < ambush + scan ? 'scan' : null;
    s.trips.push({ ...v, t: 0, secs: r.secs, km: r.km, cost: r.cost, load: list.length, ev, evAt: r.secs * .3, hold: 0 });
    s.docks[n] = null;
    this.emit('depart', { n, id: v.id });
    return true;
  }
  drop(trip, p) {
    const s = this.s, c = s.contracts.find(c => c.id === p.contract), over = s.time - p.due, w = this.worth(p), who = s.crew.find(m => m.id === trip.driver), st = s.stats;
    s.packages.splice(s.packages.indexOf(p), 1);
    s.delivered++;
    if (over > 0) { st.late++; if (c) c.clean = false; }
    if (w.tip) { st.early++; st.tips += w.tip; if (w.fresh === 1) st.hot++; if (who) who.mood = Math.min(100, who.mood + Math.min(2, w.tip * .2)); }
    if (s.storm) st.wet++;
    if (p.size === 'XL') st.heavy++;
    s.rep = Math.max(0, Math.min(5, s.rep + (over <= 0 ? .025 : -.05)));
    this.pay(w.all, 'delivery');
    if (c) c.got = (c.got || 0) + w.all;
    this.emit('delivered', w);
    if (c?.shady) s.trace = Math.min(100, s.trace + 4);
    this.closeOut(c);
  }
  closeOut(c) {
    if (!c || --c.left > 0) return;
    this.s.contracts.splice(this.s.contracts.indexOf(c), 1);
    const s = this.s;
    s.streak = c.clean ? s.streak + 1 : Math.floor(s.streak / 2);
    s.stats.streak = Math.max(s.stats.streak, s.streak);
    this.emit('contract', { client: c.client, clean: c.clean, got: c.got || 0, streak: s.streak });
  }
  lose(p) { const s = this.s, c = s.contracts.find(c => c.id === p.contract); s.packages.splice(s.packages.indexOf(p), 1); s.stats.lost++; s.rep = Math.max(0, s.rep - .2); if (c) c.clean = false; this.emit('lost', { id: p.id }); this.closeOut(c); }

  // ------------------------------------------------------------ trouble
  choices(e) {
    return e.kind === 'ambush'
      ? [['pay', `Pay the toll, $${e.fee}`], ['reroute', 'Turn back round, much slower'], ['risk', 'Drive through, may lose a box']]
      : [['pay', `Bribe them, $${e.fee}`], ['reroute', 'Take the long way, much slower'], ['risk', 'Get scanned, may be fined']];
  }
  answer(choice) {
    const s = this.s, e = s.event, trip = e && s.trips.find(t => t.id === e.trip);
    s.event = null;
    if (!trip) return;
    const load = this.at('trip', trip.id);
    let text = 'Paid. The road is clear.';
    if (choice === 'pay') this.pay(-e.fee, 'trouble');
    else if (choice === 'reroute') { const more = trip.secs * .4; trip.secs += more; for (const p of load) p.eta += more; text = 'Taking the long way round.'; }
    else if (this.rnd() < .5) text = 'Got away with it.';
    else if (e.kind === 'ambush') { const p = this.pick(load); if (p) this.lose(p); text = 'They took a box.'; }
    else { const fine = Math.round(e.fee * 2.2); this.pay(-fine, 'fine'); s.trace = Math.min(100, s.trace + 12); text = `Fined $${fine}.`; }
    this.emit('answer', { text });
  }

  // ------------------------------------------------------------ building
  cantGrow() { const next = STAGES[this.s.stage + 1]; return !next ? 'Top floor for now' : this.s.delivered < next.need ? `Deliver ${next.need - this.s.delivered} more` : this.s.cash < next.cost ? `Costs $${next.cost}` : null; }
  grow() { if (this.cantGrow()) return false; const s = this.s; this.pay(-STAGES[s.stage + 1].cost, 'building'); s.stage++; while (s.docks.length < this.stage.docks) s.docks.push(null); this.emit('stage', { stage: s.stage }); return true; }
  buyEquip(k) { const s = this.s; if (s.equip[k] || s.cash < EQUIP[k].cost) return false; this.pay(-EQUIP[k].cost, 'equipment'); s.equip[k] = true; this.emit('equip', { k }); return true; }
  upCost(k) { return Math.round(UPGRADES[k].cost * 1.75 ** this.up(k)); }
  buyUp(k) { if (this.up(k) >= UPGRADES[k].max || this.s.cash < this.upCost(k)) return false; this.pay(-this.upCost(k), 'upgrade'); this.s.up[k] = this.up(k) + 1; this.refill(); return true; }
  setRoom(i, k) {
    const s = this.s, had = s.rooms[i];
    if (i >= (this.stage.rooms || 0) || (k && (s.rooms.includes(k) && k !== 'generator' && k !== 'cooler' || s.cash < ROOMS[k].cost))) return false;
    if (had) this.pay(Math.round(ROOMS[had].cost * .5), 'sold');
    if (k) this.pay(-ROOMS[k].cost, 'room');
    s.rooms[i] = k || null;
    this.emit('room', { i });
    return true;
  }
  beside(i) { return [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i - 3, i + 3].filter(j => j >= 0 && this.s.rooms[j]); }
  overheated(i) {
    const r = this.s.rooms, cooled = j => this.beside(j).some(q => r[q] === 'cooler');
    return !!ROOMS[r[i]]?.frail && !cooled(i) && this.beside(i).some(j => ROOMS[r[j]].hot && !cooled(j));
  }
  /** 0 to 1: how well a room is working */
  room(k) {
    const i = this.s.rooms.indexOf(k);
    if (i < 0) return 0;
    return (this.power().free < 0 ? .5 : 1) * (this.overheated(i) ? .5 : 1);
  }
  power() {
    let made = this.stage.power || 0, used = 0;
    for (const k of this.s.rooms) if (k) { const w = ROOMS[k].power; if (w > 0) made += w; else used -= w; }
    for (const f of this.s.fleet) used += CARRIERS[f.kind].power || 0;
    return { made, used, free: made - used };
  }

  // ------------------------------------------------------------ people and fleet
  recruit() {
    const s = this.s, taken = new Set(s.crew.map(m => m.name));
    s.applicants = [0, 1, 2].map(i => {
      const name = this.pick(NAMES.filter(n => !taken.has(n)));
      taken.add(name);
      const m = { id: s.nextId++, name, role: i === 0 ? 'handler' : this.rnd() < .7 ? 'driver' : 'handler', trait: this.pick(Object.keys(TRAITS)), skill: Math.round(this.between(1, 2.6 + s.stage * 1.6) * 10) / 10, mood: 80, look: Math.floor(this.rnd() * 6) };
      m.wage = this.ask(m);
      return m;
    });
  }
  ask(m) { return Math.round((26 + 15 * m.skill) * (TRAITS[m.trait].ask || 1) * (1 - .15 * this.room('lounge'))); }
  hire(id) {
    const s = this.s, i = s.applicants.findIndex(m => m.id === id);
    if (i < 0 || s.stage < 1 || s.crew.length >= 4 + s.stage * 3) return false;
    const m = s.applicants.splice(i, 1)[0];
    if (m.role === 'handler' && s.crew.filter(c => c.role === 'handler').length >= 1 + s.stage) { s.applicants.splice(i, 0, m); return false; }
    s.crew.push(m);
    const f = m.role === 'driver' && s.fleet.find(f => CARRIERS[f.kind].driver && !s.crew.some(c => c.id === f.driver));
    if (f) f.driver = m.id;
    this.emit('hired', { id: m.id });
    return true;
  }
  raise(id) { const m = this.s.crew.find(m => m.id === id); if (!m) return; const to = Math.max(m.wage + 5, this.ask(m)); m.wage = to; m.mood = Math.min(100, m.mood + 18); }
  fire(id, quit) { const s = this.s, i = s.crew.findIndex(m => m.id === id); if (i < 0) return; const m = s.crew.splice(i, 1)[0]; for (const f of s.fleet) if (f.driver === id) f.driver = null; for (const p of s.packages) if (p.job?.who === id) p.job = null; this.emit(quit ? 'quit' : 'fired', { id, name: m.name }); }
  assign(fleetId, crewId) { const f = this.s.fleet.find(f => f.id === fleetId); if (!f || f.busy || this.s.fleet.some(g => g.driver === crewId && g.busy)) return false; for (const g of this.s.fleet) if (g.driver === crewId) g.driver = f.driver; f.driver = crewId; return true; }
  buyVehicle(kind) {
    const s = this.s, c = CARRIERS[kind];
    if (s.stage < c.stage || s.cash < c.price || s.fleet.length >= 3 + s.stage * 2) return false;
    this.pay(-c.price, 'vehicle');
    const spare = c.driver && s.crew.find(m => m.role === 'driver' && !s.fleet.some(f => f.driver === m.id));
    s.fleet.push({ id: s.nextId++, kind, driver: spare ? spare.id : null, busy: false, km: 0 });
    return true;
  }
  learn(id, n) { const m = this.s.crew.find(m => m.id === id); if (m) m.skill = Math.min(10, m.skill + n * (TRAITS[m.trait].xp || 1) / (1 + m.skill * .35)); }
  payday() {
    const s = this.s;
    let bill = 0;
    for (const m of [...s.crew]) {
      const ask = this.ask(m), broke = s.cash - bill < m.wage;
      if (!broke) bill += m.wage;
      const short = broke ? .6 : Math.max(0, 1 - m.wage / ask);
      m.mood = Math.min(100, m.mood + (short > .03 ? -(8 + short * 110) * (TRAITS[m.trait].mood || 1) : 6 + 8 * this.room('lounge')));
      if (m.mood <= 0) this.fire(m.id, true);
    }
    if (bill) this.pay(-bill, 'wages');
    s.shift++;
    this.recruit();
    this.emit('payday', { bill });
  }

  // ------------------------------------------------------------ automation
  /** Next box for a hired handler: load waiting vehicles first, then sort the floor. */
  chore(who) {
    const s = this.s;
    for (let n = 0; n < s.docks.length; n++) {
      const v = s.docks[n];
      if (!v || v.state !== 'ready' || v.lane === undefined) continue;
      const p = this.at('lane', v.lane).find(q => !q.job);
      if (p && !this.claim(p, 'dock', n, who)) return p;
    }
    for (const p of this.at('floor').filter(p => !p.job).sort((a, b) => a.due - b.due)) {
      const lanes = [...Array(this.stage.lanes).keys()].map(n => ({ n, has: this.at('lane', n).concat(s.packages.filter(q => q.job?.to === 'lane' && q.job.n === n)) }));
      const go = lanes.find(l => l.has.length && l.has.every(q => q.d === p.d) && !this.cant(p, 'lane', l.n)) || lanes.find(l => !l.has.length);
      if (go && !this.claim(p, 'lane', go.n, who)) return p;
    }
    return null;
  }
  options() { // everything that could be called right now: hire or own
    const s = this.s, out = Object.keys(CARRIERS).filter(k => s.stage >= (CARRIERS[k].air ? 1 : 0)).map(kind => ({ kind }));
    for (const f of s.fleet) out.push({ kind: f.kind, fleet: f.id, owned: true, driver: f.driver });
    return out;
  }
  /** Tips a load would bring, less anything lost to being overdue. */
  extra(load, stops, wait) { return load.reduce((n, p, i) => n + this.worth(p, this.s.time + wait + stops[i]).all - p.pay, 0); }
  /** The best paid way to move the front of a lane, per box. */
  advise(list) {
    let win = null;
    for (const o of this.options()) {
      if (this.cantCall(o.kind, o.fleet)) continue;
      const load = [];
      for (const p of list) { if (!fits(o.kind, p.size) || volume(load) + SIZES[p.size].vol > CARRIERS[o.kind].cap) break; load.push(p); }
      if (!load.length) continue;
      const r = this.route(o.kind, load, o), extra = this.extra(load, r.stops, 12 + load.length * 6);
      const score = (r.cost - extra) / load.length;
      if (!win || score < win.score) win = { ...o, load: load.length, cost: r.cost, score };
    }
    return win;
  }
  autoDispatch(dt) {
    const s = this.s, eff = this.room('dispatch');
    if (!eff || s.stage < 1) return;
    s.think = (s.think || 0) - dt * eff * (this.beside(s.rooms.indexOf('dispatch')).some(j => s.rooms[j] === 'server') ? 2 : 1);
    if (s.think > 0) return;
    s.think = 4;
    for (let n = 0; n < s.docks.length; n++) {
      const v = s.docks[n];
      if (v?.auto && v.state === 'ready') {
        const p = this.at('lane', v.lane)[0];
        if (this.at('dock', n).length >= Math.min(v.want, 99) || !p || (!p.job && this.cant(p, 'dock', n))) { if (!this.send(n) && !p) this.dismiss(n); }
      }
    }
    if (!s.docks.includes(null)) return;
    for (let n = 0; n < this.stage.lanes; n++) {
      if (s.docks.some(v => v?.lane === n)) continue;
      const list = this.at('lane', n);
      if (!list.length) continue;
      const more = this.at('floor').some(p => p.d === list[0].d), urgent = Math.min(...list.map(p => p.due)) - s.time < 110;
      if (volume(list) < 8 && more && !urgent) continue;
      const a = this.advise(list);
      if (!a) continue;
      const k = this.call(a.kind, a.fleet);
      if (k >= 0) Object.assign(s.docks[k], { lane: n, auto: true, want: a.load });
      return;
    }
  }

  // ------------------------------------------------------------ clock
  tick(dt) {
    const s = this.s, cash0 = s.cash;
    const was = Math.floor(s.time / SHIFT);
    s.time += dt;
    if (Math.floor(s.time / SHIFT) > was) this.payday();
    s.trace = Math.max(0, s.trace - dt * .06 * (1 + .4 * this.up('clean')));
    if ((s.weatherIn -= dt) <= 0) { s.storm = s.storm > 0 ? 0 : 1; s.weatherIn = s.storm ? this.between(35, 60) : this.between(120, 240); this.emit('weather', { storm: s.storm }); }
    for (const o of [...s.offers]) if ((o.ttl -= dt) <= 0) { s.offers.splice(s.offers.indexOf(o), 1); s.offerIn = Math.max(s.offerIn, 3); }
    if (s.offers.length < 3 + this.up('broker') && (s.offerIn -= dt) <= 0) { s.offers.push(this.makeOffer()); s.offerIn = 14; }
    s.docks.forEach((v, n) => { if (v?.state === 'arriving' && (v.t -= dt) <= 0) { v.state = 'ready'; this.emit('docked', { n }); } });
    for (const t of [...s.trips]) {
      if (s.event?.trip === t.id) continue; // waiting for an answer
      t.t += dt;
      if (t.ev && t.t >= t.evAt && !s.event) { s.event = { kind: t.ev, trip: t.id, fee: Math.round(18 + this.at('trip', t.id).reduce((n, p) => n + p.pay, 0) * .22), left: 25 }; t.ev = null; this.emit('event', s.event); continue; }
      for (const p of this.at('trip', t.id)) if (t.t >= p.eta) this.drop(t, p);
      if (t.t >= t.secs) {
        s.trips.splice(s.trips.indexOf(t), 1);
        const f = s.fleet.find(f => f.id === t.fleet);
        if (f) { f.busy = false; f.km += t.km; this.learn(t.driver, t.km * .03); }
      }
    }
    for (const k in AWARDS) if (!s.awards[k] && AWARDS[k].at(s)) { s.awards[k] = true; this.emit('award', { k }); this.pay(AWARDS[k].cash, 'award'); }
    if (s.event && (s.event.left -= dt) <= 0) this.answer('reroute');
    this.autoDispatch(dt);
    s.income += ((s.cash - cash0) / dt - s.income) * Math.min(1, dt / 240); // rolling average for time away
  }
  /** Earnings while closed: only what the staff can do without you. */
  away(secs) {
    const s = this.s, runs = s.rooms.includes('dispatch') && s.crew.some(m => m.role === 'handler');
    return runs ? Math.round(Math.max(0, s.income) * .3 * Math.min(secs, 4 * 3600)) : 0;
  }
}

/** Two columns of small boxes, or one big box across both. Returns the new column lengths. */
export function layLane(a, b, size, col = a <= b ? 0 : 1) {
  const d = SIZES[size].dims[2] + .06;
  if (size === 'L' || size === 'XL') { const m = Math.max(a, b) + d; return [m, m]; }
  return col === 0 ? [a + d, b] : [a, b + d];
}

/** Plays by the rules at walking pace, for tests. sloppy sends boxes in whatever order they landed. */
export function autoplay(sim, bot) {
  const s = sim.s, step = (secs, then) => { bot.busy = secs; bot.then = then; };
  if (bot.busy > 0) return;
  if (bot.then) { const f = bot.then; bot.then = null; f(); return; }
  if (s.event) sim.answer(s.cash > s.event.fee ? 'pay' : 'reroute');
  if (!sim.cantGrow()) sim.grow();
  for (const k in EQUIP) if (s.cash > EQUIP[k].cost * 1.3) sim.buyEquip(k);
  for (const k in UPGRADES) if (s.cash > sim.upCost(k) * 3 && s.cash - sim.upCost(k) > 150) sim.buyUp(k);
  for (const m of s.crew) if (m.wage < sim.ask(m) && s.cash > 400) sim.raise(m.id);
  if (s.stage > 0 && s.cash > 900) {
    for (const m of [...s.applicants]) if (m.role === 'handler' || s.fleet.some(f => CARRIERS[f.kind].driver && !f.driver)) sim.hire(m.id);
    if (s.fleet.length < 2) sim.buyVehicle(s.fleet.length ? 'van' : 'bike');
  }
  if (s.stage > 0 && s.cash > 2600) ['dispatch', 'generator', 'server'].forEach((k, i) => { if (!s.rooms[i]) sim.setRoom(i, k); });
  const offer = s.offers.filter(o => !sim.blocked(o)).sort((a, b) => b.pay / b.items.length - a.pay / a.items.length)[0];
  if (offer && sim.at('floor').length < sim.stage.slots * .4) { sim.accept(offer.id); return step(3); }
  const n = s.docks.findIndex(v => v && v.state === 'ready' && !v.auto);
  const floor = sim.at('floor').filter(p => !p.job);
  if (n >= 0) {
    const pool = bot.sloppy ? floor : floor.filter(p => p.d === (sim.at('dock', n)[0] || floor[0])?.d);
    const p = pool.find(p => !sim.cant(p, 'dock', n));
    if (p) { sim.claim(p, 'dock', n); const heavy = SIZES[p.size].need ? 11 : 8; return step(heavy, () => sim.move(p)); }
    if (!sim.send(n)) sim.dismiss(n);
    return step(1);
  }
  if (floor.length && !s.docks.some(v => v && !v.auto)) {
    const near = floor.filter(p => p.d === floor[0].d), a = sim.advise(bot.sloppy ? floor : near);
    if (a) { sim.call(a.kind, a.fleet); return step(5); }
  }
  step(1);
}

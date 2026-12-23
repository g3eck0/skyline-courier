// Night Shift rules. No graphics here: the 3D layer moves the people and calls move() when a box is actually put down.
export const DAY = 1200;       // seconds from one midnight to the next
export const SHIFT = DAY / 4;  // seconds in a shift, and between paydays
export const MIN = 1440 / DAY; // game minutes per second
export const HOUR = DAY / 24, OPEN = 6, CLOSE = 22; // nothing is delivered between closing and opening
export const START = 11 * HOUR; // the clock's zero is six in the evening. A new company starts at five in the morning, an hour before the roads open
export const LANE_LEN = 4.4;   // metres of conveyor
export const IN = 3;           // the lane that feeds the storage shuttle
// what a contract promises. pay and tip multiply the going rate. A late rush pays half
export const SERVICES = {
  rush: { name: '2-hour rush', short: 'Rush', pay: 1.7, tip: 1 },
  same: { name: 'Same day', short: 'Today', pay: 1.1, tip: .5 },
  next: { name: 'Next day', short: 'Tomorrow', pay: .85, tip: 0 },
};
const RUSH = 120 / MIN, WARM = 160, SOON = 12 * HOUR; // SOON: when a box has to be back down from the racks. // seconds for a rush job, and until a chilled box has lost its whole tip
// bays of racking on the first floor: how many cells wide and high, and the stage they need. One box to a cell. Places are in layout.js
export const RACKS = [
  { name: 'Rack A', n: 5, h: 3, cost: 0, stage: 1 }, { name: 'Rack B', n: 5, h: 3, cost: 450, stage: 1 }, { name: 'Rack C', n: 5, h: 2, cost: 400, stage: 1 },
  { name: 'Rack D', n: 5, h: 2, cost: 700, stage: 2 }, { name: 'Rack E', n: 4, h: 2, cost: 700, stage: 2 }, { name: 'Cold store', n: 4, h: 2, cost: 800, stage: 1, cold: true },
];
/** Every cell as { bay, k: place along it, h: shelf }. Low shelves nearest the shuttle's hatch fill first. */
export const CELLS = RACKS.flatMap((r, bay) => Array.from({ length: r.n * r.h }, (_, i) => ({ bay, k: i % r.n, h: Math.floor(i / r.n) })));
const FILL = CELLS.map((_, i) => i).sort((a, b) => CELLS[a].h - CELLS[b].h || CELLS[b].k - CELLS[a].k);

// dims are width, height, depth in metres. need = equipment that must be owned before such a contract can be taken
export const SIZES = {
  S: { name: 'Parcel', vol: 1, dims: [.34, .26, .28], kg: [1, 5], pay: 34 },
  M: { name: 'Carton', vol: 2, dims: [.5, .36, .4], kg: [5, 14], pay: 57 },
  L: { name: 'Crate', vol: 4, dims: [.72, .62, .62], kg: [35, 70], pay: 120, need: 'dolly' },
  XL: { name: 'Freight', vol: 8, dims: [1.0, .85, .9], kg: [140, 280], pay: 230, need: 'grav' },
};
/** Too big for one person. These wait upstairs whenever there's time. */
export const heavy = size => !!SIZES[size].need;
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
// top: metres of upper deck. freight: pieces that fit on the floor. fee, km and sec are hire prices. own is the running cost per km once it's yours
export const CARRIERS = {
  bike: { name: 'Bike courier', own: 'Hoverbike', cap: 4, max: 'M', speed: .16, fee: 9, km: 2.1, sec: .2, wide: .8, run: .5, price: 520, stage: 1, driver: true, text: 'Cheap and quick. Four small parcels.' },
  van: { name: 'Van courier', own: 'Hover-van', cap: 24, top: 3.3, freight: 3, max: 'XL', speed: .125, fee: 26, km: 3.3, sec: .32, wide: 1.4, run: 1.1, price: 2100, stage: 1, driver: true, text: 'Two decks, room for anything. Only pays off when full.' },
  drone: { name: 'Drone', own: 'Cargo drone', cap: 4, max: 'M', speed: .3, fee: 12, km: 1.3, sec: .2, wide: .7, run: .35, price: 1500, stage: 2, air: true, text: 'Flies from the roof, straight and fast. Grounded in storms.' },
  android: { name: 'Android', own: 'Porter android', cap: 8, max: 'L', speed: .085, fee: 15, km: 1.2, sec: .18, wide: 1.2, run: .3, price: 1700, stage: 2, text: 'Slow, strong and cheap. Slow means smaller tips.' },
};
export const STAGES = [
  { name: 'Garage', lanes: 2, docks: 1, slots: 8, cost: 0, need: 0, text: 'One room, one dock, one of you.', terms: 1 },
  { name: 'Shopfront', lanes: 3, store: true, docks: 2, slots: 12, cost: 650, need: 20, rooms: 3, terms: 2, text: 'A rack hall with its own shuttle, an office floor, a second dock, staff and your own vehicles.' },
  { name: 'Depot', lanes: 3, store: true, docks: 3, slots: 16, cost: 5000, need: 90, rooms: 6, terms: 3, pads: 2, text: 'More racks, three more units, a third dock, androids and two drone pads on the roof.' },
];
export const OFFICE = 2; // the room that comes with the Shopfront and can't be swapped
export const ROOMS = {
  office: { name: 'Your office', cost: 0, text: 'Where you, sales and management work.' },
  server: { name: 'Server room', cost: 900, text: 'Route software. Trips are driven 20% shorter.' },
  lounge: { name: 'Crew lounge', cost: 450, text: 'Staff ask for 15% less pay and cheer up faster.' },
  workshop: { name: 'Workshop', cost: 800, text: 'Your own vehicles run 30% cheaper and 10% faster.' },
  dispatch: { name: 'Automation desk', cost: 1500, text: 'Loads, hires and sends by itself, the way you set each dock. Only runs with someone at it. Twice as quick beside a server room.' },
};
const GONE = { generator: 500, cooler: 350 }; // units that no longer exist, paid back in full to old saves
export const UPGRADES = {
  grip: { name: 'Grip gloves', cost: 60, max: 6, text: 'Pick up and put down 12% faster.' },
  boots: { name: 'Mag boots', cost: 70, max: 6, text: 'Walk 10% faster.' },
  haggle: { name: 'Haggling', cost: 120, max: 8, text: 'Contracts pay 4% more.' },
  broker: { name: 'Data broker', cost: 200, max: 3, text: 'One more contract on the board.' },
  shuttle: { name: 'Shuttle motors', cost: 160, max: 4, text: 'Storage shuttle works 25% faster.' },
  clean: { name: 'Clean plates', cost: 260, max: 4, text: 'Police trace fades 40% faster.' },
};
// what each job does, how many you can have at each stage, and what it pays from trainee to expert
export const JOBS = {
  sorter: { name: 'Sorting', one: 'Sorter', max: [0, 1, 2], pay: [38, 48, 60, 74, 90], text: 'Carries boxes from the floor to the lanes or into storage. Helps load when the floor is clear.' },
  loader: { name: 'Loading', one: 'Loader', max: [0, 2, 3], pay: [38, 48, 60, 74, 90], text: 'Loads vehicles from their lane. Several can load at once. Helps sort when there is nothing to load.' },
  driver: { name: 'Driving', one: 'Driver', max: [0, 4, 6], pay: [42, 54, 68, 84, 102], text: 'Drives a bike or van you own. Better drivers are faster.' },
  operator: { name: 'Automation', one: 'Operator', max: [0, 1, 1], pay: [54, 70, 88, 109, 132], text: 'Runs the automation desk. Better operators react faster. With nobody at the desk, every automation stops.' },
  sales: { name: 'Sales', one: 'Sales rep', max: [0, 1, 2], pay: [48, 62, 78, 97, 118], text: 'Finds more contracts, at better prices, and more fixed-term deals.' },
  manager: { name: 'Management', one: 'Manager', max: [0, 1, 1], pay: [62, 80, 100, 124, 150], text: 'Deals with trouble on the road, gives raises when they are due and, if you allow it, signs contracts when there is room.' },
};
export const GRADES = [['Trainee', 0], ['Regular', 2.5], ['Skilled', 4.5], ['Senior', 6.5], ['Expert', 8.5]];
export const grade = m => GRADES.findLastIndex(g => m.skill >= g[1]);
/** Someone doing a job they weren't trained for is worth a bit more than half. */
export const level = m => m.skill * (m.role === m.knack ? 1 : .6);
/** You. No wage, no moods, good at everything and brilliant at nothing. */
export const BOSS = { id: 'you', name: 'You', role: 'boss', knack: 'boss', trait: 'steady', skill: 4 };
export const TRAITS = {
  steady: { name: 'Steady', text: 'Keeps a cool head. Fewer incidents.', risk: .5 },
  fast: { name: 'Lead foot', text: 'Drives 15% faster, draws more attention.', speed: 1.15, risk: 1.4 },
  loyal: { name: 'Loyal', text: 'Slow to complain about pay.', mood: .45 },
  hungry: { name: 'Ambitious', text: 'Learns twice as fast.', xp: 2 },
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
  regular: { name: 'Dependable', text: 'Meet a fixed-term contract every day to its end.', cash: 200, at: s => s.stats.terms >= 1 },
  office: { name: 'Corner office', text: 'Staff the floor and move upstairs.', cash: 150, at: s => s.upstairs },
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
/** This load fits, whatever order it's in. */
export const holds = (kind, list) => volume(list) <= CARRIERS[kind].cap && list.filter(p => p.size === 'XL').length <= (CARRIERS[kind].freight ?? 9);
export const volume = list => list.reduce((n, p) => n + SIZES[p.size].vol, 0);

export const newSave = () => ({
  cash: 60, stage: 0, delivered: 0, rep: 1, trace: 0, time: START, shut: true, shift: 1, nextId: 1, equip: {}, up: {}, rooms: [], crew: [], fleet: [], offers: [], applicants: [],
  contracts: [], packages: [], docks: [null], trips: [], storm: 0, weatherIn: 150, offerIn: 0, event: null, stats: { earned: 0, spent: 0, late: 0, lost: 0, tips: 0, early: 0, hot: 0, neat: 0, full: 0, wet: 0, heavy: 0, streak: 0, days: 0, terms: 0 }, streak: 0, awards: {}, seen: 0,
  racks: [], shuttle: null, terms: [], deals: [], dealIn: 200, set: { sign: false }, upstairs: false, boss: 'auto', rules: [], // boss: the job you gave yourself. rules: what the automation desk does at each dock
});

export class Sim {
  constructor(save, rnd = Math.random) { this.s = save; this.modernise(save); this.rnd = rnd; this.log = []; if (!save.offers.length) this.refill(); if (!save.applicants.length) this.recruit(); }
  /** Bring a save from an earlier version up to date. */
  modernise(s) {
    const fresh = newSave(), berths = STAGES[s.stage].docks + (STAGES[s.stage].pads || 0); while (s.docks.length < berths) s.docks.push(null);
    for (const [n, v] of s.docks.entries()) if (v?.kind === 'drone' && !this.pad(n)) this.clear(n); // drones used to land in the yard
    for (const f of s.fleet) if (f.kind === 'drone' && f.bay !== undefined && !this.pad(f.bay)) f.bay = undefined; s.stats = { ...fresh.stats, ...s.stats }; s.set = { ...fresh.set, ...s.set };
    let n = 0;
    for (const m of [...s.crew, ...s.applicants]) { if (m.role === 'handler') m.role = n++ % 2 ? 'sorter' : 'loader'; m.knack ||= m.role; }
    for (const m of s.crew) m.wage = Math.min(m.wage, JOBS[m.role].pay.at(-1));
    for (const [i, k] of s.rooms.entries()) if (k && !ROOMS[k]) { s.cash += GONE[k] || 0; s.rooms[i] = null; }
    s.racks ||= []; if (s.stage) s.racks[0] = true; s.shuttle = null;
    for (const c of s.contracts) c.svc ||= c.rush ? 'rush' : 'same';
    for (const p of s.packages) p.svc ||= s.contracts.find(c => c.id === p.contract)?.svc || 'same';
    for (const p of s.packages) if (p.where === 'lane' && p.n >= STAGES[s.stage].lanes && !(p.n === IN && s.stage)) p.n = 0; // there used to be a fourth lane
    s.offers = s.offers.filter(o => o.svc);
    for (const r of s.rules) if (r && 'lane' in r) { r.load = typeof r.lane === 'number' ? 'best' : r.lane; delete r.lane; } // a dock used to remember a lane
    if (s.stage && s.rooms[OFFICE] !== 'office') { const old = s.rooms[OFFICE], free = [0, 1, 3, 4, 5].find(i => i < STAGES[s.stage].rooms && !s.rooms[i]); if (old) { if (free === undefined) s.cash += ROOMS[old].cost; else s.rooms[free] = old; } s.rooms[OFFICE] = 'office'; }
    for (const f of [...s.fleet]) if (f.bay === undefined) { // vehicles used to have no home. Any there's no bay for are sold back at full price, unless they're out
      const bay = this.berths(f.kind).slice(1).find(n => !s.fleet.some(o => o.bay === n)); f.bay = bay ?? null; f.busy = s.trips.some(t => t.fleet === f.id);
      if (bay === undefined && !f.busy) { s.cash += CARRIERS[f.kind].price; s.fleet.splice(s.fleet.indexOf(f), 1); }
    }
    for (const [n, v] of s.docks.entries()) if (v?.owned && s.fleet.find(f => f.id === v.fleet)?.bay !== n) this.clear(n); // standing at a dock that isn't its own
  }
  /** Take a vehicle away from a dock and put its boxes back on the floor. */
  clear(n) {
    const s = this.s; for (const p of s.packages) if (p.where === 'dock' && p.n === n) { p.where = 'floor'; p.n = [...Array(99).keys()].find(i => !s.packages.some(q => q.where === 'floor' && q !== p && q.n === i)); }
    s.docks[n] = null;
  }
  /** Docks are numbered from the street up, so the roof pads come last. shortcut: a later stage with more street docks would renumber the pads in old saves; move them then. */
  pad(n) { return n >= STAGES[this.s.stage].docks; }
  /** The docks a kind of vehicle can use: drones land on the roof, everything else in the yard. */
  berths(kind) { return [...this.s.docks.keys()].filter(n => this.pad(n) === !!CARRIERS[kind].air); }
  dockName(n) { return this.pad(n) ? `Roof pad ${n - this.stage.docks + 1}` : `Dock ${n + 1}`; }
  get stage() { return STAGES[this.s.stage]; }
  emit(type, data = {}) { this.log.push({ type, ...data }); }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  between(a, b) { return a + (b - a) * this.rnd(); }
  up(k) { return this.s.up[k] || 0; }
  pay(n, why) { this.s.cash += n; this.s.stats[n > 0 ? 'earned' : 'spent'] += Math.abs(n); if (n) this.emit('cash', { n, why }); }
  find(id) { return this.s.packages.find(p => p.id === id); }
  at(where, n) { return this.s.packages.filter(p => p.where === where && (n === undefined || p.n === n)).sort((a, b) => a.seq - b.seq); }

  /** Hour of the day, 0 to 24. The company opens at six in the evening. */
  get hour() { return (18 + this.s.time / DAY * 24) % 24; }
  get day() { return Math.max(1, Math.floor(.75 + this.s.time / DAY)); }
  /** Seconds until a vehicle can leave and still make its last drop before closing: wait, or longer when that means the morning. */
  departure(stops, wait = 0) { const now = this.s.time, at = now + wait, close = 4 * HOUR + DAY * Math.ceil((at - 4 * HOUR) / DAY), open = close - (CLOSE - OPEN) * HOUR; return at < open ? open - now : at + (stops.at(-1) || 0) > close ? open + DAY - now : wait; }
  /** Too late in the evening for even a short round, or not morning yet. */
  get shut() { return this.departure([HOUR]) > 0; }
  /** How hard it's raining: a shower leads into each storm and trails off after it. */
  get wet() { const s = this.s; return s.storm ? 1 : s.weatherIn < 40 || s.drizzle > 0 ? .35 : 0; }
  mate(id) { return id === 'you' ? BOSS : this.s.crew.find(m => m.id === id); }
  /** You're on the road. */
  get away() { return this.s.trips.some(t => t.driver === 'you'); }
  /** What you're doing. Left to yourself you take whatever job nobody has: the floor first, then the automation desk, sales, management. */
  get duty() {
    const s = this.s; if (this.away) return 'driver'; if (s.boss !== 'auto' && (s.boss !== 'operator' || (s.rooms.includes('dispatch') && !this.crew('operator').length))) return s.boss;
    return !this.staffed ? 'floor' : s.rooms.includes('dispatch') && !this.crew('operator').length ? 'operator' : !this.crew('sales').length ? 'sales' : !this.crew('manager').length ? 'manager' : 'lead';
  }
  /** Someone is at the automation desk. atDesk is false while you're still on your way to it. */
  get running() { return this.room('dispatch') > 0 && (this.crew('operator').length > 0 || (this.duty === 'operator' && this.s.atDesk !== false)); }
  /** One dock's automation: load (null, 'best' for the fullest lane or 'all'; the lane itself is picked for each vehicle), call (null, 'best' or a kind to hire), send ('ask', 'full' or 'empty'). */
  rule(n) { return this.s.rules[n] ||= { load: null, call: null, send: 'ask' }; }
  crew(role) { return this.s.crew.filter(m => m.role === role); }
  /** Combined level of everyone in a job. */
  skill(role) { return this.crew(role).reduce((n, m) => n + level(m), 0) + (this.s.upstairs && this.duty === role ? BOSS.skill : 0); }
  /** Sorting and loading are covered, so you can leave the floor to them. */
  get staffed() { return this.s.stage > 0 && this.crew('sorter').length > 0 && this.crew('loader').length > 0; }

  // ------------------------------------------------------------ contracts
  makeBox(size, d) { return { size, kg: Math.round(this.between(...SIZES[size].kg)), d: d.id, x: +(d.x + this.between(-.55, .55)).toFixed(2), y: +(d.y + this.between(-.55, .55)).toFixed(2), look: Math.floor(this.rnd() * 4) }; }
  makeOffer() {
    const s = this.s, open = DISTRICTS.filter(d => d.stage <= s.stage), first = s.nextId === 1;
    const shady = !first && s.delivered > 8 && this.rnd() < .18;
    // sizes on offer run one step ahead of the equipment, so there's always a reason to buy it
    const top = s.stage > 0 || s.equip.dolly ? 3 : s.delivered > 5 ? 2 : 1;
    // no same-day jobs after noon and no rush jobs at night: there wouldn't be time
    const svc = first ? 'same' : this.rushing && this.rnd() < .22 ? 'rush' : this.hour < 12 && this.rnd() < .6 ? 'same' : 'next', rush = svc === 'rush', deal = SERVICES[svc], cold = !first && !rush && s.stage > 0 && this.rnd() < .18;
    const heavy = !rush && this.rnd() < (top === 3 ? .45 : .3), n = first ? 3 : rush ? 1 + Math.floor(this.rnd() * (2 + s.stage * .5)) : Math.min(Math.floor(this.stage.slots * .6), 2 + (svc === 'next') + Math.floor(this.rnd() * (3 + s.stage * (svc === 'next' ? 3 : 2))));
    const near = open.filter(d => Math.hypot(d.x, d.y) < 2.2), ds = first ? [open[0]] : rush ? [this.pick(near)] : this.rnd() < (svc === 'next' ? .7 : .5) ? [this.pick(open)] : [this.pick(open), this.pick(open)];
    const items = [];
    let kg = 0, pay = 0;
    for (let i = 0; i < n; i++) {
      const size = first ? ['S', 'M', 'S'][i] : heavy && i === 0 ? (top === 3 && this.rnd() < .4 ? 'XL' : top >= 2 ? 'L' : 'M') : heavy && top >= 2 && this.rnd() < .25 ? 'L' : this.rnd() < .55 ? 'S' : 'M';
      const d = ds[i % ds.length], z = SIZES[size];
      const it = this.makeBox(size, d);
      const km = Math.hypot(it.x, it.y);
      it.pay = Math.round(z.pay * (.62 + .2 * km) * d.pay * (shady ? 2 : 1) * deal.pay * (cold ? 1.35 : 1));
      items.push(it); kg += it.kg; pay += it.pay;
    }
    return { id: s.nextId++, client: this.pick(shady ? SHADY : CLIENTS), items, kg, shady, svc, rush, cold, pay, ttl: first ? Infinity : this.between(70, 160) };
  }
  /** When a job taken now has to be there: two hours, closing time, or closing time tomorrow. */
  dueBy(svc) { const s = this.s, close = (Math.floor(.75 + s.time / DAY) + .25) * DAY - (24 - CLOSE) * HOUR; return svc === 'rush' ? s.time + RUSH : svc === 'next' || close - s.time < 5 * HOUR ? close + DAY : close; }
  /** Hours a two-hour job can still be done in. */
  get rushing() { return this.hour >= OPEN && this.hour < CLOSE - 3; }
  get board() { return 3 + this.up('broker') + this.crew('sales').length; }
  refill() { const s = this.s, want = this.board; while (s.offers.length < want) s.offers.push(this.makeOffer()); }
  needs(offer) { return [...new Set(offer.items.map(i => SIZES[i.size].need).filter(n => n && !this.s.equip[n]))]; }
  /** What haggling, sales and you being on the phones add to every price. */
  rate() { return 1 + .04 * this.up('haggle') + .012 * this.skill('sales') + (this.s.upstairs ? .05 : 0); }
  freeSlots() { const used = new Set(this.at('floor').map(p => p.n)); return [...Array(this.stage.slots).keys()].filter(i => !used.has(i)); }
  /** What a box earns if it's handed over at a given time: a tip that melts away, then full price, then $1 less for each minute overdue. */
  worth(p, at = this.s.time) {
    const left = (p.due - at) / (p.secs || 1), rush = p.svc === 'rush', fresh = Math.max(0, Math.min(1, p.cold ? 1 - (p.warm || 0) / WARM : rush ? left / .5 : (left - .25) / .6)); // the whole tip lasts a moment, so a quick start isn't punished
    const tip = p.cold && at > p.due ? 0 : Math.round((p.tip || 0) * fresh * this.tipRate()), price = at <= p.due ? p.pay : rush ? Math.round(p.pay / 2) : Math.max(0, p.pay - Math.floor((at - p.due) / 60));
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
    const free = this.freeSlots(), pay = this.rate(), due = this.dueBy(o.svc), secs = due - s.time;
    for (const m of this.crew('sales')) this.learn(m.id, .10);
    s.contracts.push({ id: o.id, client: o.client, shady: o.shady, svc: o.svc, rush: o.rush, cold: o.cold, got: 0, left: o.items.length, clean: true, due, secs });
    // heavy boxes take the roomy slots by the aisle
    const items = [...o.items].sort((a, b) => RANK.indexOf(b.size) - RANK.indexOf(a.size));
    for (const it of items) s.packages.push({ ...it, pay: Math.round(it.pay * pay), id: s.nextId++, contract: o.id, where: 'floor', n: free.shift(), seq: s.nextId, due, secs, svc: o.svc, cold: o.cold, tip: it.pay * pay * (o.cold ? .8 : SERVICES[o.svc].tip), job: null });
    this.emit('dump', { contract: o.id, ids: s.packages.filter(p => p.contract === o.id).map(p => p.id) });
    if (s.offerIn <= 0) s.offerIn = 14;
    return true;
  }

  // ------------------------------------------------------------ fixed-term deals: so many boxes a day, every day
  makeDeal() {
    const s = this.s, d = this.pick(DISTRICTS.filter(d => d.stage <= s.stage)), size = s.equip.dolly && this.rnd() < .25 ? 'L' : this.rnd() < .6 ? 'S' : 'M', big = size === 'L';
    const batch = big ? 2 : 3 + s.stage, runs = 2 + Math.floor(this.rnd() * 2), perDay = batch * runs, each = Math.round(SIZES[size].pay * (.62 + .2 * Math.hypot(d.x, d.y)) * d.pay * .9);
    return { id: s.nextId++, client: this.pick(CLIENTS), d: d.id, size, batch, perDay, days: 2 + Math.floor(this.rnd() * 3), each, bonus: Math.round(each * perDay * .4 / 5) * 5, prize: Math.round(each * perDay * .8 / 10) * 10, ttl: 480 };
  }
  cantSign(o) { return this.s.terms.length >= this.stage.terms ? `You can run ${this.stage.terms} at a time` : null; }
  sign(id) {
    const s = this.s, i = s.deals.findIndex(o => o.id === id), o = s.deals[i];
    if (!o || this.cantSign(o)) return false;
    s.deals.splice(i, 1); const pay = this.rate();
    s.terms.push({ ...o, each: Math.round(o.each * pay), day: 1, got: 0, sent: 0, next: 0, ends: this.dueBy('next'), all: true }); // its days end at closing time
    for (const m of this.crew('sales')) this.learn(m.id, .2);
    return true;
  }
  runTerms(dt) {
    const s = this.s;
    for (const o of [...s.deals]) if ((o.ttl -= dt) <= 0) s.deals.splice(s.deals.indexOf(o), 1);
    if (s.deals.length < 2 && s.delivered >= 6 && (s.dealIn -= dt) <= 0) { s.deals.push(this.makeDeal()); s.dealIn = 260 / (1 + .08 * this.skill('sales')); }
    for (const t of [...s.terms]) {
      if (s.time >= t.ends) {
        const met = t.got >= t.perDay; if (!met) t.all = false;
        this.emit('day', { client: t.client, met, got: t.got, perDay: t.perDay, day: t.day, days: t.days });
        if (t.day >= t.days) { s.terms.splice(s.terms.indexOf(t), 1); if (t.all) { this.pay(t.prize, 'term'); s.stats.terms++; } this.emit('term', { client: t.client, all: t.all, prize: t.prize }); continue; }
        t.day++; t.got = Math.max(0, t.got - t.perDay); t.sent = 0; t.next = 0; t.ends += DAY;
      }
      // the day's boxes come in batches over its first half; a full floor only makes the next one wait
      if (t.sent < t.perDay && s.time >= t.next && this.freeSlots().length >= t.batch) {
        const id = s.nextId++, free = this.freeSlots(), d = DISTRICTS.find(d => d.id === t.d), due = Math.max(t.ends, s.time + 300);
        s.contracts.push({ id, client: t.client, term: t.id, svc: 'next', got: 0, left: t.batch, clean: true, due, secs: DAY });
        const ids = Array.from({ length: t.batch }, () => { const p = { ...this.makeBox(t.size, d), pay: t.each, id: s.nextId++, contract: id, where: 'floor', n: free.shift(), seq: s.nextId, due, secs: DAY, svc: 'next', tip: 0, job: null }; s.packages.push(p); return p.id; });
        t.sent += t.batch; t.next = s.time + DAY * .5 / (t.perDay / t.batch);
        this.emit('dump', { contract: id, ids });
      }
    }
  }

  // ------------------------------------------------------------ handling
  laneCols(n) { // length of each column. A box keeps its side of the lane for good
    let a = 0, b = 0;
    for (const p of this.at('lane', n).concat(this.s.packages.filter(p => p.job && p.job.to === 'lane' && p.job.n === n))) [a, b] = layLane(a, b, p.size, p.where === 'lane' ? p.col : p.job.col);
    return [a, b];
  }
  /** The columns of the deck the next box goes on. */
  bedCols(n, size) { const c = CARRIERS[this.s.docks[n].kind], d = decks(c.wide, c.top); for (const p of this.at('dock', n).concat(this.s.packages.filter(p => p.job && p.job.to === 'dock' && p.job.n === n))) d.add(p.size, p.where === 'dock' ? p.col : p.job.col); return d.next(size); }
  /** Why this box can't go there, or null. Boxes leave a lane from the front, in the order they went in. */
  cant(p, to, n) {
    const s = this.s;
    if (!p || p.job) return 'Already being moved';
    if (p.where === 'lane' && this.at('lane', p.n).filter(q => !q.job)[0] !== p) return 'Boxes leave the lane from the front';
    if (p.where === 'lane' && this.at('lane', p.n).some(q => q.job && q.seq > p.seq)) return 'Wait for the box behind it';
    if (p.where === 'store') return 'In storage';
    if (p.where === 'lane' && p.n === IN) return 'On its way into storage';
    if (!['floor', 'lane'].includes(p.where)) return 'Already loaded';
    if (to === 'lane') {
      if (p.where === 'lane') return 'Already in a lane';
      if (n === IN && this.stage.store) { if (this.space(p.cold) < 1) return 'Storage is full'; } else if (n >= this.stage.lanes) return 'No such lane';
      return Math.max(...layLane(...this.laneCols(n), p.size)) <= LANE_LEN ? null : 'Lane is full';
    }
    const v = s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle there yet';
    if (!fits(v.kind, p.size)) return `Too big for a ${CARRIERS[v.kind].name.toLowerCase()}`;
    const load = this.at('dock', n).concat(s.packages.filter(q => q.job && q.job.to === 'dock' && q.job.n === n));
    return holds(v.kind, [...load, p]) ? null : 'It would not fit';
  }
  claim(p, to, n, who = 'you') { const no = this.cant(p, to, n); if (!no) { const [a, b] = to === 'lane' ? this.laneCols(n) : this.bedCols(n, p.size); p.job = { to, n, who, col: a <= b ? 0 : 1 }; } return no; }
  release(p) { p.job = null; }
  /** The box has been put down. */
  move(p, to = p.job.to, n = p.job.n) { if (p.job) p.col = p.job.col; p.job = null; p.where = to; p.n = n; p.seq = this.s.nextId++; this.emit('placed', { id: p.id, to, n }); }

  // ------------------------------------------------------------ storage: people put boxes on the IN lane, the shuttle does the rest
  cells(cold) { const used = new Set(this.at('store').map(p => p.n)), open = c => FILL.filter(i => this.s.racks[CELLS[i].bay] && !!RACKS[CELLS[i].bay].cold === c && !used.has(i)); return cold ? [...open(true), ...open(false)] : open(false); }
  /** Cells left for a chilled or an ordinary box, counting what's on its way up. */
  space(cold = false) { return this.cells(cold).length - this.s.packages.filter(p => p.where === 'lane' && p.n === IN || p.job?.to === 'lane' && p.job.n === IN).length; }
  cantRack(i) { const s = this.s, r = RACKS[i]; return s.racks[i] ? 'Built' : s.stage < r.stage ? `Needs the ${STAGES[r.stage].name}` : s.cash < r.cost ? `Costs $${r.cost}` : null; }
  buyRack(i) { if (this.cantRack(i)) return false; this.pay(-RACKS[i].cost, 'racks'); this.s.racks[i] = true; this.emit('room', { i }); return true; }
  /** What's in the racks and not called for yet, by district, most pressing first: [{ d, list, vol, due }]. */
  stock(cold) {
    const by = {}; for (const p of this.at('store')) if (p.out == null && !p.job && (cold === undefined || !!RACKS[CELLS[p.n].bay].cold === cold)) (by[p.d] ||= []).push(p);
    return Object.entries(by).map(([d, list]) => ({ d, list: list.sort((a, b) => a.due - b.due), vol: volume(list), due: Math.min(...list.map(p => p.due)) })).sort((a, b) => a.due - b.due);
  }
  /** Everything in a lane or on its way to it. */
  heading(n) { return this.s.packages.filter(p => p.where === 'lane' && p.n === n || p.job?.to === 'lane' && p.job.n === n || p.where === 'store' && p.out === n); }
  /** The lane for a district: one that already has nothing else in it, or an empty one. */
  laneFor(d) { const all = [...Array(this.stage.lanes).keys()].map(n => ({ n, has: this.heading(n) })); return (all.find(l => l.has.length && l.has.every(q => q.d === d) && volume(l.has) < 14) || all.find(l => !l.has.length))?.n; }
  /** Send boxes from the racks down to a lane, no more than a van holds. */
  fetch(list, n) { let v = volume(this.heading(n)), sent = 0; for (const p of list) if (p.where === 'store' && p.out == null && !p.job && v + SIZES[p.size].vol <= CARRIERS.van.cap) { v += SIZES[p.size].vol; p.out = n; sent++; } return sent; }
  /** The shuttle: one box at a time. hold and handy are set by the 3D layer, which knows when someone is in its way or a box has rolled to the end. */
  runShuttle(dt) {
    const s = this.s, j = s.shuttle; if (!this.stage.store) return;
    if (j) {
      if (this.hold) return; if ((j.t += dt * (1 + .25 * this.up('shuttle')) / 9) < 1) return;
      const p = this.find(j.id); s.shuttle = null; if (p && j.lane !== undefined) { p.out = null; this.move(p); } return;
    }
    const fits = p => Math.max(...layLane(...this.laneCols(p.out), p.size)) <= LANE_LEN, out = this.at('store').filter(p => p.out != null && fits(p)).sort((a, b) => a.due - b.due)[0];
    if (out) { const [a, b] = this.laneCols(out.out); out.job = { to: 'lane', n: out.out, who: 'shuttle', col: a <= b ? 0 : 1 }; s.shuttle = { id: out.id, cell: out.n, lane: out.out, t: 0 }; return; }
    const p = this.at('lane', IN)[0], cell = p && this.cells(p.cold)[0]; if (!p || cell === undefined || this.handy && !this.handy(p)) return;
    p.where = 'store'; p.n = cell; p.out = null; s.shuttle = { id: p.id, cell, t: 0 };
  }
  /** This box should wait upstairs: chilled, or not wanted for a while and either due tomorrow or heavy. */
  keep(p) { return !!this.stage.store && (p.cold && !!this.s.racks[5] || (p.svc === 'next' || heavy(p.size)) && p.svc !== 'rush' && p.due - this.s.time > SOON + 2 * HOUR); }
  /** Boxes come down by themselves twelve hours before they're due. With someone at the automation desk they also come down as soon as there's a full load, as long as a lane is left for what's on the floor. */
  restock() {
    const empty = () => [...Array(this.stage.lanes).keys()].filter(n => !this.heading(n).length).length;
    for (const g of this.stock()) { const late = g.due - this.s.time < SOON; if (!late && !(this.running && g.vol >= 8 && empty() > 1)) continue; const n = this.laneFor(g.d) ?? (late ? [...Array(this.stage.lanes).keys()].sort((a, b) => volume(this.heading(a)) - volume(this.heading(b)))[0] : undefined); if (n !== undefined) this.fetch(late ? g.list.filter(p => p.due - this.s.time < SOON + HOUR) : g.list, n); }
  }

  // ------------------------------------------------------------ vehicles
  /** What a round costs and how long it takes. A round in one district is two to four hours. Every further one adds an hour and the way there. */
  route(kind, list, v = {}) {
    const c = CARRIERS[kind], who = v.driver && this.mate(v.driver), trait = who ? TRAITS[who.trait] : {};
    let at = { x: 0, y: 0 }, km = 0, secs = 0, more = -1, was;
    const speed = c.speed * (who ? .82 + .035 * level(who) : 1) * (trait.speed || 1) * (v.owned ? 1 + .1 * this.room('workshop') : 1) * (this.s.storm > 0 ? .85 : 1);
    const wind = c.air ? 1.04 : 1.3 , cut = (1 - .2 * this.room('server')) * (trait.km || 1), stops = [];
    for (const p of [...list, { x: 0, y: 0 }]) {
      const d = DISTRICTS.find(d => d.id === p.d), leg = hyp(at, p) * wind * cut;
      km += leg; secs += leg / speed * (d?.slow?.[kind] || 1);
      if (p.d) { secs += 2; if (p.d !== was) { more++; was = p.d; } stops.push([secs, more]); }
      at = p;
    }
    const run = c.run * (1 - .3 * this.room('workshop'));
    const cost = v.owned ? km * run : c.fee + km * c.km + secs * c.sec;
    more = Math.max(0, more); const k = Math.min(.9, (2 + 2 * more) * HOUR / secs);
    return { km, secs: (2 + more) * HOUR + secs * k, cost: Math.round(cost), stops: stops.map(([t, m]) => (.5 + m) * HOUR + t * k) };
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
  /** Why a vehicle can't be hired, or null. */
  cantCall(kind) {
    if (this.berths(kind).every(n => this.s.docks[n])) return CARRIERS[kind].air ? 'No free pad' : 'Every dock is taken';
    return CARRIERS[kind].air && this.s.storm > 0 ? 'Grounded by the storm' : null;
  }
  /** Your vehicle that lives at a dock. */
  home(n) { return this.s.fleet.find(f => f.bay === n); }
  /** Who takes a vehicle of yours out: its driver, or you when it has none and you're free to. */
  driverOf(f, n) { const s = this.s; return !CARRIERS[f.kind].driver ? null : s.crew.some(m => m.id === f.driver) ? f.driver : (s.boss === 'driver' || s.boss === 'auto' && this.duty !== 'operator') && !this.away && !s.docks.some((v, i) => i !== n && v?.driver === 'you') ? 'you' : null; }
  /** Hire a vehicle, to load a lane if one is given. It takes a dock that isn't home to one of yours, if there is one. */
  call(kind, lane, dock) {
    if (this.cantCall(kind)) return -1;
    const s = this.s, open = this.berths(kind).filter(i => !s.docks[i]), n = dock ?? open.find(i => !this.home(i)) ?? open[0]; if (!open.includes(n)) return -1;
    s.docks[n] = { id: s.nextId++, kind, state: 'arriving', t: 4.5, owned: false, fleet: null, driver: null, lane: lane ?? null, mine: lane != null };
    this.emit('arrive', { n, kind });
    return n;
  }
  /** Your vehicles wait at their own dock and come back to it when a run is over, never before. */
  comeHome() {
    const s = this.s;
    for (const f of s.fleet) if (!f.busy && f.bay !== null && !s.docks[f.bay]) {
      s.docks[f.bay] = { id: s.nextId++, kind: f.kind, state: 'arriving', t: 4.5, owned: true, fleet: f.id, driver: this.driverOf(f, f.bay), lane: null, mine: false };
      this.emit('arrive', { n: f.bay, kind: f.kind });
    }
    s.docks.forEach((v, n) => { if (v?.owned) { const f = s.fleet.find(f => f.id === v.fleet); if (f) v.driver = this.driverOf(f, n); } });
  }
  /** Load this vehicle from a lane, from 'all', or stop (null). It holds until the vehicle leaves; mine means the desk won't change it. */
  order(n, lane) { const v = this.s.docks[n]; if (!v) return false; v.lane = lane; v.mine = true; return true; }
  /** Lanes the vehicle at a dock loads from. */
  lanesFor(n) { const lane = this.s.docks[n]?.lane ?? null; return lane === null ? [] : lane === 'all' ? this.openLanes(n) : lane < this.stage.lanes ? [lane] : []; }
  /** Every lane no other vehicle was given, starting with the district already aboard, then the fullest. */
  openLanes(n) {
    const s = this.s, last = this.at('dock', n).concat(s.packages.filter(p => p.job?.to === 'dock' && p.job.n === n)).at(-1)?.d, front = i => this.at('lane', i).find(p => !p.job), score = i => (front(i) && front(i).d === last ? 1e3 : 0) + volume(this.at('lane', i));
    return [...Array(this.stage.lanes).keys()].filter(i => !s.docks.some((v, o) => o !== n && v?.lane === i)).sort((a, b) => score(b) - score(a));
  }
  /** The next box from each of those lanes. */
  fronts(n, lanes = this.lanesFor(n)) { return lanes.map(i => this.at('lane', i).find(p => !p.job)).filter(Boolean); }
  /** Its lanes have nothing left for it and nothing on the way. */
  dry(n) { const lanes = this.lanesFor(n); return !this.fronts(n).length && !this.s.packages.some(p => p.job && (p.job.to === 'lane' && lanes.includes(p.job.n) || p.job.to === 'dock' && p.job.n === n)); }
  /** Rush boxes are aboard, and no more are coming. */
  hot(n) { const s = this.s, load = this.at('dock', n); return load.some(p => this.hurried(p)) && !s.packages.some(p => p.job?.to === 'dock' && p.job.n === n) && !this.at('floor').some(p => this.hurried(p) && !this.cant(p, 'dock', n)); }
  /** What's aboard, in the order it's delivered: rush first, then the way it went in. */
  drops(n) { const load = this.at('dock', n); return [...load.filter(p => this.hurried(p)), ...load.filter(p => !this.hurried(p))]; }
  /** Why a loaded vehicle is standing there waiting for a word: 'full', 'rush' (it can't wait), 'empty' (its lanes are), or null. */
  waiting(n) {
    const v = this.s.docks[n]; if (!v || this.cantSend(n)) return null;
    return this.full(n) ? 'full' : v.lane !== null && this.hot(n) ? 'rush' : v.lane !== null && this.dry(n) ? 'empty' : null;
  }
  /** The desk will send this one by itself. */
  handled(n, why) { const r = this.rule(n); return this.running && (r.send === 'empty' || r.send === 'full' && why !== 'empty'); }
  dismiss(n) {
    const v = this.s.docks[n];
    if (!v || v.owned || this.at('dock', n).length || this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return false;
    this.s.docks[n] = null;
    this.emit('leave', { n, id: v.id });
    return true;
  }
  cantSend(n) {
    const v = this.s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle';
    const load = this.drops(n);
    if (!load.length) return 'Nothing loaded';
    if (this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return 'Still loading';
    if (v.owned && CARRIERS[v.kind].driver && !v.driver) return 'Needs a driver';
    if (this.departure(this.route(v.kind, load, v).stops) > 0) return 'Leaves at 06:00';
    if (v.driver === 'you' && this.s.hands) return 'You’re driving this one, and you’re on your way';
    return CARRIERS[v.kind].air && this.s.storm > 0 ? 'Grounded by the storm' : null;
  }
  send(n) {
    if (this.cantSend(n)) return false;
    const s = this.s, v = s.docks[n], list = this.drops(n), r = this.route(v.kind, list, v);
    if (list.length > 3 && r.cost <= this.best(v.kind, list, v).cost) s.stats.neat++;
    if (v.kind === 'van' && volume(list) === CARRIERS.van.cap) s.stats.full++;
    const own = s.fleet.find(f => f.id === v.fleet); if (own) own.busy = true;
    this.pay(-r.cost, v.owned ? 'fuel' : 'courier'); // hire goes on account, so a broke player can still send the load that pays
    list.forEach((p, i) => { p.where = 'trip'; p.n = v.id; p.eta = r.stops[i]; });
    // one roll per trip, for the riskiest district on the route
    const ds = list.map(p => DISTRICTS.find(d => d.id === p.d)), hot = list.some(p => s.contracts.find(c => c.id === p.contract)?.shady);
    const who = this.mate(v.driver), calm = who ? TRAITS[who.trait].risk || 1 : 1;
    const ambush = .035 * Math.max(...ds.map(d => d.ambush || 0)) * calm, scan = ((hot ? .12 : .01) * Math.max(...ds.map(d => d.scan || 1)) + s.trace * .0025) * calm;
    const x = this.rnd(), ev = s.delivered < 6 ? null : x < ambush ? 'ambush' : x < ambush + scan ? 'scan' : null;
    s.trips.push({ ...v, t: 0, secs: r.secs, km: r.km, cost: r.cost, load: list.length, ev, evAt: r.stops[0] * .7, hold: 0 });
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
    const term = c?.term && s.terms.find(t => t.id === c.term);
    if (term && ++term.got === term.perDay) { this.pay(term.bonus, 'term'); s.stats.days++; s.streak++; s.stats.streak = Math.max(s.stats.streak, s.streak); this.emit('quota', { client: term.client, bonus: term.bonus, day: term.day, days: term.days }); }
    this.emit('delivered', w);
    if (c?.shady) s.trace = Math.min(100, s.trace + 4);
    this.closeOut(c);
  }
  closeOut(c) {
    if (!c || --c.left > 0) return;
    this.s.contracts.splice(this.s.contracts.indexOf(c), 1);
    const s = this.s;
    if (c.term) return;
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
  grow() { if (this.cantGrow()) return false; const s = this.s; this.pay(-STAGES[s.stage + 1].cost, 'building'); s.stage++; s.rooms[OFFICE] = 'office'; s.racks[0] = true; while (s.docks.length < this.stage.docks + (this.stage.pads || 0)) s.docks.push(null); this.emit('stage', { stage: s.stage }); return true; }
  buyEquip(k) { const s = this.s; if (s.equip[k] || s.cash < EQUIP[k].cost) return false; this.pay(-EQUIP[k].cost, 'equipment'); s.equip[k] = true; this.emit('equip', { k }); return true; }
  upCost(k) { return Math.round(UPGRADES[k].cost * 1.75 ** this.up(k)); }
  buyUp(k) { if (this.up(k) >= UPGRADES[k].max || this.s.cash < this.upCost(k)) return false; this.pay(-this.upCost(k), 'upgrade'); this.s.up[k] = this.up(k) + 1; this.refill(); return true; }
  setRoom(i, k) {
    const s = this.s, had = s.rooms[i];
    if (i === OFFICE || k === 'office' || i >= (this.stage.rooms || 0) || (k && (s.rooms.includes(k) || s.cash < ROOMS[k].cost))) return false;
    if (had) this.pay(Math.round(ROOMS[had].cost * .5), 'sold');
    if (k) this.pay(-ROOMS[k].cost, 'room');
    s.rooms[i] = k || null;
    this.emit('room', { i });
    return true;
  }
  beside(i) { return [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i - 3, i + 3].filter(j => j >= 0 && this.s.rooms[j]); }
  /** 1 if you have this unit, else 0. */
  room(k) { return this.s.rooms.includes(k) ? 1 : 0; }

  // ------------------------------------------------------------ people and fleet
  recruit() {
    const s = this.s, taken = new Set(s.crew.map(m => m.name));
    s.applicants = [0, 1, 2].map(i => {
      const name = this.pick(NAMES.filter(n => !taken.has(n)));
      taken.add(name);
      const gap = s.rooms.includes('dispatch') && !this.crew('operator').length, role = i === 0 ? this.pick(['sorter', 'loader']) : i === 1 ? 'driver' : gap ? 'operator' : this.pick(['sorter', 'loader', 'sales', 'manager']);
      const m = { id: s.nextId++, name, role, knack: role, trait: this.pick(Object.keys(TRAITS)), skill: Math.round(this.between(1, 2.6 + s.stage * 1.6) * 10) / 10, mood: 80, look: Math.floor(this.rnd() * 6) };
      m.wage = this.ask(m);
      return m;
    });
  }
  /** The scale for the job and grade. Nobody earns more than the top of it. */
  ask(m) { return Math.round(JOBS[m.role].pay[grade(m)] * (1 - .15 * this.room('lounge'))); }
  get places() { return 4 + this.s.stage * 4; }
  cantTake(role) { if (role === 'operator' && !this.s.rooms.includes('dispatch')) return 'Build an automation desk first'; const max = JOBS[role].max[this.s.stage]; return this.crew(role).length >= max ? `Only ${max} here for now` : null; }
  hire(id) {
    const s = this.s, i = s.applicants.findIndex(m => m.id === id);
    if (i < 0 || s.stage < 1 || s.crew.length >= this.places || this.cantTake(s.applicants[i].role)) return false;
    const m = s.applicants.splice(i, 1)[0];
    s.crew.push(m);
    const f = m.role === 'driver' && s.fleet.find(f => CARRIERS[f.kind].driver && !s.crew.some(c => c.id === f.driver));
    if (f) f.driver = m.id;
    this.emit('hired', { id: m.id });
    return true;
  }
  /** Give someone another job, on that job's pay. */
  assignJob(id, role) {
    const s = this.s, m = s.crew.find(m => m.id === id);
    if (!m || m.role === role || this.cantTake(role) || s.fleet.some(f => f.driver === id && f.busy)) return false;
    for (const f of s.fleet) if (f.driver === id) f.driver = null;
    for (const p of s.packages) if (p.job?.who === id) p.job = null;
    m.role = role; m.wage = this.ask(m);
    const f = role === 'driver' && s.fleet.find(f => CARRIERS[f.kind].driver && !s.crew.some(c => c.id === f.driver)); if (f) f.driver = id;
    this.emit('job', { id });
    return true;
  }
  raise(id) { const m = this.s.crew.find(m => m.id === id); if (!m) return; const to = this.ask(m); if (m.wage >= to) return; m.wage = to; m.mood = Math.min(100, m.mood + 18); }
  fire(id, quit) { const s = this.s, i = s.crew.findIndex(m => m.id === id); if (i < 0) return; const m = s.crew.splice(i, 1)[0]; for (const f of s.fleet) if (f.driver === id) f.driver = null; for (const p of s.packages) if (p.job?.who === id) p.job = null; this.emit(quit ? 'quit' : 'fired', { id, name: m.name }); }
  assign(fleetId, crewId) { const f = this.s.fleet.find(f => f.id === fleetId); if (!f || f.busy || this.s.fleet.some(g => g.driver === crewId && g.busy)) return false; for (const g of this.s.fleet) if (g.driver === crewId) g.driver = f.driver; f.driver = crewId; return true; }
  /** One dock always stays free for hired vehicles, so docks set how many you can own. */
  cantBuy(kind) {
    const s = this.s, c = CARRIERS[kind]; if (s.stage < c.stage) return `Opens at ${STAGES[c.stage].name}`;
    const all = this.berths(kind), air = c.air ? 'pad' : 'dock'; if (all.filter(n => this.home(n)).length >= all.length - 1) return STAGES[s.stage + 1] ? `No ${air} for it. ${STAGES[s.stage + 1].name} adds one` : `No ${air} for it`;
    return s.cash < c.price ? `Costs $${c.price}` : null;
  }
  buyVehicle(kind) {
    const s = this.s, c = CARRIERS[kind]; if (this.cantBuy(kind)) return false;
    this.pay(-c.price, 'vehicle');
    const spare = c.driver && s.crew.find(m => m.role === 'driver' && !s.fleet.some(f => f.driver === m.id));
    s.fleet.push({ id: s.nextId++, kind, driver: spare ? spare.id : null, busy: false, km: 0, bay: this.berths(kind).slice(1).find(n => !this.home(n)) }); // the first is the free one
    return true;
  }
  /** Half its price back. Not while it's out or has boxes in it. */
  sellVehicle(id) {
    const s = this.s, f = s.fleet.find(f => f.id === id), n = s.docks.findIndex(v => v?.fleet === id); if (!f || f.busy) return false;
    if (n >= 0) { if (this.at('dock', n).length || s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return false; const v = s.docks[n]; s.docks[n] = null; this.emit('leave', { n, id: v.id }); }
    s.fleet.splice(s.fleet.indexOf(f), 1); this.pay(CARRIERS[f.kind].price / 2, 'vehicle'); return true;
  }
  /** Seconds until a vehicle of yours is back from its run, or 0. */
  backIn(f) { const t = this.s.trips.find(t => t.fleet === f.id); return t ? t.secs - t.t : 0; }
  learn(id, n) {
    const m = this.s.crew.find(m => m.id === id); if (!m) return;
    const was = grade(m); m.skill = Math.min(10, m.skill + n * (TRAITS[m.trait].xp || 1) / (1 + m.skill * .35));
    if (m.role !== m.knack && (m.trained = (m.trained || 0) + n) > .6) { m.knack = m.role; m.trained = 0; this.emit('trained', { name: m.name, role: m.role }); } // they pick the new trade up in time
    if (grade(m) > was) this.emit('grade', { name: m.name, grade: GRADES[grade(m)][0] });
  }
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
  /** Next box for someone on the floor: their own job first, then the other one. rush keeps to boxes that can't wait. */
  chore(who, role = 'loader', rush = false) {
    return role === 'sorter' ? this.sortNext(who, rush) || this.loadNext(who, rush) : this.loadNext(who, rush) || this.sortNext(who, rush);
  }
  hurried(p) { return !!this.s.contracts.find(c => c.id === p.contract)?.rush; }
  loadNext(who, rush) {
    const s = this.s, hot = this.at('floor').filter(p => !p.job && this.hurried(p));
    // a rush box skips the lanes and goes straight aboard whatever has orders to load
    for (const p of hot) for (let n = 0; n < s.docks.length; n++) if (s.docks[n] && s.docks[n].lane !== null && !(this.pad(n) && s.packages.some(q => q.job?.to === 'dock' && this.pad(q.job.n))) && !this.claim(p, 'dock', n, who)) return p;
    for (let n = 0; n < s.docks.length; n++) {
      const v = s.docks[n];
      if (v?.state !== 'ready' || this.pad(n) && s.packages.some(p => p.job?.to === 'dock' && this.pad(p.job.n))) continue; // one at a time in the lift
      for (const p of this.fronts(n)) if ((!rush || this.at('lane', p.n).some(q => this.hurried(q))) && !this.claim(p, 'dock', n, who)) return p;
    }
    return null;
  }
  sortNext(who, rush) {
    const s = this.s, first = p => p.due - (this.hurried(p) ? 1e4 : 0);
    for (const p of this.at('floor').filter(p => !p.job && (this.hurried(p) ? !this.running : !rush)).sort((a, b) => first(a) - first(b))) {
      if (this.keep(p) && !this.claim(p, 'lane', IN, who)) return p; // it can wait upstairs
      const lanes = [...Array(this.stage.lanes).keys()].map(n => ({ n, has: this.heading(n) }));
      const go = lanes.find(l => l.has.length && l.has.every(q => q.d === p.d) && !this.cant(p, 'lane', l.n)) || lanes.find(l => !l.has.length);
      if (go && !this.claim(p, 'lane', go.n, who) || !go && this.stage.store && p.svc !== 'rush' && !this.claim(p, 'lane', IN, who)) return p;
    }
    return null;
  }
  options() { return Object.keys(CARRIERS).filter(k => this.s.stage >= (CARRIERS[k].air ? 1 : 0)).map(kind => ({ kind })); } // everything that can be hired
  /** Tips a load would bring, less anything lost to being overdue. */
  extra(load, stops, wait) { wait = this.departure(stops, wait); return load.reduce((n, p, i) => n + this.worth(p, this.s.time + wait + stops[i]).all - p.pay, 0); }
  /** The best paid way to move the front of a lane, per box. only: consider just these. */
  advise(list, only = () => true) {
    let win = null;
    for (const o of this.options()) {
      if (!only(o) || this.cantCall(o.kind)) continue;
      const load = [];
      for (const p of list) { if (!fits(o.kind, p.size) || !holds(o.kind, [...load, p])) break; load.push(p); }
      if (!load.length) continue;
      const r = this.route(o.kind, load, o), extra = this.extra(load, r.stops, 12 + load.length * 6);
      const score = (r.cost - extra) / load.length;
      if (!win || score < win.score) win = { ...o, load: load.length, cost: r.cost, score };
    }
    return win;
  }
  /** Nothing more fits, whoever is loading. */
  full(n) {
    const v = this.s.docks[n], load = this.at('dock', n), next = this.fronts(n), room = CARRIERS[v.kind].cap - volume(load);
    return room <= 0 || next.length > 0 && next.every(p => !holds(v.kind, [...load, p]) || !fits(v.kind, p.size));
  }
  /** A manager signs what fits, pays what's due and settles trouble on the road. When you cover the job you only sign. */
  manage(dt) {
    const s = this.s, own = this.crew('manager')[0], m = own || (this.duty === 'manager' && s.upstairs && s.set.sign && BOSS); if (!m) return;
    if ((s.desk = (s.desk || 0) - dt) > 0) return;
    s.desk = 12 - .7 * level(m);
    if (own && s.event) { this.answer(s.event.fee < Math.max(60, s.cash * .2) ? 'pay' : 'reroute'); this.learn(m.id, .1); return; }
    const due = own && s.crew.find(c => c.wage < this.ask(c)); if (due && s.cash > 300) { this.raise(due.id); this.emit('raised', { name: due.name, wage: due.wage }); return; }
    if (!s.set.sign || this.at('floor').length > this.stage.slots * .4) return;
    const each = o => o.pay / o.items.length, o = s.offers.filter(o => !o.shady && !this.blocked(o)).sort((a, b) => each(b) - each(a))[0];
    if (o) { this.accept(o.id); this.emit('signed', { client: o.client }); this.learn(m.id, .06); }
  }
  /** The automation desk works through the docks you set up. */
  automate(dt) {
    const s = this.s, on = this.running; if (on !== !!s.auto) { s.auto = on; this.emit('auto', { on }); }
    if (!on || (s.think = (s.think || 0) - dt * this.room('dispatch') * (.7 + .08 * (this.skill('operator') || BOSS.skill)) * (this.beside(s.rooms.indexOf('dispatch')).some(j => s.rooms[j] === 'server') ? 2 : 1)) > 0) return;
    s.think = 3; this.restock(); const op = this.crew('operator')[0], did = () => op && this.learn(op.id, .05);
    s.docks.forEach((v, n) => {
      const r = this.rule(n);
      if (v) {
        if (v.state !== 'ready') return; const why = this.waiting(n);
        if (why && this.handled(n, why) && this.send(n)) return did();
        const bare = !this.at('dock', n).length && !s.packages.some(p => p.job?.to === 'dock' && p.job.n === n);
        if (r.load && !v.mine && (v.lane === null || bare && (this.dry(n) || this.full(n)))) v.lane = r.load === 'all' ? 'all' : this.fronts(n, this.openLanes(n)).find(p => fits(v.kind, p.size))?.n ?? v.lane;
        if (r.load && r.call && !v.mine && bare && this.full(n)) this.dismiss(n); // called for a box that has since gone, and too small for the next
        return;
      }
      const hot = this.at('floor').filter(p => !p.job && this.hurried(p) && !s.docks.some(v => v && v.lane !== null && !this.at('dock', s.docks.indexOf(v)).length));
      const front = r.load && r.call && !this.home(n) && (hot[0] || this.fronts(n, this.openLanes(n))[0]); if (!front) return; // your own comes back by itself
      const list = hot[0] ? hot.filter(p => p.d === front.d) : this.at('lane', front.n), more = this.at('floor').some(p => p.d === front.d), urgent = Math.min(...list.map(p => p.due)) - s.time < 6 * HOUR;
      if (volume(list) < 8 && more && !urgent) return;
      const a = this.advise(list, o => this.berths(o.kind).includes(n) && (r.call === 'best' || o.kind === r.call));
      if (a && this.call(a.kind, r.load === 'all' || hot[0] ? 'all' : front.n, n) >= 0) { s.docks[n].mine = false; did(); }
    });
  }

  // ------------------------------------------------------------ clock
  tick(dt) {
    const s = this.s, was = Math.floor(s.time / SHIFT);
    s.time += dt; if (this.shut !== !!s.shut) { s.shut = this.shut; this.emit('night', { on: s.shut }); }
    if (Math.floor(s.time / SHIFT) > was) this.payday();
    s.trace = Math.max(0, s.trace - dt * .06 * (1 + .4 * this.up('clean')));
    if ((s.weatherIn -= dt) <= 0) { s.storm = s.storm > 0 ? 0 : 1; s.weatherIn = s.storm ? this.between(45, 80) : this.between(150, 300); s.drizzle = 45; this.emit('weather', { storm: s.storm }); }
    if (!s.storm && s.drizzle > 0) s.drizzle -= dt;
    for (const o of [...s.offers]) if ((o.ttl -= dt) <= 0 || o.svc === 'rush' && !this.rushing) { s.offers.splice(s.offers.indexOf(o), 1); s.offerIn = Math.max(s.offerIn, 3); }
    if (s.offers.length < this.board && (s.offerIn -= dt * (1 + .04 * this.skill('sales') + (s.upstairs ? .25 : 0))) <= 0) { s.offers.push(this.makeOffer()); s.offerIn = 14; }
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
    for (const p of s.packages) if (p.cold && (p.where !== 'store' || !RACKS[CELLS[p.n].bay].cold) && p.where !== 'trip') p.warm = (p.warm || 0) + dt;
    this.runShuttle(dt); if ((s.look = (s.look || 0) - dt) <= 0) { s.look = 2; this.restock(); }
    this.comeHome(); this.runTerms(dt); this.manage(dt); this.automate(dt);
  }
}

/** Two columns of small boxes, or one big box across both. Returns the new column lengths. */
export function layLane(a, b, size, col = a <= b ? 0 : 1, wide = 1.2) {
  const d = SIZES[size].dims[2] + .06;
  if (SIZES[size].dims[0] * 2 + .05 > wide) { const m = Math.max(a, b) + d; return [m, m]; }
  return col === 0 ? [a + d, b] : [a, b + d];
}

/** Boxes going into a vehicle one by one: small ones on the upper deck while there's room, if it has one. */
export function decks(wide, top = 0) {
  let up = [0, 0], low = [0, 0]; const lift = (size, col) => { const t = size !== 'XL' && layLane(...up, size, col, wide); return t && Math.max(...t) <= top ? t : null; };
  return { next: size => lift(size) ? up : low, add(size, col) { const t = lift(size, col), was = t ? up : low; if (t) up = t; else low = layLane(...low, size, col, wide); return { up: !!t, was }; } };
}

/** Plays by the rules at walking pace, for tests. sloppy sends boxes in whatever order they landed. */
export function autoplay(sim, bot) {
  const s = sim.s, step = (secs, then) => { bot.busy = secs; bot.then = then; };
  if (bot.busy > 0) return;
  if (bot.then) { const f = bot.then; bot.then = null; f(); return; }
  if (s.event) sim.answer(s.cash > s.event.fee ? 'pay' : 'reroute');
  if (!bot.solo && !sim.cantGrow()) sim.grow();
  for (const k in EQUIP) if (s.cash > EQUIP[k].cost * 1.3) sim.buyEquip(k);
  for (const k in UPGRADES) if (s.cash > sim.upCost(k) * 3 && s.cash - sim.upCost(k) > 150) sim.buyUp(k);
  for (const m of s.crew) if (m.wage < sim.ask(m) && s.cash > 400) sim.raise(m.id);
  if (s.stage > 0 && s.cash > 900) {
    for (const m of [...s.applicants]) if (m.role !== 'driver' || s.fleet.some(f => CARRIERS[f.kind].driver && !f.driver)) sim.hire(m.id);
    sim.buyVehicle(s.fleet.length ? 'van' : 'bike');
  }
  RACKS.forEach((r, i) => { if (s.cash > r.cost * 2.5) sim.buyRack(i); });
  if (!sim.running) for (const g of sim.stock()) if (g.vol >= 8) { const n = sim.laneFor(g.d); if (n !== undefined) sim.fetch(g.list, n); }
  if (s.stage > 0 && s.cash > 2600) ['dispatch', 'server'].forEach((k, i) => { if (!s.rooms[i]) sim.setRoom(i, k); });
  if (sim.running) s.docks.forEach((v, n) => Object.assign(sim.rule(n), { load: 'all', call: 'best', send: 'empty' }));
  if (s.deals.length && sim.sign(s.deals[0].id)) return step(3);
  const offer = s.offers.filter(o => !sim.blocked(o)).sort((a, b) => b.pay / b.items.length - a.pay / a.items.length)[0];
  if (offer && sim.at('floor').length < sim.stage.slots * .4) { sim.accept(offer.id); return step(3); }
  const pace = p => (SIZES[p.size].need ? 13 : 9) + (p.job.to === 'dock' && sim.pad(p.job.n) ? 16 : 0); // the lift takes a while
  if (sim.running) { const p = sim.sortNext('you') || sim.loadNext('you'); return p ? step(pace(p), () => p.job && sim.move(p)) : step(1); }
  const floor = sim.at('floor').filter(p => !p.job).sort((a, b) => sim.hurried(b) - sim.hurried(a)), lanes = sim.at('lane').filter(p => !p.job && p.n !== IN);
  if (sim.staffed) { // the crew sorts and loads, so this only gives orders
    const p = sim.loadNext('you') || sim.sortNext('you'); if (p) return step(pace(p), () => p.job && sim.move(p));
    s.docks.forEach((v, n) => { if (v?.state !== 'ready') return; if (sim.waiting(n) && !(lanes.length && sim.waiting(n) === 'empty')) sim.send(n); else if (v.lane === null && lanes.length) sim.order(n, 'all'); else if (!sim.at('dock', n).length && !lanes.length) sim.dismiss(n); });
    const hot = floor.filter(p => sim.hurried(p)); if ((lanes.length > 3 || hot.length) && s.docks.includes(null)) { const a = sim.advise(hot.length ? hot : sim.at('lane', lanes[0].n)); if (a) sim.call(a.kind, 'all'); }
    return step(2);
  }
  for (const [n, v] of s.docks.entries()) if (v?.state === 'ready') {
    const pool = bot.sloppy ? floor : floor.filter(p => p.d === (sim.at('dock', n)[0] || floor[0])?.d), p = pool.find(p => !sim.cant(p, 'dock', n));
    if (p) { sim.claim(p, 'dock', n); return step(SIZES[p.size].need ? 11 : 8, () => sim.move(p)); }
    if (sim.send(n) || sim.dismiss(n)) return step(1);
  }
  if (floor.length && s.docks.includes(null) && !s.docks.some(v => v && !v.owned)) {
    const near = floor.filter(p => p.d === floor[0].d), a = sim.advise(bot.sloppy ? floor : near);
    if (a) { sim.call(a.kind); return step(5); }
  }
  step(1);
}

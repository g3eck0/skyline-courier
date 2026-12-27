// Night Shift rules. No graphics here: the 3D layer moves the people and calls move() when a box is actually put down.
export const DAY = 1440;       // seconds from one midnight to the next
export const SHIFT = DAY / 4;  // seconds in a shift, and between paydays
export const MIN = 1440 / DAY; // game minutes per second
export const HOUR = DAY / 24, OPEN = 6, CLOSE = 18; // the delivery window: people only receive boxes between these hours
export const IN = 5, OUT = 17; // the day crew works from five to five and the night shift the other half. Drivers keep to the delivery window. You never stop
export const SOON = HOUR / 2; // one of your own that's back within this is worth waiting for
export const NEAR = 6 * HOUR; // a box due within this that no vehicle is meant to take becomes a priority box: an hour or two to load it and up to four on the road
export const START = 11 * HOUR; // the clock's zero is six in the evening. A new company starts at five in the morning, an hour before the delivery window opens
const NIGHT = 'Delivery window opens at 06:00', LOADING = 'Still loading';
const RUSH = 120 / MIN, WARM = 160, RIDE = 5, BACK = 2.5, FLOW = 10; // seconds for a rush job, until a chilled box has lost its whole tip, for a goods lift with boxes and coming back empty; and the places in a goods lift and on a belt of its shortest kind, together
// what a contract promises. pay and tip multiply the going rate. A late rush pays half
export const SERVICES = {
  rush: { name: '2-hour rush', short: 'Rush', pay: 1.7, tip: 1 },
  same: { name: 'Same day', short: 'Today', pay: 1.1, tip: .5 },
  next: { name: 'Next day', short: 'Tomorrow', pay: .85, tip: 0 },
  std: { name: 'Standard, 1–3 days', short: 'Standard', pay: .7, tip: 0 },
};
// bays of racking on the first floor: how many cells wide and high, and the stage they need. One box to a cell. light: the aisle is too narrow for lifting gear. Places are in layout.js
export const RACKS = [
  { name: 'Rack A', n: 5, h: 3, cost: 0, stage: 1 }, { name: 'Rack B', n: 5, h: 3, cost: 700, stage: 1 }, { name: 'Rack C', n: 4, h: 2, cost: 1000, stage: 1, light: true },
  { name: 'Rack D', n: 3, h: 3, cost: 2800, stage: 2 }, { name: 'Rack E', n: 4, h: 2, cost: 2800, stage: 2, light: true }, { name: 'Cold store', n: 4, h: 2, cost: 1900, stage: 1, cold: true, light: true },
  { name: 'Rack F', n: 3, h: 3, cost: 3200, stage: 2 }, { name: 'Rack G', n: 3, h: 3, cost: 3600, stage: 2 }, { name: 'Rack H', n: 4, h: 3, cost: 5200, stage: 2 }, { name: 'Rack I', n: 4, h: 3, cost: 6000, stage: 2 },
];
/** Every cell as { bay, k: place along it, h: shelf }. Heavy boxes only go on the bottom shelf. */
export const CELLS = RACKS.flatMap((r, bay) => Array.from({ length: r.n * r.h }, (_, i) => ({ bay, k: i % r.n, h: Math.floor(i / r.n) })));
const REACH = [1, 2, 0]; // light boxes take the shelves at hand height first and leave the bottom for the heavy ones
// places on the belt of a goods lift (two wide, three rows and up to seven, of which the lift takes two at a time) and on a dock's floor bay (three by two), back row first, and what a big box covers. Light boxes go on and off a belt at its open side, in the odd places: the belt moves them over to the even ones and back. Freight on a belt and everything on a bay is handled from the front, so it only goes where nothing stands before it, and the front one leaves first
const LIGHT = Array.from({ length: 14 }, (_, i) => [i]);
/** The same-day area on the ground: two rows back to back, each used like the back row of a dock's floor bay. They're numbered on from the docks. Heavy boxes only go in the first, where a lifter can get at them. */
export const TODAY = [8, 9];
const SPOTS = {
  lift: { S: LIGHT, M: LIGHT, L: [0, 2, 4, 6, 8, 10, 12].map(i => [i, i + 1]), XL: [0, 2, 4, 6, 8, 10].map(i => [i, i + 1, i + 2, i + 3]) },
  bay: { S: [[0], [1], [2], [3], [4], [5]], M: [[0], [1], [2], [3], [4], [5]], L: [[0], [1], [2], [3], [4], [5]], XL: [[0, 1, 3, 4], [1, 2, 4, 5]] },
};

// dims are width, height, depth in metres. need = equipment that must be owned before such a contract can be taken
export const SIZES = {
  S: { name: 'Parcel', vol: 1, dims: [.34, .26, .28], kg: [1, 5], pay: 38 },
  M: { name: 'Carton', vol: 2, dims: [.5, .36, .4], kg: [5, 14], pay: 64 },
  L: { name: 'Crate', vol: 4, dims: [.72, .62, .62], kg: [35, 70], pay: 135, need: 'dolly' },
  XL: { name: 'Freight', vol: 8, dims: [1.0, .85, .9], kg: [140, 280], pay: 260, need: 'grav' },
};
/** Which of the two drop areas a place on the floor is in, each with its own door: 0 at the back, 1 at the front. */
export const area = n => Math.floor(n / 3) % 2;
/** Too big for one person. */
export const heavy = size => !!SIZES[size].need;
const RANK = ['S', 'M', 'L', 'XL'];
export const EQUIP = {
  dolly: { name: 'Grav-clamp', cost: 220, text: 'Grips and floats crates up to 70 kg. Opens crate contracts. Comes as a pair, one for each floor.' },
  grav: { name: 'Freight rig', cost: 1900, text: 'A bigger clamp for freight up to 280 kg. Opens freight contracts. Comes as a pair, one for each floor.' },
};
// x, y in km from the garage. slow: time multiplier per vehicle
export const DISTRICTS = [
  { id: 'strip', name: 'Neon Strip', tag: 'NS', x: 1.5, y: .6, stage: 0, pay: 1, slow: { van: 1.35 }, text: 'Close by. Vans crawl through the crowds.', color: '#f0592b' },
  { id: 'stacks', name: 'Kowloon Stacks', tag: 'KS', x: -1.3, y: 1.5, stage: 0, pay: 1.05, slow: { van: 1.5, android: .8 }, text: 'Stairwells and alleys. Good for bikes and androids.', color: '#2fb3a6' },
  { id: 'docks', name: 'Drydocks', tag: 'DD', x: 2.7, y: -1.9, stage: 0, pay: 1.1, scan: 2, text: 'Customs scanners. Risky for hot cargo.', color: '#f2b233' },
  { id: 'rust', name: 'Rustyards', tag: 'RY', x: -3.1, y: -1.5, stage: 1, pay: 1.3, ambush: 3, text: 'Good pay, bad neighbours. Ambushes.', color: '#b5303a' },
  { id: 'crown', name: 'Arcology Crown', tag: 'AC', x: .8, y: 3.9, stage: 2, pay: 1.7, slow: { drone: .75 }, text: 'Rich and far away. Air traffic gets priority.', color: '#8f6bb8' },
];
/** Where hired vehicles go back to after their last drop, in km from home. */
export const HIRE = { name: 'Comet Hire', x: -1.1, y: -.6 };
// top: metres of upper deck. freight: pieces that fit on the floor. fee, km and sec are hire prices. own is the running cost per km once it's yours
export const CARRIERS = {
  bike: { name: 'Bike courier', own: 'Hoverbike', cap: 4, max: 'M', speed: .16, fee: 9, km: 2.1, sec: .2, wide: .8, run: .5, price: 900, stage: 1, driver: true, text: 'Cheap and quick. Four small parcels.' },
  van: { name: 'Van courier', own: 'Hover-van', cap: 24, top: 3.3, freight: 3, max: 'XL', speed: .125, fee: 26, km: 3.3, sec: .32, wide: 1.4, run: 1.1, price: 4800, stage: 1, driver: true, text: 'Two decks, room for anything. Only pays off when full.' },
  drone: { name: 'Drone', own: 'Cargo drone', cap: 4, max: 'M', speed: .3, fee: 12, km: 1.3, sec: .2, wide: .74, run: .35, price: 3800, stage: 1, air: true, text: 'Flies from the roof, straight and fast. Grounded in storms, and wears out until it’s serviced.' },
  android: { name: 'Android', own: 'Porter android', cap: 8, max: 'L', speed: .085, fee: 15, km: 1.2, sec: .18, wide: 1.2, run: .3, price: 4200, stage: 1, text: 'Slow, strong and cheap. Slow means smaller tips.' },
};
// speed: how many times as fast time can run from that stage on
export const STAGES = [
  { name: 'Garage', speed: 3, slots: 12, cost: 0, need: 0, text: 'One room, one dock, one of you.', terms: 1 },
  { name: 'Shopfront', speed: 5, store: true, slots: 18, cost: 1000, need: 30, terms: 2, text: 'Racks upstairs with two goods lifts and a warehouse worker. After that you can hire staff and buy docks, drone pads, an office floor and your own vehicles.' },
  { name: 'Depot', speed: 10, store: true, slots: 24, cost: 18000, need: 450, terms: 3, text: 'Room for more racks, a second office floor and a bigger crew, a third fixed-term contract and jobs in the Arcology Crown.' },
];
/** What's bought one at a time: the price of each next one and the stage it needs. The save counts them under the same names. */
export const PARTS = {
  yard: { name: 'Dock', cost: [0, 1900, 7200, 11200, 16000, 21600], stage: [0, 1, 1, 2, 2, 2], text: 'One more vehicle at a time, or a place for one of your own.' },
  pads: { name: 'Drone pad', cost: [5500, 11000], stage: [1, 1], text: 'A place on the roof for one drone of your own.' },
  floors: { name: 'Office floor', cost: [3800, 14000], stage: [1, 2], text: 'Room for six units. The first comes with your office, where sales reps and a manager work.' },
  belt: { name: 'Longer belts', cost: [1600, 5500, 9000, 13500], stage: [1, 2, 2, 2], text: 'One more row on the belts of both goods lifts, upstairs and down. That holds two more light boxes, and leaves more room to work side by side.' },
  cart0: { name: 'Floor trolley', cost: [350, 1400], stage: [0, 1], text: 'Whoever is sorting or loading pushes it along. Takes six light boxes at once.' },
  cart1: { name: 'Rack trolley', cost: [700, 1800], stage: [1, 1], text: 'The same for whoever fills and picks from the racks.' },
  // the first of each comes as a pair from EQUIP, one for either floor
  dolly0: { name: 'Floor grav-clamp', gear: 'dolly', cost: [220, 300, 600], stage: [0, 1, 1], text: 'For crates on the ground floor. With another one, two people can move them at once.' },
  dolly1: { name: 'Rack grav-clamp', gear: 'dolly', cost: [220, 300, 600], stage: [0, 1, 1], text: 'For crates among the racks.' },
  grav0: { name: 'Floor freight rig', gear: 'grav', cost: [1900, 1900, 3400], stage: [0, 1, 1], text: 'For freight on the ground floor. With another one, two people can move it at once.' },
  grav1: { name: 'Rack freight rig', gear: 'grav', cost: [1900, 1900, 3400], stage: [0, 1, 1], text: 'For freight among the racks.' },
  droid: { name: 'Android agency', cost: [3200], stage: [1], text: 'Lets you hire porter androids, and buy your own.' },
};
/** Seconds a vehicle takes to pull in. Androids come on foot. */
export const arriving = kind => kind === 'android' ? 11 : 4.5;
export const YARD = 6, PADS = 2, WAIT = 3, CART = 6, TIRED = 50; // docks are numbered: six in the yard, then the pads. WAIT: spaces on the street for your own vehicles while a hired one is at their dock. A trolley holds six boxes. Wear at which a drone gets a service
export const OFFICE = 2; // the room that comes with the Shopfront and can't be swapped
export const ROOMS = {
  office: { name: 'Your office', cost: 0, text: 'Where you, sales and management work.' },
  server: { name: 'Server room', cost: 3200, max: 2, text: 'Route software. Trips are driven 20% shorter. A second one adds half as much.' },
  lounge: { name: 'Crew lounge', cost: 1400, max: 2, text: 'Idle crew rest here, up to three at a time, next to the office where their lift stops. Staff ask for 15% less pay and cheer up faster. A second one adds half as much.' },
  workshop: { name: 'Workshop', cost: 2600, max: 2, text: 'Your own vehicles run 30% cheaper and 10% faster. Drones are serviced from here. A second one adds half as much.' },
  dispatch: { name: 'Automation desk', cost: 4200, text: 'Gives each dock a standing order, hires for it and sends by the rules you set. Only runs with someone at it. Twice as quick beside a server room.' },
};
const GONE = { generator: 500, cooler: 350 }; // units that no longer exist, paid back in full to old saves
export const UPGRADES = {
  grip: { name: 'Grip gloves', cost: 60, max: 6, text: 'Pick up and put down 12% faster.' },
  boots: { name: 'Mag boots', cost: 70, max: 6, text: 'Walk 10% faster.' },
  haggle: { name: 'Haggling', cost: 120, max: 8, text: 'Contracts pay 4% more.' },
  broker: { name: 'Data broker', cost: 200, max: 3, text: 'One more contract on the board.' },
  lift: { name: 'Lift motors', cost: 160, max: 4, text: 'Goods lifts travel 25% faster.' },
  clean: { name: 'Clean plates', cost: 260, max: 4, text: 'Police trace fades 40% faster.' },
};
// what each job does, how many you can have on each shift at each stage, and what it pays from trainee to expert. day: there are none on the night shift
export const JOBS = {
  sorter: { name: 'Sorting', one: 'Sorter', max: [0, 2, 2], pay: [38, 48, 60, 74, 90], text: 'Scans every box that comes in, the closest one first, and takes it where it has to go: to the dock whose vehicle wants it, to the same-day area if it’s due today, or else into the lift up to the racks. Helps load when the floor is clear.' },
  warehouse: { name: 'Warehouse', one: 'Warehouse worker', max: [0, 2, 3], pay: [38, 48, 60, 74, 90], text: 'Takes boxes out of the lift and puts them in the racks, zone by zone. Helps the loaders pick and load when the lift is empty.' },
  loader: { name: 'Loading', one: 'Loader', max: [0, 3, 4], pay: [38, 48, 60, 74, 90], text: 'Loads vehicles, and fetches what they’ve been ordered to take from wherever it is. With time to spare, gets the next loads ready on the floor bays. Doesn’t sort or fill racks.' },
  driver: { name: 'Driving', one: 'Driver', max: [0, 4, 6], pay: [42, 54, 68, 84, 102], day: true, text: 'Drives a bike or van you own, from 06:00 to 18:00. Better drivers are faster.' },
  mechanic: { name: 'Maintenance', one: 'Mechanic', max: [0, 1, 2], pay: [54, 70, 88, 109, 132], text: 'Goes up to the roof to service worn drones. Helps in the racks in between.' },
  operator: { name: 'Automation', one: 'Operator', max: [0, 1, 1], pay: [54, 70, 88, 109, 132], text: 'Runs the automation desk. Better operators react faster. With nobody at the desk, every automation stops.' },
  sales: { name: 'Sales', one: 'Sales rep', max: [0, 1, 2], pay: [48, 62, 78, 97, 118], text: 'Finds more contracts, at better prices, and more fixed-term deals.' },
  manager: { name: 'Management', one: 'Manager', max: [0, 1, 1], pay: [62, 80, 100, 124, 150], text: 'Deals with trouble on the road, gives raises when they are due and, if you allow it, signs contracts when there is room. When a box is late, goes over to the automation operator and gets a vehicle for it.' },
};
/** What a job pays by grade, for someone with that role. */
export const scale = m => JOBS[m.role].pay;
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
  route: { name: 'Clean line', text: 'Send 4 or more boxes to a single zone.', cash: 60, at: s => s.stats.neat >= 1 },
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
const NAMES = ['Juno Vale', 'Kaz Oduya', 'Mika Renn', 'Dex Halloran', 'Suri Tan', 'Ro Castellan', 'Ines Quill', 'Teo Marsh', 'Nyx Adeyemi', 'Bram Solis', 'Yuki Arden', 'Pax Moreau', 'Lio Ferreira', 'Zed Okafor', 'Remy Volk', 'Asha Dorn', 'Cato Lindqvist', 'Vesna Okoro', 'Milo Sandoval', 'Ines Farrow', 'Jax Petrov', 'Orla Kimura', 'Tomas Reyes', 'Wren Abara', 'Silas Nakata', 'Dara Finch',
  'Noor Halvorsen', 'Ezra Quist', 'Lena Obuya', 'Finn Takeda', 'Zola Brandt', 'Hugo Salcedo', 'Priya Lund', 'Otis Varga', 'Mei Castor', 'Ivo Rask', 'Tess Amadi', 'Luca Brenner', 'Sable Ito', 'Gus Pereira', 'Ada Voss', 'Rafi Stone', 'Nell Okada', 'Bo Lindgren', 'Cleo Marsh', 'Vik Sorenson']; // two full crews and everyone looking for work
const CLIENTS = ['Halcyon Noodle', 'Mirrorbyte', 'Ohm & Daughters', 'Pale Lotus Clinic', 'Vantablack Records', 'Kestrel Optics', 'Saltwater Bank', 'Tin Saint Prosthetics', 'Nightjar Florist', 'Copperline Tools', 'Umbra Tailors', 'Little Mercury Pharmacy'];
const SHADY = ['No Name Given', 'The Quiet Room', 'Red Thread', 'A Friend of a Friend'];

const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const fits = (kind, size) => RANK.indexOf(size) <= RANK.indexOf(CARRIERS[kind].max);
/** This load fits, whatever order it's in. */
export const holds = (kind, list) => volume(list) <= CARRIERS[kind].cap && list.filter(p => p.size === 'XL').length <= (CARRIERS[kind].freight ?? 9);
export const volume = list => list.reduce((n, p) => n + SIZES[p.size].vol, 0);

const newLifts = () => ({ up: { away: false, t: 0, idle: 0 }, down: { away: false, t: 0, idle: 0 } }); // t: how far it is on its way, 0 to 1. away: it has delivered and is coming back
export const newSave = () => ({
  cash: 60, stage: 0, delivered: 0, rep: 1, trace: 0, time: START, pace: DAY, prompt: true, even: true, shut: true, shift: 1, nextId: 1, equip: {}, up: {}, rooms: [], wide: true, crew: [], fleet: [], offers: [], applicants: [],
  contracts: [], packages: [], docks: [], trips: [], storm: 0, weatherIn: 150, offerIn: 0, event: null, stats: { earned: 0, spent: 0, late: 0, lost: 0, tips: 0, early: 0, hot: 0, neat: 0, full: 0, wet: 0, heavy: 0, streak: 0, days: 0, terms: 0 }, streak: 0, awards: {}, seen: 0,
  racks: [], lifts: newLifts(), plans: [], terms: [], deals: [], dealIn: 200, set: { sign: false, shady: false }, upstairs: false, boss: 'auto', rules: [], // boss: the job you gave yourself. plans: the order being put together at each dock. rules: what the automation desk does there
});

export class Sim {
  constructor(save, rnd = Math.random) { this.s = save; this.modernise(save); this.rnd = rnd; this.log = []; if (!save.offers.length) this.refill(); if (save.stage) this.recruit(); }
  /** Bring a save from an earlier version up to date. */
  modernise(s) {
    if (s.pace !== DAY) { // days used to be shorter, and to end at 22:00. What was due then gets until the next 18:00
      const k = DAY / (s.pace || 1200), set = (o, ...keys) => { for (const key of keys) if (o[key]) o[key] *= k; }, late = (o, key) => { if (o[key] && o.svc !== 'rush' && !o.rush) o[key] += 20 * HOUR; };
      set(s, 'time'); for (const t of s.trips) set(t, 't', 'secs', 'evAt'); for (const t of s.terms || []) { set(t, 'ends', 'next'); late(t, 'ends'); }
      for (const o of [...s.packages, ...s.contracts]) { set(o, 'due', 'secs', 'eta'); late(o, 'due'); } for (const r of s.rules || []) if (r?.at > CLOSE - 4) r.at = CLOSE - 4;
      s.pace = DAY;
    }
    if (s.docks.length === 5) { // the yard used to hold three, so the pads were numbers 3 and 4
      const up = YARD - 3, on = n => n > 2 ? n + up : n; for (const l of [s.docks, s.plans || [], s.rules || []]) if (l.length > 3) l.splice(3, 0, ...Array(up).fill(null));
      for (const p of s.packages) { if (p.dock !== undefined) p.dock = on(p.dock); if (p.where === 'dock') p.n = on(p.n); } for (const f of s.fleet) if (f.bay != null) f.bay = on(f.bay);
    }
    if (!s.wide) { s.rooms = s.rooms.flatMap((k, i) => i % 3 === 2 ? [k, null, null, null] : [k]); s.wide = true; } // a floor used to have three units. The new ones are behind them in the list
    const fresh = newSave(), { stage } = s; while (s.docks.length < YARD + PADS) s.docks.push(null);
    s.yard ??= stage + 1; s.floors ??= stage; s.pads ??= stage > 1 ? 2 : 0; s.droid ??= stage > 1 ? 1 : 0; s.cart0 ??= 0; s.cart1 ??= 0; s.belt ??= 0; for (const k in PARTS) if (PARTS[k].gear) s[k] ??= 1; // docks, pads and office floors used to come with each stage
    for (const f of s.fleet) { f.wear ??= 0; f.fix = null; } for (const r of s.rules) if (r?.call === 'drone') r.call = null;
    for (const [n, v] of s.docks.entries()) if (v?.kind === 'drone' && !this.pad(n)) this.clear(n); // drones used to land in the yard
    for (const f of s.fleet) if (f.kind === 'drone' && f.bay !== undefined && !this.pad(f.bay)) f.bay = undefined; s.stats = { ...fresh.stats, ...s.stats }; s.set = { ...fresh.set, ...s.set };
    s.applicants = s.applicants.filter(m => m.role !== 'night'); s.crew.filter(m => m.role === 'night').forEach((m, i) => { m.role = m.knack = ['loader', 'warehouse', 'sorter', 'loader'][i % 4]; m.night = true; }); // the night shift used to be a job of its own
    s.applicants = s.applicants.filter(m => !(m.night && JOBS[m.role]?.day)); for (const m of s.crew) if (m.night && JOBS[m.role]?.day) m.role = m.knack = 'loader'; // and to have drivers, who only ever loaded
    let n = 0;
    for (const m of [...s.crew, ...s.applicants]) { if (m.role === 'handler') m.role = n++ % 2 ? 'sorter' : 'loader'; m.knack ||= m.role; }
    for (const m of s.crew) m.wage = Math.min(m.wage, scale(m).at(-1));
    for (const [i, k] of s.rooms.entries()) if (k && !ROOMS[k]) { s.cash += GONE[k] || 0; s.rooms[i] = null; }
    for (const v of s.docks) if (v) { v.skip ||= []; if (v.state === 'arriving') v.t = Math.min(v.t, arriving(v.kind)); } // anything hired at night used to come at 6am
    this.byLift(); s.racks ||= []; if (s.stage) s.racks[0] = true; s.lifts ||= newLifts(); s.plans ||= [];
    for (const c of s.contracts) c.svc ||= c.rush ? 'rush' : 'same';
    for (const p of s.packages) p.svc ||= s.contracts.find(c => c.id === p.contract)?.svc || 'same';
    for (const p of s.packages) { p.job = null; if (p.where === 'dock') p.dock = p.n; }
    if ('shuttle' in s) { // boxes used to go through lanes and a storage shuttle. Any racks it takes to hold them now are free
      delete s.shuttle; for (let i = 0; i < (s.up.shuttle || 0); i++) s.cash += Math.round(160 * 1.75 ** i); delete s.up.shuttle;
      const all = DISTRICTS.map(d => d.id), moved = s.packages.filter(p => p.where === 'lane' || p.where === 'store'); for (const p of moved) { p.where = 'hand'; delete p.out; delete p.col; }
      for (const p of moved.sort((a, b) => heavy(b.size) - heavy(a.size))) { let cell = s.stage ? this.cellFor(p) : undefined; for (const [i, r] of RACKS.entries()) if (cell === undefined && s.stage >= Math.max(1, r.stage) && !s.racks[i]) { s.racks[i] = true; cell = this.cellFor(p); } if (cell === undefined) this.toFloor(p); else { p.where = 'store'; p.n = p.cell = cell; } }
      for (const v of s.docks) if (v) { v.order = v.lane == null ? null : { what: 'all', zones: all, top: null }; delete v.lane; }
      s.rules = s.rules.map(r => r && { on: !!(r.load ?? r.lane), what: 'all', zones: all, top: null, call: r.call ?? null, full: r.send === 'full' || r.send === 'empty', late: r.send === 'full' || r.send === 'empty', empty: r.send === 'empty', at: null });
      if (s.stage) this.starter();
    }
    if (!s.prompt) { for (const r of s.rules || []) if (r) r.empty = true; s.prompt = true; } // the desk used to wait for a full load
    if (!s.even) { for (const m of [...s.crew, ...s.applicants]) if (m.night) m.wage = Math.max(m.wage, this.ask(m)); s.even = true; } // nights used to be short and paid less than half: left on that, everyone would quit
    s.offers = s.offers.filter(o => o.svc);
    if (s.floors && s.rooms[OFFICE] !== 'office') { const old = s.rooms[OFFICE], free = [...Array(12).keys()].find(i => i !== OFFICE && i < this.rooms && !s.rooms[i]); if (old) { if (free === undefined) s.cash += ROOMS[old].cost; else s.rooms[free] = old; } s.rooms[OFFICE] = 'office'; }
    for (const f of [...s.fleet]) if (f.bay === undefined) { // vehicles used to have no home. Any there's no bay for are sold back at full price, unless they're out
      const [bay] = this.lots(f.kind); f.bay = bay ?? null; f.busy = s.trips.some(t => t.fleet === f.id);
      if (bay === undefined && !f.busy) { s.cash += CARRIERS[f.kind].price; s.fleet.splice(s.fleet.indexOf(f), 1); }
    }
    for (const [n, v] of s.docks.entries()) if (v?.owned && s.fleet.find(f => f.id === v.fleet)?.bay !== n) this.clear(n); // standing at a dock that isn't its own
  }
  /** Take a vehicle away from a dock and put its boxes back on the floor. */
  clear(n) { const s = this.s; this.unplan(n); for (const p of s.packages) if (p.where === 'dock' && p.n === n) this.toFloor(p); s.docks[n] = null; }
  toFloor(p) { p.where = 'floor'; delete p.dock; delete p.off; delete p.cell; delete p.at; p.n = [...Array(199).keys()].find(i => !this.s.packages.some(q => q.where === 'floor' && q !== p && q.n === i)); }
  pad(n) { return n >= YARD; }
  /** This dock or pad has been built. */
  has(n) { return n < YARD ? n < this.s.yard : n - YARD < this.s.pads; }
  /** The docks a kind of vehicle can use: drones land on the roof, everything else in the yard. */
  berths(kind) { return [...this.s.docks.keys()].filter(n => this.has(n) && this.pad(n) === !!CARRIERS[kind].air); }
  /** The free ones a new vehicle of yours could live at. One dock always stays free for hired vehicles; drones aren't hired. */
  lots(kind) { return this.berths(kind).filter(n => !this.home(n)).slice(CARRIERS[kind].air ? 0 : 1); }
  dockName(n) { return this.pad(n) ? `Roof pad ${n - YARD + 1}` : `Dock ${n + 1}`; }
  /** Units there's room for. */
  get rooms() { return this.s.floors * 6; }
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
  /** The day crew is at work. Otherwise they're at home, and the night shift is in. */
  get onShift() { return this.hour >= IN - 1e-6 && this.hour < OUT - 1e-6; }
  /** Your drivers are at work. A round that's still out at closing time is finished first. */
  get driving() { return this.hour >= OPEN - 1e-6 && this.hour < CLOSE - 1e-6; }
  /** It's this person's shift. */
  works(m) { return !!m?.night !== this.onShift; }
  /** The next faster pace you've unlocked, or back to normal. */
  faster(now) { return STAGES.slice(0, this.s.stage + 1).map(g => g.speed).find(v => v > now) || 1; }
  get day() { return Math.max(1, Math.floor(.75 + this.s.time / DAY)); }
  /** The first closing time from a moment on. */
  closing(at) { const c = (CLOSE - 18) * HOUR; return c + DAY * Math.ceil((at - c) / DAY); }
  /** Seconds until a vehicle can leave and still make its last drop before closing: wait, or longer when that means the morning. */
  departure(stops, wait = 0) { const now = this.s.time, at = now + wait, close = this.closing(at), open = close - (CLOSE - OPEN) * HOUR; return at < open ? open - now : at + (stops.at(-1) || 0) > close ? open + DAY - now : wait; }
  /** Too late in the evening for even a short round, or not morning yet. */
  get shut() { return this.departure([HOUR]) > 0; }
  /** How hard it's raining: a shower leads into each storm and trails off after it. */
  get wet() { const s = this.s; return s.storm ? 1 : s.weatherIn < 40 || s.drizzle > 0 ? .35 : 0; }
  mate(id) { return id === 'you' ? BOSS : this.s.crew.find(m => m.id === id); }
  /** You're on the road. */
  get away() { return this.s.trips.some(t => t.driver === 'you'); }
  /** What you're doing. Left to yourself you take whatever job nobody has: the floor first, then the automation desk, sales, management. */
  get duty() {
    const s = this.s; if (this.away) return 'driver'; if (s.boss !== 'auto' && (s.boss !== 'operator' || !this.crew('operator').length) && !this.unready(s.boss)) return s.boss;
    return !this.staffed || !s.floors ? 'floor' : s.rooms.includes('dispatch') && !this.crew('operator').length ? 'operator' : !this.crew('sales').length ? 'sales' : !this.crew('manager').length ? 'manager' : 'lead';
  }
  /** Someone is at the automation desk. atDesk is false while you're still on your way to it. */
  get running() { return this.room('dispatch') > 0 && (this.crew('operator').length > 0 || (this.duty === 'operator' && this.s.atDesk !== false)); }
  /** One dock's automation. on: give each vehicle there the standing order { what, zones, top }. call: null, 'best', 'spare' (the best one, but only while none of your own is in) or a kind to hire. full, late, empty and at (an hour) are the reasons to send, any one of them. */
  rule(n) { return this.s.rules[n] ||= { on: false, what: 'all', zones: this.zones, top: null, call: null, full: true, late: true, empty: true, at: null }; }
  /** Everyone in a job on one shift: the one that's at work, if you don't say which. */
  crew(role, night = !this.onShift) { return this.s.crew.filter(m => m.role === role && !!m.night === night); }
  /** Combined level of everyone in a job. */
  skill(role) { return this.crew(role).reduce((n, m) => n + level(m), 0) + (this.s.upstairs && this.duty === role ? BOSS.skill : 0); }
  /** The floor, the racks and the vehicles are all covered, so you can leave them to it. */
  get staffed() { return this.s.stage > 0 && ['sorter', 'warehouse', 'loader'].every(r => this.crew(r).length > 0); }
  /** Zones open at this stage. */
  get zones() { return DISTRICTS.filter(d => d.stage <= this.s.stage).map(d => d.id); }

  // ------------------------------------------------------------ contracts
  makeBox(size, d) { return { size, kg: Math.round(this.between(...SIZES[size].kg)), d: d.id, x: +(d.x + this.between(-.55, .55)).toFixed(2), y: +(d.y + this.between(-.55, .55)).toFixed(2), look: Math.floor(this.rnd() * 4) }; }
  makeOffer() {
    const s = this.s, open = DISTRICTS.filter(d => d.stage <= s.stage), first = s.nextId === 1;
    const shady = !first && s.delivered > 8 && this.rnd() < .18;
    // sizes on offer run one step ahead of the equipment, so there's always a reason to buy it
    const top = s.stage > 0 || s.equip.dolly ? 3 : s.delivered > 5 ? 2 : 1;
    // no same-day jobs after noon and no rush jobs at night: there wouldn't be time
    const svc = first ? 'same' : this.rushing && this.rnd() < .2 ? 'rush' : this.rnd() < .58 ? 'std' : this.hour < 12 && this.rnd() < .6 ? 'same' : 'next', rush = svc === 'rush', slow = svc === 'next' || svc === 'std', deal = SERVICES[svc], cold = !first && !rush && svc !== 'std' && s.stage > 0 && this.rnd() < .3; // most work is standard
    const heavy = !rush && this.rnd() < (top === 3 ? .45 : .3), n = first ? 3 : rush ? 1 + Math.floor(this.rnd() * (2 + s.stage * .5)) : Math.min(Math.floor(this.stage.slots * .6), 2 + slow + Math.floor(this.rnd() * (3 + s.stage * (slow ? 3 : 2))));
    const near = open.filter(d => Math.hypot(d.x, d.y) < 2.2), ds = first ? [open[0]] : rush ? [this.pick(near)] : this.rnd() < (slow ? .7 : .5) ? [this.pick(open)] : [this.pick(open), this.pick(open)];
    const items = [];
    let kg = 0, pay = 0;
    for (let i = 0; i < n; i++) {
      const size = first ? ['S', 'M', 'S'][i] : heavy && i === 0 ? (top === 3 && this.rnd() < .4 ? 'XL' : top >= 2 ? 'L' : 'M') : heavy && top >= 2 && this.rnd() < .25 ? 'L' : this.rnd() < .55 ? 'S' : 'M';
      const d = ds[i % ds.length], z = SIZES[size];
      const it = this.makeBox(size, d);
      const km = Math.hypot(it.x, it.y);
      it.pay = Math.round(z.pay * (.7 + .22 * km) * d.pay * (shady ? 2 : 1) * deal.pay * (cold ? 1.35 : 1));
      items.push(it); kg += it.kg; pay += it.pay;
    }
    return { id: s.nextId++, client: this.pick(shady ? SHADY : CLIENTS), items, kg, shady, svc, rush, cold, pay, ttl: first ? Infinity : this.between(70, 160) };
  }
  /** When a job taken now has to be there: two hours, or closing time today, tomorrow or in three days. */
  dueBy(svc) { const s = this.s, close = (Math.floor(.75 + s.time / DAY) + .25) * DAY - (24 - CLOSE) * HOUR; return svc === 'rush' ? s.time + RUSH : svc === 'std' ? close + 3 * DAY : svc === 'next' || close - s.time < 5 * HOUR ? close + DAY : close; }
  /** Hours a two-hour job can still be done in. */
  get rushing() { return this.hour >= OPEN && this.hour < CLOSE - 3; }
  get board() { return 3 + this.up('broker') + this.crew('sales').length; }
  refill() { const s = this.s, want = this.board; while (s.offers.length < want) s.offers.push(this.makeOffer()); }
  needs(offer) { return [...new Set(offer.items.map(i => SIZES[i.size].need).filter(n => n && !this.s.equip[n]))]; }
  /** What haggling, sales and you being on the phones add to every price. */
  rate() { return 1 + .04 * this.up('haggle') + .012 * this.skill('sales') + (this.s.upstairs ? .05 : 0); }
  /** Free places for a load. It lands in one drop area if it fits there, the one with the most room. */
  landing() { const free = this.freeSlots(), by = [0, 1].map(k => free.filter(i => area(i) === k)); return by[1].length > by[0].length ? [...by[1], ...by[0]] : by.flat(); }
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
    const free = this.landing(), pay = this.rate(), due = this.dueBy(o.svc), secs = due - s.time;
    for (const m of this.crew('sales')) this.learn(m.id, .10);
    s.contracts.push({ id: o.id, client: o.client, shady: o.shady, svc: o.svc, rush: o.rush, cold: o.cold, got: 0, left: o.items.length, clean: true, due, secs });
    // heavy boxes take the roomy slots by the aisle
    const items = [...o.items].sort((a, b) => RANK.indexOf(b.size) - RANK.indexOf(a.size));
    for (const it of items) s.packages.push({ ...it, pay: Math.round(it.pay * pay), id: s.nextId++, contract: o.id, where: 'floor', n: free.shift(), seq: s.nextId, due, secs, svc: o.svc, cold: o.cold, tip: it.pay * pay * (o.cold ? .8 : SERVICES[o.svc].tip), job: null });
    this.emit('dump', { contract: o.id, ids: s.packages.filter(p => p.contract === o.id).map(p => p.id) });
    if (s.offerIn <= 0) s.offerIn = 14; s.look = 0; // vehicles at the docks get first pick
    return true;
  }

  // ------------------------------------------------------------ fixed-term deals: so many boxes a day, every day
  makeDeal() {
    const s = this.s, d = this.pick(DISTRICTS.filter(d => d.stage <= s.stage)), size = s.equip.dolly && this.rnd() < .25 ? 'L' : this.rnd() < .6 ? 'S' : 'M', big = size === 'L';
    const batch = big ? 2 : 3 + s.stage, runs = 2 + Math.floor(this.rnd() * 2), perDay = batch * runs, each = Math.round(SIZES[size].pay * (.7 + .22 * Math.hypot(d.x, d.y)) * d.pay * .9);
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
        const id = s.nextId++, free = this.landing(), d = DISTRICTS.find(d => d.id === t.d), due = Math.max(t.ends, s.time + 6 * HOUR);
        s.contracts.push({ id, client: t.client, term: t.id, svc: 'next', got: 0, left: t.batch, clean: true, due, secs: DAY });
        const ids = Array.from({ length: t.batch }, () => { const p = { ...this.makeBox(t.size, d), pay: t.each, id: s.nextId++, contract: id, where: 'floor', n: free.shift(), seq: s.nextId, due, secs: DAY, svc: 'next', tip: 0, job: null }; s.packages.push(p); return p.id; });
        t.sent += t.batch; t.next = s.time + DAY * .5 / (t.perDay / t.batch);
        this.emit('dump', { contract: id, ids });
      }
    }
  }

  // ------------------------------------------------------------ handling
  // A box goes floor > up (the goods lift) > store > down (the second lift) > bay (the dock's floor bay) > dock (aboard) > trip.
  // Each goods lift has a belt at both ends, and moves boxes between them by itself. p.leg is 0 on the first belt, 1 in the lift, 2 on the far belt
  // p.dock is the vehicle it's meant for, p.cell the rack place kept for it, p.spot its place in a lift or bay
  /** The columns of the deck the next box goes on. */
  bedCols(n, size) { const c = CARRIERS[this.s.docks[n].kind], d = decks(c.wide, c.top); for (const p of this.at('dock', n).concat(this.s.packages.filter(p => p.job && p.job.to === 'dock' && p.job.n === n))) d.add(p.size, p.where === 'dock' ? p.col : p.job.col); return d.next(size); }
  /** Rows on the belts of the goods lifts. */
  get rows() { return 3 + (this.s.belt || 0); }
  /** Places for a box on a belt or bay. */
  spots(to, size) { return to === 'bay' ? SPOTS.bay[size] : SPOTS.lift[size].filter(a => a.at(-1) < this.rows * 2); }
  /** The places a box covers where it stands. */
  covers(p) { return p.spot === undefined ? [] : SPOTS[p.where === 'bay' ? 'bay' : 'lift'][p.size].find(a => a[0] === p.spot); }
  /** Room for a box on a lift's first deck or on a dock's bay, as the first place it covers. On a bay, and for freight, the place behind has to be filled first, or be about to be by the same trolley. Light boxes fill the far place in a row before the near one. Set by the 3D layer: lifted, the box is already in someone's hands. */
  spotFor(to, n, size, who) {
    const all = SPOTS[to === 'bay' ? 'bay' : 'lift'], wide = to === 'bay' ? 3 : 2, used = new Set(), due = new Set(), here = (w, k) => w === to && (to !== 'bay' || k === n);
    for (const p of this.s.packages) for (const [spot, set] of [[here(p.where, p.n) && !p.leg && !this.lifted?.(p) ? p.spot : undefined, used], [p.job && here(p.job.to, p.job.n) ? p.job.spot : undefined, due]]) if (spot !== undefined) for (const i of all[p.size].find(a => a[0] === spot)) { used.add(i); if (set !== due || !(p.job.cart && p.job.who === who)) set.add(i); }
    if (to !== 'bay') {
      const big = Math.min(...this.s.packages.filter(p => p.job && p.job.to === to && p.job.spot !== undefined && heavy(p.size)).map(p => p.job.spot)), near = i => i % 2 === 0 && this.at(to).some(p => !p.leg && !this.lifted?.(p) && p.spot === i + 1); // nothing may land in the way of freight that has yet to roll by
      return this.spots(to, size).find(a => a.every(i => !used.has(i)) && a[0] < big && !(heavy(size) ? [...used].some(i => i > a[0]) : near(a[0])))?.[0];
    }
    return all[size].find(a => a.every(i => !used.has(i) && !used.has(i + wide) && !used.has(i + 2 * wide) && [i - wide, i - 2 * wide].every(k => a.includes(k) || !due.has(k))))?.[0];
  }
  /** Can another box set out for a lift? With people to see (hold) several loads can be on their way at once, and a box gets its place on the deck when it's brought there, so nobody waits for one that is still being fetched.
   *  Never more than fit in the lift and on one belt: that much finds room even if nobody clears the far belt, so the crew can't all end up waiting at one end with a box in hand. */
  onward(to, size, who) {
    if (!this.hold) return this.spotFor(to, 0, size, who) !== undefined;
    const wide = p => SPOTS.lift[p.size][0].length;
    return this.s.packages.reduce((n, p) => n + (p.job?.to === to || p.where === to && !(p.leg === 2 && this.lifted?.(p)) ? wide(p) : 0), 0) + wide({ size }) <= FLOW + 2 * (this.s.belt || 0);
  }
  /** Places on the deck for boxes that were claimed without one, all or none. First asked, first served. */
  seat(list) {
    const none = list.filter(p => p.job && p.job.to in this.s.lifts && p.job.spot === undefined); if (!none.length) return true;
    const { to, who } = none[0].job, asked = none[0].job.asked ||= this.s.nextId++; if (this.s.packages.some(p => p.job?.to === to && p.job.spot === undefined && p.job.asked < asked)) return false;
    for (const p of none) { const j = p.job; p.job = null; const spot = this.spotFor(to, 0, p.size, who); p.job = j; if (spot === undefined) { for (const q of none) delete q.job.spot; return false; } j.spot = spot; }
    return true;
  }
  /** The box standing before this one on a deck or bay, if there is one that isn't going on the same trolley. For a light box on a belt that's the one in the near place of its row. */
  before(p, who) { const light = p.where !== 'bay' && !heavy(p.size); if (!['up', 'down', 'bay'].includes(p.where) || light && p.spot % 2) return null; const wide = p.where === 'bay' ? 3 : light ? 1 : 2, mine = this.covers(p); return this.s.packages.find(q => q !== p && q.where === p.where && (p.where !== 'bay' || q.n === p.n) && q.leg === p.leg && !this.lifted?.(q) && !(who && q.job?.cart && q.job.who === who) && this.covers(q).some(i => mine.includes(i - wide) && !mine.includes(i))) || null; }
  /** Why this box can't go there, or null. */
  cant(p, to, n, who) {
    const s = this.s, from = p?.where;
    if (!p || p.job) return 'Already being moved';
    if (from === 'trip') return 'Out for delivery';
    if ((from === 'up' || from === 'down') && p.leg !== 2) return 'In the lift';
    if (this.before(p, who)) return 'Behind another box';
    if (this.hurried(p) && (to === 'up' || to === 'store' && from === 'floor')) return 'Priority boxes stay by the docks';
    if (to === 'up') return !this.stage.store ? 'No storage yet' : !['floor', 'bay'].includes(from) ? 'Already sorted' : this.cellFor(p) === undefined ? 'The racks are full' : !this.onward('up', p.size, who) ? 'The lift is full' : null;
    if (to === 'store') return from === 'up' ? null : from !== 'floor' || !this.stage.store || heavy(p.size) ? 'Send it up in the lift first' : this.cellFor(p) === undefined ? 'The racks are full' : null; // light ones can also go up by the crew's lift
    if (to === 'down') return from !== 'store' && from !== 'up' ? 'Not in the racks' : !this.onward('down', p.size, who) ? 'The lift is full' : this.bound(n) + (p.size === 'XL' ? 4 : 1) > (s.docks[n]?.state === 'ready' ? 12 : 6) ? 'The floor bay is full' : null;
    if (to === 'bay' && from === 'floor') { // one a vehicle is asking for, or a priority or same-day box without one. That goes in the back row, so it never stands in the way of another
      const spot = this.spotFor('bay', n, p.size, who), own = TODAY.includes(n), free = this.stage.store && p.dock === undefined && (own ? this.urgent(p) && !(heavy(p.size) && n !== TODAY[0]) : this.hurried(p));
      return !free && !(this.stage.store && p.dock === n) ? 'Not on its way out' : this.bound(n) + (p.size === 'XL' ? 4 : 1) > 6 || spot === undefined || free && spot > 2 ? 'The floor bay is full' : null;
    }
    if (to === 'bay') return from !== 'down' && !(from === 'dock' && p.off) ? 'Not on its way out' : this.spotFor('bay', n, p.size) === undefined ? 'The floor bay is full' : null;
    if (from === 'dock') return 'Already loaded';
    const v = s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle there yet'; if (this.unfit(n)) return this.unfit(n);
    if (this.at('dock', n).some(q => q.off)) return 'Unloading first'; if (!this.hurried(p) && this.dashing(n)) return 'Leaving with late boxes'; if (v.leaving) return 'About to leave';
    if (from === 'store' && !this.pad(n) && heavy(p.size)) return 'Send it down in the lift first';
    if (!fits(v.kind, p.size)) return `Too big for a ${CARRIERS[v.kind].name.toLowerCase()}`;
    return holds(v.kind, [...this.at('dock', n), ...s.packages.filter(q => q.job?.to === 'dock' && q.job.n === n), p]) ? null : 'It would not fit';
  }
  /** Floor bay places taken or about to be by what's on its way down to a dock. */
  bound(n) { return this.s.packages.reduce((k, p) => k + (p.where === 'bay' && p.n === n || p.where === 'down' && p.n === n || (p.job?.to === 'down' || p.where === 'floor' && p.job?.to === 'bay') && p.job.n === n ? p.size === 'XL' ? 4 : 1 : 0), 0); }
  claim(p, to, n, who = 'you') {
    const no = this.cant(p, to, n, who); if (no) return no;
    if (to === 'up' || to === 'store' && p.where === 'floor') p.cell = this.cellFor(p); if (to === 'store') n = p.cell; const j = p.job = { to, n, who };
    if (to === 'dock') { const [a, b] = this.bedCols(n, p.size); j.col = a <= b ? 0 : 1; } else if (to !== 'store') { p.job = null; if (to === 'bay' || !this.hold) j.spot = this.spotFor(to, n, p.size, who); p.job = j; }
    return null;
  }
  release(p) { if (p.job?.to === 'up' || p.where === 'floor') delete p.cell; p.job = null; }
  /** The box has been put down. */
  move(p, to = p.job.to, n = p.job.n) {
    const j = p.job; p.job = null; if (to !== 'up' && to !== 'store') delete p.cell; delete p.col; delete p.spot; delete p.leg; if (j?.col !== undefined) p.col = j.col; if (j?.spot !== undefined) p.spot = j.spot;
    if (to === 'dock') p.dock = n; else if (p.off) { delete p.off; delete p.dock; } p.where = to; p.n = n; p.seq = this.s.nextId++; const l = this.s.lifts[to]; if (l) { p.leg = 0; l.idle = 0; this.over(p); } this.emit('placed', { id: p.id, to, n });
  }

  /** A light box is always put down in the near place of its row, and goes on to the far one if nothing stands there. Whoever was going to have that gets the near one. */
  over(p) {
    if (!(p.spot % 2) || this.at(p.where).some(q => q !== p && !q.leg && !this.lifted?.(q) && this.covers(q).includes(p.spot - 1))) return;
    for (const q of this.s.packages) if (q.job?.to === p.where && q.job.spot === p.spot - 1) q.job.spot = p.spot; p.spot--;
  }

  // ------------------------------------------------------------ storage
  /** The rack place for a box: beside others for its zone, else a column nobody uses near them, else wherever there's room. */
  cellFor(p) {
    const used = new Map(), col = i => CELLS[i].bay * 10 + CELLS[i].k; for (const q of this.s.packages) if (q !== p && q.cell !== undefined) used.set(q.cell, q.d);
    const owner = new Map(); for (const [i, d] of used) owner.set(col(i), owner.has(col(i)) && owner.get(col(i)) !== d ? 'mixed' : d);
    const mine = [...owner].filter(([, d]) => d === p.d).map(([c]) => c), home = mine.length ? mine : [DISTRICTS.findIndex(d => d.id === p.d) * 2];
    const score = i => { const { bay, h } = CELLS[i], c = col(i), o = owner.get(c); return (p.cold && !RACKS[bay].cold ? 1e6 : 0) + (o === p.d ? 0 : o === undefined ? 1e3 + Math.min(...home.map(m => Math.abs(m - c))) * 10 : 1e5) + REACH.indexOf(h); };
    let win, low = Infinity; for (let i = 0; i < CELLS.length; i++) { const { bay, h } = CELLS[i]; if (!this.s.racks[bay] || used.has(i) || RACKS[bay].cold && !p.cold || heavy(p.size) && (h || RACKS[bay].light)) continue; const k = score(i); if (k < low) { low = k; win = i; } }
    return win;
  }
  cantRack(i) { const s = this.s, r = RACKS[i]; return s.racks[i] ? 'Built' : s.stage < r.stage ? `Needs the ${STAGES[r.stage].name}` : s.cash < r.cost ? `Costs $${r.cost}` : null; }
  buyRack(i) { if (this.cantRack(i)) return false; this.pay(-RACKS[i].cost, 'racks'); this.s.racks[i] = true; this.emit('room', { i }); return true; }
  /** What's in the racks, by zone, most pressing first: [{ d, list, vol, due }]. */
  stock(cold) {
    const by = {}; for (const p of this.at('store')) if (cold === undefined || !!RACKS[CELLS[p.n].bay].cold === cold) (by[p.d] ||= []).push(p);
    return Object.entries(by).map(([d, list]) => ({ d, list: list.sort((a, b) => a.due - b.due), vol: volume(list), due: Math.min(...list.map(p => p.due)) })).sort((a, b) => a.due - b.due);
  }
  /** Boxes on a belt move up as far as the ones ahead allow: towards the lift on its first side (leg 0), to the far end on the other (leg 2). One that someone is coming for stays in its row. Light ones also go across: away from the people who fill the belt, and over to those who empty it. */
  roll(way, leg) {
    const on = this.at(way).filter(p => p.leg === leg && !this.lifted?.(p)), step = leg ? 2 : -2, used = new Set(on.flatMap(p => this.covers(p)));
    if (!leg) for (const p of this.s.packages) if (p.job?.to === way && p.job.spot !== undefined) for (const i of SPOTS.lift[p.size].find(a => a[0] === p.job.spot)) used.add(i).add(i | 1); // kept for a box on its way here, with the near place it's put down in
    for (const p of on.sort((a, b) => (b.spot - a.spot) * step)) for (;;) {
      const mine = this.covers(p), over = !heavy(p.size) && p.spot % 2 === (leg ? 0 : 1), to = [p.job ? -1 : p.spot + step, over ? p.spot + (leg ? 1 : -1) : -1].map(n => this.spots(way, p.size).find(a => a[0] === n)).find(a => a?.every(i => mine.includes(i) || !used.has(i))); if (!to) break;
      for (const i of mine) used.delete(i); for (const i of to) used.add(i); p.spot = to[0];
    }
  }
  /** Boxes leave the lift one by one, the front ones first, as long as there's room on the far belt. */
  unload(way) {
    const shut = new Set();
    for (const p of this.at(way).filter(p => p.leg === 1).sort((a, b) => b.spot - a.spot)) {
      const cols = this.covers(p).map(i => i % 2), to = SPOTS.lift[p.size].find(a => a[0] < 2 && a.every(i => cols.includes(i % 2))), used = this.at(way).filter(q => q.leg === 2 && !this.lifted?.(q)).flatMap(q => this.covers(q));
      if (cols.some(c => shut.has(c)) || to.some(i => used.includes(i))) { for (const c of cols) shut.add(c); continue; }
      p.leg = 2; p.spot = to[0]; this.roll(way, 2);
    }
  }
  /** The goods lifts go by themselves: with a full deck, or a moment after the last box was put on it. They wait a little longer for a box that's being carried over. At the far end boxes roll out as soon as the belt has room for them. hold is set by the 3D layer, which knows when someone is reaching over a deck (0) and when boxes are still rolling out (2). */
  runLifts(dt) {
    if (!this.stage.store) return; dt *= 1 + .25 * this.up('lift');
    for (const way of ['up', 'down']) {
      const l = this.s.lifts[way], on = leg => this.at(way).filter(p => p.leg === leg && !this.lifted?.(p));
      this.roll(way, 0); this.roll(way, 2);
      if (l.away) { if ((l.t += dt / BACK) >= 1) { l.away = false; l.t = 0; } continue; }
      if (l.t) { l.t += dt / RIDE; if (l.t >= .8) { this.unload(way); if (on(1).length || this.hold?.(way, 2)) l.t = .8; } if (l.t >= 1) { l.away = true; l.t = 0; this.emit('lift', { way }); } continue; }
      l.idle += dt; const load = on(0).filter(p => this.covers(p).every(i => i < 4)); if (load.length && (l.idle > (this.s.packages.some(p => p.job?.to === way && p.job.spot !== undefined && this.lifted?.(p)) ? 5 : 1.5) || new Set(load.flatMap(p => this.covers(p))).size > 3) && !this.hold?.(way, 0)) { for (const p of load) p.leg = 1; l.t = 1e-6; }
    }
  }

  // ------------------------------------------------------------ vehicles
  /** What a round costs and how long it takes. A round in one district is two to four hours. Every further one adds an hour and the way there. */
  route(kind, list, v = {}) {
    const c = CARRIERS[kind], who = v.driver && this.mate(v.driver), trait = who ? TRAITS[who.trait] : {};
    let at = { x: 0, y: 0 }, km = 0, secs = 0, more = -1, was;
    const speed = c.speed * (who ? .82 + .035 * level(who) : 1) * (trait.speed || 1) * (v.owned ? (1 + .1 * this.room('workshop')) * (1 - .0035 * (this.s.fleet.find(f => f.id === v.fleet)?.wear || 0)) : 1) * (this.s.storm > 0 ? .85 : 1);
    const wind = c.air ? 1.04 : 1.3 , cut = (1 - .2 * this.room('server')) * (trait.km || 1), stops = [];
    for (const p of [...list, v.owned ? { x: 0, y: 0 } : { x: HIRE.x, y: HIRE.y }]) {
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
  /** The order a load is driven in: one zone at a time, rush boxes first, always the nearest next. */
  tour(list) {
    const left = [...list], out = []; let at = { x: 0, y: 0 };
    while (left.length) { const here = left.filter(p => p.d === at.d), hot = l => { const h = l.filter(p => this.hurried(p)); return h.length ? h : l; }; at = hot(here.length ? here : left).reduce((a, b) => hyp(at, b) < hyp(at, a) ? b : a); out.push(at); left.splice(left.indexOf(at), 1); }
    return out;
  }
  /** Why a vehicle can't be hired, or null. */
  cantCall(kind) { return !this.options().some(o => o.kind === kind) ? 'Not for hire' : this.berths(kind).every(n => this.s.docks[n]) ? 'Every dock is taken' : null; }
  /** Your vehicle that lives at a dock. */
  home(n) { return this.s.fleet.find(f => f.bay === n); }
  /** Who takes a vehicle of yours out: its driver, or you when it has none and you're free to. */
  driverOf(f, n) { const s = this.s; return !CARRIERS[f.kind].driver ? null : s.crew.some(m => m.id === f.driver) ? f.driver : (s.boss === 'driver' || s.boss === 'auto' && this.duty !== 'operator') && !this.away && !s.docks.some((v, i) => i !== n && v?.driver === 'you') ? 'you' : null; }
  /** Hire a vehicle, with an order if one is given. It takes a dock that isn't home to one of yours, if there is one. */
  call(kind, order, dock) {
    if (this.cantCall(kind)) return -1;
    const s = this.s, open = this.berths(kind).filter(i => !s.docks[i]), n = dock ?? open.find(i => !this.home(i)) ?? open[0]; if (!open.includes(n)) return -1;
    if (s.plans[n]) { this.unplan(n); s.plans[n] = null; }
    s.docks[n] = { id: s.nextId++, kind, state: 'arriving', t: arriving(kind), owned: false, fleet: null, driver: null, order: order ? { top: null, ...order } : null, skip: [], mine: !!order };
    this.fill(n); this.emit('arrive', { n, kind });
    return n;
  }
  /** Your vehicle that's back while a hired one is still at its dock. */
  waiter(n) { const f = this.home(n), v = this.s.docks[n]; return f && !f.busy && v && v.fleet !== f.id ? f : null; }
  /** A dock of yours can take a hired vehicle while its own is out for more than another half hour, as long as there's a space on the street for every one of yours that could have to wait. Not at night: the hired one couldn't leave before 6am. */
  lends(n) { const f = this.home(n); return !!f?.busy && !this.shut && this.backIn(f) > SOON && this.s.fleet.filter(g => g.bay !== null && this.s.docks[g.bay] && this.s.docks[g.bay].fleet !== g.id).length < WAIT; }
  /** Your vehicles wait at their own dock and come back to it when a run is over, never before. With a hired one still there they park on the street first. */
  comeHome() {
    const s = this.s;
    for (const f of s.fleet) if (!f.busy && f.bay !== null && this.waiter(f.bay) && f.wait === undefined) {
      const k = [...Array(WAIT).keys()].find(k => !s.fleet.some(g => g.wait === k)); if (k !== undefined) { f.wait = k; this.emit('park', { id: f.id }); }
    }
    for (const f of s.fleet) if (!f.busy && f.bay !== null && !s.docks[f.bay]) {
      if (f.wait !== undefined && s.docks.some(v => v?.owned && v.state === 'arriving')) continue; // off the street one at a time, so they don't meet in the air
      s.docks[f.bay] = { id: s.nextId++, kind: f.kind, state: 'arriving', t: arriving(f.kind), owned: true, fleet: f.id, driver: this.driverOf(f, f.bay), order: this.slot(f.bay)?.order || null, skip: this.slot(f.bay)?.skip || [], mine: !!this.slot(f.bay)?.order };
      s.plans[f.bay] = null; this.emit('arrive', { n: f.bay, kind: f.kind, from: f.wait }); delete f.wait;
    }
    s.docks.forEach((v, n) => { if (v?.owned) { const f = s.fleet.find(f => f.id === v.fleet); if (f) v.driver = this.driverOf(f, n); } });
  }
  // ------------------------------------------------------------ orders: what a vehicle takes. what: 'rush', 'same' (due today, rush included) or 'all'. zones: district ids. top: null, 'zone' (anything else for those zones) or 'any', or 'full': anything, and it goes on taking boxes until it's full
  /** Closing time of the day being delivered now, or of the next one at night. */
  get today() { return this.closing(this.s.time); }
  wants(o, p) { return o.zones.includes(p.d) && (o.what === 'all' || (o.what === 'rush' ? this.hurried(p) : this.urgent(p))); }
  /** The vehicle orders at a dock are for: the one there, or your own that's out, if it was given its next order ahead. */
  slot(n) { const f = this.home(n), o = this.s.plans[n]; return this.s.docks[n] || (f && o?.set ? { kind: f.kind, order: o, skip: o.skip, ahead: true } : null); }
  /** Boxes no other vehicle is meant to take, that this order asks for, most urgent first. */
  pool(o, n) {
    const skip = this.slot(n)?.skip || [], free = this.s.packages.filter(p => (p.dock === undefined || p.dock === n) && p.where !== 'dock' && p.where !== 'trip' && !skip.includes(p.id)), z = p => DISTRICTS.findIndex(d => d.id === p.d);
    const sort = l => l.sort((a, b) => this.hurried(b) - this.hurried(a) || Math.round((a.due - b.due) / HOUR) || (b.where === 'bay') - (a.where === 'bay') || z(a) - z(b) || a.id - b.id), first = sort(free.filter(p => this.wants(o, p)));
    return o.top ? [...first, ...sort(free.filter(p => !this.wants(o, p) && (o.top !== 'zone' || o.zones.includes(p.d))))] : first;
  }
  /** What a kind of vehicle would take of an order at a dock, on top of what's already meant for it. fresh: a hired one, which takes over what was picked for yours. */
  takes(kind, o, n, fresh) { const load = this.slot(n) && !fresh ? this.meant(n) : [], add = []; for (const p of this.pool(o, n)) if (!load.includes(p) && fits(kind, p.size) && holds(kind, [...load, p])) { load.push(p); add.push(p); } return add; }
  /** Everything meant for the vehicle at a dock, aboard or not. */
  meant(n) { return this.s.packages.filter(p => p.dock === n && p.where !== 'trip' && !p.off); }
  /** Boxes still to come aboard, or to come off. */
  rest(n) { return this.s.packages.filter(p => p.dock === n && p.where !== 'dock' && p.where !== 'trip' || p.where === 'dock' && p.n === n && p.off); }
  /** Give the vehicle what its order asks for. later: only what turned up since and is at hand. New boxes on the floor count while it stands at the dock, unless it has a rush box to get away with and wasn't told to fill up. A hired one that's keeping yours from its dock gets nothing more. */
  fill(n, later) {
    if (later && this.waiter(n) && !this.s.docks[n].mine) return;
    const v = this.slot(n); if (!v?.order || this.unfit(n)) return; const here = !!this.s.docks[n] && (v.order.top === 'full' || !this.meant(n).some(p => this.rushed(p)));
    for (const p of this.takes(v.kind, v.order, n)) if (v.ahead && v.order.desk && !this.keeps(n, p)) continue; else if (!later || !this.stage.store || p.where === 'store' || p.where === 'bay' || this.hurried(p) || p.where === 'floor' && !p.job && (here || this.cellFor(p) === undefined)) p.dock = n;
  }
  /** Boxes that aren't aboard are no longer meant for this dock. */
  unplan(n) { for (const p of this.s.packages) if (p.dock === n && p.where !== 'dock') delete p.dock; }
  /** Give this vehicle an order, or take it away (null). It holds until the vehicle leaves; mine means the desk won't change it. */
  order(n, o, desk) {
    const s = this.s, v = s.docks[n]; if (!v && !this.home(n)) return false; this.unplan(n); o = o && o.zones.length ? { what: o.what, zones: [...o.zones], top: o.top || null } : null;
    if (v) { v.order = o; v.skip = []; v.mine = !desk; } else s.plans[n] = o && { ...o, set: true, skip: [], desk }; this.fill(n); return true;
  }
  /** Put one more box on the list, or take one off it. A box that's already aboard is carried back out to the bay. */
  cantAdd(n, p) { const v = this.slot(n); return !v ? 'No vehicle there yet' : !p || p.where === 'trip' ? 'Out for delivery' : p.dock === n && !p.off ? 'Already on the list' : p.where === 'dock' && p.n !== n ? 'Aboard another vehicle' : !fits(v.kind, p.size) ? `Too big for a ${CARRIERS[v.kind].name.toLowerCase()}` : !holds(v.kind, [...this.meant(n), p]) ? 'It would not fit' : null; }
  add(n, p) { if (this.cantAdd(n, p)) return false; const v = this.slot(n); delete p.off; p.dock = n; if (v.skip.includes(p.id)) v.skip.splice(v.skip.indexOf(p.id), 1); v.mine = true; return true; }
  cantRemove(n, p) {
    if (!this.slot(n) || p?.dock !== n || p.off) return 'Not on the list'; if (p.job?.to === 'dock') return 'Being loaded'; if (p.where !== 'dock') return null;
    const c = CARRIERS[this.s.docks[n].kind], d = decks(c.wide, c.top), at = this.at('dock', n).map(q => ({ q, up: d.add(q.size, q.col).up, big: SIZES[q.size].dims[0] * 2 + .05 > c.wide })), i = at.findIndex(a => a.q === p);
    return at.slice(i + 1).some(a => !a.q.off && a.up === at[i].up && (a.big || at[i].big || a.q.col === p.col)) ? 'Behind other boxes' : null;
  }
  remove(n, p) { if (this.cantRemove(n, p)) return false; const v = this.slot(n); v.skip.push(p.id); v.mine = true; if (p.where === 'dock') p.off = true; else delete p.dock; return true; }
  /** A good order to start from: the rush boxes, else the zone with the most waiting, today's counting for more. */
  suggest(n) {
    const by = {}, all = this.pool({ what: 'all', zones: this.zones }, n).filter(p => !this.pad(n) || fits('drone', p.size)), hot = all.filter(p => this.hurried(p)); if (hot.length) return { what: 'rush', zones: [hot[0].d], top: 'zone' };
    for (const p of all) by[p.d] = (by[p.d] || 0) + SIZES[p.size].vol + (p.due < this.today ? 4 : 0);
    const best = Object.keys(by).sort((a, b) => by[b] - by[a])[0]; return { what: 'all', zones: best ? [best] : this.zones, top: null };
  }
  /** Change what the desk does at a dock. An order it gave earlier by the old rules is taken back, so it gives a new one. */
  setRule(n, change) { const s = this.s, v = s.docks[n]; Object.assign(this.rule(n), change); if (s.plans[n]?.desk) this.order(n, null); if (v?.order && !v.mine) { this.unplan(n); v.order = null; } }
  /** Change what a dock's standing order asks for. The order being loaded or picked there changes along with it. start: a vehicle that's taking nothing starts too. */
  choose(n, { what, zones, top }, start) { const had = this.slot(n)?.order; if (top === 'full' && this.rule(n).top !== 'full') this.rule(n).empty = false; // or it would leave with the first box
    this.setRule(n, { what, zones, top }); if (had || start && this.s.docks[n]) this.order(n, this.rule(n), this.running); }
  /** Docks with a standing order while nobody works the desk. */
  get unmanned() { return !this.room('dispatch') || this.crew('operator').length || this.duty === 'operator' ? 0 : this.s.rules.filter((r, n) => r?.on && this.has(n)).length; }
  /** What a kind of vehicle would take, cost and earn: { load, left, vol, cost, secs, km, extra }. */
  quote(kind, o, n) {
    const all = this.pool(o, n), load = this.tour(this.takes(kind, o, n, true)); if (!load.length) return { load, left: all.length };
    return { ...this.fare(kind, load), load, left: all.length - load.length, vol: volume(load) };
  }
  /** What a hired vehicle would cost with these aboard, and what they'd earn on top or lose. */
  fare(kind, load) { const r = this.route(kind, load, { kind }); return { ...r, extra: this.extra(load, r.stops, 20 + load.length * 6) }; }
  /** What fits of a contract's boxes that are still here, those no vehicle is meant to take first. n: on the vehicle at that dock, on top of what's on its list, else on an empty one of that kind. */
  picks(id, kind, n) {
    const on = n === undefined ? [] : this.meant(n), out = [], free = this.s.packages.filter(p => p.contract === id && p.where !== 'trip' && p.job?.to !== 'dock' && (p.where !== 'dock' || p.n === n && p.off) && (p.off || n === undefined || p.dock !== n));
    for (const p of free.sort((a, b) => (a.dock !== undefined) - (b.dock !== undefined))) if (fits(kind, p.size) && holds(kind, [...on, ...out, p])) out.push(p);
    return out;
  }
  /** What's aboard, in the order it's delivered. */
  drops(n) { return this.tour(this.at('dock', n).filter(p => !p.off)); }
  /** No room left, or nothing that's waiting would fit. */
  full(n) { const v = this.slot(n), load = this.meant(n), more = v.order ? this.pool(v.order, n).filter(p => p.dock === undefined) : []; return volume(load) >= CARRIERS[v.kind].cap || more.length > 0 && more.every(p => !fits(v.kind, p.size) || !holds(v.kind, [...load, p])); }
  /** Why a loaded vehicle is standing there waiting for a word: 'full', 'rush' (it can't wait), 'empty' (nothing left to load, or it's told to fill up and can't wait any longer), or null. */
  waiting(n) { const v = this.s.docks[n]; return !v || (this.dawn(n) ? v.go : this.cantSend(n)) || this.rest(n).length ? null : this.full(n) ? 'full' : this.at('dock', n).some(p => this.rushed(p)) ? 'rush' : v.order?.top === 'full' && !this.tight(n) ? null : 'empty'; }
  /** Leaving any later would make a box late, or later still, or miss the last hour of the day. */
  tight(n) { const v = this.s.docks[n], load = this.drops(n), r = load.length && this.route(v.kind, load, v), now = this.s.time; return !!r && (load.some((p, i) => p.due - now - r.stops[i] < 40) || !this.departure(r.stops) && this.departure(r.stops, 40) > 40); }
  /** Someone on this shift moves boxes. */
  get manned() { return ['sorter', 'warehouse', 'loader', 'mechanic'].some(r => this.crew(r).length) || !this.away && !['operator', 'sales', 'manager', 'lead'].includes(this.duty); }
  /** Why a box can't be there on time any more the way things are planned, or null. Loading counts as three seconds a box, which is quick, so it doesn't cry wolf. */
  risk(p) {
    const s = this.s, now = s.time, trip = p.where === 'trip' && s.trips.find(t => t.id === p.n), v = !trip && !p.off && p.dock !== undefined && this.slot(p.dock);
    if (trip) return now + p.eta - trip.t <= p.due ? null : trip.detour ? 'It took the long way round' : p.risk || 'The round takes too long';
    const hours = `Nothing is delivered between ${CLOSE}:00 and 0${OPEN}:00`, by = (stops, i, wait) => now + this.departure(stops, wait) + stops[i];
    if (v) {
      const n = p.dock, f = v.ahead ? this.home(n) : null, ride = f ? { owned: true, fleet: f.id, driver: f.driver } : v, own = f || v.owned, name = own ? 'your ' + CARRIERS[v.kind].own.toLowerCase() : 'the ' + CARRIERS[v.kind].name.replace(' courier', '').toLowerCase();
      const load = this.tour(this.meant(n)), i = load.indexOf(p), left = this.rest(n).length, back = f ? this.backIn(f) + arriving(f.kind) : v.state === 'arriving' ? v.t : 0, wait = back + left * 3, { stops } = this.route(v.kind, load, ride);
      if (by(stops, i, wait) <= p.due) return null;
      const unfit = this.unfit(n), alone = this.route(v.kind, [p], ride).stops, late = this.departure(stops, wait) > wait;
      if (unfit) return `${name.replace(/^y/, 'Y')} can’t fly: ${unfit.toLowerCase()}`; if (CARRIERS[v.kind].air && s.storm > 0) return 'Drones are grounded by the storm';
      if (!f && own && CARRIERS[v.kind].driver && !v.driver) return `Nobody to drive ${name}`; if (f && by(stops, i, left * 3) <= p.due) return `${name.replace(/^y/, 'Y')} won’t be back in time`;
      if (by(alone, 0, wait) <= p.due) return late ? `The round is too long to finish by ${CLOSE}:00` : `Other stops come first for ${name}`;
      if (left && !this.manned) return 'Nobody to load it'; if (late && now + wait + alone[0] <= p.due) return hours; return left ? 'It wasn’t loaded in time' : 'It wasn’t sent in time';
    }
    // nobody has been told to take it: the quickest there could be, a vehicle that's here or one hired now
    const here = [...s.docks.keys()].filter(n => s.docks[n] && !this.cantAdd(n, p) && !this.unfit(n)).map(n => [s.docks[n].kind, s.docks[n], (s.docks[n].t > 0 ? s.docks[n].t : 0) + 6]), hire = this.options().filter(o => fits(o.kind, p.size)).map(({ kind }) => [kind, { kind }, arriving(kind) + 26]);
    const ways = [...here, ...hire].map(([kind, v, wait]) => ({ wait, stops: this.route(kind, [p], v).stops })); if (ways.some(w => by(w.stops, 0, w.wait) <= p.due)) return null;
    return ways.some(w => now + w.wait + w.stops[0] <= p.due) ? hours : !here.length && hire.every(([kind]) => this.cantCall(kind)) ? 'Every dock is taken' : !this.manned ? 'Nobody to load it' : 'No vehicle was ordered in time';
  }
  /** Mark boxes that are nearly due and not on any vehicle's list. They stay priority boxes until they're delivered. Keep p.risk up to date, and say so once for each contract. What made a box late stays known once it is. */
  foresee() {
    const s = this.s, late = this.rescuing; if (late && !s.alarm) { s.alarm = { told: false }; this.emit('late', { n: this.overdue.length }); } else if (!late && s.alarm) { const { told } = s.alarm; s.alarm = null; if (told && !this.overdue.length) this.emit('calm'); }
    for (const p of s.packages) if (p.dock === undefined && p.where !== 'trip' && p.due - s.time < NEAR) p.hot = true;
    for (const p of s.packages) if (s.time <= p.due) { const why = this.risk(p); if (why) p.risk = why; else delete p.risk; } else p.risk ||= 'Time ran out';
    for (const c of s.contracts) { if (c.warned) continue; const list = s.packages.filter(p => p.contract === c.id && p.risk && s.time <= p.due); if (list.length) { c.warned = true; this.emit('risk', { client: c.client, n: list.length, of: c.left, why: list[0].risk }); } }
  }
  /** The desk's reason to send this vehicle now, by the dock's rules, or null. */
  reason(n) { return this.running && !this.cantSend(n) ? this.cue(n) : null; }
  /** Which of the dock's rules says that what's aboard should go. One is enough. */
  cue(n) {
    const r = this.rule(n);
    if (this.s.docks[n].urgent && this.drops(n).some(p => this.late(p)) && !this.rest(n).some(p => this.late(p))) return 'late';
    if (this.waiter(n) && !this.s.docks[n].mine && !this.rest(n).length) return 'home'; // your own wants its dock back
    return r.late && this.tight(n) ? 'late' : r.at !== null && Math.floor(this.hour) === r.at ? 'time' : this.rest(n).length ? null : r.full && this.full(n) ? 'full' : r.empty ? 'empty' : null;
  }
  /** The desk will send this one by itself, so there's no need to ask. */
  handled(n, why) { const r = this.rule(n); return (this.running || !this.onShift && this.room('dispatch') > 0 && this.crew('operator', false).length > 0) && (r.empty || r.full && why === 'full' || this.running && !!this.s.docks[n].urgent); }
  dismiss(n) {
    const v = this.s.docks[n];
    if (!v || v.owned || this.at('dock', n).length || this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return false;
    this.unplan(n); this.s.docks[n] = null;
    this.emit('leave', { n, id: v.id });
    return true;
  }
  cantSend(n) {
    const v = this.s.docks[n];
    if (!v || v.state !== 'ready') return 'No vehicle';
    const load = this.drops(n);
    if (!load.length) return 'Nothing loaded';
    if (this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) return LOADING;
    if (this.at('dock', n).some(p => p.off)) return 'Still unloading';
    if (v.owned && CARRIERS[v.kind].driver && !v.driver) return 'Needs a driver';
    if (this.unfit(n)) return this.unfit(n);
    if (this.departure(this.route(v.kind, load, v).stops) > 0) return NIGHT;
    if (v.driver === 'you' && this.s.hands) return 'You’re driving this one, and you’re on your way';
    return CARRIERS[v.kind].air && this.s.storm > 0 ? 'Grounded by the storm' : null;
  }
  /** Ready to go, but its round doesn't fit in the delivery window any more today. */
  dawn(n) { return this.cantSend(n) === NIGHT; }
  /** Have it leave by itself when the window opens, or take that back. */
  book(n) { if (!this.dawn(n)) return false; const v = this.s.docks[n]; v.go = !v.go; return true; }
  send(n) {
    if (this.cantSend(n)) return false;
    const s = this.s, v = s.docks[n], list = this.drops(n), r = this.route(v.kind, list, v);
    if (list.length > 3 && list.every(p => p.d === list[0].d)) s.stats.neat++;
    this.unplan(n);
    if (v.kind === 'van' && volume(list) === CARRIERS.van.cap) s.stats.full++;
    const own = s.fleet.find(f => f.id === v.fleet); if (own) own.busy = true;
    this.pay(-r.cost, v.owned ? 'fuel' : 'courier'); // hire goes on account, so a broke player can still send the load that pays
    list.forEach((p, i) => { p.where = 'trip'; p.n = v.id; p.eta = r.stops[i]; delete p.dock; });
    // one roll per trip, for the riskiest district on the route
    const ds = list.map(p => DISTRICTS.find(d => d.id === p.d)), hot = list.some(p => s.contracts.find(c => c.id === p.contract)?.shady);
    const who = this.mate(v.driver), calm = who ? TRAITS[who.trait].risk || 1 : 1;
    const ambush = .035 * Math.max(...ds.map(d => d.ambush || 0)) * calm, scan = ((hot ? .12 : .01) * Math.max(...ds.map(d => d.scan || 1)) + s.trace * .0025) * calm;
    const x = this.rnd(), ev = s.delivered < 6 ? null : x < ambush ? 'ambush' : x < ambush + scan ? 'scan' : null;
    s.trips.push({ ...v, t: 0, secs: r.secs, km: r.km, cost: r.cost, load: list.length, stops: list.map((p, i) => ({ d: p.d, x: p.x, y: p.y, at: r.stops[i] })), ev, evAt: r.stops[0] * .7, hold: 0 });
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
    else if (choice === 'reroute') { const more = trip.secs * .4, { x, y } = this.where(trip); if (trip.stops) { for (const w of trip.stops) if (w.at > trip.t) w.at += more; trip.stops.push({ x, y, at: trip.t }); trip.stops.sort((a, b) => a.at - b.at); } trip.secs += more; trip.detour = true; for (const p of load) p.eta += more; text = 'Taking the long way round.'; }
    else if (this.rnd() < .5) text = 'Got away with it.';
    else if (e.kind === 'ambush') { const p = this.pick(load); if (p) this.lose(p); text = 'They took a box.'; }
    else { const fine = Math.round(e.fee * 2.2); this.pay(-fine, 'fine'); s.trace = Math.min(100, s.trace + 12); text = `Fined $${fine}.`; }
    this.emit('answer', { text });
  }

  // ------------------------------------------------------------ building
  cantGrow() { const next = STAGES[this.s.stage + 1]; return !next ? 'Top floor for now' : this.s.delivered < next.need ? `Deliver ${next.need - this.s.delivered} more` : this.s.cash < next.cost ? `Costs $${next.cost}` : null; }
  grow() { if (this.cantGrow()) return false; const s = this.s, all = this.zones.length; this.pay(-STAGES[s.stage + 1].cost, 'building'); s.stage++; for (const r of s.rules) if (r?.zones.length === all) r.zones = this.zones; s.racks[0] = true; if (s.stage === 1) this.starter(); this.recruit(); this.emit('stage', { stage: s.stage }); return true; }
  cantPart(k) { const s = this.s, { cost, stage, gear } = PARTS[k], n = s[k]; return gear && !s.equip[gear] ? `Needs the ${EQUIP[gear].name}` : n >= cost.length ? 'Built' : s.stage < stage[n] ? `Needs the ${STAGES[stage[n]].name}` : s.cash < cost[n] ? `Costs $${cost[n].toLocaleString('en-US')}` : null; }
  buyPart(k) { if (this.cantPart(k)) return false; const s = this.s; this.pay(-PARTS[k].cost[s[k]++], 'building'); if (k === 'floors') s.rooms[OFFICE] = 'office'; this.recruit(); this.emit('part', { k }); return true; }
  /** The warehouse worker who comes with the racks. */
  starter() { const s = this.s, name = NAMES.find(n => ![...s.crew, ...s.applicants].some(m => m.name === n)), m = { id: s.nextId++, name, role: 'warehouse', knack: 'warehouse', trait: 'steady', skill: 2.5, mood: 80, look: s.nextId % 6 }; m.wage = this.ask(m); s.crew.push(m); }
  buyEquip(k) { const s = this.s; if (s.equip[k] || s.cash < EQUIP[k].cost) return false; this.pay(-EQUIP[k].cost, 'equipment'); s.equip[k] = true; this.emit('equip', { k }); return true; }
  upCost(k) { return Math.round(UPGRADES[k].cost * 1.75 ** this.up(k)); }
  buyUp(k) { if (this.up(k) >= UPGRADES[k].max || this.s.cash < this.upCost(k)) return false; this.pay(-this.upCost(k), 'upgrade'); this.s.up[k] = this.up(k) + 1; this.refill(); return true; }
  setRoom(i, k) {
    const s = this.s, had = s.rooms[i];
    if (i === OFFICE || k === 'office' || i >= this.rooms || (k && (this.maxed(k) || s.cash < ROOMS[k].cost))) return false;
    if (had) this.pay(Math.round(ROOMS[had].cost * .5), 'sold');
    if (k) this.pay(-ROOMS[k].cost, 'room');
    s.rooms[i] = k || null; this.byLift(); this.recruit();
    this.emit('room', { i });
    return true;
  }
  /** The crew's lift only stops at the back of the first office floor, so a lounge anywhere else swaps places with a unit there. The server room keeps its desk next to it if it can. */
  byLift() {
    const r = this.s.rooms, i = r.indexOf('lounge'); if (i <= OFFICE) return;
    const swap = j => { [r[i], r[j]] = [r[j], r[i]]; }, paired = () => r.includes('dispatch') && this.beside(r.indexOf('dispatch')).some(j => r[j] === 'server'), had = paired(), at = [1, 0].sort((a, b) => !!r[a] - !!r[b]);
    for (const j of at) { swap(j); if (!had || paired()) return; swap(j); } swap(at[0]);
  }
  beside(i) { return [i % 3 > 0 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1, i % 6 < 3 ? i + 3 : i - 3, i - 6, i + 6].filter(j => j >= 0 && this.s.rooms[j]); }
  /** You have as many of these units as you can. */
  maxed(k) { return this.s.rooms.filter(r => r === k).length >= (ROOMS[k].max || 1); }
  /** What a unit is worth: 0 without it, 1 with it, and a second one adds half. */
  room(k) { const n = this.s.rooms.filter(r => r === k).length; return n ? .5 + n / 2 : 0; }

  // ------------------------------------------------------------ people and fleet
  /** Someone new looks for work in every job on either shift that has a place and nobody waiting. At payday they all make way for others. */
  recruit(all, roles = Object.keys(JOBS)) {
    const s = this.s; if (all) s.applicants = []; const taken = new Set([...s.crew, ...s.applicants].map(m => m.name));
    for (const night of [false, true]) for (const role of roles) if (!this.cantTake(role, night) && !s.applicants.some(m => m.role === role && !!m.night === night)) {
      const name = this.pick(NAMES.filter(n => !taken.has(n)));
      taken.add(name);
      const m = { id: s.nextId++, name, role, knack: role, night, trait: this.pick(Object.keys(TRAITS)), skill: Math.round(this.between(1, 2.6 + s.stage * 1.6) * 10) / 10, mood: 80, look: Math.floor(this.rnd() * 6) };
      m.wage = this.ask(m); s.applicants.push(m);
    }
  }
  /** The scale for the job and grade. Nobody earns more than the top of it. */
  ask(m) { return Math.round(scale(m)[grade(m)] * (1 - .15 * this.room('lounge'))); }
  /** Room for this many on a shift: everyone its jobs can take. */
  places(night) { return Object.values(JOBS).reduce((n, j) => n + (night && j.day ? 0 : j.max[this.s.stage]), 0); }
  /** A vehicle of yours with nobody to drive it. */
  get undriven() { const s = this.s; return s.fleet.find(f => CARRIERS[f.kind].driver && !s.crew.some(c => c.id === f.driver)); }
  /** The place a job is done in that you don't have yet, or null. */
  unready(role) { const s = this.s; return role === 'operator' && !this.room('dispatch') ? 'Needs an automation desk' : role === 'mechanic' && !this.room('workshop') ? 'Needs a workshop' : ['sales', 'manager'].includes(role) && !s.floors ? 'Needs an office floor' : null; }
  cantTake(role, night = false) { const no = night && JOBS[role].day ? 'Only works days' : this.unready(role); if (no) return no; const max = JOBS[role].max[this.s.stage]; return this.crew(role, !!night).length >= max ? `Only ${max} here for now` : null; }
  hire(id) {
    const s = this.s, i = s.applicants.findIndex(m => m.id === id);
    if (i < 0 || s.stage < 1 || this.cantTake(s.applicants[i].role, s.applicants[i].night)) return false;
    const m = s.applicants.splice(i, 1)[0];
    s.crew.push(m);
    const f = m.role === 'driver' && this.undriven;
    if (f) f.driver = m.id;
    if (this.undriven) this.recruit(false, ['driver']); // no waiting for payday with a vehicle standing idle
    this.emit('hired', { id: m.id });
    return true;
  }
  /** Give someone another job, on that job's pay. */
  assignJob(id, role) {
    const s = this.s, m = s.crew.find(m => m.id === id);
    if (!m || m.role === role || this.cantTake(role, m.night) || s.fleet.some(f => f.driver === id && f.busy)) return false;
    for (const f of s.fleet) if (f.driver === id) f.driver = null;
    this.letGo(id);
    m.role = role; m.wage = this.ask(m);
    const f = role === 'driver' && this.undriven; if (f) f.driver = id;
    this.emit('job', { id });
    return true;
  }
  /** What a raise brings someone to: what they're due, else the next step of the scale. undefined at the top of it. */
  nextPay(m) { const ask = this.ask(m); return m.wage < ask ? ask : scale(m).find(p => p > m.wage); }
  raise(id) { const m = this.s.crew.find(m => m.id === id), to = m && this.nextPay(m); if (!to) return; m.wage = to; m.mood = Math.min(100, m.mood + 18); }
  fire(id, quit) { const s = this.s, i = s.crew.findIndex(m => m.id === id); if (i < 0) return; const m = s.crew.splice(i, 1)[0]; for (const f of s.fleet) if (f.driver === id) f.driver = null; this.letGo(id); this.emit(quit ? 'quit' : 'fired', { id, name: m.name }); }
  assign(fleetId, crewId) { const f = this.s.fleet.find(f => f.id === fleetId); if (!f || f.busy || this.s.fleet.some(g => g.driver === crewId && g.busy)) return false; for (const g of this.s.fleet) if (g.driver === crewId) g.driver = f.driver; f.driver = crewId; return true; }
  /** Whatever someone had claimed is free again. */
  letGo(id) { for (const p of this.s.packages) if (p.job?.who === id) this.release(p); for (const f of this.s.fleet) if (f.fix === id) f.fix = null; }
  // ------------------------------------------------------------ maintenance
  /** Why the drone at a pad can't be loaded or sent, or null. */
  unfit(n) { const f = this.pad(n) && this.home(n); return !f ? null : f.fix ? 'Being serviced' : f.wear >= 100 ? 'Worn out. Needs a service' : null; }
  /** The drone most in need of a service that stands empty on its pad, with a workshop to do it from. */
  get worn() { return this.room('workshop') && this.s.fleet.filter(f => !f.fix && (f.wear >= TIRED || f.due) && this.s.docks[f.bay]?.fleet === f.id && !this.s.packages.some(p => p.where === 'dock' && p.n === f.bay || p.job?.to === 'dock' && p.job.n === f.bay)).sort((a, b) => b.wear - a.wear)[0] || null; }
  service(who) { const f = this.worn; if (f) f.fix = who; return f; }
  /** Work on it for a while. True when it's as good as new. */
  mend(f, secs, skill) { f.wear = Math.max(0, f.wear - secs * (1.6 + .22 * skill)); if (f.wear) return false; f.fix = null; f.due = false; this.emit('serviced', { n: f.bay }); return true; }
  cantBuy(kind) {
    const s = this.s, c = CARRIERS[kind]; if (s.stage < c.stage) return `Opens at ${STAGES[c.stage].name}`; if (kind === 'android' && !s.droid) return 'Needs the android agency';
    if (!this.lots(kind).length) return c.air ? 'Needs a free drone pad' : 'Needs another dock'; if (c.air && !this.room('workshop')) return 'Needs a workshop';
    return s.cash < c.price ? `Costs $${c.price}` : null;
  }
  buyVehicle(kind) {
    const s = this.s, c = CARRIERS[kind]; if (this.cantBuy(kind)) return false;
    this.pay(-c.price, 'vehicle');
    const spare = c.driver && s.crew.find(m => m.role === 'driver' && !s.fleet.some(f => f.driver === m.id));
    s.fleet.push({ id: s.nextId++, kind, driver: spare ? spare.id : null, busy: false, km: 0, wear: 0, fix: null, bay: this.lots(kind)[0] });
    if (this.undriven) this.recruit(false, ['driver']);
    return true;
  }
  /** Why a vehicle of yours can't give up its dock now, or null. */
  stuck(f) { const n = this.s.docks.findIndex(v => v?.fleet === f.id); return f.fix ? 'Being serviced' : n >= 0 && (this.at('dock', n).length || this.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n)) ? 'Unload or send it first' : null; }
  undock(f) { const s = this.s, n = s.docks.findIndex(v => v?.fleet === f.id); if (n < 0) return; const { id } = s.docks[n]; this.unplan(n); s.docks[n] = null; this.emit('leave', { n, id }); }
  /** Why a vehicle of yours can't move to another dock, or null. If another one of yours lives there, they swap. */
  cantMove(f, n) { const g = this.home(n); return f.bay === null || g === f || !this.berths(f.kind).includes(n) ? 'Not possible' : this.stuck(f) || g && this.stuck(g) || null; }
  moveVehicle(id, n) {
    const s = this.s, f = s.fleet.find(f => f.id === id), g = this.home(n); if (!f || this.cantMove(f, n)) return false;
    this.undock(f); if (g) this.undock(g); for (const k of [f.bay, n]) if (s.plans[k]) { this.unplan(k); s.plans[k] = null; } // what was picked for the next load is picked again
    if (g) g.bay = f.bay; f.bay = n; return true;
  }
  /** Half its price back. Not while it's out or has boxes in it. */
  sellVehicle(id) {
    const s = this.s, f = s.fleet.find(f => f.id === id); if (!f || f.busy || this.stuck(f)) return false; this.undock(f);
    if (f.wait !== undefined) this.emit('unpark', { id }); s.fleet.splice(s.fleet.indexOf(f), 1); this.pay(CARRIERS[f.kind].price / 2, 'vehicle'); return true;
  }
  /** Seconds until a vehicle of yours is back from its run, or 0. */
  /** Where a vehicle on the road is, in km from home. next: the zone it's heading for, undefined on the way back, which for a hired one is to the hire place. there: it's already in that zone. from: where it was last, k: how much of the way from there is done. way: the stops it still has to make, then where it goes back to. */
  where(t) {
    const stops = t.stops || this.at('trip', t.id).map(p => ({ d: p.d, x: p.x, y: p.y, at: p.eta })).sort((a, b) => a.at - b.at); // trips in older saves didn't keep theirs
    const all = [{ x: 0, y: 0, at: 0 }, ...stops, { ...t.owned ? { x: 0, y: 0 } : { x: HIRE.x, y: HIRE.y }, at: Math.max(t.secs, t.t + .01) }], i = all.findIndex(w => w.at > t.t), a = all[i - 1], b = all[i], k = (t.t - a.at) / (b.at - a.at);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, from: a, k, next: b.d, there: !!b.d && a.d === b.d, way: all.slice(i) };
  }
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
    this.recruit(true);
    this.emit('payday', { bill });
  }

  // ------------------------------------------------------------ the crew's work
  /** Can't wait at all: a 2-hour rush, or anything that's late. */
  rushed(p) { return p.svc === 'rush' || p.due < this.s.time; }
  /** Priority: that, or hot: nearly due and no vehicle was meant to take it. */
  hurried(p) { return this.rushed(p) || !!p.hot; }
  /** Next box for someone, claimed for them. at: the floor they're on, so they finish there before taking the lift. rush keeps to boxes that can't wait. */
  chore(who, role = 'loader', rush = false, at = 0) {
    if (who !== 'you' && !this.works(this.mate(who))) return null;
    const none = r => !this.crew(r).length, out = at && (none('warehouse') || !this.at('down').some(p => p.leg === 2 && !p.job)) ? ['gather', 'load'] : ['load', 'gather']; // a lift can't unload onto a full deck, so with someone else at the racks that comes first
    const jobs = role === 'sorter' ? ['scan', 'load', 'back'] : role === 'warehouse' || role === 'mechanic' ? ['shelve', 'gather', 'load'] : role === 'loader' ? [...out, 'back', 'ready', 'prep'] : at ? ['gather', 'shelve', 'load', 'back', 'scan'] : ['load', 'back', 'gather', 'scan', 'shelve'];
    const hot = !this.s.alarm?.told ? [] : at ? ['gather', 'load'] : ['load', 'gather']; // management wants the late ones out: everyone's first job, whatever they normally do
    // the 3D layer counts who else is on a floor. Nobody comes down for a box when two are there to take it, and the last one on the ground stays to clear the lift
    const n = f => this.crewOn(f, who), skip = who === 'you' || !this.crewOn ? [] : at ? n(0) > 1 ? ['load', 'back', 'scan', 'ready'] : [] : (role === 'loader' || hot.length) && !n(0) && n(1) ? ['gather'] : [];
    const spare = role === 'loader' ? ['load', 'ready'] : []; // with nothing else to do they fetch what a vehicle wants from the floor too
    for (const [j, r, sorts = role !== 'loader'] of [...hot.map(j => [j, true]), ...[...jobs, 'tote'].map(j => [j, rush]), ...spare.map(j => [j, rush, true])]) if (!skip.includes(j)) { const p = this[j](who, r, sorts); if (p) return p; } return null;
  }
  /** How many of a machine there are on floor f: 0 is the garage, 1 the racks. */
  rigs(k, f) { return !this.s.equip[k] || f && !this.stage.store ? 0 : this.s[k + f]; }
  /** Every machine of the kind it needs is taken on that floor, by people with other boxes. */
  queued(p) { const up = q => ['up', 'store'].includes(q.where), need = SIZES[p.size].need; return !!need && this.s.packages.filter(q => q.job && SIZES[q.size].need === need && up(q) === up(p)).length >= Math.max(1, this.rigs(need, +up(p))); }
  /** The boxes someone can start on, soonest due first. */
  first(list, rush) { return list.filter(p => !p.job && !this.queued(p) && (!rush || this.hurried(p)) && (!this.handy || this.handy(p))).sort((a, b) => a.due - b.due || this.hurried(b) - this.hurried(a) || (b.dock !== undefined) - (a.dock !== undefined) || a.seq - b.seq); }
  take(list, to, who) { return list.find(p => !this.claim(p, to, typeof to === 'string' && to !== 'dock' ? to === 'down' ? p.dock : 0 : p.dock, who)) || null; }
  /** The boxes to take along with p, claimed for the same person: three to six light ones on a trolley (cart: there is one), else two small ones in the hands, else only p. In the hands the first goes on top of the second. */
  more(p, who, cart = true) {
    const { to, n } = p.job, { where } = p, one = [p], ways = { floor: ['up', 'bay', 'dock', 'store'], up: ['store', 'down'], store: ['down', 'dock'], down: ['dock'], bay: ['dock'] }[where];
    if (heavy(p.size) || !ways?.includes(to)) return one; p.job.cart = true; // taken together, so they don't stand in each other's way
    const near = q => where === 'store' ? Math.abs(CELLS[q.n].bay - CELLS[p.n].bay) : where === 'floor' ? this.far?.(q, who) || 0 : -(q.spot || 0), // from a lift the front row goes first
      all = this.first(this.at(where).filter(q => !heavy(q.size) && (where !== 'bay' || q.n === p.n) && (to === 'dock' ? q.dock === n : to === 'bay' ? this.bayFor(q, who) === n : to === 'down' ? q.dock !== undefined && !this.pad(q.dock) : !this.direct(q) && (where !== 'floor' || this.bayFor(q, who) === undefined)))).sort((a, b) => near(a) - near(b));
    const add = q => { if (this.claim(q, to, to === 'down' ? q.dock : to === 'dock' || to === 'bay' ? n : 0, who)) return false; return q.job.cart = true; };
    if (cart && where !== 'bay') { const list = [p]; for (const q of all) if (list.length < CART && add(q)) list.push(q); if (list.length > 2) return list; for (const q of list.slice(1)) this.release(q); }
    const high = q => CELLS[to === 'store' ? q.cell : where === 'store' ? q.n : 0].h > 1; // two on top of each other are out of reach on the top shelf
    if (p.size === 'S') for (const q of all) if (q.size === 'S' && add(q)) { if (to === 'bay') return [q, p]; if (!high(q)) return [p, q]; if (!high(p) && this.before(q) !== p) return [q, p]; this.release(q); }
    delete p.job.cart; return one;
  }
  /** Straight from the floor to its vehicle: in the garage, when the vehicle is at the dock, when it's rush, or when the racks are full. */
  direct(p) { return p.where === 'floor' && p.dock !== undefined && (!this.stage.store || !!this.s.docks[p.dock] || this.hurried(p) || this.cellFor(p) === undefined); }
  /** Due before the next closing time, or priority. */
  urgent(p) { return this.hurried(p) || p.due <= this.today + 1; }
  /** The floor bay a box on the floor goes to once it's scanned: that of the dock whose vehicle wants it. Without a vehicle a priority box, which never goes to the racks, waits at the dock with no vehicle and the fewest boxes, else in the same-day area. What's due today goes there first. Undefined if there's none for it. */
  bayFor(p, who) {
    const s = this.s, can = n => !this.cant(p, 'bay', n, who); if (p.dock !== undefined) return !this.pad(p.dock) && can(p.dock) ? p.dock : undefined;
    const docks = [...s.docks.keys()].filter(n => this.has(n) && !this.pad(n)).sort((a, b) => !!s.docks[a] - !!s.docks[b] || this.bound(a) - this.bound(b)); return (this.rushed(p) ? [...docks, ...TODAY] : [...TODAY, ...docks]).find(can);
  }
  /** Priority boxes whose vehicle isn't there yet. */
  ahead(who) { return this.first(this.at('floor').filter(p => p.dock === undefined || !this.s.docks[p.dock]), true).find(p => { const n = this.bayFor(p, who); return n !== undefined && !this.claim(p, 'bay', n, who); }) || null; }
  /** Sorting: every box on the floor, whatever contract it's from, the closest one first. What it is only shows once it's scanned. To its floor bay, or else up to the racks. */
  scan(who, rush) {
    if (!this.stage.store) return null; const l = this.first(this.at('floor'), rush); if (this.far) l.sort((a, b) => this.far(a, who) - this.far(b, who));
    return l.find(p => { const n = this.bayFor(p, who); return n !== undefined ? !this.claim(p, 'bay', n, who) : !this.direct(p) && !this.claim(p, 'up', 0, who); }) || null;
  }
  shelve(who, rush) { return this.take(this.first(this.at('up'), rush), 'store', who); }
  /** Someone is taking boxes to another floor in the crew's lift: to the roof, or between the garage and the racks. One load at a time, so the others get to use it. */
  get lifting() { return this.s.packages.some(p => p.job && (p.job.to === 'dock' ? this.pad(p.job.n) || p.where === 'store' : p.job.to === 'store' && p.where === 'floor')); }
  /** With nothing else to do and no room on the goods lifts, light boxes go by the crew's lift. sorts: up to the racks too. */
  tote(who, rush, sorts = true) {
    if (!this.stage.store || this.lifting) return null; const l = this.first(this.s.packages.filter(p => !heavy(p.size)), rush);
    return this.take(l.filter(p => p.where === 'store' && p.dock !== undefined && !this.pad(p.dock) && this.cant(p, 'down', p.dock, who)), 'dock', who) || sorts && this.take(l.filter(p => p.where === 'floor' && !this.direct(p) && this.cant(p, 'up', 0, who)), 'store', who) || null;
  }
  /** Everything upstairs: in the racks, or still at the lift. */
  get above() { return [...this.at('store'), ...this.at('up')]; }
  gather(who, rush) { if (!this.stage.store) return null; const l = this.first(this.above.filter(p => p.dock !== undefined), rush); return this.take(l.filter(p => !this.pad(p.dock)), 'down', who) || (this.lifting ? null : this.take(l.filter(p => this.pad(p.dock)), 'dock', who)); }
  /** Loaders leave the floor to the sorters, if there are any, except for priority boxes and what goes to the roof, until they have nothing else to do. */
  sorted(p, sorts) { return sorts || p.where !== 'floor' || !this.crew('sorter').length || this.hurried(p) || p.dock !== undefined && this.pad(p.dock); }
  /** From the floor to the bay: priority boxes, and what a vehicle that isn't there yet has been ordered to take. */
  ready(who, rush, sorts = true) { return this.stage.store ? this.ahead(who) || this.first(this.at('floor').filter(p => p.dock !== undefined && !this.pad(p.dock) && this.sorted(p, sorts) && this.s.docks[p.dock]?.state !== 'ready'), rush).find(p => !this.claim(p, 'bay', p.dock, who)) || null : null; }
  /** With nothing ordered, the start of a load for each dock with no vehicle or order: light boxes for one zone, soonest due first, that its standing order would take. Only the back row of the bay, so they never stand in the way. */
  prep(who, rush) {
    if (!this.stage.store) return null; const s = this.s, l = this.first(this.above, rush); if (l.some(p => p.dock !== undefined && !this.pad(p.dock))) return null;
    for (const n of s.docks.keys()) {
      if (!this.has(n) || this.pad(n) || this.slot(n) || this.bound(n) > 2) continue; const r = s.rules[n], begun = s.packages.find(p => ['down', 'bay'].includes(p.where) && p.n === n || p.job?.to === 'down' && p.job.n === n);
      const p = l.find(p => p.dock === undefined && !heavy(p.size) && (!begun || p.d === begun.d) && (!r?.on || this.wants(r, p)) && !this.claim(p, 'down', n, who)); if (p) return p;
    }
    return null;
  }
  load(who, rush, sorts = true) {
    const s = this.s, l = this.first(s.packages.filter(p => p.dock !== undefined && s.docks[p.dock] && (p.where === 'down' || p.where === 'bay' || this.direct(p) && this.sorted(p, sorts)) && !(this.pad(p.dock) && this.lifting)), rush), p = this.take(l, 'dock', who); if (p) return p;
    // no vehicle for it yet, or not any more: out of the lift and onto the bay. The same for a box that's been taken off the list
    for (const p of this.first(s.packages.filter(p => p.where === 'down' || p.where === 'dock' && p.off)).filter(p => !rush || p.off || this.hurried(p))) for (const n of [p.n, ...s.docks.keys()]) if (this.has(n) && !this.pad(n) && !this.claim(p, 'bay', n, who)) return p;
    return null;
  }
  /** Left on a bay by the last vehicle and not wanted by the one there now, or in the way of a box that is wanted. */
  back(who, rush) { return this.take(this.first(this.at('bay').filter(p => p.dock === undefined && (this.slot(p.n)?.order || this.at('bay', p.n).some(q => q.dock !== undefined && this.before(q) === p))), rush), 'up', who); }
  options() { return Object.keys(CARRIERS).filter(k => !CARRIERS[k].air && (k !== 'android' || this.s.droid)).map(kind => ({ kind })); } // everything that can be hired
  /** Tips a load would bring, less anything lost to being overdue. */
  extra(load, stops, wait) { wait = this.departure(stops, wait); return load.reduce((n, p, i) => n + this.worth(p, this.s.time + wait + stops[i]).all - p.pay, 0); }
  /** How many boxes of an order would be late if this kind of vehicle came for them now, and how long they'd take on average. What doesn't fit goes with the next one of its kind. */
  haste(kind, { load, stops }, all) {
    const now = this.s.time, wait = arriving(kind) + 20 + load.length * 6, go = this.departure(stops, wait), mean = l => l.reduce((a, b) => a + b, 0) / l.length, rest = all.filter(p => !load.includes(p));
    const at = [...stops.map(t => go + t), ...rest.map((_, i) => go + mean(stops) + wait * Math.ceil((i + 1) / load.length))]; // shortcut: as if this dock moved them all, count the other docks if it hires too many vans
    return { late: [...load, ...rest].filter((p, i) => p.due >= now && now + at[i] > p.due).length, mean: mean(at) };
  }
  /** The best paid way to move an order from a dock, per box, counting the time it keeps the dock busy. In the yard it has to be able to take the most urgent box. desk: what the automation desk may hire. It wants the fewest boxes late, then the quickest to within half an hour, and only then the best paid. */
  advise(o, n, desk) {
    let win = null; const all = this.pool(o, n), top = all[0];
    for (const { kind } of this.options()) {
      if (desk && !['best', 'spare', kind].includes(desk) || !this.berths(kind).includes(n) || this.cantCall(kind) || !CARRIERS[kind].air && top && !fits(kind, top.size)) continue; const q = this.quote(kind, o, n); if (!q.load.length) continue;
      const h = desk && this.haste(kind, q, all), score = (q.cost - q.extra + 40) / q.load.length + (h ? h.late * 1e8 + Math.round(h.mean / 30) * 1e4 : 0); if (!win || score < win.score) win = { kind, ...q, score };
    }
    return win;
  }
  /** A dock that could still take a rush job: a free one, or a vehicle with room. */
  get handyDock() { return this.s.docks.some((v, n) => this.has(n) && !this.pad(n) && (v ? v.state === 'ready' && volume(this.meant(n)) < CARRIERS[v.kind].cap - 2 : !this.home(n))); }
  /** Something you've promised is overdue and not delivered yet. */
  get behind() { return this.s.packages.some(p => p.due < this.s.time); }
  late(p) { return p.due < this.s.time; }
  /** Late, and not on its way yet. */
  get overdue() { return this.s.packages.filter(p => this.late(p) && p.where !== 'trip'); }
  /** The manager drops everything to get late boxes out, together with the operator at the automation desk. It takes both. */
  get rescuing() { return this.room('dispatch') > 0 && this.crew('manager').length > 0 && this.crew('operator').length > 0 && this.overdue.length > 0; }
  /** The vehicle at a dock can leave with a late box: nothing keeps it here. */
  willing(n) { const v = this.s.docks[n]; return !!v && (!v.owned || this.able(n)) && !this.unfit(n) && !(CARRIERS[v.kind].air && this.s.storm > 0); }
  /** It's about to leave with late boxes, so nothing else is put aboard. */
  dashing(n) { return !!this.s.docks[n]?.urgent && this.running && !this.shut && this.meant(n).some(p => this.late(p)); }
  /** A way out for every late box: a vehicle that's here and has room, else one hired for them, else room made in one that's here. */
  arrange() {
    const s = this.s, docks = [...s.docks.keys()], open = () => this.overdue.filter(p => p.where !== 'dock' && p.job?.to !== 'dock' && !(p.dock !== undefined && this.willing(p.dock))).sort((a, b) => a.due - b.due);
    const there = p => docks.filter(n => this.willing(n) && !s.docks[n].skip.includes(p.id)), put = (n, p) => { const v = s.docks[n], { mine } = v; if (!this.add(n, p)) return false; v.mine = mine; return true; }; // one you took off yourself isn't put back
    for (const p of open()) there(p).some(n => put(n, p));
    for (const n of docks.filter(n => this.has(n) && !this.pad(n) && !s.docks[n] && (!this.home(n) || this.lends(n))).sort((a, b) => !!this.home(a) - !!this.home(b))) {
      const list = open(); if (!list.length) break; for (const p of list) delete p.dock; // from a vehicle that can't take it now
      const o = { what: 'rush', zones: [...new Set(list.map(p => p.d))], top: null }, a = this.advise(o, n, 'best'); if (a && this.call(a.kind, o, n) >= 0) this.emit('rescue', { n, kind: a.kind });
    }
    for (const p of open()) {
      const spare = n => this.meant(n).filter(q => !this.late(q)), n = there(p).filter(n => fits(s.docks[n].kind, p.size) && holds(s.docks[n].kind, [...this.meant(n).filter(q => this.late(q)), p])).sort((a, b) => volume(spare(a).filter(q => q.where === 'dock')) - volume(spare(b).filter(q => q.where === 'dock')))[0]; if (n === undefined) continue;
      let out = false; while (this.cantAdd(n, p)) { const q = spare(n).sort((a, b) => (a.where === 'dock') - (b.where === 'dock') || b.due - a.due).find(q => !this.cantRemove(n, q)); if (!q) break; out ||= q.where === 'dock'; this.remove(n, q); } // what isn't aboard yet first, then what can wait longest
      put(n, p); if (out) this.emit('unload', { n, kind: s.docks[n].kind });
    }
    for (const p of this.overdue) if (s.docks[p.dock]) s.docks[p.dock].urgent = true;
  }
  /** A manager signs what fits, once nothing is late, pays what's due and settles trouble on the road. Late boxes come before pay and contracts. When you cover the job you only sign. visiting, set by the 3D layer: the manager has got to the automation desk. */
  manage(dt) {
    const s = this.s, own = this.crew('manager')[0], m = own || (this.duty === 'manager' && s.upstairs && s.set.sign && BOSS); if (!m) return;
    if ((s.desk = (s.desk || 0) - dt) > 0) return;
    s.desk = 12 - .7 * level(m);
    if (own && s.event) { this.answer(s.event.fee < Math.max(60, s.cash * .2) ? 'pay' : 'reroute'); this.learn(m.id, .1); return; }
    if (own && this.rescuing) { if (this.visiting?.() === false) { s.desk = .5; return; } s.desk = 4; if (s.alarm && !s.alarm.told) { s.alarm.told = true; this.emit('told'); this.learn(m.id, .1); } this.arrange(); return; }
    const due = own && s.crew.find(c => c.wage < this.ask(c)); if (due && s.cash > 300) { this.raise(due.id); this.emit('raised', { name: due.name, wage: due.wage }); return; }
    if (!s.set.sign || this.behind || this.at('floor').length > this.stage.slots * .4) return;
    const each = o => o.pay / o.items.length, o = s.offers.filter(o => (!o.shady || s.set.shady) && !this.blocked(o) && (o.svc !== 'rush' || this.handyDock)).sort((a, b) => each(b) - each(a))[0];
    if (o) { this.accept(o.id); this.emit('signed', { client: o.client }); this.learn(m.id, .06); }
  }
  /** One of your own is in and has something to do: it's being loaded, or its order asks for boxes that are here. Not when it can't leave, or nobody has given it an order. */
  useful(f) {
    const n = f.bay, v = this.s.docks[n], r = this.s.rules[n]; if (f.busy || n === null) return false; if (v?.fleet !== f.id) return true; // it's waiting on the street, or just coming in
    const o = v.order || !v.mine && r?.on && r; return this.willing(n) && (this.meant(n).length > 0 || !!o && this.takes(v.kind, o, n).length > 0);
  }
  /** None of your own vehicles can take anything: they're out, can't leave or have nothing to do. */
  get allOut() { return !this.s.fleet.some(f => this.useful(f)); }
  /** The desk may hire for this dock. */
  hires(n) { const r = this.rule(n), o = this.s.plans[n]; return this.has(n) && !this.pad(n) && r.on && !!r.call && (!this.home(n) || this.lends(n) && (!o?.set || !!o.desk)) && (r.call !== 'spare' || this.allOut); }
  /** Whether the desk keeps a box for your vehicle that's out: only if it's back within half an hour, and never a priority box, unless nothing else could take it any sooner. */
  keeps(n, p) { return this.shut || !(p && this.hurried(p)) && this.backIn(this.home(n)) <= SOON || !this.running || !this.s.docks.some((_, i) => this.hires(i)); }
  /** Your own vehicle is there and somebody can take it out. */
  able(n) { const v = this.s.docks[n]; return !!v?.owned && (!CARRIERS[v.kind].driver || !!v.driver) && !this.unfit(n); }
  /** The docks in the order they get boxes: your own vehicles first, then hired ones, then your own that are out, then the free docks. */
  get turns() { const by = n => this.able(n) ? 0 : this.s.docks[n] ? 1 : this.home(n) ? 2 : 3; return [...this.s.docks.keys()].sort((a, b) => by(a) - by(b)); }
  /** The automation desk works through the docks you set up. */
  automate(dt, turn) {
    const s = this.s, on = this.running; if (on !== !!s.auto) { s.auto = on; this.emit('auto', { on, turn }); }
    if (!on || (s.think = (s.think || 0) - dt * this.room('dispatch') * (.7 + .08 * (this.skill('operator') || BOSS.skill)) * (this.beside(s.rooms.indexOf('dispatch')).some(j => s.rooms[j] === 'server') ? 2 : 1)) > 0) return;
    s.think = 3; const op = this.crew('operator')[0], did = () => op && this.learn(op.id, .05);
    this.turns.forEach(n => {
      const v = s.docks[n]; if (!this.has(n)) return; const r = this.rule(n), o = { what: r.what, zones: r.zones, top: r.top };
      if (v) {
        if (v.state !== 'ready') return; if (this.reason(n) && this.send(n)) return did();
        if (r.on && !v.mine && !v.order && (!v.owned || this.able(n))) { v.order = o; this.fill(n); }
        if (r.on && r.call && !v.mine && !this.meant(n).length && !this.at('dock', n).length) this.dismiss(n); // what it was called for has gone
        return;
      }
      if (this.hires(n) && this.summon(n, o, r.call)) return did(); if (!this.home(n)) return;
      if (s.plans[n]?.desk && !this.keeps(n)) this.order(n, null); else if (r.on && !s.plans[n]?.set && this.keeps(n)) this.order(n, o, true); // picked and waiting for when it's back
    });
  }
  /** Hire a vehicle for a dock by its rule, if there's anything the ones already there won't take. At night nothing can leave, so then only if enough is waiting or something is due soon. */
  summon(n, o, kind) {
    const s = this.s, taken = new Set(s.docks.flatMap((v, i) => v?.order && (!v.owned || this.able(i)) && !this.waiter(i) ? this.takes(v.kind, v.order, i) : [])), list = this.pool(o, n).filter(p => !taken.has(p)), due = Math.min(...list.map(p => p.due)) - s.time; if (!list.length || this.shut && volume(list) < 8 && due > 6 * HOUR) return false;
    if (s.plans[n]) { this.unplan(n); s.plans[n] = null; } // what it had picked for your own goes with this one
    const a = this.advise(o, n, kind); if (!a || this.call(a.kind, o, n) < 0) return false;
    s.docks[n].mine = false; return true;
  }


  // ------------------------------------------------------------ clock
  tick(dt) {
    const s = this.s, was = Math.floor(s.time / SHIFT);
    s.time += dt; if (this.shut !== !!s.shut) { s.shut = this.shut; this.emit('night', { on: s.shut }); }
    const turn = this.onShift === !!s.off; if (turn) { s.off = !s.off; if (s.crew.length) this.emit('shift', { on: !s.off }); }
    if (Math.floor(s.time / SHIFT) > was) this.payday();
    s.trace = Math.max(0, s.trace - dt * .06 * (1 + .4 * this.up('clean')));
    if ((s.weatherIn -= dt) <= 0) { s.storm = s.storm > 0 ? 0 : 1; s.weatherIn = s.storm ? this.between(45, 80) : this.between(150, 300); s.drizzle = 45; this.emit('weather', { storm: s.storm }); }
    if (!s.storm && s.drizzle > 0) s.drizzle -= dt;
    for (const o of [...s.offers]) if ((o.ttl -= dt) <= 0 || o.svc === 'rush' && !this.rushing) { s.offers.splice(s.offers.indexOf(o), 1); s.offerIn = Math.max(s.offerIn, 3); }
    if (s.offers.length < this.board && (s.offerIn -= dt * (1 + .04 * this.skill('sales') + (s.upstairs ? .25 : 0))) <= 0) { s.offers.push(this.makeOffer()); s.offerIn = 14; }
    s.docks.forEach((v, n) => { if (v?.state === 'arriving' && (v.t -= dt) <= 0) { v.state = 'ready'; this.emit('docked', { n }); } if (v?.go) { if (!this.drops(n).length) v.go = false; else this.send(n); } });
    for (const t of [...s.trips]) {
      if (s.event?.trip === t.id) continue; // waiting for an answer
      t.t += dt;
      if (t.ev && t.t >= t.evAt && !s.event) { s.event = { kind: t.ev, trip: t.id, fee: Math.round(18 + this.at('trip', t.id).reduce((n, p) => n + p.pay, 0) * .22), left: 25 }; t.ev = null; this.emit('event', s.event); continue; }
      for (const p of this.at('trip', t.id)) if (t.t >= p.eta) this.drop(t, p);
      if (t.t >= t.secs) {
        s.trips.splice(s.trips.indexOf(t), 1);
        const f = s.fleet.find(f => f.id === t.fleet);
        if (f) { f.busy = false; f.km += t.km; if (CARRIERS[f.kind].air && (f.wear = Math.min(100, f.wear + t.km * 2)) >= 100) { this.unplan(f.bay); this.emit('worn', { n: f.bay }); } this.learn(t.driver, t.km * .03); }
      }
    }
    for (const k in AWARDS) if (!s.awards[k] && AWARDS[k].at(s)) { s.awards[k] = true; this.emit('award', { k }); this.pay(AWARDS[k].cash, 'award'); }
    if (s.event && (s.event.left -= dt) <= 0) this.answer('reroute');
    for (const p of s.packages) if (p.cold && (p.where !== 'store' || !RACKS[CELLS[p.n].bay].cold) && p.where !== 'trip') p.warm = (p.warm || 0) + dt;
    this.runLifts(dt); if ((s.look = (s.look || 0) - dt) <= 0) { s.look = 1; this.turns.forEach(n => this.fill(n, true)); this.foresee(); s.docks.forEach((v, n) => { if (v) v.leaving = this.running && this.cantSend(n) === LOADING && ['late', 'time'].includes(this.cue(n)); }); } // when it's time to go nobody sets out with another box for it. Boxes go on a vehicle's list first, so only what's left over gets marked
    this.comeHome(); this.runTerms(dt); this.manage(dt); this.automate(dt, turn);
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

/** Plays by the rules at walking pace, for tests. */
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
    for (const m of [...s.applicants]) if (m.role === 'mechanic' ? s.fleet.some(f => f.kind === 'drone') : m.role !== 'driver' || s.fleet.some(f => CARRIERS[f.kind].driver && !f.driver)) sim.hire(m.id);
    sim.buyVehicle(s.fleet.length ? 'van' : 'bike'); if (s.cash > 2600) sim.buyVehicle('drone');
  }
  for (const [k, spare] of [['cart0', 2], ['yard', 1.6], ['cart1', 2.5], ['belt', 3], ['floors', 1.8], ['pads', 1.8], ['droid', 4]]) if (s.cash > PARTS[k].cost[s[k]] * spare) sim.buyPart(k);
  RACKS.forEach((r, i) => { if (s.cash > r.cost * 2.5) sim.buyRack(i); });
  if (s.floors && s.cash > 2200) [s.pads ? 'workshop' : 'dispatch', s.pads ? 'dispatch' : 'workshop', , 'server', 'lounge'].forEach((k, i) => { if (!s.rooms[i] && s.cash > ROOMS[k].cost * 1.5) sim.setRoom(i, k); });
  if (sim.running) s.docks.forEach((v, n) => sim.has(n) && Object.assign(sim.rule(n), { on: true, what: 'all', zones: sim.zones, call: 'best', empty: true }));
  if (s.deals.length && sim.sign(s.deals[0].id)) return step(3);
  const offer = s.offers.filter(o => !sim.blocked(o) && (o.svc !== 'rush' || sim.handyDock)).sort((a, b) => b.pay / b.items.length - a.pay / a.items.length)[0];
  if (offer && sim.at('floor').length < sim.stage.slots * .4) { sim.accept(offer.id); return step(3); }
  if (!sim.running) s.docks.forEach((v, n) => {
    if (!sim.has(n)) return; const hot = sim.pool({ what: 'rush', zones: sim.zones }, n), by = {}; for (const p of sim.pool({ what: 'all', zones: sim.zones }, n)) by[p.d] = (by[p.d] || 0) + SIZES[p.size].vol + (p.due < sim.today ? 4 : 0);
    const best = Object.keys(by).sort((a, b) => by[b] - by[a])[0], o = hot.length ? { what: 'rush', zones: [hot[0].d], top: 'zone' } : best && { what: 'all', zones: [best] };
    if (!v && sim.home(n)) { if (!s.plans[n]?.set && best) sim.order(n, { what: 'all', zones: [best] }); return; }
    if (!v) { const a = o && (hot.length || by[best] >= 6 || !sim.stage.store) && sim.advise(o, n); if (a) sim.call(a.kind, o, n); return; }
    if (v.state !== 'ready') return; if (sim.waiting(n) || sim.tight(n)) { sim.send(n); return; }
    if (!sim.meant(n).length && !sim.at('dock', n).length) { if (o && sim.quote(v.kind, o, n).load.length) sim.order(n, o); else sim.dismiss(n); }
  });
  const worn = !sim.crew('mechanic').length && sim.service('you'); if (worn) return step(20 + worn.wear / 2.5, () => sim.mend(worn, 99, 4));
  const was = bot.at || 0, p = sim.chore('you', 'floor', false, was); if (!p) return step(1);
  const from = ['up', 'store'].includes(p.where) ? 1 : 0, to = ['store', 'down'].includes(p.job.to) ? 1 : 0; bot.at = to;
  const list = sim.more(p, 'you', !!s['cart' + from]);
  return step((SIZES[p.size].need ? 13 : 9) + (list.length > 1 ? 2 + 4 * list.length : 0) + (from !== was ? 8 : 0) + (sim.lifting && (from !== to || sim.pad(p.job.n)) ? list.length > 2 ? 26 : 16 : 0), () => list.forEach(p => p.job && sim.move(p)));
}

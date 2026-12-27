// Everything you can see, kept in step with the rules in sim.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Worker, STROLL } from './worker.js';
import { Body, SIDES, handTurn, wristFor, rot, gait, step, hips, armSwing } from './body.js';
import { standable, rigHits, planRig, dodge, lineClear } from './nav.js';
import { settle } from './landing.js';
import { createFx } from './fx.js';
import { createStreet } from './street.js';
import { createHolo } from './holo.js';
import { createTrolleys, pusher, PUSHED } from './trolley.js';
import { flash } from './gfx.js';
import { logo } from './decals.js';
import { SIZES, DISTRICTS, STAGES, RACKS, CELLS, YARD, HIRE as HIRE_CO, arriving, IN, OUT, level as skill, area } from './sim.js';
import { FRONT, KERB, GOODS, WAYS, setBelts, GATES, liftYaw, cageZ, BAY, QUEUE, deckSpot, baySpot, DOCK, PADS, DECK, berth, RIGS, parkedRig, BEDS, WALLS, SHELF, HULLS, HOME, FLOOR_H, UNITS, floorsOf, PER_FLOOR, roomAt, LIFT, WAY, REST, HOMEWARD, CORNER, OFFICE, CONSOLE, quay, alongside, CART, MOUTH, ROOF, perch, pack, RACK_AT, CELL_W, RACK_D, SHELVES, HALL, cellAt, hallWalls } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), { lerp, clamp, damp, smoothstep } = THREE.MathUtils, ease = t => t * t * (3 - 2 * t);
const COATS = [[.035, .035, .045, .95, .58, .08], [.06, .10, .18, .30, .72, .90], [.84, .32, .05, .70, .74, .80], [.05, .24, .36, .80, .84, .88], [.70, .74, .80, .06, .30, .45], [.20, .23, .30, .86, .50, .10]], NIGHTWEAR = [.15, .06, .32, .50, .92, .18];

export function createStage(gfx, sim, sound) {
  const { scene, models, mats } = gfx, fx = createFx(gfx), boxes = new Map(), workers = new Map(), docks = [], parked = new Map(), leaving = [], upper = new THREE.Group(), shake = { v: 0 };
  scene.add(models.base, models.dress, models.city, upper);
  const cages = {}, doors = {}, atLift = (o, way, y, row = 0) => { const { x, from, dir } = GOODS[way]; o.position.set(x, y, from + dir * (4.91 + row * GOODS.row)); o.rotation.y = dir > 0 ? 0 : Math.PI; return o; }; // the models face the camera, with the lift's end of the belt 4.91 behind their origin
  for (const way of WAYS) { scene.add(cages[way] = atLift(models.goods_cage.clone(), way, 0)); doors[way] = [0, 1].map(f => { const o = atLift(models.goods_shutter.clone(), way, f * HALL + 1.95); scene.add(o); return o; }); }
  const tagMats = Object.fromEntries(DISTRICTS.map(d => [d.id, new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: .12, roughness: .4 })]));

  // ---------------------------------------------------------------- people
  function dressUp(kind, look, head) {
    const o = clone(models[kind]);
    if (kind === 'person') {
      const c = look === 'night' ? NIGHTWEAR : COATS[look % COATS.length];
      o.traverse(m => {
        if (m.name.startsWith('head_')) m.visible = m.name === 'head_' + head || !!m.isSkinnedMesh && m.name.startsWith('head_' + head);
      });
      gfx.recolour(o, { cloth_jacket: c.slice(0, 3), cloth_trim: c.slice(3) });
    }
    scene.add(o);
    return o;
  }

  const street = createStreet(gfx, dressUp);
  createHolo(gfx);

  // ---------------------------------------------------------------- the floor as workers see it
  const TOP = UNITS * FLOOR_H + .06, stops = [0, HALL, TOP, floorsOf(sim) * FLOOR_H + DECK]; // where the crew's lift stops: garage, racks, office, roof
  /** Which of those someone or something is on. */
  const level = p => p.y < HALL - 1.2 ? 0 : p.y < TOP - .6 ? 1 : p.y < stops[3] - 1 ? 2 : 3;
  const rigs = RIGS.map(set => Object.fromEntries(Object.entries(set).map(([kind, homes]) => [kind, { kind, homes, all: [], parked: [], by: null }]))), bays = rigs.flatMap(Object.values);
  /** Set out the lifters that have been bought, once nobody is in their way. */
  function deliver() {
    rigs.forEach((set, f) => { for (const bay of Object.values(set)) while (!bay.by && bay.all.length < sim.rigs(bay.kind, f)) {
      const home = bay.homes[bay.parked.length], model = models[bay.kind].clone(), mast = model.getObjectByName(bay.kind + '_mast'), r = { bay, home, model, mast, y: 1 };
      model.position.set(home.x, stops[f], home.z); model.rotation.y = home.yaw; mast.position.y = 1; scene.add(model); bay.all.push(r); bay.parked.push(r);
    } });
  }
  let hall = hallWalls(sim.s.racks);
  const world = {
    rigs, target: null,
    level, travel,
    solids(me, skip) {
      if (me.pos && level(me.pos) === 3) return [...ROOF, ...docks.flatMap((v, n) => v && sim.pad(n) ? perch(PADS[n - YARD]) : []), ...carts.on(3).filter(c => c !== me.trolley).map(c => c.solid())];
      const f = me.pos && level(me.pos) === 1 ? 1 : 0, out = f ? [...hall] : me.rig ? [...WALLS, SHELF] : [...WALLS];
      if (!f) for (const b of boxes.values()) if (b.landed && (b.where === 'floor' || b.where === 'bay') && !b.by && b !== skip) out.push({ x: b.pos.x, z: b.pos.z, hx: b.dims[0] / 2, hz: b.dims[2] / 2, yaw: b.yaw, top: b.dims[1] });
      for (const c of carts.on(f)) if (c !== me.trolley) out.push(c.solid());
      if (sim.stage.store) for (const way of WAYS) out.push({ x: GOODS[way].x, z: GOODS[way].z, hx: GOODS.w / 2, hz: GOODS.d / 2, top: 1.4 });
      for (const bay of Object.values(rigs[f])) for (const r of bay.parked) out.push(...parkedRig(r.home));
      for (const w of workers.values()) if (w !== me && (!w.busy || w.still) && level(w.pos) === f && w.pos.x < 20) out.push({ x: w.pos.x, z: w.pos.z, hx: .16, hz: .16, top: 1.8, moves: true }); // people with nothing to do
      if (!f) docks.forEach((v, n) => { if (!v || sim.pad(n)) return; out.push({ x: DOCK.x + 1.5, z: DOCK.z[n], hx: 1.5, hz: 1.0, top: 0 }); const [a, l, w, top] = HULLS[v.kind]; if (me.rig || me.trolley) out.push({ x: DOCK.x + a + l / 2, z: DOCK.z[n], hx: l / 2, hz: w, top }); });
      return out;
    },
    standable(at, box, me = {}) { return standable(at, this.solids({ pos: me.pos }, box)); },
    yields: me => { // the later arrival waits rather than walking through someone. On the way home or to the lounge, whoever is in front goes first
      if (me.push > 0) return false; // waited long enough
      const free = me.pos.y > TOP - .3 || me.pos.z > 8.4 || me.trip, ax = Math.sin(Math.atan2(me.vel.x, me.vel.z)), az = Math.cos(Math.atan2(me.vel.x, me.vel.z));
      if (carts.rolling(me, ax, az)) return true;
      for (const w of workers.values()) { if (w === me || w.still || w.home || Math.abs(w.pos.y - me.pos.y) > .5) continue; const dx = w.pos.x - me.pos.x, dz = w.pos.z - me.pos.z, along = free && w.speed > .05 && w.vel.x * ax + w.vel.z * az > 0, ahead = dx * ax + dz * az; if (along ? ahead < 0 || ahead < .02 && w.rank > me.rank : w.rank > me.rank) continue; const big = w.rig || me.rig || w.trolley || me.trolley; if ((me.rig || me.trolley) && !w.rig && !w.trolley && w.speed > .05 && Math.hypot(dx, dz) > .95) continue; /* they walk round it */ const both = w.box && me.box; if (Math.hypot(dx, dz) < (big ? 1.7 : both ? 1.25 : .85) && ahead >= 0 && Math.abs(dx * az - dz * ax) < (big ? .85 : both ? .75 : me.pos.y > TOP - .3 && me.pos.z > .5 ? .38 : .56)) return true; } // a lifter needs more room
      return false;
    },
    /** How to step aside for the others on the way along (ux, uz) with d metres to the next corner, or null. */
    dodge(me, ux, uz, d) { return dodge(me, [...workers.values()].filter(w => w !== me && !w.home && !(w.trip && me.trip) && Math.abs(w.pos.y - me.pos.y) < .5), () => this.solids(me), ux, uz, d); },
    /** Nothing fixed between someone and a point. */
    open(me, to) { return !!lineClear(me.pos, to, this.solids(me), .25); },
    clear({ to, n }, b, me) { // two can work side by side when each keeps to its own column, and only once the last box has rolled on
      if (GOODS[to]) { // at a belt everyone keeps a row clear of the next one. Freight comes on at the end, one at a time, and nothing is put down in its way
        const big = !!SIZES[b.size].need, at = this.spot({ to, n }, b), place = sim.find(b.id)?.job?.spot, here = o => o !== b && o.where === to && !o.by && Math.abs(o.pos.y - at.y) < .5, [w, d] = big ? [b.dims[0], b.dims[2]] : [b.dims[2], b.dims[0]], row = i => Math.floor(i / 2);
        for (const w of workers.values()) if (w !== me && w.placing?.to === to && w.target) { const heavy = !!SIZES[w.target.size].need; if (big ? heavy || w.placing.cart : !heavy && Math.abs(row(sim.find(w.target.id)?.job?.spot) - row(place)) < 2) return false; }
        return ![...boxes.values()].some(o => here(o) && (!big && !!SIZES[o.size].need && !o.settled || Math.abs(o.pos.x - at.x) < (span(o)[0] + w) / 2 && Math.abs(o.pos.z - at.z) < (span(o)[1] + d) / 2));
      }
      const bed = to === 'dock' ? BEDS[docks[n].kind] : { wide: 1.2, off: .33 }, half = q => q.dims[0] * 2 + .05 <= bed.wide, col = q => { const j = sim.find(q.id)?.job; return j?.col ?? (j ? j.spot % (to === 'bay' ? 3 : 2) : undefined); };
      if (to === 'store') return true;
      for (const w of workers.values()) if (w !== me && w.placing?.to === to && w.placing.n === n && (w.placing.cart || me.cart || !(bed.off >= .29 && w.target && half(b) && half(w.target) && !w.rig && !me.rig && col(b) !== col(w.target)))) return false;
      const at = this.spot({ to, n }, b), [i, k] = to === 'bay' ? [0, 2] : [2, 0];
      return ![...boxes.values()].some(o => o !== b && o.where === to && o.n === n && !o.by && Math.abs(o.pos.y - at.y) < b.dims[1] + .05 && Math.abs(o.pos.x - at.x) < (o.dims[i] + b.dims[i]) / 2 && Math.abs(o.pos.z - at.z) < (o.dims[k] + b.dims[k]) / 2); // one on another floor or the upper deck is out of the way
    },
    layby: me => { const r = me.rank % 20; return me.rank >= 100 ? { x: -.6 * (me.rank - 99), z: 11.2 } : level(me.pos) === 1 ? { x: 5 + r % 3 * .6, z: r % 6 > 2 ? 7.8 : 7.1 } : { x: -1.9 - .6 * (r % 5), z: r < 5 ? 10.6 : 10 }; }, // by the front of the garage, or beside the racks near the lift down: clear of the lifters' way
    /** The way to face to work on something: in at a tail, at the front of a bay or rack, or at the end or the open side of a belt. */
    side: (where, n, at, size) => where === 'dock' ? Math.PI / 2 : GOODS[where] ? liftYaw(where, size) : (where === 'bay' ? BAY.face[n] : where === 'store' ? RACK_AT[CELLS[n].bay].face : 1) > 0 ? Math.PI : 0,
    take(b, by) { b.by = by; b.settled = false; stow(b, false); sound?.('grab', b.size); if (SIZES[b.size].need) fx.sparks(b.pos.clone().setY(b.pos.y + .3), 10, [.6, 1.8, 2.6], 1.6); },
    drop(b) { b.by = null; b.where = b.dest.to; b.n = b.dest.n; const p = sim.find(b.id); if (p?.job) sim.move(p); b.col = p?.col; if (b.where === 'store') { stow(b, true); paint(); } sound?.('drop', b.size); },
    spot({ to, n }, b) { const d = b.dims[2] / 2 + .02; if (to !== 'dock') { const s = sim.find(b.id).job?.spot, q = to === 'store' ? cellAt(n, b.size) : to === 'bay' ? baySpot(n, b.size, s) : deckSpot(to, to === 'up' ? 0 : 1, b.size, s, true); // it rolls on from there
      return V(q.x, q.y, q.z); } const bed = BEDS[docks[n].kind], on = sim.at('dock', n), q = pack([...on.map(p => p.size), b.size], bed.off, bed.wide, [...on.map(p => p.col), sim.find(b.id).job.col], bed.top).at(-1); const o = berth(sim, n); return V(o.x + Math.min(d, Math.max(d - .075, bed.len - q.s)), o.y + bed.y, o.z + q.off); },
    aloft: d => d.to === 'dock' && sim.pad(d.n), rise, descend, ferry,
    floorOf: d => d.to === 'dock' ? sim.pad(d.n) ? 3 : 0 : d.to === 'store' || d.to === 'down' ? 1 : 0,
    seat: boxes => sim.seat(boxes.map(b => sim.find(b.id)).filter(Boolean)),
    /** A place to stand and wait for a goods lift, or null. */
    queue(me, to) { const l = QUEUE[to] || [], i = l.findIndex((_, k) => ![...workers.values()].some(w => w !== me && w.waits === to + k)); if (i < 0) return null; me.waits = to + i; return { x: l[i][0], z: l[i][1] }; },
    /** Someone else is at that lift or vehicle with a trolley, or on the way there. */
    taken: (me, to, n) => [...workers.values()].some(w => w !== me && (w.airing === to || w.placing?.cart && w.placing.to === to && (to !== 'dock' || w.placing.n === n))) || (GOODS[to] ? [quay(to), alongside(to), alongside(to, GOODS[to].from), alongside(to, GOODS[to].z + GOODS[to].dir * GOODS.d / 2)] : [quay(to, n)]).some(q => carts.at(me, q, to === 'dock' ? sim.pad(n) ? 3 : 0 : level(me.pos))),
    /** A box on a belt has rolled to the end or the open side, where someone can take it. */
    ready: b => { const p = sim.find(b.id); return !!p && handy(p) && (!['up', 'down'].includes(p.where) || !!SIZES[p.size].need || p.spot % 2 === 1); },
    /** Once there are racks to sort for: a scanner in w's hand and its line across the box. Returns what moves the line, from 0 to 1, and without a number puts both away. */
    get scanner() { return sim.stage.store ? (w, b) => {
      const hand = w.body.bones.hand_r, mine = gun.clone(), line = beam_.clone(), [x, h, d] = b.dims; mine.quaternion.copy(hand.q).invert().multiply(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(.16, w.aim.height - 1.2, w.aim.far - .3).normalize())); hand.o.add(mine); line.scale.x = x; b.o.add(line); sound?.('scan');
      return w.shown = t => { if (t === undefined) { hand.o.remove(mine); b.o.remove(line); w.shown = null; } else line.position.set(0, h + .004, (t - .5) * d); };
    } : null; },
    barred: (w, dx, dz, d) => carts.barred(w, dx, dz, d), carting: w => carts.on(level(w.pos)).some(c => c.by),
  };
  const gun = new THREE.Group(), beam_ = new THREE.Mesh(new THREE.BoxGeometry(1, .012, .03), mats.glow_red); for (const [mat, w, h, d, y, z] of [['paint_dark', .05, .055, .15, .03, .05], ['rust_yellow', .054, .02, .09, .05, .04], ['glow_red', .036, .024, .01, .03, .128]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[mat]); m.position.set(0, y, z); gun.add(m); }
  const carts = createTrolleys(gfx, world, workers, stops);

  function addWorker(id, look, head, at, rank) { const w = new Worker(id, dressUp('person', look, head), world, at); w.rank = rank; workers.set(id, w); return w; }
  const me = addWorker('you', 0, 'crop', HOME, 0), queue = [];
  // nobody should have to look for the boss: black and gold, a ring underfoot and a badge that keeps its size as you zoom out
  const badge = (() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 192; g.fillStyle = '#ffc23d'; g.beginPath(); g.roundRect(56, 16, 400, 116, 26); g.fill(); g.beginPath(); g.moveTo(222, 130); g.lineTo(290, 130); g.lineTo(256, 180); g.fill();
    g.fillStyle = '#10131c'; g.beginPath(); g.moveTo(88, 100); g.lineTo(80, 48); g.lineTo(104, 70); g.lineTo(122, 38); g.lineTo(140, 70); g.lineTo(164, 48); g.lineTo(156, 100); g.fill(); g.font = '58px Michroma, sans-serif'; g.textBaseline = 'middle'; g.fillText('BOSS', 184, 76, 250);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, fog: false })); o.center.set(.5, .06); o.renderOrder = 8; scene.add(o); return o;
  })();
  const ring = new THREE.Mesh(new THREE.RingGeometry(.33, .39, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.15, .22), transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring); gfx.hideInMirror.push(badge, ring);
  function mark() { const on = !gone; if (!on) return; const d = gfx.span(me.pos), w = clamp(d * .055, .5, 1.9); badge.scale.set(w, w * .375, 1); badge.position.set(me.pos.x, me.pos.y + 1.86 + Math.sin(gfx.time.value * 2) * .02, me.pos.z); ring.position.set(me.pos.x, me.pos.y + .02, me.pos.z); }

  // ---------------------------------------------------------------- boxes
  /** Where a box on the floor lies, kept with it for the next time the game is opened. The first time it's asked for, it lands. */
  function lies(p) {
    const k = area(p.n), people = [...workers.values()].filter(w => level(w.pos) === 0 && w.pos.x < 20).map(w => ({ x: w.pos.x, z: w.pos.z, hx: .2, hz: .2, moves: true }));
    return p.at ||= settle(p.size, k, sim.at('floor').filter(q => q !== p && q.at && area(q.n) === k).map(q => ({ ...q.at, size: q.size })), [...WALLS, ...carts.on(0).map(c => c.solid()), ...people]);
  }
  function addBox(p, landed) {
    const o = models[`box_${p.size}${p.look % 2}`].clone();
    o.traverse(m => { if (m.isMesh && m.material.name === 'tag') m.material = tagMats[p.d]; });
    scene.add(o);
    const s = p.where === 'floor' && landed ? lies(p) : { x: -8, z: 0, yaw: 0 }, b = { id: p.id, size: p.size, dims: SIZES[p.size].dims, o, pos: V(s.x, 0, s.z), yaw: s.yaw, where: p.where, n: p.n, col: p.col, landed, by: null, fall: null };
    if (p.where === 'bay') { const q = baySpot(p.n, p.size, p.spot); b.pos.set(q.x, 0, q.z); b.yaw = 0; }
    boxes.set(p.id, b);
    return b;
  }
  const dropBox = id => { const b = boxes.get(id); if (b) { b.o.removeFromParent(); boxes.delete(id); } };

  // ---------------------------------------------------------------- vehicles
  // the van's upper deck: two rails of light its boxes float between
  const rails = new THREE.Group(), railGeo = new THREE.BoxGeometry(3.3, .03, .025), railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 1.5, 1.9) }); for (const s of [-1, 1]) { const r = new THREE.Mesh(railGeo, railMat); r.position.set(1.75, BEDS.van.y + BEDS.van.up - .03, s * .895); rails.add(r); }
  // your own fleet is silver with the company's name on it, hired vehicles are the hire firm's teal
  const HULL = { android: 'sled' }, hired = {}, plane = new THREE.PlaneGeometry(1, .1875), slab = new THREE.BoxGeometry(1, 1, 1);
  const livery = (name, own, color, ink, mark, map = logo(name, own, ink, mark)) => ({ ink: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .3, transparent: true, depthWrite: false, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), paint: new THREE.MeshStandardMaterial({ color: new THREE.Color(...color), emissive: new THREE.Color(...color), emissiveIntensity: .3, roughness: .5 }), color });
  const OURS = livery('NIGHT SHIFT', true, [.72, .76, .81], '#10131c', '#ffc23d'), HIRE = livery(HIRE_CO.name.toUpperCase(), false, [.02, .20, .24], '#f4f8fc', '#0e5a62');
  for (const k of ['bike', 'van', 'android']) gfx.recolour(hired[k] = models[HULL[k] || k].clone(), { paint_body: HIRE.color });
  /** The name w metres wide at x, y, z, turned by yaw, or flat on top. Where there's no panel to paint it on it brings its own board. */
  function sign(o, l, w, x, y, z, yaw, { flat, board } = {}) {
    const m = new THREE.Mesh(plane, l.ink); m.scale.setScalar(w); m.position.set(x, y, z); m.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0); m.receiveShadow = true; o.add(m);
    if (board) { const b = new THREE.Mesh(slab, l.paint); b.scale.set(w * 1.04, w * .21, .012); b.rotation.y = yaw; b.position.set(x - Math.sin(yaw) * .008, y, z - Math.cos(yaw) * .008); b.castShadow = b.receiveShadow = true; o.add(b); }
  }
  function makeVehicle(v) {
    const o = new THREE.Group(), hull = (!v.owned && hired[v.kind] || models[HULL[v.kind] || v.kind]).clone(), l = v.owned ? OURS : HIRE; o.add(hull); scene.add(o);
    if (v.kind === 'drone') sign(o, l, .84, .8, 1.546, 0, 0, { flat: true });
    else if (v.kind === 'android') sign(o, l, .98, 2.872, 1.04, 0, Math.PI / 2, { board: true });
    else for (const s of [-1, 1]) v.kind === 'van' ? sign(o, l, 2.5, 1.77, 1.73, s * 1.02, s > 0 ? 0 : Math.PI) : sign(o, l, .9, .5, .755, s * .43, s > 0 ? 0 : Math.PI, { board: true });
    const it = { ...v, o, t: 0, T: arriving(v.kind), boxes: [], fans: [], seed: Math.random() * 9 };
    if (v.kind === 'van') o.add(rails.clone());
    if (v.kind === 'drone') for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = models.fan.clone(); f.position.set(.85 + sx * .85, 1.43, sz * 1.0); o.add(f); it.fans.push(f); }
    if (v.kind === 'bike') { // rider, seated by the same solver
      const p = v.driver === 'you' ? dressUp('person', 0, 'helmet') : dressUp('person', v.owned ? 1 + (v.driver || 0) % 5 : 3 + Math.floor(Math.random() * 3), 'helmet'), b = new Body(p);
      it.rider = p; p.visible = v.driver !== 'you'; // you get on when it leaves
      o.add(p); p.position.set(1.42, 0, 0); p.rotation.y = Math.PI / 2;
      b.sit = true; b.shift.set(0, .02, -.03); b.lean = .42; b.pitchPelvis = .1; b.look = rot(-.32);
      for (const [k, x] of SIDES) { b.feet[k] = { p: V(x * .235, .515, .20), yaw: x * .1, pitch: .1 }; const f = V(-x * .15, -.25, .95).normalize(), n = V(0, -.96, -.25).normalize(); b.hands[k] = { p: wristFor(V(x * .27, 1.128, .58), f, n), q: handTurn(k, f, n), curl: .62, out: .7 }; }
      b.solve();
    }
    if (v.kind === 'android') { it.bot = new Body(dressUp('android')); o.add(it.bot.root); it.bot.root.position.set(3.55, 0, 0); it.bot.root.rotation.y = Math.PI / 2; it.walk = 0; botPose(it, 0, 0); }
    return it;
  }
  function botPose(it, v, dt) {
    const b = it.bot, pace = gait(v), g = clamp(v, 0, 1); it.walk += dt * v / pace.stride;
    for (const [k, x] of SIDES) { const s = step(it.walk + (x > 0 ? 0 : .5), pace), arm = armSwing(it.walk, pace, x, g); b.feet[k] = { p: V(x * .1, .085 + s.y * g, s.s * g), yaw: x * .06, pitch: s.pitch * g }; b.hands[k].hang = arm.p; b.hands[k].q = handTurn(k, arm.f, V(-x, 0, .1).normalize()); b.hands[k].curl = .3; }
    b.drop = lerp(.012, hips(it.walk, pace), g); b.lean = .05 * g; b.look = rot(.05, Math.sin(gfx.time.value * .5) * .2 * (1 - g)); b.solve();
  }
  /** In from the left to a space on the street, to wait for its dock. */
  function parkPath(it, k) {
    const { x, y, z } = KERB[it.spot]; if (it.bot) { const left = (1 - k) * it.T * 1.9; it.o.position.set(x - left, y, z + 2.1 * smoothstep(left, .5, 3.5)); it.pace = left > 0 ? 1.9 : 0; return; }
    const a = smoothstep(k, 0, .6), down = ease(smoothstep(k, .5, 1)); it.o.position.set(lerp(-34, x, 1 - (1 - a) ** 2), y + 6.6 * (1 - down), z); it.o.rotation.z = (1 - a) * -.12 + down * (1 - down) * .18;
  }
  /** From there to the dock: up, along the street until it's clear of the building, across over the others and back in. On foot it's round by the yard. */
  function movePath(it, k) {
    const from = KERB[it.from], z = DOCK.z[it.n];
    if (it.bot) {
      const turn = 15.6, back = DOCK.x + 1.5, legs = [turn - from.x, from.z - z, turn - back], all = legs[0] + legs[1] + legs[2], s = Math.min(all, k * all / .93), at = s - legs[0] - legs[1], bend = Math.PI / 2 * (smoothstep(s, legs[0] - .5, legs[0] + .5) - smoothstep(at, -.5, .5)), round = ease(smoothstep(k, .93, 1));
      it.o.position.set(at > 0 ? turn - at - 1.5 * round : from.x + Math.min(s, legs[0]), s < legs[0] ? from.y : 0, from.z + 2.1 * (smoothstep(s, .3, 2.8) - smoothstep(s, legs[0] - 3, legs[0])) - clamp(s - legs[0], 0, legs[1])); it.o.rotation.y = bend; it.bot.root.rotation.y = at > 0 ? -Math.PI / 2 + Math.PI * round : Math.PI / 2; it.pace = k < .93 ? all / it.T : .55; return;
    }
    const along = ease(smoothstep(k, .08, .45)), across = ease(smoothstep(k, .38, .72)), down = ease(smoothstep(k, .60, .90)), back = ease(smoothstep(k, .86, 1));
    it.o.position.set(lerp(from.x, DOCK.x + 1.5, along) - 1.5 * back, lerp(from.y + (6.6 - from.y) * ease(smoothstep(k, 0, .3)), 0, down), lerp(from.z, z, across));
    it.o.rotation.set((1 - across) * across * -1.3, across * (1 - across) * 1.5, along * (1 - along) * -.4 + down * (1 - down) * .18);
  }
  /** Over the street from the left, down beside the dock, then back in to the kerb. */
  function arrivePath(it, k) {
    if (it.from !== undefined && k < 1) return movePath(it, k);
    if (it.bot) { // walks in pushing its sled ahead, then turns round to pull it out again
      const left = Math.max(0, (1 - k) * it.T - .9), turn = ease(clamp(1 - ((1 - k) * it.T) / .9, 0, 1)); it.o.position.set(DOCK.x + (left < 1.58 ? .6 * left * left : 1.5 + 1.9 * (left - 1.58)), 0, DOCK.z[it.n]); it.bot.root.rotation.y = -Math.PI / 2 + Math.PI * turn; it.pace = left > 0 ? Math.min(1.9, 1.2 * left) : turn < 1 ? .55 : 0; return;
    }
    const { x, y, z } = berth(sim, it.n), past = y ? 0 : 1.5, // drones set down where they stop
      a = smoothstep(k, 0, .52), down = ease(smoothstep(k, .46, .84)), back = ease(smoothstep(k, .80, 1)), across = ease(smoothstep(k, .25, .60));
    it.o.position.set(lerp(-34, x + past, 1 - (1 - a) ** 2) - past * back, y + lerp(6.6, 0, down), lerp(9.5 + FRONT, z, across));
    it.o.rotation.set((1 - across) * across * -1.3, across * (1 - across) * 1.5, (1 - a) * -.12 + (down * (1 - down)) * .18);
  }
  function departPath(it, t) {
    const { x: x0, y: y0, z } = berth(sim, it.n), o = it.o;
    if (y0) { const f = Math.max(0, t - 1.1), x = 1.8 * f * f, a = ease(smoothstep(x, 3.5, 22)); o.position.set(x0 + x, y0 + 3.4 * ease(smoothstep(t, 0, 1.9)) + 3 * ease(smoothstep(x, 4, 40)), lerp(z, 9 + FRONT, a)); o.rotation.set(a * (1 - a) * 1.1, -a * (1 - a) * 2, -.16 * smoothstep(f, 0, .6)); return x < 75 ? 1 : -1; } // drones go straight up before they go anywhere
    if (it.bot) { const v = Math.min(1.9, t * 1.2), x = t < 1.58 ? .6 * t * t : 1.5 + 1.9 * (t - 1.58); o.position.set(DOCK.x + x, 0, z); return t < 9 ? v : -1; }
    const x = 1.6 * t * t + (t > 2 ? 3 * (t - 2) ** 2 : 0), a = ease(smoothstep(x, 3.5, 17)); o.position.set(DOCK.x + x, .5 * smoothstep(t, .1, .8) + 2.4 * ease(smoothstep(x, .8, 6)) + 4 * ease(smoothstep(x, 7, 40)), lerp(z, 10 + FRONT, a)); o.rotation.set(a * (1 - a) * 1.1, -a * (1 - a) * 2.6, smoothstep(t, .1, 1.2) * -.06 + .07 * smoothstep(x, 7, 20)); return x < 75 ? 1 : -1;
  }
  const local = V();
  function ride_(it, list, dt, snap) { // boxes ride with the vehicle, sliding to their place in the bed
    const bed = BEDS[it.kind];
    pack(list.map(b => b.size), bed.off, bed.wide, list.map(b => b.col), bed.top).forEach((q, i) => {
      const b = list[i], out = !!sim.find(b.id)?.off, goal = { x: out ? b.dims[2] / 2 - .055 : Math.max(b.dims[2] / 2 - .055, bed.len - q.s), z: q.off, y: q.up ? bed.up : 0 };
      if (b.where === 'dock' && b.was !== it) { b.bed = null; b.was = it; } b.bed ||= { x: snap ? 0 : b.pos.x - berth(sim, it.n).x, z: b.pos.z - berth(sim, it.n).z, y: 0 };
      const blocked = list.some((c, j) => j < i && c.bed && Math.abs(c.bed.y - b.bed.y) < .9 && Math.abs(c.bed.z - b.bed.z) < (c.dims[0] + b.dims[0]) / 2 && c.bed.x > b.bed.x && c.bed.x - b.bed.x < (c.dims[2] + b.dims[2]) / 2 + .03);
      if (snap || b.fresh) { Object.assign(b.bed, goal); b.fresh = false; } else { b.bed.y += clamp(goal.y - b.bed.y, -1.1 * dt, 1.1 * dt); if (!blocked && b.bed.y === goal.y) b.bed.x += clamp(goal.x - b.bed.x, -1.7 * dt, 1.7 * dt); b.bed.z += clamp(goal.z - b.bed.z, -.5 * dt, .5 * dt); } b.settled = !out || b.bed.x < goal.x + .01;
      it.o.updateMatrixWorld(); local.set(b.bed.x, bed.y + b.bed.y, b.bed.z).applyMatrix4(it.o.matrixWorld); b.pos.copy(local); b.tilt = it.o.quaternion; b.yaw = Math.PI / 2;
    });
  }

  /** One of your own takes a space on the street. there: it was already standing in it. */
  function park(f, there) { const it = makeVehicle({ id: f.id, kind: f.kind, owned: true, driver: sim.driverOf(f, f.bay), spot: f.wait }); it.t = there ? 1 : 0; parked.set(f.id, it); parkPath(it, it.t); }
  function unpark(id) { const it = parked.get(id); if (it) { scene.remove(it.o); parked.delete(id); } }
  const spaces = new THREE.Group(); scene.add(spaces); { // the spaces, painted on the street
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128; g.fillStyle = '#fff'; g.font = '64px Michroma, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('WAITING', 256, 68, 480);
    const paint = new THREE.MeshBasicMaterial({ color: new THREE.Color(.30, .33, .37) }), word = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: paint.color, transparent: true, depthWrite: false }), line = (x, z, w, d) => { const o = new THREE.Mesh(slab, paint); o.scale.set(w, .006, d); o.position.set(x, KERB[0].y + .004, z); spaces.add(o); };
    for (const { x, y, z } of KERB) { for (const s of [-1, 1]) line(x + 2.8, z + s * 1.3, 6.2, .08); for (const e of [-.3, 5.9]) line(x + e, z, .08, 2.6); const o = new THREE.Mesh(plane, word); o.scale.set(2.6, 2.6 * .25 / .1875, 1); o.rotation.x = -Math.PI / 2; o.position.set(x + 2.8, y + .01, z); spaces.add(o); }
  }

  // ---------------------------------------------------------------- incoming loads
  const inlets = GATES.map((z, i) => { const o = i ? models.hauler.clone() : models.hauler; o.scale.setScalar(.84); o.rotation.set(0, Math.PI, 0); o.visible = false; scene.add(o); return { z, o, bed: o.getObjectByName('hauler_bed'), queue: [], haul: null }; }); // a door to the alley, and the truck that tips loads in there
  function haulage(dt) { for (const q of inlets) tip(q, dt); }
  function tip(q, dt) {
    const { o, z } = q;
    if (!q.haul) { if (!q.queue.length) return; q.haul = { ids: q.queue.shift(), t: 0, sent: 0 }; o.visible = true; for (const id of q.haul.ids) if (sim.find(id)) addBox(sim.find(id), false).hidden = true; sound?.('haul'); }
    const { haul } = q, t = haul.t += dt, n = haul.ids.length, start = 2.1, end = start + .5 + n * .17 + .7, down = ease(smoothstep(t, 0, 1.7)), up = ease(smoothstep(t, end, end + 1.8));
    o.position.set(-7.72, lerp(13, 0, down) + 15 * up, z); o.rotation.z = Math.sin(t * 3) * .008 * (1 - down);
    q.bed.rotation.z = .62 * ease(smoothstep(t, 1.6, start + .3)) * (1 - ease(smoothstep(t, end - .4, end + .5)));
    if (t < 1.8 && Math.random() < .5) fx.wash(V(-9.6, 0, z), 2);
    while (haul.sent < n && t > start + haul.sent * .17) {
      const b = boxes.get(haul.ids[haul.sent++]); if (!b) continue;
      const p = sim.find(b.id); if (!p) continue; const s = lies(p); b.yaw = s.yaw; b.hidden = false; b.fall = { t: 0, T: .62 + Math.hypot(s.x + 7.6, s.z - z) * .07, x: s.x, z: s.z, axis: V(Math.random() - .5, Math.random() * .4, Math.random() - .5).normalize(), z0: z + (Math.random() - .5) * 1.1 };
    }
    if (t > end + 1.9) { o.visible = false; q.haul = null; }
  }
  function tumble(b, dt) {
    const f = b.fall, h = b.dims[1]; f.t += dt; const k = Math.min(1, f.t / f.T), hop = clamp((f.t - f.T) / .30, 0, 1), hop2 = clamp((f.t - f.T - .30) / .16, 0, 1);
    b.pos.set(lerp(-8.0, f.x, k * .93 + hop * .07), k < 1 ? lerp(1.15, 0, k * k) + .9 * Math.sin(k * Math.PI) * (1 - k * .5) : .13 * 4 * hop * (1 - hop) + .03 * 4 * hop2 * (1 - hop2), lerp(f.z0, f.z, k * .93 + hop * .07));
    const spin = (1 - k) * 4.4 + .16 * Math.sin(hop * Math.PI) * (1 - hop); b.tumble = new THREE.Quaternion().setFromAxisAngle(f.axis, spin);
    if (k >= 1 && !f.hit) { f.hit = true; fx.dust(b.pos, SIZES[b.size].need ? 12 : 5, h * 1.6); shake.v = Math.max(shake.v, SIZES[b.size].kg[1] / 900 + .02); sound?.('thud', b.size); }
    if (hop2 >= 1) { b.fall = null; b.tumble = null; b.landed = true; b.pos.set(f.x, 0, f.z); }
  }

  // ---------------------------------------------------------------- the crew's lift in the back wall: garage, racks, the office floor, and the roof once there are drone pads
  const tower = new THREE.Group(), shell = new THREE.Group(), cabin = models.cabin, gates = stops.map(y => { const g = models.gate.clone(); g.position.set(LIFT.x, y + 2.14, LIFT.gate); tower.add(g); return g; }), hoist = { y: 0, v: 0, to: 0, by: null, open: [0, 0, 0, 0], want: -1, trip: null };
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8f0, transparent: true, opacity: .13, roughness: .06, metalness: .3, depthWrite: false, envMapIntensity: 1.6 });
  cabin.scale.z = LIFT.deep; tower.add(shell, cabin); tower.add(models.deck); scene.add(tower);
  function raiseTower(n) {
    const pads = sim.s.pads > 0, top = n * FLOOR_H + DECK, up = top - stops[3]; if (up) { for (const w of workers.values()) if (level(w.pos) === 3) w.raiseTo(w.pos.y + up); if (hoist.y === stops[3]) hoist.y = top; stops[3] = top; gates[3].position.y = top + 2.14; } models.deck.position.y = n * FLOOR_H; // another floor went in under the roof
    const add = (o, f) => { o.userData.shown = l => l >= f; shell.add(o); }, put = (o, f) => { o.position.y = f * FLOOR_H; add(o, f); }, pane = (w, h, d, x, y, z, f) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass); o.position.set(x, f * FLOOR_H + y + h / 2, z); add(o, f); };
    const deepen = o => { o.scale.z = LIFT.deep; o.position.z = LIFT.gate * (1 - LIFT.deep); return o; };
    shell.clear(); models.deck.userData.shown = gates[3].userData.shown = l => pads && l >= n; gates[2].userData.shown = l => n > UNITS && l >= UNITS; gates[1].userData.shown = l => n > 1 && l >= 1;
    for (let f = 0; f < n; f++) { put(deepen(models.shaft.clone()), f); pane(LIFT.wide - .11, .86, .014, LIFT.x, 2.48, LIFT.gate, f); for (const s of [-1, 1]) pane(.014, 3.7, .24, LIFT.x + s * LIFT.wide / 2, 0, -4.56, f); }
    for (let f = UNITS + 1; f < n; f++) { const g = models.gate.clone(); g.position.set(LIFT.x, f * FLOOR_H + 2.2, LIFT.gate); add(g, f); } // nobody gets out at these
    put(deepen((pads ? models.shaft_top : models.shaft_cap).clone()), n);
  }
  const free = () => { hoist.by = hoist.trip = null; hoist.want = -1; };
  // whoever has asked for the lift longest gets it next, unless lifters are in their way. Asking is done every frame: who stops loses their turn
  const asked = new Map(); let beat = 0;
  function myTurn(w, at) {
    const a = asked.get(w) || { since: beat }; a.last = beat; a.ok = at > 1 || !lifters(at); asked.set(w, a);
    for (const [o, q] of asked) if (beat - q.last > 1) asked.delete(o);
    if (hoist.by || !a.ok || [...asked.values()].some(q => q.ok && q.since < a.since)) return false;
    return asked.delete(w);
  }
  function hoisting(dt) { // moves first, so whoever is inside can follow it exactly
    beat++; const p = hoist.trip; if (p) {
      if (!p.go && p.aboard.length === p.list.length && !p.pass) { p.go = true; hoist.want = -1; hoist.to = p.to; sound?.('lift'); }
      if (p.go && hoist.y === stops[p.to]) { hoist.want = p.to; if (hoist.open[p.to] > .92 && (p.to > 1 || !lifters(p.to) || (p.held += dt) > 8)) p.there = true; }
    }
    const h = hoist, goal = stops[h.to], d = goal - h.y; stops.forEach((y, i) => { h.open[i] = damp(h.open[i], h.want === i && h.y === y ? 1 : 0, 7, dt); gates[i].scale.y = 1 - .88 * h.open[i]; });
    if (Math.abs(d) < .004) { h.y = goal; h.v = 0; } else if (Math.max(...h.open) < .06) { h.v = Math.min(h.v + 4.2 * dt, 5.2, Math.sqrt(8.4 * Math.abs(d)) + .03); h.y += Math.sign(d) * Math.min(Math.abs(d), h.v * dt); }
    cabin.position.set(LIFT.x, h.y + .012, LIFT.z);
  }
  /** Bring the cabin to a stop and open its gate, with w standing in it if given. */
  function* shift(w, to, cart) { hoist.want = -1; hoist.to = to; if (w) sound?.('lift'); while (hoist.y !== stops[to]) { yield; w?.raiseTo(hoist.y); if (cart) cart.lift = hoist.y; } hoist.want = to; while (hoist.open[to] < .92) yield; }
  const lifters = f => [...workers.values()].some(w => w.rig && level(w.pos) === f && w.pos.x > 4.7 && w.pos.z < -2.3); // they need the floor in front of the lift to line up
  /** From just outside a gate into the cabin, facing out. With a box you back in, so it comes out first. */
  function* board(w) { if (w.box) { yield* w.turn(0); yield* gateOpen(); yield* w.follow([{ x: LIFT.x, z: LIFT.stand }], 0, 1.5); } else { yield* gateOpen(); yield* w.follow([{ x: LIFT.x, z: LIFT.stand + .15 }], null, 1.7); yield* w.turn(0); } }
  function* gateOpen() { while (hoist.want < 0 || hoist.open[hoist.want] < .92) yield; }
  function* claim(w, at) { while (hoist.by !== w && !myTurn(w, at)) yield; hoist.by = w; hoist.to = at; hoist.want = at; } // it's called while you walk over
  /** From the floor someone is on to another one. They let go of the lift as soon as they're out of it. */
  function* travel(w, to) {
    const at = level(w.pos), door = { x: LIFT.x + (at === 3 || to === 3 ? LIFT.side : 0), z: LIFT.out }; if (at === to) return; // on the roof a trolley may be standing beside it
    if (at < 2) yield* w.walk(LIFT.wait[at]); yield* claim(w, at); yield* (at < 2 ? w.walk(door) : w.follow([door]));
    yield* board(w); yield* shift(w, to); for (let t = 0; to < 2 && t < 8 && lifters(to);) t += yield;
    yield* w.follow([door], 0, 1.8); free();
  }
  /** To another floor with a trolley: pushed in from outside the gate, then they step in beside it. At the other end they get out first and pull it after them. */
  function* ferry(w, cart, to) {
    const at = cart.floor, side = LIFT.x + LIFT.side, grip = LIFT.z + .07 + CART.push; yield* claim(w, at);
    yield* w.hold(cart); yield* w.drive({ x: MOUTH.x, z: MOUTH.z + CART.push, yaw: Math.PI }); yield* gateOpen(); yield* w.straight({ x: MOUTH.x, z: grip }, Math.PI); yield* w.letGo();
    yield* w.follow([{ x: side, z: grip + .1 }, { x: side, z: LIFT.stand + .15 }], null, 1.7); yield* w.turn(0);
    yield* shift(w, to, cart); cart.floor = to; cart.lift = null; for (let t = 0; to < 2 && t < 8 && lifters(to);) t += yield;
    yield* w.follow([{ x: side, z: grip + .2 }, { x: MOUTH.x, z: grip }], null, 1.7); yield* w.hold(cart); yield* w.back(MOUTH.z + CART.push - grip); yield* w.letGo(); free();
  }
  /** Take a place in the lift for a trip with others: one that hasn't left yet, or a new one if the lift is free. False if there's neither. */
  function join(w, to) {
    const at = level(w.pos); let p = hoist.trip; if (w.trip) return true;
    if (!p || p.go || p.at !== at || p.to !== to || p.list.length >= LIFT.inside.length) { if (!myTurn(w, at)) return false; p = hoist.trip = hoist.by = { at, to, list: [], line: [], aboard: [], n: 0, pass: null, held: 0 }; hoist.to = hoist.want = at; }
    p.list.push(w); w.trip = p; return true;
  }
  function leave(w) { const p = w.trip; if (!p) return; for (const l of [p.list, p.line, p.aboard]) if (l.includes(w)) l.splice(l.indexOf(w), 1); if (p.pass === w) p.pass = null; w.trip = null; if (!p.list.length) free(); }
  /** To another floor together with whoever else is going. They stay where they are until there's a place, walk over by way, line up, and get in and out one by one. */
  function* share(w, to, way = []) {
    const at = level(w.pos); if (at === to) return; if (!w.trip) { w.still = true; while (!join(w, to)) yield; w.still = false; }
    const p = w.trip; if (way.length) yield* w.follow(way); p.line.push(w);
    for (let was = -1; ;) { const i = p.line.indexOf(w); if (i !== was) { was = i; const q = LIFT.line[Math.min(at, 2)][i]; if (Math.hypot(w.pos.x - q.x, w.pos.z - q.z) < 1.3) w.push = 2; yield* (at < 2 ? w.walk(q) : w.follow([q])); } else if (!i && !p.pass && hoist.want === at && hoist.open[at] > .92) break; else yield; }
    p.pass = w; p.line.shift(); const q = LIFT.inside[p.n++]; w.berth = p.n; yield* w.follow([q], null, 1.7); p.pass = null; yield* w.turn(0); p.aboard.push(w);
    while (!p.there || p.pass || p.aboard.some(o => o.berth > w.berth)) { yield; w.raiseTo(hoist.y); }
    p.pass = w; yield* w.follow([{ x: LIFT.x, z: LIFT.out }], 0, 1.8); leave(w);
  }
  const beside = n => PADS[n - YARD].x - 1, BACK = -2.75; // along the back of the deck, clear of the fans
  function* rise(w, n) { yield* travel(w, 3); yield* w.follow([{ x: LIFT.x + LIFT.side, z: BACK }, { x: beside(n), z: BACK }, { x: beside(n), z: PADS[n - YARD].z }]); }
  function* descend(w, n) { yield* w.straight({ x: beside(n), z: w.pos.z }, Math.PI / 2); yield* w.follow([{ x: beside(n), z: BACK }, { x: LIFT.x + LIFT.side, z: BACK }]); yield* travel(w, sim.stage.store ? 1 : 0); }

  // ---------------------------------------------------------------- building. Whatever is above the floor being looked at is left out, so you see straight into it
  const strips = [], stripGeo = new THREE.BoxGeometry(CELL_W - .12, .07, .03), stripMats = Object.fromEntries(DISTRICTS.map(d => [d.id, new THREE.MeshBasicMaterial({ color: new THREE.Color(d.color).multiplyScalar(1.5) })]));
  const partition = new THREE.BoxGeometry(4.6, .9, .02);
  /** A unit for the front row: its back wall ends at desk height, with glass on it, so it doesn't hide the row behind. What hung on the wall goes too. */
  function low(room) {
    const o = room.clone(); o.traverse(m => { if (!m.isMesh) return; const g = m.geometry = m.geometry.clone(), p = g.attributes.position, i = g.index.array, high = k => p.getY(k) > .985 && p.getZ(k) < -5.45, left = []; for (let k = 0; k < i.length; k += 3) if (!(high(i[k]) && high(i[k + 1]) && high(i[k + 2]))) left.push(i[k], i[k + 1], i[k + 2]); g.setIndex(left); });
    return o;
  }
  let view = 0; // the floor being looked at, floorsOf(sim) for the roof, or Infinity for the whole building
  function build() {
    upper.clear();
    [sim.s.cart0, sim.s.cart1].forEach((k, f) => { while (carts.all[f].length < k) carts.add(f); });
    setBelts(sim.rows); const n = floorsOf(sim), put = (name, f, shown, x = 0, y = 0, z = 0) => { const o = models[name].clone(); o.position.set(x, f * FLOOR_H + y, z); o.userData.shown = shown; upper.add(o); return o; };
    hall = hallWalls(sim.s.racks); strips.length = 0;
    for (let f = 0; f < Math.min(n, 2); f++) for (const way of WAYS) for (const name of ['goods_shaft', ...(sim.stage.store ? ['goods_deck', 'goods_' + way] : [])]) atLift(put(name, f, l => l >= f), way, f * (name === 'goods_deck' ? HALL : FLOOR_H));
    if (sim.stage.store) for (let f = 0; f < 2; f++) for (const way of WAYS) for (let k = 1; k <= sim.rows - 3; k++) atLift(put('goods_more', f, l => l >= f), way, f * HALL, k - 1);
    for (let i = 0; i < sim.s.yard; i++) put('bay_' + i, 0, () => true);
    if (sim.stage.store) put('bay_today', 0, () => true);
    for (let f = 0; f < n; f++) {
      const here = l => l >= f; if (f < n - 1) put('lid', f, l => l > f);
      if (f === 1) { put('hall', f, here); sim.s.racks.forEach((on, i) => { if (on) { put('rack_' + i, f, here, RACK_AT[i].x, HALL - FLOOR_H, RACK_AT[i].z); label(i, here); } }); }
      if (f < UNITS) continue;
      put('level', f, here);
      for (let i = 0; i < PER_FLOOR; i++) { const { x, z, front } = roomAt(i), name = 'room_' + (sim.s.rooms[(f - UNITS) * PER_FLOOR + i] || 'empty'); if (front) { models[name + '_low'] ||= low(models[name]); const o = new THREE.Mesh(partition, glass); o.position.set(x, f * FLOOR_H + 1.5, z + 1.6 - 6.24); o.userData.shown = here; upper.add(o); } put(front ? name + '_low' : name, f, here, x, 0, z + 1.6); if (front) put('room_sill', f, here, x, 0, z + 1.6); else if (i < 2) put('room_riser', f, here, x, 0, 1.6); }
    }
    put('sign', 0, l => l > 0, 0, -.65); put('roof', n, l => l >= n);
    raiseTower(n);
    docks.forEach((it, i) => { if (it && sim.pad(i) && it.t >= 1) arrivePath(it, 1); }); // parked drones go up with the roof
    gfx.still.keep([models.base, models.dress, models.city, upper, shell, models.deck, spaces]); look(view); paint();
  }
  // each rack column has a strip of light in the colour of the zone it holds
  function label(i, shown) { const r = RACK_AT[i], y = HALL + SHELVES[RACKS[i].h - 1] + (RACKS[i].cold ? 1.0 : .40); for (let k = 0; k < RACKS[i].n; k++) for (const s of [-1, 1]) { const o = new THREE.Mesh(stripGeo, stripMats[DISTRICTS[0].id]); o.position.set(r.x + k * CELL_W, y, r.z + s * (RACK_D / 2 + .02)); o.userData = { shown: l => shown(l) && !!o.userData.zone, col: i * 10 + k }; upper.add(o); strips.push(o); } }
  function paint() { const by = {}; for (const p of sim.at('store')) by[CELLS[p.n].bay * 10 + CELLS[p.n].k] ??= p.d; for (const o of strips) { const d = o.userData.zone = by[o.userData.col]; if (d) o.material = stripMats[d]; o.visible = o.userData.shown(view); } }
  function look(f) { view = f; gfx.still.stale(); for (const g of [upper, shell, tower]) for (const o of g.children) if (o.userData.shown) o.visible = o.userData.shown(f); }
  /** People, boxes and drones on the floors that are left out. */
  function cutaway() {
    const y = view >= floorsOf(sim) ? Infinity : (view + 1) * FLOOR_H - .3, under = o => o.y < y;
    for (const w of [...workers.values(), ...desks.values()]) w.model.visible = under(w.pos) && !w.home && !(w === me && gone);
    badge.visible = ring.visible = me.model.visible && (view === Infinity || me.pos.y > view * FLOOR_H - .5); cabin.visible = hoist.y < y;
    for (const b of boxes.values()) b.o.visible = !b.hidden && under(b.pos);
    docks.forEach((it, n) => { if (it && sim.pad(n)) it.o.visible = y === Infinity; }); for (const it of leaving) if (sim.pad(it.n)) it.o.visible = y === Infinity;
    deliver(); for (const bay of bays) for (const r of bay.all) r.model.visible = under(r.model.position);
    for (const c of carts.all.flat()) c.model.visible = under(c.model.position);
    gfx.dry.length = 0; const inside = (o, p) => { if (o.visible && (p.y > 2 || p.z < -.5 + FRONT) && p.x < 8) gfx.dry.push(o); }; // the puddles in the street can't show what's deep inside
    for (const w of [...workers.values(), ...desks.values()]) inside(w.model, w.pos); for (const b of boxes.values()) inside(b.o, b.pos); for (const bay of bays) for (const r of bay.all) inside(r.model, r.model.position); for (const c of carts.all.flat()) inside(c.model, c.model.position);
    for (const way of WAYS) { cages[way].visible = !!sim.stage.store && under(cages[way].position); doors[way].forEach((o, f) => { o.visible = f < floorsOf(sim) && view >= f; }); }
  }

  // ---------------------------------------------------------------- the goods lifts. Rollers and cage move the boxes; people only reach over the belts
  const shelved = new THREE.Group(); scene.add(shelved); gfx.hideInMirror.push(shelved);
  /** Boxes on the racks cost nothing in the shadow and puddle passes, where nobody would see them. */
  function stow(b, on) { if (!!b.stowed === on) return; b.stowed = on; (on ? shelved : scene).add(b.o); b.o.traverse(m => { if (m.isMesh) m.castShadow = !on && m.receiveShadow; }); }
  function shelve(b, p) { stow(b, true); const c = cellAt(p.n, b.size); b.pos.set(c.x, c.y, c.z); b.yaw = 0; b.landed = true; b.where = 'store'; b.n = p.n; }
  /** How much room a box takes along x and z, square to the building. */
  function span(b) { const s = Math.abs(Math.sin(b.yaw)), c = Math.abs(Math.cos(b.yaw)), [w, , d] = b.dims; return [w * c + d * s, w * s + d * c]; }
  /** How far in front of the middle of a lift's belt something is. */
  const ahead = (way, p) => (p.z - GOODS[way].z) * GOODS[way].dir;
  /** A lift has to wait: someone is putting boxes on its belt (leg 0), or boxes are still rolling out of it (leg 2). */
  sim.hold = (way, leg) => { if (leg) return sim.at(way).some(p => { const b = boxes.get(p.id); return p.leg === 2 && b && !b.by && ahead(way, b.pos) - span(b)[1] / 2 < GOODS.deep / 2 - GOODS.cage; }); const f = way === 'up' ? 0 : 1, soon = b => sim.find(b?.id)?.job?.spot < 4; return [...workers.values()].some(w => level(w.pos) === f && w.placing?.to === way && (w.cart ? soon(w.target) || w.cart.items.some(soon) : Math.abs(w.pos.x - GOODS[way].x) < 1.6 && ahead(way, w.pos) < GOODS.d / 2 + 1 && (soon(w.target) || !!w.rig))) || sim.at(way).some(p => !p.leg && boxes.has(p.id) && !boxes.get(p.id).settled); }; // or a box is still rolling to its place
  sim.lifted = p => !!boxes.get(p.id)?.by;
  sim.crewOn = (f, who) => [...workers.values()].filter(w => w !== me && works(w) && w.id !== who && !w.home && w.perch === undefined && (w.target ? ['up', 'store'].includes(w.target.where) || w.target.by && level(w.pos) === 1 ? 1 : 0 : level(w.pos)) === f).length;
  function goods(dt) {
    if (!sim.stage.store) { for (const way of WAYS) doors[way].forEach(o => { o.scale.y = 1; }); return; }
    for (const way of WAYS) {
      const l = sim.s.lifts[way], from = way === 'up' ? 0 : 1, y = f => f * HALL, t = l.t, k = l.away ? ease(smoothstep(t, .12, .95)) : ease(smoothstep(t, .22, .78)), h = l.away ? lerp(y(1 - from), y(from), k) : lerp(y(from), y(1 - from), k), out = l.away ? 0 : ease(smoothstep(t, 0, .2)) - ease(smoothstep(t, .8, 1));
      cages[way].position.y = h;
      doors[way].forEach((o, f) => { const open = Math.abs(h - y(f)) < .02 && (l.away ? f !== from && t < .1 : true); o.scale.y = 1 - .93 * (o.userData.open = damp(o.userData.open || 0, open ? 1 : 0, 12, dt)); });
      const list = sim.at(way).map(p => [p, boxes.get(p.id)]).filter(([, b]) => b && !b.by), near = [...boxes.values()].filter(b => Math.abs(b.pos.x - GOODS[way].x) < 1.3 && ahead(way, b.pos) < GOODS.d / 2 + .5), goal = new Map();
      for (const [p, b] of list) {
        b.where = way; b.yaw = SIZES[b.size].need ? Math.cos(b.yaw) < 0 ? Math.PI : 0 : Math.sin(b.yaw) < 0 ? -Math.PI / 2 : Math.PI / 2; b.landed = true;
        if (p.leg === 1) { const q = deckSpot(way, from, b.size, p.spot); b.pos.set(q.x, h + GOODS.y, lerp(q.z, cageZ(way, b.size, p.spot), out)); b.settled = false; continue; }
        const f = p.leg ? 1 - from : from, q = deckSpot(way, f, b.size, p.spot);
        if (b.fresh) { b.pos.set(q.x, q.y, q.z); b.fresh = false; }
        goal.set(b, q);
      }
      // never through another one, or one being lifted off. Two that end up in the same column keep their order, also while one of them is still in the other column: else it could never get past
      for (const [b, q] of goal) {
        const [w, d] = span(b), meets = (o, x, z, way_) => o !== b && Math.abs(o.pos.y - q.y) < .8 && Math.abs(o.pos.z - z) < (span(o)[1] + d) / 2 + .015 && (way_ || Math.abs(o.pos.x - x) < (span(o)[0] + w) / 2);
        const dx = clamp(q.x - b.pos.x, -1.7 * dt, 1.7 * dt), dz = clamp(q.z - b.pos.z, -1.7 * dt, 1.7 * dt), col = p => Math.sign(p.x - GOODS[way].x), before = o => { const g = goal.get(o); return !!g && col(g) === col(q) && (g.z - q.z) * dz > 0; };
        if (dx && ahead(way, b.pos) - d / 2 > -GOODS.d / 2 - .01 && !near.some(o => (o.pos.x - b.pos.x) * dx > 0 && meets(o, b.pos.x + dx, b.pos.z))) b.pos.x += dx; // across only once it's all on the belt
        if (dz && !near.some(o => (o.pos.z - b.pos.z) * dz > 0 && meets(o, b.pos.x, b.pos.z + dz, before(o)))) b.pos.z += dz;
        b.pos.y = q.y; b.settled = Math.abs(b.pos.x - q.x) < .01 && Math.abs(b.pos.z - q.z) < .01;
      }
    }
  }
  build();
  // pick up where a saved game left off
  for (const p of sim.s.packages) if (p.where !== 'trip') { p.job = null; const b = addBox(p, true); if (p.where !== 'floor') b.fresh = true; if (p.where === 'store') shelve(b, p); }
  sim.s.docks.forEach((v, n) => { if (v) { docks[n] = makeVehicle({ ...v, n }); docks[n].t = v.state === 'ready' ? 1 : 0; arrivePath(docks[n], docks[n].t); } });
  for (const f of sim.s.fleet) if (f.wait !== undefined) park(f, true);

  // ---------------------------------------------------------------- each frame
  const q1 = new THREE.Quaternion(), yAxis = V(0, 1, 0), on = {
    dump: e => inlets.forEach((q, k) => { const ids = e.ids.filter(id => area(sim.find(id)?.n) === k); if (ids.length) q.queue.push(ids); }),
    park: e => { park(sim.s.fleet.find(f => f.id === e.id)); sound?.('arrive'); }, unpark: e => unpark(e.id),
    arrive: e => { const v = sim.s.docks[e.n]; unpark(v.fleet); docks[e.n] = makeVehicle({ ...v, n: e.n, from: e.from }); arrivePath(docks[e.n], 0); sound?.('arrive', e.kind); },
    leave: e => { const it = docks[e.n]; docks[e.n] = null; if (it) leaving.push(Object.assign(it, { t: 0, list: [] })); },
    depart: e => { const it = docks[e.n]; docks[e.n] = null; if (!it) return; it.list = [...boxes.values()].filter(b => b.where === 'dock' && b.n === e.n); it.list.sort((a, b) => (sim.find(a.id)?.seq || 0) - (sim.find(b.id)?.seq || 0)); for (const b of it.list) b.where = 'trip'; if (it.rider) it.rider.visible = true; it.t = 0; leaving.push(it); sound?.('depart', it.kind); },
    stage: () => { build(); fx.sparks(V(0, FLOOR_H * (floorsOf(sim) - .6), 1.8), 60, [2.4, 1.4, .5], 4); sound?.('stage'); }, part: () => { build(); sound?.('build'); }, room: () => { build(); sound?.('build'); }, equip: () => { build(); sound?.('build'); },
    contract: e => { if (e.clean) fx.sparks(me.pos.clone().setY(me.pos.y + 2.1), 22, [2.4, 1.7, .5], 2.2); },
    cheer: () => { for (const [x, rgb] of [[-1.6, [2.4, 1.3, .3]], [-.5, [2.4, 1.9, .6]], [.5, [.4, 2, 1.7]], [1.6, [.6, 1.6, 2.6]]]) fx.sparks(me.pos.clone().add(V(x, 1.3, .3)), 40, rgb, 4.2); },
    job: e => { removeWorker(e.id); }, placed: () => {}, lift: () => sound?.('lift'), quit: e => removeWorker(e.id), fired: e => removeWorker(e.id),
  };
  function removeWorker(id) { const gone = workers.get(id) || desks.get(id); if (gone) leave(gone); if (gone && hoist.by === gone) free(); const d = desks.get(id); if (d) { scene.remove(d.model); desks.delete(id); } const w = workers.get(id); if (!w) return; w.shown?.(); for (const bay of bays) if (bay.by === w) bay.by = null; if (w.rig) { const { all } = w.rig.bay; scene.remove(w.rig.model); all.splice(all.indexOf(w.rig), 1); } w.trolley = null; for (const c of carts.all.flat()) if (c.by === w) { c.items.length = 0; c.free(); } w.stack = null; for (const b of boxes.values()) if (b.by === w) spill(b); scene.remove(w.model); workers.delete(id); }
  function spill(b) { const p = sim.find(b.id); b.by = null; if (!p) return; p.job = null; sim.toFloor(p); const s = lies(p); b.where = 'floor'; b.n = p.n; b.landed = true; b.pos.set(s.x, 0, s.z); b.yaw = s.yaw; }

  const handy = p => { const b = boxes.get(p.id); return !!b?.landed && !b.by && (!['up', 'down', 'dock'].includes(p.where) || !!b.settled && (p.where === 'dock' || !SIZES[p.size].need || sim.covers(p).includes(sim.rows * 2 - 1))); }; // freight on a belt only at the end: the ones behind are about to roll up
  sim.far = (p, who) => { const w = who === 'you' ? me : workers.get(who), b = boxes.get(p.id); return w && b ? Math.hypot(b.pos.x - w.pos.x, b.pos.z - w.pos.z) : 0; };
  sim.handy = handy; // work waits until a box has landed, or rolled to where it can be reached
  function begin(w, p, solo) { // solo: a box you picked yourself is carried by hand
    const f = p.where === 'up' || p.where === 'store' ? 1 : 0, cart = !solo && (w.cart ? w.cart.base === f && w.cart : carts.idle(f)), jobs = (solo ? [p] : sim.more(p, w.id, !!cart)).map(q => { const box = boxes.get(q.id); return { box, dest: box.dest = { ...q.job } }; }), { box, dest } = jobs.at(-1); w.target = box;
    if (jobs.length > 2) { cart.by = w; w.start(w.haul(jobs, cart)); } else w.start(w.carry(box, dest, jobs.length > 1 ? jobs[0] : undefined)); }
  /** Up to the roof to see to a drone. */
  function* repair(w, f, k) {
    if (w.gear) yield* w.park(); const n = f.bay; yield* rise(w, n); while (f.fix === w.id && !docks[n]?.ready) yield; yield* w.straight({ x: PADS[n - YARD].x - .74, z: PADS[n - YARD].z }, Math.PI / 2);
    let done = false; const work = w.desk(.92, () => done); work.next(); for (let t = 0; ;) { const dt = yield; if (f.fix !== w.id || sim.mend(f, dt, k)) done = true; if ((t -= dt) < 0 && !done) { t = .5 + Math.random(); fx.sparks(V(w.pos.x + .5, w.pos.y + 1, w.pos.z + (Math.random() - .5) * .5), 5, [2.4, 1.6, .5], 1.4); } if (work.next(dt).done) break; }
    yield* descend(w, n); if (w.id !== 'you') sim.learn(w.id, .15);
  }
  const on2 = w => level(w.pos) === 1 ? 1 : 0;
  // ---------------------------------------------------------------- time off: the lounge when there's nothing to do, and home after the shift
  const spot = ([x, z]) => ({ x, z }), works = w => sim.works({ night: w.late }), away = w => !works(w) && !(sim.hour >= (w.late ? OUT : IN) - .4 && sim.hour < (w.late ? OUT : IN)); // they set out in time to be here when their shift starts
  const put = (w, p) => { w.base = p.y; w.pos.set(p.x, p.y, p.z); w.yaw = p.yaw || 0; w.speed = 0; w.vel.set(0, 0, 0); for (const k in w.feet) { w.feet[k].p.copy(w.pos); w.feet[k].t = 1; } };
  const beam = (w, p) => { put(w, p); fx.sparks(V(p.x, p.y + 1, p.z), 26, [.5, 1.7, 2.4], 2); };
  /** A free seat in the lounge, or -1. Nobody goes up around a change of shift, when the lift is needed. */
  function rest() { if (!sim.room('lounge') || !sim.s.floors) return -1; return REST.findIndex((_, i) => ![...workers.values()].some(w => w.perch === i)); }
  /** Up to the lounge until there's work (called counts the seconds there has been some) or the day is over. */
  function* unwind(w, i) {
    w.perch = i; w.called = 0; const r = REST[i]; yield* share(w, 2);
    const X = roomAt(sim.s.rooms.indexOf('lounge')).x, at = { x: X + r.x, z: r.z }, way = r.way.map(([x, z]) => ({ x: X + x, z })), x = way[0].x, side = way.at(-1);
    yield* w.follow([{ x: WAY.x, z: WAY.out }, { x, z: WAY.out }, ...way]);
    yield* w.turn(r.yaw); yield* w.straight(at, r.yaw, .9);
    const up = () => (w.called > 1 || !works(w)) && join(w, works(w) ? w.due || 0 : 0); // they keep their seat until there's a place in the lift
    yield* w.sit(up); yield* w.straight(side, r.yaw, .9);
    yield* share(w, w.trip.to, [...way.slice(0, -1).reverse(), { x, z: WAY.back }, { x: WAY.x, z: WAY.back }]);
    w.perch = undefined; w.slack = 0;
  }
  const pen = new THREE.Group(); pen.add(new THREE.Mesh(new THREE.BoxGeometry(.12, .022, .022), mats.paint_dark), new THREE.Mesh(new THREE.BoxGeometry(.012, .024, .024), mats.glow_cyan)); pen.children[1].position.x = -.055;
  /** Out on the pavement with a vape until there's work, or they've had enough. */
  function* vape(w, i) {
    const at = CORNER[i], hand = w.body.bones.hand_r, mine = pen.clone(); w.perch = 'out' + i; w.called = 0;
    yield* share(w, 0); yield* w.walk({ x: at.x, z: HOMEWARD.edge }); w.base = HOMEWARD.y; yield* w.follow([at]); yield* w.turn(at.yaw);
    mine.quaternion.copy(hand.q).invert(); mine.position.set(.03, -.12, .004).applyQuaternion(mine.quaternion); hand.o.add(mine); // held between two fingers
    yield* w.vape(4 + Math.random() * 5, () => w.called > 1 || !works(w), p => fx.vapour(p, w.yaw));
    hand.o.remove(mine); yield* w.follow([{ x: at.x, z: HOMEWARD.edge }]); w.base = 0; w.perch = undefined; w.slack = w.rest = 0;
  }
  /** Out through the garage and away along the pavement, back just before their shift. gone: they already left. */
  function* night(w, gone) {
    const { far, y } = HOMEWARD, z = HOMEWARD.z[w.rank % 3], pace = () => STROLL / w.walkRate; // all at one speed, so nobody catches up with anyone
    if (!gone) { if (w.gear) yield* w.park(); yield* share(w, 0); const q = world.layby(w); yield* w.walk(q); yield* w.follow([{ x: q.x, z: HOMEWARD.edge }], null, pace()); w.base = y; const go = w.follow([{ x: q.x - .5, z }, { x: far - 9, z }], null, pace()); go.next(); while (w.pos.x > far) go.next(yield); }
    w.home = true; put(w, { x: far, y, z }); while (away(w)) yield; yield* w.wait(1 + (w.rank % 20) * 1.4 + (w.rank >= 100 ? .7 : 0));
    w.home = false; w.yaw = Math.PI / 2; const q = world.layby(w); yield* w.follow([{ x: q.x - .5, z }, { x: q.x, z: 3.7 + FRONT }], null, pace()); w.base = 0; yield* w.walk(q);
  }
  /** Nothing to do and a trolley standing there: off for a spin on it, to anywhere it can get to, and back. */
  function* joyride(w, cart) {
    w.cart = cart; cart.by = w; w.slack = 0; const solids = world.solids({ pos: w.pos, trolley: cart });
    for (let i = 0; i < 12; i++) { const q = { x: Math.random() * 10 - 5, z: Math.random() * 12.5 - 3, yaw: Math.floor(Math.random() * 4) * Math.PI / 2 }; if (Math.hypot(q.x - cart.pos.x, q.z - cart.pos.z) > 4 && !rigHits(pusher(q), solids, PUSHED) && (yield* planRig(pusher(cart.at), pusher(q), solids, PUSHED))) { yield* w.shove(cart, q, true); break; } }
    yield* w.stow();
  }
  /** Two of the night shift who come past each other with their hands free. */
  function highFives(dt) {
    const list = [...workers.values()].filter(w => w.late && (w.cool = (w.cool || 0) - dt) < 0 && works(w) && !w.home && !w.aside && !w.box && !w.rig && !w.trolley && !w.trip && !w.gazeAt && w.perch === undefined && w.grip < .01 && hoist.by !== w);
    for (const a of list) for (const b of list) { const d = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); if (a.rank >= b.rank || Math.abs(a.pos.y - b.pos.y) > .1 || d < .55 || d > .95) continue;
      for (const w of [a, b]) w.cool = 20 + Math.random() * 30;
      a.greet(b, () => { fx.sparks(a.pos.clone().lerp(b.pos, .5).setY(a.pos.y + 1.6), 8, [2.2, 1.8, .6], 1.4); sound?.('clap'); }); b.greet(a); return; }
  }
  let bell = 0;
  /** Everyone in the lounge or out with a vape counts how long there has been a job for them. Each is given one, then all are handed back, so one box doesn't bring them all down. */
  function call(dt) {
    if ((bell -= dt) > 0) return; bell = 1; const held = [];
    for (const m of sim.s.crew.filter(m => workers.get(m.id)?.perch !== undefined).sort((a, b) => workers.get(b.id).called - workers.get(a.id).called)) {
      const w = workers.get(m.id), fix = m.role === 'mechanic' && works(w) && sim.worn, p = fix ? null : sim.chore(m.id, m.role, false, m.role === 'warehouse' || m.role === 'mechanic' ? 1 : 0);
      if (p) { held.push(p); w.due = ['up', 'store'].includes(p.where) ? 1 : 0; } else if (fix) w.due = 1; w.called = p || fix ? w.called + 1 : w.called > 1 ? w.called : 0;
    }
    for (const p of held) sim.release(p);
  }
  function staff(dt) {
    me.walkRate = 1.4 + .1 * sim.up('boots'); me.handRate = 1.7 * (1 + .12 * sim.up('grip'));
    const idle = !me.busy, busy = !!(me.box || me.rig || me.target || me.cart); sim.s.hands = busy || level(me.pos) > 0;
    if (sim.away !== gone) { gone = sim.away; if (gone) { leave(me); if (hoist.by === me) free(); me.shown?.(); me.aim = me.busy = null; me.at = null; me.base = 0; me.pos.set(40, 0, 40); } else { me.busy = null; me.pos.set(6.9, 0, 1.3); me.yaw = -1.6; for (const k in me.feet) { me.feet[k].p.copy(me.pos); me.feet[k].t = 1; } } } // off on a delivery, and back at the kerb
    const want = place(); sim.s.upstairs = me.at === 'office' && me.seated && want === me.at; sim.s.atDesk = !!me.at && me.at !== 'office' && me.seated && want === me.at;
    if (gone) { /* nothing to do here */ }
    else if (idle && me.at) { me.target = null; if (want === me.at) me.start(sit(me.at)); else me.start(goDown()); }
    else if (idle && ride() && level(me.pos)) me.start(travel(me, 0));
    else if (idle) {
      me.target = null;
      while (queue.length && !sim.find(queue[0].id)?.job) queue.shift();
      const p = queue.length && sim.find(queue[0].id);
      if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { queue.shift(); begin(me, p, true); }
      else if (queue.length) me.rest = 0;
      else if (fixer() && sim.worn) { me.rest = 0; me.start(repair(me, sim.service('you'), 4)); }
      else if (lend(want === null)) me.rest = 0;
      else if (me.gear) me.start(me.park());
      else if (want) { if ((me.rest = (me.rest || 0) + dt) > 1.5) { me.rest = 0; me.start(goUp(want)); } }
      else if (ride()) { if (Math.hypot(me.pos.x - 6.7, me.pos.z - 1.2) > .3) me.start(me.walk({ x: 6.7, z: 1.2 })); }
      else if ((level(me.pos) ? sim.duty !== 'warehouse' : Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) > 1.2) && (me.rest = (me.rest || 0) + dt) > 5) { me.rest = 0; me.start((function* () { yield* travel(me, 0); yield* me.walk(HOME); yield* me.turn(.3); })()); }
    }
    let i = 0, n = 0;
    for (const m of sim.s.crew) {
      if (!['sorter', 'loader', 'warehouse', 'mechanic'].includes(m.role)) continue; const late = !!m.night, k = late ? n++ : i++;
      let w = workers.get(m.id); if (!w) { w = addWorker(m.id, late ? 'night' : 1 + m.look % 5, ['hood', 'cap', 'helmet'][m.look % 3], m.role === 'warehouse' || m.role === 'mechanic' ? { x: (1 + k) % 5 * .55, y: HALL, z: -1.2, yaw: 2.6 } : { x: 5.9, z: 1.4 + k * .5, yaw: -1.2 }, late ? 20 + k : 1 + k); w.late = late; if (away(w)) w.start(night(w, true)); }
      const able = skill(m), push = sim.s.upstairs ? 1.08 : 1; w.walkRate = (.95 + .04 * able) * push; w.handRate = (1.3 + .05 * able) * push; // you on the phones keep things moving
      if (!w.busy && away(w)) w.start(night(w)); if (!w.busy && m.role === 'mechanic' && works(w) && sim.worn) w.start(repair(w, sim.service(m.id), able));
      if (!w.busy) { w.target = null; const p = sim.chore(m.id, m.role, false, on2(w)); if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { w.rest = w.slack = 0; begin(w, p); } else { if (p) sim.release(p); w.slack = p ? 0 : (w.slack || 0) + dt; const seat = w.slack > 12 && works(w) && ![IN - 1, IN, OUT - 1, OUT].includes(Math.floor(sim.hour)) && !w.gear ? rest() : -1; const out = w.slack > 5 && works(w) && !sim.s.storm && !w.gear && Math.random() < dt * .015 ? CORNER.findIndex((_, i) => ![...workers.values()].some(o => o.perch === 'out' + i)) : -1; // about one idle spell in ten, more without a lounge
        const spin = late && works(w) && w.slack > 3 && Math.random() < dt * .1 && carts.idle(on2(w));
        if (w.gear) w.start(w.park()); else if (spin) w.start(joyride(w, spin)); else if (out >= 0) w.start(vape(w, out)); else if (seat >= 0 && join(w, 2)) w.start(unwind(w, seat)); else if ((w.rest = (w.rest || 0) + 1) > 30 && m.role !== 'warehouse' && m.role !== 'mechanic' && level(w.pos) === 1 && join(w, 0)) { w.rest = 0; w.start(share(w, 0)); } // they're of more use by the docks
      else if (w.rest > 60) { const q = world.layby(w); w.rest = 0; if (Math.hypot(w.pos.x - q.x, w.pos.z - q.z) > .3) w.start((function* () { yield* w.walk(q); yield* w.turn(-1.2); })()); } } if (p) sim.learn(m.id, .012); }
    }
    call(dt); highFives(dt);
  }

  // ---------------------------------------------------------------- you: whatever your job is, down for orders and rush jobs unless you're holding the automation desk
  const desks = new Map(), top = UNITS * FLOOR_H; let gone = false;
  const console = () => { const i = sim.s.rooms.indexOf('dispatch'); const r = roomAt(i); return i < 0 ? null : { x: r.x + CONSOLE.x, z: r.z + CONSOLE.z, y: r.y + CONSOLE.y, front: r.front }; };
  /** A loaded vehicle that's yours to drive: be down by the kerb for it. */
  const ride = () => sim.s.docks.some((v, n) => v?.driver === 'you' && sim.at('dock', n).length > 0);
  const rushed = () => sim.s.boss === 'auto' && sim.s.packages.some(p => sim.hurried(p) && (p.where === 'floor' || p.dock !== undefined && p.where !== 'dock')); // once it's in the racks there's nothing to do until a vehicle is ordered to take it
  /** You see to the drones when there's no mechanic. */
  const fixer = () => sim.duty === 'mechanic' || sim.s.boss === 'auto' && !sim.crew('mechanic').length;
  /** Where your job is done: 'office', the automation desk (named by its room, so it follows if that moves), or null for the floor. */
  function place() { const d = sim.duty; if (queue.length || ride() || ['floor', 'sorter', 'warehouse', 'loader', 'driver', 'mechanic', 'hand'].includes(d) || !sim.s.floors || fixer() && sim.worn) return null; if (d === 'operator') return 'desk' + sim.s.rooms.indexOf('dispatch'); return rushed() ? null : 'office'; }
  /** Work for you on the floor and among the racks. */
  function lend(floor) {
    const d = sim.duty, s = sim.s;
    if (ride() && !s.docks.some((v, n) => v?.driver === 'you' && sim.rest(n).length)) return false; // it's loaded, and you're the one to take it
    const p = !floor ? null : ['floor', 'sorter', 'warehouse', 'loader', 'mechanic'].includes(d) ? sim.chore('you', d, false, on2(me)) : ['driver', 'hand'].includes(d) ? sim.load('you') || sim.gather('you') : sim.chore('you', 'floor', true, on2(me));
    if (!p) return false; if (handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { begin(me, p); return true; } sim.release(p); return false;
  }
  function* sit(at) { me.seated = true; yield* me.desk(at === 'office' ? OFFICE.desk : CONSOLE.top, () => place() !== at); me.seated = false; }
  const land = p => beam(me, { ...p, yaw: Math.PI });
  function* goUp(at) {
    if (me.gear) yield* me.park();
    me.at = at; yield* share(me, 2);
    if (at !== 'office') { const c = console(); if (c) land(c); else me.at = 'office'; return; } // set down at the desk
    const b = OFFICE.boss; yield* me.straight({ x: LIFT.x - .3, z: b.z }, -Math.PI / 2); me.base = top + b.y; yield* me.straight(b, -Math.PI / 2); yield* me.turn(0);
  }
  function* goDown() {
    while (!join(me, 0)) yield; while (me.trip.line.length) yield; if (me.at === 'office') { const b = OFFICE.boss; yield* me.turn(Math.PI / 2); yield* me.straight({ x: LIFT.x - .3, z: b.z }, Math.PI / 2, 2); me.base = top + .06; }
    else land({ x: LIFT.x, y: top + .06, z: LIFT.out });
    yield* share(me, 0); me.at = null;
  }
  { const at = place(), b = OFFICE.boss, c = console(); if (at === 'office' && sim.s.upstairs) { land({ x: b.x, y: top + b.y, z: b.z }); me.yaw = 0; me.at = at; } else if (at && at !== 'office' && sim.s.atDesk && c) { land(c); me.at = at; } }
  /** Up to their desk in the morning. An automation desk the lift doesn't reach is a jump away, as it is for you. */
  function* clockIn(w) { while ([...desks.values()].some(o => o !== w && Math.hypot(o.pos.x - w.post.x, o.pos.z - w.post.z) < .6 && o.pos.y > TOP - .6)) yield; yield* share(w, 2); // once whoever had it on the other shift has left
    const { way, x, y, z, yaw } = w.post; if (way) { yield* w.follow([...way.map(spot), { x, z }]); yield* w.turn(yaw); } else beam(w, { x, y: top + y, z, yaw }); w.seated = true; }
  function* clockOut(w) { w.seated = false; while (!join(w, 0)) yield; const { way, lane } = w.post; if (!way) beam(w, { x: LIFT.x, y: TOP, z: -2 }); yield* share(w, 0, way ? (lane || way).map(spot).reverse() : []); yield* night(w); }
  /** The manager, over at the automation desk beside the operator until the late boxes are out. By the right-hand screen, clear of the chair. */
  function* visit(w) {
    const c = console(), at = { x: c.x + 2, z: c.z }, foot = c.y - top < 1 && !c.front, { post } = w, way = post.way.map(spot); w.seated = false;
    if (foot) { yield* w.follow([...[...way].reverse(), { x: WAY.x, z: WAY.out }, { x: at.x, z: WAY.out }, at]); yield* w.turn(Math.PI); } else beam(w, { ...at, y: c.y, yaw: Math.PI });
    w.over = true; yield* w.desk(CONSOLE.top, () => !sim.rescuing || away(w)); w.over = false;
    if (foot) { yield* w.follow([{ x: at.x, z: WAY.back }, { x: WAY.x, z: WAY.back }, ...way, { x: post.x, z: post.z }]); yield* w.turn(post.yaw); } else beam(w, { ...post, y: top + post.y }); w.seated = true;
  }
  sim.visiting = () => { const w = desks.get(sim.crew('manager')[0]?.id); return !w || !!w.over; };
  function office() {
    let j = 0; for (const late of [false, true]) for (const role of ['sales', 'manager', 'operator']) sim.crew(role, late).forEach((m, i) => {
      const c = role === 'operator' && console(), by = c && c.y - top < 1 && !c.front, run = z => [[WAY.x, z], [c.x, z]], at = c ? { x: c.x, z: c.z, y: c.y - top, yaw: Math.PI, way: by && run(WAY.out), lane: by && run(WAY.back) } : OFFICE[role]?.[i]; if (!at) return; const rank = 100 + j++; let w = desks.get(m.id);
      if (!w) { w = new Worker(m.id, dressUp('person', late ? 'night' : 1 + m.look % 5, ['hood', 'cap', 'helmet'][m.look % 3]), world, { x: at.x, z: at.z, y: top + at.y, yaw: at.yaw }); desks.set(m.id, w); w.late = late; w.rank = rank; w.seated = works(w) && !away(w); if (!w.seated) w.start(night(w, true)); } w.rank = rank; w.post = { yaw: 0, ...at };
      if (w.seated && (w.pos.x !== at.x || w.pos.z !== at.z)) put(w, { ...w.post, y: top + at.y });
      const called = () => role === 'manager' && works(w) && sim.rescuing;
      if (!w.busy) w.start(!w.seated ? clockIn(w) : away(w) ? clockOut(w) : called() ? visit(w) : w.desk(role === 'operator' ? CONSOLE.top : OFFICE.desk, () => away(w) || called()));
    });
    for (const id of [...desks.keys()]) if (!sim.s.crew.some(m => m.id === id && ['sales', 'manager', 'operator'].includes(m.role))) removeWorker(id);
  }

  function update(dt) {
    haulage(dt); office();
    street.update(dt);
    goods(dt); staff(dt); hoisting(dt); mark(); // boxes roll first, so nobody sets off for one that's about to move
    for (const w of [...workers.values(), ...desks.values()]) { w.patience = w.speed < .05 && w.busy && !w.still ? (w.patience || 0) + dt : 0; w.push = w.patience > 2.5 ? 1.5 : (w.push || 0) - dt; w.update(dt); }
    carts.update(dt); // after whoever is pushing them
    docks.forEach((it, n) => {
      if (!it) return;
      if (it.t < 1) { it.t = Math.min(1, it.t + dt / it.T); arrivePath(it, it.t); if (!it.bot && it.t > .6 && it.t < .95 && Math.random() < .5) fx.wash(it.o.position.clone().add(V(1.5, 0, 0)), 2); if (it.t >= 1) { it.ready = true; sound?.('dock'); } } else it.ready = true;
      ride_(it, sim.at('dock', n).map(p => boxes.get(p.id)).filter(b => b && !b.by), dt, false);
      if (it.bot) botPose(it, it.t < 1 ? it.pace : 0, dt);
      for (const f of it.fans) f.rotation.y += dt * (it.t < 1 ? 40 : 7);
    });
    for (const it of [...docks, ...parked.values()]) if (it?.owned && it.rider && it.driver !== 'you') it.rider.visible = it.t < 1 || sim.driving; // your own drivers go home at night
    for (const it of parked.values()) {
      if (it.t < 1) { it.t = Math.min(1, it.t + dt / it.T); parkPath(it, it.t); if (!it.bot && it.t > .7 && Math.random() < .5) fx.wash(it.o.position.clone().add(V(1.5, 0, 0)), 2); }
      if (it.bot) botPose(it, it.t < 1 ? it.pace : 0, dt);
    }
    for (const it of [...leaving]) {
      if (sim.pad(it.n) && [...workers.values()].some(w => w.pos.y > 5 && Math.abs(w.pos.x - PADS[it.n - YARD].x) < .85 && w.pos.z > -2.2)) continue; // not with someone standing between its fans
      const v = departPath(it, it.t += dt); for (const f of it.fans) f.rotation.y += dt * 45; if (it.bot) botPose(it, Math.max(0, v), dt);
      if (it.t < 1 && !it.bot && Math.random() < .5) fx.wash(it.o.position, 2);
      ride_(it, it.list, dt, false);
      if (v < 0) { scene.remove(it.o); for (const b of it.list) dropBox(b.id); leaving.splice(leaving.indexOf(it), 1); }
    }
    for (const b of boxes.values()) {
      if (b.fall) tumble(b, dt);
      b.o.position.copy(b.pos); b.o.quaternion.setFromAxisAngle(yAxis, b.yaw);
      if (b.tumble) b.o.quaternion.premultiply(b.tumble); if (b.tilt && b.where !== 'floor') b.o.quaternion.premultiply(q1.copy(b.tilt));
    }
    // light: flicker, lightning
    const T = gfx.time.value, buzz = Math.sin(T * 47) * Math.sin(T * 13) > .55 || Math.sin(T * .9) > -.6 ? 1 : .15;
    if (mats.glow_flick) mats.glow_flick.color.setRGB(1.9 * buzz, .75 * buzz, .20 * buzz);
    if (sim.s.storm > 0 && Math.random() < dt * .08) { flash.value = 1; setTimeout(() => sound?.('thunder'), 500 + Math.random() * 1400); }
    flash.value = Math.max(0, flash.value - dt * (flash.value > .6 ? 2.2 : 3.4)); fx.drops.material.uniforms.uFlash.value = flash.value;
    gfx.rain.value = damp(gfx.rain.value, sim.wet, .6, dt); gfx.setHour(sim.hour);
    fx.update(dt, sim.wet, view === Infinity ? floorsOf(sim) * FLOOR_H : 99, innerHeight * gfx.scale * .5 / Math.tan(gfx.camera.fov * Math.PI / 360)); cutaway();
    shake.v = Math.max(0, shake.v - dt * .5);
  }

  return {
    look, get view() { return view; }, level, carts, boxes, workers, docks, parked, me, queue, rigs, world, shake, street, fx, on, build, update, hoist, get incoming() { return inlets.some(q => q.haul || q.queue.length); }, get gone() { return gone; }, get working() { return queue.length > 0 || !!(me.busy && me.target); }, desks,
    event(e) { on[e.type]?.(e); },
    enqueue(p, to, n) { const no = sim.claim(p, to, n, 'you'); if (!no) queue.push({ id: p.id }); return no; },
    cancel() { for (const q of queue.splice(0)) { const p = sim.find(q.id); if (p && boxes.get(p.id) !== me.target) p.job = null; } },
    STAGES,
  };
}

// Everything you can see, kept in step with the rules in sim.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Worker } from './worker.js';
import { Body, SIDES, handTurn, wristFor, rot, step } from './body.js';
import { standable } from './nav.js';
import { createFx } from './fx.js';
import { createStreet } from './street.js';
import { createHolo } from './holo.js';
import { flash } from './gfx.js';
import { SIZES, DISTRICTS, STAGES } from './sim.js';
import { SLOTS, LANE, DOCK, RIGS, BEDS, HOME, FLOOR_H, pack } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), { lerp, clamp, damp, smoothstep } = THREE.MathUtils, ease = t => t * t * (3 - 2 * t);
const COATS = [[.62, .66, .72, .86, .31, .04], [.06, .10, .18, .30, .72, .90], [.84, .32, .05, .70, .74, .80], [.05, .24, .36, .80, .84, .88], [.70, .74, .80, .06, .30, .45], [.20, .23, .30, .86, .50, .10]];

export function createStage(gfx, sim, sound) {
  const { scene, models, mats } = gfx, fx = createFx(gfx), boxes = new Map(), workers = new Map(), docks = [], leaving = [], hauls = [], upper = new THREE.Group(), lanes = [], shake = { v: 0 };
  scene.add(models.base, models.dress, models.city, upper);
  for (let i = 0; i < 4; i++) { const o = models.lane.clone(); o.position.set(LANE.x0, 0, LANE.z[i]); scene.add(o); lanes.push(o); }
  const tagMats = Object.fromEntries(DISTRICTS.map(d => [d.id, new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: .12, roughness: .4 })]));

  // ---------------------------------------------------------------- people
  function dressUp(kind, look, head) {
    const o = clone(models[kind]);
    if (kind === 'person') {
      const c = COATS[look % COATS.length], own = {};
      o.traverse(m => {
        if (m.name.startsWith('head_')) m.visible = m.name === 'head_' + head || !!m.isSkinnedMesh && m.name.startsWith('head_' + head);
        if (!m.isMesh || !/jacket|trim/.test(m.material.name)) return;
        const n = m.material.name; own[n] ||= m.material.clone(); own[n].color.setRGB(...(n.endsWith('trim') ? c.slice(3) : c.slice(0, 3))).multiplyScalar(own[n].userData.tint); m.material = own[n];
      });
    }
    scene.add(o);
    return o;
  }

  const street = createStreet(gfx, dressUp), holo = createHolo(gfx);

  // ---------------------------------------------------------------- the floor as workers see it
  const rigs = {};
  for (const k in RIGS) { const o = models[k], mast = o.children.find(c => c.name === k + '_mast') || o.getObjectByName(k + '_mast'); o.position.set(RIGS[k].x, 0, RIGS[k].z); scene.add(o); rigs[k] = { model: o, mast, home: RIGS[k], y: 1, by: null }; mast.position.y = 1; }
  const world = {
    rigs, target: null,
    solids(me, skip) {
      const out = [];
      for (const b of boxes.values()) if (b.landed && b.where === 'floor' && !b.by && b !== skip) out.push({ x: b.pos.x, z: b.pos.z, hx: b.dims[0] / 2, hz: b.dims[2] / 2, yaw: b.yaw });
      for (let i = 0; i < sim.stage.lanes; i++) out.push({ x: 2.4, z: LANE.z[i], hx: 2.2, hz: .64 });
      for (const k in rigs) if (sim.s.equip[k] && !(rigs[k].by === me)) out.push({ x: RIGS[k].x, z: RIGS[k].z + .4, hx: .28, hz: .36 });
      docks.forEach((v, n) => { if (v) out.push({ x: DOCK.x + 1.5, z: DOCK.z[n], hx: 1.5, hz: 1.0 }); });
      return out;
    },
    standable(at, box) { return standable(at, this.solids({}, box)); },
    yields: me => { // the later arrival waits rather than walking through someone
      if (me.push > 0) return false; // waited long enough
      const ax = Math.sin(Math.atan2(me.vel.x, me.vel.z)), az = Math.cos(Math.atan2(me.vel.x, me.vel.z));
      for (const w of workers.values()) { if (w === me || w.rank > me.rank) continue; const dx = w.pos.x - me.pos.x, dz = w.pos.z - me.pos.z; if (Math.hypot(dx, dz) < .85 && dx * ax + dz * az > 0) return true; }
      return false;
    },
    clear({ to, n }, b, me) { // one at a time at the back of a lane or vehicle, and only once the last box has rolled on
      for (const w of workers.values()) if (w !== me && w.placing?.to === to && w.placing.n === n) return false;
      const at = this.spot({ to, n }, b);
      return ![...boxes.values()].some(o => o !== b && o.where === to && o.n === n && !o.by && Math.abs(o.pos.x - at.x) < (o.dims[2] + b.dims[2]) / 2 && Math.abs(o.pos.z - at.z) < (o.dims[0] + b.dims[0]) / 2);
    },
    layby: me => ({ x: 5.35 + me.rank % 2 * .8, z: 2.75 - (me.rank >> 1) % 3 * .75 }), // out of everyone's way
    take(b, by) { b.by = by; b.lane = undefined; sound?.('grab', b.size); if (SIZES[b.size].need) fx.sparks(b.pos.clone().setY(b.pos.y + .3), 10, [.6, 1.8, 2.6], 1.6); },
    drop(b) { b.by = null; b.where = b.dest.to; b.n = b.dest.n; const p = sim.find(b.id); if (p?.job) sim.move(p); sound?.('drop', b.size); },
    spot({ to, n }, b) { const d = b.dims[2] / 2 + .02; if (to === 'lane') { return V(LANE.x0 + d, LANE.y, LANE.z[n] + (b.dims[0] > .6 ? 0 : sim.find(b.id).col ? .3 : -.3)); } const bed = BEDS[docks[n].kind], q = pack([...sim.at('dock', n).map(p => p.size), b.size], bed.off, bed.wide).at(-1); return V(DOCK.x + Math.min(d, Math.max(d - .075, bed.len - q.s)), bed.y, DOCK.z[n] + q.off); },
  };

  function addWorker(id, look, head, at, rank) { const w = new Worker(id, dressUp('person', look, head), world, at); w.rank = rank; workers.set(id, w); return w; }
  const me = addWorker('you', 0, 'crop', HOME, 0), queue = [];

  // ---------------------------------------------------------------- boxes
  function addBox(p, landed) {
    const o = models[`box_${p.size}${p.look % 2}`].clone();
    o.traverse(m => { if (m.isMesh && m.material.name === 'tag') m.material = tagMats[p.d]; });
    scene.add(o);
    const s = SLOTS[p.where === 'floor' ? p.n : 0], heavy = !!SIZES[p.size].need, b = { id: p.id, size: p.size, dims: SIZES[p.size].dims, o, pos: V(s.x, 0, s.z), yaw: (((p.id * 7) % 11) / 11 - .5) * (heavy ? .16 : .8), where: p.where, n: p.n, landed, by: null, fall: null };
    boxes.set(p.id, b);
    return b;
  }
  const dropBox = id => { const b = boxes.get(id); if (b) { scene.remove(b.o); boxes.delete(id); } };

  // ---------------------------------------------------------------- vehicles
  function makeVehicle(v) {
    const o = new THREE.Group(), hull = models[v.kind === 'android' ? 'sled' : v.kind].clone(); o.add(hull); scene.add(o);
    const it = { ...v, o, t: 0, boxes: [], fans: [], seed: Math.random() * 9 };
    if (v.kind === 'drone') for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const f = models.fan.clone(); f.position.set(.85 + sx * .85, 1.43, sz * 1.0); o.add(f); it.fans.push(f); }
    if (v.kind === 'bike') { // rider, seated by the same solver
      const p = dressUp('person', v.owned ? 1 + (v.driver || 0) % 5 : 3 + Math.floor(Math.random() * 3), 'helmet'), b = new Body(p);
      o.add(p); p.position.set(1.42, 0, 0); p.rotation.y = Math.PI / 2;
      b.sit = true; b.shift.set(0, .02, -.03); b.lean = .42; b.pitchPelvis = .1; b.look = rot(-.32);
      for (const [k, x] of SIDES) { b.feet[k] = { p: V(x * .235, .515, .20), yaw: x * .1, pitch: .1 }; const f = V(-x * .15, -.25, .95).normalize(), n = V(0, -.96, -.25).normalize(); b.hands[k] = { p: wristFor(V(x * .27, 1.128, .58), f, n), q: handTurn(k, f, n), curl: .62, out: .7 }; }
      b.solve();
    }
    if (v.kind === 'android') { it.bot = new Body(dressUp('android')); o.add(it.bot.root); it.bot.root.position.set(3.55, 0, 0); it.bot.root.rotation.y = Math.PI / 2; it.walk = 0; botPose(it, 0, 0); }
    return it;
  }
  function botPose(it, v, dt) {
    const b = it.bot, stride = .5 + .42 * v, g = clamp(v, 0, 1); it.walk += dt * v / stride;
    for (const [k, x] of SIDES) { const s = step(it.walk + (x > 0 ? 0 : .5), stride), sw = -x * Math.sin(it.walk * 6.283 + .6) * .12 * g; b.feet[k] = { p: V(x * .1, .085 + s.y * g, s.s * g), yaw: x * .06, pitch: s.pitch * g }; b.hands[k].p.set(x * .27, .88, .05 + sw); b.hands[k].q = handTurn(k, V(0, -1, .2 + sw).normalize(), V(-x, 0, .1).normalize()); b.hands[k].curl = .3; }
    b.drop = .03 + .02 * g; b.lean = .05 * g; b.look = rot(.05, Math.sin(gfx.time.value * .5) * .2 * (1 - g)); b.solve();
  }
  /** Over the street from the left, down beside the dock, then back in to the kerb. */
  function arrivePath(it, k) {
    const z = DOCK.z[it.n], a = smoothstep(k, 0, .52), down = ease(smoothstep(k, .46, .84)), back = ease(smoothstep(k, .80, 1)), across = ease(smoothstep(k, .25, .60));
    it.o.position.set(lerp(-34, DOCK.x + 1.5, 1 - (1 - a) ** 2) - 1.5 * back, lerp(6.6, 0, down), lerp(9.5, z, across));
    it.o.rotation.set((1 - across) * across * -1.3, across * (1 - across) * 1.5, (1 - a) * -.12 + (down * (1 - down)) * .18);
  }
  function departPath(it, t) {
    const z = DOCK.z[it.n], o = it.o;
    if (it.bot) { const v = Math.min(1.9, t * 1.2), x = t < 1.58 ? .6 * t * t : 1.5 + 1.9 * (t - 1.58); o.position.set(DOCK.x + x, 0, z); return t < 9 ? v : -1; }
    const x = 1.6 * t * t + (t > 2 ? 3 * (t - 2) ** 2 : 0), a = ease(smoothstep(x, 3.5, 17)); o.position.set(DOCK.x + x, .5 * smoothstep(t, .1, .8) + 2.4 * ease(smoothstep(x, .8, 6)) + 4 * ease(smoothstep(x, 7, 40)), lerp(z, 10, a)); o.rotation.set(a * (1 - a) * 1.1, -a * (1 - a) * 2.6, smoothstep(t, .1, 1.2) * -.06 + .07 * smoothstep(x, 7, 20)); return x < 75 ? 1 : -1;
  }
  const local = V();
  function carry(it, list, dt, snap) { // boxes ride with the vehicle, sliding to their place in the bed
    const bed = BEDS[it.kind];
    pack(list.map(b => b.size), bed.off, bed.wide).forEach((q, i) => {
      const b = list[i], goal = { x: Math.max(b.dims[2] / 2 - .055, bed.len - q.s), z: q.off };
      b.bed ||= { x: snap ? 0 : b.pos.x - DOCK.x, z: b.pos.z - DOCK.z[it.n] };
      const blocked = list.some((c, j) => j < i && c.bed && Math.abs(c.bed.z - b.bed.z) < (c.dims[0] + b.dims[0]) / 2 && c.bed.x > b.bed.x && c.bed.x - b.bed.x < (c.dims[2] + b.dims[2]) / 2 + .03);
      if (snap || b.fresh) { Object.assign(b.bed, goal); b.fresh = false; } else { if (!blocked) b.bed.x += clamp(goal.x - b.bed.x, -1.7 * dt, 1.7 * dt); b.bed.z += clamp(goal.z - b.bed.z, -.5 * dt, .5 * dt); }
      it.o.updateMatrixWorld(); local.set(b.bed.x, bed.y, b.bed.z).applyMatrix4(it.o.matrixWorld); b.pos.copy(local); b.tilt = it.o.quaternion; b.yaw = Math.PI / 2;
    });
  }

  // ---------------------------------------------------------------- incoming loads
  const hauler = models.hauler, bed = hauler.getObjectByName('hauler_bed'); hauler.scale.setScalar(.84); hauler.rotation.y = Math.PI; hauler.visible = false; scene.add(hauler);
  let haul = null;
  function haulage(dt) {
    if (!haul) { if (!hauls.length) return; haul = { ids: hauls.shift(), t: 0, sent: 0 }; hauler.visible = true; for (const id of haul.ids) if (sim.find(id)) addBox(sim.find(id), false).o.visible = false; sound?.('haul'); }
    const t = haul.t += dt, n = haul.ids.length, tip = 2.1, end = tip + .5 + n * .17 + .7, down = ease(smoothstep(t, 0, 1.7)), up = ease(smoothstep(t, end, end + 1.8));
    hauler.position.set(-7.72, lerp(13, 0, down) + 15 * up, -.3); hauler.rotation.z = Math.sin(t * 3) * .008 * (1 - down);
    bed.rotation.z = .62 * ease(smoothstep(t, 1.6, tip + .3)) * (1 - ease(smoothstep(t, end - .4, end + .5)));
    if (t < 1.8 && Math.random() < .5) fx.wash(V(-9.6, 0, -.3), 2);
    while (haul.sent < n && t > tip + haul.sent * .17) {
      const b = boxes.get(haul.ids[haul.sent++]); if (!b) continue;
      const s = SLOTS[b.n]; b.o.visible = true; b.fall = { t: 0, T: .62 + Math.hypot(s.x + 7.6, s.z + .3) * .07, x: s.x, z: s.z, axis: V(Math.random() - .5, Math.random() * .4, Math.random() - .5).normalize(), z0: -.3 + (Math.random() - .5) * 1.1 };
    }
    if (t > end + 1.9) { hauler.visible = false; haul = null; }
  }
  function tumble(b, dt) {
    const f = b.fall, h = b.dims[1]; f.t += dt; const k = Math.min(1, f.t / f.T), hop = clamp((f.t - f.T) / .30, 0, 1), hop2 = clamp((f.t - f.T - .30) / .16, 0, 1);
    b.pos.set(lerp(-8.0, f.x, k * .93 + hop * .07), k < 1 ? lerp(1.15, 0, k * k) + .9 * Math.sin(k * Math.PI) * (1 - k * .5) : .13 * 4 * hop * (1 - hop) + .03 * 4 * hop2 * (1 - hop2), lerp(f.z0, f.z, k * .93 + hop * .07));
    const spin = (1 - k) * 4.4 + .16 * Math.sin(hop * Math.PI) * (1 - hop); b.tumble = new THREE.Quaternion().setFromAxisAngle(f.axis, spin);
    if (k >= 1 && !f.hit) { f.hit = true; fx.dust(b.pos, SIZES[b.size].need ? 12 : 5, h * 1.6); shake.v = Math.max(shake.v, SIZES[b.size].kg[1] / 900 + .02); sound?.('thud', b.size); }
    if (hop2 >= 1) { b.fall = null; b.tumble = null; b.landed = true; b.pos.set(f.x, 0, f.z); }
  }

  // ---------------------------------------------------------------- building
  function build() {
    upper.clear();
    const n = sim.s.stage;
    lanes.forEach((o, i) => { o.visible = i < sim.stage.lanes; });
    for (let f = 1; f <= n; f++) {
      const l = models.level.clone(); l.position.y = f * FLOOR_H; upper.add(l);
      for (let i = 0; i < 3; i++) { const r = models['room_' + (sim.s.rooms[(f - 1) * 3 + i] || 'empty')].clone(); r.position.set((i - 1) * 4.72, f * FLOOR_H, 1.6); upper.add(r); }
    }
    const r = models.roof.clone(); r.position.y = (n + 1) * FLOOR_H; upper.add(r);
    for (const k in rigs) rigs[k].model.visible = !!sim.s.equip[k];
  }
  build();
  // pick up where a saved game left off
  for (const p of sim.s.packages) if (p.where !== 'trip') { p.job = null; const b = addBox(p, true); if (p.where !== 'floor') b.fresh = true; }
  sim.s.docks.forEach((v, n) => { if (v) { docks[n] = makeVehicle({ ...v, n }); docks[n].t = v.state === 'ready' ? 1 : 0; arrivePath(docks[n], docks[n].t); } });

  // ---------------------------------------------------------------- each frame
  const q1 = new THREE.Quaternion(), yAxis = V(0, 1, 0), on = {
    dump: e => hauls.push(e.ids),
    arrive: e => { docks[e.n] = makeVehicle({ ...sim.s.docks[e.n], n: e.n }); arrivePath(docks[e.n], 0); sound?.('arrive', e.kind); },
    leave: e => { const it = docks[e.n]; docks[e.n] = null; if (it) leaving.push(Object.assign(it, { t: 0, list: [] })); },
    depart: e => { const it = docks[e.n]; docks[e.n] = null; if (!it) return; it.list = [...boxes.values()].filter(b => b.where === 'dock' && b.n === e.n); it.list.sort((a, b) => (sim.find(a.id)?.seq || 0) - (sim.find(b.id)?.seq || 0)); for (const b of it.list) b.where = 'trip'; it.t = 0; leaving.push(it); sound?.('depart', it.kind); },
    stage: () => { build(); fx.sparks(V(0, FLOOR_H * (sim.s.stage + .4), 1.8), 60, [2.4, 1.4, .5], 4); sound?.('stage'); }, room: () => { build(); sound?.('build'); }, equip: () => { build(); sound?.('build'); },
    contract: e => { if (e.clean) fx.sparks(me.pos.clone().setY(me.pos.y + 2.1), 22, [2.4, 1.7, .5], 2.2); },
    cheer: () => { for (const [x, rgb] of [[-1.6, [2.4, 1.3, .3]], [-.5, [2.4, 1.9, .6]], [.5, [.4, 2, 1.7]], [1.6, [.6, 1.6, 2.6]]]) fx.sparks(me.pos.clone().add(V(x, 1.3, .3)), 40, rgb, 4.2); },
    placed: () => {}, quit: e => removeWorker(e.id), fired: e => removeWorker(e.id),
  };
  function removeWorker(id) { const w = workers.get(id); if (!w) return; if (w.rig) { w.rig.by = null; w.rig.load = false; w.rig.model.position.set(w.rig.home.x, 0, w.rig.home.z); w.rig.model.rotation.y = 0; } if (w.box) { const b = w.box, p = sim.find(b.id); b.by = null; if (p) { const free = sim.freeSlots(); p.where = 'floor'; p.n = free[0] ?? 0; b.where = 'floor'; b.n = p.n; b.landed = true; b.pos.set(SLOTS[p.n].x, 0, SLOTS[p.n].z); } } scene.remove(w.model); workers.delete(id); }

  const handy = p => { const b = boxes.get(p.id); return !!b?.landed && (p.where !== 'lane' || b.settled); };
  function begin(w, p) { const b = boxes.get(p.id); b.dest = { ...p.job }; w.target = b; w.start(w.carry(b, b.dest)); }
  function staff() {
    me.walkRate = 1.22 + .1 * sim.up('boots'); me.handRate = 1.7 * (1 + .12 * sim.up('grip'));
    if (!me.busy) {
      me.target = null;
      while (queue.length && !sim.find(queue[0].id)?.job) queue.shift();
      const p = queue.length && sim.find(queue[0].id);
      if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { queue.shift(); begin(me, p); }
      else if (!queue.length && me.rig) me.start(me.park());
      else if (!queue.length && Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) > 1.2 && (me.rest = (me.rest || 0) + 1) > 240) { me.rest = 0; me.start((function* () { yield* me.walk(HOME); yield* me.turn(.3); })()); }
    } else me.rest = 0;
    let i = 0;
    for (const m of sim.s.crew) {
      if (m.role !== 'handler') continue;
      let w = workers.get(m.id); if (!w) w = addWorker(m.id, 1 + m.look, ['hood', 'cap', 'helmet'][m.look % 3], { x: 5.9, z: 1.4 + i * .5, yaw: -1.2 }, 1 + i);
      i++; w.walkRate = .95 + .04 * m.skill; w.handRate = 1.3 + .05 * m.skill;
      if (!w.busy) { w.target = null; const p = sim.chore(m.id); if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { w.rest = 0; begin(w, p); } else { if (p) sim.release(p); if (w.rig) w.start(w.park()); else if ((w.rest = (w.rest || 0) + 1) > 60) { const q = world.layby(w); w.rest = 0; if (Math.hypot(w.pos.x - q.x, w.pos.z - q.z) > .3) w.start((function* () { yield* w.walk(q); yield* w.turn(-1.2); })()); } } if (p) sim.learn(m.id, .012); }
    }
  }

  function update(dt) {
    haulage(dt);
    street.update(dt); holo.update(dt);
    staff();
    for (const w of workers.values()) { w.patience = w.speed < .05 && w.busy ? (w.patience || 0) + dt : 0; w.push = w.patience > 2.5 ? 1.5 : (w.push || 0) - dt; w.update(dt); }
    // lanes: rollers carry each box towards the front, never through the one ahead
    for (let n = 0; n < sim.stage.lanes; n++) {
      const list = sim.at('lane', n).map(p => boxes.get(p.id)).filter(b => b && !b.by), done = [...boxes.values()].filter(b => b.by && b.pos.y < LANE.y + .5 && b.pos.x > LANE.x0 && b.pos.x < LANE.x1 + .3 && Math.abs(b.pos.z - LANE.z[n]) < .4); // one being lifted still blocks the way
      pack(list.map(b => b.size), .3, 1.2, list.map(b => sim.find(b.id).col)).forEach((q, i) => {
        const b = list[i], x = LANE.x1 - q.s, z = LANE.z[n] + q.off; b.lane = n; b.yaw = Math.PI / 2;
        if (b.fresh) { b.pos.set(x, LANE.y, z); b.fresh = false; }
        const wall = Math.min(x, ...done.filter(c => Math.abs(c.pos.z - b.pos.z) < (c.dims[0] + b.dims[0]) / 2).map(c => c.pos.x - (c.dims[2] + b.dims[2]) / 2 - .02));
        b.pos.x += clamp(Math.max(b.pos.x, wall) - b.pos.x, 0, 1.5 * dt);
        const side = clamp(z - b.pos.z, -.35 * dt, .35 * dt); if (!done.some(c => Math.abs(c.pos.x - b.pos.x) < (c.dims[2] + b.dims[2]) / 2 && Math.abs(c.pos.z - b.pos.z - side) < (c.dims[0] + b.dims[0]) / 2 + .01)) b.pos.z += side;
        b.pos.y = LANE.y; b.settled = b.pos.x > x - .015; done.push(b);
      });
    }
    docks.forEach((it, n) => {
      if (!it) return;
      if (it.t < 1) { it.t = Math.min(1, it.t + dt / 4.5); arrivePath(it, it.t); if (it.t > .6 && it.t < .95 && Math.random() < .5) fx.wash(it.o.position.clone().add(V(1.5, 0, 0)), 2); if (it.t >= 1) { it.ready = true; sound?.('dock'); } } else { it.ready = true; it.o.position.y = Math.sin(gfx.time.value * 1.7 + it.seed) * .0; }
      carry(it, sim.at('dock', n).map(p => boxes.get(p.id)).filter(b => b && !b.by), dt, false);
      if (it.bot) botPose(it, 0, dt);
      for (const f of it.fans) f.rotation.y += dt * (it.t < 1 ? 40 : 7);
    });
    for (const it of [...leaving]) {
      const v = departPath(it, it.t += dt); for (const f of it.fans) f.rotation.y += dt * 45; if (it.bot) botPose(it, Math.max(0, v), dt);
      if (it.t < 1 && !it.bot && Math.random() < .5) fx.wash(it.o.position, 2);
      carry(it, it.list, dt, false);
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
    if (sim.s.storm > 0 && Math.random() < dt * .16) { flash.value = 1; setTimeout(() => sound?.('thunder'), 500 + Math.random() * 1400); }
    flash.value = Math.max(0, flash.value - dt * (flash.value > .6 ? 2.2 : 3.4)); fx.drops.material.uniforms.uFlash.value = flash.value;
    gfx.rain.value = damp(gfx.rain.value, sim.s.storm > 0 ? 1 : 0, .6, dt);
    fx.update(dt, sim.s.storm > 0, (sim.s.stage + 1) * FLOOR_H, innerHeight * gfx.scale * 1.75);
    shake.v = Math.max(0, shake.v - dt * .5);
  }

  return {
    boxes, workers, docks, me, queue, rigs, world, shake, street, fx, on, build, update, hauler, hauls, get haul() { return haul; },
    event(e) { on[e.type]?.(e); },
    enqueue(p, to, n) { const no = sim.claim(p, to, n, 'you'); if (!no) queue.push({ id: p.id }); return no; },
    cancel() { for (const q of queue.splice(0)) { const p = sim.find(q.id); if (p && boxes.get(p.id) !== me.target) p.job = null; } },
    STAGES,
  };
}

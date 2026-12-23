// Everything you can see, kept in step with the rules in sim.js.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Worker } from './worker.js';
import { Body, SIDES, handTurn, wristFor, rot, gait, step, hips, armSwing } from './body.js';
import { standable } from './nav.js';
import { createFx } from './fx.js';
import { createStreet } from './street.js';
import { createHolo } from './holo.js';
import { flash } from './gfx.js';
import { SIZES, DISTRICTS, STAGES, IN, level } from './sim.js';
import { SLOTS, LANE, DOCK, PADS, DECK, berth, RIGS, BEDS, WALLS, SHELF, HULLS, HOME, FLOOR_H, UNITS, floorsOf, roomAt, LIFT, OFFICE, CONSOLE, pack, RACK_AT, HALL, HATCH, cellAt, flight, laneSpot } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), { lerp, clamp, damp, smoothstep } = THREE.MathUtils, ease = t => t * t * (3 - 2 * t);
const COATS = [[.035, .035, .045, .95, .58, .08], [.06, .10, .18, .30, .72, .90], [.84, .32, .05, .70, .74, .80], [.05, .24, .36, .80, .84, .88], [.70, .74, .80, .06, .30, .45], [.20, .23, .30, .86, .50, .10]];

export function createStage(gfx, sim, sound) {
  const { scene, models, mats } = gfx, fx = createFx(gfx), boxes = new Map(), workers = new Map(), docks = [], leaving = [], hauls = [], upper = new THREE.Group(), lanes = [], shake = { v: 0 };
  scene.add(models.base, models.dress, models.city, upper);
  for (let i = 0; i < 4; i++) { const o = models.lane.clone(); o.position.set(LANE.x0, 0, LANE.z[i]); scene.add(o); lanes.push(o); }
  const port = models.port; port.position.set(HATCH.x, 0, HATCH.z); scene.add(port);
  const laneIds = () => [...Array(sim.stage.lanes).keys(), ...(sim.stage.store ? [IN] : [])]; // the last one feeds the racks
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

  const street = createStreet(gfx, dressUp);
  createHolo(gfx);

  // ---------------------------------------------------------------- the floor as workers see it
  const rigs = {};
  for (const k in RIGS) { const o = models[k], mast = o.children.find(c => c.name === k + '_mast') || o.getObjectByName(k + '_mast'); o.position.set(RIGS[k].x, 0, RIGS[k].z); scene.add(o); rigs[k] = { model: o, mast, home: RIGS[k], y: 1, by: null }; mast.position.y = 1; }
  const world = {
    rigs, target: null,
    solids(me, skip) {
      const out = me.rig ? [...WALLS, SHELF] : [...WALLS];
      for (const b of boxes.values()) if (b.landed && b.where === 'floor' && !b.by && b !== skip) out.push({ x: b.pos.x, z: b.pos.z, hx: b.dims[0] / 2, hz: b.dims[2] / 2, yaw: b.yaw, top: b.dims[1] });
      for (const i of laneIds()) out.push({ x: 2.4, z: LANE.z[i], hx: 2.2, hz: .64, top: 1.4 });
      for (const k in rigs) if (sim.s.equip[k] && (!rigs[k].by || rigs[k].by !== me && !rigs[k].by.rig)) out.push({ x: RIGS[k].x, z: RIGS[k].z + .4, hx: .28, hz: .36, top: 1.21 }, { x: RIGS[k].x, z: RIGS[k].z + .5, hx: .36, hz: .13, top: 2 });
      for (const w of workers.values()) if (w !== me && !w.busy && w.model.visible && w.pos.y < .1 && w.pos.x < 20) out.push({ x: w.pos.x, z: w.pos.z, hx: .16, hz: .16, top: 1.8 }); // people with nothing to do
      docks.forEach((v, n) => { if (!v || sim.pad(n)) return; out.push({ x: DOCK.x + 1.5, z: DOCK.z[n], hx: 1.5, hz: 1.0, top: 0 }); const [a, l, w, top] = HULLS[v.kind]; if (me.rig) out.push({ x: DOCK.x + a + l / 2, z: DOCK.z[n], hx: l / 2, hz: w, top }); });
      return out;
    },
    standable(at, box) { return standable(at, this.solids({}, box)); },
    yields: me => { // the later arrival waits rather than walking through someone
      if (me.push > 0) return false; // waited long enough
      const ax = Math.sin(Math.atan2(me.vel.x, me.vel.z)), az = Math.cos(Math.atan2(me.vel.x, me.vel.z));
      for (const w of workers.values()) { if (w === me || w.rank > me.rank || Math.abs(w.pos.y - me.pos.y) > .5) continue; const dx = w.pos.x - me.pos.x, dz = w.pos.z - me.pos.z, big = w.rig || me.rig; if (Math.hypot(dx, dz) < (big ? 1.7 : .85) && dx * ax + dz * az > 0 && Math.abs(dx * az - dz * ax) < (big ? .85 : .56)) return true; } // a lifter needs more room
      return false;
    },
    clear({ to, n }, b, me) { // two can work side by side when each keeps to one half, and only once the last box has rolled on
      const bed = to === 'dock' ? BEDS[docks[n].kind] : { wide: 1.2, off: .3 }, half = q => q.dims[0] * 2 + .05 <= bed.wide, col = q => sim.find(q.id)?.job?.col;
      for (const w of workers.values()) if (w !== me && w.placing?.to === to && w.placing.n === n && !(bed.off >= .29 && w.target && half(b) && half(w.target) && !w.rig && !me.rig && col(b) !== col(w.target))) return false;
      if (to === 'lane' && craft.low === n) return false; // the shuttle is reaching down there
      const at = this.spot({ to, n }, b);
      return ![...boxes.values()].some(o => o !== b && o.where === to && o.n === n && !o.by && Math.abs(o.pos.x - at.x) < (o.dims[2] + b.dims[2]) / 2 && Math.abs(o.pos.z - at.z) < (o.dims[0] + b.dims[0]) / 2 && o.pos.y < at.y + b.dims[1] + .05); // one on the upper deck is out of the way
    },
    layby: me => ({ x: me.rank < 5 ? 3.7 + me.rank * .6 : -.6 * (me.rank - 4), z: 3.25 }), // along the front, clear of the lifters' way to the docks
    take(b, by) { b.by = by; b.lane = undefined; sound?.('grab', b.size); if (SIZES[b.size].need) fx.sparks(b.pos.clone().setY(b.pos.y + .3), 10, [.6, 1.8, 2.6], 1.6); },
    drop(b) { b.by = null; b.where = b.dest.to; b.n = b.dest.n; const p = sim.find(b.id); if (p?.job) sim.move(p); b.col = p?.col; sound?.('drop', b.size); },
    spot({ to, n }, b) { const d = b.dims[2] / 2 + .02; if (to === 'lane') { return V(LANE.x0 + d, LANE.y, LANE.z[n] + (b.dims[0] > .6 ? 0 : sim.find(b.id).job.col ? .3 : -.3)); } const bed = BEDS[docks[n].kind], on = sim.at('dock', n), q = pack([...on.map(p => p.size), b.size], bed.off, bed.wide, [...on.map(p => p.col), sim.find(b.id).job.col], bed.top).at(-1); const o = berth(sim, n); return V(o.x + Math.min(d, Math.max(d - .075, bed.len - q.s)), o.y + bed.y, o.z + q.off); },
    aloft: d => d.to === 'dock' && sim.pad(d.n), rise, descend,
  };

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
  function addBox(p, landed) {
    const o = models[`box_${p.size}${p.look % 2}`].clone();
    o.traverse(m => { if (m.isMesh && m.material.name === 'tag') m.material = tagMats[p.d]; });
    scene.add(o);
    const s = SLOTS[p.where === 'floor' ? p.n : 0], heavy = !!SIZES[p.size].need, b = { id: p.id, size: p.size, dims: SIZES[p.size].dims, o, pos: V(s.x, 0, s.z), yaw: (((p.id * 7) % 11) / 11 - .5) * (heavy ? .16 : .8), where: p.where, n: p.n, col: p.col, landed, by: null, fall: null };
    boxes.set(p.id, b);
    return b;
  }
  const dropBox = id => { const b = boxes.get(id); if (b) { b.o.removeFromParent(); boxes.delete(id); } };

  // ---------------------------------------------------------------- vehicles
  // the van's upper deck: two rails of light its boxes float between
  const rails = new THREE.Group(), railGeo = new THREE.BoxGeometry(3.3, .03, .025), railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 1.5, 1.9) }); for (const s of [-1, 1]) { const r = new THREE.Mesh(railGeo, railMat); r.position.set(1.75, BEDS.van.y + BEDS.van.up - .03, s * .895); rails.add(r); }
  function makeVehicle(v) {
    const o = new THREE.Group(), hull = models[v.kind === 'android' ? 'sled' : v.kind].clone(); o.add(hull); scene.add(o);
    const it = { ...v, o, t: 0, boxes: [], fans: [], seed: Math.random() * 9 };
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
  /** Over the street from the left, down beside the dock, then back in to the kerb. */
  function arrivePath(it, k) {
    const { x, y, z } = berth(sim, it.n), past = y ? 0 : 1.5, // drones set down where they stop
      a = smoothstep(k, 0, .52), down = ease(smoothstep(k, .46, .84)), back = ease(smoothstep(k, .80, 1)), across = ease(smoothstep(k, .25, .60));
    it.o.position.set(lerp(-34, x + past, 1 - (1 - a) ** 2) - past * back, y + lerp(6.6, 0, down), lerp(9.5, z, across));
    it.o.rotation.set((1 - across) * across * -1.3, across * (1 - across) * 1.5, (1 - a) * -.12 + (down * (1 - down)) * .18);
  }
  function departPath(it, t) {
    const { x: x0, y: y0, z } = berth(sim, it.n), o = it.o;
    if (y0) { const f = Math.max(0, t - 1.1), x = 1.8 * f * f, a = ease(smoothstep(x, 3.5, 22)); o.position.set(x0 + x, y0 + 3.4 * ease(smoothstep(t, 0, 1.9)) + 3 * ease(smoothstep(x, 4, 40)), lerp(z, 9, a)); o.rotation.set(a * (1 - a) * 1.1, -a * (1 - a) * 2, -.16 * smoothstep(f, 0, .6)); return x < 75 ? 1 : -1; } // drones go straight up before they go anywhere
    if (it.bot) { const v = Math.min(1.9, t * 1.2), x = t < 1.58 ? .6 * t * t : 1.5 + 1.9 * (t - 1.58); o.position.set(DOCK.x + x, 0, z); return t < 9 ? v : -1; }
    const x = 1.6 * t * t + (t > 2 ? 3 * (t - 2) ** 2 : 0), a = ease(smoothstep(x, 3.5, 17)); o.position.set(DOCK.x + x, .5 * smoothstep(t, .1, .8) + 2.4 * ease(smoothstep(x, .8, 6)) + 4 * ease(smoothstep(x, 7, 40)), lerp(z, 10, a)); o.rotation.set(a * (1 - a) * 1.1, -a * (1 - a) * 2.6, smoothstep(t, .1, 1.2) * -.06 + .07 * smoothstep(x, 7, 20)); return x < 75 ? 1 : -1;
  }
  const local = V();
  function carry(it, list, dt, snap) { // boxes ride with the vehicle, sliding to their place in the bed
    const bed = BEDS[it.kind];
    pack(list.map(b => b.size), bed.off, bed.wide, list.map(b => b.col), bed.top).forEach((q, i) => {
      const b = list[i], goal = { x: Math.max(b.dims[2] / 2 - .055, bed.len - q.s), z: q.off, y: q.up ? bed.up : 0 };
      b.bed ||= { x: snap ? 0 : b.pos.x - berth(sim, it.n).x, z: b.pos.z - berth(sim, it.n).z, y: 0 };
      const blocked = list.some((c, j) => j < i && c.bed && Math.abs(c.bed.y - b.bed.y) < .9 && Math.abs(c.bed.z - b.bed.z) < (c.dims[0] + b.dims[0]) / 2 && c.bed.x > b.bed.x && c.bed.x - b.bed.x < (c.dims[2] + b.dims[2]) / 2 + .03);
      if (snap || b.fresh) { Object.assign(b.bed, goal); b.fresh = false; } else { b.bed.y += clamp(goal.y - b.bed.y, -1.1 * dt, 1.1 * dt); if (!blocked && b.bed.y === goal.y) b.bed.x += clamp(goal.x - b.bed.x, -1.7 * dt, 1.7 * dt); b.bed.z += clamp(goal.z - b.bed.z, -.5 * dt, .5 * dt); }
      it.o.updateMatrixWorld(); local.set(b.bed.x, bed.y + b.bed.y, b.bed.z).applyMatrix4(it.o.matrixWorld); b.pos.copy(local); b.tilt = it.o.quaternion; b.yaw = Math.PI / 2;
    });
  }

  // ---------------------------------------------------------------- incoming loads
  const hauler = models.hauler, bed = hauler.getObjectByName('hauler_bed'); hauler.scale.setScalar(.84); hauler.rotation.y = Math.PI; hauler.visible = false; scene.add(hauler);
  let haul = null;
  function haulage(dt) {
    if (!haul) { if (!hauls.length) return; haul = { ids: hauls.shift(), t: 0, sent: 0 }; hauler.visible = true; for (const id of haul.ids) if (sim.find(id)) addBox(sim.find(id), false).hidden = true; sound?.('haul'); }
    const t = haul.t += dt, n = haul.ids.length, tip = 2.1, end = tip + .5 + n * .17 + .7, down = ease(smoothstep(t, 0, 1.7)), up = ease(smoothstep(t, end, end + 1.8));
    hauler.position.set(-7.72, lerp(13, 0, down) + 15 * up, -.3); hauler.rotation.z = Math.sin(t * 3) * .008 * (1 - down);
    bed.rotation.z = .62 * ease(smoothstep(t, 1.6, tip + .3)) * (1 - ease(smoothstep(t, end - .4, end + .5)));
    if (t < 1.8 && Math.random() < .5) fx.wash(V(-9.6, 0, -.3), 2);
    while (haul.sent < n && t > tip + haul.sent * .17) {
      const b = boxes.get(haul.ids[haul.sent++]); if (!b) continue;
      const s = SLOTS[b.n]; b.hidden = false; b.fall = { t: 0, T: .62 + Math.hypot(s.x + 7.6, s.z + .3) * .07, x: s.x, z: s.z, axis: V(Math.random() - .5, Math.random() * .4, Math.random() - .5).normalize(), z0: -.3 + (Math.random() - .5) * 1.1 };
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

  // ---------------------------------------------------------------- the lift in the back wall: garage, the office floor, and the roof once there are drone pads
  const tower = new THREE.Group(), shell = new THREE.Group(), cabin = models.cabin, stops = [0, UNITS * FLOOR_H + .06, floorsOf(2) * FLOOR_H + DECK], gates = stops.map(y => { const g = models.gate.clone(); g.position.set(LIFT.x, y + 2.14, LIFT.gate); tower.add(g); return g; }), hoist = { y: 0, v: 0, to: 0, by: null, open: [0, 0, 0], want: -1 };
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd8f0, transparent: true, opacity: .13, roughness: .06, metalness: .3, depthWrite: false, envMapIntensity: 1.6 });
  tower.add(shell, cabin); models.deck.position.y = floorsOf(2) * FLOOR_H; tower.add(models.deck); scene.add(tower);
  function raiseTower(n) {
    const pads = !!sim.stage.pads, add = (o, f) => { o.userData.shown = l => l >= f; shell.add(o); }, put = (o, f) => { o.position.y = f * FLOOR_H; add(o, f); }, pane = (w, h, d, x, y, z, f) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass); o.position.set(x, f * FLOOR_H + y + h / 2, z); add(o, f); };
    shell.clear(); models.deck.userData.shown = gates[2].userData.shown = l => pads && l >= n; gates[1].userData.shown = l => n > UNITS && l >= UNITS;
    for (let f = 0; f < n; f++) { put(models.shaft.clone(), f); pane(1.18, .86, .014, LIFT.x, 2.48, LIFT.gate, f); for (const s of [-1, 1]) pane(.014, 3.7, .24, LIFT.x + s * .64, 0, -4.56, f); }
    for (let f = 1; f < n; f++) if (f !== UNITS) { const g = models.gate.clone(); g.position.set(LIFT.x, f * FLOOR_H + 2.2, LIFT.gate); add(g, f); } // nobody gets out at these
    put((pads ? models.shaft_top : models.shaft_cap).clone(), n);
  }
  const free = () => { hoist.by = null; hoist.want = -1; };
  function hoisting(dt) { // moves first, so whoever is inside can follow it exactly
    const h = hoist, goal = stops[h.to], d = goal - h.y; stops.forEach((y, i) => { h.open[i] = damp(h.open[i], h.want === i && h.y === y ? 1 : 0, 7, dt); gates[i].scale.y = 1 - .88 * h.open[i]; });
    if (Math.abs(d) < .004) { h.y = goal; h.v = 0; } else if (Math.max(...h.open) < .06) { h.v = Math.min(h.v + 4.2 * dt, 5.2, Math.sqrt(8.4 * Math.abs(d)) + .03); h.y += Math.sign(d) * Math.min(Math.abs(d), h.v * dt); }
    cabin.position.set(LIFT.x, h.y + .012, LIFT.z);
  }
  /** Bring the cabin to a stop and open its gate, with w standing in it if given. */
  function* shift(w, to) { hoist.want = -1; hoist.to = to; if (w) sound?.('lift'); while (hoist.y !== stops[to]) { yield; w?.raiseTo(hoist.y); } hoist.want = to; while (hoist.open[to] < .92) yield; }
  const lifters = () => [...workers.values()].some(w => w.rig && w.pos.x > 4.6 && w.pos.z < -2.3); // they need the floor in front of the lift to line up
  /** From just outside a gate into the cabin, facing out. With a box you back in, so it comes out first. */
  function* board(w) { if (w.box) { yield* w.turn(0); yield* gateOpen(); yield* w.follow([{ x: LIFT.x, z: LIFT.stand }], 0, 1.5); } else { yield* gateOpen(); yield* w.follow([{ x: LIFT.x, z: LIFT.stand + .15 }], null, 1.7); yield* w.turn(0); } }
  function* gateOpen() { while (hoist.want < 0 || hoist.open[hoist.want] < .92) yield; }
  function* claim(w, at) { while (hoist.by || at === 0 && lifters()) yield; hoist.by = w; hoist.to = at; hoist.want = at; } // it's called while you walk over
  /** Garage to another floor, and back. You let go of the lift as soon as you're out of it. */
  function* ascend(w, to) {
    yield* w.walk(LIFT.wait); yield* claim(w, 0); yield* w.walk({ x: LIFT.x, z: LIFT.out }); yield* board(w); yield* shift(w, to); yield* w.follow([{ x: LIFT.x, z: LIFT.out }], 0, 1.8); free();
  }
  function* down(w, from) {
    yield* claim(w, from); yield* w.follow([{ x: LIFT.x, z: LIFT.out }]); yield* board(w); yield* shift(w, 0);
    for (let t = 0; t < 8 && lifters();) t += yield;
    yield* w.follow([{ x: LIFT.x, z: LIFT.out }], 0, 1.8); free();
  }
  const beside = n => PADS[n - sim.stage.docks].x - 1, BACK = -2.75; // along the back of the deck, clear of the fans
  function* rise(w, n) { yield* ascend(w, 2); yield* w.follow([{ x: LIFT.x, z: BACK }, { x: beside(n), z: BACK }, { x: beside(n), z: PADS[n - sim.stage.docks].z }]); }
  function* descend(w, n) { yield* w.straight({ x: beside(n), z: w.pos.z }, Math.PI / 2); yield* w.follow([{ x: beside(n), z: BACK }, { x: LIFT.x, z: BACK }]); yield* down(w, 2); }

  // ---------------------------------------------------------------- building. Whatever is above the floor being looked at is left out, so you see straight into it
  let view = 0; // the floor being looked at, floorsOf(stage) for the roof, or Infinity for the whole building
  function build() {
    upper.clear();
    const n = floorsOf(sim.s.stage), put = (name, f, shown, x = 0, y = 0, z = 0) => { const o = models[name].clone(); o.position.set(x, f * FLOOR_H + y, z); o.userData.shown = shown; upper.add(o); };
    lanes.forEach((o, i) => { o.visible = laneIds().includes(i); }); port.visible = !!sim.stage.store;
    for (let f = 0; f < n; f++) {
      const here = l => l >= f; if (f < n - 1) put('lid', f, l => l > f);
      if (f === 1) { put('hall', f, here); sim.s.racks.forEach((on, i) => { if (on) put('rack_' + i, f, here, RACK_AT[i].x, HALL - FLOOR_H, RACK_AT[i].z); }); }
      if (f < UNITS) continue;
      put('level', f, here);
      for (let i = 0; i < 3; i++) { const { x } = roomAt(i); put('room_' + (sim.s.rooms[(f - UNITS) * 3 + i] || 'empty'), f, here, x, 0, 1.6); if (i < 2) put('room_riser', f, here, x, 0, 1.6); }
    }
    put('sign', 0, l => l > 0, 0, -.65); put('roof', n, l => l >= n);
    raiseTower(n);
    for (const k in rigs) rigs[k].model.visible = !!sim.s.equip[k];
    look(view);
  }
  function look(f) { view = f; for (const g of [upper, shell, tower]) for (const o of g.children) if (o.userData.shown) o.visible = o.userData.shown(f); }
  /** People, boxes and drones on the floors that are left out. */
  function cutaway() {
    const y = view >= floorsOf(sim.s.stage) ? Infinity : (view + 1) * FLOOR_H - .3, under = o => o.y < y;
    for (const w of [...workers.values(), ...desks.values()]) w.model.visible = under(w.pos) && !(w === me && gone);
    badge.visible = ring.visible = me.model.visible && (view === Infinity || me.pos.y > view * FLOOR_H - .5); cabin.visible = hoist.y < y;
    for (const b of boxes.values()) b.o.visible = !b.hidden && under(b.pos);
    docks.forEach((it, n) => { if (it && sim.pad(n)) it.o.visible = y === Infinity; }); for (const it of leaving) if (sim.pad(it.n)) it.o.visible = y === Infinity;
    craft.o.visible = !!sim.stage.store && under(craft.held ? craft.box.pos : craft.o.position);
  }

  // ---------------------------------------------------------------- the shuttle that serves the racks. It lifts from above, so nothing it carries touches a shelf
  const craft = { o: new THREE.Group(), pads: [], job: null, box: null, low: null, from: null, wait: 0, home: 1 }, REST = V(HATCH.x, HALL + 2.3, HATCH.z), HIGH = HALL + 2.85, LOW = 2.62;
  craft.o.add(models.shuttle); for (const s of [0, 1]) { const c = models.shuttle_clamp.clone(); c.rotation.y = s * Math.PI; craft.o.add(c); craft.pads.push(c); } craft.o.position.copy(REST); scene.add(craft.o);
  const shelved = new THREE.Group(); scene.add(shelved); gfx.hideInMirror.push(shelved);
  /** Boxes on the racks cost nothing in the shadow and puddle passes, where nobody would see them. */
  function stow(b, on) { if (!!b.stowed === on) return; b.stowed = on; (on ? shelved : scene).add(b.o); b.o.traverse(m => { if (m.isMesh) m.castShadow = !on && m.receiveShadow; }); }
  function shelve(b, p) { stow(b, true); const c = cellAt(p.n); b.pos.set(c.x, c.y, c.z); b.yaw = 0; b.landed = true; b.where = 'store'; b.n = p.n; }
  /** Along the corners, gently at both ends and with the corners just rounded off. */
  function along(pts, t) {
    const len = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y, p.z - pts[i].z)), all = len.reduce((a, b) => a + b, 0), d = ease(clamp(t, 0, 1)) * all, r = Math.min(.22, d, all - d);
    const at = d => { let i = 0; while (i < len.length - 1 && d > len[i]) d -= len[i++]; const f = len[i] ? clamp(d / len[i], 0, 1) : 1, a = pts[i], b = pts[i + 1]; return V(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f)); };
    return at(d - r).add(at(d)).add(at(d + r)).divideScalar(3);
  }
  /** With nothing in its clamps: over the racks, and down the hatch if that's where it's going. */
  function hop(a, b) {
    const up = p => p.y > HALL - .3, above = (p, y) => ({ x: p.x, y, z: p.z }), door = up(a) ? [above(HATCH, HIGH), above(HATCH, LOW)] : [above(HATCH, LOW), above(HATCH, HIGH)];
    return [a, above(a, up(a) ? HIGH : LOW), ...(up(a) === up(b) ? [] : door), above(b, up(b) ? HIGH : LOW), b];
  }
  function ferry(dt) {
    const j = sim.s.shuttle, o = craft.o, was = craft.job; craft.low = null; sim.hold = false;
    if (was && was !== j) { const b = craft.box, p = b && sim.find(b.id); craft.job = craft.box = null; craft.held = false; craft.from = o.position.clone(); craft.home = 0; if (b) { b.by = null; if (p?.where === 'store') shelve(b, p); else if (p) { b.where = 'lane'; b.n = p.n; b.col = p.col; } sound?.('drop', b.size); } }
    for (const p of sim.at('store')) { const b = boxes.get(p.id); if (b && !b.by && (!j || j.id !== p.id) && (b.where !== 'store' || b.n !== p.n)) shelve(b, p); }
    if (!j) { if (craft.home < 1) { craft.home = Math.min(1, craft.home + dt / 2.2); o.position.copy(along(hop(craft.from, REST), craft.home)); } o.position.y += Math.sin(gfx.time.value * 1.7) * .0006; return; }
    const b = boxes.get(j.id), p = sim.find(j.id); if (!b || !p) return;
    const h = b.dims[1] + .012, out = j.lane !== undefined, cell = cellAt(j.cell), way = flight(j.cell), wait = way.at(-2);
    if (was !== j) { craft.job = j; craft.box = b; craft.from = o.position.clone(); b.by = craft; b.lane = undefined; stow(b, false); if (!out) craft.pick = b.where === 'store' || b.fresh ? laneSpot(b.size, p.col, IN, b.dims[2] / 2 + .03) : { x: b.pos.x, y: b.pos.y, z: b.pos.z }; b.where = 'store'; b.n = j.cell; b.fresh = false; }
    const spot = out ? laneSpot(b.size, p.job?.col, j.lane) : craft.pick, over = q => ({ x: q.x, y: q.y + h, z: q.z }), t = j.t, near = out ? t > .74 : t > .13 && t < .52; let at;
    if (near) { craft.low = out ? j.lane : IN; const busy = [...workers.values()].some(w => w.pos.y < 1 && (w.placing?.to === 'lane' && w.placing.n === craft.low || Math.hypot(w.pos.x - spot.x, w.pos.z - spot.z) < .95)) || out && [...boxes.values()].some(q => q !== b && q.where === 'lane' && q.n === j.lane && !q.by && Math.abs(q.pos.x - spot.x) < (q.dims[2] + b.dims[2]) / 2 && Math.abs(q.pos.z - spot.z) < (q.dims[0] + b.dims[0]) / 2); craft.wait = busy ? craft.wait + dt : 0; sim.hold = busy && craft.wait < 6; } // whoever is there finishes first
    if (!out) {
      const start = [spot, { x: spot.x, y: 2.3, z: spot.z }, ...way.slice(0, -1)];
      if (t < .32) { at = along(hop(craft.from, over(spot)), t / .3); b.pos.set(spot.x, spot.y, spot.z); b.yaw = Math.PI / 2; }
      else if (t < .86) { b.pos.copy(along(start, (t - .34) / .52)); b.yaw = Math.PI / 2 * (1 - smoothstep(t, .5, .8)); at = over(b.pos); }
      else { b.yaw = 0; const k = ease(smoothstep(t, .87, 1)); b.pos.set(cell.x, lerp(wait.y, cell.y, smoothstep(k, .85, 1)), lerp(wait.z, cell.z, k)); at = over(wait); }
    } else {
      const ready = over(wait), path = [...way.slice(0, -1).reverse(), { x: spot.x, y: 2.3, z: spot.z }, spot];
      if (t < .3) { at = along(hop(craft.from, ready), t / .28); b.pos.set(cell.x, cell.y, cell.z); b.yaw = 0; }
      else if (t < .42) { const k = ease(smoothstep(t, .3, .41)); b.pos.set(cell.x, lerp(cell.y, wait.y, smoothstep(k, 0, .15)), lerp(cell.z, wait.z, k)); b.yaw = 0; at = ready; }
      else { b.pos.copy(along(path, (t - .43) / .55)); b.yaw = Math.PI / 2 * smoothstep(t, .5, .75); at = over(b.pos); }
    }
    o.position.copy(at); o.rotation.y = b.yaw; craft.held = out ? t > .42 : t > .33 && t < .86; const grip = out ? smoothstep(t, .41, .43) * (1 - smoothstep(t, .985, 1)) : smoothstep(t, .305, .335) * (1 - smoothstep(t, .855, .87)), x = b.dims[0] / 2 + .012 + .09 * (1 - grip); craft.pads.forEach((c, i) => { c.position.x = i ? -x : x; });
    if (Math.abs(t - (out ? .42 : .33)) < dt / 8) sound?.('grab', b.size);
  }
  build();
  // pick up where a saved game left off
  for (const p of sim.s.packages) if (p.where !== 'trip') { p.job = null; const b = addBox(p, true); if (p.where !== 'floor') b.fresh = true; if (p.where === 'store') shelve(b, p); }
  sim.s.docks.forEach((v, n) => { if (v) { docks[n] = makeVehicle({ ...v, n }); docks[n].t = v.state === 'ready' ? 1 : 0; arrivePath(docks[n], docks[n].t); } });

  // ---------------------------------------------------------------- each frame
  const q1 = new THREE.Quaternion(), yAxis = V(0, 1, 0), on = {
    dump: e => hauls.push(e.ids),
    arrive: e => { docks[e.n] = makeVehicle({ ...sim.s.docks[e.n], n: e.n }); arrivePath(docks[e.n], 0); sound?.('arrive', e.kind); },
    leave: e => { const it = docks[e.n]; docks[e.n] = null; if (it) leaving.push(Object.assign(it, { t: 0, list: [] })); },
    depart: e => { const it = docks[e.n]; docks[e.n] = null; if (!it) return; it.list = [...boxes.values()].filter(b => b.where === 'dock' && b.n === e.n); it.list.sort((a, b) => (sim.find(a.id)?.seq || 0) - (sim.find(b.id)?.seq || 0)); for (const b of it.list) b.where = 'trip'; if (it.rider) it.rider.visible = true; it.t = 0; leaving.push(it); sound?.('depart', it.kind); },
    stage: () => { build(); fx.sparks(V(0, FLOOR_H * (floorsOf(sim.s.stage) - .6), 1.8), 60, [2.4, 1.4, .5], 4); sound?.('stage'); }, room: () => { build(); sound?.('build'); }, equip: () => { build(); sound?.('build'); },
    contract: e => { if (e.clean) fx.sparks(me.pos.clone().setY(me.pos.y + 2.1), 22, [2.4, 1.7, .5], 2.2); },
    cheer: () => { for (const [x, rgb] of [[-1.6, [2.4, 1.3, .3]], [-.5, [2.4, 1.9, .6]], [.5, [.4, 2, 1.7]], [1.6, [.6, 1.6, 2.6]]]) fx.sparks(me.pos.clone().add(V(x, 1.3, .3)), 40, rgb, 4.2); },
    job: e => { removeWorker(e.id); }, placed: () => {}, quit: e => removeWorker(e.id), fired: e => removeWorker(e.id),
  };
  function removeWorker(id) { const gone = workers.get(id); if (gone && hoist.by === gone) free(); const d = desks.get(id); if (d) { scene.remove(d.model); desks.delete(id); } const w = workers.get(id); if (!w) return; if (w.rig) { w.rig.by = null; w.rig.load = false; w.rig.model.position.set(w.rig.home.x, 0, w.rig.home.z); w.rig.model.rotation.y = 0; } if (w.box) { const b = w.box, p = sim.find(b.id); b.by = null; if (p) { const free = sim.freeSlots(); p.where = 'floor'; p.n = free[0] ?? 0; b.where = 'floor'; b.n = p.n; b.landed = true; b.pos.set(SLOTS[p.n].x, 0, SLOTS[p.n].z); } } scene.remove(w.model); workers.delete(id); }

  const handy = p => { const b = boxes.get(p.id); return !!b?.landed && (p.where !== 'lane' || b.settled); };
  sim.handy = handy; // the shuttle waits until a box has rolled to the end
  function begin(w, p) { const b = boxes.get(p.id); b.dest = { ...p.job }; w.target = b; w.start(w.carry(b, b.dest)); }
  function staff(dt) {
    me.walkRate = 1.4 + .1 * sim.up('boots'); me.handRate = 1.7 * (1 + .12 * sim.up('grip'));
    const idle = !me.busy, busy = !!(me.box || me.rig || me.target); sim.s.hands = busy || me.pos.y > .1;
    if (sim.away !== gone) { gone = sim.away; if (gone) { if (hoist.by === me) free(); me.busy = null; me.at = null; me.base = 0; me.pos.set(40, 0, 40); } else { me.busy = null; me.pos.set(6.9, 0, 1.3); me.yaw = -1.6; for (const k in me.feet) { me.feet[k].p.copy(me.pos); me.feet[k].t = 1; } } } // off on a delivery, and back at the kerb
    const want = place(); sim.s.upstairs = me.at === 'office' && me.seated && want === me.at; sim.s.atDesk = !!me.at && me.at !== 'office' && me.seated && want === me.at;
    if (gone) { /* nothing to do here */ }
    else if (idle && me.at) { me.target = null; if (want === me.at) me.start(sit(me.at)); else me.start(goDown()); }
    else if (idle) {
      me.target = null;
      while (queue.length && !sim.find(queue[0].id)?.job) queue.shift();
      const p = queue.length && sim.find(queue[0].id);
      if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { queue.shift(); begin(me, p); }
      else if (queue.length) me.rest = 0;
      else if (lend(want === null)) me.rest = 0;
      else if (me.rig) me.start(me.park());
      else if (want) { if ((me.rest = (me.rest || 0) + dt) > 1.5) { me.rest = 0; me.start(goUp(want)); } }
      else if (ride()) { if (Math.hypot(me.pos.x - 6.7, me.pos.z - 1.2) > .3) me.start(me.walk({ x: 6.7, z: 1.2 })); }
      else if (Math.hypot(me.pos.x - HOME.x, me.pos.z - HOME.z) > 1.2 && (me.rest = (me.rest || 0) + dt) > 5) { me.rest = 0; me.start((function* () { yield* me.walk(HOME); yield* me.turn(.3); })()); }
    }
    let i = 0;
    for (const m of sim.s.crew) {
      if (m.role !== 'sorter' && m.role !== 'loader') continue;
      let w = workers.get(m.id); if (!w) w = addWorker(m.id, 1 + m.look % 5, ['hood', 'cap', 'helmet'][m.look % 3], { x: 5.9, z: 1.4 + i * .5, yaw: -1.2 }, 1 + i);
      i++; const k = level(m), push = sim.s.upstairs ? 1.08 : 1; w.walkRate = (.95 + .04 * k) * push; w.handRate = (1.3 + .05 * k) * push; // you on the phones keep things moving
      if (!w.busy) { w.target = null; const p = sim.chore(m.id, m.role); if (p && handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { w.rest = 0; begin(w, p); } else { if (p) sim.release(p); if (w.rig) w.start(w.park()); else if ((w.rest = (w.rest || 0) + 1) > 60) { const q = world.layby(w); w.rest = 0; if (Math.hypot(w.pos.x - q.x, w.pos.z - q.z) > .3) w.start((function* () { yield* w.walk(q); yield* w.turn(-1.2); })()); } } if (p) sim.learn(m.id, .012); }
    }
  }

  // ---------------------------------------------------------------- you: whatever your job is, down for orders and rush jobs unless you're holding the automation desk
  const desks = new Map(), top = UNITS * FLOOR_H; let gone = false;
  const console = () => { const i = sim.s.rooms.indexOf('dispatch'); const r = roomAt(i); return i < 0 ? null : { x: r.x + CONSOLE.x, z: CONSOLE.z, y: r.y + CONSOLE.y }; };
  /** A loaded vehicle that's yours to drive: be down by the kerb for it. */
  const ride = () => sim.s.docks.some((v, n) => v?.driver === 'you' && sim.at('dock', n).length > 0);
  const rushed = () => sim.s.boss === 'auto' && sim.s.packages.some(p => sim.hurried(p) && (p.where === 'floor' || p.where === 'lane' && sim.s.docks.some(v => v?.lane === 'all' || v?.lane === p.n))); // once it's in a lane there's nothing to do until something is loading
  /** Where your job is done: 'office', the automation desk (named by its room, so it follows if that moves), or null for the floor. */
  function place() { const d = sim.duty; if (queue.length || ride() || ['floor', 'sorter', 'loader', 'driver', 'hand'].includes(d) || !sim.s.stage) return null; if (d === 'operator') return 'desk' + sim.s.rooms.indexOf('dispatch'); return rushed() ? null : 'office'; }
  /** Work for you on the floor. Sorting waits a moment, so you can choose the lane yourself. */
  function lend(floor) {
    const d = sim.duty, s = sim.s;
    const p = !floor ? null : ['sorter', 'loader'].includes(d) ? sim.chore('you', d) : ['driver', 'hand'].includes(d) ? sim.loadNext('you') : d === 'floor' ? sim.loadNext('you') || (!sim.crew('sorter').length && me.rest > (s.stage ? 1.5 : 4) ? sim.sortNext('you') : null) : sim.chore('you', 'loader', true);
    if (!p) return false; if (handy(p) && (p.job.to !== 'dock' || docks[p.job.n]?.ready)) { begin(me, p); return true; } sim.release(p); return false;
  }
  function* sit(at) { me.seated = true; yield* me.desk(at === 'office' ? OFFICE.desk : CONSOLE.top, () => place() !== at); me.seated = false; }
  const land = p => { me.base = p.y; me.pos.set(p.x, p.y, p.z); me.yaw = Math.PI; for (const k in me.feet) { me.feet[k].p.copy(me.pos); me.feet[k].t = 1; } fx.sparks(V(p.x, p.y + 1, p.z), 26, [.5, 1.7, 2.4], 2); };
  function* goUp(at) {
    if (me.rig) yield* me.park();
    me.at = at; yield* ascend(me, 1);
    if (at !== 'office') { const c = console(); if (c) land(c); else me.at = 'office'; return; } // set down at the desk
    const b = OFFICE.boss; yield* me.straight({ x: LIFT.x - .3, z: b.z }, -Math.PI / 2); me.base = top + b.y; yield* me.straight(b, -Math.PI / 2); yield* me.turn(0);
  }
  function* goDown() {
    if (me.at === 'office') { const b = OFFICE.boss; yield* me.turn(Math.PI / 2); yield* me.straight({ x: LIFT.x - .3, z: b.z }, Math.PI / 2, 2); me.base = top + .06; }
    else land({ x: LIFT.x, y: top + .06, z: LIFT.out });
    yield* down(me, 1); me.at = null;
  }
  { const at = place(), b = OFFICE.boss, c = console(); if (at === 'office' && sim.s.upstairs) { land({ x: b.x, y: top + b.y, z: b.z }); me.yaw = 0; me.at = at; } else if (at && at !== 'office' && sim.s.atDesk && c) { land(c); me.at = at; } }
  function office(dt) {
    for (const role of ['sales', 'manager', 'operator']) sim.crew(role).forEach((m, i) => {
      const c = role === 'operator' && console(), at = c ? { x: c.x, z: c.z, y: c.y - top, yaw: Math.PI } : OFFICE[role]?.[i]; if (!at) return; let w = desks.get(m.id);
      if (!w) { w = new Worker(m.id, dressUp('person', 1 + m.look % 5, ['hood', 'cap', 'helmet'][m.look % 3]), world, { x: at.x, z: at.z, y: top + at.y, yaw: at.yaw }); desks.set(m.id, w); }
      if (w.pos.x !== at.x || w.pos.z !== at.z) { w.base = top + at.y; w.pos.set(at.x, top + at.y, at.z); for (const k in w.feet) w.feet[k].p.copy(w.pos); }
      if (!w.busy) w.start(w.desk(role === 'operator' ? CONSOLE.top : OFFICE.desk)); w.update(dt);
    });
    for (const id of [...desks.keys()]) if (!sim.s.crew.some(m => m.id === id && ['sales', 'manager', 'operator'].includes(m.role))) removeWorker(id);
  }

  function update(dt) {
    haulage(dt); office(dt);
    street.update(dt);
    staff(dt); hoisting(dt); mark(); ferry(dt);
    for (const w of workers.values()) { w.patience = w.speed < .05 && w.busy ? (w.patience || 0) + dt : 0; w.push = w.patience > 2.5 ? 1.5 : (w.push || 0) - dt; w.update(dt); }
    // lanes: rollers carry each box towards the front, never through the one ahead
    for (const n of laneIds()) {
      const list = sim.at('lane', n).map(p => boxes.get(p.id)).filter(b => b && !b.by), done = [...boxes.values()].filter(b => b.by && b.pos.y < LANE.y + (b.by === craft ? 1 : .5) && b.pos.x > LANE.x0 && b.pos.x < LANE.x1 + .3 && Math.abs(b.pos.z - LANE.z[n]) < .4); // one being lifted still blocks the way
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
      if (it.t < 1) { it.t = Math.min(1, it.t + dt / 4.5); arrivePath(it, it.t); if (it.t > .6 && it.t < .95 && Math.random() < .5) fx.wash(it.o.position.clone().add(V(1.5, 0, 0)), 2); if (it.t >= 1) { it.ready = true; sound?.('dock'); } } else it.ready = true;
      carry(it, sim.at('dock', n).map(p => boxes.get(p.id)).filter(b => b && !b.by), dt, false);
      if (it.bot) botPose(it, 0, dt);
      for (const f of it.fans) f.rotation.y += dt * (it.t < 1 ? 40 : 7);
    });
    for (const it of [...leaving]) {
      if (sim.pad(it.n) && [...workers.values()].some(w => w.pos.y > 5 && Math.abs(w.pos.x - PADS[it.n - sim.stage.docks].x) < .85 && w.pos.z > -2.2)) continue; // not with someone standing between its fans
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
    if (sim.s.storm > 0 && Math.random() < dt * .08) { flash.value = 1; setTimeout(() => sound?.('thunder'), 500 + Math.random() * 1400); }
    flash.value = Math.max(0, flash.value - dt * (flash.value > .6 ? 2.2 : 3.4)); fx.drops.material.uniforms.uFlash.value = flash.value;
    gfx.rain.value = damp(gfx.rain.value, sim.wet, .6, dt); gfx.setHour(sim.hour);
    fx.update(dt, sim.wet, view === Infinity ? floorsOf(sim.s.stage) * FLOOR_H : 99, innerHeight * gfx.scale * .5 / Math.tan(gfx.camera.fov * Math.PI / 360)); cutaway();
    shake.v = Math.max(0, shake.v - dt * .5);
  }

  return {
    look, get view() { return view; }, craft, boxes, workers, docks, me, queue, rigs, world, shake, street, fx, on, build, update, hauler, hauls, hoist, get haul() { return haul; }, get gone() { return gone; }, get working() { return queue.length > 0 || !!(me.busy && me.target); }, desks,
    event(e) { on[e.type]?.(e); },
    enqueue(p, to, n) { const no = sim.claim(p, to, n, 'you'); if (!no) queue.push({ id: p.id }); return no; },
    cancel() { for (const q of queue.splice(0)) { const p = sim.find(q.id); if (p && boxes.get(p.id) !== me.target) p.job = null; } },
    STAGES,
  };
}

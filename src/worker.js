// Someone who works in the building and carries boxes. Choreography is a generator, one yield per frame.
import { Vector3, Quaternion, MathUtils } from 'three';
import { Body, SIDES, rot, handTurn, wristFor, gait, step, hips, armSwing } from './body.js';
import { findPath, planRig, rigClear, rigHits, RIG } from './nav.js';
import { SIZES } from './sim.js';
import { quay, CART, liftYaw } from './layout.js';
import { pusher, PUSHED } from './trolley.js';

const V = (x, y, z) => new Vector3(x, y, z), { damp, clamp, lerp } = MathUtils;
const ease = t => t * t * (3 - 2 * t), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HOLD_Z = .215, HOLD_Y = 1.06;       // carried box: gap to the chest, centre height
const REACH = .33;                         // body centre to the near face of a box being lifted
const GRIP = .42, FACE = .637, HIGH = RIG.carry; // rig: body to handle, handle to load, travelling height
export const STROLL = 1.75;                       // a brisk walk in m/s, before walkRate; anything much faster has to be a jog
const SEAT = .55;                          // how far behind the feet someone sits
const F_DOWN = V(0, -1, 0);

/** What people do with themselves while they wait. T: for how long. hand: where a palm goes (s is 1 for the left), the way the fingers point, the way the palm faces, how far out the elbow is. yaw, pitch: of the head. */
const HABITS = [
  { T: 6, hand: s => [V(s * .175, 1.0, .03), V(-s * .5, -.45, .7), V(-s, 0, -.3), 1.8] },                                              // hands on hips
  { T: 2.8, hand: (s, t) => s < 0 && [V(-.1, 1.7 + .012 * Math.sin(t * 13), .0), V(.45, .8, -.2), V(.8, -.5, .1), 1.6], pitch: .12 }, // scratches their head
  { T: 2.6, hand: s => s > 0 && [V(.02, 1.2, .3), V(-1, .12, .1), V(0, -1, .15), .9], pitch: .5, yaw: () => .12 },                    // looks at their watch
  { T: 3, hand: s => [V(s * .13, 1.93, -.02), V(-s * .15, 1, 0), V(-s * .3, 0, 1), .8], lean: -.09, pitch: -.2 },                      // stretches
  { T: 8, hand: s => [V(-s * .1, 1.17 + s * .035, .2 + s * .02), V(-s, .12, -.05), V(0, 0, -1), 1.2] },                               // arms crossed
  { T: 5, yaw: t => .75 * Math.sin(t * 1.5) },                                                                                         // looks around
];

/** What the night shift does as often as all of those together. bob: how far the knees give on the beat. */
const DANCE = { T: 6, hand: (s, t) => [V(s * .3, 1.5 + .2 * Math.sin(t * 8 + (s > 0 ? 0 : Math.PI)), .24), V(-s * .1, 1, .1), V(0, 0, 1), 1], yaw: t => .3 * Math.sin(t * 4), bob: .06 };

export class Worker {
  constructor(id, model, world, at) {
    this.id = id; this.world = world; this.base = at.y || 0; // height of the floor underfoot
    this.body = new Body(model); this.model = model;
    this.pos = V(at.x, this.base, at.z); this.yaw = at.yaw || 0; this.vel = V(); this.speed = 0; this.phase = 0; this.t = Math.random() * 9;
    this.walkRate = 1; this.handRate = 1.2;
    this.box = null; this.rig = null; this.busy = null; this.trolley = null; // trolley: the one they have by the handle
    this.boxAt = V();                      // held box centre, body space
    this.rigY = 1.0;                       // load bottom
    this.grip = 0;                         // 0 arms free, 1 hands where `want` says
    this.want = { l: null, r: null };
    this.stack = null;                     // { box, on }: a second box standing on the one they carry, or are about to
    this.calm = 0; this.play = 0; this.act = HABITS[0]; this.left = 0; this.pause = 2 + Math.random() * 6; // idling: how relaxed they stand, how far they are into a habit, which one, seconds left of it, and until the next
    this.late = false; this.surf = 0; this.aside = this.aim = null; // late: on the night shift. surf: 0 behind their trolley, 1 standing on it. aside: something short that whatever they're doing waits for
    this.spread = .115; this.gazeAt = null;
    this.feet = {};
    for (const [k, s] of SIDES) this.feet[k] = { p: this.out(V(s * .115, .085, 0)), yaw: this.yaw + s * .12, y: 0, pitch: 0, t: 1, from: V(), fromYaw: 0 };
    this.pose(0);
  }
  out(v) { return v.applyAxisAngle(V(0, 1, 0), this.yaw).add(this.pos); }
  in(v) { return v.sub(this.pos).applyAxisAngle(V(0, 1, 0), -this.yaw); }

  // ------------------------------------------------------------ moving about
  *turn(yaw, via = 0) {
    let d = wrap(yaw - this.yaw);
    if (via && Math.sign(d) !== via && Math.abs(d) > 2) d += via * 2 * Math.PI;
    const from = this.yaw, T = Math.max(.12, Math.abs(d) / (this.rig || this.trolley ? 2.6 : 6.5));
    for (let t = 0; t < T;) { t += yield; this.yaw = from + d * ease(Math.min(1, t / T)); }
    this.yaw = wrap(yaw);
  }
  /** Walk to a point on this floor, round whatever is in the way. */
  *walk(to, face = null) {
    const wide = this.box && !this.rig ? .43 : .37;
    for (let tries = 0; ; tries++) {
      let path = null, stuck = 0, tight = false;
      while (!path) {
        path = findPath(this.pos, to, this.world.solids(this), wide);
        if (!path) { path = findPath(this.pos, to, this.world.solids(this), .29); tight = !!path; } // squeezing through: short steps
        if (!path) { if ((stuck += yield) > 3) path = findPath(this.pos, to, this.world.solids(this).filter(o => !o.moves && !o.cart), .29) || [to]; } // shut in by people or trolleys: past those, never through a rack or belt
      }
      if (!(yield* this.follow(path, face, tight ? 1.4 : STROLL, tries < 6 && !stuck, !!this.world.dodge && !this.trolley && !this.rig && !stuck))) return;
    }
  }
  /** Walk through a list of points, slowing for sharp corners. wary: stop and return true when a trolley has come to stand in the way. nimble: step aside for people, and return true when that led somewhere the path can't be picked up from. */
  *follow(path, face = null, pace = STROLL, wary = false, nimble = false) {
    const top = pace * this.walkRate * (this.rig?.load ? .72 : this.box ? .86 : 1); let sway = 0, off = false; // sway: how fast they're stepping aside. off: they've left the line
    for (let i = 0; i < path.length; i++) {
      const p = path[i], last = i === path.length - 1, from = i ? path[i - 1] : this.pos.clone(), next = path[i + 1], rest = path.slice(i + 1).reduce((n, q, k) => n + Math.hypot(q.x - path[i + k].x, q.z - path[i + k].z), 0); // slows down over the last metre, however many corners are in it
      const sharp = next && Math.abs(wrap(Math.atan2(next.x - p.x, next.z - p.z) - Math.atan2(p.x - from.x, p.z - from.z))) > .5; // slow for corners, or the leading foot clips them
      for (;;) {
        const dt = yield, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < (last ? .006 : .06) || off && !last && d < .45 && this.world.open(this, next)) break;
        const way = nimble && d > .08 ? this.world.dodge(this, dx / d, dz / d, d) : null; sway = damp(sway, way ? way.side * Math.min(1, d / .5) : 0, way ? 9 : 6, dt); if (Math.abs(sway) > .04) off = true; else if (off && !way) { off = false; if (!this.world.open(this, p)) return true; }
        if (wary && d > .3 && this.world.barred?.(this, dx / d, dz / d, Math.min(d, .5))) { this.speed = 0; this.vel.set(0, 0, 0); return true; }
        const goal = (nimble ? way?.pace ?? 1 : this.world.yields(this) ? 0 : 1) * Math.min(top, .10 + (d + rest) * 2.6, sharp ? .5 + d * 2.6 : top);
        this.speed = damp(this.speed, goal, goal < this.speed ? 22 : 7, dt);
        const go = Math.min(d, this.speed * dt), want = face === null ? Math.atan2(dx, dz) : face;
        this.vel.set(dx / d, 0, dz / d).multiplyScalar(this.speed); this.vel.x += dz / d * sway; this.vel.z -= dx / d * sway;
        this.pos.x += dx / d * go + dz / d * sway * dt; this.pos.z += dz / d * go - dx / d * sway * dt;
        const near = last && d < .25 && face === null; // don't spin on the spot over the last few centimetres
        if (!near) this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-(this.rig ? 5 : 11) * dt));
      }
    }
    this.pos.set(path.at(-1).x, this.pos.y, path.at(-1).z);
    this.speed = 0; this.vel.set(0, 0, 0);
  }
  *wait(T, f) { for (let t = 0; t < T;) { t += yield; f?.(Math.min(1, t / T)); } }

  // ------------------------------------------------------------ by hand
  /** Palms flat on the sides of a box centred at c (body space). back slides them towards the body, off the box. */
  palms(c, dims, gap = 0, back = 0, lift = 0) {
    const tilt = clamp((c.y - .25) * .8, 0, .5), f = V(0, -.62 + tilt, .78 + tilt * .5).normalize(), high = clamp((c.y - 1.38) / .25, 0, 1); // wrists stay behind the box, and hands go lower on one that's overhead
    for (const [k, s] of SIDES) {
      const n = V(-s, 0, 0), at = V(s * dims[0] / 2, c.y - dims[1] * (.06 + .3 * high) + lift, c.z - dims[2] / 2 + .05 - back);
      this.want[k] = { p: wristFor(at, f, n, gap + .012 * high), q: handTurn(k, f, n), curl: .06, out: .55 };
    }
  }
  /** Feet either side of the box and done turning, or a knee swings into something on the way down. */
  *apart(T) { yield* this.wait(.16 * T); for (let t = 0, still = 0; still < 2 && t < .6;) { t += yield; still = SIDES.some(([s]) => this.feet[s].t < 1) ? 0 : still + 1; } }
  /** How quick their hands are. With a trolley beside them it's all at waist height. */
  get pace() { return this.handRate * (this.cart ? 1.25 : 1); }
  *pickUp(box, from, out = 0, taken) { // from: where its centre is, body space. out: it stands on a shelf, so lift it just clear and step back this far before bringing it in
    const d = box.dims, clear = .20, T = 1 / this.pace;
    this.gazeAt = from.clone(); this.spread = Math.max(.17, d[0] / 2 - .02); this.body.kneeWant = clamp(d[0] * 1.25, .4, .8);
    if (from.y < .4) yield* this.apart(T);
    yield* this.wait(.42 * T, t => { this.palms(from, d, .05 - .02 * t, clear, .05 * (1 - t)); this.grip = ease(t); });
    yield* this.wait(.24 * T, t => this.palms(from, d, .03, clear * (1 - ease(t))));
    yield* this.wait(.10 * T, t => this.palms(from, d, .03 * (1 - t)));
    this.world.take(box, this); if (this.stack?.box === box) this.stack = null; taken?.(); this.box = box; this.boxAt.copy(from);
    if (out) { const y = from.y; yield* this.wait(.14 * T, t => { this.boxAt.y = y + .04 * ease(t); this.palms(this.boxAt, d); }); yield* this.back(out); from = this.boxAt.clone(); }
    const hold = V(0, HOLD_Y + d[1] * .1, HOLD_Z + d[2] / 2), rise = Math.max(.1, Math.abs(hold.y - from.y));
    // straight up past the knees first, then in to the chest
    yield* this.wait((.30 + .42 * rise) * T, t => { const e = ease(t); this.boxAt.set(0, lerp(from.y, hold.y, e), lerp(from.z, hold.z, ease(clamp((e - .45) / .55, 0, 1)))); this.palms(this.boxAt, d); });
    this.gazeAt = null; this.spread = .115; this.body.kneeWant = 0;
  }
  *putDown(to, inn = 0, laid) { // to: body space centre. inn: how far to step up to a shelf, with the box already at its height
    const box = this.box, d = box.dims, T = 1 / this.pace, a = this.boxAt.clone(), over = V(0, Math.max(to.y + .07, Math.min(a.y, to.y + .16)), to.z), clear = .20;
    const low = to.y < .7; this.gazeAt = to.clone(); this.spread = low ? Math.max(.17, d[0] / 2 - .02) : .16; this.body.kneeWant = low ? clamp(d[0] * 1.25, .4, .8) : .15; // knees either side of it
    if (low || to.y > 1.7) yield* this.apart(T); // before it comes down between them, or they stretch
    if (inn) { over.y = to.y + (low ? .36 : .045); // over the knees while stepping in to the bottom shelf
      yield* this.wait((.34 + .3 * Math.abs(over.y - a.y)) * T, t => { const e = ease(t); this.boxAt.set(0, lerp(a.y, over.y, ease(clamp(e * 1.25, 0, 1))), lerp(a.z, over.z, ease(clamp(e * 1.6 - .6, 0, 1)))); this.palms(this.boxAt, d); }); const a_ = this.yaw; yield* this.straight({ x: this.pos.x + Math.sin(a_) * inn, z: this.pos.z + Math.cos(a_) * inn }, a_, 1.0); }
    else yield* this.wait(.40 * T, t => { const e = ease(t); this.boxAt.set(0, lerp(a.y, over.y, ease(clamp(e * 1.6 - .6, 0, 1))), lerp(a.z, over.z, ease(clamp(e * 1.25, 0, 1)))); this.palms(this.boxAt, d); });
    yield* this.wait((inn && low ? .45 : .22) * T, t => { this.boxAt.lerpVectors(over, to, ease(t)); this.palms(this.boxAt, d); });
    this.box = null; if (laid) laid(); else this.world.drop(box, this);
    yield* this.wait(.07 * T, t => this.palms(to, d, .02 * t));
    yield* this.wait(.22 * T, t => this.palms(to, d, .02, clear * ease(t)));
    this.gazeAt = null; this.spread = .115; this.body.kneeWant = 0;
    if (inn) yield* this.back(.3); yield* this.wait(.26 * T, t => { this.grip = 1 - ease(t); });
  }

  // ------------------------------------------------------------ with the clamp
  onBar(h = 1.038) { const f = V(0, -.30, .954), n = V(0, -.954, -.30); for (const [k, s] of SIDES) this.want[k] = { p: wristFor(V(s * .155, h, GRIP), f, n), q: handTurn(k, f, n), curl: .62, out: .35 }; }
  behind(p, m) { return { x: p.x - Math.sin(p.yaw) * m, z: p.z - Math.cos(p.yaw) * m }; }
  /** bay: where the lifters of one kind stand on a floor. One person at a time goes in to take or leave one. */
  *grab(bay) {
    if ((bay.by || !bay.parked.length) && this.world.layby) yield* this.walk(this.world.layby(this));
    while (bay.by || !bay.parked.length) yield;
    bay.by = this; const rig = bay.parked.at(-1), p = rig.home, back = this.behind(p, GRIP);
    yield* this.walk(back); yield* this.turn(p.yaw);
    yield* this.wait(.35, t => { this.onBar(); this.grip = ease(t); });
    this.rig = bay.parked.pop(); this.rigY = rig.y;
    yield* this.back(.12); if (bay.out) yield* this.drive(bay.out);
    bay.by = null;
  }
  *park() {
    if (this.cart) yield* this.stow(); if (!this.rig) return;
    const rig = this.rig, { bay } = rig; while (bay.by) yield;
    bay.by = this; const p = rig.home = bay.homes[bay.parked.length];
    yield* this.raise(1.0); yield* this.drive({ ...this.behind(p, GRIP + .12), yaw: p.yaw }); yield* this.straight(this.behind(p, GRIP), p.yaw);
    this.rig = null; bay.parked.push(rig);
    yield* this.wait(.3, t => { this.grip = 1 - ease(t); }); if (bay.out) yield* this.walk(bay.out);
    bay.by = null;
  }
  get shape() { if (this.trolley) return PUSHED; const k = this.rig?.bay.kind, d = this.box?.dims; return { half: RIG.half[k], load: d ? [d[0], d[2]] : null }; }
  /** Steer the lifter or trolley to a pose without any part of it, or its load, touching anything. */
  *drive(to) {
    for (let stuck = 0, tries = 0, past = false; ;) { // past: waited long enough for people and trolleys, so only what's fixed counts
      const around = () => past ? this.world.solids(this).filter(o => !o.moves && !o.cart) : this.world.solids(this), at = { x: this.pos.x, z: this.pos.z, yaw: this.yaw }, path = yield* planRig(at, to, around(), this.shape);
      if (!path || tries > 8) { if ((stuck += yield) > (this.world.carting?.(this) ? 25 : 4) || tries > 8) { if (!past) { past = true; stuck = tries = 0; continue; } const way = findPath(this.pos, to, around(), .29); if (way) yield* this.follow(way); yield* this.straight(to, to.yaw); return; } for (let t = 0; t < .5;) { const dt = yield; t += dt; stuck += dt; } continue; } // shortcut: after 4 s walled in, or 25 with a trolley at work that will leave, it goes straight there, better than standing still for good
      let blocked = false;
      for (let i = 0; i < path.length && !blocked; i++) {
        const p = path[i], from = { x: this.pos.x, z: this.pos.z, yaw: this.yaw }, dx = p.x - from.x, dz = p.z - from.z, d = Math.hypot(dx, dz), turn = wrap(p.yaw - from.yaw), L = Math.max(d, Math.abs(turn) * .62), last = i === path.length - 1, top = (this.box || this.trolley?.items.length ? 1.5 : this.surf ? 2.3 : STROLL) * this.walkRate; if (L < .004) continue;
        if (i && !rigClear(from, p, around(), this.shape)) { blocked = true; tries++; break; } // something landed or pulled in since
        let v = Math.min(this.speed || 0, top);
        for (let s = 0; s < L;) {
          const dt = yield, goal = this.world.yields(this) ? 0 : last ? Math.min(top, .08 + (L - s) * 2.6) : Math.min(top, .55 + (L - s) * 2.6);
          v = damp(v, goal, goal < v ? 18 : 6, dt); s = Math.min(L, s + v * dt); const k = s / L;
          this.pos.x = from.x + dx * k; this.pos.z = from.z + dz * k; this.yaw = wrap(from.yaw + turn * k); this.speed = v * d / L; this.vel.set(dx / L * v, 0, dz / L * v);
        }
      }
      if (!blocked) { this.speed = 0; this.vel.set(0, 0, 0); return; }
    }
  }
  *back(m) { const a = this.yaw, to = { x: this.pos.x - Math.sin(a) * m, z: this.pos.z - Math.cos(a) * m }; yield* this.straight(to, a, 1.0); }
  *straight(to, face, top = 1.2) {
    for (;;) {
      const dt = yield, dx = to.x - this.pos.x, dz = to.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < .006) break;
      this.speed = damp(this.speed, Math.min(top, .1 + d * 3.2), 10, dt);
      const go = Math.min(d, this.speed * dt);
      this.vel.set(dx / d, 0, dz / d).multiplyScalar(this.speed); this.pos.x += dx / d * go; this.pos.z += dz / d * go; this.yaw += wrap(face - this.yaw) * (1 - Math.exp(-10 * dt));
    }
    this.pos.set(to.x, this.pos.y, to.z); this.speed = 0; this.vel.set(0, 0, 0);
  }
  *raise(y) { const a = this.rigY, T = Math.abs(y - a) / (1.5 * this.handRate); if (T > .02) yield* this.wait(T, t => { this.rigY = lerp(a, y, ease(t)); }); }

  // ------------------------------------------------------------ upstairs
  /** Carried up or down with the feet still. */
  raiseTo(y) { const d = y - this.pos.y; this.base = this.pos.y = y; for (const k in this.feet) { this.feet[k].p.y += d; this.feet[k].from.y += d; } }
  /** Work at a standing desk, top is its height, until stop() says so: typing, reading, a word on the phone. */
  *desk(top, stop) {
    const still = V(0, top + .035, .40), end = () => stop?.();
    while (!end()) {
      this.gazeAt = V(0, top + .16, .62);
      for (let t = 0, T = 5 + Math.random() * 9; t < T && !end();) {
        const dt = yield; t += dt; this.grip = damp(this.grip, 1, 7, dt);
        for (const [k, s] of SIDES) { const tap = Math.max(0, Math.sin(this.t * 11 + s * 1.7)) * .012 * (Math.sin(this.t * 1.3 + s) > -.4 ? 1 : 0), f = V(-s * .22, -.06, 1).normalize(), n = V(0, -1, -.05).normalize(); this.want[k] = { p: wristFor(V(s * .13 + Math.sin(this.t * .9 + s) * .03, still.y + tap, still.z), f, n), q: handTurn(k, f, n), curl: .3, out: .35 }; }
      }
      this.gazeAt = null;
      for (let t = 0, T = 1.5 + Math.random() * 3; t < T && !end();) { const dt = yield; t += dt; this.grip = damp(this.grip, 0, 5, dt); }
    }
    this.gazeAt = null; while (this.grip > .02) this.grip = damp(this.grip, 0, 9, yield); this.grip = 0;
  }

  /** Sit down on whatever is just behind, until stop() says so. The feet stay where they are. */
  *sit(stop) {
    const at = this.pos.clone(), move = (T, k) => this.wait(T, t => { const e = this.seat = ease(k(t)); this.pos.x = at.x - Math.sin(this.yaw) * SEAT * e; this.pos.z = at.z - Math.cos(this.yaw) * SEAT * e; this.grip = e; this.lap(); });
    yield* this.wait(.35); yield* move(.9, t => t); this.still = true;
    while (!stop()) { this.lap(); yield; }
    this.still = false; yield* move(.8, t => 1 - t); this.pos.copy(at); this.seat = 0; this.grip = 0;
  }
  lap() { for (const [k, s] of SIDES) { const f = V(-s * .25, -.12, 1).normalize(), n = V(0, -1, -.12).normalize(); this.want[k] = { p: wristFor(V(s * .13, .69, .33), f, n), q: handTurn(k, f, n), curl: .25, out: .5 }; } }
  /** Stand outside with a vape for n puffs, or until stop() says so. puff(at) is called while they breathe out. */
  *vape(n, stop, puff) {
    const f = V(.42, .9, .1).normalize(), palm = V(.1, .07, -1).normalize(), mouth = () => { this.want.l = null; this.want.r = { p: wristFor(V(-.02, 1.52, .215), f, palm), q: handTurn('r', f, palm), curl: .2, out: .25 }; };
    for (let i = 0; i < n && !stop(); i++) {
      this.still = true; for (let t = 0, T = 3 + Math.random() * 6; t < T && !stop();) t += yield; this.still = false; if (stop()) return;
      yield* this.wait(.75, t => { mouth(); this.grip = ease(t); }); yield* this.wait(.8 + Math.random() * .6, mouth); yield* this.wait(.7, t => { mouth(); this.grip = 1 - ease(t); });
      for (let t = 0, k = 0; t < 1.3;) { const dt = yield; t += dt; if ((k -= dt) < 0) { k = .07; puff(this.out(V(0, 1.55, .17))); } }
    }
  }

  // ------------------------------------------------------------ whole jobs
  /** Where to stand for a box that's lifted by hand, and which way to face. On a bay or rack that's always the front and at a belt its open side, else whichever side is easier to get to. */
  reach(box, extra = 0) {
    const w = this.world, off = REACH + box.dims[2] / 2 + extra, c = box.pos, loose = box.where === 'floor' && !box.by; let best = null;
    for (const yaw of loose ? [box.yaw, box.yaw + Math.PI] : [w.side(box.where, box.n, c, box.size)]) { const at = { x: c.x - Math.sin(yaw) * off, z: c.z - Math.cos(yaw) * off }, len = Math.hypot(at.x - this.pos.x, at.z - this.pos.z) + (loose && !w.standable({ ...at, yaw }, box, this) ? 50 : 0); if (!best || len < best.len) best = { at, yaw, len }; }
    return best;
  }
  /** The scanner, held out at a box in the right hand. In front of it: how far that is, height: how high its middle. */
  aimAt({ far, height }) { const p = V(-.16, 1.2, .3), f = V(0, height, far).sub(p).normalize(), n = V(1, 0, 0); return { p: wristFor(p, f, n), q: handTurn('r', f, n), curl: .5, out: .4 }; }
  /** Scan a box that's still to be sorted, from where they stand. With a lifter the other hand stays on it. */
  *scan(box) {
    const w = this.world; if (box.where !== 'floor' || !w.scanner) return; const c = box.pos, at = this.in(c.clone()); this.aim = { far: Math.max(.35, at.z), height: c.y - this.base + box.dims[1] / 2, k: 0 };
    const go = (T, a, b) => this.wait(T / this.pace, t => { this.aim.k = lerp(a, b, ease(t)); if (!this.rig) { this.want.l = null; this.want.r = this.aimAt(this.aim); this.grip = this.aim.k; } });
    this.gazeAt = V(0, this.aim.height, this.aim.far); yield* go(.3, 0, 1); const done = w.scanner(this, box); yield* this.wait(.55, done); done(); yield* go(.25, 1, 0); this.gazeAt = null; this.aim = null;
  }
  /** from: where it stands, if it's on top of another box. */
  *fetch(box, from = box) {
    const low = from.where === 'up' || from.where === 'down' ? .05 : 0, { at, yaw } = this.reach(from, low), rack = from.where === 'store', loose = from.where === 'floor'; // room for the knees
    yield* this.go(at, yaw); yield* this.scan(box);
    yield* this.pickUp(box, V(0, box.pos.y - this.base + box.dims[1] / 2, REACH + low + box.dims[2] / 2), rack ? .42 : 0);
    if (!loose && !rack && !this.cart) yield* this.back(.25);
  }
  /** Put the small box they hold on top of another one, to take both. */
  *pile(on) {
    const top = this.box, rack = on.where === 'store', low = on.where === 'up' || on.where === 'down' ? .05 : 0, { at, yaw } = this.reach(on, rack ? .42 : low); yield* this.go(at, yaw);
    this.spread = .17; yield* this.wait(.35); // both feet apart first: it stops between the knees
    yield* this.putDown(V(0, on.pos.y - this.base + on.dims[1] + top.dims[1] / 2, REACH + low + on.dims[2] / 2), rack ? .42 : 0, () => { this.stack = { box: top, on }; });
  }
  /** roof: straight there, on the way in from the lift by hand. laid: instead of letting go of it for good. */
  *place(box, dest, roof, laid) {
    const w = this.world, off = REACH + box.dims[2] / 2, spot = w.spot(dest, box), yaw = w.side(dest.to, dest.n, spot, box.size), shelf = dest.to === 'store', stand = this.behind({ ...spot, yaw }, off), at = shelf ? this.behind({ ...stand, yaw }, .42) : stand;
    if (roof) { yield* this.follow([at], null, 1.6); yield* this.turn(yaw); } else yield* this.go(at, yaw); yield* this.putDown(V(0, spot.y - this.base + box.dims[1] / 2, off), shelf ? .42 : 0, laid);
  }
  /** Take a trolley by its handle, and let go of it. */
  *hold(cart) { if (this.trolley === cart) return; const p = pusher(cart.at); yield* this.round(p); yield* this.turn(p.yaw); yield* this.wait(.28, t => { this.onBar(CART.bar); this.grip = ease(t); }); this.trolley = cart; }
  *letGo() { if (!this.trolley) return; this.trolley.v = 0; this.trolley = null; yield* this.wait(.22, t => { this.grip = 1 - ease(t); }); }
  /** Push it to where it's needed. ride: the night shift may hop on for the way, if it's empty. */
  *shove(cart, q, ride = Math.random() < .7) { if (!q || Math.hypot(q.x - cart.pos.x, q.z - cart.pos.z) < .05 && Math.abs(wrap(q.yaw - cart.yaw)) < .05) return; ride &&= this.late && !cart.items.length && Math.hypot(q.x - cart.pos.x, q.z - cart.pos.z) > 2; yield* this.hold(cart); if (ride) yield* this.hop(1); yield* this.drive(pusher(q)); if (ride) yield* this.hop(0); yield* this.letGo(); }
  /** Onto the trolley they're holding (1), or back down behind it (0). Only what you see moves: for everyone else they're still at the handle. */
  *hop(to) { const from = this.surf; yield* this.wait(.5, t => { this.surf = lerp(from, to, ease(t)); }); }
  /** Arms out for balance, once they've let go of the handle. */
  balance() { this.onBar(CART.bar); for (const [k, s] of SIDES) { const f = V(s, .1, .15).normalize(), n = V(0, -1, 0), w = this.want[k]; w.p.lerp(wristFor(V(s * .74, 1.36 + s * .09 * Math.sin(this.t * 3.1), .06), f, n), this.surf); w.q.slerp(handTurn(k, f, n), this.surf); w.curl = lerp(w.curl, .1, this.surf); } }
  /** Palm to palm with o, who does the same from the same moment on. */
  *five(o, clap) {
    const from = this.yaw, dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, to = Math.atan2(dx, dz), half = Math.hypot(dx, dz) / 2, f = V(0, 1, .1).normalize(), n = V(0, -.1, 1).normalize();
    const face = (a, b) => t => { this.yaw = a + wrap(b - a) * ease(t); }, palm = z => { this.want.l = null; this.want.r = { p: wristFor(V(0, 1.6, z), f, n), q: handTurn('r', f, n), curl: .05, out: .5 }; };
    this.speed = 0; this.vel.set(0, 0, 0); yield* this.wait(.35, face(from, to));
    yield* this.wait(.3, t => { palm(half - .16); this.grip = ease(t); }); yield* this.wait(.12, t => palm(half - .16 * (1 - t)));
    clap?.(); yield* this.wait(.2, () => palm(half)); yield* this.wait(.3, t => { palm(half - .1 * t); this.grip = 1 - ease(t); }); yield* this.wait(.3, face(to, from));
  }
  greet(o, clap) { this.aside = this.five(o, clap); this.aside.next(); }
  /** Bring the trolley back to its place. */
  *stow() { const { cart } = this; yield* this.shove(cart, cart.home); this.cart = null; cart.free(); }
  /** What they've taken from its place and have to bring back. */
  get gear() { return this.rig || this.cart; }
  /** A short way round the trolley they work with, through the gap between that and the belt, which is too narrow for the usual clearance. */
  *round(to) { const path = this.cart && Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 3.2 && findPath(this.pos, to, this.world.solids(this), .24); if (path) yield* this.follow(path, null, 1.4); else yield* this.walk(to); }
  /** Over to a spot to work at. Between a trolley and whatever is beside it that's a step, turning on the way. */
  *go(at, yaw) {
    if (this.cart && Math.hypot(at.x - this.pos.x, at.z - this.pos.z) < 1.2 && findPath(this.pos, at, this.world.solids(this), .24)?.length === 1) yield* this.straight(at, yaw, 1.9); else yield* this.round(at);
    yield* this.turn(yaw);
  }
  /** Beside a trolley, facing the place for box k on it, from whichever side is nearer, or nearer to where it goes next. */
  *atCart(cart, k, box, next = this.pos) {
    const p = cart.spot(k, box), off = REACH + box.dims[2] / 2, sides = [1, -1].map(s => { const yaw = wrap(cart.yaw + s * Math.PI / 2), at = this.behind({ ...p, yaw }, off); return { at, yaw, len: Math.hypot(at.x - this.pos.x, at.z - this.pos.z) + Math.hypot(at.x - next.x, at.z - next.z) + (this.world.standable(at, box, this) ? 0 : 50) }; }), { at, yaw } = sides[sides[1].len < sides[0].len ? 1 : 0];
    yield* this.go(at, yaw); return V(0, p.y - this.base + box.dims[1] / 2, off);
  }
  /** Move several light boxes with a trolley, which they push there and load and unload by hand. jobs: [{ box, dest }], all the same way. */
  *haul(jobs, cart) {
    const w = this.world, { where } = jobs[0].box, { to, n } = jobs[0].dest, lift = where === 'up' || where === 'down', here = lift || to === 'up' ? jobs : [...jobs].reverse(); // what's laid on last comes off first, and a deck or bay is filled from the back
    if (this.rig) yield* this.park(); this.cart = cart; if (w.level(this.pos) !== cart.floor) yield* w.travel(this, cart.floor); // only theirs from here on: parking puts away a trolley too
    if (lift) { while (w.taken(this, where)) yield; this.airing = where; }
    for (const [k, { box }] of here.entries()) {
      this.target = box; if (!lift) yield* this.shove(cart, cart.near(here.slice(k).map(j => j.box), this)); else { if (!k) yield* this.shove(cart, cart.along(where, here.map(j => j.box.pos))); yield* this.rolled(box); }
      yield* this.fetch(box); yield* this.putDown(yield* this.atCart(cart, k, box), 0, () => cart.items.push(box));
    }
    this.airing = null; const left = [...here].reverse(), there = w.floorOf(jobs[0].dest), rack = to === 'store' || to === 'bay'; if (there !== cart.floor) yield* w.ferry(this, cart, there);
    if (!rack) { yield* this.room(left.map(j => j.box), to === 'down' && 'cart'); while (w.taken(this, to, n)) yield; this.placing = { to, n, cart }; if (to === 'dock') yield* this.shove(cart, quay(to, n)); else this.airing = to; } else if (to === 'bay') this.placing = { to, n };
    for (const [i, { box, dest }] of left.entries()) {
      this.target = box; if (rack) yield* this.shove(cart, cart.near(left.slice(i).map(j => ({ ...j.box, pos: w.spot(j.dest, j.box), where: to, n: j.dest.n, by: null })), this));
      else if (to !== 'dock' && !i) yield* this.shove(cart, cart.along(to, left.map(j => w.spot(j.dest, j.box))));
      yield* this.pickUp(box, yield* this.atCart(cart, left.length - 1 - i, box, w.spot(dest, box)), 0, () => cart.items.pop());
      for (let t = 0; t < 8 && !w.clear(dest, box, this);) t += yield; yield* this.place(box, dest);
    }
    this.placing = this.airing = null;
    if (cart.floor !== cart.base) yield* w.ferry(this, cart, cart.base);
  } // they keep it for as long as there's more to move with it
  /** Fetch a box and put it where the rules said. Returns when the box is down. top: { box, dest } of a second small one, carried on top of it. */
  *carry(box, dest, top) {
    if (this.cart) yield* this.stow(); const w = this.world, need = SIZES[box.size].need, d = box.dims, loose = box.where === 'floor', rack = box.where === 'store', floor = w.level(box.pos), bay = need && w.rigs[floor][need], belt = to => to === 'up' || to === 'down';
    if (this.rig && this.rig.bay !== bay) yield* this.park(); // the gear stays on its own floor
    if (w.level(this.pos) !== floor) yield* w.travel(this, floor);
    if (!need) {
      if (top) { this.target = top.box; yield* this.rolled(top.box); yield* this.fetch(top.box); this.target = box; yield* this.rolled(box); yield* this.pile(box); }
      yield* this.rolled(box); yield* this.fetch(box); yield* this.room(top ? [box, top.box] : [box], dest.to); const f = w.floorOf?.(dest) ?? floor; if (f < 3 && f !== floor) yield* w.travel(this, f); yield* this.turnFor(dest, box); const roof = w.aloft?.(dest); if (roof) yield* w.rise(this, dest.n);
      yield* this.place(box, dest, roof, top && (() => {})); // still theirs until the one on top is off
      if (top) { yield* this.fetch(top.box, { ...top.box, where: dest.to, n: dest.n }); w.drop(box, this); this.target = top.box; yield* this.turnFor(top.dest, top.box); yield* this.place(top.box, top.dest); }
      this.placing = null; if (roof) yield* w.descend(this, dest.n); return;
    }
    if (!this.rig) yield* this.grab(bay);
    // stand square to whichever face is easier to get to. On a deck, bay or rack that's always the front
    const c = box.pos, off = GRIP + FACE + d[2] / 2, sides = loose ? [box.yaw, box.yaw + Math.PI] : [w.side(box.where, box.n, c, box.size)];
    let best = null;
    for (const yaw of sides) {
      const at = { x: c.x - Math.sin(yaw) * off, z: c.z - Math.cos(yaw) * off };
      if (loose) { if (!w.standable(at, box, this)) continue; const all = w.solids(this).filter(o => Math.hypot(o.x - c.x, o.z - c.z) > .05 || o.top !== d[1]); if (rigHits({ ...at, yaw }, all, { ...this.shape, low: true }, .01)) continue; }
      const len = Math.hypot(at.x - this.pos.x, at.z - this.pos.z);
      if (!best || len < best.len) best = { at, yaw, len };
    }
    best ||= { at: { x: c.x - Math.sin(sides[0]) * off, z: c.z - Math.cos(sides[0]) * off }, yaw: sides[0] };
    // come in from behind the stand point with the clamp already facing the load
    const away = m => ({ ...this.behind({ ...best.at, yaw: best.yaw }, m), yaw: best.yaw }), y0 = c.y - this.base;
    yield* this.raise(1.0);
    yield* this.drive(away(.12)); yield* this.scan(box); yield* this.straight(best.at, best.yaw);
    yield* this.raise(y0);
    yield* this.room([box]); // a heavy one isn't picked up until it has a place: with one in the clamp there's nowhere to wait. Not asked for any sooner, or the lift stands empty meanwhile
    w.take(box, this); this.box = box; this.rig.load = true;
    yield* this.wait(.18);
    if (!loose) { yield* this.raise(y0 + (rack ? .03 : .08)); yield* this.straight(away(belt(box.where) ? .12 : d[2] + (rack ? .16 : .3)), best.yaw); } // straight back out before it goes up: there may be a shelf over it. Not over a belt, and behind that there's little room
    yield* this.raise(HIGH);
    yield* this.turnFor(dest, box);
    const spot = w.spot(dest, box), yaw = w.side(dest.to, dest.n, spot, box.size), shelf = dest.to === 'store', stand = { ...this.behind({ ...spot, yaw }, off), yaw }, y = spot.y - this.base;
    // line up outside, bring the load to the height of the bed, then push it straight in. On a belt it comes down from above
    yield* this.drive({ ...this.behind(stand, belt(dest.to) ? .12 : d[2] + (dest.to === 'dock' ? .40 : .12)), yaw }); yield* this.raise(y + (shelf ? .03 : .08)); yield* this.straight(stand, yaw, 1.5);
    yield* this.raise(y + .004);
    this.box = null; this.rig.load = false; w.drop(box, this);
    yield* this.back(.45); yield* this.raise(1.0);
    this.placing = null;
  }
  /** Wait until a box on a belt has rolled to where it can be reached: over to this side, once the one before it is off. */
  *rolled(box) { const w = this.world; for (let t = 0; t < 8 && w.ready && ['up', 'down'].includes(box.where) && !w.ready(box);) t += yield; }
  /** Wait for places on a goods lift. to: by hand they wait near it, out of the way of the racks. */
  *room(boxes, to) { const w = this.world; if (!w.seat || w.seat(boxes)) return; const at = to && w.queue(this, to); if (at) { if (this.cart) yield* this.shove(this.cart, { x: at.x + CART.push, z: at.z, yaw: -Math.PI / 2 }); else { yield* this.walk(at); yield* this.turn(liftYaw(to)); } this.still = true; } while (!w.seat(boxes)) yield; this.still = false; this.waits = null; }
  /** Wait until there's room to put it there. */
  *turnFor(dest, box) { const w = this.world; if (w.clear) { const at = dest.to === 'dock' && !this.rig && w.queue && !w.clear(dest, box, this) && w.queue(this, 'dock' + dest.n); if (at) { yield* this.walk(at); yield* this.turn(Math.PI / 2); this.still = true; } for (let t = 0; t < 8 && !w.clear(dest, box, this);) t += yield; this.placing = dest; this.still = false; this.waits = null; } }
  start(gen) { this.busy = gen; gen.next(); }
  update(dt) {
    this.t += dt; this.pos.y += clamp(this.base - this.pos.y, -3 * dt, 3 * dt);
    if (this.aside) { if (this.aside.next(dt).done) this.aside = null; } else if (this.busy && this.busy.next(dt).done) this.busy = null;
    if (!this.busy) { this.speed = 0; this.vel.set(0, 0, 0); }
    this.pose(dt);
  }

  // ------------------------------------------------------------ body
  pose(dt) {
    const b = this.body, { surf } = this, v = surf ? 0 : this.speed, k = clamp(v / 1.3, 0, 1), local = this.vel.clone().applyAxisAngle(V(0, 1, 0), -this.yaw), dir = v > .05 ? local.clone().normalize() : V(0, 0, 1), ahead = dir.z;
    const pace = gait(v);
    this.phase += dt * v / pace.stride;
    this.gait = damp(this.gait || 0, v > .12 ? 1 : 0, 16, dt);
    // feet: planted in the world, stepping only when they must
    let stepping = SIDES.some(([s]) => this.feet[s].t < 1);
    for (const [s, x] of SIDES) {
      const f = this.feet[s], cross = Math.abs(dir.x) * .5;
      if (surf) { f.p.copy(this.out(V(x * lerp(this.spread, .12, surf), .085, x * .15 * surf))); f.yaw = this.yaw + x * .14; f.y = f.pitch = 0; f.t = 1; continue; } // carried along
      if (v > .12) {
        const g = step(this.phase + (x > 0 ? 0 : .5), pace), goal = this.out(V(x * (.085 + cross * .05) + dir.x * g.s, .085, dir.z * g.s));
        f.p.lerp(goal, 1 - Math.exp(-(14 + 110 * this.gait ** 2) * dt)); f.yaw += wrap(this.yaw + x * .07 - f.yaw) * (1 - Math.exp(-18 * dt)); f.y = g.y * k * (ahead < 0 ? .6 : 1); f.pitch = g.pitch * k * ahead * (ahead < 0 ? .4 : 1); f.t = 1;
        continue;
      }
      const goal = this.out(V(x * this.spread, .085, (x > 0 ? .03 : -.05) + SEAT * (this.seat || 0))), turned = Math.abs(wrap(this.yaw + x * .14 - f.yaw));
      if (f.t >= 1) {
        f.y = damp(f.y, 0, 18, dt); f.pitch = damp(f.pitch, 0, 18, dt);
        if (!stepping && (f.p.distanceTo(goal) > .045 || turned > .3)) { f.t = 0; f.from.copy(f.p); f.fromYaw = f.yaw; stepping = true; }
      } else {
        f.t = Math.min(1, f.t + dt / .19);
        const e = ease(f.t); f.p.lerpVectors(f.from, goal, e); f.yaw = f.fromYaw + wrap(this.yaw + x * .14 - f.fromYaw) * e; f.y = (this.gazeAt ? .025 : .055) * Math.sin(Math.PI * e); f.pitch = .25 * Math.sin(Math.PI * e);
      }
    }
    const tip = this.tip = damp(this.tip || 0, this.gazeAt && this.grip > .5 && this.want.l ? clamp((this.want.l.p.y - 1.55) / .15, 0, 1) : 0, 14, dt); // on tiptoe for the top shelf
    for (const [s] of SIDES) { const f = this.feet[s], g = b.feet[s]; g.p.copy(this.in(f.p.clone())); g.p.y = .085 + f.y + .075 * tip; g.yaw = wrap(f.yaw - this.yaw); g.pitch = f.pitch + .45 * tip; }

    const s1 = Math.cos(this.phase * 2 * Math.PI), load = this.box || this.rig || this.trolley ? 1 : 0, breath = Math.sin(this.t * 1.6);
    b.drop = lerp(.012 + .003 * breath, hips(this.phase, pace), this.gait) - .075 * tip + .33 * (this.seat || 0) + surf * (.07 + .02 * Math.sin(this.t * 2.3)); b.sit = this.seat > 0;
    // keep the weight between the feet when standing
    const mid = b.feet.l.p.clone().add(b.feet.r.p).multiplyScalar(.5 * (1 - this.gait));
    b.shift.set(mid.x + .022 * Math.sin(this.phase * 2 * Math.PI) * this.gait, 0, Math.min((mid.z - SEAT * (this.seat || 0)) * .8, this.box && !this.rig ? .01 : 1)); // not into the box they hold, with a foot still ahead in a turn
    b.lean = damp(b.lean, .55 * Math.sin(Math.PI * (this.seat || 0)) + (load && this.box && !this.rig ? -.07 : this.trolley ? .05 : .015) + (.03 * k + .09 * pace.run) * ahead, 9, dt);
    b.twist = -.22 * s1 * this.gait * ahead * (1 - .75 * load); b.roll = .045 * Math.sin(this.phase * 2 * Math.PI) * this.gait;
    b.kneeOut = damp(b.kneeOut, b.kneeWant || 0, 12, dt);
    const { act, play } = this.idle(dt), sway = Math.sin(this.t * .55) * this.calm; // from one leg to the other
    b.shift.x += .032 * sway; b.roll += .035 * sway; b.twist += .09 * Math.sin(this.t * .33) * this.calm; b.lean += (act.lean || 0) * play * (1 - Math.exp(-9 * dt)); b.drop += (act.bob || 0) * Math.abs(Math.sin(this.t * 4)) * play; b.roll += .06 * surf * Math.sin(this.t * 3.1);
    let gp = .05 * breath * .3 + .04 + (act.pitch || 0) * play, gy = (this.busy && !this.still ? 0 : .35 * Math.sin(this.t * .37) * Math.sin(this.t * .23)) * (1 - play) + (act.yaw?.(this.left) || 0) * play;
    if (this.gazeAt) { gp = clamp(Math.atan2(1.55 - b.bend * .6 - this.gazeAt.y, this.gazeAt.z + .25), 0, .95) - b.bend * .4; gy = 0; }
    this.gp = damp(this.gp || 0, gp, 7, dt); this.gy = damp(this.gy || 0, gy, 5, dt);
    b.look.copy(rot(this.gp, this.gy));

    if (this.box && !this.rig) this.palms(this.boxAt, this.box.dims);
    if (this.rig) { this.onBar(); if (this.aim) { const a = this.aimAt(this.aim), r = this.want.r; r.p.lerp(a.p, this.aim.k); r.q.slerp(a.q, this.aim.k); } } else if (surf) this.balance(); else if (this.trolley) this.onBar(CART.bar);
    for (const [s, x] of SIDES) {
      const swing = armSwing(this.phase, pace, x, this.gait * ahead), f = swing.f, n = V(-x, 0, .15).normalize();
      const p = b.shoulder(s, V()).add(swing.p), q = handTurn(s, f, n), h = b.hands[s], w = this.want[s];
      h.hang = swing.p; h.p.copy(p); h.q.copy(q); h.curl = .4; h.out = .18;
      const to = (w, g) => { h.near = g < .1 && (!!h.hang || h.near); h.hang = null; h.p.lerp(w.p, g); h.p.x += x * Math.sin(Math.PI * g) * .07; h.q.slerp(w.q, g); h.curl = lerp(h.curl, w.curl, g); h.out = lerp(h.out, w.out, g); }; // the hand swings round the outside of the thigh on its way
      const habit = play > .01 && act.hand?.(x, this.t); if (habit) { const [at, f, n, out] = habit; f.normalize(); n.normalize(); to({ p: wristFor(at, f, n), q: handTurn(s, f, n), curl: .3, out }, ease(play)); }
      if (w && this.grip > 0) to(w, this.grip);
    }
    b.solve();
    this.model.position.copy(this.pos); this.model.rotation.y = this.yaw;
    if (surf) { const arc = Math.sin(Math.PI * surf); this.model.position.copy(this.out(V(.5 * arc, CART.y * surf + .15 * arc, CART.push * surf))); } // round the side of the handle
    // whatever is held follows
    const spin = this.yaw;
    if (this.trolley) { const c = this.trolley; c.pos.x = this.pos.x + Math.sin(spin) * CART.push; c.pos.z = this.pos.z + Math.cos(spin) * CART.push; c.yaw = wrap(spin + Math.PI); c.v = this.speed; }
    if (this.rig) {
      const o = this.rig.model; o.position.copy(this.out(V(0, 0, GRIP))); o.rotation.y = spin; this.rig.mast.position.y = this.rig.y = this.rigY;
      if (this.box) { this.box.pos.copy(this.out(V(0, 0, GRIP + FACE + this.box.dims[2] / 2))); this.box.pos.y = this.pos.y + this.rigY; this.box.yaw = spin; }
    } else if (this.box) { this.box.pos.copy(this.out(this.boxAt.clone())); this.box.pos.y -= this.box.dims[1] / 2; this.box.yaw = spin; }
    if (this.stack) { const { box, on } = this.stack; box.pos.copy(on.pos); box.pos.y += on.dims[1]; box.yaw = on.yaw; }
  }
  /** Standing about with empty hands: relaxed, and now and then one of their habits. In the lift there's no room for those. */
  idle(dt) {
    const free = !this.box && !this.rig && !this.trolley && !this.seat && this.speed < .05 && !this.aside && (!this.busy || !!this.still || !!this.trip), fidget = free && !this.trip;
    this.calm = damp(this.calm, free ? 1 : 0, free ? 2 : 8, dt); this.left = fidget ? this.left - dt : 0;
    if (this.left < -this.pause) { this.act = this.late && Math.random() < .5 ? DANCE : HABITS[Math.floor(Math.random() * HABITS.length)]; this.left = this.act.T * (.8 + Math.random() * .4); this.pause = 3 + Math.random() * 9; }
    this.play = damp(this.play, this.left > 0 ? 1 : 0, this.left > 0 ? 5 : 8, dt); return this;
  }
}
export const _test = { REACH, GRIP, FACE, F_DOWN, Quaternion };

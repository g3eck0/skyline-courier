// Someone who walks the garage floor and carries boxes. Choreography is a generator, one yield per frame.
import { Vector3, Quaternion, MathUtils } from 'three';
import { Body, SIDES, rot, handTurn, wristFor, step } from './body.js';
import { findPath } from './nav.js';
import { SIZES } from './sim.js';

const V = (x, y, z) => new Vector3(x, y, z), { damp, clamp, lerp } = MathUtils;
const ease = t => t * t * (3 - 2 * t), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HOLD_Z = .215, HOLD_Y = 1.06;       // carried box: gap to the chest, centre height
const REACH = .33;                         // body centre to the near face of a box being lifted
const GRIP = .42, FACE = .637, HIGH = 1.4; // rig: body to handle, handle to load, travelling height
const F_DOWN = V(0, -1, 0);

export class Worker {
  constructor(id, model, world, at) {
    this.id = id; this.world = world; this.body = new Body(model); this.model = model;
    this.pos = V(at.x, 0, at.z); this.yaw = at.yaw || 0; this.vel = V(); this.speed = 0; this.phase = 0; this.t = Math.random() * 9;
    this.walkRate = 1; this.handRate = 1.2;
    this.box = null; this.rig = null; this.busy = null;
    this.boxAt = V();                      // held box centre, body space
    this.rigY = 1.0;                       // load bottom
    this.grip = 0;                         // 0 arms free, 1 hands where `want` says
    this.want = { l: null, r: null };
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
    const from = this.yaw, T = Math.max(.12, Math.abs(d) / (this.rig ? 2.6 : 6.5));
    for (let t = 0; t < T;) { t += yield; this.yaw = from + d * ease(Math.min(1, t / T)); }
    this.yaw = wrap(yaw);
  }
  *walk(to, face = null) {
    let path = null, stuck = 0, tight = false;
    const wide = this.box && !this.rig ? .43 : .37;
    while (!path) {
      path = findPath(this.pos, to, this.world.solids(this), wide);
      if (!path) { path = findPath(this.pos, to, this.world.solids(this), .29); tight = !!path; } // squeezing through: short steps
      if (!path) { if ((stuck += yield) > 3) path = [to]; }
    }
    const top = (tight ? 1.5 : 2.7) * this.walkRate * (this.rig?.load ? .72 : this.box ? .86 : 1);
    for (let i = 0; i < path.length; i++) {
      const p = path[i], last = i === path.length - 1, from = i ? path[i - 1] : this.pos.clone(), next = path[i + 1];
      const sharp = next && Math.abs(wrap(Math.atan2(next.x - p.x, next.z - p.z) - Math.atan2(p.x - from.x, p.z - from.z))) > .5; // slow for corners, or the leading foot clips them
      for (;;) {
        const dt = yield, dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d < (last ? .006 : .06)) break;
        const goal = this.world.yields(this) ? 0 : last ? Math.min(top, .10 + d * 2.6) : sharp ? Math.min(top, .5 + d * 2.6) : top;
        this.speed = damp(this.speed, goal, goal < this.speed ? 22 : 7, dt);
        const go = Math.min(d, this.speed * dt), want = face === null ? Math.atan2(dx, dz) : face;
        this.vel.set(dx / d, 0, dz / d).multiplyScalar(this.speed);
        this.pos.x += dx / d * go; this.pos.z += dz / d * go;
        const near = last && d < .25 && face === null; // don't spin on the spot over the last few centimetres
        if (!near) this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-(this.rig ? 5 : 11) * dt));
      }
    }
    this.pos.set(to.x, 0, to.z);
    this.speed = 0; this.vel.set(0, 0, 0);
  }
  *wait(T, f) { for (let t = 0; t < T;) { t += yield; f?.(Math.min(1, t / T)); } }

  // ------------------------------------------------------------ by hand
  /** Palms flat on the sides of a box centred at c (body space). back slides them towards the body, off the box. */
  palms(c, dims, gap = 0, back = 0, lift = 0) {
    const tilt = clamp((c.y - .25) * .8, 0, .5), f = V(0, -.62 + tilt, .78 + tilt * .5).normalize(); // wrists stay behind the box
    for (const [k, s] of SIDES) {
      const n = V(-s, 0, 0), at = V(s * dims[0] / 2, c.y - dims[1] * .06 + lift, c.z - dims[2] / 2 + .05 - back);
      this.want[k] = { p: wristFor(at, f, n, gap), q: handTurn(k, f, n), curl: .06, out: .55 };
    }
  }
  *pickUp(box, from) { // from: where its centre is, body space
    const d = box.dims, clear = .20, T = 1 / this.handRate;
    this.gazeAt = from.clone(); this.spread = Math.max(.17, d[0] / 2 - .02); this.body.kneeWant = clamp(d[0] * 1.25, .4, .8);
    if (from.y < .4) yield* this.wait(.16 * T);
    yield* this.wait(.42 * T, t => { this.palms(from, d, .05 - .02 * t, clear, .05 * (1 - t)); this.grip = ease(t); });
    yield* this.wait(.24 * T, t => this.palms(from, d, .03, clear * (1 - ease(t))));
    yield* this.wait(.10 * T, t => this.palms(from, d, .03 * (1 - t)));
    this.world.take(box, this); this.box = box; this.boxAt.copy(from);
    const hold = V(0, HOLD_Y + d[1] * .1, HOLD_Z + d[2] / 2), rise = Math.max(.1, hold.y - from.y);
    // straight up past the knees first, then in to the chest
    yield* this.wait((.30 + .42 * rise) * T, t => { const e = ease(t); this.boxAt.set(0, lerp(from.y, hold.y, e), lerp(from.z, hold.z, ease(clamp((e - .45) / .55, 0, 1)))); this.palms(this.boxAt, d); });
    this.gazeAt = null; this.spread = .115; this.body.kneeWant = 0;
  }
  *putDown(to) { // to: body space centre
    const box = this.box, d = box.dims, T = 1 / this.handRate, a = this.boxAt.clone(), over = V(0, Math.max(to.y + .07, Math.min(a.y, to.y + .16)), to.z), clear = .20;
    this.gazeAt = to.clone(); this.spread = .16; this.body.kneeWant = .15;
    yield* this.wait(.40 * T, t => { const e = ease(t); this.boxAt.set(0, lerp(a.y, over.y, ease(clamp(e * 1.6 - .6, 0, 1))), lerp(a.z, over.z, ease(clamp(e * 1.25, 0, 1)))); this.palms(this.boxAt, d); });
    yield* this.wait(.22 * T, t => { this.boxAt.lerpVectors(over, to, ease(t)); this.palms(this.boxAt, d); });
    this.box = null; this.world.drop(box, this);
    yield* this.wait(.07 * T, t => this.palms(to, d, .02 * t));
    yield* this.wait(.22 * T, t => this.palms(to, d, .02, clear * ease(t)));
    this.gazeAt = null; this.spread = .115; this.body.kneeWant = 0;
    yield* this.wait(.26 * T, t => { this.grip = 1 - ease(t); });
  }

  // ------------------------------------------------------------ with the clamp
  onBar() { const f = V(0, -.30, .954), n = V(0, -.954, -.30); for (const [k, s] of SIDES) this.want[k] = { p: wristFor(V(s * .155, 1.038, GRIP), f, n), q: handTurn(k, f, n), curl: .62, out: .35 }; }
  *grab(rig) {
    const p = rig.home;
    yield* this.walk({ x: p.x, z: p.z - GRIP }); yield* this.turn(0);
    yield* this.wait(.35, t => { this.onBar(); this.grip = ease(t); });
    this.rig = rig; rig.by = this; this.rigY = rig.y;
    yield* this.back(.55);
  }
  *park() {
    const rig = this.rig, p = rig.home;
    yield* this.walk({ x: p.x, z: p.z - GRIP - .55 }, 0); yield* this.turn(0);
    yield* this.walk({ x: p.x, z: p.z - GRIP }, 0);
    this.rig = null; rig.by = null;
    yield* this.wait(.3, t => { this.grip = 1 - ease(t); });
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
    this.pos.set(to.x, 0, to.z); this.speed = 0; this.vel.set(0, 0, 0);
  }
  *raise(y) { const a = this.rigY, T = Math.abs(y - a) / (1.5 * this.handRate); if (T > .02) yield* this.wait(T, t => { this.rigY = lerp(a, y, ease(t)); }); }

  // ------------------------------------------------------------ whole jobs
  /** Fetch a box and put it where the rules said. Returns when the box is down. */
  *carry(box, dest) {
    const w = this.world, need = SIZES[box.size].need, d = box.dims, off = need ? GRIP + FACE + d[2] / 2 : REACH + d[2] / 2;
    if (need) {
      const rig = w.rigs[need];
      if (this.rig !== rig) { if (this.rig) yield* this.park(); if (rig.by && w.layby) yield* this.walk(w.layby(this)); while (rig.by) yield; rig.by = this; yield* this.grab(rig); }
    } else if (this.rig) yield* this.park();
    // stand square to whichever face is easier to get to
    const c = box.pos, sides = box.lane === undefined ? [box.yaw, box.yaw + Math.PI] : [-Math.PI / 2];
    let best = null;
    for (const yaw of sides) {
      const at = { x: c.x - Math.sin(yaw) * off, z: c.z - Math.cos(yaw) * off };
      if (!w.standable(at, box, this)) continue;
      const len = Math.hypot(at.x - this.pos.x, at.z - this.pos.z);
      if (!best || len < best.len) best = { at, yaw, len };
    }
    best ||= { at: { x: c.x - Math.sin(sides[0]) * off, z: c.z - Math.cos(sides[0]) * off }, yaw: sides[0] };
    if (need) { // come in from behind the stand point with the clamp already facing the load
      yield* this.raise(1.0);
      yield* this.walk(best.at); yield* this.turn(best.yaw);
      yield* this.raise(c.y);
      w.take(box, this); this.box = box; this.rig.load = true;
      yield* this.wait(.18);
      yield* this.raise(HIGH);
      yield* this.turn(Math.PI / 2, Math.cos(best.yaw) < -.5 ? 1 : Math.sin(best.yaw) < -.5 ? 1 : 0);
    } else {
      yield* this.walk(best.at); yield* this.turn(best.yaw);
      yield* this.pickUp(box, V(0, c.y + d[1] / 2, REACH + d[2] / 2));
      if (box.lane !== undefined) yield* this.back(.25);
    }
    if (w.clear) { for (let t = 0; t < 8 && !w.clear(dest, box, this);) t += yield; this.placing = dest; }
    let spot = w.spot(dest, box);
    const stand = { x: spot.x - off, z: spot.z };
    yield* this.walk(stand, need ? Math.PI / 2 : null); yield* this.turn(Math.PI / 2);
    if (need) {
      yield* this.raise(spot.y + .004);
      this.box = null; this.rig.load = false; w.drop(box, this);
      yield* this.back(.35); yield* this.raise(1.0);
    } else yield* this.putDown(V(0, spot.y + d[1] / 2, REACH + d[2] / 2));
    this.placing = null;
  }
  start(gen) { this.busy = gen; gen.next(); }
  update(dt) {
    this.t += dt;
    if (this.busy && this.busy.next(dt).done) this.busy = null;
    if (!this.busy) { this.speed = 0; this.vel.set(0, 0, 0); }
    this.pose(dt);
  }

  // ------------------------------------------------------------ body
  pose(dt) {
    const b = this.body, v = this.speed, k = clamp(v / 1.3, 0, 1), local = this.vel.clone().applyAxisAngle(V(0, 1, 0), -this.yaw), dir = v > .05 ? local.clone().normalize() : V(0, 0, 1), ahead = dir.z;
    const stride = .5 + .42 * v;
    this.phase += dt * v / stride;
    this.gait = damp(this.gait || 0, v > .12 ? 1 : 0, 16, dt);
    // feet: planted in the world, stepping only when they must
    let stepping = SIDES.some(([s]) => this.feet[s].t < 1);
    for (const [s, x] of SIDES) {
      const f = this.feet[s], cross = Math.abs(dir.x) * .5;
      if (v > .12) {
        const g = step(this.phase + (x > 0 ? 0 : .5), stride), goal = this.out(V(x * (.085 + cross * .05) + dir.x * g.s, .085, dir.z * g.s));
        f.p.lerp(goal, 1 - Math.exp(-(12 + 30 * k) * dt)); f.yaw += wrap(this.yaw + x * .07 - f.yaw) * (1 - Math.exp(-18 * dt)); f.y = g.y * k; f.pitch = g.pitch * k * ahead; f.t = 1;
        continue;
      }
      const goal = this.out(V(x * this.spread, .085, x > 0 ? .03 : -.05)), turned = Math.abs(wrap(this.yaw + x * .14 - f.yaw));
      if (f.t >= 1) {
        f.y = damp(f.y, 0, 18, dt); f.pitch = damp(f.pitch, 0, 18, dt);
        if (!stepping && (f.p.distanceTo(goal) > .045 || turned > .3)) { f.t = 0; f.from.copy(f.p); f.fromYaw = f.yaw; stepping = true; }
      } else {
        f.t = Math.min(1, f.t + dt / .19);
        const e = ease(f.t); f.p.lerpVectors(f.from, goal, e); f.yaw = f.fromYaw + wrap(this.yaw + x * .14 - f.fromYaw) * e; f.y = (this.gazeAt ? .025 : .055) * Math.sin(Math.PI * e); f.pitch = .25 * Math.sin(Math.PI * e);
      }
    }
    for (const [s] of SIDES) { const f = this.feet[s], g = b.feet[s]; g.p.copy(this.in(f.p.clone())); g.p.y = .085 + f.y; g.yaw = wrap(f.yaw - this.yaw); g.pitch = f.pitch; }

    const c2 = Math.cos(this.phase * 4 * Math.PI), s1 = Math.sin(this.phase * 2 * Math.PI + .6), load = this.box || this.rig ? 1 : 0, breath = Math.sin(this.t * 1.6);
    b.drop = .028 + this.gait * (.018 + .016 * c2) + .004 * breath * (1 - this.gait);
    // keep the weight between the feet when standing
    const mid = b.feet.l.p.clone().add(b.feet.r.p).multiplyScalar(.5 * (1 - this.gait));
    b.shift.set(mid.x + .018 * Math.sin(this.phase * 2 * Math.PI) * this.gait, 0, mid.z * .8);
    b.lean = damp(b.lean, (load && this.box && !this.rig ? -.07 : .015) + .055 * k * ahead, 9, dt);
    b.twist = .16 * s1 * this.gait * (1 - .75 * load); b.roll = .03 * Math.sin(this.phase * 2 * Math.PI) * this.gait;
    b.kneeOut = damp(b.kneeOut, b.kneeWant || 0, 12, dt);
    let gp = .05 * breath * .3 + .04, gy = this.busy ? 0 : .35 * Math.sin(this.t * .37) * Math.sin(this.t * .23);
    if (this.gazeAt) { gp = clamp(Math.atan2(1.55 - b.bend * .6 - this.gazeAt.y, this.gazeAt.z + .25), 0, .95) - b.bend * .4; gy = 0; }
    this.gp = damp(this.gp || 0, gp, 7, dt); this.gy = damp(this.gy || 0, gy, 5, dt);
    b.look.copy(rot(this.gp, this.gy));

    if (this.box && !this.rig) this.palms(this.boxAt, this.box.dims);
    if (this.rig) this.onBar();
    const bob = (.016 * c2 * this.gait) - .0;
    for (const [s, x] of SIDES) {
      const swing = -x * s1 * this.gait * (.10 + .10 * k), f = V(0, -1, .22 + swing * 1.4).normalize(), n = V(-x, 0, .15).normalize();
      const p = V(x * (.262 + .012 * k), .885 + Math.abs(swing) * .25 + bob, .055 + swing * 1.5), q = handTurn(s, f, n), h = b.hands[s], w = this.want[s];
      if (w && this.grip > 0) {
        // swing the hand round the outside of the thigh on its way
        const g = this.grip, wide = Math.sin(Math.PI * g) * .07;
        h.p.lerpVectors(p, w.p, g); h.p.x += x * wide; h.q.copy(q).slerp(w.q, g); h.curl = lerp(.4, w.curl, g); h.out = lerp(.18, w.out, g);
      } else { h.p.copy(p); h.q.copy(q); h.curl = .4; h.out = .18; }
    }
    b.solve();
    this.model.position.copy(this.pos); this.model.rotation.y = this.yaw;
    // whatever is held follows
    const spin = this.yaw;
    if (this.rig) {
      const o = this.rig.model; o.position.copy(this.out(V(0, 0, GRIP))); o.rotation.y = spin; this.rig.mast.position.y = this.rig.y = this.rigY;
      if (this.box) { this.box.pos.copy(this.out(V(0, 0, GRIP + FACE + this.box.dims[2] / 2))); this.box.pos.y = this.rigY; this.box.yaw = spin; }
    } else if (this.box) { this.box.pos.copy(this.out(this.boxAt.clone())); this.box.pos.y -= this.box.dims[1] / 2; this.box.yaw = spin; }
  }
}
export const _test = { REACH, GRIP, FACE, F_DOWN, Quaternion };

// A jointed person posed from the hands and feet. Model space: facing +z, y up, left hand at +x.
import { Vector3, Quaternion, Matrix4, MathUtils } from 'three';

const V = (x, y, z) => new Vector3(x, y, z), X = V(1, 0, 0), Y = V(0, 1, 0);
const { clamp, lerp, smoothstep } = MathUtils;
const PARENT = { spine: 'pelvis', chest: 'spine', head: 'chest', arm: 'chest', fore: 'arm', hand: 'fore', fing: 'hand', thumb: 'hand', leg: 'pelvis', shin: 'leg', foot: 'shin' };
export const SIDES = [['l', 1], ['r', -1]];
export const rot = (x = 0, y = 0, z = 0) => new Quaternion().setFromAxisAngle(Y, y).multiply(new Quaternion().setFromAxisAngle(X, x)).multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), z));

const m4 = new Matrix4(), t1 = V(), t2 = V(), t3 = V();
/** Rotation whose first axis is a and whose second lies towards b. */
function frame(a, b, out = new Quaternion()) {
  t1.copy(a).normalize(); t3.crossVectors(t1, b).normalize(); t2.crossVectors(t3, t1);
  return out.setFromRotationMatrix(m4.makeBasis(t1, t2, t3));
}
const DOWN = V(0, -1, 0), AHEAD = V(0, 0, 1), REST_LIMB = frame(DOWN, AHEAD).invert();
const REST_HAND = { l: frame(DOWN, V(-1, 0, 0)).invert(), r: frame(DOWN, V(1, 0, 0)).invert() };
/** Turn of a hand whose fingers point along f with the palm facing n. */
export const handTurn = (side, f, n) => frame(f, n).multiply(REST_HAND[side]);
const PALM = .083, THICK = .0175;
/** Wrist position that puts the palm flat on a contact point. */
export const wristFor = (contact, f, n, gap = 0) => contact.clone().addScaledVector(f, -PALM).addScaledVector(n, -THICK - gap);

export class Body {
  constructor(root) {
    this.root = root;
    this.bones = {};
    root.updateMatrixWorld(true);
    const inv = root.matrixWorld.clone().invert(), m = new Matrix4(), s = V();
    root.traverse(o => {
      if (!o.isBone) return;
      const b = { o, pos: V(), q: new Quaternion(), turn: new Quaternion(), at: V() };
      m.multiplyMatrices(inv, o.matrixWorld).decompose(b.pos, b.q, s);
      this.bones[o.name.replace(/_\d+$/, '')] = b; // the loader numbers repeated names
    });
    for (const n in this.bones) {
      const [k, side] = n.split('_'), up = PARENT[k];
      this.bones[n].up = up ? this.bones[this.bones[`${up}_${side}`] ? `${up}_${side}` : up] : null;
    }
    // pose inputs
    this.drop = 0; this.shift = V(); this.lean = 0; this.twist = 0; this.roll = 0; this.pitchPelvis = 0; this.look = new Quaternion(); this.bend = 0; this.sit = false;
    this.feet = { l: { p: V(.11, .085, 0), yaw: .12, pitch: 0 }, r: { p: V(-.11, .085, 0), yaw: -.12, pitch: 0 } };
    this.hands = { l: { p: V(.25, .88, .03), q: new Quaternion(), curl: .35, out: .2 }, r: { p: V(-.25, .88, .03), q: new Quaternion(), curl: .35, out: .2 } };
    this.kneeOut = 0;
  }
  set(name, turn) { const b = this.bones[name]; b.turn.copy(turn); if (b.up) b.at.copy(b.pos).sub(b.up.pos).applyQuaternion(b.up.turn).add(b.up.at); return b; }
  /** Pelvis, spine and chest for a given amount of squat: 0 upright, 1 right down. */
  trunk(b) {
    const g = this.bones.pelvis;
    g.at.copy(g.pos).add(this.shift);
    g.at.y -= this.drop + b * .54;
    g.at.z -= b * .17;
    const p = this.lean + b * 1.2;
    this.set0('pelvis', rot(p * .42 + this.pitchPelvis, this.twist * .35, this.roll));
    this.set('spine', rot(p * .74 + this.pitchPelvis * .5, 0, 0));
    this.set('chest', rot(p, -this.twist * .6, -this.roll * .5));
  }
  set0(name, turn) { this.bones[name].turn.copy(turn); }
  shoulder(side, out) { const b = this.bones['arm_' + side], c = this.bones.chest; return out.copy(b.pos).sub(c.pos).applyQuaternion(c.turn).add(c.at); }
  limb(a, b, end, target, pole) {
    const A = this.bones[a], B = this.bones[b], E = this.bones[end], l1 = A.pos.distanceTo(B.pos), l2 = B.pos.distanceTo(E.pos);
    this.set(a, A.turn); // joint position from the parent
    const d = V().copy(target).sub(A.at), len = clamp(d.length(), .12, (l1 + l2) * .9985);
    this.stretch = Math.max(this.stretch, d.length() - len);
    d.normalize();
    const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), c = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1);
    const u = d.clone().multiplyScalar(c).addScaledVector(side, Math.sqrt(1 - c * c)), mid = A.at.clone().addScaledVector(u, l1), tip = A.at.clone().addScaledVector(d, len);
    return { u, w: tip.sub(mid).normalize(), side };
  }
  solve() {
    // squat only as far as the hands need: least bend that brings both shoulders within reach
    const s = V(), far = b => { this.trunk(b); return Math.max(...SIDES.map(([k]) => this.shoulder(k, s).distanceTo(this.hands[k].p))); };
    let b = 0;
    if (!this.sit && far(0) > .515) { let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { b = (lo + hi) / 2; if (far(b) > .515) lo = b; else hi = b; } b = hi; }
    this.bend = b;
    this.trunk(b);
    if (!this.sit) { // long strides lower the hips, so the back foot can stay on the ground
      const P = this.bones.pelvis;
      let low = 0;
      for (const [k] of SIDES) { const l = this.bones['leg_' + k], h = V().copy(l.pos).sub(P.pos).applyQuaternion(P.turn).add(P.at), f = this.feet[k].p; low = Math.max(low, h.y - f.y - Math.sqrt(Math.max(.04, .842 ** 2 - (h.x - f.x) ** 2 - (h.z - f.z) ** 2))); }
      this.sink = low; this.shift.y = -low; this.trunk(b); this.shift.y = 0;
    }
    this.stretch = 0;
    this.set('head', this.look.clone().premultiply(rot(this.lean * .3 + b * .42)));
    for (const [k, x] of SIDES) {
      const f = this.feet[k], pole = this.sit ? V(x * .25, .6, 1) : V(x * (.10 + this.kneeOut + b * .25), .0, 1).normalize();
      if (!this.sit) pole.applyQuaternion(rot(0, f.yaw * .5));
      const leg = this.limb('leg_' + k, 'shin_' + k, 'foot_' + k, f.p, pole);
      this.stretch = 0; // only arms count
      this.set('leg_' + k, frame(leg.u, leg.side).multiply(REST_LIMB));
      this.set('shin_' + k, frame(leg.w, leg.side).multiply(REST_LIMB));
      this.set('foot_' + k, rot(f.pitch, f.yaw));
      const h = this.hands[k], before = this.armShort || 0, arm = this.limb('arm_' + k, 'fore_' + k, 'hand_' + k, h.p, V(x * h.out, -.35, -1).normalize());
      this.armShort = k === 'l' ? this.stretch : Math.max(before, this.stretch);
      const back = arm.side.clone().negate(); // elbows point behind, so the arm's front is the other way
      this.set('arm_' + k, frame(arm.u, back).multiply(REST_LIMB));
      const fore = frame(arm.w, back).multiply(REST_LIMB);
      // share the wrist's twist with the forearm, as a real one does
      const rel = fore.clone().invert().multiply(h.q), tw = new Quaternion(0, rel.y, 0, rel.w).normalize();
      this.set('fore_' + k, fore.multiply(new Quaternion().slerp(tw, .5)));
      this.set('hand_' + k, h.q);
      const curl = h.q.clone().multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), -x * h.curl * 1.5));
      this.set('fing_' + k, curl);
      this.set('thumb_' + k, h.q.clone().multiply(new Quaternion().setFromAxisAngle(V(0, 0, 1), -x * h.curl * .4)));
    }
    this.stretch = this.armShort;
    const q = new Quaternion();
    for (const n in this.bones) {
      const { o, up, turn, at, q: r } = this.bones[n];
      if (up) o.quaternion.copy(q.copy(up.turn).multiply(up.q).invert()).multiply(turn).multiply(r);
      else { o.position.copy(at); o.quaternion.copy(turn).multiply(r); if (o.parent) { q.copy(o.parent.quaternion).invert(); } }
    }
  }
}

/** Walk cycle for one foot: ground offset along the direction of travel in strides, height and pitch. */
export function step(phase, stride) {
  const p = ((phase % 1) + 1) % 1, stance = .60;
  if (p < stance) { const t = p / stance; return { s: stride * stance * (.5 - t), y: .045 * smoothstep(t, .72, 1), pitch: lerp(-.22, 0, smoothstep(t, 0, .18)) + .5 * smoothstep(t, .7, 1) }; }
  const t = (p - stance) / (1 - stance), e = t * t * (3 - 2 * t);
  return { s: stride * stance * (e - .5), y: .045 * (1 - t) + .085 * Math.sin(Math.PI * t), pitch: lerp(.5, -.22, e) };
}

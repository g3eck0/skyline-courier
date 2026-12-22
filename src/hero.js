// The courier: a jointed model animated by a few sine waves.
import { MathUtils } from 'three';

const damp = MathUtils.damp;

export class Hero {
  constructor(model) {
    this.root = model;
    this.j = {};
    model.traverse(o => { if (o.name.startsWith('hero_')) this.j[o.name.slice(5)] = o; });
    this.hip = this.j.pelvis.position.y = 0.955;
    this.phase = 0;
    this.gait = 0;
    this.hold = 0;
    this.sway = 0;
    this.t = 0;
  }

  /** speed in m/s, carrying 0/1, turn = yaw rate, tap = hand raised to the wrist screen */
  animate(dt, speed, carrying = 0, turn = 0, tap = 0) {
    const j = this.j;
    this.t += dt;
    this.gait = damp(this.gait, Math.min(1.5, speed / 5), 10, dt);
    this.hold = damp(this.hold, carrying, 12, dt);
    this.tap = damp(this.tap || 0, tap, 8, dt);
    this.phase += dt * (4.5 + 5.2 * this.gait) * Math.min(1, speed);
    const g = this.gait, run = Math.min(1, g), idle = 1 - run, p = this.phase, s = Math.sin(p), c = Math.cos(p), br = Math.sin(this.t * 1.7);

    j.pelvis.position.y = this.hip - 0.035 * run - 0.012 * idle + Math.abs(c) * 0.055 * run;
    j.pelvis.rotation.set(0.10 * run, 0.16 * s * run, 0.03 * c * run + 0.03 * idle);
    for (const [side, k] of [['l', 1], ['r', -1]]) {
      const S = s * k, C = c * k;
      j['leg_' + side].rotation.set(-0.82 * S * Math.min(1.15, g) - 0.18 * run + (k > 0 ? 0.03 : -0.06) * idle, 0, k * 0.055 * idle);
      j['shin_' + side].rotation.x = run * (0.28 + 1.15 * Math.max(0, C) * Math.min(1.1, g)) + (k > 0 ? 0.03 : 0.12) * idle;
      j['foot_' + side].rotation.x = run * (0.32 * Math.max(0, -S) - 0.1) - 0.06 * idle;
      const free = 1 - this.hold;
      j['arm_' + side].rotation.set(free * (0.75 * S * run * Math.min(1.1, g) + 0.04 * idle) - this.hold * 0.62, 0, k * (0.17 * free + 0.07 * run * free + 0.05 * this.hold));
      j['fore_' + side].rotation.x = -free * (1.25 * run + 0.22 * idle + 0.02 * br) - this.hold * 0.95;
      j['fore_' + side].rotation.y = 0;
    }
    if (this.tap > 0.01) { // left wrist comes up, right hand works the screen
      const k = this.tap * (1 - this.hold) * idle;
      j.arm_l.rotation.x -= 0.75 * k; j.fore_l.rotation.x -= 1.05 * k; j.fore_l.rotation.y -= 0.7 * k;
      j.arm_r.rotation.x -= 0.65 * k; j.fore_r.rotation.x -= (1.15 + 0.08 * Math.sin(this.t * 9)) * k; j.fore_r.rotation.y += 0.75 * k;
      j.head.rotation.x += 0.3 * k;
    }
    j.torso.rotation.set(0.13 * run * g + 0.012 * br * idle - 0.08 * this.hold, -0.3 * s * run * (1 - 0.6 * this.hold), MathUtils.clamp(-turn * 0.05, -0.18, 0.18));
    j.head.rotation.set(-0.16 * run + 0.02 * br + 0.28 * this.tap * idle, 0.16 * s * run + 0.12 * Math.sin(this.t * 0.45) * idle, 0);
    this.sway = damp(this.sway, -0.75 * run * Math.min(1.3, g), 5, dt);
    j.tail.rotation.set(-this.sway * 0.9 + 0.12 * Math.abs(c) * run + 0.03 * Math.sin(this.t * 2.1), 0, 0.22 * s * run + 0.05 * Math.sin(this.t * 1.3));
  }
}

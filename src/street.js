// People and cars that only pass by. Nothing here touches the game's rules.
import * as THREE from 'three';
import { Body, SIDES, handTurn, wristFor, rot, gait, step, hips, armSwing } from './body.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), WALK_Z = 4.05, SPAN = 46, STOOLS = [14.9, 17.1, 18.2];
const PAINT = [[.70, .74, .80], [.04, .16, .28], [.80, .28, .04], [.55, .60, .68]];

export function createStreet(gfx, dressUp) {
  const { scene, models, time } = gfx, walkers = [], diners = [], cars = [];
  for (let i = 0; i < 5; i++) { // all one way at one pace, so umbrellas never meet
    const b = new Body(dressUp('person', 1 + i, ['hood', 'crop', 'cap'][i % 3])), brolly = false;
    if (brolly) { const u = models.umbrella.clone(); u.position.set(-.25, 1.14, .25); u.rotation.x = .08; b.root.add(u); }
    b.root.rotation.y = Math.PI / 2;
    walkers.push({ b, brolly, x: -23 + i * SPAN / 5 + (i % 2) * 2.2, walk: i * .37, small: .9 + (i * 7 % 5) * .025 });
    b.root.scale.setScalar(walkers[i].small);
  }
  STOOLS.forEach((x, i) => {
    const b = new Body(dressUp('person', 2 + i, ['crop', 'hood', 'cap'][i]));
    b.root.position.set(x, -.15, -4.93); b.root.rotation.y = Math.PI; b.sit = true; b.drop = .10; b.lean = .16 + i * .05;
    for (const [k, s] of SIDES) {
      b.feet[k] = { p: V(s * .13, .085, .30), yaw: s * .15, pitch: 0 };
      const f = V(-s * .45, 0, .9).normalize(), n = V(0, -1, 0); b.hands[k] = { p: wristFor(V(s * .16, 1.222, .40), f, n), q: handTurn(k, f, n), curl: .25, out: .8 };
    }
    diners.push({ b, seed: i * 2.1 });
  });
  const car = i => {
    const o = models.car.clone(), own = {};
    o.traverse(m => { if (m.isMesh && m.material.name === 'paint_body') { own.m ||= m.material.clone(); own.m.color.setRGB(...PAINT[i % PAINT.length]).multiplyScalar(own.m.userData.tint); m.material = own.m; } });
    scene.add(o); return o;
  };
  car(3).position.set(-9.4, -.32, 6.6); // parked at the kerb
  for (let i = 0; i < 3; i++) cars.push({ o: car(i), x: -60 + i * 47, dir: i % 2 ? -1 : 1, v: 8 + i * 1.3 });
  const train = models.monorail; scene.add(train); let tx = -30;
  return {
    walkers, diners, cars,
    update(dt) {
      const T = time.value;
      for (const w of walkers) {
        w.x += 1.15 * dt; if (w.x > SPAN / 2 + 2) w.x -= SPAN;
        w.b.root.position.set(w.x, -.04, WALK_Z); w.b.root.visible = gfx.camera.position.distanceTo(w.b.root.position) > 4.5; // never in front of a close-up
        const v = 1.15 / w.small, pace = gait(v), b = w.b; w.walk += dt * v / pace.stride;
        for (const [k, s] of SIDES) {
          const g = step(w.walk + (s > 0 ? 0 : .5), pace), arm = armSwing(w.walk, pace, s), h = b.hands[k];
          b.feet[k] = { p: V(s * .1, .085 + g.y, g.s), yaw: s * .06, pitch: g.pitch };
          if (w.brolly && k === 'r') { const f = V(.15, .1, 1).normalize(), n = V(1, 0, -.15).normalize(); h.p = wristFor(V(-.259, 1.14, .25), f, n); h.q = handTurn(k, f, n); h.curl = .95; h.out = .35; }
          else { h.hang = arm.p; h.q = handTurn(k, arm.f, V(-s, 0, .1).normalize()); h.curl = .3; }
        }
        b.drop = hips(w.walk, pace); b.twist = -.2 * Math.cos(w.walk * 6.283); b.roll = .045 * Math.sin(w.walk * 6.283); b.shift.x = .02 * Math.sin(w.walk * 6.283); b.lean = .04; b.look = rot(.10, Math.sin(T * .4 + w.small * 90) * .25); b.solve();
      }
      for (const d of diners) { d.b.look = rot(.12 + Math.max(0, Math.sin(T * .7 + d.seed)) * .22, Math.sin(T * .31 + d.seed) * .45); d.b.solve(); }
      tx += dt * 13; if (tx > 190) tx = -150; train.position.set(tx, 11, -13.2);
      for (const c of cars) {
        c.x += c.dir * c.v * dt; if (Math.abs(c.x) > 72) c.x = -c.dir * 72;
        c.o.position.set(c.x, .25 + Math.sin(T * 1.6 + c.v) * .04, c.dir > 0 ? 10.4 : 13.0); c.o.rotation.y = c.dir > 0 ? 0 : Math.PI;
      }
    },
  };
}

// Rain, steam, sparks, dust, light shafts and air traffic.
import * as THREE from 'three';
import { FRONT } from './layout.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const FADE = 'float haze = exp(-0.012 * max(length(mv.xyz) - uNear, 0.0));';

function rain(n, near) {
  const p = new Float32Array(n * 6), k = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = rnd(-24, 36), z = rnd(-24, 17 + FRONT), y = rnd(0, 24), r = Math.random(); p.set([x, y, z, x, y, z], i * 6); k.set([r, 0, r, 1], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('k', new THREE.BufferAttribute(k, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, amount: { value: 0 }, top: { value: 3.8 }, uFlash: { value: 0 }, uNear: near },
    vertexShader: `attribute vec2 k; uniform float t, amount, top, uNear; varying float a;
      void main() { vec3 p = position; float v = 13.0 + k.x * 5.0; p.y = mod(p.y - t * v, 24.0) - 0.15; p += vec3(0.035, 0.42, 0.01) * k.y * (0.8 + amount * 0.5); p.x += (p.y) * 0.05;
        a = k.x < amount ? 1.0 : 0.0; if (p.x > -7.6 && p.x < 7.6 && p.z > -5.6 && p.z < ${(1.95 + FRONT).toFixed(2)} && p.y < top + 0.5) a = 0.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); ${FADE} a *= haze * (0.35 + 0.65 * k.y); gl_Position = a > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'varying float a; uniform float uFlash; void main() { gl_FragColor = vec4(vec3(0.42, 0.55, 0.75) * (0.34 + uFlash * 2.0) * a, 1.0); }',
  });
  const o = new THREE.LineSegments(g, m); o.frustumCulled = false; return o;
}

/** Soft round sprites with their own life, all in one draw. */
class Puffs {
  constructor(n, additive) {
    this.n = n; this.i = 0; this.live = Array.from({ length: n }, () => ({ life: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 1000 } },
      vertexShader: 'attribute vec4 col; attribute float size; uniform float h; varying vec4 c; void main() { c = col; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(size * h / -mv.z, 420.0); }',
      fragmentShader: 'varying vec4 c; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = c.a * pow(max(1.0 - r, 0.0), 1.6); if (a < 0.003) discard; gl_FragColor = vec4(c.rgb, a); }',
    });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false;
  }
  add(o) { this.live[this.i] = { grow: 0, drag: 0, g: 0, ...o, max: o.life }; this.i = (this.i + 1) % this.n; }
  update(dt) {
    this.live.forEach((q, i) => {
      if (q.life <= 0) { this.c[i * 4 + 3] = 0; this.s[i] = 0; return; }
      q.life -= dt; const f = Math.max(0, q.life / q.max), d = Math.exp(-q.drag * dt);
      q.vx *= d; q.vz *= d; q.vy = q.vy * d - q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.g && q.y < .02) { q.y = .02; q.vy *= -.35; }
      this.p.set([q.x, q.y, q.z], i * 3); this.c.set([...q.rgb, q.a * Math.min(1, f * 2, (1 - f) * 8)], i * 4); this.s[i] = q.size + q.grow * (1 - f);
    });
    for (const k in this.g.attributes) this.g.attributes[k].needsUpdate = true;
  }
}

function shaft(x, y, z, r, len, rgb, k) {
  const g = new THREE.CylinderGeometry(r * .12, r, len, 28, 1, true); g.translate(0, -len / 2, 0);
  const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(...rgb) }, k: { value: k } },
    vertexShader: 'varying vec3 n, v; varying float h; void main() { h = uv.y; n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 n, v; varying float h; uniform vec3 c; uniform float k; void main() { float e = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c * k * pow(e, 2.0) * h * h, 1.0); }',
  }));
  o.position.set(x, y, z); return o;
}

export function createFx(gfx) {
  const { scene } = gfx, drops = rain(3400, gfx.near), smoke = new Puffs(150, false), spark = new Puffs(220, true);
  const cones = [shaft(-9.6, 6, 5.7 + FRONT, 2.3, 6.1, [.6, .82, 1], .10), shaft(13.2, 6, 5.7 + FRONT, 2.3, 6.1, [.6, .82, 1], .10), ...[-.2, 8].flatMap(z => [-5.2, -1.8, 1.7, 5.3].map((x, i) => shaft(x, 2.95, z, 1.5, 2.95, i < 2 ? [1, .8, .58] : [.7, .88, 1], .05)))];
  scene.add(drops, smoke.o, spark.o, ...cones);
  const cars = 90, traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), cars * 2), lanes = [];
  traffic.frustumCulled = false; const m = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < cars; i++) {
    const row = i % 6, dir = row % 2 ? 1 : -1; lanes.push({ x: rnd(-90, 90), y: [15, 19, 27, 34, 46, 60][row] + rnd(-.6, .6), z: [-15, -29, -31, -54, -56, -92][row] + rnd(-.6, .6), v: dir * rnd(9, 15) });
    traffic.setColorAt(i * 2, col.setRGB(3.2, 3.0, 2.5)); traffic.setColorAt(i * 2 + 1, col.setRGB(3.4, .22, .12));
  }
  scene.add(traffic);
  gfx.hideInMirror.push(drops, smoke.o, spark.o, traffic, ...cones);
  const shine = cones.map(c => c.material.uniforms.k.value); let steam = 0, mote = 0, neon = 0, bank = 0;
  const vents = [[-9.2, .1, -6.4, [.20, .26, .36]], [-3, -.1, 7.5 + FRONT, [.18, .23, .32]], [16.2, 2.6, -6.4, [.42, .28, .18]], [6.6, -.1, 7.2 + FRONT, [.18, .23, .32]]];
  return {
    drops, traffic,
    sparks(p, n = 14, rgb = [2.4, 1.3, .4], power = 2.4) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), v = rnd(.3, 1) * power; spark.add({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v * .6, vy: rnd(.2, 1) * power, vz: Math.sin(a) * v * .6, g: 7, size: rnd(.02, .05), life: rnd(.3, .8), rgb, a: 1 }); } },
    dust(p, n = 7, size = .5) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); smoke.add({ x: p.x + Math.cos(a) * .2, y: .08, z: p.z + Math.sin(a) * .2, vx: Math.cos(a) * rnd(.4, 1), vy: rnd(.05, .3), vz: Math.sin(a) * rnd(.4, 1), drag: 2.4, size: size * .4, grow: size, life: rnd(.6, 1.2), rgb: [.30, .28, .30], a: .16 }); } },
    wash(p, n = 3) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28); smoke.add({ x: p.x + rnd(-1, 1), y: -.05, z: p.z + rnd(-.8, .8), vx: Math.cos(a) * 2.4, vy: .2, vz: Math.sin(a) * 2.4, drag: 1.8, size: .3, grow: 1.4, life: .9, rgb: [.24, .30, .42], a: .13 }); } },
    /** A breath of vapour. yaw: the way they face. */
    vapour(p, yaw) { const v = rnd(.45, .8), a = yaw + rnd(-.18, .18); smoke.add({ x: p.x, y: p.y, z: p.z, vx: Math.sin(a) * v, vy: rnd(.02, .16), vz: Math.cos(a) * v, drag: 1.5, g: -.05, size: .09, grow: rnd(.5, .9), life: rnd(1.6, 2.8), rgb: [.62, .68, .76], a: .2 }); },
    update(dt, storm, top, h) {
      const u = drops.material.uniforms; u.t.value += dt; u.amount.value += (storm - u.amount.value) * Math.min(1, dt * .5); u.top.value = top; smoke.m.uniforms.h.value = spark.m.uniforms.h.value = h;
      if ((steam -= dt) < 0) { steam = .16; const [x, y, z, rgb] = vents[Math.floor(Math.random() * vents.length)]; smoke.add({ x: x + rnd(-.2, .2), y, z: z + rnd(-.2, .2), vx: rnd(-.1, .3), vy: rnd(.5, 1), vz: rnd(-.1, .1), drag: .25, size: .5, grow: 2.6, life: rnd(2.5, 4), rgb, a: .15 }); }
      const { night, mist } = gfx.air; cones.forEach((c, i) => { c.material.uniforms.k.value = shine[i] * (1 + night * .7 + (i < 2 ? mist * 1.6 : 0)); }); // the street lamps' beams show up in fog
      if ((bank -= dt) < 0 && mist > .2) { bank = .5; const g = .10 + .3 * (1 - night); smoke.add({ x: rnd(-16, 18), y: rnd(0, .5), z: rnd(4.5, 11) + FRONT, vx: rnd(.25, .6), vy: 0, vz: rnd(-.06, .06), size: 2.5, grow: 2.5, life: rnd(7, 11), rgb: [g * .8, g, g * 1.3], a: .10 * mist }); } // drifting banks of it
      if ((mote -= dt) < 0) { mote = .12; spark.add({ x: rnd(-6.5, 6.5), y: rnd(.4, 2.8), z: rnd(-4.5, 2.5), vx: rnd(-.06, .06), vy: rnd(-.03, .03), vz: rnd(-.06, .06), size: .018, life: rnd(3, 6), rgb: [.9, .8, .65], a: .35 }); }
      if ((neon -= dt) < 0) { neon = rnd(5, 13); this.sparks({ x: 17.6, y: 3.3, z: -5.3 }, 12, [.8, 1.8, 2.6], 1.6); }
      lanes.forEach((c, i) => { c.x += c.v * dt; if (Math.abs(c.x) > 95) c.x *= -1; const s = Math.sign(c.v); traffic.setMatrixAt(i * 2, m.makeScale(1.5, .16, .5).setPosition(c.x + s * 1.1, c.y, c.z)); traffic.setMatrixAt(i * 2 + 1, m.makeScale(2.6, .12, .42).setPosition(c.x - s * 1.3, c.y, c.z)); });
      traffic.instanceMatrix.needsUpdate = true; smoke.update(dt); spark.update(dt);
    },
  };
}

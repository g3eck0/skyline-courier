// Everything you can see: builds the scene once, then mirrors a Sim into it every frame.
import * as THREE from 'three';
import { Swarm, OUTPUT, lite } from './gfx.js';
import { Hero } from './hero.js';
import { SOCKETS, BELT, ARM, LAUNCHER, TOWER } from './layout.js';
import { TIERS, SECTORS, LANES } from './sim.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp, smoothstep, lerp, damp, seededRandom: rnd } = THREE.MathUtils;
const UP = V(0, 1, 0);
export const LANE_GAP = 22;
export const COLORS = TIERS.map(t => new THREE.Color(t.color));
const GLOW = COLORS.map(c => c.clone().multiplyScalar(3.4));

export const ROUTES = [
  [[-52, 4, 34], [-140, 8, -20], [-230, 14, -120], [-300, 18, -260], [-330, 20, -400]],
  [[-22, 4, 84], [-10, 6, 180], [60, 8, 330], [120, 10, 480], [130, 10, 610]],
  [[58, 4, 44], [160, 6, 20], [280, 10, -60], [380, 14, -200], [420, 16, -340]],
].map(p => new THREE.CatmullRomCurve3(p.map(a => V(...a))));

const RAILS = {
  A: [[0, 14.8, -8], [-5, 14.8, -1.6], [-13, 14.8, 0]], B: [[0, 14.8, -8], [5, 14.8, -1.6], [13, 14.8, 0]],
  C: [[0, 14.8, 0], [0, 14.8, 10], [-5, 14.8, 17.4], [-13, 14.8, 19]], D: [[0, 14.8, 0], [0, 14.8, 10], [5, 14.8, 17.4], [13, 14.8, 19]],
  E: [[0, 14.8, 0], [0, 14.8, 16], [0, 14.8, 33]], F: [[-8, 14.8, -15], [-22, 14.8, -16], [-37, 14.8, -23]],
};

const additive = (color, opacity = 1, extra) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, ...extra });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function padTexture(i) {
  const T = TIERS[i];
  const size = lite ? 512 : 1024, t = canvasTex(size, size, (g, S) => {
    const k = S / 15, m = S / 2;
    g.fillStyle = ['#d9790f', '#12988f', '#b32b8c', '#2c4fb8'][i];
    g.fillRect(0, 0, S, S);
    const oct = r => { g.beginPath(); for (let a = 0; a < 8; a++) g.lineTo(m + Math.cos(Math.PI / 8 + a * Math.PI / 4) * r * k, m + Math.sin(Math.PI / 8 + a * Math.PI / 4) * r * k); g.closePath(); };
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.7 * k; oct(6.9); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.13 * k; oct(6.35); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.arc(m, m, 4.1 * k, 0, 7); g.fill();
    for (const [r, w] of [[4.1, 0.2], [3.6, 0.07], [1.9, 0.12]]) { g.lineWidth = w * k; g.beginPath(); g.arc(m, m, r * k, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.92)';
    for (let a = 0; a < 4; a++) {
      g.save(); g.translate(m, m); g.rotate(a * Math.PI / 2);
      g.fillRect(-0.09 * k, -4.1 * k, 0.18 * k, 1.4 * k);
      g.font = `700 ${0.95 * k}px Rajdhani, sans-serif`; g.textAlign = 'center';
      g.save(); g.rotate(Math.PI); g.fillText(T.pad.toUpperCase(), 0, 5.45 * k); g.restore(); // upright from the rim
      g.rotate(Math.PI / 4);
      for (let q = 0; q < 3; q++) { g.beginPath(); const y = -(4.7 + q * 0.42) * k; g.moveTo(-0.5 * k, y); g.lineTo(0, y - 0.3 * k); g.lineTo(0.5 * k, y); g.lineTo(0.5 * k, y + 0.16 * k); g.lineTo(0, y - 0.14 * k); g.lineTo(-0.5 * k, y + 0.16 * k); g.fill(); }
      g.restore();
    }
    // wear: scuffs, tyre arcs and chipped paint
    for (let n = 0; n < 900; n++) {
      g.globalAlpha = 0.05 + rnd() * 0.12;
      g.strokeStyle = rnd() < 0.6 ? '#222' : '#ddd'; g.lineWidth = rnd() * 2.2;
      const x = rnd() * S, y = rnd() * S, a = rnd() * 7, l = rnd() * 60;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l, y + Math.sin(a) * l, x + Math.cos(a + 0.4) * l * 1.6, y + Math.sin(a + 0.4) * l * 1.6); g.stroke();
    }
    for (let n = 0; n < 26; n++) { g.globalAlpha = 0.05; g.fillStyle = '#000'; g.beginPath(); g.arc(m + (rnd() - 0.5) * S * 0.8, m + (rnd() - 0.5) * S * 0.8, rnd() * 70, 0, 7); g.fill(); }
  });
  t.flipY = false;
  t.repeat.set(4 / 15, 4 / 15);
  t.offset.set(0.5, 0.5 - 4 / 15);
  return t;
}

function holoText(text, color, w = 1024, h = 128, size = 92) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = color;
    g.font = `700 ${size}px Rajdhani, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = 'rgba(0,0,0,.35)';
    for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 2);
  });
}

export function createWorld(gfx) {
  const { scene, models, mats, tex } = gfx;
  scene.add(models.hub, models.hub_detail);
  models.hub_detail.traverse(o => { if (o.isMesh) o.material.envMapIntensity = 0.8; });

  // ---------------------------------------------------------------- city
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V(), S1 = V(1, 1, 1), W = V(), tmp = V(), tmp2 = V();
  rnd(11);
  const height = { b1: 162, b2: 240, b3: 78, b4: 160, b5: 194, b6: 262, b7: 66, b8: 158 };
  const swarms = Object.fromEntries(Object.keys(height).map(k => [k, new Swarm(scene, models[k], 330, { shadow: false, tint: /./ })]));
  for (const s of Object.values(swarms)) { s.begin(); for (const p of s.parts) p.receiveShadow = false; }
  const samples = ROUTES.flatMap(r => r.getSpacedPoints(40));
  const tint = new THREE.Color();
  const STONE = [0xf3eee4, 0xe9c9a0, 0xd8a27c, 0xb9c8d2, 0x8fa3b3, 0xcfd8d6, 0xc98f6a, 0x9db0a4, 0xefe2cc, 0x78899a];
  const building = (k, x, z, top, scale, yaw) => {
    M.compose(P.set(x, Math.min(top, height[k] * scale - 232) - height[k] * scale, z), Q.setFromAxisAngle(UP, yaw), W.setScalar(scale));
    swarms[k].add(M, tint.set(STONE[Math.floor(rnd() * STONE.length)]).multiplyScalar(0.85 + rnd() * 0.4));
  };
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
    const x = i * 64 + (rnd() - 0.5) * 12, z = j * 64 - 20 + (rnd() - 0.5) * 12, d = Math.hypot(x, z + 20);
    if (d > 950 || d < 62 || (Math.abs(x - 69) < 46 && Math.abs(z + 24) < 48) || (d > 560 && rnd() < 0.35)) continue;
    const lane = Math.min(...samples.map(p => Math.hypot(p.x - x, p.z - z)));
    const downtown = 60 * Math.sin(x * 0.006 + 1) * Math.cos(z * 0.007) + 30 * rnd();
    let top = -70 + smoothstep(d, 120, 420) * (70 + downtown) + (rnd() < 0.13 ? 90 : 0);
    if (d < 150) top = Math.min(top, -62 - rnd() * 50);
    if (lane < 58) top = Math.min(top, -52 - rnd() * 40);
    const pool = top > 0 ? ['b2', 'b5', 'b6', 'b2', 'b4', 'b6'] : top > -80 ? ['b1', 'b4', 'b5', 'b8', 'b2', 'b1'] : ['b1', 'b3', 'b4', 'b7', 'b8'];
    building(pool[Math.floor(rnd() * pool.length)], x, z, top, 0.95 + rnd() * 0.35, Math.floor(rnd() * 4) * Math.PI / 2);
  }
  // landmarks at the far end of each route
  for (const [k, x, z, top, s] of [['b2', -300, -470, 130, 1.3], ['b6', -372, -450, 160, 1.4], ['b2', -340, -540, 90, 1.2], ['b5', -420, -520, 70, 1.3], ['b8', 90, 670, 30, 1.7], ['b8', 160, 690, 8, 1.6], ['b8', 200, 640, -12, 1.5], ['b4', 380, -420, 10, 1.2], ['b4', 480, -400, 24, 1.3]]) building(k, x, z, top, s, 0);
  for (const s of Object.values(swarms)) s.end();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(52, 5, 12, 64), mats.hull);
  ring.position.set(430, 16, -385);
  ring.lookAt(280, 10, -60);
  const ringGlow = new THREE.Mesh(new THREE.TorusGeometry(46.6, 0.7, 8, 64), mats.glow_amber);
  ring.add(ringGlow);
  scene.add(ring);

  const streets = canvasTex(512, 512, (g, S) => {
    g.fillStyle = '#4b4f54'; g.fillRect(0, 0, S, S);
    for (let n = 0; n < 40; n++) { g.fillStyle = ['#5c6066', '#43474b', '#5a6a55', '#6a6660'][n % 4]; g.fillRect(60 + rnd() * 340, 60 + rnd() * 340, 40 + rnd() * 60, 40 + rnd() * 60); }
    g.fillStyle = '#303337'; g.fillRect(0, 0, S, 46); g.fillRect(0, 0, 46, S);
    g.fillStyle = '#c9b46a'; for (let i = 0; i < S; i += 32) { g.fillRect(i, 22, 16, 2); g.fillRect(22, i, 2, 16); }
  });
  streets.wrapS = streets.wrapT = THREE.RepeatWrapping;
  streets.repeat.set(4000 / 64, 4000 / 64);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: streets, roughness: 0.95 }));
  floor.position.y = -231;
  scene.add(floor);

  // ---------------------------------------------------------------- traffic
  const cars = new Swarm(scene, models.car, 210, { shadow: false, tint: /paint_body/ });
  const PAINT = [0xd8dde0, 0xb7c2c8, 0xe06a2a, 0x2a8f9c, 0xf0b23a, 0x7d2f52, 0x3a4a68, 0xe8e4da].map(c => new THREE.Color(c));
  const lanes = [];
  for (let s = 0; s < 3; s++) for (let l = 0; l < 3; l++) for (let n = 0; n < 14; n++)
    lanes.push({ s, l, n, u: (n + rnd() * 0.6) / 14, speed: (9 + rnd() * 6) / SECTORS[s].length, ox: (rnd() - 0.5) * 22, oy: (rnd() - 0.5) * 11, color: PAINT[Math.floor(rnd() * 8)], pos: V(), on: 0 });
  const loops = Array.from({ length: 64 }, (_, i) => ({ axis: i % 2, line: (Math.floor(rnd() * 16) - 8) * 64 + 32, y: -75 + rnd() * 75, at: rnd() * 1400, v: (18 + rnd() * 16) * (rnd() < 0.5 ? 1 : -1), color: PAINT[Math.floor(rnd() * 8)] }));

  // holographic lane ribbons: colour is congestion, dashes flow with the traffic
  const ribbons = ROUTES.map((route, s) => LANES.map((_, l) => {
    const pts = route.getSpacedPoints(60).map(p => p.clone().add(V(0, (l - 1) * LANE_GAP - 6, 0)) /* under the traffic, like a road line */);
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.42, 5), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      uniforms: { c: { value: new THREE.Color() }, t: { value: 0 }, a: { value: 0.4 } },
      vertexShader: 'varying vec2 u; varying float d; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); d = -p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; uniform float t, a; varying vec2 u; varying float d; void main() { float k = fract(u.x * 60.0 - t); float dash = smoothstep(0.0, 0.1, k) * smoothstep(0.62, 0.5, k); gl_FragColor = vec4(c * (0.25 + 1.3 * dash) * a * smoothstep(620.0, 80.0, d) * smoothstep(0.0, 0.04, u.x), 1.0); ' + OUTPUT + '}',
    }));
    scene.add(m);
    return m.material.uniforms;
  }));
  const FREE = new THREE.Color(0.1, 0.9, 1.2), BUSY = new THREE.Color(1.4, 0.7, 0.1), RED = new THREE.Color(1.8, 0.12, 0.08);
  const zones = ROUTES.map(route => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, LANE_GAP - 2, 40, 1, true), new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float t; varying vec2 u; void main() { float s = step(0.5, fract(u.x * 24.0 + u.y * 3.0 - t * 0.4)); float e = smoothstep(0.42, 0.5, abs(u.y - 0.5)); gl_FragColor = vec4(vec3(1.6, 0.1, 0.06) * (0.12 + 0.22 * s + 1.4 * e), 1.0); ' + OUTPUT + '}',
    }));
    route.getPoint(0.5, m.position);
    m.userData.y = m.position.y;
    m.visible = false;
    scene.add(m);
    return m;
  });

  // ---------------------------------------------------------------- pads, crane rails, robot arm
  const padMats = TIERS.map((_, i) => new THREE.MeshStandardMaterial({ map: padTexture(i), normalMap: tex.deck[1], roughnessMap: tex.deck[2], roughness: 1.3, metalness: 0, envMapIntensity: 0.55 }));
  const padGlow = COLORS.map(c => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(2.6) }));
  const pads = {};
  function setLayout(layout) {
    for (const p of Object.values(pads)) scene.remove(p.obj);
    for (const [k, tier] of Object.entries(layout.pads)) {
      const obj = models.pad.clone();
      obj.traverse(o => { if (o.isMesh) { if (o.material.name === 'padtop') o.material = padMats[tier]; if (o.material.name === 'tier') o.material = padGlow[tier]; } });
      const s = SOCKETS[k];
      obj.position.set(s.x, s.y, s.z);
      obj.rotation.y = k === 'F' ? Math.atan2(-(s.z - TOWER.z), s.x) : 0;
      scene.add(obj);
      if (layout.racks.includes(k)) for (const q of [-1, 1]) {
        const r = models.container.clone();
        r.traverse(o => { if (o.isMesh && o.material.name === 'tier') o.material = padGlow[tier]; });
        const a = outward(k) + Math.PI + q * 0.95;
        r.position.set(Math.sin(a) * 6.3, 0, Math.cos(a) * 6.3);
        r.rotation.y = a;
        r.scale.set(0.8, 1.1, 0.35);
        obj.add(r);
      }
      pads[k] = { obj, tier };
    }
    for (const k of Object.keys(pads)) if (!(k in layout.pads)) delete pads[k];
    for (const [k, r] of Object.entries(rails)) r.group.visible = k in layout.pads;
  }
  const outward = k => { const s = SOCKETS[k]; return Math.atan2(s.x - s.from[0], s.z - s.from[2]); };

  const railGlow = additive(0x1fd8ff, 0.8);
  const rails = Object.fromEntries(Object.entries(RAILS).map(([k, pts]) => {
    const curve = new THREE.CatmullRomCurve3([V(0, 14.8, -19), ...pts.map(p => V(...p))], false, 'catmullrom', 0.35);
    const group = new THREE.Group();
    const steel = new THREE.Mesh(new THREE.TubeGeometry(curve, 50, 0.2, 6), mats.hull_dark);
    steel.castShadow = true;
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 50, 0.07, 5), railGlow.clone());
    glow.position.y = -0.24;
    group.add(steel, glow);
    scene.add(group);
    return [k, { curve, group, glow }];
  }));
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 1.5), mats.hull_yellow);
  trolley.castShadow = true;
  scene.add(trolley);
  const tether = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 1.0, 1, 16, 1, true).translate(0, -0.5, 0), additive(0x2fd0ff, 0.28));
  scene.add(tether);

  const arm = models.arm_base;
  arm.position.set(ARM.x, 0, ARM.z);
  scene.add(arm);
  const joint = {};
  arm.traverse(o => { joint[o.name] = o; });
  const armAt = V(16, 3, -22);
  function poseArm(target, dt) {
    armAt.lerp(target, 1 - Math.exp(-14 * dt));
    const dx = armAt.x - ARM.x, dz = armAt.z - ARM.z, r = clamp(Math.hypot(dx, dz), 0.6, 4.9), y = armAt.y + 0.65 - 1.5;
    arm.rotation.y = Math.atan2(dx, dz);
    const a = 2.8, b = 2.35, d = clamp(Math.hypot(r, y), 0.9, a + b - 0.05);
    const lift = Math.atan2(r, y), k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), e = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    joint.arm_lower.rotation.x = lift - k;
    joint.arm_upper.rotation.x = Math.PI - e;
    joint.arm_claw.rotation.x = Math.PI - (joint.arm_lower.rotation.x + joint.arm_upper.rotation.x);
  }

  // ---------------------------------------------------------------- crates
  const smallCrates = new Swarm(scene, models.crate, 90, { tint: /tier/ }), containers = new Swarm(scene, models.container, 16, { tint: /tier/ });
  const seen = new Map();
  function crateAt(c, target, dt, snap, yaw = 0, scale = 0.8) {
    let v = seen.get(c.id);
    if (!v) seen.set(c.id, v = { pos: c.box ? target.clone().add(V(0, 0, -8)) : V(BELT.x1, BELT.y, BELT.z) });
    if (snap) v.pos.copy(target);
    else { const d = tmp.subVectors(target, v.pos), l = d.length(); if (l > 0.001) v.pos.addScaledVector(d, Math.min(1, dt * Math.max(6, l * 3) / l)); }
    v.live = true;
    M.compose(v.pos, Q.setFromAxisAngle(UP, yaw), W.setScalar(c.box ? 1 : scale));
    (c.box ? containers : smallCrates).add(M, GLOW[c.tier]);
  }
  const slot = (k, i, out) => { const a = outward(k) + Math.PI + (i % 2 ? 1 : -1) * (0.42 + 0.36 * Math.floor(i / 2)), s = SOCKETS[k]; return out.set(s.x + Math.sin(a) * 5.3, s.y + 0.03, s.z + Math.cos(a) * 5.3); };

  // ---------------------------------------------------------------- people
  const hero = new Hero(models.hero_pelvis);
  const player = new THREE.Group();
  player.add(hero.root);
  scene.add(player);
  hero.animate(0.016, 0);
  const crewModel = models.hero_pelvis.clone();
  const crew = new Swarm(scene, crewModel, 16, { shadow: true });
  for (const p of crew.parts) p.geometry.translate(0, 0.955, 0);
  crew.begin();
  for (const [x, y, z, a] of [[-10, 0, -13.6, 2.6], [-8.8, 0, -14.6, -0.6], [8.4, 0, -14.4, 0.4], [21, 0, -29, 2.4], [19.6, 0, -31, 0.9], [-21, 0, -31, 1.2], [-24, 0, -40, 1.6], [23, 0, -46, -1.2], [60, 0.06, -14, 1], [63, 0.06, -19, 2.8], [66, 0.06, -12, 4], [-3.6, 9, -21.6, 0.2], [4.8, 9, -21.9, -0.3], [-11, 21.8, -18.6, -0.4], [9, 21.8, -17.4, 0.3]])
    crew.add(M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, a), S1));
  crew.end();

  // ---------------------------------------------------------------- holograms and light
  const beams = new THREE.Group();
  for (const a of [0.6, 1.9, 3.4, 4.9]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 420, 8, 1, true), additive(0x39c8ff, 0.5));
    b.position.set(Math.cos(a) * 24, 60, TOWER.z + Math.sin(a) * 24);
    b.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
    b.position.addScaledVector(UP.clone().applyEuler(b.rotation), 160);
    beams.add(b);
  }
  scene.add(beams);
  const bannerTex = holoText('NEO-STRATA HUB 09   ///   DEPOT OPERATIONAL   ///', '#8ff0ff', 2048, 128, 96);
  bannerTex.wrapS = THREE.RepeatWrapping;
  bannerTex.repeat.x = 3;
  const banner = new THREE.Mesh(new THREE.CylinderGeometry(20.6, 20.6, 2.1, 96, 1, true), additive(0x9fefff, 0.85, { map: bannerTex }));
  banner.position.set(0, 14.6, TOWER.z);
  scene.add(banner);
  const signs = [['SKY-SPIRES', 0, 0x7fe9ff], ['SOLAR TERRACES', 1, 0xffc35a], ['TRANSIT RING', 2, 0xff8f6a]].map(([t, s, c]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(120, 15), additive(c, 0.9, { map: holoText(`${SECTORS[s].code}  ${t}`, '#fff') }));
    m.position.copy(ROUTES[s].getPoint(1)).add(V(0, 62, 0));
    m.lookAt(0, 20, 0);
    scene.add(m);
    return m;
  });
  const chevShape = new THREE.Shape([[-1.5, 0.75], [0, 0], [1.5, 0.75], [1.5, 1.25], [0, 0.5], [-1.5, 1.25]].map(p => new THREE.Vector2(...p)));
  const marker = new THREE.Group();
  for (let i = 0; i < 3; i++) marker.add(new THREE.Mesh(new THREE.ShapeGeometry(chevShape), additive(0xffffff, 1)));
  scene.add(marker);
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.018, 7), additive(0xdcefff, 0.4), 120);
  streaks.frustumCulled = false;
  scene.add(streaks);
  const wisps = Array.from({ length: 120 }, () => V(rnd() * 90 - 45, rnd() * 22 - 4, rnd() * 90 - 45));
  const trailMat = additive(0x66c8ff, 0.7);
  const sparks = [];
  const sparkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.5), new THREE.MeshBasicMaterial(), 220);
  sparkMesh.frustumCulled = false;
  scene.add(sparkMesh);
  function burst(pos, color, n = 26, power = 7) {
    for (let i = 0; i < n && sparks.length < 220; i++) sparks.push({ p: pos.clone(), v: V(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize().multiplyScalar(power * (0.4 + Math.random())), life: 0.5 + Math.random() * 0.6, c: color });
  }

  // ---------------------------------------------------------------- fleet
  const craft = new Map();
  const fan = models.drone_fan;
  function craftFor(v) {
    let c = craft.get(v);
    if (c) return c;
    const obj = models[v.type].clone();
    c = { obj, fans: [], pos: V(0, 40, -30), yaw: 0, roll: 0, pitch: 0, vel: V() };
    if (v.type === 'drone') for (const x of [-2.05, 2.05]) for (const z of [-1.75, 1.75]) {
      const f = fan.clone();
      f.position.set(x, 1.15, z);
      obj.add(f);
      c.fans.push(f);
    }
    const jet = new THREE.Group();
    for (const x of [-0.48, 0.48]) for (const [r, l] of [[0.13, 1.5], [0.07, 2.6]]) jet.add(new THREE.Mesh(new THREE.ConeGeometry(r, l, 10, 1, true).rotateX(-Math.PI / 2).translate(x, v.type === 'van' ? 0.5 : 0.6, -(v.type === 'van' ? 2.95 : 2.55) - l / 2), trailMat));
    obj.add(jet);
    c.jet = jet;
    scene.add(obj);
    craft.set(v, c);
    return c;
  }
  /** Centre line of a lane; `lift` is metres above the middle lane. */
  function lanePoint(s, p, lift, out) { ROUTES[s].getPoint(clamp(p, 0, 1), out); out.y += lift; return out; }
  const HANGAR = V(0, 31, -20);
  function pathPoint(v, out, ahead = 0) {
    const pad = SOCKETS[v.pad.socket];
    if (v.state === 'arriving') {
      const k = smoothstep(clamp(1 - (v.wait - ahead) / 2.6, 0, 1), 0, 1);
      out.set(pad.x, pad.y + 0.35, pad.z);
      return out.lerpVectors(HANGAR, tmp2.copy(out), k).addScaledVector(UP, Math.sin(k * Math.PI) * 9);
    }
    if (v.state === 'returning') {
      const k = smoothstep(clamp(1 - v.wait / 5, 0, 1), 0, 1);
      return lanePoint(v.sector, 0.45 * (1 - k), 34, out).lerp(HANGAR, k * k);
    }
    if (v.state === 'flying') {
      const p = v.p + ahead * 0.05, k = smoothstep(p, 0.004, 0.17);
      lanePoint(v.sector, p, v.lift ?? (v.lane - 1) * LANE_GAP, out);
      if (v.ox) { ROUTES[v.sector].getTangent(clamp(p, 0, 1), tmp2); out.x += -tmp2.z * v.ox; out.z += tmp2.x * v.ox; }
      return out.lerp(tmp2.set(pad.x, pad.y + 0.35 + 9 * smoothstep(p, 0, 0.03), pad.z), 1 - k).addScaledVector(UP, Math.sin(k * Math.PI) * 9);
    }
    return out.set(pad.x, pad.y + 0.35, pad.z);
  }

  function update(dt, t, sim, guide, camera) {
    // people and signs
    banner.rotation.y = t * 0.05;
    marker.visible = !!guide?.target;
    if (guide?.target) {
      marker.position.set(...guide.target);
      marker.position.y += 2.7;
      marker.lookAt(camera.position.x, marker.position.y, camera.position.z);
      const far = clamp(camera.position.distanceTo(marker.position) / 26, 0.4, 1.7);
      marker.scale.setScalar(far);
      marker.children.forEach((m, i) => { m.position.y = (2 - i) * 0.95 + 0.2 * Math.sin(t * 4); m.material.color.set(guide.color); m.material.opacity = 0.35 + 0.65 * (Math.sin(t * 6 + i * 1.1) * 0.5 + 0.5); });
    }

    // lanes, zones, traffic
    cars.begin();
    for (let s = 0; s < 3; s++) {
      const on = !sim || sim.shift.sectors.includes(s);
      zones[s].visible = false;
      for (let l = 0; l < 3; l++) {
        const L = sim?.lanes[s][l], u = ribbons[s][l], c = L ? L.c : 0.35;
        u.t.value = (u.t.value + dt * (1.8 - 1.2 * c)) % 1;
        u.a.value = damp(u.a.value, on ? 0.55 : 0.0, 4, dt);
        if (L?.closed > 0) { u.c.value.copy(RED); zones[s].visible = true; zones[s].position.y = zones[s].userData.y + (l - 1) * LANE_GAP; zones[s].material.uniforms.t.value = t; }
        else if (c < 0.5) u.c.value.lerpColors(FREE, BUSY, smoothstep(c, 0.3, 0.5)); else u.c.value.lerpColors(BUSY, RED, smoothstep(c, 0.55, 0.85));
      }
    }
    for (const a of lanes) {
      const L = sim?.lanes[a.s][a.l], c = L ? L.c : 0.4;
      a.on = L?.closed > 0 && L.why === 'no-fly zone' ? 0 : (a.n + 0.5) / 14 < c * 1.05 + 0.06;
      a.u = (a.u + a.speed * (1.25 - 0.75 * c) * dt) % 1;
      if (!a.on) continue;
      lanePoint(a.s, a.u, (a.l - 1) * LANE_GAP + a.oy, a.pos);
      ROUTES[a.s].getTangent(a.u, tmp);
      a.pos.x += -tmp.z * a.ox; a.pos.z += tmp.x * a.ox;
      M.compose(a.pos, Q.setFromAxisAngle(UP, Math.atan2(tmp.x, tmp.z)), S1);
      cars.add(M, a.color);
    }
    for (const a of loops) {
      a.at += a.v * dt;
      const k = ((a.at % 1400) + 1400) % 1400 - 700;
      if (a.axis) P.set(k, a.y, a.line); else P.set(a.line, a.y, k);
      if (Math.hypot(P.x, P.z + 20) < 75) continue;
      M.compose(P, Q.setFromAxisAngle(UP, a.axis ? (a.v > 0 ? Math.PI / 2 : -Math.PI / 2) : a.v > 0 ? 0 : Math.PI), S1);
      cars.add(M, a.color);
    }
    cars.end();

    // wind streaks blow through a box that follows the camera
    const w = sim?.wind, blow = w?.power || 0;
    streaks.visible = blow > 0.02;
    if (streaks.visible) {
      Q.setFromUnitVectors(tmp.set(0, 0, 1), tmp2.set(w.x, 0, w.z));
      wisps.forEach((p, i) => {
        p.x = ((p.x + w.x * 46 * dt + 135) % 90) - 45; p.z = ((p.z + w.z * 46 * dt + 135) % 90) - 45;
        streaks.setMatrixAt(i, M.compose(P.set(camera.position.x + p.x, camera.position.y + p.y, camera.position.z + p.z), Q, S1));
      });
      streaks.instanceMatrix.needsUpdate = true;
      streaks.material.opacity = 0.35 * blow;
    }

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      if ((s.life -= dt) <= 0) { sparks.splice(i, 1); continue; }
      s.v.y -= 9 * dt;
      s.p.addScaledVector(s.v, dt);
    }
    sparks.forEach((s, i) => { sparkMesh.setMatrixAt(i, M.compose(s.p, Q.setFromUnitVectors(tmp.set(0, 0, 1), tmp2.copy(s.v).normalize()), W.setScalar(Math.min(1, s.life * 2)))); sparkMesh.setColorAt(i, s.c); });
    sparkMesh.count = sparks.length;
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;

    // crates
    smallCrates.begin();
    containers.begin();
    for (const v of seen.values()) v.live = false;
    const idle = tmp2.set(16.2, 3.2, -21.5).clone();
    let reach = idle;
    let hung = false;
    for (const r of Object.values(rails)) { r.glow.material.color.setHex(0x1fa8d8); r.glow.material.opacity = 0.5; }
    if (sim) {
      sim.stations.arm.queue.forEach((c, i) => crateAt(c, P.set(BELT.x0 + 0.9 + i * BELT.gap, BELT.y, BELT.z).clone(), dt));
      sim.stations.crane.queue.forEach((c, i) => crateAt(c, V(0, 11.9, -19 - i * 3.1), dt, false, Math.PI / 2));
      const am = sim.stations.arm.move, cm = sim.stations.crane.move;
      if (am) {
        const g = 0.45, at = V(), pick = V(BELT.x0 + 0.9, BELT.y, BELT.z), put = V(LAUNCHER.x, 1.1, LAUNCHER.z);
        if (am.t < g) {
          const k = smoothstep(am.t / g, 0.25, 1);
          at.lerpVectors(pick, put, k).y += Math.sin(k * Math.PI) * 1.6;
          reach = at.clone();
        } else {
          const k = (am.t - g) / (1 - g);
          slot(am.pad.socket, am.pad.crates.length, tmp);
          at.lerpVectors(put, tmp, k).y += Math.sin(k * Math.PI) * 11;
          if (Math.random() < 0.7) sparks.length < 200 && sparks.push({ p: at.clone(), v: V(0, 1, 0), life: 0.35, c: GLOW[am.crate.tier] });
        }
        crateAt(am.crate, at, dt, true, am.t * 5);
      }
      if (cm) {
        const r = rails[cm.pad.socket], k = clamp(cm.t / 0.78, 0, 1), at = V();
        r.curve.getPointAt(smoothstep(k, 0, 1), at);
        trolley.position.copy(at).y -= 0.45;
        const down = smoothstep(cm.t, 0.78, 1);
        slot(cm.pad.socket, cm.pad.crates.length, tmp);
        at.y -= 2.9;
        at.lerp(tmp, down);
        crateAt(cm.crate, at, dt, true, Math.PI / 2);
        hung = at;
        r.glow.material.color.copy(COLORS[cm.pad.tier]).multiplyScalar(2);
        r.glow.material.opacity = 1;
      }
      for (const p of sim.pads) {
        p.crates.forEach((c, i) => crateAt(c, slot(p.socket, i, V()), dt));
        padGlow[p.tier].color.copy(COLORS[p.tier]).multiplyScalar(p.jam > 0 ? 0.4 + 2 * (Math.sin(t * 14) > 0) : 2.6);
      }
      if (sim.held) crateAt(sim.held, tmp.set(0, 0.86, 0.47).applyMatrix4(player.matrixWorld).clone(), dt, true, player.rotation.y, 0.52);
      for (const v of sim.fleet) if (v.type === 'drone' && v.cargo[0]?.box && craft.has(v)) { const c = craft.get(v); v.cargo.forEach((b, i) => crateAt(b, V(c.pos.x, c.pos.y - 1.75 - i * 1.85 + (v.state === 'docked' ? 1.9 : 0), c.pos.z), dt, true, c.yaw)); }
    }
    poseArm(reach, dt);
    if (!hung) { trolley.position.lerp(tmp.set(0, 14.35, -17), 1 - Math.exp(-2 * dt)); hung = sim?.stations.crane.queue.length ? V(0, 13.6, -19) : null; }
    tether.visible = !!hung;
    if (hung) { tether.position.copy(trolley.position); tether.scale.y = Math.max(0.1, trolley.position.y - hung.y - 1.7); tether.material.opacity = 0.22 + 0.08 * Math.sin(t * 20); }
    for (const [id, v] of seen) if (!v.live) seen.delete(id);
    smallCrates.end();
    containers.end();

    // fleet
    for (const [v, c] of craft) if (!sim || !sim.fleet.includes(v)) { scene.remove(c.obj); craft.delete(v); }
    for (const v of sim?.fleet || []) {
      const out = v.state !== 'hangar' && v.state !== 'charging';
      if (!out && !craft.has(v)) continue;
      const c = craftFor(v);
      c.obj.visible = out;
      if (!out) { c.pos.copy(HANGAR); continue; }
      const box = v.type === 'drone' && v.cargo[0]?.box;
      pathPoint(v, P);
      if (v.state === 'docked') P.y += 0.05 * Math.sin(t * 2 + v.id) + (box ? 1.75 : 0);
      if (v.stall > 0) P.y -= Math.sin((v.stall / 2.5) * Math.PI) * 6;
      c.vel.subVectors(P, c.pos).divideScalar(Math.max(dt, 1e-3));
      c.pos.copy(P);
      const flat = Math.hypot(c.vel.x, c.vel.z);
      const want = v.state === 'docked' || flat < 2 ? outward(v.pad.socket) : Math.atan2(c.vel.x, c.vel.z);
      const turn = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw));
      c.yaw += turn * (1 - Math.exp(-3.5 * dt));
      c.roll = damp(c.roll, clamp(-turn * 1.1 + (v.bank || 0), -0.7, 0.7), 4, dt);
      c.pitch = damp(c.pitch, v.state === 'docked' ? 0 : clamp(-c.vel.y * 0.02, -0.35, 0.35) + (v.type === 'drone' ? 0.16 : 0), 4, dt);
      c.obj.position.copy(c.pos);
      c.obj.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
      const push = clamp(flat / 40, 0, 1.2) * (v.piloted ? v.boost : 1);
      c.jet.visible = push > 0.15 && v.type !== 'drone';
      c.jet.children.forEach((j, i) => { j.visible = i % 2 === 0 || Math.sin(t * 60 + i) * 0.4 + push > 0.7; });
      for (const f of c.fans) f.rotation.y += dt * 38;
      if (v.stall > 0 && Math.random() < 0.4) burst(c.pos, RED, 2, 4);
    }
  }

  return { glow: i => GLOW[i], red: RED, white: new THREE.Color(2, 2.2, 2.4), hero, player, lanes, craft, burst, setLayout, lanePoint, update, outward, seen };
}

import * as THREE from 'three';
import './style.css';
import font500 from '../assets/rajdhani-500.woff2';
import font700 from '../assets/rajdhani-700.woff2';
import { createGfx } from './gfx.js';
import { createWorld, LANE_GAP } from './world.js';
import { ground, SOCKETS, CONSOLES, PAD_R } from './layout.js';
import { Sim, autoplay, buy, newSave, SHIFTS, BLITZ, SANDBOX, TIERS, SECTORS, LANES, FLEET } from './sim.js';
import * as ui from './ui.js';
import { unlock, sfx, setIntensity, toggleSound } from './audio.js';

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const query = new URLSearchParams(location.search);

// ---------------------------------------------------------------- save
const KEY = 'skyline-courier';
let save = newSave();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.layout) save = { ...save, ...s, up: { ...save.up, ...s.up } }; } catch { /* unreadable save: start fresh */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage blocked: play on without saving */ } };

// CSS @font-face can't read embedded fonts on a file:// page, so hand over the bytes
await Promise.all([[500, font500], [700, font700]].map(([weight, bytes]) => new FontFace('Rajdhani', bytes, { weight: `${weight}` }).load().then(f => document.fonts.add(f)))).catch(() => {});
const gfx = await createGfx(document.getElementById('view'));
const world = createWorld(gfx);
const { camera, look } = gfx, { player, hero } = world;

let mode = 'menu', sim = null, active = save, shiftNo = -1, pilot = null, t = 0, shake = 0;
const cam = { yaw: Math.PI, pitch: 0.2, pos: V(0, 5, 20), at: V(), looked: -9, settle: false };
const move = { x: 0, z: 0, speed: 0, yaw: Math.PI, turn: 0, step: 0 };

// ---------------------------------------------------------------- input
const keys = new Set(), stick = { x: 0, y: 0, id: null }, view = document.getElementById('view');
let sprintHeld = false;
addEventListener('keydown', e => {
  if (e.repeat && !e.code.startsWith('Arrow')) return;
  keys.add(e.code);
  unlock();
  if (mode === 'trailer' && /Escape|Space|Enter/.test(e.code)) { e.preventDefault(); return endTrailer(); }
  if (e.code === 'KeyM') ui.toast(toggleSound() ? 'Sound on' : 'Sound off');
  if (mode === 'pause' && /Escape|KeyP/.test(e.code)) return resume();
  if (mode !== 'play') return;
  if (/Escape|KeyP/.test(e.code)) return pause();
  if (e.code === 'KeyF') return togglePilot();
  if (e.code === 'KeyE') ui.press('E');
  if (/^Digit[1-9]$/.test(e.code)) ui.press(e.code[5]);
  if (/Space|Arrow|Tab/.test(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); if (mode === 'play' && !query.has('test')) pause(); });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'play' && locked) pause(); locked = !!document.pointerLockElement; });
let locked = false, drag = null;
view.addEventListener('pointerdown', e => {
  unlock();
  if (mode === 'trailer') return;
  if (mode !== 'play') return;
  if (e.pointerType === 'mouse') { view.requestPointerLock?.()?.catch?.(() => {}); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
  if (e.clientX < innerWidth * 0.45 && stick.id === null) Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
  else drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
addEventListener('pointermove', e => {
  if (locked) return turnCam(e.movementX, e.movementY, 0.0024);
  if (e.pointerId === stick.id) {
    const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, k = Math.min(1, 52 / Math.hypot(dx, dy) || 0) / 52;
    stick.x = dx * k; stick.y = dy * k;
    document.querySelector('#stick i').style.transform = `translate(${stick.x * 38}px, ${stick.y * 38}px)`;
  } else if (drag?.id === e.pointerId) { turnCam(e.clientX - drag.x, e.clientY - drag.y, 0.0095); drag.x = e.clientX; drag.y = e.clientY; }
});
const lift = e => { if (e.pointerId === stick.id) { Object.assign(stick, { x: 0, y: 0, id: null }); document.querySelector('#stick i').style.transform = ''; } if (drag?.id === e.pointerId) drag = null; };
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
const runBtn = document.getElementById('run');
runBtn.onpointerdown = () => { sprintHeld = true; };
runBtn.onpointerup = runBtn.onpointercancel = runBtn.onpointerleave = () => { sprintHeld = false; };
document.getElementById('up').onclick = () => (pilot ? togglePilot() : pause());
function turnCam(dx, dy, k) { cam.looked = t; cam.settle = false; cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch + dy * k, -0.35, 1.1); }
const axis = (a, b, c, d) => (keys.has(a) || keys.has(b) ? 1 : 0) - (keys.has(c) || keys.has(d) ? 1 : 0);
const input = () => ({ x: axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft') + stick.x, y: axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown') - stick.y, fast: sprintHeld || keys.has('ShiftLeft') || keys.has('ShiftRight'), brake: keys.has('Space') });

// ---------------------------------------------------------------- sim events become sound, sparks and messages
const padTop = p => { const s = SOCKETS[p.socket]; return V(s.x, s.y + 1, s.z); };
function onEvent(type, d) {
  if (mode !== 'play') { if (type === 'place') world.burst(padTop(d.pad), world.glow(d.crate.tier), 10); return; }
  const near = v => world.craft.get(v)?.pos || V(0, 10, 0);
  switch (type) {
    case 'order': if (d.flash) { sfx('alert'); ui.toast(`Flash drop: ${SECTORS[d.sector].name}, $${d.pay}`, TIERS[2].color); } break;
    case 'take': sfx('pick'); break;
    case 'route': sfx('route'); break;
    case 'place': sfx('place'); world.burst(padTop(d.pad), world.glow(d.crate.tier), 14); break;
    case 'misroute': sfx('bad'); world.burst(padTop(d), world.red, 30); ui.toast(d.jam ? `Misroute. ${TIERS[d.tier].pad} pad jammed` : 'Wrong pad. Crate sent back', '#ff6a5a'); break;
    case 'fine': if (d.why !== 'Misroute') { ui.toast(`${d.why}: -$${d.n}`, '#ff6a5a'); sfx('bad'); } break;
    case 'call': sfx('call'); break;
    case 'dock': sfx('dock'); world.burst(near(d), world.white, 10, 4); break;
    case 'launch': sfx('launch'); shake = 0.35; world.burst(near(d), world.white, 24, 6); break;
    case 'hit': sfx('hit'); world.burst(near(d.v), world.red, 24, 9); if (d.v === pilot) shake = 1; else ui.toast(`${FLEET[d.v.type].name}: ${d.why.toLowerCase()}`, '#ff6a5a'); break;
    case 'paid': sfx('paid'); if (d.v === pilot) togglePilot(); ui.toast(`+$${d.pay}${d.late ? ', late' : d.hurt ? ', damaged' : d.combo > 1 ? `, combo ×${d.combo}` : ''}`, d.late || d.hurt ? '#ffab3d' : '#62f0b8'); break;
    case 'event': sfx('alert'); ui.toast(d.text, '#ffab3d'); break;
    case 'over': finish(d); break;
  }
}

// ---------------------------------------------------------------- what the player can do from here
const dist = (p, x, z) => Math.hypot(p.x - x, p.z - z);
function station(key) {
  const st = sim.stations[key], c = st.queue[0], what = key === 'arm' ? 'Arm console' : 'Crane console';
  if (st.move) return { title: what, note: `Moving to the ${TIERS[st.move.pad.tier].pad} pad`, actions: [] };
  if (!c) return { title: what, note: key === 'arm' ? 'The belt is empty' : 'No containers on the line', actions: [] };
  return {
    title: `${what}: ${TIERS[c.tier].name} ${c.box ? 'container' : 'crate'}`, note: 'Choose the pad that matches its colour',
    actions: sim.pads.map((p, i) => ({ key: `${i + 1}`, label: TIERS[p.tier].pad, small: p.jam > 0 ? 'jammed' : `${p.crates.length}/${p.max}`, color: TIERS[p.tier].color, off: !sim.room(p), run: () => sim.route(key, p) })),
  };
}
function padPanel(p) {
  const T = TIERS[p.tier], v = p.vehicle, kg = Math.round(p.crates.reduce((n, c) => n + c.kg, 0));
  if (sim.held) return { title: `${T.pad} pad`, note: `Holding a ${TIERS[sim.held.tier].name} crate`, actions: [{ key: 'E', label: 'Set it down', color: T.color, off: !sim.room(p), run: () => sim.drop(p) }] };
  if (v?.state === 'arriving') return { title: `${T.pad} pad`, note: `${FLEET[v.type].name} on approach`, actions: [] };
  if (v?.cargo.length) {
    const F = FLEET[v.type], row = sim.lanes[v.sector];
    return { title: `Launch the ${F.name} to ${SECTORS[v.sector].name}`, note: `${v.cargo.length}/${F.slots} loaded. Pick a lane`, actions: LANES.map((n, i) => ({ key: `${i + 1}`, label: n, small: row[i].closed > 0 ? row[i].why : row[i].c > 0.72 ? 'jammed' : row[i].c > 0.45 ? 'busy' : 'clear', color: row[i].closed > 0 || row[i].c > 0.72 ? '#ff6a5a' : row[i].c > 0.45 ? '#ffab3d' : '#58e2c8', run: () => sim.dispatch(p, i) })) };
  }
  const stuck = v && p.crates.length && !p.crates.some(c => sim.fits(v, c));
  return {
    title: `${T.pad} pad`, note: stuck ? `The ${FLEET[v.type].name} can't lift this. Swap it.` : p.crates.length ? `${p.crates.length} staged, ${kg} kg` : v ? `${FLEET[v.type].name} ready. Waiting for ${T.name} crates` : `Takes ${T.name} crates. Call a vehicle`,
    actions: Object.entries(FLEET).map(([k, F], i) => ({ key: `${i + 1}`, label: F.name, small: `${sim.free(k)} free`, off: !sim.free(k) || v?.type === k, run: () => sim.call(p, k) })),
  };
}
function whereAmI() {
  const p = player.position;
  let best = null, d = Infinity;
  for (const q of sim.pads) { const s = SOCKETS[q.socket], k = dist(p, s.x, s.z); if (k < PAD_R + 3.2 && k < d) { d = k; best = q; } }
  if (best) return padPanel(best);
  if (!sim.held) {
    let crate = null;
    d = 2.5;
    sim.stations.arm.queue.forEach((c, i) => { const v = world.seen.get(c.id), k = v ? dist(p, v.pos.x, v.pos.z) : 9; if (k < d) { d = k; crate = c; } });
    if (crate) return { title: `${TIERS[crate.tier].name} crate for ${SECTORS[crate.order.sector].name}`, note: `${crate.kg} kg`, actions: [{ key: 'E', label: 'Pick it up', color: TIERS[crate.tier].color, run: () => sim.take(crate) }] };
  }
  for (const k of ['arm', 'crane']) if (dist(p, CONSOLES[k].x, CONSOLES[k].z) < 2.6) return station(k);
  return null;
}
/** One next step, in words and as a marker in the world. */
function advise() {
  const at = p => { const s = SOCKETS[p.socket]; return [s.x, s.y + 2.4, s.z]; }, tint = p => TIERS[p.tier].color;
  if (sim.held) {
    const T = TIERS[sim.held.tier], p = sim.pads.filter(p => p.tier === sim.held.tier).sort((a, b) => dist(player.position, SOCKETS[a.socket].x, SOCKETS[a.socket].z) - dist(player.position, SOCKETS[b.socket].x, SOCKETS[b.socket].z))[0];
    return { text: `Carry it to the ${T.pad} pad.${sim.held.tier === 1 ? " Don't sprint, it's fragile." : ''}`, target: at(p), color: T.color };
  }
  const ready = sim.pads.find(p => p.vehicle?.state === 'docked' && p.vehicle.cargo.length && !p.crates.some(c => sim.fits(p.vehicle, c)));
  if (ready) return { text: `${FLEET[ready.vehicle.type].name} loaded on the ${TIERS[ready.tier].pad} pad. Launch it.`, target: at(ready), color: tint(ready) };
  const bare = sim.pads.find(p => p.crates.length && (!p.vehicle || (p.vehicle.state === 'docked' && !p.vehicle.cargo.length && !p.crates.some(c => sim.fits(p.vehicle, c)))));
  if (bare) return { text: `${TIERS[bare.tier].pad} pad needs ${bare.crates[0].box ? 'a Heavy Drone' : bare.crates.length > 2 ? 'a Hover-Van' : 'a vehicle'}.`, target: at(bare), color: tint(bare) };
  for (const k of ['crane', 'arm']) { const c = sim.stations[k].queue[0]; if (c && !sim.stations[k].move) return { text: k === 'crane' ? 'Container on the line. Route it from the crane console.' : `${TIERS[c.tier].name} crate on the belt. Send it from the arm console or carry it.`, target: [CONSOLES[k].x, 1.6, CONSOLES[k].z], color: TIERS[c.tier].color }; }
  return sim.fleet.some(v => v.state === 'flying') ? { text: ui.touch ? 'All clear. Tap a run to fly it yourself.' : 'All clear. Press F to fly a run yourself.' } : { text: 'Manifests incoming.' };
}

// ---------------------------------------------------------------- flying by hand
function togglePilot(id) {
  if (pilot) { pilot.piloted = false; pilot.bank = 0; pilot = null; look.speed.value = 0; document.getElementById('up').textContent = 'Pause'; document.getElementById('run').textContent = 'Sprint'; return; }
  const v = id ? sim.fleet.find(v => v.id === id) : sim.fleet.filter(v => v.state === 'flying').sort((a, b) => a.p - b.p)[0];
  if (v?.state !== 'flying') return;
  Object.assign(v, { piloted: true, heat: 0, lift: v.lift ?? (v.lane - 1) * LANE_GAP, ox: v.ox || 0, vx: 0, vy: 0, bank: 0 });
  pilot = v;
  sfx('whoosh');
  document.getElementById('up').textContent = 'Autopilot';
  document.getElementById('run').textContent = 'Boost';
}
function fly(dt) {
  for (const v of sim.fleet) if (v.state === 'flying' && !v.piloted && v.lift !== undefined) { v.lift = damp(v.lift, (v.lane - 1) * LANE_GAP, 1.5, dt); v.ox = damp(v.ox, 0, 1.5, dt); } else if (v.state !== 'flying') { v.lift = undefined; v.ox = 0; v.bank = 0; }
  if (!pilot) return;
  const v = pilot, i = input(), w = sim.wind, k = FLEET[v.type].wind, boosting = i.fast && v.stall <= 0;
  v.boost = damp(v.boost, boosting ? 1.75 : i.brake ? 0.55 : 1.1, 3, dt);
  v.heat = clamp(v.heat + dt * (boosting ? 0.24 : -0.2), 0, 1);
  if (v.heat >= 1) { v.heat = 0.4; v.stall = 2.2; sim.hit(v, 8, 'Engine stall'); ui.toast('Overheated. Engine stall', '#ff6a5a'); }
  v.vx = damp(v.vx, i.x * 21 + w.x * w.power * 7 * k, 4, dt);
  v.vy = damp(v.vy, i.y * 17, 4, dt);
  v.ox = clamp(v.ox + v.vx * dt, -24, 24);
  v.lift = clamp(v.lift + v.vy * dt, -LANE_GAP * 1.4, LANE_GAP * 1.4);
  v.lane = clamp(Math.round(v.lift / LANE_GAP) + 1, 0, 2);
  v.bank = -v.vx * 0.026;
  look.speed.value = damp(look.speed.value, calm ? 0 : clamp((v.boost - 1.1) * 0.9, 0, 0.6), 4, dt);
  const me = world.craft.get(v)?.pos;
  if (me) for (const a of world.lanes) if (a.on && a.s === v.sector && !(a.hit > t) && a.pos.distanceTo(me) < 3.7) {
    a.hit = t + 3;
    sim.hit(v, 14);
    v.vx += Math.sign(v.ox - a.ox || 1) * 26;
  }
}

// ---------------------------------------------------------------- on foot
function walk(dt) {
  const i = pilot ? { x: 0, y: 0 } : input(), p = player.position;
  const mag = Math.min(1, Math.hypot(i.x, i.y)), a = Math.atan2(i.x, i.y);
  const top = (i.fast ? 10 : 6.4) * (1 + 0.12 * sim.up.boots) * (sim.held ? 0.88 : 1);
  const heading = cam.yaw - a, vx = Math.sin(heading) * top * mag, vz = Math.cos(heading) * top * mag;
  move.x = damp(move.x, vx, 18, dt);
  move.z = damp(move.z, vz, 18, dt);
  const gust = sim.wind.power * (Math.abs(p.x) > 8 || p.z > 26 ? 0.9 : 0.25) * (pilot ? 0 : 1);
  const nx = p.x + (move.x + sim.wind.x * gust) * dt, nz = p.z + (move.z + sim.wind.z * gust) * dt;
  const clear = (x, z) => ground(x, z) !== null && !sim.pads.some(q => q.vehicle?.state === 'docked' && dist(SOCKETS[q.socket], x, z) < 2.3 && dist(SOCKETS[q.socket], x, z) < dist(SOCKETS[q.socket], p.x, p.z));
  if (clear(nx, nz)) { p.x = nx; p.z = nz; } else if (clear(nx, p.z)) { p.x = nx; move.z *= 0.5; } else if (clear(p.x, nz)) { p.z = nz; move.x *= 0.5; } else { move.x = move.z = 0; }
  p.y = damp(p.y, ground(p.x, p.z) ?? p.y, 18, dt);
  move.speed = Math.hypot(move.x, move.z);
  let turn = 0;
  if (mag > 0.05) { turn = Math.atan2(Math.sin(heading - player.rotation.y), Math.cos(heading - player.rotation.y)); player.rotation.y += turn * (1 - Math.exp(-18 * dt)); }
  if (i.fast && mag > 0.5) sim.jostle(dt);
  if ((move.step += move.speed * dt) > 2) { move.step = 0; sfx('step'); }
  // swing round behind the courier: steer with the stick while moving, finish the turn on stopping. A manual look wins for a moment.
  if (!pilot && t - cam.looked > 0.5) {
    if (mag > 0.05) { cam.yaw -= Math.sin(a) * mag * 2.8 * dt; cam.pitch = damp(cam.pitch, 0.2, 3, dt); cam.settle = true; }
    else if (cam.settle) {
      const off = Math.atan2(Math.sin(player.rotation.y - cam.yaw), Math.cos(player.rotation.y - cam.yaw));
      cam.yaw += off * (1 - Math.exp(-9 * dt));
      if (Math.abs(off) < 0.02) cam.settle = false;
    }
  }
  hero.animate(dt, move.speed, sim.held ? 1 : 0, turn * 8, panel && !sim.held && move.speed < 0.4 ? 1 : 0);
}
const aim = V(), eye = V();
function follow(dt) {
  if (pilot && world.craft.has(pilot)) {
    const c = world.craft.get(pilot), back = 11 + look.speed.value * 5;
    eye.set(c.pos.x - Math.sin(c.yaw) * back, c.pos.y + 4.1, c.pos.z - Math.cos(c.yaw) * back);
    aim.set(c.pos.x + Math.sin(c.yaw) * 14, c.pos.y + 0.8, c.pos.z + Math.cos(c.yaw) * 14);
    // carry the craft's own motion so the camera trails its steering and not its speed
    cam.pos.addScaledVector(c.vel, dt).lerp(eye, 1 - Math.exp(-13 * dt));
    if (cam.pos.distanceTo(eye) > 40) cam.pos.copy(eye);
    cam.at.addScaledVector(c.vel, dt).lerp(aim, 1 - Math.exp(-16 * dt));
    setFov(lerp(60, 84, look.speed.value), dt);
  } else {
    const p = player.position, cy = Math.cos(cam.pitch), r = 4.7;
    aim.set(p.x - Math.cos(cam.yaw) * 0.55, p.y + 1.72, p.z + Math.sin(cam.yaw) * 0.55);
    eye.set(aim.x - Math.sin(cam.yaw) * cy * r, Math.max(p.y + 0.35, aim.y + Math.sin(cam.pitch) * r), aim.z - Math.cos(cam.yaw) * cy * r);
    const far = cam.pos.distanceTo(eye) > 30;
    cam.pos.lerp(eye, far ? 1 : 1 - Math.exp(-34 * dt));
    cam.at.lerp(aim, far ? 1 : 1 - Math.exp(-40 * dt));
    setFov(56 + clamp(move.speed - 5, 0, 4) * 1.4, dt);
  }
  camera.position.copy(cam.pos);
  camera.lookAt(cam.at);
}
function setFov(f, dt) { const n = dt ? damp(camera.fov, f, 5, dt) : f; if (Math.abs(n - camera.fov) > 0.01) { camera.fov = n; camera.updateProjectionMatrix(); } }

// ---------------------------------------------------------------- trailer
const curve = (...p) => new THREE.CatmullRomCurve3(p.map(a => V(...a)));
const ease = k => k * k * (3 - 2 * k);
const OVERLOOK = [-15, 5.7, 46.6];
function heroShot(k) { // the title composition: courier left of frame, depot beyond
  const portrait = innerWidth < innerHeight;
  camera.position.set(-17.1 + 0.55 * k, 8.15 + 0.1 * Math.sin(k * 5), 50.7 - 0.5 * k);
  camera.lookAt(portrait ? -12.5 : 0.6 + 0.8 * k, 5.0, 24);
  setFov(portrait ? 78 : 56);
}
const place = (x, y, z, yaw, dt, speed = 0) => { player.position.set(x, y, z); player.rotation.y = yaw; hero.animate(dt, speed); };
function ride(type, k, back, up, side) { // track a live vehicle, or the front of a busy lane if none is flying
  const c = [...world.craft].find(([v]) => v.state === 'flying' && v.p > 0.12 && v.p < 0.8)?.[1];
  const p = c?.pos || world.lanePoint(1, 0.3 + k * 0.1, 6, V()), yaw = c ? c.yaw : 0;
  camera.position.set(p.x - Math.sin(yaw) * back + Math.cos(yaw) * side, p.y + up, p.z - Math.cos(yaw) * back - Math.sin(yaw) * side);
  camera.lookAt(p.x + Math.sin(yaw) * 6, p.y + 0.5, p.z + Math.cos(yaw) * 6);
}
const glide = curve([-190, 34, 330], [-120, 26, 250], [-62, 30, 165], [-34, 26, 96]), sweep = curve([34, 9, 40], [30, 7, 12], [22, 5, -6]);
const SHOTS = [
  { secs: 6, text: 'Neo-Strata, 09:00', fov: 50, run: (k) => { const q = glide.getPoint(ease(k) * 0.98); camera.position.copy(q); camera.lookAt(0, 24 - 14 * k, -24); } },
  { secs: 3.6, fov: 62, run: k => ride('van', k, 12 - 3 * k, 2.6, 4 - 7 * k) },
  { secs: 4.4, text: 'Every crate has a clock', fov: 50, cue: stage, run: k => { camera.position.set(10 - 1.5 * k, 9.6 + 1.4 * k, 1 + 2 * k); camera.lookAt(0.5 - 4 * k, 12.6 - 0.8 * k, -11 + 9 * k); } },
  { secs: 4, fov: 46, cue: () => { const c = sim.stations.arm.queue[0]; if (c) { sim.stations.arm.move = null; sim.route('arm', sim.pads.find(p => p.tier === c.tier)); } }, run: k => { camera.position.set(20.5 - 2.4 * k, 1.5 + 0.9 * k, -14.5 - 0.8 * k); camera.lookAt(15.6, 2.3, -21.5); } },
  { secs: 4.2, text: 'One dispatcher', fov: 44, run: (k, dt) => { const z = 14 - 21 * k; place(0.6, 0.01, z, Math.PI, dt, 6.6); camera.position.set(2.7 - 0.9 * k, 0.75 + 0.5 * k, z - 4.4 + 0.6 * k); camera.lookAt(0.5, 1.25, z); } },
  { secs: 4.4, text: 'One rooftop', fov: 54, cue: () => { bots = true; for (const p of sim.pads) if (p.vehicle?.cargo.length) sim.dispatch(p, 2); }, run: k => { camera.position.copy(sweep.getPoint(ease(k))); camera.lookAt(6 - 10 * k, 2, 2 - 10 * k); } },
  { secs: 3.4, fov: 66, run: k => ride('car', k, 8, 1.3, -3 + 5 * k) },
  { secs: 3, text: 'Keep the sky moving', fov: 40, run: (k, dt) => { place(...OVERLOOK, Math.PI - 0.3, dt); camera.position.set(-13.3 - 0.5 * k, 7.0, 44.6 - 0.1 * k); camera.lookAt(-15.05, 7.02, 46.6); } },
];
/** Dress the depot for the close shots: a container on the move, a vehicle on every pad, a full belt. */
function stage() {
  bots = false;
  const box = sim.shift, crane = sim.stations.crane;
  sim.shift = { ...box, box: 1 };
  while (!crane.queue.length) sim.spawn();
  sim.shift = { ...box, box: 0 };
  for (let i = 0; i < 9; i++) sim.spawn();
  sim.shift = box;
  crane.move = null;
  const c = crane.queue[0], pad = sim.pads.find(p => p.tier === c.tier);
  pad.crates.length = 0;
  sim.route('crane', pad);
  crane.move.secs = 6;
  sim.pads.forEach((p, i) => sim.call(p, ['van', 'car', 'van', 'car', 'drone', 'drone'][i]));
}
let bots = true;
const trail = { i: -1, t: 0 };
function startTrailer() {
  mode = 'trailer';
  ui.closeScreen();
  ui.showHud(false);
  ui.cinema(true);
  ui.skipButton(endTrailer);
  attract();
  for (let i = 0; i < 900; i++) { sim.step(1 / 20); if (i % 24 === 0) autoplay(sim); } // a depot already mid-shift
  trail.i = -1;
  trail.t = 1e9;
  setIntensity(0.85);
}
function endTrailer() {
  bots = true;
  ui.cinema(false);
  sfx('boom');
  look.flash.value = calm ? 0 : 0.7;
  shake = 0.6;
  menu(true);
}
function runTrailer(dt) {
  trail.t += dt;
  if (trail.i < 0 || trail.t >= SHOTS[trail.i].secs) {
    trail.i++;
    trail.t = 0;
    if (trail.i === SHOTS.length) return endTrailer();
    const s = SHOTS[trail.i];
    sfx(s.text ? 'boom' : 'whoosh');
    if (trail.i === SHOTS.length - 1) sfx('rise');
    s.cue?.();
    ui.card(s.text, s.secs);
    setFov(s.fov);
  }
  const s = SHOTS[trail.i];
  s.run(trail.t / s.secs, dt);
  look.fade.value = smoothstep(trail.t, 0, 0.22) * smoothstep(s.secs - trail.t, 0, 0.16);
}

// ---------------------------------------------------------------- modes
let panel = null, botWait = 0, back = null;
/** The depot runs itself behind the menus. */
function attract() {
  world.setLayout(save.layout);
  sim = new Sim(SANDBOX, save, { emit: onEvent });
}
function menu(slam) {
  if (pilot) togglePilot();
  mode = 'menu';
  look.fade.value = 1;
  look.speed.value = 0;
  document.exitPointerLock?.();
  ui.showHud(false);
  if (!sim || sim.shift !== SANDBOX || active !== save) { active = save; attract(); }
  setIntensity(0.4);
  const home = () => ui.title(save, on);
  const on = {
    brief: n => brief(+n), blitz: () => brief(-2), sandbox: () => brief(-3),
    shifts: () => ui.shifts(save, { brief: n => brief(+n), back: home }),
    depot: () => depot(home), how: () => ui.how({ back: home }, gfx.report()), trailer: startTrailer,
  };
  back = home;
  ui.title(save, on, slam);
}
const shiftFor = n => (n === -2 ? BLITZ : n === -3 ? SANDBOX : SHIFTS[n]);
function brief(n) { ui.brief(shiftFor(n), { start: () => start(n), depot: () => depot(() => brief(n)), back: () => menu() }); }
function depot(done) { ui.depot(save, { back: done, buy: k => { if (buy(save, k)) { sfx('paid'); store(); attract(); } }, changed: () => { store(); attract(); } }); }

function start(n) {
  unlock();
  shiftNo = n;
  if (n === -2) { if (save.cash < BLITZ.stake) return menu(); save.cash -= BLITZ.stake; store(); }
  // the sandbox is a copy with everything fitted, so nothing there touches the campaign
  active = n === -3 ? { ...newSave(), up: { van: 2, car: 2, drone: 2, pad: 2, crane: 2, sorter: 0, battery: 2, boots: 1, rack: 2 }, layout: { pads: { ...save.layout.pads }, racks: [], express: 'A' } } : save;
  if (n === -3) { const free = Object.keys(SOCKETS).filter(k => !(k in active.layout.pads)); free.forEach((k, i) => { active.layout.pads[k] = i; }); active.layout.racks = Object.keys(active.layout.pads).slice(0, 2); }
  world.setLayout(active.layout);
  sim = new Sim(shiftFor(n), active, { emit: onEvent });
  pilot = null;
  player.position.set(0, 0, 4);
  player.rotation.y = cam.yaw = Math.PI;
  cam.pitch = 0.2;
  cam.pos.set(6, 14, 34);
  look.fade.value = 0;
  mode = 'play';
  ui.closeScreen();
  ui.showHud(true);
  view.focus?.();
  ui.toast(`${sim.shift.name}. Depot open.`);
}
function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  document.exitPointerLock?.();
  const h = { resume, quit: () => { if (sim.shift === SANDBOX) menu(); else sim.finish('fired'); },
    layout: () => ui.depot(active, { back: () => ui.pause(h, true), buy() {}, changed() { sim = new Sim(SANDBOX, active, { emit: onEvent }); world.setLayout(active.layout); } }, true) };
  ui.pause(h, sim.shift === SANDBOX);
}
function resume() { mode = 'play'; ui.closeScreen(); }
function finish(o) {
  if (pilot) togglePilot();
  mode = 'result';
  document.exitPointerLock?.();
  ui.showHud(false);
  sfx(o.won ? 'paid' : 'bad');
  sfx('boom');
  const n = shiftNo;
  if (n === -2) save.cash += o.won ? o.earned + BLITZ.stake : 0;
  else {
    save.cash += Math.max(0, Math.round(o.won ? o.earned : o.earned / 2));
    if (o.won) { save.shift = Math.max(save.shift, n + 1); if (!save.best[n] || o.earned > save.best[n].earned) save.best[n] = { grade: o.grade, earned: o.earned }; }
  }
  store();
  const again = () => ui.result(o, shiftFor(n), o.won && n >= 0 && n + 1 < SHIFTS.length, { next: () => brief(n + 1), again: () => brief(n), depot: () => depot(again), back: () => menu() });
  again();
}

// ---------------------------------------------------------------- frame
const pr = V();
function drawTags() {
  const list = [], add = (key, x, y, z, title, note, color) => {
    pr.set(x, y, z);
    const d = pr.distanceTo(camera.position);
    pr.project(camera);
    if (pr.z < 1 && Math.abs(pr.x) < 0.95 && pr.y > -0.8 && pr.y < 0.62 && d < 75) list.push({ key, x: (pr.x + 1) / 2 * innerWidth, y: (1 - pr.y) / 2 * innerHeight, title, note, color });
  };
  if (!pilot) for (const p of sim.pads) {
    const s = SOCKETS[p.socket], v = p.vehicle, T = TIERS[p.tier];
    add(p.socket, s.x, s.y + 4.6, s.z, `${T.pad} pad`, p.jam > 0 ? `Jammed ${Math.ceil(p.jam)}s` : v?.cargo.length ? `${FLEET[v.type].name}, ${v.cargo.length} loaded` : v ? `${FLEET[v.type].name}${p.crates.length ? `, ${p.crates.length} staged` : ''}` : p.crates.length ? `${p.crates.length} staged` : T.name, T.color);
  }
  ui.tags(list);
}
let last = performance.now(), mapAt = 0;
function frame(dt) {
  t += dt;
  let guide = null;
  if (mode === 'play') {
    sim.step(dt);
    if (mode === 'play') {
      fly(dt);
      panel = pilot ? null : whereAmI();
      walk(dt);
      guide = pilot ? null : advise();
      setIntensity(clamp(0.5 + sim.orders.length * 0.06, 0.5, 1));
      look.fade.value = Math.min(1, look.fade.value + dt * 1.6);
    }
  } else if (mode !== 'pause') {
    if (mode !== 'result') { sim.step(dt); if (bots && (botWait -= dt) < 0) { autoplay(sim); botWait = 0.9; } }
    if (mode === 'menu' || mode === 'result') { place(...OVERLOOK, Math.PI - 0.32, dt); heroShot(calm ? 0 : Math.sin(t * 0.11)); }
  }
  player.updateMatrixWorld();
  world.update(mode === 'pause' ? 0 : dt, t, sim, guide, camera);
  if (mode === 'play') {
    follow(dt);
    ui.context(panel);
    ui.hud(sim, { guide, pilot, onRun: togglePilot });
    drawTags();
    if ((mapAt -= dt) < 0) { mapAt = 0.1; ui.minimap(sim, player, world.craft); }
  } else if (mode === 'trailer') runTrailer(dt);
  shake = Math.max(0, shake - dt * 1.8);
  if (shake && !calm) { camera.position.x += (Math.random() - 0.5) * shake * 0.35; camera.position.y += (Math.random() - 0.5) * shake * 0.35; }
  look.flash.value = Math.max(0, look.flash.value - dt * 1.3);
  gfx.render(dt, pilot ? camera.position : mode === 'play' ? player.position : pr.set(0, 0, -4));
}
function loop(now) {
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
  last = now;
  if (!document.hidden) frame(dt);
  requestAnimationFrame(loop);
}

if (query.has('test')) window.game = { get sim() { return sim; }, get mode() { return mode; }, get pilot() { return pilot; }, player, camera, cam, gfx, world, frame, start, menu, startTrailer, togglePilot, trail, SHOTS, save, finish: w => sim.finish(w), THREE };
attract();
if (calm || query.has('menu')) menu(); else startTrailer();
frame(0.016);
const boot = document.getElementById('boot');
boot.style.opacity = 0;
setTimeout(() => boot.remove(), 800);
if (!query.has('still')) requestAnimationFrame(loop);

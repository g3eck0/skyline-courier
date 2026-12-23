import './style.css';
import f500 from '../assets/saira-500.woff2';
import f700 from '../assets/saira-700.woff2';
import fHead from '../assets/michroma-400.woff2';
import { Raycaster, Vector2 } from 'three';
import { createGfx, QUALITY } from './gfx.js';
import { createStage } from './stage.js';
import { createCamera } from './camera.js';
import { createPick } from './pick.js';
import { createUI, money } from './ui.js';
import { Sim, newSave, STAGES } from './sim.js';
import { sound, startAudio, mute, weather } from './audio.js';

for (const [w, b] of [[500, f500], [700, f700]]) document.fonts.add(await new FontFace('Saira', b, { weight: w }).load());
document.fonts.add(await new FontFace('Michroma', fHead).load());
const $ = id => document.getElementById(id), KEY = 'night-shift-scifi-save', args = new URLSearchParams(location.search);
let save = null, gone = 0;
if (!args.has('fresh')) try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.packages) { save = { ...newSave(), ...s, event: null }; gone = (Date.now() - s.seen) / 1000; for (const o of save.offers) if (o.ttl === null) o.ttl = Infinity; } } catch { /* start fresh */ }
const played = !!save, sim = new Sim(save || newSave());
for (const v of sim.s.docks) if (v?.state === 'arriving') v.t = Math.max(v.t, 0);

let gfx;
try { gfx = await createGfx($('view')); } catch (e) { $('title').innerHTML = `<h1>NIGHT SHIFT</h1><p>This browser couldn’t start 3D graphics. Try an up-to-date Chrome or Edge.</p><p class="dim">${String(e.message || e).slice(0, 160)}</p>`; throw e; }
const stage = createStage(gfx, sim, sound), view = createCamera(gfx, stage, sim), pick = createPick(gfx, stage, sim);
let paused = true, muted = false, erased = false;
const store = () => { if (erased || args.has('fresh')) return; sim.s.seen = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(sim.s)); } catch { /* storage full or private */ } };
const root = document.documentElement;
async function enterFull() { await root.requestFullscreen({ navigationUI: 'hide' }); screen.orientation?.lock?.('landscape').catch(() => {}); navigator.keyboard?.lock?.(['Escape']).catch(() => {}); } // Escape then closes menus; hold it to leave
const sys = {
  isFull: () => !!document.fullscreenElement,
  full() { // browsers only allow this straight after a touch, click or key, which a gamepad button may not count as
    if (document.fullscreenElement) return document.exitFullscreen();
    if (!document.fullscreenEnabled) return ui.toast('This browser has no fullscreen. Add the page to your home screen instead', 'amber');
    enterFull().catch(() => { ui.toast('Tap the screen once to go fullscreen'); addEventListener('pointerup', () => enterFull().catch(() => {}), { once: true }); });
  },
  pause: v => { paused = v; }, quality: () => QUALITY[gfx.level].name, nextQuality: () => gfx.setLevel((gfx.level + 1) % 3), muted: () => muted, mute: () => mute(muted = !muted),
  reset: () => { erased = true; localStorage.removeItem(KEY); location.reload(); }, inCinema: () => view.cinema, cinema: v => { view.cinema = v; document.body.classList.toggle('cinema', v); gfx.look.bars.value = v ? .09 : 0; if (v) ui.toast('Tap, press a key or a button to go back'); },
};
const ui = createUI(sim, stage, view, sound, sys, pick);

// ---------------------------------------------------------------- news from the rules
const NEWS = {
  dump: () => { view.take({ x: -5.2, y: 1.1, z: -.4, isVector3: true }, 13, 4.2, -.16, .2); }, cash: e => { if (e.why === 'delivery') sound('cash'); else if (e.why === 'late') sound('bad'); else if (e.why === 'bonus') sound('bonus'); },
  contract: e => ui.toast(e.clean ? `${e.client}: all on time, ${money(e.bonus)} bonus` : `${e.client}: finished late, no bonus`, e.clean ? 'good' : 'amber'), lost: () => ui.toast('A box was lost', 'bad'),
  payday: e => { if (e.bill) ui.toast(`Payday: ${money(e.bill)} in wages`, 'amber'); }, quit: e => { ui.toast(`${e.name} quit over pay`, 'bad'); sound('bad'); }, hired: () => ui.toast('Hired. Starts right away', 'good'),
  weather: e => { weather(e.storm); ui.toast(e.storm ? 'Storm rolling in. Drones are grounded' : 'The storm has passed', e.storm ? 'amber' : 'cyan'); }, event: () => ui.trouble(), answer: e => { ui.closeEvent(); ui.toast(e.text); },
  stage: e => { ui.toast(`Welcome to the ${STAGES[e.stage].name}`, 'good'); view.take({ x: 0, y: 3.7 * e.stage + 1.5, z: 0 }, 15, 6, .35, .1, true); },
};

// ---------------------------------------------------------------- pointer: click or tap opens, mouse drag looks, swipe moves the cursor, two fingers look and zoom
const canvas = $('view'), fingers = new Map(), ray = new Raycaster(), ndc = new Vector2(); let moved = 0, pinch = 0, swipe = [0, 0], hover = null, rolled = 0;
const under = e => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, gfx.camera); return pick.at(ray.ray); };
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); if (fingers.size === 1) { moved = 0; swipe = [0, 0]; } pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const a = fingers.get(e.pointerId); if (!a) { if (e.pointerType === 'mouse') { hover = view.cinema || ui.popup() ? null : under(e); canvas.style.cursor = hover ? 'pointer' : ''; } return; }
  fingers.set(e.pointerId, e); const dx = e.clientX - a.clientX, dy = e.clientY - a.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 2) { const [p, q] = [...fingers.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); if (pinch) view.zoom((d - pinch) / 420); pinch = d; view.drag(dx / 2, dy / 2); }
  else if (e.pointerType === 'mouse') { if (moved > 6) view.drag(dx, dy); }
  else if (!ui.popup() && !view.cinema) { swipe[0] += dx; swipe[1] += dy; const i = Math.abs(swipe[0]) > Math.abs(swipe[1]) ? 0 : 1; if (Math.abs(swipe[i]) > 64) { ui.go(i ? 0 : Math.sign(swipe[0]), i ? Math.sign(swipe[1]) : 0); swipe = [0, 0]; } }
});
const lift = e => { const had = fingers.delete(e.pointerId); if (had && e.type === 'pointerup' && !fingers.size && moved < 10) tap(e); }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (view.cinema || ui.popup()) return; rolled += e.deltaY + e.deltaX; if (Math.abs(rolled) >= 60) { ui.step(Math.sign(rolled)); rolled = 0; } }, { passive: false });
function tap(e) {
  if (view.cinema) return sys.cinema(false);
  if (ui.popup()) return ui.close();
  const id = under(e); hover = null; if (id) ui.act(id); else ui.back();
}
addEventListener('contextmenu', e => { e.preventDefault(); if (e.pointerType !== 'touch' && T.classList.contains('out')) ui.back(); });

// ---------------------------------------------------------------- title
const T = $('title');
T.innerHTML = `<h1>NIGHT<br>SHIFT</h1><p>A garage, a drop zone and a city that never stops ordering.</p><div class="acts"><button class="btn go" id="play">${played ? 'Back to work' : 'Start the shift'}</button><button class="btn" id="how">How it works</button></div>`;
$('how').onclick = () => ui.help();
$('play').onclick = () => {
  if (matchMedia('(pointer: coarse)').matches && document.fullscreenEnabled && !document.fullscreenElement) enterFull().catch(() => {}); // handhelds and phones start fullscreen
  startAudio(); weather(sim.s.storm); T.classList.add('out'); $('hud').hidden = false; paused = false; view.cinema = false; gfx.look.bars.value = 0; ui.refresh();
  const cash = played && gone > 90 ? sim.away(gone) : 0;
  if (cash) { sim.pay(cash, 'away'); ui.ask('While you were out', `Your staff kept working and made ${money(cash)}.`, [['Collect', () => {}]], 0); }
};
addEventListener('pagehide', store); document.addEventListener('visibilitychange', () => { if (document.hidden) store(); });

// ---------------------------------------------------------------- loop
let last = performance.now(), tick = 0, saved = 0;
function frame(dt) {
  if (!paused) { sim.tick(dt); }
  for (const e of sim.log.splice(0)) { stage.event(e); NEWS[e.type]?.(e); }
  stage.update(dt);
  view.update(dt);
  ui.gamepad(dt);
  pick.mark(view.cinema || paused ? null : hover ? pick.list().find(i => i.id === hover) : ui.marked, dt);
  if ((tick -= dt) <= 0 && !$('hud').hidden) { tick = .15; ui.refresh(); }
  gfx.look.fade.value = Math.min(1, gfx.look.fade.value + dt * .9);
  gfx.render(dt);
  if ((saved += dt) > 5 && !paused) { saved = 0; store(); }
}
stage.update(.016); view.update(.016); gfx.probe();
if (!args.has('still')) { view.cinema = true; (function loop() { requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(.1, (n - last) / 1000); last = n; frame(dt); })(); }
window.game = { pick, sim, stage, view, ui, gfx, frame, sys, start: () => $('play').click() };

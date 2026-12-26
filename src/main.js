import './style.css';
import f500 from '../assets/saira-500.woff2';
import f700 from '../assets/saira-700.woff2';
import fHead from '../assets/michroma-400.woff2';
import { Raycaster, Vector2 } from 'three';
import { createGfx, QUALITY } from './gfx.js';
import { createStage } from './stage.js';
import { createCamera } from './camera.js';
import { createPick, touched } from './pick.js';
import { createUI, money } from './ui.js';
import { Sim, newSave, STAGES, START } from './sim.js';
import { sound, startAudio, weather } from './audio.js';
import { createCloud, usable } from './cloud.js';
import { settings, adopt, choose } from './settings.js';

for (const [w, b] of [[500, f500], [700, f700]]) document.fonts.add(await new FontFace('Saira', b, { weight: w }).load());
document.fonts.add(await new FontFace('Michroma', fHead).load());
const $ = id => document.getElementById(id), KEY = 'night-shift-scifi-save', args = new URLSearchParams(location.search);
const cloud = createCloud(), read = s => { const save = { ...newSave(), pace: 0, ...s, event: null }; for (const o of save.offers) if (o.ttl === null) o.ttl = Infinity; return save; };
const useSettings = o => { adopt(o); choose('gfx', settings.gfx); };
let save = null;
if (!args.has('fresh')) {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.packages) save = read(s); } catch { /* start fresh */ }
  const got = await Promise.race([cloud.pull().catch(() => null), new Promise(r => setTimeout(r, 4000))]); // the newer copy wins; a slow connection doesn't hold up the game
  if (got && usable(got.save) && got.save.seen > (save?.seen || 0)) { save = read(got.save); useSettings(got.settings); }
}
const played = !!save && save.time !== START, sim = new Sim(save || newSave());
for (const v of sim.s.docks) if (v?.state === 'arriving') v.t = Math.max(v.t, 0);

let gfx;
try { gfx = await createGfx($('view')); } catch (e) { $('title').innerHTML = `<h1>NIGHT SHIFT</h1><p>This browser couldn’t start 3D graphics. Try an up-to-date Chrome or Edge.</p><p class="dim">${String(e.message || e).slice(0, 160)}</p>`; throw e; }
const stage = createStage(gfx, sim, sound), view = createCamera(gfx, stage, sim), pick = createPick(gfx, stage, sim);
let paused = true, erased = false, speed = 1;
const store = () => { if (erased || args.has('fresh')) return; sim.s.seen = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(sim.s)); } catch { /* storage full or private */ } };
const upload = leaving => erased || args.has('fresh') || sim.s.time === START ? false : cloud.push(sim.s, settings, leaving);
const root = document.documentElement;
async function enterFull() { await root.requestFullscreen({ navigationUI: 'hide' }); screen.orientation?.lock?.('landscape').catch(() => {}); navigator.keyboard?.lock?.(['Escape']).catch(() => {}); } // Escape then closes menus; hold it to leave
const sys = {
  isFull: () => !!document.fullscreenElement,
  full() { // browsers only allow this straight after a touch, click or key, which a gamepad button may not count as
    if (document.fullscreenElement) return document.exitFullscreen();
    if (!document.fullscreenEnabled) return ui.toast('This browser has no fullscreen. Add the page to your home screen instead', 'amber');
    enterFull().catch(() => { ui.toast('Tap the screen once to go fullscreen'); addEventListener('pointerup', () => enterFull().catch(() => {}), { once: true }); });
  },
  pause: v => { paused = v; }, faster: () => { speed = sim.faster(speed); }, get speed() { return speed; }, quality: () => QUALITY[gfx.level].name, nextQuality: () => gfx.setLevel((gfx.level + 1) % 3),
  cloud, save() { store(); return upload(); }, reload() { store(); location.reload(); },
  async useCode(code) { // null when it worked; the page then reloads into that game
    let got; try { got = await cloud.use(code); } catch { return 'No connection. Try again in a moment.'; }
    if (!got || !usable(got.save)) return 'That code doesn’t match a saved game.';
    erased = true; localStorage.setItem(KEY, JSON.stringify(got.save)); useSettings(got.settings); location.reload(); return 'Loading that game…';
  },
  reset: async () => { erased = true; const s = { ...newSave(), seen: Date.now() }; localStorage.setItem(KEY, JSON.stringify(s)); await cloud.push(s, settings); location.reload(); }, inCinema: () => view.cinema, cinema: v => { view.cinema = v; document.body.classList.toggle('cinema', v); gfx.look.bars.value = v ? .09 : 0; if (v) ui.toast('Tap, press a key or a button to go back'); },
};
const ui = createUI(sim, stage, view, sound, sys, pick);

// ---------------------------------------------------------------- news from the rules
const NEWS = {
  delivered: e => { ui.gain(e); sound(e.tip ? 'tip' : 'cash', sim.s.streak); }, award: e => ui.award(e.k),
  contract: e => { ui.toast(`${e.client}: ${money(e.got)} earned${e.clean && e.streak > 1 ? `. ${e.streak} on time in a row` : ''}`, e.clean ? 'good' : 'cyan'); if (e.clean) sound('bonus'); }, lost: () => ui.toast('A box was lost', 'bad'),
  payday: e => { if (e.bill) ui.toast(`Payday: ${money(e.bill)} in wages`, 'amber'); }, quota: e => { ui.toast(`${e.client}: today’s boxes all delivered, ${money(e.bonus)} bonus`, 'good'); sound('bonus'); }, day: e => { if (!e.met) ui.toast(`${e.client}: ${e.got} of ${e.perDay} boxes on day ${e.day}. No bonus`, 'amber'); },
  term: e => ui.toast(e.all ? `${e.client}: contract complete, ${money(e.prize)} on top` : `${e.client}: contract over`, e.all ? 'good' : 'cyan'), signed: e => ui.toast(`Your manager signed ${e.client}`), raised: e => ui.toast(`${e.name} now earns ${money(e.wage)} a shift`),
  grade: e => ui.toast(`${e.name} is now ${/^[AE]/.test(e.grade) ? 'an' : 'a'} ${e.grade.toLowerCase()}${sim.crew('manager').length ? '' : '. A raise is due'}`, 'good'), trained: e => ui.toast(`${e.name} has learned the new job`, 'good'), quit: e => { ui.toast(`${e.name} quit over pay`, 'bad'); sound('bad'); }, hired: () => ui.toast('Hired. Starts right away', 'good'),
  late: e => { ui.toast(`Management is not happy: ${e.n > 1 ? `${e.n} boxes are` : 'a box is'} late`, 'bad'); sound('bad'); }, told: () => ui.toast('Management told everyone to treat the late boxes as urgent', 'amber'), calm: () => ui.toast('The late boxes are on their way. Management has calmed down', 'good'),
  rescue: e => ui.toast(`Management hired ${e.kind === 'android' ? 'an android' : `a ${e.kind}`} for the late boxes, ${sim.dockName(e.n).toLowerCase()}`, 'amber'), unload: e => ui.toast(`Management is making room for late boxes in the ${e.kind} at ${sim.dockName(e.n).toLowerCase()}`, 'amber'),
  risk: e => { ui.toast(`${e.client}: ${e.n < e.of ? `${e.n} of ${e.of} boxes` : e.n > 1 ? `all ${e.n} boxes` : 'the box'} will be late. ${e.why}`, 'bad'); sound('bad'); },
  night: e => { ui.toast(e.on ? 'Too late for another round. The delivery window opens at 06:00' : '06:00. The delivery window is open', e.on ? 'cyan' : 'good'); },
  weather: e => { ui.toast(e.storm ? 'Storm rolling in. Drones are grounded' : 'The storm has passed', e.storm ? 'amber' : 'cyan'); }, event: () => { if (sim.crew('manager').length) ui.toast('Trouble on the road. Your manager is on it', 'amber'); else ui.trouble(); }, answer: e => { ui.closeEvent(); ui.toast(e.text); },
  shift: e => ui.toast(e.on ? 'The crew is back' : sim.s.crew.some(m => m.night) ? 'The day crew has gone home. The night shift takes over' : 'The crew has gone home until 05:00', e.on ? 'good' : 'cyan'),
  auto: e => { if (e.turn) return; ui.toast(e.on ? 'Automation is running' : 'Automation has stopped. Nobody is at the desk', e.on ? 'good' : 'bad'); if (!e.on) sound('bad'); }, depart: e => { const t = sim.s.trips.find(t => t.id === e.id); if (t?.driver === 'you') ui.toast(`You’re driving this one. Back in ${Math.round(t.secs)} seconds`); },
  worn: e => { ui.toast(`Your drone on ${sim.dockName(e.n).toLowerCase()} is worn out${sim.room('workshop') ? '. It needs a service' : ' and needs a workshop'}`, 'amber'); }, serviced: e => ui.toast(`${sim.dockName(e.n)}: drone serviced`, 'good'),
  stage: e => { ui.toast(`Welcome to the ${STAGES[e.stage].name}. Time can now run at ${STAGES[e.stage].speed}x`, 'good'); },
};

// ---------------------------------------------------------------- pointer: click opens, mouse drag looks. A finger marks what it's on and opens it on letting go, a flick moves the cursor, two fingers look and zoom
const canvas = $('view'), fingers = new Map(), ray = new Raycaster(), ndc = new Vector2(); let moved = 0, pinch = 0, hover = null, aim = null; // aim: one finger on the building { x, y, t, from: what was selected before, on: it's marking }
const under = e => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, gfx.camera); return pick.at(ray.ray); };
const mark = e => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ui.aim(touched(pick.rects(innerWidth, innerHeight), e.clientX, e.clientY, under(e), aim.on ? ui.sel : null)); aim.on = true; };
const unaim = () => { if (aim) { clearTimeout(aim.wait); if (aim.on) ui.aim(aim.from); aim = null; } };
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e); pinch = 0; if (fingers.size > 1) { moved = 1e3; return unaim(); } moved = 0;
  if (e.pointerType !== 'mouse' && !ui.popup() && !view.cinema) { const a = aim = { x: e.clientX, y: e.clientY, t: e.timeStamp, from: ui.sel, on: false }; a.wait = setTimeout(() => { if (aim === a) mark(fingers.get(e.pointerId)); }, 120); }
});
canvas.addEventListener('pointermove', e => {
  const a = fingers.get(e.pointerId); if (!a) { if (e.pointerType === 'mouse') { hover = view.cinema || ui.popup() ? null : under(e); canvas.style.cursor = hover ? 'pointer' : ''; } return; }
  fingers.set(e.pointerId, e); const dx = e.clientX - a.clientX, dy = e.clientY - a.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (fingers.size === 2) { const [p, q] = [...fingers.values()], d = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY); if (pinch) view.zoom((d - pinch) / 420); pinch = d; view.drag(dx / 2, dy / 2); }
  else if (e.pointerType === 'mouse') { if (moved > 6) view.drag(dx, dy); }
  else if (aim?.on) mark(e);
});
const lift = e => { const had = fingers.delete(e.pointerId); if (!had || fingers.size) return; if (e.type !== 'pointerup') return unaim(); if (aim) letGo(e); else if (moved < (e.pointerType === 'mouse' ? 10 : 24)) tap(e); }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!view.cinema) view.zoom(-e.deltaY * .0015); }, { passive: false });
function letGo(e) {
  const dx = e.clientX - aim.x, dy = e.clientY - aim.y, side = Math.abs(dx) > Math.abs(dy);
  if (e.timeStamp - aim.t < 250 && Math.max(Math.abs(dx), Math.abs(dy)) > 40) { unaim(); return ui.go(side ? Math.sign(dx) : 0, side ? 0 : Math.sign(dy)); }
  clearTimeout(aim.wait); mark(e); aim = null; if (ui.sel) ui.act(ui.sel);
}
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
  startAudio(); T.classList.add('out'); $('hud').hidden = false; paused = false; view.cinema = false; gfx.look.bars.value = 0; ui.refresh();
};
addEventListener('pagehide', store); document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); upload(true); } });

// ---------------------------------------------------------------- loop
let last = performance.now(), tick = 0, saved = 0, sent = 0, wet = 0;
function frame(dt) {
  const from = performance.now(); for (let i = speed; i--;) {
    if (!paused) sim.tick(dt);
    for (const e of sim.log.splice(0)) { stage.event(e); NEWS[e.type]?.(e); }
    stage.update(dt); if (paused || sim.s.event || performance.now() - from > 25) break; // trouble on the road gets its full time to answer, and a slow device stays smooth and just gets a little less speed
  }
  if (sim.wet !== wet) weather(wet = sim.wet);
  view.update(dt);
  ui.gamepad(dt);
  pick.mark(view.cinema || paused ? null : hover ? pick.list().find(i => i.id === hover) : ui.marked, dt);
  if ((tick -= dt) <= 0 && !$('hud').hidden) { tick = .15; ui.refresh(); }
  gfx.look.fade.value = Math.min(1, gfx.look.fade.value + dt * .9);
  gfx.render(dt);
  if ((saved += dt) > 5 && !paused) { saved = 0; store(); }
  if ((sent += dt) > 60 && !paused) { sent = 0; upload(); }
}
stage.update(.016); view.update(.016);
const { traffic } = stage.fx; traffic.visible = false; gfx.probe(); traffic.visible = true; // or a passing tail light would stay reflected in every flat roof
// frames that come within 10.5 ms are skipped: a 120 Hz screen would otherwise do all the work twice
if (!args.has('still')) { view.cinema = true; requestAnimationFrame(function loop(n) { requestAnimationFrame(loop); if (n - last < 10.5) return; const dt = Math.min(.1, (n - last) / 1000); last = n; frame(dt); }); }
window.game = { pick, sim, stage, view, ui, gfx, frame, sys, start: () => $('play').click() };

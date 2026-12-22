// HUD and menus. Reads the Sim, never changes it: buttons call back into main.js.
import { TIERS, SECTORS, LANES, FLEET, SHIFTS, BLITZ, UPGRADES, swapSockets } from './sim.js';
import { SOCKETS, CONSOLES, BELT } from './layout.js';
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const money = n => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
const clock = s => (Number.isFinite(s) ? `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}` : 'Open');
const put = (el, html) => { if (el._h !== html) { el._h = html; el.innerHTML = html; } };
export const touch = matchMedia('(pointer: coarse)').matches;

export function toast(text, color) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  if (color) t.style.setProperty('--c', color);
  $('toasts').append(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), 2800);
}

let acts = [];
$('context').addEventListener('pointerdown', e => { const b = e.target.closest('.act'); if (b && !b.disabled) acts[b.dataset.i]?.run(); });
/** Contextual panel: the same action list serves keys, mouse and touch. */
export function context(c) {
  acts = c?.actions || [];
  $('context').hidden = !c;
  if (!c) return;
  put($('context'), `<h2>${c.title}</h2>${c.note ? `<p>${c.note}</p>` : ''}<div class="acts">${acts.map((a, i) => `<button class="act" data-i="${i}" style="--c:${a.color || '#58c4e2'}" ${a.off ? 'disabled' : ''}><kbd>${a.key}</kbd>${a.label}${a.small ? `<small>${a.small}</small>` : ''}</button>`).join('')}</div>`);
}
export function press(key) { const a = acts.find(a => a.key === key); if (a && !a.off) { a.run(); return true; } return false; }

export function hud(sim, { guide, pilot, onRun }) {
  const s = sim.shift, open = !Number.isFinite(s.secs);
  put($('shift'), `<div class="row"><span>${s.name}</span><span class="dim">${open ? 'no quota' : `quota ${money(s.quota)}`}</span></div>
    <div class="row"><span class="clock">${open ? clock(sim.t) : clock(s.secs - sim.t)}</span><b>${money(sim.earned)}</b></div>
    ${open ? '' : `<div class="meter"><i style="width:${Math.max(0, Math.min(100, sim.earned / s.quota * 100)).toFixed(0)}%"></i></div>`}`);
  const full = Math.max(0, Math.round(sim.rep * 2) / 2);
  put($('status'), `<div><b class="stars" aria-label="${full} of 5">${[0, 1, 2, 3, 4].map(i => `<i style="--f:${Math.max(0, Math.min(1, full - i)) * 100}%"></i>`).join('')}</b><span>Reputation</span></div>
    <div><b>${Math.round(sim.sla * 100)}%</b><span>On time</span></div><div><b>×${sim.multiplier.toFixed(1)}</b><span>Combo ${sim.combo}</span></div>
    <div><b>${sim.wind.power > 0.1 ? 'Gusting' : 'Calm'}</b><span>Wind</span></div>${open ? `<div><b>${(sim.stats.delivered / Math.max(1, sim.t) * 60).toFixed(1)}</b><span>Crates a minute</span></div>` : ''}`);
  put($('orders'), [...sim.orders].sort((a, b) => a.left - b.left).slice(0, 6).map(o => {
    const T = TIERS[o.tier];
    return `<div class="order ${o.left < 25 ? 'hot' : ''} ${o.flash ? 'flash' : ''}" style="--c:${T.color}"><b>${o.flash ? 'Flash drop' : o.vip ? `VIP ${T.name}` : T.name}</b><span class="left">${o.left > 0 ? clock(o.left) : 'Late'}</span><span class="dim">${o.box ? 'Container' : `${o.done ? `${o.done}/` : ''}${o.n} crate${o.n > 1 ? 's' : ''}`} to ${SECTORS[o.sector].code}, ${money(o.pay)}</span></div>`;
  }).join(''));
  const fly = sim.fleet.filter(v => v.state === 'flying');
  put($('runs'), `<h2>Active runs ${fly.length}/${sim.fleet.length}</h2><div class="chips">${fly.slice(0, 4).map(v => `<button class="chip" data-id="${v.id}"><b>${FLEET[v.type].name.split(' ').pop()} ${SECTORS[v.sector].code}</b>${v.stall > 0 ? 'Stalled' : `${Math.round(v.p * 100)}%`}<div class="meter"><i style="width:${Math.round(v.p * 100)}%"></i></div></button>`).join('') || '<span class="dim">Nothing in the air</span>'}</div>`);
  $('runs').onpointerdown = e => { const b = e.target.closest('.chip'); if (b) onRun(+b.dataset.id); };
  $('guide').textContent = guide?.text || '';
  $('guide').style.color = guide?.color || '';
  $('flight').hidden = !pilot;
  $('runs').hidden = !!pilot;
  if (pilot) put($('flight'), `<b>${FLEET[pilot.type].name} to ${SECTORS[pilot.sector].name}, ${LANES[pilot.lane]} lane</b><div class="meter"><i style="width:${(pilot.p * 100).toFixed(0)}%"></i></div><p>Hull ${Math.round(pilot.hp)}%${pilot.type === 'drone' ? `, battery ${Math.round(pilot.battery * 100)}%` : ''}, engine heat <span style="color:${pilot.heat > 0.7 ? '#ff6a5a' : '#62f0b8'}">${Math.round(pilot.heat * 100)}%</span></p><p class="dim">${touch ? 'Stick steers. Hold Sprint to boost.' : 'WASD steers and changes altitude. Shift boosts, Space brakes, F hands back to autopilot.'}</p>`);
}

const tagEls = new Map();
export function tags(list) {
  for (const [k, el] of tagEls) if (!list.some(t => t.key === k)) { el.remove(); tagEls.delete(k); }
  for (const t of list) {
    let el = tagEls.get(t.key);
    if (!el) { el = document.createElement('div'); el.className = 'tag'; $('tags').append(el); tagEls.set(t.key, el); }
    put(el, `${t.title}<span>${t.note}</span>`);
    el.style.setProperty('--c', t.color);
    el.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px) translate(-50%, -100%)`;
  }
}

const map = $('map').getContext('2d');
export function minimap(sim, player, craft) {
  const g = map, W = 260, H = 200, k = 1.7, X = x => W / 2 + (x + 2) * k, Y = z => H / 2 + (z + 12) * k;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,220,255,.75)'; g.fillStyle = 'rgba(60,160,200,.22)'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(X(0), Y(-40), 29 * k, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.arc(X(0), Y(-40), 14.5 * k, 0, 7); g.stroke();
  g.fillRect(X(-4.5), Y(-11), 9 * k, 35 * k); g.strokeRect(X(-4.5), Y(-11), 9 * k, 35 * k);
  g.strokeStyle = '#ffab3d'; g.beginPath(); g.moveTo(X(BELT.x0), Y(BELT.z)); g.lineTo(X(60), Y(BELT.z)); g.stroke();
  for (const p of sim.pads) {
    const s = SOCKETS[p.socket];
    g.fillStyle = TIERS[p.tier].color; g.globalAlpha = p.jam > 0 ? 0.3 : 0.9;
    g.beginPath(); for (let a = 0; a < 8; a++) g.lineTo(X(s.x + 7 * Math.cos(Math.PI / 8 + a * Math.PI / 4)), Y(s.z + 7 * Math.sin(Math.PI / 8 + a * Math.PI / 4))); g.fill();
    g.globalAlpha = 1; g.fillStyle = '#04131c'; g.font = '700 13px Rajdhani'; g.textAlign = 'center';
    if (p.crates.length || p.vehicle) g.fillText(p.crates.length || '▲', X(s.x), Y(s.z) + 4);
  }
  g.fillStyle = '#eaf8ff';
  for (const c of Object.values(CONSOLES)) g.fillRect(X(c.x) - 2, Y(c.z) - 2, 4, 4);
  for (const [v, c] of craft) if (v.state === 'flying') { g.beginPath(); g.arc(Math.max(6, Math.min(W - 6, X(c.pos.x))), Math.max(6, Math.min(H - 6, Y(c.pos.z))), 3, 0, 7); g.fill(); }
  g.save(); g.translate(X(player.position.x), Y(player.position.z)); g.rotate(-player.rotation.y);
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 7); g.lineTo(-5, -5); g.lineTo(5, -5); g.fill(); g.restore();
}

// ---------------------------------------------------------------- cinema
export function cinema(on) { document.body.classList.toggle('cinema', on); if (!on) $('cine').innerHTML = ''; }
export function card(text, secs) {
  $('cine').querySelector('.card')?.remove();
  if (text) $('cine').insertAdjacentHTML('beforeend', `<div class="card" style="--t:${secs}s">${text}</div>`);
}
export function skipButton(run) { $('cine').innerHTML = '<button class="skip">Skip</button>'; $('cine').firstChild.onclick = run; }

// ---------------------------------------------------------------- menus
let handlers = {};
$('screen').addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) { sfx('ui'); handlers[b.dataset.do]?.(b.dataset.v); } });
function screen(html, h, cls = '') { handlers = h; const el = $('screen'); el.hidden = false; el.className = cls; el.innerHTML = html; el.scrollTop = 0; if (!touch) el.querySelector('.go')?.focus({ preventScroll: true }); }
export function closeScreen() { $('screen').hidden = true; }
export function showHud(on) { $('hud').hidden = !on; $('touch').hidden = !(on && touch); if (!on) tags([]); }

const LOGO = '<h1 class="logo">SKYLINE<br><em>COURIER</em></h1>';
export function title(save, h, slam) {
  const n = Math.min(save.shift, SHIFTS.length - 1), fresh = !save.shift && !save.best[0];
  screen(`<div class="title">${LOGO}<nav class="menu">
    <button class="big go" data-do="brief" data-v="${n}">${fresh ? 'Start first shift' : save.shift >= SHIFTS.length ? 'Replay Overbooked' : `Shift ${n + 1}: ${SHIFTS[n].name}`}</button>
    <button class="big" data-do="shifts">All shifts <small>${Object.keys(save.best).length}/${SHIFTS.length} cleared</small></button>
    <button class="big" data-do="blitz" ${save.shift < 1 || save.cash < BLITZ.stake ? 'disabled' : ''}>Corporate Blitz <small>${save.shift < 1 ? 'clear shift 1' : `${money(BLITZ.stake)} stake`}</small></button>
    <button class="big" data-do="sandbox">Sandbox</button>
    <button class="big" data-do="depot">Upgrades and layout <small>${money(save.cash)}</small></button>
    <button class="big" data-do="how">How to play</button>
    <button class="big" data-do="trailer">Watch trailer</button></nav></div>`, h, slam ? 'slam' : '');
}

export function shifts(save, h) {
  screen(`<div class="sheet"><div class="panel"><h1>Campaign</h1><div class="grid" style="margin-top:16px">${SHIFTS.map((s, i) => `<button class="item" data-do="brief" data-v="${i}" ${i > save.shift ? 'disabled' : ''}><b>${i + 1}. ${s.name}</b><b>${save.best[i]?.grade || ''}</b><span>${i > save.shift ? 'Clear the shift before it' : s.quirk}</span></button>`).join('')}</div><div class="foot"><button class="big" data-do="back">Back</button></div></div></div>`, h);
}

export function brief(s, h) {
  const list = a => a.map(x => `<b style="color:${x.color || '#eaf8ff'}">${x.name}</b>`).join(', ');
  const news = { rush: 'rush-hour lanes', wind: 'crosswinds', nofly: 'no-fly zones', flash: 'flash drops', convoy: 'VIP convoys' };
  screen(`<div class="sheet"><div class="panel"><h1>${s.name}</h1><p style="margin-top:8px">${s.quirk}</p>
    <div class="facts"><div><b>${Number.isFinite(s.secs) ? clock(s.secs) : 'Open'}</b><span class="dim">Shift length</span></div><div><b>${s.quota ? money(s.quota) : 'None'}</b><span class="dim">Quota</span></div>${s.stake ? `<div><b>${money(s.stake)}</b><span class="dim">Stake, lost if you fail</span></div>` : ''}</div>
    <p>Crates: ${list(s.tiers.map(i => TIERS[i]))}.</p><p>Destinations: ${list(s.sectors.map(i => SECTORS[i]))}.</p>${s.events.length ? `<p>Expect ${[...new Set(s.events)].map(e => news[e]).join(', ')}.</p>` : ''}
    <div class="foot"><button class="big go" data-do="start">Open the depot</button><button class="big" data-do="depot">Upgrades and layout</button><button class="big" data-do="back">Back</button></div></div></div>`, h);
}

export function how(h, report) {
  const row = (a, b) => `<b>${a}</b><span>${b}</span>`;
  screen(`<div class="sheet"><div class="panel"><h1>How to play</h1><div class="cols"><div><h2>One order, start to finish</h2>
    <p>Crates ride in on the belt. Match the crate's colour to a pad: carry it there, or send it from the orange arm console. Containers hang from the crane line and only move from the crane console.</p>
    <p style="margin-top:8px">On the pad, call a vehicle. It loads crates bound for one sector. Launch it into a lane: cyan is clear, amber is slow, red is jammed or closed.</p>
    <p style="margin-top:8px">Press F to fly it yourself. You dodge the queue and can boost, but the depot keeps moving while you are away.</p></div>
    <div><h2>Crates</h2><div class="keys">${[['Standard', 'Amber pad. No surprises.'], ['Fragile', 'Teal pad. Sprinting and crashes damage it.'], ['Priority', 'Magenta pad. Short deadline, better pay.'], ['Hazmat', 'Cobalt pad. Every collision costs a fine.']].map(([a, b], i) => `<b style="color:${TIERS[i].color}">${a}</b><span>${b}</span>`).join('')}</div>
    <h2>Fleet</h2><div class="keys">${row('Hover-Van', '6 crates, 800 kg. Steady in wind.')}${row('Courier Car', '2 crates, 200 kg. Fastest.')}${row('Heavy Drone', '2 containers. Runs on battery, hates wind.')}</div></div></div>
    <h2>Controls</h2><div class="keys">${touch ? row('Left stick', 'Move or steer') + row('Drag right side', 'Look around. The camera follows you by itself') + row('Panel buttons', 'Everything else') : row('WASD, Shift', 'Move, sprint') + row('Mouse', 'Look. Click the view to capture the pointer') + row('E, 1 to 6', 'Use what the panel offers') + row('F', 'Fly the newest vehicle, or hand it back') + row('Esc or P', 'Pause') + row('M', 'Sound')}</div>
    <div class="foot"><button class="big go" data-do="back">Got it</button></div><p class="dim" style="margin-top:14px;font-size:14px;user-select:text;-webkit-user-select:text">Graphics report: ${report}</p></div></div>`, h);
}

export function pause(h, sandbox) {
  screen(`<div class="sheet"><div class="panel"><h1>Paused</h1><div class="foot"><button class="big go" data-do="resume">Resume</button>${sandbox ? '<button class="big" data-do="layout">Change layout</button>' : ''}<button class="big" data-do="quit">${sandbox ? 'Close the sandbox' : 'Abandon shift'}</button></div></div></div>`, h);
}

export function result(o, shift, next, h) {
  const s = o.stats;
  screen(`<div class="sheet"><div class="panel"><div class="cols" style="grid-template-columns:auto 1fr;align-items:center"><div class="grade">${o.grade}</div><div><h1>${o.won ? 'Shift complete' : o.why === 'fired' ? 'Contract pulled' : 'Quota missed'}</h1><p>${o.won ? `${money(o.earned)} banked against a ${money(shift.quota)} quota.` : o.why === 'fired' ? 'Your reputation hit zero. Late and lost orders cost the most.' : `You made ${money(o.earned)} of ${money(shift.quota)}. Half of it is yours to reinvest.`}</p></div></div>
    <div class="facts"><div><b>${Math.round(o.sla * 100)}%</b><span class="dim">On time</span></div><div><b>${s.delivered}</b><span class="dim">Crates delivered</span></div><div><b>${s.late}</b><span class="dim">Late orders</span></div><div><b>${s.lost}</b><span class="dim">Lost orders</span></div><div><b>${s.misroutes}</b><span class="dim">Misroutes</span></div><div><b>${o.bestCombo}</b><span class="dim">Best combo</span></div><div><b>${money(s.fines)}</b><span class="dim">Fines</span></div></div>
    <div class="foot">${next ? '<button class="big go" data-do="next">Next shift</button>' : ''}<button class="big ${next ? '' : 'go'}" data-do="depot">Upgrades and layout</button><button class="big" data-do="again">Run it again</button><button class="big" data-do="back">Main menu</button></div></div></div>`, h);
}

let picked = null;
/** Shop and floor plan. `free` (sandbox) hides the shop. */
export function depot(save, h, free) {
  const L = save.layout, at = k => { const s = SOCKETS[k]; return [s.x + 60, s.z + 72]; };
  const oct = (x, y, r) => Array.from({ length: 8 }, (_, a) => `${(x + r * Math.cos(Math.PI / 8 + a * Math.PI / 4)).toFixed(1)},${(y + r * Math.sin(Math.PI / 8 + a * Math.PI / 4)).toFixed(1)}`).join(' ');
  const plan = Object.keys(SOCKETS).map(k => {
    const [x, y] = at(k), t = L.pads[k], T = TIERS[t];
    return `<g data-do="socket" data-v="${k}" role="button" tabindex="0" aria-label="Socket ${k}, ${T ? `${T.pad} pad` : 'empty'}"><polygon points="${oct(x, y, 7.4)}" fill="${T ? T.color : 'rgba(255,255,255,.07)'}" stroke="${picked === k ? '#fff' : 'rgba(120,220,255,.6)'}" stroke-width="${picked === k ? 1.4 : 0.4}" ${T ? '' : 'stroke-dasharray="2 1.4"'}/><text x="${x}" y="${y + 1}" style="fill:${T ? '#04131c' : '#a9c6d4'}">${T ? T.pad : 'Empty'}</text>${L.racks.includes(k) ? `<text x="${x}" y="${y + 4.6}" style="fill:#04131c;font-size:2.6px">Rack</text>` : ''}${L.express === k ? `<text x="${x}" y="${y - 3}" style="fill:#04131c;font-size:2.6px">Express</text>` : ''}</g>`;
  }).join('');
  const shop = free ? '' : `<div><h2>Upgrades</h2><div class="grid" style="grid-template-columns:1fr">${Object.entries(UPGRADES).map(([k, u]) => { const c = u.cost[save.up[k]]; return `<button class="item" data-do="buy" data-v="${k}" ${c === undefined || c > save.cash ? 'disabled' : ''}><b>${u.name}${save.up[k] ? ` (${save.up[k]}/${u.cost.length})` : ''}</b><b>${c === undefined ? 'Owned' : money(c)}</b><span>${u.info}</span></button>`; }).join('')}</div></div>`;
  screen(`<div class="sheet"><div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline"><h1>${free ? 'Layout' : 'Upgrades and layout'}</h1>${free ? '' : `<h1>${money(save.cash)}</h1>`}</div>
    <div class="cols" ${free ? 'style="grid-template-columns:1fr"' : ''}>${shop}<div><h2>Floor plan</h2><p class="dim">${picked ? `Socket ${picked} picked. Pick another to swap them.` : 'Pick two sockets to swap what stands on them.'}</p>
    <svg id="plan" viewBox="8 0 90 118"><circle cx="60" cy="32" r="29.5" fill="rgba(60,160,200,.18)" stroke="rgba(120,220,255,.6)" stroke-width=".5"/><circle cx="60" cy="32" r="14.5" fill="rgba(8,24,36,.7)" stroke="rgba(120,220,255,.6)" stroke-width=".5"/><rect x="55.5" y="61" width="9" height="35" fill="rgba(60,160,200,.18)" stroke="rgba(120,220,255,.6)" stroke-width=".5"/><path d="M77 48H98" stroke="#ffab3d" stroke-width="1.6"/><text x="90" y="45.5">Belt</text><text x="60" y="33">Tower</text>${plan}</svg>
    ${picked && L.pads[picked] !== undefined ? `<div class="foot" style="margin-top:8px"><button class="big" data-do="express" data-v="${picked}" ${L.express === picked ? 'disabled' : ''}>Run the crane express line here</button>${L.racks.length ? `<button class="big" data-do="rack" data-v="${picked}" ${L.racks.includes(picked) ? 'disabled' : ''}>Move a rack here</button>` : ''}</div>` : '<p class="dim">The express line halves crane travel to one pad. A rack lets a pad stage 10 crates instead of 6.</p>'}</div></div>
    <div class="foot"><button class="big go" data-do="back">Done</button></div></div></div>`, {
    ...h,
    back: () => { picked = null; h.back(); },
    buy: k => { h.buy(k); redraw(save, h, free); },
    socket: k => { if (!picked) picked = k; else { if (picked !== k) { swapSockets(L, picked, k); h.changed(); } picked = null; } redraw(save, h, free); },
    express: k => { L.express = k; h.changed(); redraw(save, h, free); },
    rack: k => { L.racks.push(k); L.racks.shift(); h.changed(); redraw(save, h, free); },
  });
  $('plan').onkeydown = e => { const g = e.target.closest('[data-do]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); handlers.socket(g.dataset.v); } };
}
function redraw(...a) { const y = $('screen').scrollTop; depot(...a); $('screen').scrollTop = y; }

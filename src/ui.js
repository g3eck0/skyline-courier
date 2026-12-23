// A cursor in the world, one pop-up menu, and the ways to drive them: mouse, touch, keys, gamepad.
import { SIZES, EQUIP, DISTRICTS, CARRIERS, STAGES, ROOMS, UPGRADES, TRAITS, AWARDS, JOBS, GRADES, SHIFT, MIN, OFFICE, SERVICES, RACKS, CELLS, IN, grade, volume, fits, holds } from './sim.js';
import { UNITS, floorsOf } from './layout.js';
import { steer, jump } from './pick.js';
import { settings, choose } from './settings.js';
import { volumes } from './audio.js';

const $ = id => document.getElementById(id), D = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const btn = (act, label, { go, off, why } = {}) => `<button class="btn ${go ? 'go' : ''}" data-act="${act}" ${off ? 'disabled' : ''}>${label}${why ? `<br><small>${esc(why)}</small>` : ''}</button>`;

export function createUI(sim, stage, view, sound, sys, pick) {
  const s = sim.s, html = {};
  // sel: id of the item under the cursor. open: its menu is up. tab: a management page is up. column: where across the building the cursor last was, so going up and down doesn't drift. beside: the item the menu last chose its side for
  let tab = null, sel = null, open = false, slot = -1, pad = false, quote, column = 0, beside = null, items = [], leave = null, pressed = null;
  const put = (el, h) => { // only touch the page when something changed, and keep focus where it was
    if (html[el.id] === h || pressed && el.contains(pressed)) return; // a button redrawn under a finger would lose the tap
    const a = document.activeElement, act = el.contains(a) && a.dataset.act, top = el.scrollTop;
    html[el.id] = el.innerHTML = h; if (el.scrollTop !== top) el.scrollTop = top;
    if (act) { const b = el.querySelector(`[data-act="${CSS.escape(act)}"]:not(:disabled)`); if (b) b.focus({ preventScroll: true }); else first(); if (pad) document.activeElement?.scrollIntoView({ block: 'nearest' }); }
  };
  const toast = (text, tone = 'cyan') => { const e = document.createElement('div'); e.className = 'toast'; e.style.setProperty('--t', `var(--${tone})`); e.textContent = text; $('toasts').append(e); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3400); };
  const rank = m => `<span>${GRADES[grade(m)][0]} ${JOBS[m.role].one.toLowerCase()}${m.role === m.knack ? '' : ', <span class="amber">learning</span>'}</span>`;
  /** What you are doing right now. */
  const DUTY = { floor: 'Sorting and loading, until you hire people for it', sorter: 'Sorting', loader: 'Loading', driver: 'Waiting for a vehicle to drive', hand: 'Waiting for your orders', operator: 'Running the automation desk', sales: 'Finding contracts', manager: 'Managing', lead: 'Upstairs in your office. Every job is covered' };
  const SELF = { auto: 'Whatever needs doing', hand: 'Only what I tell you' }, ownJob = () => SELF[s.boss] || JOBS[s.boss].name;
  const bossCard = () => `<div class="card boss"><div class="row"><b>You</b><span class="tag">The boss</span></div><p>${sim.away ? 'Out on a delivery' : DUTY[sim.duty]}.</p>${s.stage ? btn('boss', `Your job: ${ownJob().replace(/^./, c => c.toLowerCase())}`) : ''}</div>`;
  // the automation desk unlocks these, you set them up, and they only run while someone is at the desk
  const lanesNow = () => [...Array(sim.stage.lanes).keys()], hasDesk = () => s.rooms.includes('dispatch');
  const LOADS = { best: 'the fullest lane', all: 'all lanes' }, CALLS = c => !c ? 'nothing' : c === 'best' ? 'best value' : CARRIERS[c].name.toLowerCase(), SENDS = { ask: 'when I say so', full: 'when full', empty: 'when full or out of boxes' };
  const autoRow = n => { const r = sim.rule(n); return `<div class="acts">${btn('auto:load:' + n, `Auto-load: ${LOADS[r.load] || 'off'}`)}${!r.load || sim.home(n) ? '' : btn('auto:call:' + n, `Auto-hire: ${CALLS(r.call)}`)}${btn('auto:send:' + n, `Auto-send: ${SENDS[r.send]}`)}</div>`; };
  const stat = (name, v) => `<div class="row line"><span>${name}</span><b>${v}</b></div>`;
  const deskState = () => { const op = sim.crew('operator')[0]; return sim.running ? `<span class="good">Running.</span> ${op ? `${esc(op.name)} is` : 'You are'} at the desk.` : `<span class="bad">Stopped.</span> ${sim.duty === 'operator' ? 'You’re on your way to the desk.' : 'Nobody is at the automation desk.'}`; };
  const dockAuto = n => !s.stage ? '' : hasDesk() ? `<div class="acts">${btn('board:auto', `Automation: ${sim.rule(n).load ? sim.running ? 'on' : 'stopped' : 'off'}`)}</div>` : '';
  const pk = i => `<span class="pk ${i.size}" style="--c:${D[i.d].color}" title="${SIZES[i.size].name}, ${i.kg} kg, ${D[i.d].name}">${D[i.d].tag}</span>`;

  function gain(w) { const e = document.createElement('div'); e.innerHTML = `+${money(w.price)}${w.tip ? ` <b>+${money(w.tip)} tip</b>` : ''}`; $('gains').prepend(e); while ($('gains').children.length > 4) $('gains').lastChild.remove(); setTimeout(() => e.remove(), 1900); }
  const won = []; // awards wait their turn
  function award(k) {
    if (k) { won.push(k); if (won.length > 1) return; }
    const a = AWARDS[won[0]], el = $('award'); el.hidden = !a; if (!a) return;
    el.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 27 11 45l13-7 13 7-5-18"/><circle cx="24" cy="18" r="14"/><path d="m24 9 2.7 5.8 6.3.7-4.700 4.200 1.300 6.300L24 22.800 18.400 26l1.300-6.300L15 15.500l6.300-.7z"/></svg><div><small>Award</small><h2>${a.name}</h2><p>${a.text}</p></div><b>+${money(a.cash)}</b>${[...Array(26).keys()].map(i => `<i style="--x:${Math.round(Math.cos(i * 2.4) * (130 + i * 9))}px;--y:${Math.round(Math.sin(i * 2.4) * (60 + i * 5))}px;--c:${['#e8590c', '#f2b84a', '#1a9a8c', '#41b8ff'][i % 4]};--r:${i * 67}deg"></i>`).join('')}`;
    sound('award'); stage.event({ type: 'cheer' }); setTimeout(() => { won.shift(); award(); }, 3600);
  }

  // ------------------------------------------------------------ panels
  const TABS = {
    jobs: ['Contracts', () => `<h2>Contracts</h2><p class="dim">Room for ${sim.freeSlots().length} boxes${s.streak ? `, <span class="good">tips +${Math.round(sim.tipRate() * 100 - 100)}%</span>` : ''}</p>` + s.offers.map(o => {
      const no = sim.blocked(o), need = sim.needs(o), n = {};
      for (const i of o.items) n[i.size] = (n[i.size] || 0) + 1;
      return `<div class="card ${no ? 'off' : ''} ${o.shady ? 'hot' : ''}"><div class="row"><b>${esc(o.client)}</b><b class="good">${money(o.pay * sim.rate())}</b></div>
        <p>${svc(o)}${o.shady ? ' <span class="svc bad">Illegal</span>' : ''}${tip(o) ? ` <span class="good">+${money(tip(o))} tips</span>` : ''}</p>
        <div class="sizes">${o.items.map(pk).join('')}</div><p class="dim">${Object.entries(n).map(([k, v]) => `${v} ${SIZES[k].name.toLowerCase()}${v > 1 ? 's' : ''}`).join(', ')} to ${[...new Set(o.items.map(i => D[i.d].name))].join(' and ')}</p>
        ${need.length ? btn('equip:' + need[0], `Buy ${EQUIP[need[0]].name}, ${money(EQUIP[need[0]].cost)}`, { off: s.cash < EQUIP[need[0]].cost }) : btn('take:' + o.id, no || 'Accept', { go: !no, off: !!no })}</div>`;
    }).join('') + `<h2 class="gap">Fixed term</h2><p class="dim">The same boxes every day, ${s.terms.length} of ${sim.stage.terms} running</p>` + s.terms.map(t => `<div class="card won"><div class="row"><b>${esc(t.client)}</b><b>${Math.min(t.got, t.perDay)} of ${t.perDay} today</b></div><p class="dim">Day ${t.day} of ${t.days}, ${money(t.bonus)} for a full day${t.all ? `, ${money(t.prize)} at the end` : ''}</p></div>`).join('') + (s.deals.length ? s.deals.map(o => { const no = sim.cantSign(o), one = SIZES[o.size].name.toLowerCase(); return `<div class="card ${no ? 'off' : ''}"><div class="row"><b>${esc(o.client)}</b><b class="good">${money(o.each * sim.rate() * o.perDay + o.bonus)} a day</b></div><p>${o.perDay} ${one}s a day to ${D[o.d].name}, ${o.days} days</p><p class="dim">${money(o.prize)} more if you never miss</p>${btn('sign:' + o.id, no || 'Sign', { go: !no, off: !!no })}</div>`; }).join('') : `<p class="dim">${s.delivered < 6 ? 'Clients offer these once you’ve delivered 6 boxes.' : 'No offers right now. Sales reps find more.'}</p>`) + underWay()],
    crew: ['Crew', () => s.stage < 1 ? `<h2>Crew</h2>${bossCard()}<p class="dim">There’s only you for now. Open the Shopfront to hire staff.</p>` : `<h2>Crew</h2><p class="dim">${s.crew.length} of ${sim.places} places. ${money(s.crew.reduce((a, m) => a + m.wage, 0))} in wages in ${clock(SHIFT - s.time % SHIFT)}</p>${bossCard()}` + Object.entries(JOBS).map(([role, j]) => {
      const list = sim.crew(role), max = j.max[s.stage]; return `<h3>${j.name} <span class="dim">${list.length} of ${max}</span></h3>${list.length ? '' : `<p class="dim">${j.text}</p>`}` + list.map(m => {
        const short = m.wage < sim.ask(m), f = s.fleet.find(f => f.driver === m.id);
        return `<div class="card"><div class="row"><b>${esc(m.name)}</b>${rank(m)}</div>
        <div class="bar ${m.mood < 30 ? 'bad' : m.mood < 60 ? 'amber' : 'good'}"><i style="width:${m.mood}%"></i></div><p>${m.mood < 30 ? '<span class="bad">About to quit</span>' : m.mood < 60 ? '<span class="amber">Grumbling</span>' : 'Happy'}, ${money(m.wage)} a shift${f ? `, drives the ${CARRIERS[f.kind].own.toLowerCase()}` : ''}. <span class="dim">${TRAITS[m.trait].name}: ${TRAITS[m.trait].text}</span></p>
        <div class="row">${short ? btn('raise:' + m.id, `Raise to ${money(sim.ask(m))}`, { go: true }) : ''}${btn('shift:' + m.id, 'Change job')}${btn('fire:' + m.id, 'Let go')}</div></div>`; }).join('');
    }).join('') + '<h2 class="gap">Looking for work</h2>' + s.applicants.map(m => { const no = s.crew.length >= sim.places ? 'No places left' : sim.cantTake(m.role); return `<div class="card ${no ? 'off' : ''}"><div class="row"><b>${esc(m.name)}</b>${rank(m)}</div><p>${JOBS[m.role].text}</p><p class="dim">${TRAITS[m.trait].name}: ${TRAITS[m.trait].text}</p>${btn('hire:' + m.id, no || `Hire for ${money(sim.ask(m))} a shift`, { go: !no, off: !!no })}</div>`; }).join('')
      + `<h2 class="gap">Pay scales</h2><table><tr><th></th>${GRADES.map(g => `<th>${g[0]}</th>`).join('')}</tr>${Object.values(JOBS).map(j => `<tr><th>${j.one}</th>${j.pay.map(p => `<td>${money(p)}</td>`).join('')}</tr>`).join('')}</table>`],
    fleet: ['Fleet', () => s.stage < 1 ? '<h2>Fleet</h2><p class="dim">You hire vehicles by the trip for now. Open the Shopfront to own them.</p>' : `<h2>Fleet</h2><p class="dim">${s.fleet.length} of ${s.docks.length - 1 - !!sim.stage.pads} owned. One dock stays free for hired vehicles</p>` + s.fleet.map(f => {
      const c = CARRIERS[f.kind], m = s.crew.find(m => m.id === f.driver), spare = s.crew.filter(q => q.role === 'driver' && q.id !== f.driver), drives = sim.driverOf(f, f.bay) === 'you';
      return `<div class="card"><div class="row"><b>${c.own}</b><span class="${f.busy ? 'amber' : 'good'}">${f.busy ? `Back in ${mins(sim.backIn(f))}` : sim.dockName(f.bay)}</span></div><p class="dim">${!c.driver ? 'Drives itself' : m ? `${esc(m.name)}, ${GRADES[grade(m)][0].toLowerCase()}` : f.busy || drives ? '<span class="amber">You drive it yourself</span>' : '<span class="bad">Needs a driver</span>'}. ${Math.round(f.km)} km done</p>${f.busy ? '' : `<div class="row">${c.driver ? spare.slice(0, 2).map(q => btn(`assign:${f.id}:${q.id}`, `Give to ${esc(q.name.split(' ')[0])}`)).join('') : ''}${btn('sell:' + f.id, `Sell for ${money(c.price / 2)}`)}</div>`}</div>`;
    }).join('') + '<h3>For sale</h3>' + Object.entries(CARRIERS).map(([k, c]) => { const no = sim.cantBuy(k); return `<div class="card ${s.stage < c.stage ? 'off' : ''}"><div class="row"><b>${c.own}</b><b>${money(c.price)}</b></div><p class="dim">Holds ${c.cap}, up to ${SIZES[c.max].name.toLowerCase()} size. ${c.text}</p>${btn('buy:' + k, no || 'Buy', { off: !!no })}</div>`; }).join('')],
    auto: ['Auto', () => '<h2>Automation</h2>' + automation()],
    build: ['Build', () => {
      if (slot >= 0) { const now = ROOMS[s.rooms[slot]]; return `<h2>${now ? `Replace the ${now.name.toLowerCase()}` : 'Build a unit'}</h2><div class="acts">${btn('board:build', 'Back')}</div>` + Object.entries(ROOMS).filter(([k]) => k !== s.rooms[slot] && k !== 'office').map(([k, r]) => { const have = s.rooms.includes(k); return `<div class="card ${have ? 'off' : ''}"><div class="row"><b>${r.name}</b><b>${money(r.cost)}</b></div><p class="dim">${r.text}</p>${btn(`room:${slot}:${k}`, have ? 'Already built' : now ? 'Replace with this' : 'Build here', { go: !have && s.cash >= r.cost, off: have || s.cash < r.cost })}</div>`; }).join(''); }
      const next = STAGES[s.stage + 1], no = sim.cantGrow();
      return `<h2>${sim.stage.name}</h2>` + (next ? `<div class="card"><div class="row"><b>${next.name}</b><b>${money(next.cost)}</b></div><p class="dim">${next.text}</p>${btn('grow', no || 'Build it', { go: !no, off: !!no })}</div>` : '<p class="dim">The tower, rival firms and selling the company come in the next update.</p>')
        + (s.stage ? `<h3>Units</h3><div class="slots">${[...Array(sim.stage.rooms).keys()].map(i => i + (i < 3 && sim.stage.rooms > 3 ? 3 : sim.stage.rooms > 3 ? -3 : 0)).map(i => { const k = s.rooms[i]; return `<button data-act="fit:${i}" ${i === OFFICE ? 'disabled' : ''}>${k ? ROOMS[k].name : '<span class="dim">Empty</span>'}</button>`; }).join('')}</div>`
          + `<h3>Racks</h3><div class="slots">${RACKS.map((r, i) => { const no = sim.cantRack(i); return `<button data-act="shelf:${i}" class="${no === 'Built' ? 'on' : ''}" ${no ? 'disabled' : ''}>${r.name}<br><small>${no === 'Built' ? 'Built' : r.stage > s.stage ? STAGES[r.stage].name : money(r.cost)}</small></button>`; }).join('')}</div>` : '');
    }],
    gear: ['Gear', () => '<h2>Gear</h2>' + Object.entries(EQUIP).map(([k, e]) => `<div class="card"><div class="row"><b>${e.name}</b><b>${s.equip[k] ? '<span class="good">Owned</span>' : money(e.cost)}</b></div><p class="dim">${e.text}</p>${s.equip[k] ? '' : btn('equip:' + k, 'Buy', { go: s.cash >= e.cost, off: s.cash < e.cost })}</div>`).join('') + Object.entries(UPGRADES).map(([k, u]) => { const full = sim.up(k) >= u.max; return `<div class="card"><div class="row"><b>${u.name}</b><span>${sim.up(k)} of ${u.max}</span></div><p class="dim">${u.text}</p>${btn('up:' + k, full ? 'Finished' : `Upgrade, ${money(sim.upCost(k))}`, { off: full || s.cash < sim.upCost(k) })}</div>`; }).join('')],
    awards: ['Awards', () => `<h2>Awards</h2><p class="dim">${Object.keys(s.awards).length} of ${Object.keys(AWARDS).length} earned.</p>` + Object.entries(AWARDS).map(([k, a]) => `<div class="card ${s.awards[k] ? 'won' : 'off'}"><div class="row"><b>${a.name}</b><b class="${s.awards[k] ? 'good' : ''}">${s.awards[k] ? 'Earned' : money(a.cash)}</b></div><p class="dim">${a.text}</p></div>`).join('')],
  };

  /** Crew, fleet, building, gear and awards are pages of one screen. A dot marks a page with something worth doing. */
  const COMPANY = { crew: () => s.crew.some(m => m.wage < sim.ask(m) * .97), fleet: () => s.fleet.some(f => !f.busy && CARRIERS[f.kind].driver && !sim.driverOf(f, f.bay)), auto: () => hasDesk() && !sim.running, build: () => !sim.cantGrow(), gear: () => Object.keys(EQUIP).some(k => !s.equip[k] && s.cash >= EQUIP[k].cost), awards: () => false };
  let page = s.stage ? 'crew' : 'gear';
  const strip = () => `<div class="tabs">${Object.keys(COMPANY).map(k => `<button data-act="board:${k}" class="${k === tab ? 'on' : ''}" aria-pressed="${k === tab}">${TABS[k][0]}${COMPANY[k]() ? '<i class="todo"></i>' : ''}</button>`).join('')}</div>`;
  const deck = () => { const n = s.offers.filter(o => !sim.blocked(o)).length, key = a => `<kbd class="onpad">${a}</kbd>`; return `${sim.shut ? `<button data-act="skip">${sys.hurried ? 'Stop waiting' : 'Wait for 06:00'}${key('Select')}</button>` : ''}<button data-act="board:jobs" class="jobs">Contracts${n ? ` <b>${n}</b>` : ''}${key('Y')}</button><button data-act="board:company">Company${Object.values(COMPANY).some(f => f()) ? '<i class="todo"></i>' : ''}${key('X')}</button>`; };

  /** Which floor you're looking at, top to bottom. */
  const floorName = f => f === floorsOf(s.stage) ? 'Roof' : f >= UNITS ? 'Units ' + (f - UNITS + 1) : ['Garage', 'Racks'][f];
  const floors = () => { const n = floorsOf(s.stage), top = sim.stage.pads ? n : n - 1, at = Math.min(stage.view, top); if (n < 2) return ''; const go = (f, way, path) => `<button data-act="floor:${f}" aria-label="${way}${f < 0 || f > top ? '' : `, ${floorName(f)}`}" ${f < 0 || f > top ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="${path}"/></svg></button>`; return `${go(at + 1, 'Up', 'M5 15l7-7 7 7')}<span aria-live="polite">${floorName(at)}</span>${go(at - 1, 'Down', 'M5 9l7 7 7-7')}`; };

  // ------------------------------------------------------------ what's selected
  const laneList = n => sim.at('lane', n), split = id => { const [t, n] = (id || '').split(':'); return { t, n: t === 'board' ? n : +n }; };
  const box = () => { const q = split(sel); return q.t === 'box' && sim.find(q.n); }, popup = () => !!tab || open;
  const mins = secs => { const m = Math.round(secs * MIN); return m < 95 ? `${m} min` : `${(m / 60).toFixed(1)} h`; }, dots = list => list.map(p => `<i class="dot" style="--c:${D[p.d].color}" title="${D[p.d].name}"></i>`).join('');
  const loose = () => sim.at('floor').filter(p => !p.job && stage.boxes.get(p.id)?.landed);
  const price = w => `${money(w.price)}${w.price < w.full ? ' <span class="amber">overdue</span>' : ''}`;
  const one = p => ({ ...sim.worth(p), full: p.pay });
  const sum = c => s.packages.filter(p => p.contract === c.id).map(one).reduce((a, w) => ({ price: a.price + w.price, tip: a.tip + w.tip, full: a.full + w.full, fresh: w.fresh }), { price: 0, tip: 0, full: 0, fresh: 0 });
  function underWay() {
    return s.trips.length ? '<h2 class="gap">On the road</h2>' + s.trips.map(t => `<div class="row line"><span>${t.owned ? CARRIERS[t.kind].own : CARRIERS[t.kind].name}</span><b>${clock(t.secs - t.t)}</b></div>`).join('') : '';
  }
  /** Everything you've promised, soonest first. The edge is green while early, amber once overdue. */
  function jobList() {
    const jobs = s.contracts.filter(c => !c.term).sort((a, b) => a.due - b.due), max = 5 - s.terms.length, more = jobs.length - max;
    return s.terms.map(t => `<div class="${t.got >= t.perDay ? 'done' : 'term'}"><b>${esc(t.client)}</b><span>${Math.min(t.got, t.perDay)}/${t.perDay} today</span></div>`).join('') + jobs.slice(0, more > 0 ? max - 1 : max).map(c => { const w = sum(c); return `<div class="${s.time > c.due ? 'over' : w.fresh ? 'early' : ''}"><b>${esc(c.client)}</b><em>${c.left}</em><span class="${c.rush && s.time < c.due ? 'hot' : ''}">${left(c.due)}</span></div>`; }).join('') + (more > 0 ? `<div><span>and ${more + 1} more</span></div>` : '');
  }
  /** Time to a deadline, in the game's hours. */
  const left = due => { const m = (due - s.time) * MIN; return m < 0 ? 'Late' : m < 95 ? `${Math.max(5, Math.round(m / 5) * 5)} min` : `${Math.round(m / 60)} h`; };
  const svc = o => `<span class="svc ${o.svc}">${SERVICES[o.svc].name}</span>${o.cold ? ' <span class="svc cold">Cold</span>' : ''}`, tip = o => o.pay * sim.rate() * (o.cold ? .8 : SERVICES[o.svc].tip) * sim.tipRate();
  /** What's in the racks, by district, each with the lane it would come down to. */
  function storage(cold) {
    const list = sim.stock(cold), room = CELLS.filter(c => s.racks[c.bay] && (cold === undefined || !!RACKS[c.bay].cold === cold)).length, used = sim.at('store').filter(p => cold === undefined || !!RACKS[CELLS[p.n].bay].cold === cold), called = used.filter(p => p.out != null).length;
    return `<div class="row"><span>${used.length} of ${room} places used</span>${called ? `<b>${called} coming down</b>` : ''}</div><div class="bar good"><i style="width:${room ? used.length / room * 100 : 0}%"></i></div>` + (list.length ? `<div class="acts">${list.map(g => { const n = sim.laneFor(g.d); return `<button class="btn row" data-act="fetch:${g.d}:${cold === undefined ? '' : +cold}" ${n === undefined ? 'disabled' : ''}><span>${dots([g.list[0]])} ${D[g.d].name}<br><small>${g.list.length} box${g.list.length > 1 ? 'es' : ''}, ${left(g.due)}</small></span><span>${n === undefined ? 'No free lane' : `To lane ${n + 1}`}</span></button>`; }).join('')}</div>` : '<p class="dim">Next-day and heavy boxes wait here, and come down in time by themselves.</p>');
  }
  const short = v => kinds(v).replace(/^Your /, '').toLowerCase();
  const kinds = v => (v.owned ? CARRIERS[v.kind].own : CARRIERS[v.kind].name.replace(' courier', ''));
  /** Vehicles that loaded what they could and are waiting for a word from you. */
  const waits = () => s.docks.map((v, n) => ({ v, n, why: sim.waiting(n) })).filter(w => w.why && !sim.handled(w.n, w.why));
  const waitList = () => waits().map(({ v, n, why }, i) => `<button data-act="send:${n}"><span><b>${kinds(v)}, ${sim.dockName(n).toLowerCase()}</b>${why === 'full' ? 'Full' : why === 'rush' ? 'Rush boxes aboard' : `${typeof v.lane === 'number' ? `Lane ${v.lane + 1} is` : 'Lanes are'} empty, ${volume(sim.at('dock', n))} of ${CARRIERS[v.kind].cap} full`}</span><em>Send now</em>${i ? '' : '<kbd class="onpad">Select</kbd><kbd class="onkeys">X</kbd>'}</button>`).join('');
  const time = () => `${String(Math.floor(sim.hour)).padStart(2, '0')}:${String(Math.floor(sim.hour % 1 * 6) * 10).padStart(2, '0')}`;
  /** Where A goes when nothing is selected: the next useful thing to do. */
  function nextUp() {
    const f = loose(), ready = s.docks.findIndex((v, n) => v && !sim.cantSend(n)), lane = [...Array(sim.stage.lanes).keys()].find(n => laneList(n).some(p => !p.job));
    if (f.length) return 'box:' + f[0].id;
    const v = s.docks.findIndex(Boolean), free = s.docks.findIndex((v, i) => !v && !sim.home(i));
    return ready >= 0 ? 'dock:' + ready : lane !== undefined && v >= 0 ? 'dock:' + v : lane !== undefined && free >= 0 ? 'dock:' + free : 'board:jobs';
  }
  function hintText() {
    if (stage.haul || stage.hauls.length) return 'Delivery coming in. Mind your feet.';
    const f = loose(), v = s.docks.find(Boolean);
    if (!s.contracts.length && !sim.at('floor').length) return 'Open Contracts and accept a job.';
    if (f.length) return s.delivered < 6 ? 'Pick a box and choose a lane. Keep each district in its own lane.' : '';
    if (s.delivered >= 6) return '';
    if (!v && !sim.at('lane').length) return stage.working ? '' : s.trips.length ? 'On the road. Take another contract while you wait.' : '';
    return !v ? 'All sorted. Open a dock and call a vehicle.' : v.state !== 'ready' ? 'Courier on the way.' : v.lane == null ? 'Open the dock and choose what to load.' : '';
  }
  /** One line saying what the cursor is on. */
  function caption() {
    const { t, n } = split(sel), p = box(), v = t === 'dock' && s.docks[n];
    if (t === 'box' && p) return `<b>${SIZES[p.size].name}</b> ${dots([p])} ${D[p.d].name}, ${price(one(p))}, ${left(p.due)}`;
    if (t === 'lane' && n === IN) return `<b>Storage</b> ${sim.at('store').length} boxes in the racks`;
    if (t === 'rack') return `<b>${RACKS[n].name}</b> ${s.racks[n] ? `${sim.at('store').filter(p => CELLS[p.n].bay === n).length} of ${RACKS[n].n * RACKS[n].h} full` : `not built, ${money(RACKS[n].cost)}`}`;
    if (t === 'lane') return `<b>Lane ${n + 1}</b> ${dots(laneList(n)) || 'empty'}`;
    if (t === 'dock') return v ? `<b>${CARRIERS[v.kind].name}</b> ${v.state === 'ready' ? `${volume(sim.at('dock', n))} of ${CARRIERS[v.kind].cap} full` : 'arriving'}` : `<b>${sim.dockName(n)}</b> ${sim.home(n)?.busy ? `back in ${mins(sim.backIn(sim.home(n)))}` : 'empty'}`;
    if (t === 'bay') return `<b>${s.rooms[n] ? ROOMS[s.rooms[n]].name : 'Empty unit'}</b>`;
    if (t === 'board') return `<b>${n === 'jobs' ? 'Contracts' : 'Company'}</b>`;
    return '';
  }
  const automation = () => !hasDesk() ? `<p class="dim">Build an automation desk in one of your units. Then each dock can load, hire and send by itself, the way you set it up.</p>${s.stage ? `<div class="acts">${btn('board:build', 'Choose a unit', { go: true })}</div>` : ''}`
      : `<p>${deskState()}</p>${sim.crew('operator').length ? '' : `<p class="dim">Hire an operator to keep it running without you.</p><div class="acts">${btn('board:crew', 'Find an operator')}</div>`}` + s.docks.map((v, n) => `<h3>${sim.dockName(n)}${sim.home(n) ? ` <span class="dim">${CARRIERS[sim.home(n).kind].own.toLowerCase()}</span>` : ''}</h3>${autoRow(n)}`).join('');
  /** What each unit shows when you open it: how it's doing and what you can do there. Building is in the Build page. */
  const UNIT = {
    office: () => `<p class="dim">${s.upstairs ? 'You’re at your desk: contracts pay 5% more, offers come faster and the floor works quicker.' : sim.staffed ? 'You go up when nothing needs you elsewhere.' : 'Hire a sorter and a loader, and you can work up here.'}</p>${bossCard()}${stat('Contracts pay', `+${Math.round(sim.rate() * 100 - 100)}%`)}${stat('Contracts on offer', `${s.offers.length} of ${sim.board}`)}<div class="acts">${btn('set:sign', s.set.sign ? 'Manager: signs contracts' : 'Manager: leaves contracts to you')}</div><h3>Desks</h3>${[...sim.crew('sales'), ...sim.crew('manager')].map(m => `<div class="row line"><span>${esc(m.name)}</span>${rank(m)}</div>`).join('') || '<p class="dim">Sales reps and managers work here too.</p>'}`,
    dispatch: n => automation() + `<h3>Speed</h3>${stat('Server room next door', sim.beside(n).some(i => s.rooms[i] === 'server') ? 'Yes, twice as quick' : 'No')}`,
    server: () => `<p class="dim">${ROOMS.server.text}</p>${stat('Trips on the road', s.trips.length)}${stat('Boxes on the road', sim.at('trip').length)}`,
    lounge: () => { const fair = s.crew.reduce((a, m) => a + sim.ask(m), 0), full = s.crew.reduce((a, m) => a + JOBS[m.role].pay[grade(m)], 0); return `<p class="dim">${ROOMS.lounge.text}</p>${stat('Staff', `${s.crew.length} of ${sim.places}`)}${s.crew.length ? stat('Average mood', `${Math.round(s.crew.reduce((a, m) => a + m.mood, 0) / s.crew.length)}%`) + stat('Fair pay for everyone', `${money(fair)} a shift`) + stat('Without the lounge', `${money(full)} a shift`) : ''}<div class="acts">${btn('board:crew', 'See the crew', { go: true })}</div>`; },
    workshop: () => `<p class="dim">${ROOMS.workshop.text}</p>${s.fleet.map(f => stat(`${CARRIERS[f.kind].own}, ${Math.round(f.km)} km`, f.busy ? `Back in ${mins(sim.backIn(f))}` : sim.dockName(f.bay))).join('') || '<p>You don’t own any vehicles yet.</p>'}<div class="acts">${btn('board:fleet', s.fleet.length ? 'Manage vehicles' : 'Buy a vehicle', { go: true })}</div>`,
  };
  function menuFor() {
    const { t, n } = split(sel);
    if (t === 'bay') { const k = s.rooms[n]; return k ? `<h2>${ROOMS[k].name}</h2>${UNIT[k](n)}` : `<h2>Empty unit</h2><p class="dim">Nothing here yet.</p><div class="acts">${btn('fit:' + n, 'Open the build menu', { go: true })}</div>`; }
    if (t === 'box') {
      const p = box(), lanes = [...lanesNow(), ...(sim.stage.store ? [IN] : [])], ok = lanes.filter(i => !sim.cant(p, 'lane', i));
      const good = sim.keep(p) && ok.includes(IN) ? IN : ok.find(i => laneList(i).length && laneList(i).every(q => q.d === p.d)) ?? ok.find(i => !laneList(i).length) ?? ok[0];
      return `<h2>${SIZES[p.size].name}</h2><p>${dots([p])} ${D[p.d].name}, <b>${price(one(p))}</b></p><p>${svc(p)} ${left(p.due)}</p><div class="acts two">${lanes.map(i => { const no = sim.cant(p, 'lane', i); return btn(`to:lane:${i}`, i === IN ? 'Storage' : `Lane ${i + 1} ${dots(laneList(i))}`, { off: !!no, go: i === good, why: no || '' }); }).join('')}${s.docks.map((v, i) => { if (!v) return ''; const no = sim.cant(p, 'dock', i); return btn(`to:dock:${i}`, `${kinds(v)}, ${sim.dockName(i).toLowerCase()}`, { off: !!no, why: no || '' }); }).join('')}</div>`;
    }
    if (t === 'dock') {
      const v = s.docks[n], mine = sim.home(n);
      if (!v && mine) return `<h2>${sim.dockName(n)}</h2><p>Home of your ${CARRIERS[mine.kind].own.replace(/^Your /, '').toLowerCase()}. ${mine.busy ? `Back in <b>${mins(sim.backIn(mine))}</b>.` : 'On its way in.'}</p>${dockAuto(n)}`;
      if (!v) { // quotes for the fullest lane, so the right vehicle can be picked before it's called
        const lanes = lanesNow().filter(i => laneList(i).length).sort((a, b) => volume(laneList(b)) - volume(laneList(a))), l = quote !== undefined && laneList(quote).length ? quote : lanes[0], list = l === undefined ? [] : laneList(l), best = list.length && sim.advise(list, o => sim.berths(o.kind).includes(n));
        return `<h2>${sim.dockName(n)}</h2><p class="dim">${list.length ? `Hire for lane ${l + 1}, ${list.length} box${list.length > 1 ? 'es' : ''}` : 'Fill a lane first to compare prices'}</p>${lanes.length > 1 ? `<div class="row">${lanes.map(i => btn('quote:' + i, 'Lane ' + (i + 1), { go: i === l })).join('')}</div>` : ''}<div class="quote">${sim.options().filter(o => sim.berths(o.kind).includes(n)).map(o => {
          const c = CARRIERS[o.kind], no = sim.cantCall(o.kind), load = []; for (const p of list) { if (!fits(o.kind, p.size) || !holds(o.kind, [...load, p])) break; load.push(p); }
          const r = load.length && sim.route(o.kind, load, o), extra = r && sim.extra(load, r.stops, 15);
          return `<button data-act="call:${o.kind}:${n}:${l ?? ''}" class="${best && best.kind === o.kind ? 'best' : ''}" ${no ? 'disabled' : ''}><b>${c.name}</b>${no ? `<span class="bad">${no}</span>` : r ? `${money(r.cost)}, takes ${load.length} of ${list.length}<br><span class="dim">${mins(r.secs)}</span>, <span class="${extra > 0 ? 'good' : extra < 0 ? 'amber' : 'dim'}">${extra > 0 ? 'early' : extra < 0 ? `late, -${money(-extra)}` : 'on time'}</span>` : list.length ? '<span class="bad">First box is too big</span>' : `<span class="dim">Holds ${c.cap}, ${money(c.fee)}</span>`}</button>`;
        }).join('')}</div>${dockAuto(n)}`;
      }
      const c = CARRIERS[v.kind], list = sim.drops(n), used = volume(list), no = sim.cantSend(n), r = list.length && sim.route(v.kind, list, v), best = r && sim.best(v.kind, list, v), coming = s.packages.filter(p => p.job?.to === 'dock' && p.job.n === n).length;
      const drv = v.driver === 'you' ? 'You drive' : s.crew.find(m => m.id === v.driver)?.name, stuck = v.state === 'ready' && !list.length && !coming && sim.full(n);
      return `<h2>${v.owned ? c.own : c.name}</h2><div class="row"><span>${drv ? esc(drv) : sim.dockName(n)}</span><b>${used} of ${c.cap} full${coming ? `, ${coming} coming` : ''}</b></div><div class="bar good"><i style="width:${used / c.cap * 100}%"></i></div>
        ${r ? `<p>${dots(list)} ${r.km.toFixed(1)} km, ${mins(r.secs)}, costs <b>${money(r.cost)}</b>${r.cost > best.cost ? ` <span class="amber">(best order ${money(best.cost)})</span>` : ''}</p>` : `<p class="${stuck ? 'bad' : 'dim'}">${stuck ? 'The next box is too big for it.' : v.state === 'ready' ? c.text : 'On its way.'}</p>`}
        <p class="plan-label">Load from</p><div class="plan">${[...lanesNow(), 'all'].map(l => `<button class="btn ${v.lane === l ? 'on' : ''}" aria-pressed="${v.lane === l}" data-act="order:${n}:${l}">${l === 'all' ? 'All lanes' : `Lane ${l + 1} ${dots(laneList(l))}`}</button>`).join('')}</div><div class="acts">${btn('send:' + n, 'Send now', { go: !no, off: !!no, why: v.state === 'ready' && no ? no : '' })}${v.lane === null ? '' : btn(`order:${n}:off`, 'Stop loading')}${list.length || coming || v.owned ? '' : btn('dismiss:' + n, 'Send away empty')}</div>${dockAuto(n)}`;
    }
    if (t === 'rack') { const r = RACKS[n], no = sim.cantRack(n); return s.racks[n] ? `<h2>${r.cold ? r.name : 'Racks'}</h2>${storage(!!r.cold)}` : `<h2>${r.name}</h2><p class="dim">Holds ${r.n * r.h} ${r.cold ? 'chilled boxes. Cold boxes keep their tips in here' : 'boxes'}.</p><div class="acts">${btn('shelf:' + n, `Build, ${money(r.cost)}`, { go: !no, off: !!no, why: no || '' })}</div>`; }
    if (n === IN) return `<h2>Storage</h2>${storage()}`;
    const list = laneList(n), ds = new Set(list.map(p => p.d));
    const acts = !list.length ? [] : s.docks.flatMap((v, i) => v ? [[`order:${i}:${n}`, `Load the ${short(v)} at ${sim.dockName(i).toLowerCase()}`, v.lane === n ? 'Loading this lane' : !fits(v.kind, list[0].size) ? 'The first box is too big for it' : '']] : sim.home(i) ? [] : [[`dock:${i}:${n}`, sim.pad(i) ? `Drone to ${sim.dockName(i).toLowerCase()}` : `Hire to dock ${i + 1}`, sim.pad(i) && !fits('drone', list[0].size) ? 'The first box is too big for it' : '']]), go = acts.findIndex(a => !a[2]);
    return `<h2>Lane ${n + 1}</h2><p>${list.length ? `${dots(list)} ${ds.size > 1 ? '<span class="amber">Mixed districts cost more</span>' : D[list[0].d].name}` : '<span class="dim">Empty. Carry a box here first.</span>'}</p><div class="acts">${acts.map(([a, text, no], i) => btn(a, text, { go: i === go, off: !!no, why: no || '' })).join('')}</div>`;
  }

  // ------------------------------------------------------------ actions
  function act(a) {
    let [k, x, y, z] = a.split(':'); const n = +x;
    if (k === 'skip') { sys.hurry(!sys.hurried); sound('tap'); return refresh(); } sys.hurry(false);
    const ok = r => { sound(r ? 'pick' : 'bad'); return r; };
    if (k === 'take') { ok(sim.accept(n)); } // the window stays up, so you can take several
    else if (k === 'sign') { if (ok(sim.sign(n))) toast('Signed. The first boxes are on their way', 'good'); }
    else if (k === 'equip') { if (ok(sim.buyEquip(x))) toast(`${EQUIP[x].name} delivered`, 'good'); }
    else if (k === 'up') ok(sim.buyUp(x));
    else if (k === 'shelf') { if (ok(sim.buyRack(n))) toast(`${RACKS[n].name} built`, 'good'); }
    else if (k === 'fetch') { const g = sim.stock(y === '' ? undefined : !!+y).find(g => g.d === x), l = g && sim.laneFor(x); ok(l !== undefined && sim.fetch(g.list, l) > 0); }
    else if (k === 'floor') { sel = null; open = false; tab = null; stage.look(n); sound('tap'); }
    else if (k === 'grow') { if (ok(sim.grow())) { tab = null; sel = null; open = false; stage.look(0); } }
    else if (k === 'fit') { sel = 'bay:' + n; open = false; tab = 'build'; slot = n; $('panel').scrollTop = 0; sound('tap'); refresh(); return first(); }
    else if (k === 'room') {
      const had = ROOMS[s.rooms[n]], build = () => { if (ok(sim.setRoom(n, y))) { tab = null; slot = -1; } };
      if (had) ask(`Replace the ${had.name.toLowerCase()}?`, `You get ${money(had.cost / 2)} back for it and pay ${money(ROOMS[y].cost)} for the ${ROOMS[y].name.toLowerCase()}.`, [['Replace it', build], ['Keep it', () => {}]], 1, 1); else build();
    }
    else if (k === 'hire') { if (!ok(sim.hire(n))) toast('No room for another of those yet', 'amber'); }
    else if (k === 'raise') { sim.raise(n); ok(true); }
    else if (k === 'shift') { const m = s.crew.find(m => m.id === n); ask(`A new job for ${esc(m.name)}`, 'They start on a lower grade’s work until they’ve learned it, and are paid on the new scale.', [...Object.entries(JOBS).filter(([r]) => r !== m.role).map(([r, j]) => [`${j.name}, ${money(sim.ask({ ...m, role: r }))} a shift${sim.cantTake(r) ? ' (no place)' : ''}`, () => { if (!ok(sim.assignJob(n, r))) toast(sim.cantTake(r) || 'They’re out driving', 'amber'); }]), ['Leave as is', () => {}]], Object.keys(JOBS).length - 1); }
    else if (k === 'set') { s.set[x] = !s.set[x]; sound('tap'); }
    else if (k === 'order') { if (ok(sim.order(n, y === 'off' ? null : y === 'all' ? 'all' : +y)) && y !== 'off') { sel = 'dock:' + n; open = false; if (!sim.crew('sorter').length && !sim.crew('loader').length) { if (sim.away) toast('You’re out driving. Loading starts when you’re back'); else if (/operator|sales|manager/.test(sim.duty)) toast('Nobody is loading. Change your job or hire a loader', 'amber'); } } }
    else if (k === 'auto') { // one choice at a time; closing it keeps what was set
      const r = sim.rule(+y), d = sim.dockName(+y).toLowerCase(), [title, list] = {
        load: [`How should ${d} choose what to load?`, [['The fullest lane, picked for each vehicle', 'best'], ['All lanes', 'all'], ['I’ll choose for each vehicle', null]]],
        call: [`What should ${d} hire by itself?`, [['Best value for the boxes waiting', 'best'], ...sim.options().filter(o => sim.berths(o.kind).includes(+y)).map(o => [CARRIERS[o.kind].name, o.kind]), ['Nothing. I’ll call them', null]]],
        send: [`When should it leave ${d}?`, [['When it’s full', 'full'], ['When it’s full or out of boxes', 'empty'], ['When I say so', 'ask']]] }[x], at = Math.max(0, list.findIndex(([, v]) => v === r[x]));
      ask(title, 'Runs while someone is at the automation desk.', list.map(([l, v]) => [v === r[x] ? `${l} (now)` : l, () => { r[x] = v; }]), at, at);
    }
    else if (k === 'boss') { const list = [['auto', 'Whatever needs doing'], ...Object.entries(JOBS).filter(([r]) => r !== 'operator' || (hasDesk() && !sim.crew('operator').length)).map(([r, j]) => [r, j.name]), ['hand', 'Only what I tell you']], at = Math.max(0, list.findIndex(([r]) => r === s.boss)); ask('What will you do?', 'You’re the boss, so you can do any job. “Whatever needs doing” fills whichever job nobody has, and brings you down for rush jobs.', list.map(([r, l]) => [r === s.boss ? `${l} (now)` : l, () => { s.boss = r; }]), at, at); }
    else if (k === 'sell') { const f = s.fleet.find(f => f.id === n), c = CARRIERS[f.kind]; ask(`Sell ${c.own.toLowerCase()}?`, `You get ${money(c.price / 2)} and its dock back.`, [['Sell it', () => { if (!ok(sim.sellVehicle(n))) toast('Unload or send it first', 'amber'); }], ['Keep it', () => {}]], 1); }
    else if (k === 'fire') { const m = s.crew.find(m => m.id === n); ask(`Let ${esc(m.name)} go?`, 'They won’t come back.', [['Let them go', () => sim.fire(n)], ['Keep them', () => {}]], 1); }
    else if (k === 'assign') ok(sim.assign(n, +y));
    else if (k === 'buy') ok(sim.buyVehicle(x));
    else if (['box', 'lane', 'dock', 'board', 'rack', 'bay'].includes(k)) { // move the cursor there and open its menu
      view.skip(); if (k === 'board' && x === 'company') x = page; if (x in COMPANY) page = x; sel = x in COMPANY ? 'board:company' : `${k}:${x}`; quote = y ? +y : undefined; open = k !== 'board'; tab = open ? null : x; slot = -1; $('panel').scrollTop = 0; sound('tap'); refresh(); column = items.find(i => i.id === sel)?.c.x ?? column; return first();
    }
    else if (k === 'to') { const p = box(), no = p && stage.enqueue(p, x, +y); if (no) { toast(no, 'amber'); sound('bad'); } else { sound('pick'); const next = loose(), can = next.filter(q => lanesNow().some(i => !sim.cant(q, 'lane', i))), q = can.find(q => q.d === p.d) || can[0] || next[0]; sel = q ? 'box:' + q.id : `${x}:${y}`; open = !!q; $('panel').scrollTop = 0; refresh(); column = items.find(i => i.id === sel)?.c.x ?? column; return first(); } } // straight on to the next box
    else if (k === 'quote') { quote = n; sound('tap'); }
    else if (k === 'call') { const d = sim.call(x, z ? +z : undefined, +y); if (ok(d >= 0)) { sel = 'dock:' + d; open = false; } }
    else if (k === 'send') { if (ok(sim.send(n)) && sel === 'dock:' + n) { sel = null; open = false; } }
    else if (k === 'dismiss') { sim.dismiss(n); sel = null; open = false; }
    else if (k === 'close') return close();
    else if (k === 'full') sys.full();
    else if (k === 'cinema') sys.cinema(true);
    else if (k === 'menu') menu();
    refresh();
  }
  /** esc: which option B, Escape, right-click or a click outside picks; none means it must be answered. */
  function ask(title, text, options, esc, at = 0) {
    const m = $('modal'); m.innerHTML = `<div class="glass ${options.length > 6 ? 'many' : ''}" role="dialog" aria-modal="true"><h2>${title}</h2>${text.startsWith('<') ? text : `<p>${text}</p>`}${options.map(([l], i) => `<button class="btn ${i ? '' : 'go'}" data-i="${i}">${l}</button>`).join('')}</div>`; m.hidden = false;
    const from = document.activeElement?.dataset?.act, choose = i => { m.hidden = true; m.onclick = null; leave = null; sound('tap'); options[i][1](); refresh(); if (m.hidden && popup()) (from && $('panel').querySelector(`[data-act="${CSS.escape(from)}"]`) || { focus: first }).focus({ preventScroll: true }); };
    leave = esc === undefined ? null : () => choose(esc);
    m.onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(+b.dataset.i); else if (e.target === m) leave?.(); };
    m.querySelectorAll('button')[at].focus({ preventScroll: true });
  }
  const help = () => ask('How it works', `<dl><dt>Accept</dt><dd>Contracts are dropped on your floor. A 2-hour rush pays most, same day is due by 22:00, next day by 22:00 tomorrow.</dd><dt>Sort</dt><dd>Carry boxes to lanes, one district to a lane. Boxes leave in the order they went in.</dd><dt>Store</dt><dd>From the Shopfront on, put next-day and heavy boxes on the storage lane. The shuttle racks them, and brings them back down on the day they’re due or when you ask. Cold boxes keep their tips in the cold store.</dd><dt>Ship</dt><dd>Hire a vehicle and choose what it loads. A rush box skips the lanes and is dropped off first. A round in one district takes two to four hours, each extra district at least one more.</dd><dt>Night</dt><dd>Nothing is delivered from 22:00 to 06:00. Sort, load, sign contracts and build. Loaded vehicles can leave at 06:00.</dd><dt>Get paid</dt><dd>Early boxes bring tips. A late rush pays half, anything else loses $1 a minute. Finishing on time in a row raises tips, up to double.</dd><dt>Crew</dt><dd>You fill whatever job nobody has. With a sorter and a loader you move up to your office.</dd><dt>Automate</dt><dd>Someone at an automation desk can load, hire and send for you. Set it up in Company, Auto.</dd><dt>Gamepad</dt><dd>Stick: along a row, up and down between rows and floors. A opens, B closes, Y Contracts, X Company, Select sends. L1 and R1 jump. Triggers zoom, right stick turns, left stick press for the cinema view.</dd><dt>Touch</dt><dd>Tap to open. For small things hold, slide and let go. Pinch to zoom, two fingers to turn.</dd><dt>Keys</dt><dd>Arrows, Enter, Escape. 1 Contracts, 2 Company, X send, F fullscreen, C cinema.</dd></dl>`, [['Back to work', () => {}]], 0);
  function menu() {
    const go = (k, name) => [name, () => { sys.pause(false); act('board:' + k); }];
    ask('Paused', `<p>Day ${sim.day}, ${time()}. ${s.delivered} delivered. Police trace ${Math.round(s.trace)}%.</p>`, [['Back to work', () => sys.pause(false)], go('jobs', 'Contracts'), go('company', 'Company'), [sys.isFull() ? 'Leave fullscreen' : 'Fullscreen', () => { sys.pause(false); sys.full(); }], ['Cinema view', () => { sys.pause(false); sys.cinema(true); }], ['How it works', () => { sys.pause(false); help(); }], ['Graphics and sound', () => options()], ['Player and saves', () => player()], ['Start again from nothing', () => ask('Erase everything?', 'Your company, crew and money will be gone, here and in the cloud.', [['Keep playing', () => sys.pause(false)], ['Erase and restart', () => sys.reset()]], 0)]], 0); sys.pause(true);
  }
  function options(at = 0) { // each button steps through its choices and is saved at once
    const step = (k, name, i) => [`${name}: ${['off', 'quiet', 'medium', 'loud', 'full'][settings[k]]}`, () => { choose(k, (settings[k] + 1) % 5); volumes(); options(i); }];
    ask('Graphics and sound', 'Saved as you change them.', [[`Graphics: ${sys.quality()}`, () => { sys.nextQuality(); options(0); }], step('effects', 'Effects', 1), step('music', 'Music', 2), step('weather', 'Rain and thunder', 3), ['Done', () => menu()]], 4, at);
  }
  function player(note) {
    const c = sys.cloud, st = c.state, box = (id, v, max, label) => `<label for="${id}">${label}</label><input id="${id}" value="${esc(v)}" maxlength="${max}" autocomplete="off" spellcheck="false">`;
    const said = note || (!c.on ? 'Saved on this device. Cloud saves aren’t connected yet.' : st.error ? `${st.error}. Your game is still saved on this device.` : st.at ? `Saved in the cloud at ${new Date(st.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : 'Saved on this device. The cloud copy is made every minute.');
    ask('Player and saves', `<div>${box('who', c.name, 24, 'Your name')}<p class="dim">Player ID ${c.id.slice(0, 8)}</p><p>${esc(said)}</p></div>`, [
      ['Save now', async () => { c.rename($('who').value); const on = await sys.save(); player(!c.on ? 'Saved on this device. Cloud saves aren’t connected yet.' : on ? 'Saved here and in the cloud.' : undefined); }],
      ...(c.on ? [['Play on another device', () => ask('Play on another device', `<div><p>Open Player and saves there, choose “Use a code” and enter this. Anyone who has it can play as you.</p><input id="code" readonly value="${c.code}"></div>`, [['Copy the code', () => { navigator.clipboard?.writeText(c.code).then(() => toast('Copied', 'good'), () => toast('Couldn’t copy. Select it instead', 'amber')); player(); }], ['Back', () => player()]], 1)],
        ['Use a code', () => ask('Use a code', `<div><p>This replaces the game on this device with the one from your other device.</p>${box('code', '', 90, 'Code')}</div>`, [['Load that game', async () => { const no = await sys.useCode($('code').value); player(no); }], ['Back', () => player()]], 1)]] : []),
      ['Done', () => { c.rename($('who').value); menu(); }]], c.on ? 3 : 1);
  }
  function trouble() { const e = s.event, t = s.trips.find(t => t.id === e.trip); ask(e.kind === 'ambush' ? 'Ambush' : 'Police scan', `<p>${e.kind === 'ambush' ? 'A gang has blocked the road' : 'A patrol wants to scan the cargo'}. Your ${CARRIERS[t.kind].name.toLowerCase()} has ${sim.at('trip', t.id).length} boxes aboard.</p>`, sim.choices(e).map(([k, l]) => [l, () => { if (s.event === e) sim.answer(k); }])); sound('alarm'); }

  // ------------------------------------------------------------ keeping screen, camera and cursor together
  function refresh() {
    items = pick.list();
    const it = items.find(i => i.id === sel); if (sel && !it) { sel = null; open = false; }
    if (it) { view.focus = it.c; if (it.f !== stage.view) stage.look(it.f); }
    put($('money'), `<b class="${s.cash < 0 ? 'bad' : ''}">${money(s.cash)}</b><span>Day ${sim.day}, ${time()}${sim.shut ? ', roads closed' : ''}${s.storm ? ' <span class="amber">Storm</span>' : ''}</span>`);
    put($('jobs'), jobList());
    const w = waitList(); if (w && !html.waits) sound('ready'); put($('waits'), w);
    if (!popup() && $('panel').contains(document.activeElement)) document.activeElement.blur(); if (popup() && ($('panel').hidden || beside !== sel)) $('panel').classList.toggle('left', (open || slot >= 0) && !!it && view.across(it.c) > 1 - 350 / innerWidth); beside = sel; $('panel').hidden = !popup(); if (tab) put($('panel'), (tab in COMPANY && slot < 0 ? strip() : '') + TABS[tab][1]()); else if (open) put($('panel'), menuFor());
    const h = popup() ? '' : sel ? `${caption()}<kbd>${pad ? 'A' : 'Open'}</kbd>` : hintText(); $('caption').hidden = !h; put($('caption'), h); $('deck').hidden = $('floors').hidden = popup(); put($('deck'), deck()); put($('floors'), floors());
  }
  // never rest the cursor on sending a vehicle away
  function first() { const p = $('panel'); (p.querySelector('.go:not(:disabled), .best:not(:disabled)') || p.querySelector('button:not(:disabled):not([data-act^="dismiss"]):not([data-act^="sell"]):not(.tabs *)') || p.querySelector('.tabs .on'))?.focus({ preventScroll: true }); }
  function close() { if (!popup()) return false; if (tab === 'jobs') sel = null; tab = null; open = false; document.activeElement?.blur(); sound('tap'); refresh(); return true; }
  document.addEventListener('pointerdown', e => { pressed = e.target; }, true);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { const p = pressed; setTimeout(() => { if (pressed === p) pressed = null; }, type === 'pointerup' ? 80 : 0); }, true);
  document.addEventListener('click', () => { pressed = null; }, true);
  document.addEventListener('click', e => { if (pad && e.detail) setPad(false); if (e.target.closest('#hud > .icons, #deck, #floors')) document.activeElement.blur(); const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act); });

  // ------------------------------------------------------------ gamepad and keys
  function setPad(v) { pad = v; document.body.classList.toggle('pad', v); }
  const focusable = () => [...document.querySelectorAll(!$('modal').hidden ? '#modal button, #modal input' : !$('title').classList.contains('out') ? '#title button' : '#panel button:not(:disabled)')].filter(e => e.offsetParent !== null);
  const inWorld = () => $('modal').hidden && $('title').classList.contains('out') && !popup();
  /** Put the cursor on an item. */
  function point(find, keep) { view.skip(); items = pick.list(); const it = find(items); if (it) { sel = it.id; if (!keep) column = it.c.x; } sound('tap'); refresh(); }
  /** A finger is on this item, or on nothing. */
  function aim(id) { if (id === sel) return; if (id) return point(all => all.find(i => i.id === id)); sel = null; refresh(); }
  const start = all => { const id = nextUp(); return all.find(i => i.id === id && i.f === stage.view) || all.find(i => i.f === stage.view) || all.find(i => i.id === id); };
  function go(dx, dy) {
    if (inWorld()) return point(all => { const at = all.find(i => i.id === sel); return at ? steer(all, at, dx, dy, column) : start(all); }, sel && dy);
    const all = focusable(), a = document.activeElement; if (!all.length) return $('panel').scrollBy(0, dy * 90);
    if (!all.includes(a)) return (all.find(e => e.classList.contains('go')) || all[0]).focus();
    const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let win = null, bs = 1e9;
    for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.x + q.width / 2 - x, ey = q.y + q.height / 2 - y, along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 6) continue; const sc = along + off * 2.2; if (sc < bs) { bs = sc; win = e; } }
    if (win) { win.focus(); win.scrollIntoView({ block: 'nearest' }); sound('tap'); } else if (!$('modal').hidden) $('modal').firstChild.scrollBy(0, dy * 90); else if (popup() && dx === ($('panel').classList.contains('left') ? 1 : -1)) close(); else if (popup()) $('panel').scrollBy(0, dy * 90);
  }
  function back() { if (!$('modal').hidden) return leave?.(); if (sys.inCinema()) return sys.cinema(false); if (close()) return; if (sel) { sel = null; view.skip(); sound('tap'); refresh(); } }
  const press = () => { if (inWorld()) act(sel || start(pick.list()).id); else { const a = document.activeElement; if (a?.tagName === 'INPUT') a.select(); else if (a?.tagName === 'BUTTON' && focusable().includes(a)) a.click(); else go(0, 1); } };
  /** Whoever is waiting for a word first, then anything loaded by hand. */
  const quickSend = () => { const n = waits()[0]?.n ?? s.docks.findIndex((v, i) => v && v.lane == null && !sim.cantSend(i)); if (n >= 0) act('send:' + n); else if (sim.shut && !popup()) act('skip'); };
  const order = Object.keys(COMPANY), was = {}; let held = 0;
  function gamepad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(g => g?.connected); if (!g) return;
    const down = i => g.buttons[i]?.pressed, hit = i => { const d = down(i), r = d && !was[i]; was[i] = d; return r; };
    const X = (Math.abs(g.axes[0]) > .5 ? Math.sign(g.axes[0]) : 0) || (down(15) ? 1 : down(14) ? -1 : 0), Y = (Math.abs(g.axes[1]) > .5 ? Math.sign(g.axes[1]) : 0) || (down(13) ? 1 : down(12) ? -1 : 0);
    if ((X || Y) || g.buttons.some(b => b.pressed)) { if (!pad) setPad(true); if (sys.inCinema() && (X || Y || down(0) || down(9))) sys.cinema(false); }
    if (X || Y) { if (held <= 0) { Math.abs(X) && Math.abs(g.axes[0] || 1) >= Math.abs(g.axes[1] || 0) ? go(X, 0) : go(0, Y || 0); held = held === 0 ? .32 : .13; } else held = Math.max(.0001, held - dt); if (held === .0001) held = -1; } else held = 0;
    if (hit(0)) sys.inCinema() || press();
    if (hit(1)) back(); if (hit(8) && $('modal').hidden && $('title').classList.contains('out')) quickSend(); if (hit(2) && (inWorld() || popup())) { if (tab in COMPANY) close(); else act('board:company'); } if (hit(3) && (inWorld() || popup())) { if (tab === 'jobs') close(); else act('board:jobs'); } if (hit(9)) $('modal').hidden && act('menu'); if (hit(10)) sys.cinema(!sys.inCinema());
    for (const [i, d] of [[4, -1], [5, 1]]) if (hit(i)) { if (tab in COMPANY && slot < 0) act('board:' + order[(order.indexOf(tab) + d + order.length) % order.length]); else if (inWorld()) point(all => jump(all, sel, d)); }
    const rx = Math.abs(g.axes[2]) > .15 ? g.axes[2] : 0, ry = Math.abs(g.axes[3]) > .15 ? g.axes[3] : 0; if (rx || ry) view.drag(-rx * dt * 520, ry * dt * 380);
    const z = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0); if (Math.abs(z) > .1) view.zoom(z * dt * 1.2);
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target.tagName === 'INPUT' && !/^(Escape|ArrowUp|ArrowDown)$/.test(e.key))) return; // typing a name isn't a command
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows) { e.preventDefault(); setPad(true); go(...arrows); } else if (e.key === 'Escape') { if (!$('modal').hidden || popup() || sel || sys.inCinema()) back(); else if (inWorld()) menu(); }
    else if (e.key === 'Enter' && inWorld() && !e.repeat) { e.preventDefault(); press(); } else if (e.key === 'f') sys.full(); else if (!$('title').classList.contains('out') || !$('modal').hidden) return;
    else if (/^[12]$/.test(e.key) && !e.repeat) act(e.key === '1' ? 'board:jobs' : 'board:company'); else if (e.key === 'c') sys.cinema(!sys.inCinema()); else if (e.key === 'x') quickSend();
  });

  return { refresh, toast, gain, award, ask, act, back, close, go, gamepad, trouble, help, menu, popup, aim, get sel() { return sel; }, get marked() { return (open || !popup()) && items.find(i => i.id === sel); }, closeEvent() { if (!s.event && $('modal').querySelector('h2')?.textContent.match(/^(Ambush|Police scan)$/)) { $('modal').hidden = true; leave = null; } } };
}

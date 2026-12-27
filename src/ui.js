// A cursor in the world, one pop-up menu, and the ways to drive them: mouse, touch, keys, gamepad.
import { SIZES, EQUIP, DISTRICTS, CARRIERS, STAGES, ROOMS, UPGRADES, TRAITS, AWARDS, JOBS, scale, GRADES, SHIFT, MIN, OFFICE, SERVICES, RACKS, CELLS, PARTS, TIRED, grade, volume, OPEN, CLOSE, HIRE, TODAY } from './sim.js';
import { UNITS, floorsOf } from './layout.js';
import { steer } from './pick.js';
import { createCity, WIDE, HIGH } from './city.js';
import { settings, choose } from './settings.js';
import { volumes } from './audio.js';

const $ = id => document.getElementById(id), D = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const btn = (act, label, { go, off, why } = {}) => `<button class="btn ${go ? 'go' : ''}" data-act="${act}" ${off ? 'disabled' : ''}>${label}${why ? `<br><small>${esc(why)}</small>` : ''}</button>`;

export function createUI(sim, stage, view, sound, sys, pick) {
  const s = sim.s, html = {}, city = createCity();
  // sel: id of the item under the cursor. open: its menu is up. tab: a management page is up. column: where across the building the cursor last was, so going up and down doesn't drift. beside: the item the menu last chose its side for. picking: a dock's menu shows its single boxes. jobbing: the job the crew page is showing. nights: it's showing the night shift. signed: the contracts page is showing the ones you've signed. long: the list on the left shows 10 lines, not 5
  let tab = null, sel = null, open = false, slot = -1, pad = false, picking = false, jobbing = null, nights = false, signed = false, long = false, column = 0, beside = null, items = [], leave = null, pressed = null;
  const put = (el, h) => { // only touch the page when something changed, and keep focus where it was
    if (html[el.id] === h || pressed && el.contains(pressed)) return; // a button redrawn under a finger would lose the tap
    const a = document.activeElement, act = el.contains(a) && a.dataset.act, top = el.scrollTop;
    html[el.id] = el.innerHTML = h; if (el.scrollTop !== top) el.scrollTop = top;
    if (act) { const b = el.querySelector(`[data-act="${CSS.escape(act)}"]:not(:disabled)`); if (b) b.focus({ preventScroll: true }); else first(); if (pad) document.activeElement?.scrollIntoView({ block: 'nearest' }); }
  };
  const toast = (text, tone = 'cyan') => { const e = document.createElement('div'); e.className = 'toast'; e.style.setProperty('--t', `var(--${tone})`); e.textContent = text; $('toasts').append(e); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3400); };
  const rank = m => `<span>${GRADES[grade(m)][0]} ${JOBS[m.role].one.toLowerCase()}${m.role === m.knack ? '' : ', <span class="amber">learning</span>'}</span>`;
  /** What you are doing right now. */
  const DUTY = { floor: s.stage ? sim.onShift ? 'Moving boxes, until you hire people for it' : 'Moving boxes until the crew is back at 05:00' : 'Moving boxes', mechanic: 'Servicing drones', sorter: 'Sorting', warehouse: 'Putting boxes in the racks', loader: 'Loading', driver: 'Waiting for a vehicle to drive', hand: 'Waiting for your orders', operator: 'Running the automation desk', sales: 'Finding contracts', manager: 'Managing', lead: 'Upstairs in your office. Every job is covered' };
  const SELF = { auto: 'Whatever needs doing', hand: 'Only what I tell you' }, ownJob = () => SELF[s.boss] || JOBS[s.boss].name;
  const bossCard = () => `<div class="card boss"><div class="row"><b>You</b><span class="tag">The boss</span></div><p>${sim.away ? 'Out on a delivery' : DUTY[sim.duty]}.</p>${s.stage ? btn('boss', `Your job: ${ownJob().replace(/^./, c => c.toLowerCase())}`) : ''}</div>`;
  // the automation desk unlocks these, you set them up, and they only run while someone is at the desk
  const hasDesk = () => s.rooms.includes('dispatch'), CALLS = c => !c ? 'nothing' : c === 'best' ? 'whatever delivers soonest' : c === 'spare' ? 'whatever delivers soonest, when yours are all out' : `a ${CARRIERS[c].name.toLowerCase()}`;
  const stat = (name, v) => `<div class="row line"><span>${name}</span><b>${v}</b></div>`;
  const deskState = () => { const op = sim.crew('operator')[0]; return sim.running ? `<span class="good">Running.</span> ${op ? `${esc(op.name)} is` : 'You are'} at the desk.` : `<span class="bad">Stopped.</span> ${sim.duty === 'operator' ? 'You’re on your way to the desk.' : sim.crew('operator', false).length && !sim.onShift ? `${esc(sim.crew('operator', false)[0].name)} is back at 05:00.` : 'Nobody is at the automation desk.'}`; };
  const same = (a, b) => a.what === b.what && (a.top || null) === (b.top || null) && a.zones.length === b.zones.length && a.zones.every(d => b.zones.includes(d));
  /** The automation of a dock, the last part of its menu. This is the only place where it's set. */
  const dockAuto = n => {
    if (!hasDesk() || !s.stage) return ''; const r = sim.rule(n), own = sim.home(n), tick = (k, name) => `<button class="btn ${r[k] ? 'on' : ''}" aria-pressed="${r[k]}" data-act="when:${n}:${k}">${name}</button>`;
    return `<h3>Automation</h3><div class="acts two">${tick('on', r.on ? 'On' : 'Off')}${btn('board:auto', 'All docks')}</div>${!r.on ? '' : `<p>${deskState()}</p><p class="dim">${same(orderOf(n), r) ? 'It loads what’s chosen above, every time.' : `The choices above are only for this load. After it: ${ruleText(n).replace(/\. Hires.*/, '')}. Changing a choice changes that too.`}</p>
      ${sim.pad(n) ? '' : `<div class="acts">${btn('hiring:' + n, `Hire by itself: ${CALLS(r.call)}`)}</div>${own ? `<p class="dim">Only while your ${CARRIERS[own.kind].own.toLowerCase()} is out for more than another 30 minutes. If it’s back before the hired one has gone, it waits on the street.</p>` : ''}`}
      <p class="plan-label">Send it as soon as any of these is true</p><div class="plan">${tick('full', 'It’s full')}${tick('late', 'A box would be late')}${tick('empty', 'All is loaded')}<button class="btn ${r.at === null ? '' : 'on'}" data-act="hour:${n}">${r.at === null ? 'It’s a set time' : `It’s ${String(r.at).padStart(2, '0')}:00`}</button></div>${r.full || r.late || r.empty || r.at !== null ? '' : '<p class="dim">Nothing chosen, so it waits until you send it.</p>'}`}`;
  };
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
  /** The city with home in the middle, and everything on the road at the place it has reached. The numbers are those in the list below it. */
  let drawn = '';
  function cityMap(trips) {
    if (drawn !== sim.zones.join()) { drawn = sim.zones.join(); $('panel').style.setProperty('--city', `url("data:image/svg+xml,${encodeURIComponent(city.art(sim.zones))}")`); } // a picture behind the vehicles, so only they are redrawn
    const xy = p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`, home = city.spot({ x: 0, y: 0 }), hire = city.spot(HIRE), out = trips.map(t => {
      const p = sim.where(t), air = CARRIERS[t.kind].air, [first, ...more] = p.way.map((w, i) => city.way(i ? p.way[i - 1] : p.from, w, air)), line = [...city.rest(first, p.k), ...more.flat()];
      return { t, line, at: line[0], stops: p.way.filter(w => w.d) };
    });
    return `<svg class="city" viewBox="0 0 ${WIDE} ${HIGH}" role="img" aria-label="Map of the city with ${n_(trips.length, 'vehicle', 'vehicles')} on the road">`
      + out.map(({ t, line, stops }) => `<polyline class="${t.owned ? 'own' : ''}" points="${line.map(xy).join(' ')}"/>${stops.map(w => { const q = city.spot(w); return `<circle class="stop" style="--c:${D[w.d].color}" cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="3.5"/>`; }).join('')}`).join('')
      + DISTRICTS.map(d => `<text class="${sim.zones.includes(d.id) ? '' : 'shut'}" x="${170 + d.x * 42}" y="${247 - d.y * 42}">${d.name}</text>`).join('')
      + `<path class="home" d="M${(home.x - 11).toFixed(1)} ${(home.y + 9).toFixed(1)}v-10l11-9 11 9v10z"/><path class="home hire" d="M${(hire.x - 9).toFixed(1)} ${(hire.y - 7).toFixed(1)}h18v14h-18z"/><text x="${hire.x.toFixed(1)}" y="${(hire.y + 21).toFixed(1)}">${HIRE.name}</text>`
      + out.map(({ t, at }, i) => `<g class="car ${t.owned ? 'own' : ''}"><circle cx="${at.x.toFixed(1)}" cy="${at.y.toFixed(1)}" r="10"/><text x="${at.x.toFixed(1)}" y="${(at.y + 4.5).toFixed(1)}">${i + 1}</text></g>`).join('') + '</svg>';
  }
  function tripCard(t, i) {
    const p = sim.where(t), e = s.event?.trip === t.id && s.event, n = sim.at('trip', t.id).length, who = t.driver === 'you' ? 'You' : s.crew.find(m => m.id === t.driver)?.name, left = t.secs - t.t;
    return `<div class="card trip"><div class="row"><b><i class="no ${t.owned ? 'own' : ''}">${i + 1}</i>${kinds(t)}</b><b>${t.owned ? 'Back' : 'Done'} ${due(left)}</b></div>
      <div class="row"><span>${e ? `<span class="bad">${e.kind === 'ambush' ? 'Held up by a gang' : 'Stopped by the police'}</span>` : p.next ? `${p.there ? 'Delivering in' : 'On the way to'} ${D[p.next].name}` : t.owned ? 'On the way back' : `On the way back to ${HIRE.name}`}</span><span>in ${mins(left)}</span></div>
      <div class="bar good"><i style="width:${Math.round(t.t / t.secs * 100)}%"></i></div><p class="dim">${n ? `${n} of ${n_(t.load, 'box', 'boxes')} still aboard` : 'Everything delivered'}${who ? `, ${who === 'You' ? 'you drive' : esc(who)}` : t.owned ? '' : ', hired'}</p></div>`;
  }
  /** Where a vehicle of yours that isn't out is. */
  const placeOf = f => f.bay !== null && sim.waiter(f.bay) ? 'Waiting outside' : f.bay === null ? 'No dock' : sim.dockName(f.bay);
  function atBase(f) {
    if (f.bay !== null && sim.waiter(f.bay)) return `<div class="row line"><span>${CARRIERS[f.kind].own}, ${sim.dockName(f.bay).toLowerCase()}</span><b>Waiting outside</b></div>`;
    const v = s.docks[f.bay], on = v ? volume(sim.at('dock', f.bay)) : 0;
    return `<div class="row line"><span>${CARRIERS[f.kind].own}, ${f.bay === null ? 'no dock' : sim.dockName(f.bay).toLowerCase()}</span><b>${f.bay !== null && sim.unfit(f.bay) || (v?.state !== 'ready' ? 'Pulling in' : v.go ? 'Leaves at 6am' : on ? `${on} of ${CARRIERS[f.kind].cap} loaded` : 'Empty')}</b></div>`;
  }
  const docksFor = f => f.bay === null ? [] : sim.berths(f.kind).filter(n => n !== f.bay);
  const TABS = {
    map: ['Map', () => { const trips = [...s.trips].sort((a, b) => a.secs - a.t - b.secs + b.t), home = s.fleet.filter(f => !f.busy); return `<h2>Map</h2>${cityMap(trips)}${trips.map(tripCard).join('') || '<p class="dim">Nothing is on the road. Vehicles show up here once you send them.</p>'}${home.length ? `<h3>At base</h3>${home.map(atBase).join('')}` : ''}`; }],
    jobs: ['Contracts', () => `<h2>Contracts</h2><div class="acts two">${btn('signed:0', `On offer, ${s.offers.length}`, { go: !signed })}${btn('signed:1', `Current, ${s.contracts.length}`, { go: signed })}</div>` + (signed ? current() : `<p class="dim">Room for ${sim.freeSlots().length} boxes${s.streak ? `, <span class="good">tips +${Math.round(sim.tipRate() * 100 - 100)}%</span>` : ''}</p>` + s.offers.map(o => {
      const no = sim.blocked(o), need = sim.needs(o), n = {};
      for (const i of o.items) n[i.size] = (n[i.size] || 0) + 1;
      return `<div class="card ${no ? 'off' : ''} ${o.shady ? 'hot' : ''}"><div class="row"><b>${esc(o.client)}</b><b class="good">${money(o.pay * sim.rate())}</b></div>
        <p>${svc(o)}${o.shady ? ' <span class="svc bad">Illegal</span>' : ''}${tip(o) ? ` <span class="good">+${money(tip(o))} tips</span>` : ''}</p>
        <div class="sizes">${o.items.map(pk).join('')}</div><p class="dim">${Object.entries(n).map(([k, v]) => `${v} ${SIZES[k].name.toLowerCase()}${v > 1 ? 's' : ''}`).join(', ')} to ${[...new Set(o.items.map(i => D[i.d].name))].join(' and ')}</p>
        ${need.length ? btn('equip:' + need[0], `Buy ${EQUIP[need[0]].name}, ${money(EQUIP[need[0]].cost)}`, { off: s.cash < EQUIP[need[0]].cost }) : btn('take:' + o.id, no || 'Accept', { go: !no, off: !!no })}</div>`;
    }).join('') + `<h2 class="gap">Fixed term</h2><p class="dim">The same boxes every day, ${s.terms.length} of ${sim.stage.terms} running</p>` + s.terms.map(t => `<div class="card won"><div class="row"><b>${esc(t.client)}</b><b>${Math.min(t.got, t.perDay)} of ${t.perDay} today</b></div><p class="dim">Day ${t.day} of ${t.days}, ${money(t.bonus)} for a full day${t.all ? `, ${money(t.prize)} at the end` : ''}</p></div>`).join('') + (s.deals.length ? s.deals.map(o => { const no = sim.cantSign(o), one = SIZES[o.size].name.toLowerCase(); return `<div class="card ${no ? 'off' : ''}"><div class="row"><b>${esc(o.client)}</b><b class="good">${money(o.each * sim.rate() * o.perDay + o.bonus)} a day</b></div><p>${o.perDay} ${one}s a day to ${D[o.d].name}, ${o.days} days</p><p class="dim">${money(o.prize)} more if you never miss</p>${btn('sign:' + o.id, no || 'Sign', { go: !no, off: !!no })}</div>`; }).join('') : `<p class="dim">${s.delivered < 6 ? 'Clients offer these once you’ve delivered 6 boxes.' : 'No offers right now. Sales reps find more.'}</p>`) + underWay())],
    crew: ['Crew', () => s.stage < 1 ? `<h2>Crew</h2>${bossCard()}<p class="dim">There’s only you for now. Open the Shopfront to hire staff.</p>` : jobbing ? jobPage(jobbing) : `<h2>Crew</h2><div class="acts two">${btn('turn:day', 'Day crew', { go: !nights })}${btn('turn:night', 'Night shift', { go: nights })}</div><p class="dim">${shiftOf().length} of ${sim.places} places. ${nights ? sim.onShift ? 'At home until 17:00' : 'At work until 05:00' : sim.onShift ? 'At work until 17:00' : 'At home until 05:00'}. ${money(s.crew.reduce((a, m) => a + m.wage, 0))} in wages for both shifts in ${clock(SHIFT - s.time % SHIFT)}</p>${bossCard()}<div class="slots pair">${Object.entries(JOBS).filter(([, j]) => !nights || !j.day).map(([role, j]) => {
      const list = sim.crew(role, nights), low = Math.min(...list.map(m => m.mood)), no = sim.unready(role); return `<button data-act="job:${role}" class="${no ? 'off' : ''}"><b>${j.name}</b>${list.some(m => m.wage < sim.ask(m)) ? '<i class="todo"></i>' : ''}<br><small>${no || `${list.length} of ${j.max[s.stage]}${list.length ? `, <span class="${tone(low)}">${low < 30 ? 'about to quit' : low < 60 ? 'grumbling' : 'happy'}</span>` : free(role) ? ', <span class="cyan">hire</span>' : ''}`}</small></button>`;
    }).join('')}</div>`],
    fleet: ['Fleet', () => s.stage < 1 ? '<h2>Fleet</h2><p class="dim">You hire vehicles by the trip for now. Open the Shopfront to own them.</p>' : `<h2>Fleet</h2><p class="dim">Your vehicles live at their own dock, and you choose which. One dock always stays free for hired ones. You can hire for the others too while they’re empty, and so can the automation desk, see Auto.</p>` + s.fleet.map(f => {
      const c = CARRIERS[f.kind], m = s.crew.find(m => m.id === f.driver), spare = s.crew.filter(q => q.role === 'driver' && q.id !== f.driver), drives = sim.driverOf(f, f.bay) === 'you';
      return `<div class="card"><div class="row"><b>${c.own}</b><span class="${f.busy ? 'amber' : 'good'}">${f.busy ? `Back in ${mins(sim.backIn(f))}` : placeOf(f)}</span></div><p class="dim">${!c.driver ? 'Drives itself' : m ? `${esc(m.name)}, ${GRADES[grade(m)][0].toLowerCase()}` : f.busy || drives ? '<span class="amber">You drive it yourself</span>' : '<span class="bad">Needs a driver</span>'}. ${Math.round(f.km)} km done</p>${c.air ? care(f) : ''}${f.busy ? '' : `<div class="row">${c.driver ? spare.slice(0, 2).map(q => btn(`assign:${f.id}:${q.id}`, `Give to ${esc(q.name.split(' ')[0])}`)).join('') : ''}${btn('sell:' + f.id, `Sell for ${money(c.price / 2)}`)}</div>`}${docksFor(f).length ? `<div class="acts">${btn('move:' + f.id, `${sim.dockName(f.bay)}: change`)}</div>` : ''}</div>`;
    }).join('') + '<h3>For sale</h3>' + Object.entries(CARRIERS).map(([k, c]) => { const no = sim.cantBuy(k); return `<div class="card ${s.stage < c.stage ? 'off' : ''}"><div class="row"><b>${c.own}</b><b>${money(c.price)}</b></div><p class="dim">Holds ${c.cap}, up to ${SIZES[c.max].name.toLowerCase()} size. ${c.text}</p>${btn('buy:' + k, no || 'Buy', { off: !!no })}</div>`; }).join('') + (s.droid ? '' : partCard('droid'))],
    auto: ['Auto', () => '<h2>Automation</h2>' + automation()],
    build: ['Build', () => {
      if (slot >= 0) { const now = ROOMS[s.rooms[slot]]; return `<h2>${now ? `Replace the ${now.name.toLowerCase()}` : 'Build a unit'}</h2><div class="acts">${btn('board:build', 'Back')}</div>` + Object.entries(ROOMS).filter(([k]) => k !== s.rooms[slot] && k !== 'office').map(([k, r]) => { const have = sim.maxed(k); return `<div class="card ${have ? 'off' : ''}"><div class="row"><b>${r.name}</b><b>${money(r.cost)}</b></div><p class="dim">${r.text}</p>${btn(`room:${slot}:${k}`, have ? 'Already built' : now ? 'Replace with this' : 'Build here', { go: !have && s.cash >= r.cost, off: have || s.cash < r.cost })}</div>`; }).join(''); }
      const next = STAGES[s.stage + 1], no = sim.cantGrow();
      return `<h2>${sim.stage.name}</h2>` + (next ? `<div class="card"><div class="row"><b>${next.name}</b><b>${money(next.cost)}</b></div><p class="dim">${next.text} Time can run at ${next.speed}x.</p>${btn('grow', no || 'Build it', { go: !no, off: !!no })}</div>` : '<p class="dim">The tower, rival firms and selling the company come in the next update.</p>')
        + (s.stage ? `<h3>Building</h3><div class="slots">${['yard', 'pads', 'floors'].map(partTile).join('')}</div>${s.floors ? '<h3>Units</h3>' : ''}<div class="slots">${[...Array(sim.rooms).keys()].map(i => (s.floors - 1 - Math.floor(i / 6)) * 6 + i % 6).map(i => { const k = s.rooms[i]; return `<button data-act="fit:${i}" ${i === OFFICE ? 'disabled' : ''}>${k ? ROOMS[k].name : '<span class="dim">Empty</span>'}</button>`; }).join('')}</div>`
          + `<h3>Racks</h3><div class="slots">${RACKS.map((r, i) => { const no = sim.cantRack(i); return `<button data-act="shelf:${i}" class="${no === 'Built' ? 'on' : ''}" ${no ? 'disabled' : ''}>${r.name}<br><small>${no === 'Built' ? 'Built' : r.stage > s.stage ? STAGES[r.stage].name : money(r.cost)}</small></button>`; }).join('')}</div>` : '');
    }],
    gear: ['Gear', () => '<h2>Gear</h2>' + Object.entries(EQUIP).map(([k, e]) => s.equip[k] && s.stage ? partCard(k + 0) + partCard(k + 1) : `<div class="card"><div class="row"><b>${e.name}</b><b>${s.equip[k] ? '<span class="good">Owned</span>' : money(e.cost)}</b></div><p class="dim">${e.text}</p>${s.equip[k] ? '' : btn('equip:' + k, 'Buy', { go: s.cash >= e.cost, off: s.cash < e.cost })}</div>`).join('') + partCard('cart0') + (s.stage ? partCard('cart1') + partCard('belt') : '') + Object.entries(UPGRADES).map(([k, u]) => { const full = sim.up(k) >= u.max; return `<div class="card"><div class="row"><b>${u.name}</b><span>${sim.up(k)} of ${u.max}</span></div><p class="dim">${u.text}</p>${btn('up:' + k, full ? 'Finished' : `Upgrade, ${money(sim.upCost(k))}`, { off: full || s.cash < sim.upCost(k) })}</div>`; }).join('')],
    awards: ['Awards', () => `<h2>Awards</h2><p class="dim">${Object.keys(s.awards).length} of ${Object.keys(AWARDS).length} earned.</p>` + Object.entries(AWARDS).map(([k, a]) => `<div class="card ${s.awards[k] ? 'won' : 'off'}"><div class="row"><b>${a.name}</b><b class="${s.awards[k] ? 'good' : ''}">${s.awards[k] ? 'Earned' : money(a.cash)}</b></div><p class="dim">${a.text}</p></div>`).join('')],
  };

  const tone = mood => mood < 30 ? 'bad' : mood < 60 ? 'amber' : 'good', shiftOf = () => s.crew.filter(m => !!m.night === nights), free = role => !sim.crowded(nights) && !sim.cantTake(role, nights) && s.applicants.some(m => m.role === role && !!m.night === nights);
  /** One job: who does it, who'd like to, and what it pays. */
  function jobPage(role) {
    const j = JOBS[role], list = sim.crew(role, nights), pays = scale({ role, night: nights }), no = sim.crowded(nights) ? 'No places left' : sim.cantTake(role, nights), trait = m => `<span class="dim">${TRAITS[m.trait].name}: ${TRAITS[m.trait].text}</span>`;
    const wants = s.applicants.filter(m => m.role === role && !!m.night === nights).map(m => `<div class="card"><div class="row"><b>${esc(m.name)}</b>${rank(m)}</div><p>${trait(m)}</p>${btn('hire:' + m.id, `Hire, ${money(sim.ask(m))} a payday`, { go: true })}</div>`).join('');
    const apply = `<h3>Looking for work</h3>${no ? `<p class="dim">${no}.</p>` : wants || `<p class="dim">Nobody right now. Others come by at payday, in ${clock(SHIFT - s.time % SHIFT)}.</p>`}<p class="dim">Pays ${money(pays[0])} every 6 hours for a trainee, up to ${money(pays.at(-1))} for an expert.</p>${!no && list.length ? '<h3>Your people</h3>' : ''}`;
    return `<h2>${j.name}${nights ? ', night shift' : ''}</h2><p class="dim">${j.text}</p><div class="acts">${btn('job', 'All jobs')}</div>` + (no ? '' : apply) + list.map(m => {
      const short = m.wage < sim.ask(m), next = sim.nextPay(m), f = s.fleet.find(f => f.driver === m.id);
      return `<div class="card"><div class="row"><b>${esc(m.name)}</b>${rank(m)}</div><div class="bar ${tone(m.mood)}"><i style="width:${m.mood}%"></i></div><p>${m.mood < 30 ? '<span class="bad">About to quit</span>' : m.mood < 60 ? '<span class="amber">Grumbling</span>' : 'Happy'}, ${money(m.wage)} a payday${f ? `, drives the ${CARRIERS[f.kind].own.toLowerCase()}` : ''}. ${trait(m)}</p>
        <div class="row">${btn('raise:' + m.id, next ? `Raise to ${money(next)}` : 'Top pay', { go: short, off: !next })}${btn('shift:' + m.id, 'Change job')}${btn('fire:' + m.id, 'Let go')}</div></div>`; }).join('')
      + (no ? apply : '');
  }
  /** Something that's bought one at a time, as a card and as a small button. */
  const partCard = k => { const p = PARTS[k], n = s[k], no = sim.cantPart(k), max = p.cost.length; return `<div class="card ${no === 'Built' ? 'won' : ''}"><div class="row"><b>${p.name}</b><span>${no === 'Built' ? '<span class="good">Owned</span>' : max > 1 ? `${n} of ${max}` : ''}</span></div><p class="dim">${p.text}</p>${no === 'Built' ? '' : btn('part:' + k, no || `Buy, ${money(p.cost[n])}`, { go: !no, off: !!no })}</div>`; };
  const partTile = k => { const p = PARTS[k], n = s[k], no = sim.cantPart(k), max = p.cost.length; return `<button data-act="part:${k}" class="${no === 'Built' ? 'on' : ''}" ${no ? 'disabled' : ''}>${p.name}<br><small>${n} of ${max}${no === 'Built' ? '' : `, ${p.stage[n] > s.stage ? STAGES[p.stage[n]].name : money(p.cost[n])}`}</small></button>`; };
  /** How worn a drone is and what's being done about it. */
  const care = f => { const well = Math.round(100 - f.wear), no = !sim.room('workshop') ? 'Needs a workshop' : null; return `<div class="bar ${well < 25 ? 'bad' : well < 50 ? 'amber' : 'good'}"><i style="width:${well}%"></i></div><p>Condition ${well}%${f.fix ? ', <span class="cyan">being serviced</span>' : f.wear >= 100 ? `, <span class="bad">stopped${no ? '. Needs a workshop' : ''}</span>` : f.due ? ', service booked' : ''}</p>${f.wear < 5 || f.fix || f.due || f.wear >= TIRED && !no ? '' : `<div class="acts">${btn('tend:' + f.id, 'Service it now', { off: !!no, why: no || '' })}</div>`}`; };

  /** Crew, fleet, building, gear and awards are pages of one screen. A dot marks a page with something worth doing. */
  const COMPANY = { crew: () => s.crew.some(m => m.wage < sim.ask(m) * .97),  fleet: () => s.fleet.some(f => !f.busy && (CARRIERS[f.kind].driver && !sim.driverOf(f, f.bay) || f.wear >= 100 && !sim.room('workshop'))), auto: () => hasDesk() && sim.onShift && !sim.running, build: () => !sim.cantGrow(), gear: () => Object.keys(EQUIP).some(k => !s.equip[k] && s.cash >= EQUIP[k].cost), awards: () => false };
  let page = s.stage ? 'crew' : 'gear';
  const strip = () => `<div class="tabs">${Object.keys(COMPANY).map(k => `<button data-act="board:${k}" class="${k === tab ? 'on' : ''}" aria-pressed="${k === tab}">${TABS[k][0]}${COMPANY[k]() ? '<i class="todo"></i>' : ''}</button>`).join('')}</div>`;
  const deck = () => { const n = s.offers.filter(o => !sim.blocked(o)).length, key = a => `<kbd class="onpad">${a}</kbd>`; return `<button data-act="speed" aria-label="Speed ${sys.speed}x">Speed <b>${sys.speed}x</b>${waits().length ? '' : key('Select')}</button><button data-act="board:jobs" class="jobs">Contracts${n ? ` <b>${n}</b>` : ''}${key('Y')}</button><button data-act="board:map">Map${s.trips.length ? ` <b>${s.trips.length}</b>` : ''}${key('R2')}</button><button data-act="board:company">Company${Object.values(COMPANY).some(f => f()) ? '<i class="todo"></i>' : ''}${key('X')}</button>`; };

  /** Which floor you're looking at, top to bottom. */
  const floorName = f => f === floorsOf(sim) ? 'Roof' : f >= UNITS ? 'Units ' + (f - UNITS + 1) : ['Garage', 'Racks'][f];
  const topFloor = () => floorsOf(sim) - (s.pads ? 0 : 1), onFloor = () => Math.min(stage.view, topFloor());
  const floors = () => { const top = topFloor(), at = onFloor(); if (floorsOf(sim) < 2) return ''; const go = (f, way, path, k) => `<button data-act="floor:${f}" aria-label="${way}${f < 0 || f > top ? '' : `, ${floorName(f)}`}" ${f < 0 || f > top ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="${path}"/></svg><kbd class="onpad">${k}</kbd></button>`; return `${go(at + 1, 'Up', 'M5 15l7-7 7 7', 'L1')}<span aria-live="polite">${floorName(at)}</span>${go(at - 1, 'Down', 'M5 9l7 7 7-7', 'R1')}`; };

  // ------------------------------------------------------------ what's selected
  const split = id => { const [t, n] = (id || '').split(':'); return { t, n: t === 'board' ? n : +n }; };
  const box = () => { const q = split(sel); return q.t === 'box' && sim.find(q.n); }, popup = () => !!tab || open;
  const mins = secs => { const m = Math.round(secs * MIN); return m < 95 ? `${m} min` : `${(m / 60).toFixed(1)} h`; }, dots = list => list.map(p => `<i class="dot" style="--c:${D[p.d].color}" title="${D[p.d].name}"></i>`).join('');
  const loose = () => sim.at('floor').filter(p => !p.job && stage.boxes.get(p.id)?.landed);
  const price = w => `${money(w.price)}${w.price < w.full ? ' <span class="amber">overdue</span>' : ''}`;
  const one = p => ({ ...sim.worth(p), full: p.pay });
  const sum = c => s.packages.filter(p => p.contract === c.id).map(one).reduce((a, w) => ({ price: a.price + w.price, tip: a.tip + w.tip, full: a.full + w.full, fresh: w.fresh }), { price: 0, tip: 0, full: 0, fresh: 0 });
  function underWay() {
    return s.trips.length ? '<h2 class="gap">On the road</h2>' + s.trips.map(t => `<div class="row line"><span>${t.owned ? CARRIERS[t.kind].own : CARRIERS[t.kind].name}</span><b>${clock(t.secs - t.t)}</b></div>`).join('') : '';
  }
  /** Why a box won't be on time, or wasn't. some: how many of the contract, if it isn't all of them. */
  const riskOf = (p, some = '') => `${s.time > p.due ? 'Late' : 'Will be late'}${some}: ${p.risk.replace(/^./, c => c.toLowerCase())}`;
  const risky = own => { const all = s.packages.filter(p => own(p.contract)), l = all.filter(p => p.risk); return l.length ? `<p>${riskOf(l[0], l.length < all.length ? ` (${l.length} of ${all.length})` : '')}</p>` : ''; };
  /** Everything you've promised, soonest first. The edge is green while early, amber once overdue. A van means boxes are out for delivery, with how many if it isn't all of them. */
  function jobList() {
    const jobs = s.contracts.filter(c => !c.term).sort((a, b) => a.due - b.due), room = n => Math.max(0, n - s.terms.length), max = room(long ? 10 : 5), more = jobs.length - max;
    const out = (own, all) => { const n = s.packages.filter(p => p.where === 'trip' && own(p.contract)).length; return n ? `<i role="img" aria-label="${n} out for delivery"><svg viewBox="0 0 24 24"><path d="M2 6h12v10H2zM14 10h4l4 3v3h-8zM6 19h.01M18 19h.01"/></svg>${n < all ? n : ''}</i>` : ''; }, trace = Math.round(s.trace);
    return (trace > 1 ? `<div class="trace"><b>Police trace</b><span>${trace}%</span></div>` : '') + (s.alarm ? `<div class="trace"><b>Management is not happy</b><span>${sim.overdue.length} late</span></div><p>${s.alarm.told ? 'Busy at the automation desk getting them delivered. Staff treat them as urgent' : 'On the way to the automation desk to get them delivered'}. No contracts signed until then</p>` : '') + (sim.unmanned ? `<div class="trace"><b>Automation stopped</b></div><p>Set up at ${n_(sim.unmanned, 'dock')}, but there’s no operator on the ${sim.onShift ? 'day' : 'night'} shift</p>` : '') + s.terms.map(t => `<div class="${t.got >= t.perDay ? 'done' : 'term'}"><b>${esc(t.client)}</b>${out(id => s.contracts.some(c => c.id === id && c.term === t.id))}<span>${Math.min(t.got, t.perDay)}/${t.perDay} today</span></div>${risky(id => s.contracts.some(c => c.id === id && c.term === t.id))}`).join('') + jobs.slice(0, max).map(c => { const w = sum(c); return `<div class="${s.time > c.due ? 'over' : w.fresh ? 'early' : ''}"><b>${esc(c.client)}</b><em>${c.left}</em>${out(id => id === c.id, c.left)}<span class="${c.rush && s.time < c.due ? 'hot' : ''}">${left(c.due)}</span></div>${risky(id => id === c.id)}`; }).join('') + (long && more > 0 ? `<div><span>and ${more} more</span></div>` : '') + (jobs.length > room(5) ? `<button data-act="long" aria-expanded="${long}">${long ? 'Hide' : `Show ${more} more`}</button>` : '');
  }
  /** Vehicles a contract's boxes could go on: those at the docks, and what can be hired for an empty one. */
  const ways = id => [...[...s.docks.keys()].filter(n => sim.slot(n) && !sim.unfit(n)).map(n => ({ n, kind: sim.slot(n).kind })), ...sim.options().filter(o => !sim.cantCall(o.kind))].map(w => ({ ...w, list: sim.picks(id, w.kind, w.n) })).filter(w => w.list.length);
  const vehicle = n => { const v = sim.slot(n) || s.docks[n]; return `${v ? short({ kind: v.kind, owned: v.owned || v.ahead }) + ', ' : ''}${sim.dockName(n).toLowerCase()}`; };
  /** Every contract you've signed, soonest due first: where its boxes are, which vehicles they're for, and a button to load them. */
  function current() {
    const tally = (list, name) => { const by = {}; for (const p of list) by[name(p)] = (by[name(p)] || 0) + 1; return Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', '); };
    return [...s.contracts].sort((a, b) => a.due - b.due).map(c => {
      const list = s.packages.filter(p => p.contract === c.id), w = sum(c), here = list.filter(p => p.where !== 'trip' && p.where !== 'dock'), free = here.some(p => p.dock === undefined), can = ways(c.id).length;
      return `<div class="card ${s.time > c.due ? 'hot' : ''}"><div class="row"><b>${esc(c.client)}</b><b class="good">${price(w)}</b></div><p>${svc(c)}${c.shady ? ' <span class="svc bad">Illegal</span>' : ''}${c.term ? ' <span class="dim">Fixed term</span>' : ''} ${left(c.due)}</p><div class="sizes">${list.map(pk).join('')}</div><p class="dim">${tally(list, p => p.where === 'trip' ? 'out for delivery' : whereIs(p))}</p>${here.some(p => p.dock !== undefined) ? `<p>To load: ${tally(here.filter(p => p.dock !== undefined), p => `on the ${vehicle(p.dock)}`)}</p>` : ''}${risky(id => id === c.id)}${btn('load:' + c.id, free || !here.length ? 'Load onto a vehicle' : 'Move to another vehicle', { go: free && can, off: !can, why: can ? '' : here.length ? 'No room on the vehicles here, and none to hire' : 'All aboard or out for delivery' })}</div>`;
    }).join('') || '<p class="dim">Nothing signed at the moment. See what’s on offer.</p>';
  }
  /** Choose what takes a contract's boxes. */
  function load(id) {
    const c = s.contracts.find(c => c.id === id), list = c ? ways(id) : []; if (!list.length) return sound('bad'); const all = s.packages.filter(p => p.contract === id && p.where !== 'trip' && p.where !== 'dock').length;
    ask(`Load ${esc(c.client)} onto`, 'Only this contract’s boxes are added. The vehicle leaves when you or the automation desk send it.', [...list.map(w => {
      const k = w.list.length, moved = w.list.filter(p => p.dock !== undefined).length, q = w.n === undefined && sim.fare(w.kind, sim.tour(w.list)), what = `${k < all ? `${k} of ${all}` : k > 1 ? `all ${k}` : 'the box'}${moved ? `, ${moved} from another vehicle` : ''}`;
      return [q ? `Hire: ${CARRIERS[w.kind].name}<br><small>${money(q.cost)}, takes ${what}, ${mins(q.secs)}${q.extra < 0 ? `, late, -${money(-q.extra)}` : ''}</small>` : `${vehicle(w.n).replace(/^./, x => x.toUpperCase())}<br><small>takes ${what}</small>`, () => {
        const n = w.n ?? sim.call(w.kind, null), got = n < 0 || !sim.slot(n) ? 0 : sim.picks(id, sim.slot(n).kind, n).filter(p => sim.add(n, p)).length; sound(got ? 'pick' : 'bad');
        if (got) { toast(`${n_(got, 'box', 'boxes')} for the ${vehicle(n)}`, 'good'); idleHands(); } else toast('That vehicle can’t take them any more', 'amber');
      }];
    }), ['Not now', () => {}]], list.length);
  }
  /** Time to a deadline, in the game's hours. */
  const left = due => { const m = (due - s.time) * MIN; return m < 0 ? 'Late' : m < 95 ? `${Math.max(5, Math.round(m / 5) * 5)} min` : m < 2160 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`; };
  const svc = o => `<span class="svc ${o.svc}">${SERVICES[o.svc].name}</span>${o.cold ? ' <span class="svc cold">Cold</span>' : ''}`, tip = o => o.pay * sim.rate() * (o.cold ? .8 : SERVICES[o.svc].tip) * sim.tipRate();
  /** What's in the racks, by zone, each with a dock it could leave from. */
  function storage(cold) {
    const list = sim.stock(cold), room = CELLS.filter(c => s.racks[c.bay] && (cold === undefined || !!RACKS[c.bay].cold === cold)).length, used = list.reduce((a, g) => a + g.list.length, 0), n = bays().find(i => !s.docks[i] && !sim.home(i));
    return `<div class="row"><span>${used} of ${room} places used</span></div><div class="bar good"><i style="width:${room ? used / room * 100 : 0}%"></i></div>` + (list.length ? `<div class="acts">${list.map(g => { const free = g.list.filter(p => p.dock === undefined).length; return `<button class="btn row" data-act="ship:${n}:${g.d}" ${n === undefined || !free ? 'disabled' : ''}><span>${dots([g.list[0]])} ${D[g.d].name}<br><small>${n_(g.list.length, 'box', 'boxes')}, ${left(g.due)}</small></span><span>${!free ? 'All on a list' : n === undefined ? 'No free dock' : 'Ship'}</span></button>`; }).join('')}</div>` : '<p class="dim">Sorted boxes wait here, each zone together, until a vehicle is ordered to take them.</p>');
  }
  const short = v => kinds(v).replace(/^Your /, '').toLowerCase();
  const kinds = v => (v.owned ? CARRIERS[v.kind].own : CARRIERS[v.kind].name.replace(' courier', ''));
  /** Vehicles that loaded what they could and are waiting for a word from you. */
  const waits = () => s.docks.map((v, n) => ({ v, n, why: sim.waiting(n) })).filter(w => w.why && !sim.handled(w.n, w.why));
  const waitList = () => waits().map(({ v, n, why }, i) => `<button data-act="send:${n}"><span><b>${kinds(v)}, ${sim.dockName(n).toLowerCase()}</b>${why === 'full' ? 'Full' : `${why === 'rush' ? 'Priority boxes aboard' : 'All loaded'}, ${volume(sim.at('dock', n))} of ${CARRIERS[v.kind].cap} full`}</span><em>${sim.dawn(n) ? 'Send at 6am' : 'Send now'}</em>${i ? '' : '<kbd class="onpad">Select</kbd><kbd class="onkeys">X</kbd>'}</button>`).join('');
  const hhmm = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, time = () => hhmm(Math.floor(sim.hour * 6) * 10), due = secs => hhmm(Math.round((sim.hour * 60 + secs * MIN) / 5) * 5); // due: the time of day it will be then
  /** Where A goes when nothing is selected: the next useful thing to do. */
  function nextUp() {
    const ready = s.docks.findIndex((v, n) => v && !sim.cantSend(n) && !sim.rest(n).length), idle = s.packages.some(p => p.dock === undefined && p.where !== 'dock' && p.where !== 'trip'), free = s.docks.findIndex((v, n) => v ? v.state === 'ready' && !v.order && !sim.at('dock', n).length : sim.has(n) && !sim.home(n) && !sim.pad(n));
    return ready >= 0 ? 'dock:' + ready : idle && free >= 0 ? 'dock:' + free : 'board:jobs';
  }
  function hintText() {
    if (stage.incoming) return 'Delivery coming in. Mind your feet.';
    const v = s.docks.find(Boolean), here = s.packages.some(p => p.where !== 'trip');
    if (!here && !s.contracts.length) return 'Open Contracts and accept a job.';
    if (s.delivered >= 6 || !here) return '';
    return !v ? 'Open the dock, choose what to send and hire a vehicle.' : v.state !== 'ready' ? 'Courier on the way.' : !v.order ? 'Open the dock and choose what to load.' : s.docks.some((v, n) => sim.waiting(n)) ? 'Loaded. Send it off.' : '';
  }
  /** One line saying what the cursor is on. */
  function caption() {
    const { t, n } = split(sel), p = box(), v = t === 'dock' && s.docks[n];
    if (t === 'box' && p) return `<b>${SIZES[p.size].name}</b> ${dots([p])} ${D[p.d].name}, ${price(one(p))}, ${left(p.due)}`;
    if (t === 'lift') return `<b>${n ? 'Lift down' : 'Lift up'}</b> ${n_(sim.at(n ? 'down' : 'up').length, 'box', 'boxes')}`;
    if (t === 'rack') return `<b>${RACKS[n].name}</b> ${s.racks[n] ? `${sim.at('store').filter(p => CELLS[p.n].bay === n).length} of ${RACKS[n].n * RACKS[n].h} full` : `not built, ${money(RACKS[n].cost)}`}`;
    if (t === 'dock') return v ? `<b>${CARRIERS[v.kind].name}</b> ${v.state === 'ready' ? `${volume(sim.at('dock', n))} of ${CARRIERS[v.kind].cap} full` : 'arriving'}` : !sim.has(n) ? `<b>${sim.dockName(n)}</b> not built, ${money(PARTS.yard.cost[n])}` : `<b>${sim.dockName(n)}</b> ${sim.home(n)?.busy ? `back in ${mins(sim.backIn(sim.home(n)))}` : 'empty'}`;
    if (t === 'bay') return `<b>${s.rooms[n] ? ROOMS[s.rooms[n]].name : 'Empty unit'}</b>`;
    if (t === 'board') return `<b>${n === 'jobs' ? 'Contracts' : 'Company'}</b>`;
    return '';
  }
  const automation = () => !hasDesk() ? `<p class="dim">Build an automation desk in one of your units. Then each dock can have a standing order, hire for it and send by itself.</p>${s.stage ? `<div class="acts">${btn('board:build', 'Choose a unit', { go: true })}</div>` : ''}`
      : `<p>${deskState()}</p>${sim.crew('operator').length ? '' : `<p class="dim">Hire an operator to keep it running without you.</p><div class="acts">${btn('job:operator', 'Find an operator')}</div>`}` + `<div class="acts">${s.docks.map((v, n) => !sim.has(n) ? '' : `<button class="btn row" data-act="dock:${n}"><span>${sim.dockName(n)}${sim.home(n) ? `, ${CARRIERS[sim.home(n).kind].own.toLowerCase()}` : ''}<br><small>${ruleText(n)}</small></span><span>Open</span></button>`).join('')}</div>`;
  /** What each unit shows when you open it: how it's doing and what you can do there. Building is in the Build page. */
  const UNIT = {
    office: () => `<p class="dim">${s.upstairs ? 'You’re at your desk: contracts pay 5% more, offers come faster and the floor works quicker.' : sim.staffed ? 'You go up when nothing needs you elsewhere.' : 'Hire a sorter, a warehouse worker and a loader, and you can work up here.'}</p>${bossCard()}${stat('Contracts pay', `+${Math.round(sim.rate() * 100 - 100)}%`)}${stat('Contracts on offer', `${s.offers.length} of ${sim.board}`)}<div class="acts">${btn('set:sign', s.set.sign ? 'Manager: signs contracts' : 'Manager: leaves contracts to you')}${s.set.sign ? btn('set:shady', s.set.shady ? 'Illegal contracts: signs those too' : 'Illegal contracts: turns them down') : ''}</div>${s.set.sign && s.set.shady ? '<p class="amber">They pay double, but every box raises the police trace.</p>' : ''}${s.set.sign && sim.behind ? '<p class="amber">Nothing new is signed until the late boxes are delivered.</p>' : ''}<h3>Desks</h3>${s.crew.filter(m => ['sales', 'manager'].includes(m.role)).map(m => `<div class="row line"><span>${esc(m.name)}${m.night ? ', nights' : ''}</span>${rank(m)}</div>`).join('') || '<p class="dim">Sales reps and managers work here too.</p>'}`,
    dispatch: n => automation() + `<h3>Speed</h3>${stat('Server room next door', sim.beside(n).some(i => s.rooms[i] === 'server') ? 'Yes, twice as quick' : 'No')}`,
    server: () => `<p class="dim">${ROOMS.server.text}</p>${stat('Trips on the road', s.trips.length)}${stat('Boxes on the road', sim.at('trip').length)}`,
    lounge: () => { const fair = s.crew.reduce((a, m) => a + sim.ask(m), 0), full = s.crew.reduce((a, m) => a + scale(m)[grade(m)], 0); return `<p class="dim">${ROOMS.lounge.text}</p>${stat('Staff', `${s.crew.length} of ${sim.places * 2}`)}${s.crew.length ? stat('Average mood', `${Math.round(s.crew.reduce((a, m) => a + m.mood, 0) / s.crew.length)}%`) + stat('Fair pay for everyone', `${money(fair)} a shift`) + stat('Without the lounge', `${money(full)} a shift`) : ''}<div class="acts">${btn('board:crew', 'See the crew', { go: true })}</div>`; },
    workshop: () => `<p class="dim">${ROOMS.workshop.text}</p>${s.fleet.map(f => stat(`${CARRIERS[f.kind].own}, ${f.busy ? `back in ${mins(sim.backIn(f))}` : placeOf(f).toLowerCase()}`, !CARRIERS[f.kind].air ? `${Math.round(f.km)} km` : f.fix ? 'In service' : `${Math.round(100 - f.wear)}%`)).join('') || '<p>You don’t own any vehicles yet.</p>'}<p>${sim.crew('mechanic').length ? `${esc(sim.crew('mechanic')[0].name)} services drones when they need it.` : 'Without a mechanic you service the drones yourself.'}</p><div class="acts">${btn('board:fleet', s.fleet.length ? 'Manage vehicles' : 'Buy a vehicle', { go: true })}</div>`,
  };
  // ------------------------------------------------------------ orders for vehicles
  const WHAT = { rush: ['Priority', 'rush, late and nearly due boxes'], same: ['Same day', 'everything due today'], all: ['All', 'most urgent first'] }, TOPS = o => o.what === 'all' ? [null, 'any'] : [null, 'zone', 'any'], TOP = { zone: 'same zones', any: 'any zone', full: 'any box' };
  let shipping = false; // a dock's menu is opened to ship one zone, whatever its standing order says
  const auto = n => hasDesk() && sim.rule(n).on, draft = {}, bays = () => [...s.docks.keys()].filter(n => sim.has(n) && !sim.pad(n));
  /** The order being shown for a dock: the one its vehicle has, else what you've put together so far, else its standing order, else a suggestion. */
  const orderOf = n => sim.slot(n)?.order || draft[n] || (auto(n) ? sim.rule(n) : sim.suggest(n));
  const n_ = (k, one, many = one + 's') => `${k} ${k === 1 ? one : many}`;
  /** Buttons for what, which zones and what to do with spare room. key goes in front of each action: which dock. */
  function chooser(key, o, count) {
    const tops = TOPS(o);
    return `<div class="plan three">${Object.entries(WHAT).map(([k, [name, text]]) => `<button class="btn ${o.what === k ? 'on' : ''}" aria-pressed="${o.what === k}" data-act="what:${key}:${k}">${name}<br><small>${count ? n_(count({ ...o, what: k, top: null }).length, 'box', 'boxes') : text}</small></button>`).join('')}</div><div class="plan">${sim.zones.map(d => `<button class="btn ${o.zones.includes(d) ? 'on' : ''}" aria-pressed="${o.zones.includes(d)}" data-act="zone:${key}:${d}"><i class="dot" style="--c:${D[d].color}"></i>${D[d].name}${count ? ` <small>${count({ ...o, zones: [d], top: null }).length}</small>` : ''}</button>`).join('')}<button class="btn top" data-act="top:${key}">Spare room: ${(o.top === 'full' || tops.includes(o.top)) && TOP[o.top] || 'leave empty'}</button><button class="btn fill ${o.top === 'full' ? 'on' : ''}" aria-pressed="${o.top === 'full'}" data-act="fill:${key}">Load until full<br><small>These first, then any box that comes in</small></button></div>`;
  }
  /** The next order after one of its buttons is pressed, or null when that can't be. */
  function changed(o, k, v) {
    if (k === 'zone') { const zones = o.zones.includes(v) ? o.zones.filter(d => d !== v) : [...o.zones, v]; return zones.length ? { ...o, zones } : null; }
    if (k === 'fill') return { ...o, top: o.top === 'full' ? null : 'full' };
    const next = k === 'what' ? { ...o, what: v } : { ...o, top: TOPS(o)[(TOPS(o).indexOf(o.top) + 1) % TOPS(o).length] }; if (next.top !== 'full' && !TOPS(next).includes(next.top)) next.top = null; return next;
  }
  /** Where a box is on its way to a vehicle. */
  const whereIs = p => p.where === 'dock' ? p.off ? 'coming off' : 'aboard' : p.job?.to === 'dock' ? 'being loaded' : p.where === 'floor' ? 'on the floor' : p.where === 'bay' ? TODAY.includes(p.n) ? 'in the same-day area' : 'on the floor bay' : p.where === 'store' ? p.job ? 'being picked' : 'in the racks' : 'in the lift';
  const boxRow = (p, act, word, no) => `<button class="btn row" data-act="${act}:${p.id}" ${no ? 'disabled' : ''}><span>${dots([p])} ${SIZES[p.size].name}, ${D[p.d].name}<br><small>${svcName(p)}, ${left(p.due)}, ${whereIs(p)}${p.risk ? `<br><span class="bad">${riskOf(p)}</span>` : ''}</small></span><span>${no ? `<small>${no}</small>` : word}</span></button>`;
  const late = p => p.svc !== 'rush' && sim.hurried(p), svcName = p => late(p) ? 'Priority' : SERVICES[p.svc].short;
  /** The page for changing single boxes on a vehicle's list. */
  function boxPage(n) {
    const v = sim.slot(n), on = sim.tour(sim.meant(n)), rest = s.packages.filter(p => p.where !== 'trip' && !on.includes(p) && !(p.where === 'dock' && p.n !== n)).sort((a, b) => a.due - b.due), may = rest.filter(p => !sim.cantAdd(n, p));
    return `<h2>${kinds(v)}</h2><p>${volume(on)} of ${CARRIERS[v.kind].cap} spoken for</p><div class="acts">${btn('boxes:' + n, 'Back')}</div><h3>On the list</h3><div class="acts">${on.map(p => boxRow(p, 'less:' + n, 'Take off', sim.cantRemove(n, p))).join('') || '<p class="dim">Nothing yet.</p>'}</div><h3>Can be added</h3><div class="acts">${may.slice(0, 20).map(p => boxRow(p, 'add:' + n, p.dock === undefined ? 'Add' : 'Move here')).join('') || `<p class="dim">${rest.length ? 'Nothing else fits.' : 'No other boxes here.'}</p>`}${may.length > 20 ? `<p class="dim">and ${may.length - 20} more, later ones</p>` : ''}</div>`;
  }
  function dockMenu(n) {
    const v = s.docks[n], mine = sim.home(n), o = orderOf(n), count = q => sim.pool(q, n);
    if (!sim.has(n)) { const no = sim.cantPart('yard'); return `<h2>${sim.dockName(n)}</h2><p class="dim">${PARTS.yard.text}</p><div class="acts">${btn('part:yard', `Build it, ${money(PARTS.yard.cost[n])}`, { go: !no, off: !!no, why: no || '' })}</div>`; }
    if (sim.pad(n) && !mine && !v) { const no = sim.cantBuy('drone'); return `<h2>${sim.dockName(n)}</h2><p class="dim">Drones can’t be hired. Buy one and it lives here. They wear out with use and need a workshop to be serviced.</p><div class="acts">${btn('buy:drone', `Buy a drone, ${money(CARRIERS.drone.price)}`, { go: !no, off: !!no, why: no || '' })}</div>`; }
    if (picking && sim.slot(n)) return boxPage(n);
    if (!v) {
      const all = sim.pool(o, n), best = all.length && sim.advise(o, n), plan = mine && sim.slot(n);
      const status = !mine ? '' : `<p>Your ${short({ owned: true, kind: mine.kind })} is ${mine.busy ? `out, back in <b>${mins(sim.backIn(mine))}</b>` : 'on its way in'}. ${plan ? `<b>${n_(sim.meant(n).length, 'box', 'boxes')}</b> will be ready for it.` : 'Get its next load ready, or hire another vehicle now.'}</p>`;
      const next = !mine ? '' : `<div class="acts">${plan ? btn('boxes:' + n, 'Change single boxes') + btn('give:' + n + ':off', 'Cancel this order') : btn('give:' + n, 'Get this ready', { go: true })}</div>`;
      return `<h2>${sim.dockName(n)}</h2>${status}${chooser(n, o, count)}${next}<p class="plan-label">${all.length ? `${mine ? 'Or hire a vehicle' : 'Vehicle'} for ${n_(all.length, 'box', 'boxes')}` : 'Nothing like that is waiting'}</p><div class="quote">${sim.options().filter(q => sim.berths(q.kind).includes(n)).map(({ kind }) => {
        const c = CARRIERS[kind], no = sim.cantCall(kind), q = sim.quote(kind, o, n);
        return `<button data-act="call:${kind}:${n}" class="${best && best.kind === kind ? 'best' : ''}" ${no ? 'disabled' : ''}><b>${c.name}</b>${no ? `<span class="bad">${no}</span>` : q.load.length ? `${money(q.cost)}, takes ${q.left ? `${q.load.length} of ${q.load.length + q.left}` : q.load.length > 1 ? `all ${q.load.length}` : 'it'}<br><span class="dim">${q.vol} of ${c.cap} full, ${mins(q.secs)}</span><br><span class="${q.extra > 0 ? 'good' : q.extra < 0 ? 'amber' : 'dim'}">${q.extra > 0 ? 'early' : q.extra < 0 ? `late, -${money(-q.extra)}` : 'on time'}</span>` : all.length ? '<span class="bad">Too small for these</span>' : `<span class="dim">Holds ${c.cap}, from ${money(c.fee)}</span>`}</button>`;
      }).join('')}</div>${dockAuto(n)}`;
    }
    const c = CARRIERS[v.kind], aboard = sim.at('dock', n), used = volume(aboard), list = sim.tour(sim.meant(n)), rest = sim.rest(n), no = sim.cantSend(n), r = list.length && sim.route(v.kind, list, v), drv = v.driver === 'you' ? 'You drive' : s.crew.find(m => m.id === v.driver)?.name;
    return `<h2>${v.owned ? c.own : c.name}</h2><div class="row"><span>${drv ? esc(drv) : sim.dockName(n)}</span><b>${used} of ${c.cap} full${rest.length ? `, ${rest.length} to move` : ''}</b></div><div class="bar good"><i style="width:${used / c.cap * 100}%"></i></div>
      ${r ? `<p>${dots(list)} ${r.km.toFixed(1)} km, ${mins(r.secs)}, costs <b>${money(r.cost)}</b></p>` : `<p class="dim">${v.state === 'ready' ? v.order ? 'Nothing here for this order.' : c.text : 'On its way.'}</p>`}
      ${sim.waiter(n) ? `<p class="amber">Your ${CARRIERS[mine.kind].own.toLowerCase()} is waiting outside for this dock.</p>` : ''}<div class="acts two">${sim.dawn(n) ? btn('send:' + n, v.go ? 'Leaves at 6am' : 'Send at 6am', { go: !v.go, why: v.go ? 'Press to cancel' : 'When the delivery window opens' }) : btn('send:' + n, 'Send now', { go: !no, off: !!no, why: v.state === 'ready' && no ? no : !no && rest.length ? `${rest.length} still to come` : '' })}${btn('boxes:' + n, 'Change single boxes')}</div>
      ${chooser(n, o, count)}<div class="acts">${v.order ? btn(`give:${n}:off`, 'Stop loading') : btn('give:' + n, 'Keep loading these', { go: !list.length })}${aboard.length || v.owned || sim.s.packages.some(p => p.job?.to === 'dock' && p.job.n === n) ? '' : btn('dismiss:' + n, 'Send away empty')}</div>${mine && c.air ? care(mine) : ''}${dockAuto(n)}`;
  }
  const ruleText = n => { const r = sim.rule(n); return !r.on ? 'Off' : `${WHAT[r.what][0]}, ${r.zones.length === sim.zones.length ? 'all zones' : r.zones.map(d => D[d].name).join(', ')}${r.top === 'full' ? ', until full' : ''}${sim.pad(n) || sim.home(n) && !r.call ? '' : `. Hires ${CALLS(r.call)}${sim.home(n) && r.call !== 'spare' ? ' while yours is out' : ''}`}`; };
  function menuFor() {
    const { t, n } = split(sel);
    if (t === 'bay') { const k = s.rooms[n]; return k ? `<h2>${ROOMS[k].name}</h2>${UNIT[k](n)}` : `<h2>Empty unit</h2><p class="dim">Nothing here yet.</p><div class="acts">${btn('fit:' + n, 'Open the build menu', { go: true })}</div>`; }
    if (t === 'box') {
      const p = box(), slots = [...s.docks.keys()].filter(i => sim.slot(i)), can = slots.filter(i => !sim.cantAdd(i, p)), up = sim.cant(p, 'up', 0), free = bays().find(i => !s.docks[i] && !sim.home(i));
      return `<h2>${SIZES[p.size].name}</h2><p>${dots([p])} ${D[p.d].name}, <b>${price(one(p))}</b></p><p>${svc(p)}${late(p) ? ' <span class="svc rush">Priority</span>' : ''} ${left(p.due)}</p>${p.risk ? `<p class="bad">${riskOf(p)}.</p>` : ''}${p.dock === undefined ? '' : `<p>Going on the ${short(sim.slot(p.dock) || s.docks[p.dock])}, ${sim.dockName(p.dock).toLowerCase()}.</p>`}<div class="acts">${slots.map(i => { const no = sim.cantAdd(i, p); return p.dock === i ? btn(`less:${i}:${p.id}`, 'Take it off the list') : btn(`add:${i}:${p.id}`, `Load on the ${short(sim.slot(i))}, ${sim.dockName(i).toLowerCase()}`, { off: !!no, go: i === can[0] && p.dock === undefined, why: no || '' }); }).join('')}${!sim.stage.store ? '' : btn('to:up:0', 'Take it to the racks', { off: !!up, why: up || '', go: !can.length })}${free === undefined ? '' : btn(`ship:${free}:${p.d}`, 'Hire a vehicle for it', { go: !can.length && !sim.stage.store })}</div>`;
    }
    if (t === 'dock') return dockMenu(n);
    if (t === 'rack') { const r = RACKS[n], no = sim.cantRack(n); return s.racks[n] ? `<h2>${r.cold ? r.name : 'Racks'}</h2>${storage(!!r.cold)}` : `<h2>${r.name}</h2><p class="dim">Holds ${r.n * r.h} ${r.cold ? 'chilled boxes. Cold boxes keep their tips in here' : 'boxes'}.</p><div class="acts">${btn('shelf:' + n, `Build, ${money(r.cost)}`, { go: !no, off: !!no, why: no || '' })}</div>`; }
    const way = n ? 'down' : 'up', on = sim.at(way), l = s.lifts[way];
    return `<h2>${n ? 'Lift down' : 'Lift up'}</h2><p>${on.length ? `${dots(on)} ${n_(on.length, 'box', 'boxes')} ${n ? 'going to the docks' : 'going to the racks'}` : `<span class="dim">${n ? 'Brings down what a vehicle has been ordered to take.' : 'Takes sorted boxes up to the racks.'}</span>`}</p>${s.belt < PARTS.belt.cost.length ? partCard('belt') : ''}<h3>In the racks</h3>${storage()}`;
  }

  // ------------------------------------------------------------ actions
  /** Straight on to the next box, one for the same zone if there is one. */
  function onward(p) { const next = loose().filter(q => q.dock === undefined), q = next.find(q => q.d === p.d) || next[0]; sel = q ? 'box:' + q.id : null; open = !!q; $('panel').scrollTop = 0; refresh(); column = items.find(i => i.id === sel)?.c.x ?? column; if (q) first(); }
  /** Say so when an order was given and there's nobody to carry it out. */
  function idleHands() { if (sim.crew('loader').length || sim.crew('sorter').length) return; if (sim.away) toast('You’re out driving. Loading starts when you’re back'); else if (/operator|sales|manager|hand/.test(sim.duty)) toast('Nobody is loading. Change your job or hire a loader', 'amber'); }
  function act(a) {
    let [k, x, y, z] = a.split(':'); const n = +x;
    if (k === 'long') { long = !long; sound('tap'); return refresh(); }
    if (k === 'speed') { sys.faster(); sound('tap'); return refresh(); }
    const ok = r => { sound(r ? 'pick' : 'bad'); return r; };
    if (k === 'take') { ok(sim.accept(n)); } // the window stays up, so you can take several
    else if (k === 'sign') { if (ok(sim.sign(n))) toast('Signed. The first boxes are on their way', 'good'); }
    else if (k === 'equip') { if (ok(sim.buyEquip(x))) toast(`${EQUIP[x].name} delivered`, 'good'); }
    else if (k === 'up') ok(sim.buyUp(x));
    else if (k === 'part') { if (ok(sim.buyPart(x)) && x !== 'droid') toast(x.startsWith('cart') ? 'Trolley delivered' : `${PARTS[x].name} ${PARTS[x].gear ? 'delivered' : 'built'}`, 'good'); }
    else if (k === 'tend') { const f = s.fleet.find(f => f.id === n); if (f) f.due = true; ok(!!f); }
    else if (k === 'turn') { nights = x === 'night'; sound('tap'); }
    else if (k === 'signed') { signed = x === '1'; $('panel').scrollTop = 0; sound('tap'); }
    else if (k === 'load') return load(n);
    else if (k === 'job') { jobbing = x || null; tab = page = 'crew'; sel = 'board:company'; open = false; slot = -1; $('panel').scrollTop = 0; sound('tap'); refresh(); return first(); }
    else if (k === 'shelf') { if (ok(sim.buyRack(n))) toast(`${RACKS[n].name} built`, 'good'); }
    else if (['what', 'zone', 'top', 'fill'].includes(k)) {
      const d = +x, slot = sim.slot(d), o = changed(orderOf(d), k, y); if (!ok(!!o)) toast('Choose at least one zone', 'amber'); else if (auto(d)) { sim.choose(d, o, k === 'fill'); delete draft[d]; if (k === 'fill') idleHands(); } else if (slot?.order || k === 'fill' && s.docks[d]) { sim.order(d, o); delete draft[d]; if (k === 'fill') idleHands(); } else draft[d] = o; // a vehicle that's there starts filling up right away
    }
    else if (k === 'give') { const o = orderOf(n); if (ok(sim.order(n, y === 'off' ? null : o))) { if (y === 'off' && !auto(n)) draft[n] = o.top === 'full' ? { ...o, top: null } : o; else if (y === 'off') delete draft[n]; else { delete draft[n]; idleHands(); } } }
    else if (k === 'ship') { draft[n] = { what: 'all', zones: [y], top: null }; shipping = true; return act('dock:' + n); }
    else if (k === 'boxes') { picking = !picking; $('panel').scrollTop = 0; sound('tap'); refresh(); return first(); }
    else if (k === 'less') { const p = sim.find(+y); if (!ok(sim.remove(n, p))) toast(sim.cantRemove(n, p) || 'Can’t take it off', 'amber'); }
    else if (k === 'add') { const p = sim.find(+y), no = sim.cantAdd(n, p); if (no) { toast(no, 'amber'); sound('bad'); } else { sim.add(n, p); sound('pick'); if (split(sel).t === 'box') { stage.enqueue(p, 'dock', n); return onward(p); } } }
    else if (k === 'when') { const r = sim.rule(n), o = sim.slot(n)?.order || draft[n] || r; sim.setRule(n, { [y]: !r[y] }); if (y === 'on') { if (r.on) { delete draft[n]; sim.choose(n, { what: o.what, zones: [...o.zones], top: o.top || null }); } else draft[n] = { what: r.what, zones: r.zones, top: r.top }; } ok(true); } // it starts with what you chose for the dock, not with a mere suggestion, and the menu goes on showing the same choices
    else if (k === 'hiring') { const r = sim.rule(n), list = [['Whatever delivers soonest', 'best'], ['Whatever delivers soonest, but only while your own vehicles are all out or can’t take anything', 'spare'], ...sim.options().filter(o => sim.berths(o.kind).includes(n)).map(o => [CARRIERS[o.kind].name, o.kind]), ['Nothing. I’ll hire them', null]], at = Math.max(0, list.findIndex(([, v]) => v === r.call)); ask(`What should ${sim.dockName(n).toLowerCase()} hire by itself?`, 'Runs while someone is at the automation desk.', list.map(([l, v]) => [v === r.call ? `${l} (now)` : l, () => sim.setRule(n, { call: v })]), at, at); }
    else if (k === 'hour') { const r = sim.rule(n), list = [['No set time', null], ...Array.from({ length: CLOSE - 3 - OPEN }, (_, i) => [`${String(OPEN + i).padStart(2, '0')}:00`, OPEN + i])], at = Math.max(0, list.findIndex(([, v]) => v === r.at)); ask('Send it at', 'It leaves then with whatever is aboard.', list.map(([l, v]) => [v === r.at ? `${l} (now)` : l, () => sim.setRule(n, { at: v })]), at, at); }
    else if (k === 'floor') { sel = null; open = false; tab = null; stage.look(n); sound('tap'); }
    else if (k === 'grow') { if (ok(sim.grow())) { tab = null; sel = null; open = false; stage.look(0); } }
    else if (k === 'fit') { sel = 'bay:' + n; open = false; tab = 'build'; slot = n; $('panel').scrollTop = 0; sound('tap'); refresh(); return first(); }
    else if (k === 'room') {
      const had = ROOMS[s.rooms[n]], build = () => { if (ok(sim.setRoom(n, y))) { tab = null; slot = -1; } };
      if (had) ask(`Replace the ${had.name.toLowerCase()}?`, `You get ${money(had.cost / 2)} back for it and pay ${money(ROOMS[y].cost)} for the ${ROOMS[y].name.toLowerCase()}.`, [['Replace it', build], ['Keep it', () => {}]], 1, 1); else build();
    }
    else if (k === 'hire') { if (!ok(sim.hire(n))) toast('No room for another of those yet', 'amber'); }
    else if (k === 'raise') { sim.raise(n); ok(true); }
    else if (k === 'shift') { const m = s.crew.find(m => m.id === n); ask(`A new job for ${esc(m.name)}`, 'They start on a lower grade’s work until they’ve learned it, and are paid on the new scale.', [...Object.entries(JOBS).filter(([r, j]) => r !== m.role && !(m.night && j.day)).map(([r, j]) => [`${j.name}, ${money(sim.ask({ ...m, role: r }))} a shift${sim.cantTake(r, m.night) ? ' (no place)' : ''}`, () => { if (!ok(sim.assignJob(n, r))) toast(sim.cantTake(r, m.night) || 'They’re out driving', 'amber'); }]), ['Leave as is', () => {}]], Object.keys(JOBS).length - 1); }
    else if (k === 'set') { s.set[x] = !s.set[x]; sound('tap'); }
    else if (k === 'boss') { const list = [['auto', 'Whatever needs doing'], ...Object.entries(JOBS).filter(([r]) => !sim.unready(r) && (r !== 'operator' || !sim.crew('operator').length)).map(([r, j]) => [r, j.name]), ['hand', 'Only what I tell you']], at = Math.max(0, list.findIndex(([r]) => r === s.boss)); ask('What will you do?', 'You’re the boss, so you can do any job. “Whatever needs doing” fills whichever job nobody has, and brings you down for rush jobs.', list.map(([r, l]) => [r === s.boss ? `${l} (now)` : l, () => { s.boss = r; }]), at, at); }
    else if (k === 'sell') { const f = s.fleet.find(f => f.id === n), c = CARRIERS[f.kind]; ask(`Sell ${c.own.toLowerCase()}?`, `You get ${money(c.price / 2)} and its dock back.`, [['Sell it', () => { if (!ok(sim.sellVehicle(n))) toast('Unload or send it first', 'amber'); }], ['Keep it', () => {}]], 1); }
    else if (k === 'fire') { const m = s.crew.find(m => m.id === n); ask(`Let ${esc(m.name)} go?`, 'They won’t come back.', [['Let them go', () => sim.fire(n)], ['Keep them', () => {}]], 1); }
    else if (k === 'assign') ok(sim.assign(n, +y));
    else if (k === 'move') {
      const f = s.fleet.find(f => f.id === n), own = CARRIERS[f.kind].own.toLowerCase(), list = docksFor(f);
      ask(`Which dock for this ${own}?`, 'Standing orders stay with the dock.', [...list.map(i => [`${sim.dockName(i)}${sim.home(i) ? `, swap with your ${CARRIERS[sim.home(i).kind].own.toLowerCase()}` : ''}`, () => { const no = sim.cantMove(f, i); if (ok(sim.moveVehicle(n, i))) toast(`Your ${own} now lives at ${sim.dockName(i).toLowerCase()}`, 'good'); else toast(no, 'amber'); }]), [`Stay at ${sim.dockName(f.bay).toLowerCase()}`, () => {}]], list.length);
    }
    else if (k === 'buy') ok(sim.buyVehicle(x));
    else if (['box', 'lift', 'dock', 'board', 'rack', 'bay'].includes(k)) { // move the cursor there and open its menu
      if (k === 'dock' && !shipping && auto(n)) delete draft[n]; shipping = false; view.skip(); if (k === 'board' && x === 'company') x = page; if (x in COMPANY) page = x; sel = x in COMPANY ? 'board:company' : `${k}:${x}`; picking = false; jobbing = null; open = k !== 'board'; tab = open ? null : x; slot = -1; $('panel').scrollTop = 0; sound('tap'); refresh(); column = items.find(i => i.id === sel)?.c.x ?? column; return first();
    }
    else if (k === 'to') { const p = box(), no = p && stage.enqueue(p, x, +y); if (no) { toast(no, 'amber'); sound('bad'); } else { sound('pick'); return onward(p); } }
    else if (k === 'call') { const d = sim.call(x, orderOf(+y), +y); if (ok(d >= 0)) { delete draft[d]; sel = 'dock:' + d; open = false; idleHands(); } }
    else if (k === 'send' && sim.dawn(n)) { ok(sim.book(n)); if (s.docks[n].go) toast(`${kinds(s.docks[n])}, ${sim.dockName(n).toLowerCase()}: leaves at 6am`, 'good'); }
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
  const help = () => ask('How it works', `<dl><dt>Accept</dt><dd>Contracts are dropped on your floor. A 2-hour rush pays most, same day is due by 18:00, next day by 18:00 tomorrow. Standard has three days and is what most clients want, but it pays least.</dd><dt>Ship</dt><dd>Contracts, Current lists everything you’ve signed, and puts one contract on a vehicle for you. Or open a dock. Choose Priority, Same day or All, and the zones. Then compare vehicles and hire one. It keeps taking boxes like that until you press Stop loading. Load until full lets it take any other box too. Boxes for one zone take two to four hours, each extra zone at least one more. The map shows where every vehicle is and when it’s back.</dd><dt>Store</dt><dd>From the Shopfront on, sorters scan every new box, the closest one first. One that a vehicle is asking for goes to the floor bay by its dock, one that’s due today and has no vehicle goes to the same-day area, and the rest go up in the lift, where a warehouse worker puts them in the racks, zone by zone. A box that’s late, or due within 6 hours and not on any vehicle’s list, becomes a priority box, like a 2-hour rush. Priority boxes never go to the racks: with no vehicle for them yet they wait on a dock’s floor bay or in the same-day area. A vehicle’s order is picked upstairs, comes down the second lift and waits on the floor bay by its dock. With nothing ordered, loaders start the next loads there: up to three light boxes for one zone at each free dock. Cold boxes keep their tips in the cold store. The crew takes two parcels at a time by hand. A trolley takes six light boxes and is used for three or more, heavy ones still need the clamp.</dd><dt>Build</dt><dd>Docks, drone pads and office floors are bought one at a time in Company, Build. Drones can’t be hired. You buy one for each pad, and it wears until it’s serviced from a workshop.</dd><dt>Night</dt><dd>People receive boxes from 06:00 to 18:00, that’s the delivery window. Outside it, sort, store, load, sign contracts and build. Choose Send at 6am and a loaded vehicle leaves by itself when the window opens. Vehicles come at any hour, so you can load one at night. The crew works from 05:00 to 17:00. After that it’s only you, unless you hire a night shift: it works from 17:00 to 05:00 and has the same jobs, except driving. Drivers work from 06:00 to 18:00.</dd><dt>Speed</dt><dd>The Speed button makes time run faster, day or night. A garage goes up to 3x, a Shopfront to 5x and a Depot to 10x. Trouble on the road always runs at normal speed.</dd><dt>Get paid</dt><dd>Early boxes bring tips. A late rush pays half, anything else loses $1 a minute. Finishing on time in a row raises tips, up to double.</dd><dt>Crew</dt><dd>You fill whatever job nobody has. With a sorter, a warehouse worker and a loader you can move up to an office floor.</dd><dt>Automate</dt><dd>Someone at an automation desk can run standing orders, hire and send for you. A dock where one of yours lives can hire while it’s out. If yours is back first, it waits in a space on the street. Set it up in the dock’s own window. Company, Auto lists them all.</dd><dt>Gamepad</dt><dd>Stick: along a row, up and down between rows and floors. A opens, B closes, Y Contracts, X Company, Select sends, or changes the speed when nothing is ready to go. R2 opens the map. L1 goes up a floor, R1 down, and they switch pages in Company. Hold L2 to zoom in, right stick turns, left stick press for the cinema view.</dd><dt>Touch</dt><dd>Tap to open. For small things hold, slide and let go. Pinch to zoom, two fingers to turn.</dd><dt>Keys</dt><dd>Arrows, Enter, Escape. 1 Contracts, 2 Company, 3 Map, X send, F fullscreen, C cinema.</dd></dl>`, [['Back to work', () => {}]], 0);
  function menu() {
    const go = (k, name) => [name, () => { sys.pause(false); act('board:' + k); }];
    ask('Paused', `<p>Day ${sim.day}, ${time()}. ${s.delivered} delivered. Police trace ${Math.round(s.trace)}%.</p>`, [['Back to work', () => sys.pause(false)], go('jobs', 'Contracts'), go('map', 'Map'), go('company', 'Company'), [sys.isFull() ? 'Leave fullscreen' : 'Fullscreen', () => { sys.pause(false); sys.full(); }], ['Cinema view', () => { sys.pause(false); sys.cinema(true); }], ['How it works', () => { sys.pause(false); help(); }], ['Graphics and sound', () => options()], ['Player and saves', () => player()], ['Reload page', () => sys.reload()], ['Start again from nothing', () => ask('Erase everything?', 'Your company, crew and money will be gone, here and in the cloud.', [['Keep playing', () => sys.pause(false)], ['Erase and restart', () => sys.reset()]], 0)]], 0); sys.pause(true);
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
    put($('money'), `<b class="${s.cash < 0 ? 'bad' : ''}">${money(s.cash)}</b><span>Day ${sim.day}, ${time()}${sim.shut ? ', delivery window opens 06:00' : ''}${s.storm ? ' <span class="amber">Storm</span>' : ''}</span>`);
    put($('jobs'), jobList()); $('jobs').classList.toggle('long', long);
    const w = waitList(); if (w && !html.waits) sound('ready'); put($('waits'), w);
    if (!popup() && $('panel').contains(document.activeElement)) document.activeElement.blur(); if (popup() && ($('panel').hidden || beside !== sel)) $('panel').classList.toggle('left', (open || slot >= 0) && !!it && view.across(it.c) > 1 - 350 / innerWidth); beside = sel; $('panel').hidden = !popup(); if (tab) put($('panel'), (tab in COMPANY && slot < 0 ? strip() : '') + TABS[tab][1]()); else if (open) put($('panel'), menuFor());
    const h = popup() ? '' : sel ? `${caption()}<kbd>${pad ? 'A' : 'Open'}</kbd>` : hintText(); $('caption').hidden = !h; put($('caption'), h); $('deck').hidden = $('floors').hidden = popup(); put($('deck'), deck()); put($('floors'), floors());
  }
  // never rest the cursor on sending a vehicle away
  function first() { const p = $('panel'); (p.querySelector('.go:not(:disabled), .best:not(:disabled)') || p.querySelector('button:not(:disabled):not([data-act^="dismiss"]):not([data-act^="sell"]):not(.tabs *)') || p.querySelector('.tabs .on'))?.focus({ preventScroll: true }); }
  function close() { if (!popup()) return false; if (open && picking || tab === 'crew' && jobbing) { picking = false; jobbing = null; $('panel').scrollTop = 0; sound('tap'); refresh(); first(); return true; } if (tab === 'jobs') sel = null; tab = null; open = false; document.activeElement?.blur(); sound('tap'); refresh(); return true; }
  document.addEventListener('pointerdown', e => { pressed = e.target; }, true);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { const p = pressed; setTimeout(() => { if (pressed === p) pressed = null; }, type === 'pointerup' ? 80 : 0); }, true);
  document.addEventListener('click', () => { pressed = null; }, true);
  document.addEventListener('click', e => { if (pad && e.detail) setPad(false); if (e.target.closest('#hud > .icons, #deck, #floors, #jobs')) document.activeElement.blur(); const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act); });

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
  const quickSend = () => { const n = waits()[0]?.n ?? s.docks.findIndex((v, i) => v && !sim.cantSend(i) && !sim.rest(i).length); if (n >= 0) act('send:' + n); else if (!popup()) act('speed'); };
  const order = Object.keys(COMPANY), was = {}; let held = 0, pull = 0;
  function gamepad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(g => g?.connected); if (!g) return;
    const down = i => g.buttons[i]?.pressed, hit = i => { const d = down(i), r = d && !was[i]; was[i] = d; return r; };
    const X = (Math.abs(g.axes[0]) > .5 ? Math.sign(g.axes[0]) : 0) || (down(15) ? 1 : down(14) ? -1 : 0), Y = (Math.abs(g.axes[1]) > .5 ? Math.sign(g.axes[1]) : 0) || (down(13) ? 1 : down(12) ? -1 : 0);
    if ((X || Y) || g.buttons.some(b => b.pressed)) { if (!pad) setPad(true); if (sys.inCinema() && (X || Y || down(0) || down(9))) sys.cinema(false); }
    if (X || Y) { if (held <= 0) { Math.abs(X) && Math.abs(g.axes[0] || 1) >= Math.abs(g.axes[1] || 0) ? go(X, 0) : go(0, Y || 0); held = held === 0 ? .32 : .13; } else held = Math.max(.0001, held - dt); if (held === .0001) held = -1; } else held = 0;
    if (hit(0)) sys.inCinema() || press();
    if (hit(1)) back(); if (hit(8) && $('modal').hidden && $('title').classList.contains('out')) quickSend(); if (hit(2) && (inWorld() || popup())) { if (tab in COMPANY) close(); else act('board:company'); } if (hit(3) && (inWorld() || popup())) { if (tab === 'jobs') close(); else act('board:jobs'); } if (hit(7) && (inWorld() || popup())) { if (tab === 'map') close(); else act('board:map'); } if (hit(9)) $('modal').hidden && act('menu'); if (hit(10)) sys.cinema(!sys.inCinema());
    for (const [i, d] of [[4, -1], [5, 1]]) if (hit(i)) { if (tab in COMPANY && slot < 0) act('board:' + order[(order.indexOf(tab) + d + order.length) % order.length]); else if (inWorld()) { const f = onFloor() - d; if (f >= 0 && f <= topFloor() && floorsOf(sim) > 1) act('floor:' + f); } }
    const rx = Math.abs(g.axes[2]) > .15 ? g.axes[2] : 0, ry = Math.abs(g.axes[3]) > .15 ? g.axes[3] : 0; if (rx || ry) view.drag(-rx * dt * 520, ry * dt * 380);
    const z = g.buttons[6]?.value || 0; if (z !== pull) { view.zoom(z - pull); pull = z; } // closer for as long as it's held
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target.tagName === 'INPUT' && !/^(Escape|ArrowUp|ArrowDown)$/.test(e.key))) return; // typing a name isn't a command
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows) { e.preventDefault(); setPad(true); go(...arrows); } else if (e.key === 'Escape') { if (!$('modal').hidden || popup() || sel || sys.inCinema()) back(); else if (inWorld()) menu(); }
    else if (e.key === 'Enter' && inWorld() && !e.repeat) { e.preventDefault(); press(); } else if (e.key === 'f') sys.full(); else if (!$('title').classList.contains('out') || !$('modal').hidden) return;
    else if (/^[123]$/.test(e.key) && !e.repeat) act('board:' + ['jobs', 'company', 'map'][e.key - 1]); else if (e.key === 'c') sys.cinema(!sys.inCinema()); else if (e.key === 'x') quickSend();
  });

  return { refresh, toast, gain, award, ask, act, back, close, go, gamepad, trouble, help, menu, popup, aim, get sel() { return sel; }, get marked() { return (open || !popup()) && items.find(i => i.id === sel); }, closeEvent() { if (!s.event && $('modal').querySelector('h2')?.textContent.match(/^(Ambush|Police scan)$/)) { $('modal').hidden = true; leave = null; } } };
}

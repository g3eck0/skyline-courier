// Panels, floating labels and the three ways to control them: mouse, touch, gamepad.
import { Vector3 } from 'three';
import { SIZES, EQUIP, DISTRICTS, CARRIERS, STAGES, ROOMS, UPGRADES, TRAITS, SHIFT, MIN, volume, fits } from './sim.js';
import { LANE, DOCK } from './layout.js';

const $ = id => document.getElementById(id), D = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const btn = (act, label, { go, off, why } = {}) => `<button class="btn ${go ? 'go' : ''}" data-act="${act}" ${off ? 'disabled' : ''}>${label}${why ? `<br><small>${esc(why)}</small>` : ''}</button>`;

export function createUI(sim, stage, view, sound, sys) {
  const s = sim.s, html = {}, tags = new Map();
  let tab = null, sel = null, slot = -1, pad = false, hint = '';
  const put = (el, h) => { // only touch the page when something changed, and keep focus where it was
    if (html[el.id] === h) return;
    const a = document.activeElement, act = el.contains(a) && a.dataset.act, top = el.scrollTop;
    html[el.id] = el.innerHTML = h; el.scrollTop = top;
    if (act) el.querySelector(`[data-act="${CSS.escape(act)}"]`)?.focus({ preventScroll: true });
  };
  const toast = (text, tone = 'cyan') => { const e = document.createElement('div'); e.className = 'toast'; e.style.setProperty('--t', `var(--${tone})`); e.textContent = text; $('toasts').append(e); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3400); };
  const pk = i => `<span class="pk ${i.size}" style="--c:${D[i.d].color}" title="${SIZES[i.size].name}, ${i.kg} kg, ${D[i.d].name}">${D[i.d].tag}</span>`;

  // ------------------------------------------------------------ panels
  const TABS = {
    jobs: ['Contracts', () => `<h2>Contracts</h2><p class="dim">${sim.freeSlots().length} of ${sim.stage.slots} floor spaces free.</p>` + s.offers.map(o => {
      const no = sim.blocked(o), need = sim.needs(o), n = {};
      for (const i of o.items) n[i.size] = (n[i.size] || 0) + 1;
      return `<div class="card ${no ? 'off' : ''} ${o.shady ? 'hot' : ''}"><div class="row"><b>${esc(o.client)}</b><b class="good">${money(o.items.reduce((a, i) => a + i.pay, 0) * (1 + .06 * sim.up('haggle')))}</b></div>
        <div class="sizes">${o.items.map(pk).join('')}</div><p>${Object.entries(n).map(([k, v]) => `${v} ${SIZES[k].name.toLowerCase()}${v > 1 ? 's' : ''}`).join(', ')}, ${o.kg} kg to ${[...new Set(o.items.map(i => D[i.d].name))].join(' and ')}</p>
        <p class="dim">${clock(o.secs)} to deliver, ${money(o.bonus)} bonus if all on time${o.rush ? '. <span class="amber">Rush job</span>' : ''}${o.shady ? '. <span class="bad">Illegal: raises police trace</span>' : ''}</p>
        ${need.length ? need.map(k => btn('equip:' + k, `Buy ${EQUIP[k].name}, ${money(EQUIP[k].cost)}`, { off: s.cash < EQUIP[k].cost, why: 'Needed to lift these' })).join('') : btn('take:' + o.id, no || 'Accept', { go: !no, off: !!no })}</div>`;
    }).join('')],
    crew: ['Crew', () => s.stage < 1 ? '<h2>Crew</h2><p class="dim">There’s only you for now. Open the Shopfront to hire staff.</p>' : `<h2>Crew</h2><p class="dim">Payday in ${clock(SHIFT - s.time % SHIFT)}. Wages come to ${money(s.crew.reduce((a, m) => a + m.wage, 0))}.</p>` + s.crew.map(m => {
      const ask = sim.ask(m), short = m.wage < ask * .97, f = s.fleet.find(f => f.driver === m.id);
      return `<div class="card"><div class="row"><b>${m.name}</b><span>${m.role === 'driver' ? 'Driver' : 'Handler'}, level ${m.skill.toFixed(1)}</span></div><p class="dim">${TRAITS[m.trait].name}. ${TRAITS[m.trait].text}</p>
        <div class="bar ${m.mood < 30 ? 'bad' : m.mood < 60 ? 'amber' : 'good'}"><i style="width:${m.mood}%"></i></div><p>${m.mood < 30 ? '<span class="bad">About to quit</span>' : m.mood < 60 ? '<span class="amber">Grumbling</span>' : 'Happy'}. Paid ${money(m.wage)}, wants ${money(ask)}${f ? `. Drives ${CARRIERS[f.kind].own.toLowerCase()}` : ''}</p>
        <div class="row">${btn('raise:' + m.id, `Raise to ${money(Math.max(m.wage + 5, ask))}`, { go: short })}${btn('fire:' + m.id, 'Let go')}</div></div>`;
    }).join('') + '<h3>Looking for work</h3>' + s.applicants.map(m => `<div class="card"><div class="row"><b>${m.name}</b><span>${m.role === 'driver' ? 'Driver' : 'Handler'}, level ${m.skill.toFixed(1)}</span></div><p class="dim">${m.role === 'driver' ? 'Drives a bike or van you own.' : 'Sorts the floor and loads vehicles.'} ${TRAITS[m.trait].name}: ${TRAITS[m.trait].text}</p>${btn('hire:' + m.id, `Hire for ${money(m.wage)} a shift`, { go: true })}</div>`).join('')],
    fleet: ['Fleet', () => s.stage < 1 ? '<h2>Fleet</h2><p class="dim">You hire vehicles by the trip for now. Open the Shopfront to own them.</p>' : '<h2>Fleet</h2>' + (s.fleet.length ? s.fleet.map(f => {
      const c = CARRIERS[f.kind], m = s.crew.find(m => m.id === f.driver), spare = s.crew.filter(q => q.role === 'driver' && q.id !== f.driver);
      return `<div class="card"><div class="row"><b>${c.own}</b><span class="${f.busy ? 'amber' : 'good'}">${f.busy ? 'Working' : 'Ready'}</span></div><p class="dim">${c.driver ? (m ? `${m.name}, level ${m.skill.toFixed(1)}` : '<span class="bad">Needs a driver</span>') : 'Drives itself, uses 1 power'}. ${Math.round(f.km)} km done</p>${c.driver && spare.length && !f.busy ? `<div class="row">${spare.slice(0, 2).map(q => btn(`assign:${f.id}:${q.id}`, `Give to ${q.name.split(' ')[0]}`)).join('')}</div>` : ''}</div>`;
    }).join('') : '<p class="dim">You don’t own anything yet. Your own vehicles have no call-out fee.</p>') + `<h3>For sale</h3>` + Object.entries(CARRIERS).map(([k, c]) => `<div class="card ${s.stage < c.stage ? 'off' : ''}"><div class="row"><b>${c.own}</b><b>${money(c.price)}</b></div><p class="dim">Holds ${c.cap}, up to ${SIZES[c.max].name.toLowerCase()} size. ${c.text}</p>${btn('buy:' + k, s.stage < c.stage ? `Opens at ${STAGES[c.stage].name}` : 'Buy', { off: s.stage < c.stage || s.cash < c.price })}</div>`).join('')],
    build: ['Build', () => {
      const next = STAGES[s.stage + 1], no = sim.cantGrow(), pw = sim.power();
      return `<h2>${sim.stage.name}</h2>` + (next ? `<div class="card"><div class="row"><b>${next.name}</b><b>${money(next.cost)}</b></div><p class="dim">${next.text}</p>${btn('grow', no || 'Build it', { go: !no, off: !!no })}</div>` : '<p class="dim">The tower, rival firms and selling the company come in the next update.</p>')
        + (s.stage ? `<h3>Rooms <span class="${pw.free < 0 ? 'bad' : 'dim'}">power ${pw.used} of ${pw.made}</span></h3><div class="slots">${[...Array(sim.stage.rooms).keys()].map(i => i + (i < 3 && sim.stage.rooms > 3 ? 3 : sim.stage.rooms > 3 ? -3 : 0)).map(i => { const k = s.rooms[i]; return `<button data-act="slot:${i}" class="${slot === i ? 'on' : ''} ${k && sim.overheated(i) ? 'warm' : ''}">${k ? ROOMS[k].name + (sim.overheated(i) ? '<br><span class="bad">Too hot</span>' : '') : '<span class="dim">Empty</span>'}</button>`; }).join('')}</div>`
          + (slot >= 0 ? Object.entries(ROOMS).map(([k, r]) => { const have = s.rooms.includes(k) && k !== 'generator' && k !== 'cooler'; return `<div class="card ${have ? 'off' : ''}"><div class="row"><b>${r.name}</b><b>${money(r.cost)}</b></div><p class="dim">${r.text}${r.power < 0 ? ` Uses ${-r.power} power.` : ''}</p>${btn(`room:${slot}:${k}`, have ? 'Already built' : 'Build here', { off: have || s.cash < r.cost })}</div>`; }).join('') : '<p class="dim" style="margin-top:8px">Choose a room to build in or change. What sits next to what matters.</p>') : '');
    }],
    gear: ['Gear', () => '<h2>Gear</h2>' + Object.entries(EQUIP).map(([k, e]) => `<div class="card"><div class="row"><b>${e.name}</b><b>${s.equip[k] ? '<span class="good">Owned</span>' : money(e.cost)}</b></div><p class="dim">${e.text}</p>${s.equip[k] ? '' : btn('equip:' + k, 'Buy', { go: s.cash >= e.cost, off: s.cash < e.cost })}</div>`).join('') + Object.entries(UPGRADES).map(([k, u]) => { const full = sim.up(k) >= u.max; return `<div class="card"><div class="row"><b>${u.name}</b><span>${sim.up(k)} of ${u.max}</span></div><p class="dim">${u.text}</p>${btn('up:' + k, full ? 'Finished' : `Upgrade, ${money(sim.upCost(k))}`, { off: full || s.cash < sim.upCost(k) })}</div>`; }).join('')],
  };

  // ------------------------------------------------------------ what's selected
  const laneList = n => sim.at('lane', n), box = () => sel?.t === 'box' && sim.find(sel.id);
  const mins = secs => `${Math.round(secs * MIN)} min`;
  function hintText() {
    if (stage.haul || stage.hauls.length) return 'Delivery coming in. Mind your feet.';
    const f = sim.at('floor'), v = s.docks.find(Boolean);
    if (!s.contracts.length && !f.length) return 'Open Contracts and accept a job.';
    if (stage.me.busy && f.length < 2) return '';
    if (f.length) return s.delivered < 6 ? 'Pick a box, then choose a lane or a waiting vehicle. Keep each district together: the courier visits stops in the order you load.' : 'Pick a box to move it.';
    if (!v) return 'Lanes are sorted. Pick a dock to call a courier.';
    return v.state === 'ready' ? 'Pick the vehicle to load a lane, then send it.' : 'Courier on the way.';
  }
  function context() {
    const p = box();
    if (sel?.t === 'box' && (!p || p.where !== 'floor')) sel = null;
    if (sel?.t === 'box' && p) {
      const left = p.due - s.time;
      return `<div class="row"><span><b>${SIZES[p.size].name}</b> to <b style="color:${D[p.d].color}">${D[p.d].name}</b>, ${p.kg} kg</span><span><b class="good">${money(p.pay)}</b> <span class="${left < 0 ? 'bad' : left < 60 ? 'amber' : 'dim'}">${left < 0 ? 'late' : clock(left) + ' left'}</span></span></div><p class="dim">${p.job ? 'On your list.' : 'Choose where it goes.'}</p><div class="acts">${[...Array(sim.stage.lanes).keys()].map(n => { const no = sim.cant(p, 'lane', n); return btn(`to:lane:${n}`, `Lane ${n + 1}`, { off: !!no, go: !no && laneList(n).length && laneList(n).every(q => q.d === p.d) }); }).join('')}${s.docks.map((v, n) => { if (!v) return ''; const no = sim.cant(p, 'dock', n); return btn(`to:dock:${n}`, CARRIERS[v.kind].name, { off: !!no, why: no && v.state === 'ready' ? no : '' }); }).join('')}</div>`;
    }
    if (sel?.t === 'dock') {
      const n = sel.n, v = s.docks[n];
      if (!v) { // quotes for the fullest lane, so the right vehicle can be picked before it's called
        const lanes = [...Array(sim.stage.lanes).keys()].filter(i => laneList(i).length).sort((a, b) => volume(laneList(b)) - volume(laneList(a))), l = sel.lane !== undefined && laneList(sel.lane).length ? sel.lane : lanes[0], list = l === undefined ? [] : laneList(l), best = list.length && sim.advise(list);
        return `<div class="row"><b>Call a vehicle to dock ${n + 1}</b><span class="dim">${list.length ? `Prices for lane ${l + 1}, ${list.length} box${list.length > 1 ? 'es' : ''}` : 'Fill a lane to compare prices'}</span></div>${lanes.length > 1 ? `<div class="acts">${lanes.map(i => btn('quote:' + i, 'Lane ' + (i + 1), { go: i === l })).join('')}</div>` : ''}<div class="quote">${sim.options().map(o => {
          const c = CARRIERS[o.kind], no = sim.cantCall(o.kind, o.fleet), load = []; for (const p of list) { if (!fits(o.kind, p.size) || volume(load) + SIZES[p.size].vol > c.cap) break; load.push(p); }
          const r = load.length && sim.route(o.kind, load, o), late = r && load.some((p, i) => s.time + 15 + r.stops[i] > p.due);
          return `<button data-act="call:${o.kind}:${o.fleet || ''}" class="${best && best.kind === o.kind && best.fleet === o.fleet ? 'best' : ''}" ${no ? 'disabled' : ''}><b>${o.owned ? c.own : c.name}</b>${no ? `<span class="bad">${no}</span>` : r ? `${money(r.cost)}, takes ${load.length} of ${list.length}<br><span class="${late ? 'bad' : 'dim'}">${late ? 'Would be late' : mins(r.secs)}</span>` : list.length ? '<span class="bad">First box is too big</span>' : `<span class="dim">Holds ${c.cap}, ${o.owned ? 'yours' : `${money(c.fee)} call-out`}</span>`}</button>`;
        }).join('')}</div>`;
      }
      const c = CARRIERS[v.kind], list = sim.at('dock', n), used = volume(list), no = sim.cantSend(n), r = list.length && sim.route(v.kind, list, v), best = r && sim.best(v.kind, list, v), coming = s.packages.filter(p => p.job?.to === 'dock' && p.job.n === n).length;
      const drv = s.crew.find(m => m.id === v.driver);
      return `<div class="row"><span><b>${v.owned ? c.own : c.name}</b>${drv ? `, ${drv.name}` : ''}</span><b>${used} of ${c.cap} full${coming ? `, ${coming} coming` : ''}</b></div><div class="bar good"><i style="width:${used / c.cap * 100}%"></i></div>
        ${r ? `<p style="margin-top:6px">${list.map(p => `<span style="color:${D[p.d].color}">${D[p.d].tag}</span>`).join(' › ')} › home. ${r.km.toFixed(1)} km, ${mins(r.secs)}, costs <b>${money(r.cost)}</b>${r.cost > best.cost ? `. <span class="amber">Best order would cost ${money(best.cost)}</span>` : list.length > 1 ? '. <span class="good">Best order</span>' : ''}</p>` : `<p class="dim" style="margin-top:6px">${v.state === 'ready' ? c.text : 'On its way.'}</p>`}
        <div class="acts">${[...Array(sim.stage.lanes).keys()].filter(i => laneList(i).some(p => !p.job)).map(i => btn(`load:${i}:${n}`, `Load lane ${i + 1}`, { off: v.state !== 'ready' })).join('')}${btn('send:' + n, 'Send', { go: !no, off: !!no })}${list.length || coming ? '' : btn('dismiss:' + n, 'Send away')}</div>`;
    }
    if (sel?.t === 'lane') {
      const list = laneList(sel.n), ds = [...new Set(list.map(p => p.d))];
      return `<div class="row"><b>Lane ${sel.n + 1}</b><span class="dim">${list.length} boxes, volume ${volume(list)}</span></div><p>${list.length ? `Leaves in this order: ${list.map(p => `<span style="color:${D[p.d].color}">${D[p.d].tag}</span>`).join(' › ')}${ds.length > 1 ? '. <span class="amber">Mixed districts cost more to deliver</span>' : ''}` : '<span class="dim">Empty. Pick a box to put here.</span>'}</p><div class="acts">${s.docks.map((v, n) => v ? btn(`load:${sel.n}:${n}`, `Load the ${CARRIERS[v.kind].name.toLowerCase()}`, { go: true, off: v.state !== 'ready' || !list.length }) : list.length ? btn(`dock:${n}:${sel.n}`, `Call a vehicle to dock ${n + 1}`, { go: n === 0 }) : '').join('')}</div>`;
    }
    hint = hintText();
    return hint ? `<p>${hint}</p>` : '';
  }

  // ------------------------------------------------------------ actions
  function act(a) {
    const [k, x, y] = a.split(':'), n = +x;
    const ok = r => { sound(r ? 'pick' : 'bad'); return r; };
    if (k === 'tab') { tab = tab === x ? null : x; slot = -1; sound('tap'); }
    else if (k === 'take') { if (ok(sim.accept(n)) && !s.offers.some(o => !sim.blocked(o))) tab = null; }
    else if (k === 'equip') { if (ok(sim.buyEquip(x))) toast(`${EQUIP[x].name} delivered`, 'good'); }
    else if (k === 'up') ok(sim.buyUp(x));
    else if (k === 'grow') { if (ok(sim.grow())) { tab = null; sel = null; } }
    else if (k === 'slot') { slot = slot === n ? -1 : n; sound('tap'); }
    else if (k === 'room') { if (ok(sim.setRoom(n, y))) slot = -1; }
    else if (k === 'hire') { if (!ok(sim.hire(n))) toast('No room for another of those yet', 'amber'); }
    else if (k === 'raise') { sim.raise(n); ok(true); }
    else if (k === 'fire') { const m = s.crew.find(m => m.id === n); ask(`Let ${m.name} go?`, 'They won’t come back.', [['Let them go', () => sim.fire(n)], ['Keep them', () => {}]]); }
    else if (k === 'assign') ok(sim.assign(n, +y));
    else if (k === 'buy') ok(sim.buyVehicle(x));
    else if (k === 'box') { sel = sel?.t === 'box' && sel.id === n ? null : { t: 'box', id: n }; sound('tap'); }
    else if (k === 'lane' || k === 'dock') { const p = box(); if (p && !p.job && y === undefined) return act(`to:${k}:${n}`); sel = { t: k, n, lane: y === undefined ? undefined : +y }; sound('tap'); }
    else if (k === 'to') { const p = box(), no = p && stage.enqueue(p, x, +y); if (no) { toast(no, 'amber'); sound('bad'); } else { sound('pick'); const next = sim.at('floor').filter(q => !q.job && stage.boxes.get(q.id)?.landed); sel = next.length ? { t: 'box', id: (next.find(q => p && q.d === p.d) || next[0]).id } : null; } }
    else if (k === 'quote') { sel.lane = n; sound('tap'); }
    else if (k === 'call') { const d = sim.call(x, +y || undefined); if (ok(d >= 0)) sel = { t: 'dock', n: d }; }
    else if (k === 'load') { let c = 0, no; for (const p of laneList(n)) { if (p.job) continue; no = stage.enqueue(p, 'dock', +y); if (no) break; c++; } sound(c ? 'pick' : 'bad'); if (!c) toast(no || 'Nothing to load', 'amber'); sel = { t: 'dock', n: +y }; }
    else if (k === 'send') { if (ok(sim.send(n))) sel = null; }
    else if (k === 'dismiss') { sim.dismiss(n); sel = null; }
    else if (k === 'cinema') sys.cinema(true);
    else if (k === 'menu') menu();
    refresh();
  }
  function ask(title, text, options) {
    const m = $('modal'); m.innerHTML = `<div class="glass" role="dialog" aria-modal="true"><h2>${title}</h2>${text.startsWith('<') ? text : `<p>${text}</p>`}${options.map(([l], i) => `<button class="btn ${i ? '' : 'go'}" data-i="${i}">${l}</button>`).join('')}</div>`; m.hidden = false;
    m.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; m.hidden = true; m.onclick = null; sound('tap'); options[+b.dataset.i][1](); refresh(); };
    m.querySelector('button').focus();
  }
  const help = () => ask('How it works', `<dl><dt>Accept</dt><dd>Contracts get dumped on your floor. Heavy boxes need lifting gear first.</dd><dt>Sort</dt><dd>Boxes leave a lane in the order they went in, and that’s the order the courier visits. Mixed lanes mean longer, dearer trips.</dd><dt>Ship</dt><dd>You pay for distance and time. Match the vehicle to the load.</dd><dt>Mouse</dt><dd>Click boxes, lanes and docks. Drag to look round, scroll to move in.</dd><dt>Touch</dt><dd>Tap, drag, pinch.</dd><dt>Gamepad</dt><dd>Left stick picks, A confirms, B goes back, X sends, Y opens Contracts, L1 and R1 change panel, right stick looks, triggers zoom.</dd></dl>`, [['Back to work', () => {}]]);
  function menu() { ask('Paused', 'Your game saves itself.', [['Back to work', () => sys.pause(false)], ['How it works', () => { sys.pause(false); help(); }], [`Graphics: ${sys.quality()}`, () => { sys.nextQuality(); menu(); }], [sys.muted() ? 'Sound: off' : 'Sound: on', () => { sys.mute(); menu(); }], ['Start again from nothing', () => ask('Erase everything?', 'Your company, crew and money will be gone.', [['Keep playing', () => sys.pause(false)], ['Erase and restart', () => sys.reset()]])]]); sys.pause(true); }
  function trouble() { const e = s.event, t = s.trips.find(t => t.id === e.trip); ask(e.kind === 'ambush' ? 'Ambush' : 'Police scan', `<p>${e.kind === 'ambush' ? 'A gang has blocked the road' : 'A patrol wants to scan the cargo'}. Your ${CARRIERS[t.kind].name.toLowerCase()} has ${sim.at('trip', t.id).length} boxes aboard.</p>`, sim.choices(e).map(([k, l]) => [l, () => { if (s.event === e) sim.answer(k); }])); sound('alarm'); }

  // ------------------------------------------------------------ labels in the world
  const v3 = new Vector3();
  function label(id, pos, cls, inner, color, name) {
    let t = tags.get(id);
    if (!t) { t = { el: document.createElement('button') }; t.el.dataset.act = id; $('tags').append(t.el); tags.set(id, t); }
    t.live = true; t.pos = pos;
    if (t.html !== inner) t.el.innerHTML = t.html = inner; if (t.cls !== cls) t.el.className = t.cls = cls; if (t.color !== color) { t.color = color; t.el.style.setProperty('--c', color); } if (t.name !== name) t.el.setAttribute('aria-label', t.name = name);
  }
  function labels() {
    for (const t of tags.values()) t.live = false;
    const p = box(), picking = p && !p.job;
    for (const b of stage.boxes.values()) { const q = sim.find(b.id); if (!q || q.where !== 'floor' || !b.landed || b.by) continue; label('box:' + q.id, b.pos.clone().setY(b.pos.y + b.dims[1] + .12), `chip ${sel?.t === 'box' && sel.id === q.id ? 'sel' : ''} ${q.job ? 'job' : ''} ${q.due < s.time ? 'late' : ''}`, `${D[q.d].tag} ${q.kg}`, D[q.d].color, `${SIZES[q.size].name} for ${D[q.d].name}`); }
    for (let n = 0; n < sim.stage.lanes; n++) { const l = laneList(n), no = picking && sim.cant(p, 'lane', n); label('lane:' + n, v3.clone().set(LANE.x0 + .5, .25, LANE.z[n] + .66), `spot ${picking ? (no ? 'no' : 'can') : ''} ${sel?.t === 'lane' && sel.n === n ? 'sel' : ''}`, `Lane ${n + 1} ${l.map(q => `<i style="--c:${D[q.d].color}"></i>`).join('')}`, '', `Lane ${n + 1}, ${l.length} boxes`); }
    s.docks.forEach((v, n) => { const no = picking && v && sim.cant(p, 'dock', n), list = v && sim.at('dock', n); label('dock:' + n, v3.clone().set(DOCK.x + 1.4, v ? 2.9 : .5, DOCK.z[n]), `spot ${picking && v ? (no ? 'no' : 'can') : ''} ${sel?.t === 'dock' && sel.n === n ? 'sel' : ''}`, v ? `${CARRIERS[v.kind].name}<small>${v.state === 'ready' ? `${volume(list)} of ${CARRIERS[v.kind].cap} full` : 'arriving'}</small>` : `Dock ${n + 1}<small>Call a vehicle</small>`, '', `Dock ${n + 1}`); });
    for (const [k, t] of tags) if (!t.live) { t.el.remove(); tags.delete(k); }
  }
  function place(cam) {
    const placed = [];
    for (const t of tags.values()) {
      v3.copy(t.pos).project(cam); const w = t.w ||= t.el.offsetWidth, h = 24; let x = (v3.x * .5 + .5) * innerWidth - w / 2, y = (-v3.y * .5 + .5) * innerHeight - h;
      for (const q of placed) if (Math.abs(q.x + q.w / 2 - x - w / 2) < (q.w + w) / 2 && Math.abs(q.y - y) < 25) y = q.y - 26; // stack rather than overlap
      placed.push({ x, y, w }); t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; t.el.style.visibility = v3.z > 1 ? 'hidden' : '';
    }
  }

  function refresh() {
    const pw = sim.power(), trace = Math.round(s.trace);
    put($('money'), `<span class="dim">${sim.stage.name}</span><b class="${s.cash < 0 ? 'bad' : ''}">${money(s.cash)}</b>`);
    put($('status'), `<div><b>${String((20 + Math.floor((s.time % SHIFT) * MIN / 60)) % 24).padStart(2, '0')}:${String(Math.floor(s.time * MIN / 10) * 10 % 60).padStart(2, '0')}</b><span>Shift ${s.shift}</span></div><div><b>${s.storm ? '<span class="amber">Storm</span>' : 'Clear'}</b><span>${s.storm ? 'drones grounded' : 'no storms'}</span></div><div><b>${s.delivered}</b><span>delivered</span></div><div><b class="${trace > 50 ? 'bad' : ''}">${trace}%</b><span>police trace</span></div>${s.stage ? `<div><b class="${pw.free < 0 ? 'bad' : ''}">${pw.used}/${pw.made}</b><span>power</span></div>` : ''}`);
    put($('jobs'), s.contracts.slice(0, 5).map(c => { const left = c.due - s.time; return `<div class="job ${left < 0 ? 'late' : left < 60 ? 'soon' : ''}"><div class="row"><span>${esc(c.client)}</span><b>${left < 0 ? 'Late' : clock(left)}</b></div><div class="dim">${c.left} to deliver</div></div>`; }).join('') + s.trips.slice(0, 4).map(t => `<div class="job"><div class="row"><span>${CARRIERS[t.kind].name}</span><b>${clock(t.secs - t.t)}</b></div><div class="bar"><i style="width:${t.t / t.secs * 100}%"></i></div></div>`).join(''));
    put($('nav'), Object.entries(TABS).map(([k, [n]]) => `<button data-act="tab:${k}" class="${tab === k ? 'on' : ''} ${k === 'jobs' && s.offers.some(o => !sim.blocked(o)) && !s.contracts.length || k === 'build' && !sim.cantGrow() || k === 'crew' && s.crew.some(m => m.mood < 40) ? 'ping' : ''}">${n}</button>`).join('') + '<button data-act="cinema">Cinema</button><button data-act="menu">Menu</button>');
    $('panel').hidden = !tab; if (tab) put($('panel'), TABS[tab][1]());
    const c = context(); $('context').hidden = !c; put($('context'), c);
    labels(); for (const t of tags.values()) t.w = 0;
  }
  document.addEventListener('click', e => { if (pad && e.detail) setPad(false); const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act); });

  // ------------------------------------------------------------ gamepad and keys
  function setPad(v) { pad = v; document.body.classList.toggle('pad', v); }
  const focusable = () => [...document.querySelectorAll(!$('modal').hidden ? '#modal button' : !$('title').classList.contains('out') ? '#title button' : tab ? '#panel button:not(:disabled), #nav button' : '#tags button, #context button:not(:disabled), #nav button')].filter(e => e.offsetParent !== null && e.style.visibility !== 'hidden');
  function go(dx, dy) {
    const all = focusable(), a = document.activeElement; if (!all.length) return;
    if (!all.includes(a)) return (all.find(e => e.classList.contains('go')) || all[0]).focus();
    const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let win = null, bs = 1e9;
    for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.x + q.width / 2 - x, ey = q.y + q.height / 2 - y, along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 6) continue; const sc = along + off * 2.2; if (sc < bs) { bs = sc; win = e; } }
    if (win) { win.focus(); win.scrollIntoView({ block: 'nearest' }); sound('tap'); }
  }
  function back() { if (!$('modal').hidden) return; if (sys.inCinema()) return sys.cinema(false); if (tab) tab = null; else if (sel) sel = null; else return; sound('tap'); refresh(); }
  const quickSend = () => { const n = s.docks.findIndex((v, i) => v && !sim.cantSend(i)); if (n >= 0) act('send:' + n); };
  const order = Object.keys(TABS), was = {}; let held = 0;
  function gamepad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(g => g?.connected); if (!g) return;
    const down = i => g.buttons[i]?.pressed, hit = i => { const d = down(i), r = d && !was[i]; was[i] = d; return r; };
    const X = (Math.abs(g.axes[0]) > .5 ? Math.sign(g.axes[0]) : 0) || (down(15) ? 1 : down(14) ? -1 : 0), Y = (Math.abs(g.axes[1]) > .5 ? Math.sign(g.axes[1]) : 0) || (down(13) ? 1 : down(12) ? -1 : 0);
    if ((X || Y) || g.buttons.some(b => b.pressed)) { if (!pad) setPad(true); if (sys.inCinema() && (X || Y || down(0) || down(9))) sys.cinema(false); }
    if (X || Y) { if (held <= 0) { Math.abs(X) && Math.abs(g.axes[0] || 1) >= Math.abs(g.axes[1] || 0) ? go(X, 0) : go(0, Y || 0); held = held === 0 ? .32 : .13; } else held = Math.max(.0001, held - dt); if (held === .0001) held = -1; } else held = 0;
    if (hit(0)) { const a = document.activeElement; if (a?.tagName === 'BUTTON') a.click(); else go(0, 1); }
    if (hit(1)) back(); if (hit(2)) quickSend(); if (hit(3)) { act('tab:jobs'); if (tab) $('panel').querySelector('button:not(:disabled)')?.focus(); } if (hit(9)) $('modal').hidden && act('menu'); if (hit(8)) sys.cinema(!sys.inCinema());
    for (const [i, d] of [[4, -1], [5, 1]]) if (hit(i)) { const k = order.indexOf(tab); tab = order[(k + d + order.length + (k < 0 && d < 0 ? 1 : 0)) % order.length]; slot = -1; refresh(); $('panel').querySelector('button:not(:disabled)')?.focus(); }
    const rx = Math.abs(g.axes[2]) > .15 ? g.axes[2] : 0, ry = Math.abs(g.axes[3]) > .15 ? g.axes[3] : 0; if (rx || ry) view.drag(-rx * dt * 520, ry * dt * 380);
    const z = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0); if (Math.abs(z) > .1) view.zoom(z * dt * 1.2);
  }
  addEventListener('keydown', e => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows) { e.preventDefault(); setPad(true); go(...arrows); } else if (e.key === 'Escape') { if (tab || sel || sys.inCinema()) back(); else if ($('modal').hidden && $('title').classList.contains('out')) menu(); }
    else if (/^[1-5]$/.test(e.key) && !e.repeat) act('tab:' + order[e.key - 1]); else if (e.key === 'c') sys.cinema(!sys.inCinema()); else if (e.key === 'x') quickSend();
  });

  return { refresh, place, toast, ask, act, gamepad, trouble, help, menu, pickAt: id => act('box:' + id), closeEvent() { if (!s.event && $('modal').querySelector('h2')?.textContent.match(/^(Ambush|Police scan)$/)) $('modal').hidden = true; } };
}

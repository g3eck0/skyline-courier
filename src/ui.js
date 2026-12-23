// A cursor in the world, one pop-up menu, and the ways to drive them: mouse, touch, keys, gamepad.
import { SIZES, EQUIP, DISTRICTS, CARRIERS, STAGES, ROOMS, UPGRADES, TRAITS, SHIFT, MIN, volume, fits } from './sim.js';
import { steer, cycle, jump } from './pick.js';

const $ = id => document.getElementById(id), D = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const clock = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const btn = (act, label, { go, off, why } = {}) => `<button class="btn ${go ? 'go' : ''}" data-act="${act}" ${off ? 'disabled' : ''}>${label}${why ? `<br><small>${esc(why)}</small>` : ''}</button>`;

export function createUI(sim, stage, view, sound, sys, pick) {
  const s = sim.s, html = {};
  // sel: id of the item under the cursor. open: its menu is up. tab: a management page is up. watching: the camera follows you at work
  let tab = null, sel = null, open = false, slot = -1, pad = false, quote, watching = false, last = null, items = [], leave = null;
  const put = (el, h) => { // only touch the page when something changed, and keep focus where it was
    if (html[el.id] === h) return;
    const a = document.activeElement, act = el.contains(a) && a.dataset.act, top = el.scrollTop;
    html[el.id] = el.innerHTML = h; el.scrollTop = top;
    if (act) { const b = el.querySelector(`[data-act="${CSS.escape(act)}"]:not(:disabled)`); if (b) b.focus({ preventScroll: true }); else first(); }
  };
  const toast = (text, tone = 'cyan') => { const e = document.createElement('div'); e.className = 'toast'; e.style.setProperty('--t', `var(--${tone})`); e.textContent = text; $('toasts').append(e); while ($('toasts').children.length > 2) $('toasts').firstChild.remove(); setTimeout(() => e.remove(), 3400); };
  const pk = i => `<span class="pk ${i.size}" style="--c:${D[i.d].color}" title="${SIZES[i.size].name}, ${i.kg} kg, ${D[i.d].name}">${D[i.d].tag}</span>`;

  // ------------------------------------------------------------ panels
  const TABS = {
    jobs: ['Contracts', () => underWay() + `<h2>Contracts</h2><p class="dim">${sim.freeSlots().length} of ${sim.stage.slots} floor spaces free.</p>` + s.offers.map(o => {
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
      if (slot >= 0) { const now = ROOMS[s.rooms[slot]]; return `<h2>${now ? now.name : 'Empty room'}</h2><p class="dim">${now ? now.text : 'Choose what to build here. What sits next to what matters.'}</p>${now && sim.overheated(slot) ? '<p class="bad">Too hot: put a coolant plant next door.</p>' : ''}` + Object.entries(ROOMS).filter(([k]) => k !== s.rooms[slot]).map(([k, r]) => { const have = s.rooms.includes(k) && k !== 'generator' && k !== 'cooler'; return `<div class="card ${have ? 'off' : ''}"><div class="row"><b>${r.name}</b><b>${money(r.cost)}</b></div><p class="dim">${r.text}${r.power < 0 ? ` Uses ${-r.power} power.` : ''}</p>${btn(`room:${slot}:${k}`, have ? 'Already built' : now ? 'Replace with this' : 'Build here', { off: have || s.cash < r.cost })}</div>`; }).join(''); }
      const next = STAGES[s.stage + 1], no = sim.cantGrow(), pw = sim.power();
      return `<h2>${sim.stage.name}</h2>` + (next ? `<div class="card"><div class="row"><b>${next.name}</b><b>${money(next.cost)}</b></div><p class="dim">${next.text}</p>${btn('grow', no || 'Build it', { go: !no, off: !!no })}</div>` : '<p class="dim">The tower, rival firms and selling the company come in the next update.</p>')
        + (s.stage ? `<h3>Rooms <span class="${pw.free < 0 ? 'bad' : 'dim'}">power ${pw.used} of ${pw.made}</span></h3><div class="slots">${[...Array(sim.stage.rooms).keys()].map(i => i + (i < 3 && sim.stage.rooms > 3 ? 3 : sim.stage.rooms > 3 ? -3 : 0)).map(i => { const k = s.rooms[i]; return `<button data-act="bay:${i}" class="${k && sim.overheated(i) ? 'warm' : ''}">${k ? ROOMS[k].name + (sim.overheated(i) ? '<br><span class="bad">Too hot</span>' : '') : '<span class="dim">Empty</span>'}</button>`; }).join('')}</div>`
          + '<p class="dim" style="margin-top:8px">Choose a room to build in or change. What sits next to what matters.</p>' : '');
    }],
    gear: ['Gear', () => '<h2>Gear</h2>' + Object.entries(EQUIP).map(([k, e]) => `<div class="card"><div class="row"><b>${e.name}</b><b>${s.equip[k] ? '<span class="good">Owned</span>' : money(e.cost)}</b></div><p class="dim">${e.text}</p>${s.equip[k] ? '' : btn('equip:' + k, 'Buy', { go: s.cash >= e.cost, off: s.cash < e.cost })}</div>`).join('') + Object.entries(UPGRADES).map(([k, u]) => { const full = sim.up(k) >= u.max; return `<div class="card"><div class="row"><b>${u.name}</b><span>${sim.up(k)} of ${u.max}</span></div><p class="dim">${u.text}</p>${btn('up:' + k, full ? 'Finished' : `Upgrade, ${money(sim.upCost(k))}`, { off: full || s.cash < sim.upCost(k) })}</div>`; }).join('')],
  };

  // ------------------------------------------------------------ what's selected
  const laneList = n => sim.at('lane', n), split = id => { const [t, n] = (id || '').split(':'); return { t, n: t === 'board' ? n : +n }; };
  const box = () => { const q = split(sel); return q.t === 'box' && sim.find(q.n); }, popup = () => !!tab || open;
  const mins = secs => `${Math.round(secs * MIN)} min`, dots = list => list.map(p => `<i class="dot" style="--c:${D[p.d].color}" title="${D[p.d].name}"></i>`).join('');
  const loose = () => sim.at('floor').filter(p => !p.job && stage.boxes.get(p.id)?.landed);
  function underWay() {
    return (s.contracts.length || s.trips.length ? '<h2>Under way</h2>' : '') + s.contracts.map(c => { const left = c.due - s.time; return `<div class="row line"><span>${esc(c.client)}, ${c.left} to deliver</span><b class="${left < 0 ? 'bad' : left < 60 ? 'amber' : ''}">${left < 0 ? 'Late' : clock(left)}</b></div>`; }).join('') + s.trips.map(t => `<div class="row line"><span>${CARRIERS[t.kind].name} on the road</span><b>${clock(t.secs - t.t)}</b></div>`).join('');
  }
  /** Where A goes when nothing is selected: the next useful thing to do. */
  function nextUp() {
    const f = loose(), ready = s.docks.findIndex((v, n) => v && !sim.cantSend(n)), lane = [...Array(sim.stage.lanes).keys()].find(n => laneList(n).some(p => !p.job));
    if (f.length) return 'box:' + f[0].id;
    const v = s.docks.findIndex(Boolean), free = s.docks.findIndex(v => !v);
    return ready >= 0 ? 'dock:' + ready : lane !== undefined && v >= 0 ? 'dock:' + v : lane !== undefined && free >= 0 ? 'dock:' + free : 'board:jobs';
  }
  function hintText() {
    if (stage.haul || stage.hauls.length) return 'Delivery coming in. Mind your feet.';
    const f = loose(), v = s.docks.find(Boolean);
    if (!s.contracts.length && !sim.at('floor').length) return 'Open Contracts and accept a job.';
    if (f.length) return s.delivered < 6 ? 'Pick a box and choose a lane. Keep each district in its own lane.' : '';
    if (s.delivered >= 6) return '';
    if (!v && !sim.at('lane').length) return stage.me.busy ? '' : s.trips.length ? 'On the road. Take another contract while you wait.' : '';
    return !v ? 'All sorted. Open a dock and call a vehicle.' : v.state === 'ready' ? 'Open the dock to load a lane, then send it.' : 'Courier on the way.';
  }
  /** One line saying what the cursor is on. */
  function caption() {
    const { t, n } = split(sel), p = box(), v = t === 'dock' && s.docks[n];
    if (t === 'box' && p) { const left = p.due - s.time; return `<b>${SIZES[p.size].name}</b> ${dots([p])} ${D[p.d].name}, ${p.kg} kg, <span class="${left < 0 ? 'bad' : left < 60 ? 'amber' : ''}">${left < 0 ? 'late' : clock(left)}</span>`; }
    if (t === 'lane') return `<b>Lane ${n + 1}</b> ${dots(laneList(n)) || 'empty'}`;
    if (t === 'dock') return v ? `<b>${CARRIERS[v.kind].name}</b> ${v.state === 'ready' ? `${volume(sim.at('dock', n))} of ${CARRIERS[v.kind].cap} full` : 'arriving'}` : `<b>Dock ${n + 1}</b> empty`;
    if (t === 'bay') return `<b>${s.rooms[n] ? ROOMS[s.rooms[n]].name : 'Empty room'}</b>${sim.overheated(n) && s.rooms[n] ? ' <span class="bad">too hot</span>' : ''}`;
    if (t === 'board') return `<b>${TABS[n][0]}</b>`;
    return '';
  }
  function menuFor() {
    const { t, n } = split(sel);
    if (t === 'box') {
      const p = box(), left = p.due - s.time, lanes = [...Array(sim.stage.lanes).keys()], ok = lanes.filter(i => !sim.cant(p, 'lane', i));
      const good = ok.find(i => laneList(i).length && laneList(i).every(q => q.d === p.d)) ?? ok.find(i => !laneList(i).length) ?? ok[0];
      return `<h2>${SIZES[p.size].name}</h2><p>${dots([p])} ${D[p.d].name}, ${p.kg} kg</p><p><b class="good">${money(p.pay)}</b> <span class="${left < 0 ? 'bad' : left < 60 ? 'amber' : 'dim'}">${left < 0 ? 'late' : clock(left) + ' left'}</span></p><div class="acts">${lanes.map(i => { const no = sim.cant(p, 'lane', i); return btn(`to:lane:${i}`, `Carry to lane ${i + 1} ${dots(laneList(i))}`, { off: !!no, go: i === good, why: no || '' }); }).join('')}${s.docks.map((v, i) => { if (!v) return ''; const no = sim.cant(p, 'dock', i); return btn(`to:dock:${i}`, `Load into the ${CARRIERS[v.kind].name.toLowerCase()}`, { off: !!no, why: no || '' }); }).join('')}</div>`;
    }
    if (t === 'dock') {
      const v = s.docks[n];
      if (!v) { // quotes for the fullest lane, so the right vehicle can be picked before it's called
        const lanes = [...Array(sim.stage.lanes).keys()].filter(i => laneList(i).length).sort((a, b) => volume(laneList(b)) - volume(laneList(a))), l = quote !== undefined && laneList(quote).length ? quote : lanes[0], list = l === undefined ? [] : laneList(l), best = list.length && sim.advise(list);
        return `<h2>Dock ${n + 1}</h2><p class="dim">${list.length ? `Call a vehicle. Prices are for lane ${l + 1}, ${list.length} box${list.length > 1 ? 'es' : ''}.` : 'Call a vehicle. Fill a lane first to compare prices.'}</p>${lanes.length > 1 ? `<div class="row">${lanes.map(i => btn('quote:' + i, 'Lane ' + (i + 1), { go: i === l })).join('')}</div>` : ''}<div class="quote">${sim.options().map(o => {
          const c = CARRIERS[o.kind], no = sim.cantCall(o.kind, o.fleet), load = []; for (const p of list) { if (!fits(o.kind, p.size) || volume(load) + SIZES[p.size].vol > c.cap) break; load.push(p); }
          const r = load.length && sim.route(o.kind, load, o), late = r && load.some((p, i) => s.time + 15 + r.stops[i] > p.due);
          return `<button data-act="call:${o.kind}:${o.fleet || ''}" class="${best && best.kind === o.kind && best.fleet === o.fleet ? 'best' : ''}" ${no ? 'disabled' : ''}><b>${o.owned ? c.own : c.name}</b>${no ? `<span class="bad">${no}</span>` : r ? `${money(r.cost)}, takes ${load.length} of ${list.length}<br><span class="${late ? 'bad' : 'dim'}">${late ? 'Would be late' : mins(r.secs)}</span>` : list.length ? '<span class="bad">First box is too big</span>' : `<span class="dim">Holds ${c.cap}, ${o.owned ? 'yours' : `${money(c.fee)} call-out`}</span>`}</button>`;
        }).join('')}</div>`;
      }
      const c = CARRIERS[v.kind], list = sim.at('dock', n), used = volume(list), no = sim.cantSend(n), r = list.length && sim.route(v.kind, list, v), best = r && sim.best(v.kind, list, v), coming = s.packages.filter(p => p.job?.to === 'dock' && p.job.n === n).length;
      const drv = s.crew.find(m => m.id === v.driver), full = [...Array(sim.stage.lanes).keys()].filter(i => laneList(i).some(p => !p.job));
      return `<h2>${v.owned ? c.own : c.name}</h2><div class="row"><span>${drv ? drv.name : `Dock ${n + 1}`}</span><b>${used} of ${c.cap} full${coming ? `, ${coming} coming` : ''}</b></div><div class="bar good"><i style="width:${used / c.cap * 100}%"></i></div>
        ${r ? `<p>${dots(list)} ${r.km.toFixed(1)} km, ${mins(r.secs)}, costs <b>${money(r.cost)}</b>${r.cost > best.cost ? `. <span class="amber">Best order would cost ${money(best.cost)}</span>` : list.length > 1 ? '. <span class="good">Best order</span>' : ''}</p>` : `<p class="dim">${v.state === 'ready' ? c.text : 'On its way.'}</p>`}
        <div class="acts">${full.map(i => btn(`load:${i}:${n}`, `Load lane ${i + 1} ${dots(laneList(i))}`, { off: v.state !== 'ready', go: !!no && !coming && i === full[0] })).join('')}${btn('send:' + n, 'Send it off', { go: !no, off: !!no, why: v.state === 'ready' && no ? no : '' })}${list.length || coming ? '' : btn('dismiss:' + n, 'Send away empty')}</div>`;
    }
    const list = laneList(n), ds = new Set(list.map(p => p.d));
    return `<h2>Lane ${n + 1}</h2><p>${list.length ? `Leaves in this order: ${dots(list)}${ds.size > 1 ? '. <span class="amber">Mixed districts cost more to deliver</span>' : ''}` : '<span class="dim">Empty. Carry a box here first.</span>'}</p><div class="acts">${s.docks.map((v, i) => v ? btn(`load:${n}:${i}`, `Load the ${CARRIERS[v.kind].name.toLowerCase()}`, { go: true, off: v.state !== 'ready' || !list.length }) : list.length ? btn(`dock:${i}:${n}`, `Call a vehicle to dock ${i + 1}`, { go: i === 0 }) : '').join('')}</div>`;
  }

  // ------------------------------------------------------------ actions
  function act(a) {
    const [k, x, y] = a.split(':'), n = +x;
    const ok = r => { sound(r ? 'pick' : 'bad'); return r; };
    if (k === 'take') { if (ok(sim.accept(n))) { tab = null; sel = null; } }
    else if (k === 'equip') { if (ok(sim.buyEquip(x))) toast(`${EQUIP[x].name} delivered`, 'good'); }
    else if (k === 'up') ok(sim.buyUp(x));
    else if (k === 'grow') { if (ok(sim.grow())) { tab = null; sel = null; open = false; } }
    else if (k === 'room') { if (ok(sim.setRoom(n, y))) { tab = null; slot = -1; } }
    else if (k === 'hire') { if (!ok(sim.hire(n))) toast('No room for another of those yet', 'amber'); }
    else if (k === 'raise') { sim.raise(n); ok(true); }
    else if (k === 'fire') { const m = s.crew.find(m => m.id === n); ask(`Let ${m.name} go?`, 'They won’t come back.', [['Let them go', () => sim.fire(n)], ['Keep them', () => {}]], 1); }
    else if (k === 'assign') ok(sim.assign(n, +y));
    else if (k === 'buy') ok(sim.buyVehicle(x));
    else if (['box', 'lane', 'dock', 'board', 'bay'].includes(k)) { // move the cursor there and open its menu
      view.skip(); watching = false; sel = `${k}:${x}`; quote = y ? +y : undefined; open = k !== 'board' && k !== 'bay'; tab = k === 'board' ? x : k === 'bay' ? 'build' : null; slot = k === 'bay' ? n : -1; $('panel').scrollTop = 0; sound('tap'); refresh(); return first();
    }
    else if (k === 'to') { const p = box(), no = p && stage.enqueue(p, x, +y); if (no) { toast(no, 'amber'); sound('bad'); } else { sound('pick'); const next = loose(); open = false; watching = true; sel = next.length ? 'box:' + (next.find(q => p && q.d === p.d) || next[0]).id : `${x}:${y}`; } }
    else if (k === 'quote') { quote = n; sound('tap'); }
    else if (k === 'call') { const d = sim.call(x, +y || undefined); if (ok(d >= 0)) { sel = 'dock:' + d; open = false; } }
    else if (k === 'load') { let c = 0, no; for (const p of laneList(n)) { if (p.job) continue; no = stage.enqueue(p, 'dock', +y); if (no) break; c++; } sound(c ? 'pick' : 'bad'); sel = 'dock:' + y; if (c) { open = false; watching = true; } else toast(no || 'Nothing to load', 'amber'); }
    else if (k === 'send') { if (ok(sim.send(n))) { const it = pick.list().find(i => i.id === 'dock:' + n); view.take(it.cam.p, 13, 4, .3, .2); sel = null; open = false; } }
    else if (k === 'dismiss') { sim.dismiss(n); sel = null; open = false; }
    else if (k === 'full') sys.full();
    else if (k === 'cinema') sys.cinema(true);
    else if (k === 'menu') menu();
    refresh();
  }
  /** esc: which option B, Escape, right-click or a click outside picks; none means it must be answered. */
  function ask(title, text, options, esc) {
    const m = $('modal'); m.innerHTML = `<div class="glass ${options.length > 6 ? 'many' : ''}" role="dialog" aria-modal="true"><h2>${title}</h2>${text.startsWith('<') ? text : `<p>${text}</p>`}${options.map(([l], i) => `<button class="btn ${i ? '' : 'go'}" data-i="${i}">${l}</button>`).join('')}</div>`; m.hidden = false;
    const choose = i => { m.hidden = true; m.onclick = null; leave = null; sound('tap'); options[i][1](); refresh(); };
    leave = esc === undefined ? null : () => choose(esc);
    m.onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(+b.dataset.i); else if (e.target === m) leave?.(); };
    m.querySelector('button').focus();
  }
  const help = () => ask('How it works', `<dl><dt>Accept</dt><dd>Contracts get dumped on your floor. Heavy boxes need lifting gear first.</dd><dt>Sort</dt><dd>Boxes leave a lane in the order they went in, and that’s the order the courier visits. Mixed lanes mean longer, dearer trips.</dd><dt>Ship</dt><dd>You pay for distance and time. Match the vehicle to the load.</dd><dt>Gamepad</dt><dd>Left stick or D-pad moves between boxes, lanes, docks and wall screens. A opens, B closes. L1 and R1 jump to the next kind. X sends, Y opens Contracts, right stick looks, triggers zoom.</dd><dt>Mouse</dt><dd>Click anything to open it. Right-click or click outside to close. Wheel steps through items, drag looks round.</dd><dt>Touch</dt><dd>Tap to open, swipe to move between items, pinch to zoom, two fingers to look round.</dd><dt>Keys</dt><dd>Arrows, Enter, Escape. F for fullscreen.</dd></dl>`, [['Back to work', () => {}]], 0);
  function menu() {
    const pw = sim.power(), go = k => [TABS[k][0], () => { sys.pause(false); act('board:' + k); }], time = `${String((20 + Math.floor((s.time % SHIFT) * MIN / 60)) % 24).padStart(2, '0')}:${String(Math.floor(s.time * MIN / 10) * 10 % 60).padStart(2, '0')}`;
    ask('Paused', `<p>Shift ${s.shift}, ${time}. ${s.delivered} delivered. Police trace ${Math.round(s.trace)}%.${s.stage ? ` Power ${pw.used} of ${pw.made}.` : ''}</p>`, [['Back to work', () => sys.pause(false)], ...Object.keys(TABS).map(go), [sys.isFull() ? 'Leave fullscreen' : 'Fullscreen', () => { sys.pause(false); sys.full(); }], ['Cinema view', () => { sys.pause(false); sys.cinema(true); }], ['How it works', () => { sys.pause(false); help(); }], [`Graphics: ${sys.quality()}`, () => { sys.nextQuality(); menu(); }], [sys.muted() ? 'Sound: off' : 'Sound: on', () => { sys.mute(); menu(); }], ['Start again from nothing', () => ask('Erase everything?', 'Your company, crew and money will be gone.', [['Keep playing', () => sys.pause(false)], ['Erase and restart', () => sys.reset()]], 0)]], 0); sys.pause(true);
  }
  function trouble() { const e = s.event, t = s.trips.find(t => t.id === e.trip); ask(e.kind === 'ambush' ? 'Ambush' : 'Police scan', `<p>${e.kind === 'ambush' ? 'A gang has blocked the road' : 'A patrol wants to scan the cargo'}. Your ${CARRIERS[t.kind].name.toLowerCase()} has ${sim.at('trip', t.id).length} boxes aboard.</p>`, sim.choices(e).map(([k, l]) => [l, () => { if (s.event === e) sim.answer(k); }])); sound('alarm'); }

  // ------------------------------------------------------------ keeping screen, camera and cursor together
  function refresh() {
    items = pick.list();
    let it = items.find(i => i.id === sel); if (sel && !it) { sel = null; open = false; } if (it) last = it.c;
    if (watching && !stage.me.busy && !stage.queue.length) watching = false;
    view.visit(watching ? { key: 'me', follow: true, dist: 7.5, yaw: .35, pitch: .17 } : it ? { key: sel, ...it.cam } : null); view.side = popup() ? 1 : 0;
    const c = s.contracts.reduce((a, c) => !a || c.due < a.due ? c : a, null), left = c && c.due - s.time;
    put($('money'), `<b class="${s.cash < 0 ? 'bad' : ''}">${money(s.cash)}</b>${c ? `<span class="${left < 0 ? 'bad' : left < 60 ? 'amber' : ''}">${c.left} to deliver, ${left < 0 ? 'late' : clock(left)}</span>` : ''}${s.storm ? '<span class="amber">Storm, drones grounded</span>' : ''}`);
    if (!popup() && $('panel').contains(document.activeElement)) document.activeElement.blur(); $('panel').hidden = !popup(); if (tab) put($('panel'), TABS[tab][1]()); else if (open) put($('panel'), menuFor());
    const h = popup() ? '' : watching ? '' : sel ? `${caption()}<kbd>${pad ? 'A' : 'Open'}</kbd>` : hintText(); $('caption').hidden = !h; put($('caption'), h);
  }
  // never rest the cursor on sending a vehicle away
  function first() { const p = $('panel'); (p.querySelector('.go:not(:disabled), .best:not(:disabled)') || p.querySelector('button:not(:disabled):not([data-act^="dismiss"])'))?.focus({ preventScroll: true }); }
  function close() { if (!popup()) return false; tab = null; open = false; document.activeElement?.blur(); sound('tap'); refresh(); return true; }
  document.addEventListener('click', e => { if (pad && e.detail) setPad(false); if (e.target.closest('#hud > .icons')) document.activeElement.blur(); const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act); });

  // ------------------------------------------------------------ gamepad and keys
  function setPad(v) { pad = v; document.body.classList.toggle('pad', v); }
  const focusable = () => [...document.querySelectorAll(!$('modal').hidden ? '#modal button' : !$('title').classList.contains('out') ? '#title button' : '#panel button:not(:disabled)')].filter(e => e.offsetParent !== null);
  const inWorld = () => $('modal').hidden && $('title').classList.contains('out') && !popup();
  /** Put the cursor on an item, or bring back the one it was on if you were watching the work. */
  function point(find) { view.skip(); items = pick.list(); const it = watching && sel ? null : find(items); watching = false; if (it) sel = it.id; sound('tap'); refresh(); }
  function go(dx, dy) {
    if (inWorld()) return point(all => sel ? steer(all, last, dx, dy) : all.find(i => i.id === nextUp()));
    const all = focusable(), a = document.activeElement; if (!all.length) return;
    if (!all.includes(a)) return (all.find(e => e.classList.contains('go')) || all[0]).focus();
    const r = a.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; let win = null, bs = 1e9;
    for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.x + q.width / 2 - x, ey = q.y + q.height / 2 - y, along = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 6) continue; const sc = along + off * 2.2; if (sc < bs) { bs = sc; win = e; } }
    if (win) { win.focus(); win.scrollIntoView({ block: 'nearest' }); sound('tap'); }
  }
  function back() { if (!$('modal').hidden) return leave?.(); if (sys.inCinema()) return sys.cinema(false); if (close()) return; if (sel || watching) { sel = null; watching = false; view.skip(); sound('tap'); refresh(); } }
  const press = () => { if (inWorld()) act(sel || nextUp()); else { const a = document.activeElement; if (a?.tagName === 'BUTTON' && focusable().includes(a)) a.click(); else go(0, 1); } };
  const quickSend = () => { const n = s.docks.findIndex((v, i) => v && !sim.cantSend(i)); if (n >= 0) act('send:' + n); };
  const order = Object.keys(TABS), was = {}; let held = 0;
  function gamepad(dt) {
    const g = [...(navigator.getGamepads?.() || [])].find(g => g?.connected); if (!g) return;
    const down = i => g.buttons[i]?.pressed, hit = i => { const d = down(i), r = d && !was[i]; was[i] = d; return r; };
    const X = (Math.abs(g.axes[0]) > .5 ? Math.sign(g.axes[0]) : 0) || (down(15) ? 1 : down(14) ? -1 : 0), Y = (Math.abs(g.axes[1]) > .5 ? Math.sign(g.axes[1]) : 0) || (down(13) ? 1 : down(12) ? -1 : 0);
    if ((X || Y) || g.buttons.some(b => b.pressed)) { if (!pad) setPad(true); if (sys.inCinema() && (X || Y || down(0) || down(9))) sys.cinema(false); }
    if (X || Y) { if (held <= 0) { Math.abs(X) && Math.abs(g.axes[0] || 1) >= Math.abs(g.axes[1] || 0) ? go(X, 0) : go(0, Y || 0); held = held === 0 ? .32 : .13; } else held = Math.max(.0001, held - dt); if (held === .0001) held = -1; } else held = 0;
    if (hit(0)) sys.inCinema() || press();
    if (hit(1)) back(); if (hit(2)) quickSend(); if (hit(3) && (inWorld() || popup())) { if (tab === 'jobs') close(); else act('board:jobs'); } if (hit(9)) $('modal').hidden && act('menu'); if (hit(8)) sys.cinema(!sys.inCinema());
    for (const [i, d] of [[4, -1], [5, 1]]) if (hit(i)) { if (tab) act('board:' + order[(order.indexOf(tab) + d + order.length) % order.length]); else if (inWorld()) point(all => jump(all, sel, d)); }
    const rx = Math.abs(g.axes[2]) > .15 ? g.axes[2] : 0, ry = Math.abs(g.axes[3]) > .15 ? g.axes[3] : 0; if (rx || ry) view.drag(-rx * dt * 520, ry * dt * 380);
    const z = (g.buttons[7]?.value || 0) - (g.buttons[6]?.value || 0); if (Math.abs(z) > .1) view.zoom(z * dt * 1.2);
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows) { e.preventDefault(); setPad(true); go(...arrows); } else if (e.key === 'Escape') { if (!$('modal').hidden || popup() || sel || sys.inCinema()) back(); else if (inWorld()) menu(); }
    else if (e.key === 'Enter' && inWorld() && !e.repeat) { e.preventDefault(); press(); } else if (e.key === 'f') sys.full(); else if (!$('title').classList.contains('out') || !$('modal').hidden) return;
    else if (/^[1-5]$/.test(e.key) && !e.repeat) act('board:' + order[e.key - 1]); else if (e.key === 'c') sys.cinema(!sys.inCinema()); else if (e.key === 'x') quickSend();
  });

  return { refresh, toast, ask, act, back, close, go, gamepad, trouble, help, menu, popup, step: d => inWorld() && point(all => cycle(all, sel, d)), get marked() { return popup() || watching ? open && items.find(i => i.id === sel) : items.find(i => i.id === sel); }, closeEvent() { if (!s.event && $('modal').querySelector('h2')?.textContent.match(/^(Ambush|Police scan)$/)) { $('modal').hidden = true; leave = null; } } };
}

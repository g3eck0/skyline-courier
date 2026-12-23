import test from 'node:test';
import assert from 'node:assert/strict';

const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const { createCloud, usable } = await import('./cloud.js');
const save = { packages: [], offers: [], cash: 5, seen: 100 };

test('a player gets an id and a name once, and works without a cloud', async () => {
  const c = createCloud('', ''); assert.match(c.id, /^[0-9a-f]{32}$/); assert.match(c.name, /^Courier [0-9A-F]{4}$/);
  assert.ok(c.rename('  Dan\n the  courier with a very long name ')); assert.equal(c.name, 'Dan the courier with a v'); assert.equal(c.rename('  '), false);
  assert.equal(createCloud('', '').id, c.id); assert.equal(createCloud('', '').name, c.name);
  assert.equal(await c.push(save, {}), false); assert.equal(await c.pull(), null); assert.equal(await c.use(c.code), null);
});

test('saves go up and come back, and failures are reported instead of thrown', async () => {
  const db = {}; let down = false;
  const server = async (url, { body, headers }) => {
    if (down) throw new TypeError('offline'); assert.equal(headers.apikey, 'k'); assert.ok(!headers.Authorization); const b = JSON.parse(body), row = db[b.p_id], mine = row?.secret === b.p_secret;
    const out = url.endsWith('night_shift_load') ? (mine ? { name: row.name, save: row.save, seen: row.seen } : null) : row && !mine ? 'refused' : row && row.seen > b.p_seen ? 'older' : (db[b.p_id] = { secret: b.p_secret, name: b.p_name, save: b.p_save, seen: b.p_seen }, 'ok');
    return { ok: true, json: async () => out };
  };
  const a = createCloud('https://x.test/', 'k', server); assert.ok(await a.push(save, {})); assert.equal((await a.pull()).save.cash, 5);
  assert.equal(await a.push({ ...save, seen: 50 }, {}), false); assert.match(a.state.error, /newer/);
  const code = a.code; delete store['night-shift-player']; const b = createCloud('https://x.test', 'k', server); assert.notEqual(b.id, a.id);
  assert.equal(await b.use('nonsense'), null); assert.equal(await b.use(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')), null); assert.notEqual(b.id, a.id);
  assert.equal((await b.use(code)).save.cash, 5); assert.equal(b.id, a.id);
  down = true; assert.equal(await b.push(save, {}), false); assert.equal(b.state.error, 'No connection');
});

test('a save with markup or missing parts is refused', () => {
  assert.ok(usable({ ...save, contracts: [{ client: 'Ohm & Daughters' }] })); assert.ok(!usable({ ...save, contracts: [{ client: '<img onerror=x>' }] })); assert.ok(!usable({ ...save, crew: [{ id: '1" onclick="x' }] })); assert.ok(!usable({ cash: 1 })); assert.ok(!usable(null));
});

// Who is playing, and their save in the cloud. The id names the player; the secret proves it's them. Nothing personal is stored.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const KEY = 'night-shift-player', HEX = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
const valid = p => p && /^[0-9a-f]{32}$/.test(p.id) && /^[0-9a-f]{48}$/.test(p.secret) && typeof p.name === 'string';
/** A save from outside is only used if it looks like one and holds no markup. */
export const usable = s => Array.isArray(s?.packages) && Array.isArray(s.offers) && Number.isFinite(s.seen) && Number.isFinite(s.cash) && !/[<>]|\\"/.test(JSON.stringify(s));
export const cleanName = s => String(s).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
const keep = p => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: this player lasts as long as the page */ } };

export function createCloud(url = SUPABASE_URL, key = SUPABASE_KEY, ask = (...a) => fetch(...a)) {
  let me; try { me = JSON.parse(localStorage.getItem(KEY)); } catch { /* damaged or private */ }
  if (!valid(me)) { const id = HEX(16); me = { id, secret: HEX(24), name: `Courier ${id.slice(0, 4).toUpperCase()}` }; keep(me); }
  const on = !!(url && key), state = { at: 0, error: '' };
  async function call(fn, body, more) {
    const r = await ask(`${url.replace(/\/+$/, '')}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000), ...more });
    if (!r.ok) throw new Error(`Cloud save failed (${r.status})`);
    return r.json();
  }
  return {
    on, state, get id() { return me.id; }, get name() { return me.name; },
    rename(n) { n = cleanName(n); if (!n) return false; me.name = n; keep(me); return true; },
    /** For moving to another device. Whoever has this code has the save. */
    get code() { return `${me.id}-${me.secret}`; },
    /** The save behind a code, or null. Only then does this device become that player. */
    async use(code) {
      const [id, secret] = String(code).trim().toLowerCase().split('-'), p = { id, secret, name: '' }; if (!on || !valid(p)) return null;
      const got = await call('night_shift_load', { p_id: id, p_secret: secret }); if (!got?.save) return null;
      me = { ...p, name: cleanName(got.name) || 'Courier' }; keep(me); return got;
    },
    async pull() { if (!on) return null; const got = await call('night_shift_load', { p_id: me.id, p_secret: me.secret }); if (got?.name) { me.name = cleanName(got.name) || me.name; keep(me); } return got; },
    async push(save, settings, leaving = false) {
      if (!on) return false;
      try {
        const said = await call('night_shift_save', { p_id: me.id, p_secret: me.secret, p_name: me.name, p_save: save, p_settings: settings, p_seen: save.seen }, leaving && JSON.stringify(save).length < 6e4 ? { keepalive: true } : {});
        if (said !== 'ok') throw new Error(said === 'older' ? 'A newer save exists from another device' : 'The cloud refused this save');
        state.at = Date.now(); state.error = ''; return true;
      } catch (e) { state.error = e.name === 'TimeoutError' || e instanceof TypeError ? 'No connection' : e.message; return false; }
    },
  };
}

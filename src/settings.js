// Graphics and sound choices, kept apart from the game so starting again doesn't lose them.
const KEY = 'night-shift-settings', FRESH = { gfx: null, effects: 3, music: 3, weather: 3 };
const ok = { gfx: v => v === null || [0, 1, 2].includes(v), effects: v => Number.isInteger(v) && v >= 0 && v <= 4 }; ok.music = ok.weather = ok.effects;
export const settings = { ...FRESH };
export function adopt(o) { for (const k in FRESH) if (o && k in o && ok[k](o[k])) settings[k] = o[k]; }
try { adopt(JSON.parse(localStorage.getItem(KEY))); } catch { /* private mode or damaged */ }
export function choose(k, v) { settings[k] = v; try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } }

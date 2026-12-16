// Feature flags – the SERVER decides. Each flag is on when its Vercel variable forces it ('1'), or the admin switched it on
// (Redis key, set only through POST /api/flags with the admin password); the variable set to '0' forces it OFF.
// Anything else / Redis unreachable = OFF. A browser setting can only turn a flag off for that browser – never on.
//   pe2    – PLANNING ENGINE 2.0       PE2_ENABLED      flag:pe2
//   voice2 – VOICE ENGINE 2.0           VOICE_V2_ENABLED flag:voice2   (independent of PE2)
import { redis } from './_redis.js';
const FLAGS = { pe2:{ env:'PE2_ENABLED', key:'flag:pe2' }, voice2:{ env:'VOICE_V2_ENABLED', key:'flag:voice2' } };
const cache = {};
export const flagForced = (name) => { const v = process.env[FLAGS[name].env]; return v === '1' ? 'on' : v === '0' ? 'off' : null; };
export async function flagEnabled(name) {
  const f = flagForced(name); if (f) return f === 'on';
  const c = cache[name]; if (c && Date.now() - c.t < 5000) return c.v;
  let v = false; try { v = (await redis(['GET', FLAGS[name].key])) === '1'; } catch { v = false; }
  cache[name] = { v, t:Date.now() }; return v;
}
export async function setFlag(name, on) { await redis(['SET', FLAGS[name].key, on ? '1' : '0']); cache[name] = { v:!!on, t:Date.now() }; }
export const FLAG_NAMES = Object.keys(FLAGS);
// PE2 (Phase 0–2 names kept)
export const pe2Enabled = () => flagEnabled('pe2');
export const setPe2 = (on) => setFlag('pe2', on);
export const pe2Forced = () => flagForced('pe2');
export const voice2Enabled = () => flagEnabled('voice2');

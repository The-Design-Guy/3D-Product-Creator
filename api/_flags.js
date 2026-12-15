// PE2 flag – the SERVER decides. On when: PE2_ENABLED=1 in Vercel (forces it on), or the admin switched it on (Redis key
// flag:pe2 = '1', set only through POST /api/flags with the admin password). PE2_ENABLED=0 forces it OFF whatever Redis says.
// Anything else / Redis unreachable = OFF. A browser setting can only turn PE2 off for that browser – never on.
import { redis } from './_redis.js';
let cache = { v:false, t:0 };
export async function pe2Enabled() {
  if (process.env.PE2_ENABLED === '1') return true;
  if (process.env.PE2_ENABLED === '0') return false;
  if (Date.now() - cache.t < 5000) return cache.v;
  let v = false; try { v = (await redis(['GET', 'flag:pe2'])) === '1'; } catch { v = false; }
  cache = { v, t:Date.now() }; return v;
}
export async function setPe2(on) { await redis(['SET', 'flag:pe2', on ? '1' : '0']); cache = { v:!!on, t:Date.now() }; }
export const pe2Forced = () => process.env.PE2_ENABLED === '1' ? 'on' : process.env.PE2_ENABLED === '0' ? 'off' : null;

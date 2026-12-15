// Feature flags – the SERVER is the authority. The page only reads them.
//   GET               → { pe2:boolean, forced:'on'|'off'|null }
//   POST { pe2:bool } (admin) → turns PE2 on / off for the whole site (Redis flag:pe2). PE2_ENABLED=1 / 0 in Vercel overrides it.
// PE2 = PLANNING ENGINE 2.0. Off by default. A browser setting can only turn PE2 OFF locally – never on, never past a server check.
import { isAdmin } from './_auth.js';
import { pe2Enabled, setPe2, pe2Forced } from './_flags.js';
export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ pe2:await pe2Enabled(), forced:pe2Forced() });
  if (req.method === 'POST') {
    if (!isAdmin(req)) return res.status(401).json({ error:'נדרש מצב ניהול' });
    if (pe2Forced()) return res.status(409).json({ error:`PE2 נקבע ב-Vercel (PE2_ENABLED=${process.env.PE2_ENABLED}) – שנו שם` });
    try { await setPe2(req.body && req.body.pe2 === true); } catch (e) { return res.status(500).json({ error:'Redis: ' + e.message }); }
    return res.status(200).json({ pe2:await pe2Enabled(), forced:null });
  }
  return res.status(405).json({ error:'method not allowed' });
}

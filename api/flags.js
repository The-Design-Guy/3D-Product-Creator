// Feature flags – the SERVER is the authority. The page only reads them.
//   GET → { pe2, forced, voice2, voice2Forced }     forced / voice2Forced: 'on' | 'off' | null (set in Vercel)
//   POST { pe2:bool } or { voice2:bool } (admin) → switches that flag for the whole site (Redis). A Vercel variable overrides it.
// PE2 = PLANNING ENGINE 2.0, VOICE2 = VOICE ENGINE 2.0 – independent of each other, both off by default.
import { isAdmin } from './_auth.js';
import { flagEnabled, setFlag, flagForced } from './_flags.js';
const state = async () => ({ pe2:await flagEnabled('pe2'), forced:flagForced('pe2'), voice2:await flagEnabled('voice2'), voice2Forced:flagForced('voice2') });
export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method === 'GET') return res.status(200).json(await state());
  if (req.method === 'POST') {
    if (!isAdmin(req)) return res.status(401).json({ error:'נדרש מצב ניהול' });
    const name = req.body && typeof req.body.voice2 === 'boolean' ? 'voice2' : 'pe2';
    if (flagForced(name)) return res.status(409).json({ error:`${name === 'pe2' ? 'PE2' : 'VOICE2'} נקבע ב-Vercel – שנו שם` });
    try { await setFlag(name, req.body && req.body[name] === true); } catch (e) { return res.status(500).json({ error:'Redis: ' + e.message }); }
    return res.status(200).json(await state());
  }
  return res.status(405).json({ error:'method not allowed' });
}

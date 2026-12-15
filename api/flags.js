// Feature flags – the SERVER is the authority (Vercel environment variables). The page only reads them.
// GET → { pe2:boolean }   PE2 = PLANNING ENGINE 2.0 (PE2_ENABLED=1 in Vercel turns it on; anything else = off)
// A browser setting can only turn PE2 OFF locally for UI checks – never on, and never past any server check.
export default function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error:'method not allowed' });
  return res.status(200).json({ pe2:process.env.PE2_ENABLED === '1' });
}

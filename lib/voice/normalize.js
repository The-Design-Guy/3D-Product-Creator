// VOICE ENGINE 2.0 – reading a transcript (Hebrew, English or mixed) WITHOUT changing what was said.
// The raw transcript is always kept. The normalized one only fixes the spelling of known product names, spacing and the way units
// are written. Quantities, dimensions, negation and which object is meant are NEVER rewritten – they are extracted and reported,
// and every change is listed.
import { matchFamilies, normText, REGISTRY, MODEL_NUMBERS } from './registry.js';

// ---- numbers as words (Hebrew – both genders, construct forms – and English)
const HE_NUM = { 'אפס':0, 'אחד':1, 'אחת':1, 'שניים':2, 'שתיים':2, 'שתים':2, 'שני':2, 'שתי':2, 'שלוש':3, 'שלושה':3, 'שלש':3, 'שלשה':3, 'שלושת':3, 'ארבע':4, 'ארבעה':4, 'ארבעת':4,
  'חמש':5, 'חמישה':5, 'חמשת':5, 'שש':6, 'שישה':6, 'ששה':6, 'ששת':6, 'שבע':7, 'שבעה':7, 'שבעת':7, 'שמונה':8, 'שמונת':8, 'תשע':9, 'תשעה':9, 'תשעת':9, 'עשר':10, 'עשרה':10, 'עשרת':10,
  'עשרים':20, 'שלושים':30, 'ארבעים':40, 'חמישים':50, 'שישים':60, 'שבעים':70, 'שמונים':80, 'תשעים':90, 'מאה':100, 'מאתיים':200, 'אלף':1000 };
const EN_NUM = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19,
  twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90, hundred:100, thousand:1000, a:1, an:1, single:1, couple:2 };
const HE_TEEN = { 'אחת עשרה':11, 'אחד עשר':11, 'שתים עשרה':12, 'שנים עשר':12, 'שלוש עשרה':13, 'שלושה עשר':13, 'ארבע עשרה':14, 'ארבעה עשר':14, 'חמש עשרה':15, 'חמישה עשר':15 };
// one token (with a Hebrew prefix ו/ה/ב/ל/מ/ש stripped) → number | null
function wordNum(w) {
  const t = w.replace(/^[והבלמש](?=[א-ת]{2,})/, '');
  if (/^\d+(?:[.,]\d+)?$/.test(w)) return +w.replace(',', '.');
  if (HE_NUM[w] !== undefined) return HE_NUM[w]; if (HE_NUM[t] !== undefined) return HE_NUM[t];
  const e = w.toLowerCase(); if (EN_NUM[e] !== undefined && e !== 'a' && e !== 'an') return EN_NUM[e];
  return null;
}
// a number phrase starting at token i → { value, len } (e.g. "עשרים ושלוש", "twenty three", "one point five", "שתיים וחצי", "1.5")
export function readNumber(tokens, i) {
  const two = tokens.slice(i, i + 2).join(' '); if (HE_TEEN[two]) return { value:HE_TEEN[two], len:2 };
  let v = wordNum(tokens[i]); if (v === null) return null; let len = 1;
  const nx = tokens[i + 1];
  if (v >= 20 && v < 100 && nx) { const u = wordNum(nx.replace(/^ו/, '')) ?? wordNum(nx); if (u !== null && u > 0 && u < 10 && (/^ו/.test(nx) || /^[a-z]/i.test(nx))) { v += u; len = 2; } }
  if (v === 100 && nx) { const u = wordNum(nx.replace(/^ו/, '')); if (u !== null && u < 100) { v += u; len = 2; } }
  const p = tokens[i + len];
  if (p && /^(point|נקודה)$/.test(p) && tokens[i + len + 1] !== undefined) { const d = wordNum(tokens[i + len + 1]); if (d !== null) { v = +`${Math.floor(v)}.${d}`; len += 2; } }
  if (p && /^(וחצי|and)$/.test(p)) { if (p === 'וחצי') { v += 0.5; len += 1; } else if (/^(a|one)$/.test(tokens[i + len + 1] || '') && /^half$/.test(tokens[i + len + 2] || '')) { v += 0.5; len += 3; } }
  return { value:v, len };
}
// ---- units
const UNIT = [[/^(מ"מ|ממ|מילימטר|מילימטרים|mm|millimeter|millimeters|millimetre|millimetres)$/, 1, 'mm'], [/^(ס"מ|סמ|סנטימטר|סנטימטרים|סנטים|cm|centimeter|centimeters|centimetre|centimetres)$/, 10, 'cm'],
  [/^(מטר|מטרים|מ'|m|meter|meters|metre|metres)$/, 1000, 'm'], [/^(אינץ'|אינץ|inch|inches|in|")$/, 25.4, 'in']];
const unitOf = (w) => { const s = String(w || '').toLowerCase(); for (const [re, f, u] of UNIT) if (re.test(s)) return { f, u }; return null; };
const tokenize = (s) => String(s || '').replace(/(?<!\d)[.!?;:](?!\d)|[.!?;:](?=\s|$)/g, ' ').replace(/([0-9])(ס"מ|מ"מ|cm|mm|m)\b/gi, '$1 $2').replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
// dimension words: which dimension a number is
const DIM = [[/^(רוחב|ברוחב|wide|width)$/, 'width'], [/^(עומק|בעומק|deep|depth)$/, 'depth'], [/^(גובה|בגובה|high|tall|height)$/, 'height'], [/^(אורך|באורך|long|length)$/, 'length']];
const dimOf = (w) => { for (const [re, d] of DIM) if (re.test(String(w || '').toLowerCase())) return d; return null; };

export function readMeasurements(text) {
  const T = tokenize(text), out = [];
  for (let i = 0; i < T.length; i++) {
    const n = readNumber(T, i); if (!n) continue;
    const u = unitOf(T[i + n.len]);
    const nextW = T[i + n.len + (u ? 1 : 0)], afterEn = /^[a-z]/i.test(nextW || '') ? dimOf(nextW) : null;     // English: "122 wide"; Hebrew: "ברוחב 122"
    const dim = afterEn || dimOf(T[i - 1]) || (/^[a-z]/i.test(T[i - 2] || '') ? null : dimOf(T[i - 2]));
    if (u) out.push({ value:n.value, unit:u.u, mm:Math.round(n.value * u.f), dim, at:i, text:T.slice(i, i + n.len + 1).join(' ') });
    else if (dim) out.push({ value:n.value, unit:null, mm:null, dim, at:i, text:T.slice(i, i + n.len).join(' '), ambiguousUnit:true });
    i += n.len - 1 + (u ? 1 : 0);
  }
  return out;
}
// ---- quantities and model numbers around a product name: "ארבעה רב תא שש" = 4 × model 6, "add four Rav Ta six units" = the same
export function readProductMentions(text) {
  const raw = ' ' + normText(text) + ' ', fam = matchFamilies(text), out = [];
  let floor = 0;                                                       // what the previous name (and its model number) already used
  for (const m of fam) {
    const tk = (x) => x.trim().split(' ').map(w => w.replace(/^["'(]+|[.,;:!?"')]+$/g, '')).filter(Boolean);     // "שש," is a number
    const before = tk(raw.slice(floor, m.at + 1)), after = tk(raw.slice(m.at + 1 + m.alias.length + 1));
    let qty = null, model = null;
    for (let k = before.length - 1; k >= Math.max(0, before.length - 4); k--) { const n = readNumber(before, k); if (!n) continue;     // "שלוש עגלות סלוס": one word may sit between
      const gap = before.length - (k + n.len); if (gap <= 1 && !(gap === 1 && (readNumber(before, k + n.len) || unitOf(before[k + n.len])))) { qty = n.value; } break; }
    const mn = m.ids.length === 1 ? MODEL_NUMBERS[m.ids[0]] : null;
    if (mn && after.length) { const n = readNumber(after, 0); if (n && mn.values.includes(n.value) && !unitOf(after[n.len])) model = n.value; }
    if (qty === null && after.length) { const n = readNumber(after, 0); if (n && !mn && /^(units?|יחידות|pcs|יח)$/.test(after[n.len] || '')) qty = n.value; }
    floor = m.at + 1 + m.alias.length + 1; if (model !== null) { const n = readNumber(after, 0); floor += after.slice(0, n.len).join(' ').length + 1; }
    out.push({ family:m.ids.length === 1 ? m.ids[0] : null, candidates:m.ids, ambiguous:m.ambiguous, alias:m.alias, quantity:qty, model, at:m.at });
  }
  return out;
}
// ---- negation ("don't add", "אין צורך", "לא צריך") and self-repair ("לא, בעצם 20", "actually only two")
const NEG = [/\b(don'?t|do not|never|no need to|without adding)\b/i, /(^|\s)(אל ת|אין לי צורך|אין צורך|לא צריך|בלי להוסיף|אל תוסיף)/];
const REPAIR = [/(^|\s)(לא,?\s*בעצם|בעצם|רגע,?\s*לא|לא לא|תתקן|סליחה)(\s|$)/, /\b(actually|i mean|no wait|sorry|correction)\b/i];
export const hasNegation = (t) => NEG.some(re => re.test(t));
export const hasRepair = (t) => REPAIR.some(re => re.test(t));
const LANG = (t) => { const he = (t.match(/[א-ת]/g) || []).length, en = (t.match(/[a-z]/gi) || []).length; return he && en ? 'mixed' : he ? 'he' : en ? 'en' : 'none'; };

// ---- the whole reading. Never rewrites numbers, units, negation or identity.
export function readTranscript(raw) {
  const text = String(raw || '').trim(), changes = [];
  // the only rewrites: the canonical spelling of an unambiguous product name, and spacing
  let normalized = text.replace(/\s+/g, ' ');
  for (const m of matchFamilies(text)) if (!m.ambiguous) { const f = REGISTRY.families.find(x => x.id === m.ids[0]);
    const canon = /[א-ת]/.test(m.alias) ? f.names.he.split(' / ')[0] : f.names.en; const re = new RegExp(m.alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s\\-]*'), 'i');
    if (canon && normText(canon) !== m.alias && /^(רבתא|פור טיס|for tis)$/.test(m.alias)) { const before = normalized; normalized = normalized.replace(re, canon); if (before !== normalized) changes.push({ from:m.alias, to:canon, why:'known product name spelling' }); } }
  return { raw:text, normalized, changes, language:LANG(text), products:readProductMentions(text), measurements:readMeasurements(text), negation:hasNegation(text), repair:hasRepair(text) };
}

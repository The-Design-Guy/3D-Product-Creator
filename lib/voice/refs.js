// VOICE ENGINE 2.0 – V1.1: which EXISTING scene items a sentence refers to, resolved here against the WHOLE scene (any size),
// so a big scene never depends on what fits in the interpreter's prompt. Pure – no DOM.
//   "תזיז את KING 3", "move rav ta twelve", "תבחר את מחסן ציוד 7" → the item(s) with that name / family + number.
import { matchFamilies, normText } from './registry.js';
import { readNumber } from './normalize.js';

const clean = (w) => w.replace(/^["'(]+|[.,;:!?"')]+$/g, '');
// number words → digits ("קינג שלוש" → "קינג 3", "rav ta twelve" → "rav ta 12"); nothing else changes
export function digitize(text) {
  const t = normText(text).split(' ').map(clean).filter(Boolean), out = [];
  for (let i = 0; i < t.length;) { const n = /^\d+(\.\d+)?$/.test(t[i]) ? null : readNumber(t, i);
    if (n && n.value !== null && Number.isFinite(n.value)) { let v = n.value, len = n.len;
      if (v > 0 && v < 10 && t[i + len] === 'hundred') { v *= 100; len++;                     // "one hundred and eighty" → 180
        const j = t[i + len] === 'and' ? i + len + 1 : i + len, m = t[j] !== undefined && !/^\d/.test(t[j]) ? readNumber(t, j) : null;
        if (m && m.value < 100) { v += m.value; len = j - i + m.len; } }
      out.push(String(v)); i += len; } else { out.push(t[i]); i++; } }
  return out.join(' ');
}
// items: [{ id, name, type }] – the whole scene. → { refs:[{ phrase, ids, how }], ids:[unique ids] }
export function resolveRefs(text, items) {
  const d = ' ' + digitize(text) + ' ', refs = [], seen = new Set(), missing = [];
  const add = (phrase, ids, how) => { const k = phrase + '|' + ids.join(','); if (seen.has(k) || !ids.length) return; seen.add(k); refs.push({ phrase, ids, how }); };
  // 1. a full item name said as it is ("KING 3", "מחסן ציוד 7" – also user-renamed items)
  const byName = new Map();
  for (const it of items) { const n = digitize(it.name || ''); if (n.length < 2) continue; (byName.get(n) || byName.set(n, []).get(n)).push(it.id); }
  const names = [...byName.keys()].sort((a, b) => b.length - a.length), used = [];
  for (const n of names) { let i = d.indexOf(' ' + n + ' ');
    while (i >= 0) { const a = i + 1, b = a + n.length; if (!used.some(([x, y]) => a < y && b > x)) { used.push([a, b]); add(n, byName.get(n), 'name'); } i = d.indexOf(' ' + n + ' ', i + 1); } }
  // 2. a family + a number ("קינג 3", "rav ta 12") → the family's item number N (its name ends with N)
  for (const m of matchFamilies(d)) {
    const after = d.slice(m.at + 1 + m.alias.length).trim().split(' ')[0];
    if (!/^\d+$/.test(after)) continue;
    const at = d.indexOf(m.alias, m.at); if (used.some(([x, y]) => at >= x && at < y)) continue;      // already part of a full name
    const ids = items.filter(it => m.ids.includes(it.type) && new RegExp(`(^|\\s)${after}$`).test(digitize(it.name || ''))).map(it => it.id);
    if (ids.length) add(`${m.alias} ${after}`, ids, 'family+number'); else missing.push(`${m.alias} ${after}`);
  }
  return { refs, missing, ids:[...new Set(refs.flatMap(r => r.ids))] };
}
// the order items are sent to the interpreter in: what the sentence names, the selection, the newest – then the rest
export function orderForPrompt(items, { mentioned = [], selected = null, recent = 12 } = {}) {
  const pri = new Map(); mentioned.forEach((id, k) => pri.set(id, k)); if (selected !== null && !pri.has(selected)) pri.set(selected, 1000);
  const newest = [...items].sort((a, b) => b.id - a.id).slice(0, recent).map(i => i.id); newest.forEach((id, k) => { if (!pri.has(id)) pri.set(id, 2000 + k); });
  return [...items].sort((a, b) => (pri.has(a.id) ? pri.get(a.id) : 1e9 + a.id) - (pri.has(b.id) ? pri.get(b.id) : 1e9 + b.id));
}

// VOICE ENGINE 2.0 – V1 guards against a WRONG command (pure; the page runs them before anything changes in the scene).
// What the user SAID (readTranscript) is compared with what the interpreter PROPOSED (scene ops). Anything that would silently
// change the request – another quantity, another model, another size, a capped count, an add the user negated, an unasked room
// change, an action with no clear target – is stopped and explained, never "fixed" quietly.
import { REGISTRY } from './registry.js';

const FAM = Object.fromEntries(REGISTRY.families.map(f => [f.id, f]));
const he = (a, b) => ({ he:a, en:b });
// the cm settings an op may carry, by family: [path in op.settings, which dimension it is]
const DIM_KEYS = { king:[['king.width_cm', 'width'], ['king.depth_cm', 'depth'], ['king.post_height_cm', 'height']], tonon:[['tonon.depth_cm', 'depth'], ['tonon.height_cm', 'height']],
  salus:[['salus.height_cm', 'height']], stand:[['height_cm', 'height']], wall:[['height_cm', 'height']], furn:[['furn_w_cm', 'width', 'width_cm']], tray:[['tray.height_cm', 'height']],
  shelf:[['shelving.depth_cm', 'depth'], ['shelving.height_cm', 'height']], lf:[['lafortezza.depth_cm', 'depth'], ['lafortezza.height_cm', 'height']] };
// where the op carries the model the user named ("רב תא 6" → unit_bins 6)
const MODEL_KEY = { unit:'unit_bins', arc:'arc.model', tena:'tena_size', smart:'tena_size' };
const get = (o, path) => path.split('.').reduce((x, k) => x == null ? x : x[k], o);
const allowedFor = (fam, path) => { const F = FAM[fam]; if (!F) return null; const [a, b] = path.split('.');
  if (!F.settings[a]) return null; const s = b ? F.settings[a] && F.settings[a][b] : F.settings[a]; return s && s.values ? s.values.filter(v => v !== null) : null; };
const ROOM_WORDS = /(חדר|קיר|קירות|רצפה|תקרה|גובה התקרה|room|wall|walls|floor|ceiling)/i;
const TARGET_OPS = ['move', 'move_to', 'rotate', 'rotate_to', 'delete', 'duplicate', 'set', 'bins', 'doors', 'tambour', 'contents', 'labels', 'select'];

// ops → { run:[ops to execute], blocked:[{ i, op, code, he, en, options? }], skipped:[…], notes:[…] }
// reading: lib/voice/normalize.readTranscript(text) · server: the /api/scene answer (v2.overCap, v2.rejected) · ctx: { selected, hasItems }
export function guardOps(reading, ops, { server = {}, selected = null } = {}) {
  const run = [], blocked = [], skipped = [], notes = [];
  const block = (i, o, code, msg, extra = {}) => blocked.push({ i, op:o ? o.op : null, code, ...msg, ...extra });
  const v2 = server.v2 || {};
  for (const c of v2.overCap || []) blocked.push({ i:-1, op:c.op, code:'count_limit', ...he(`ביקשת ${c.asked} – אפשר עד ${c.max} בפקודה אחת. לא הוספתי כלום; אמרו כמות עד ${c.max}, או כמה פקודות.`, `You asked for ${c.asked} – up to ${c.max} per command. Nothing was added; ask for up to ${c.max}, or in several commands.`) });
  for (const r of v2.rejected || []) blocked.push({ i:-1, op:r.op, code:'not_in_catalogue', ...he(`${(FAM[r.type] || {}).names?.he || r.type}: ${r.errors.map(e => e.he).join(' · ')}`, `${r.type}: not a valid configuration`) });
  if (v2.omitted) notes.push(he(`${v2.omitted} מוצרים בסצנה לא נשלחו לפענוח (הסצנה גדולה)`, `${v2.omitted} scene products were not sent for interpretation (large scene)`));
  // 1. negation: "אין לי צורך בעוד ארון" / "don't add another cabinet" → no add at all
  const adds = ops.filter(o => o.op === 'add' || o.op === 'commit');
  if (reading.negation && adds.length) for (const o of adds) block(ops.indexOf(o), o, 'negated', he('נאמר "לא / אין צורך" – לא הוספתי.', 'You said not to – nothing was added.'));
  // 2. quantities and models the user said – per product FAMILY (one sentence can name the same family twice: "רב תא 6 … רב תא 9")
  const byFam = {};
  for (const m of reading.products) {
    if (!m.family) { if (m.ambiguous && adds.some(o => m.candidates.includes(o.type))) notes.push(he(`"${m.alias}" יכול להיות: ${m.candidates.map(c => FAM[c].names.he).join(' / ')}`, `"${m.alias}" may mean: ${m.candidates.join(' / ')}`)); continue; }
    (byFam[m.family] = byFam[m.family] || []).push(m);
  }
  for (const [fam, ms] of Object.entries(byFam)) {
    const mine = adds.filter(o => o.type === fam), F = FAM[fam];
    if (!mine.length) { if (adds.length && !reading.negation) for (const o of adds.filter(o => o.type && !byFam[o.type]))
      block(ops.indexOf(o), o, 'family_substitution', he(`ביקשת ${F.names.he} – ההצעה הייתה ${(FAM[o.type] || {}).names?.he || o.type}. לא בוצע.`, `You asked for ${F.names.en} – the proposal was ${o.type}. Not done.`)); continue; }
    if (ms.some(m => m.quantity !== null)) { const want = ms.reduce((a, m) => a + (m.quantity ?? 1), 0), got = mine.reduce((a, o) => a + (o.count || 1), 0);
      if (want !== got) for (const o of mine) block(ops.indexOf(o), o, 'quantity_mismatch', he(`ביקשת ${want} – ההצעה הייתה ${got}. לא בוצע.`, `You asked for ${want} – the proposal was ${got}. Not done.`)); }
    const key = MODEL_KEY[fam], said = ms.map(m => m.model).filter(v => v !== null);
    if (key && said.length) { const got = mine.map(o => get(o.settings || {}, key)).filter(v => v !== null && v !== undefined).map(Number);
      for (const o of mine) { const v = get(o.settings || {}, key); if (v !== null && v !== undefined && !said.includes(+v))
        block(ops.indexOf(o), o, 'model_mismatch', he(`ביקשת דגם ${said.join(' / ')} – ההצעה הייתה ${v}. לא בוצע.`, `You asked for model ${said.join(' / ')} – the proposal was ${v}. Not done.`)); }
      const missing = said.filter(v => !got.includes(v));
      if (missing.length && got.length) for (const o of mine) block(ops.indexOf(o), o, 'model_missing', he(`דגם ${missing.join(' / ')} שביקשת לא נמצא בהצעה. לא בוצע.`, `Model ${missing.join(' / ')} you asked for is missing. Not done.`)); }
  }
  // 3. sizes: every measure the user said must appear as such in the op – never the nearest allowed value instead
  const said = reading.measurements.filter(x => x.dim || x.mm);
  for (const [i, o] of ops.entries()) {
    if (!(o.op === 'add' || o.op === 'set')) continue;
    const fam = o.type || null, keys = DIM_KEYS[fam] || [];
    for (const [path, dim, reg] of keys) { const v = get(o.settings || {}, path); if (v === null || v === undefined) continue;
      const allowed = allowedFor(fam, reg || path); if (allowed && !allowed.includes(v)) block(i, o, 'value_not_allowed', he(`${dim} ${v} ס"מ לא קיים. אפשר: ${allowed.join(' / ')}`, `${dim} ${v} cm does not exist. Options: ${allowed.join(' / ')}`), { options:allowed });
      const asked = said.filter(x => x.dim === dim);
      for (const a of asked) { const cm = a.mm ? a.mm / 10 : a.value;                      // a number with no unit is read as cm (the app's unit) – and said so
        if (Math.abs(cm - v) > 0.6) block(i, o, 'value_substitution', he(`ביקשת ${dim === 'width' ? 'רוחב' : dim === 'depth' ? 'עומק' : 'גובה'} ${cm} ס"מ – ההצעה הייתה ${v}. ${allowed ? `קיים: ${allowed.join(' / ')}.` : ''} לא בוצע.`, `You asked for ${dim} ${cm} cm – the proposal was ${v}.${allowed ? ` Available: ${allowed.join(' / ')}.` : ''} Not done.`), { options:allowed || null });
        else if (!a.mm) notes.push(he(`${a.value} בלי יחידה נקרא כס"מ`, `${a.value} without a unit was read as cm`)); } }
    const comp = (o.settings || {}).comp; if (Array.isArray(comp)) for (const c of comp) if (c && c.count > 30) block(i, o, 'count_limit', he(`${c.count} יחידות מדגם ${c.model} – עד 30 במוצר אחד. לא בוצע.`, `${c.count} units of model ${c.model} – up to 30 per product. Not done.`));
  }
  // 4. an unasked room change ("leave the room as it is and add a cabinet") is skipped, and said so
  for (const [i, o] of ops.entries()) if (o.op === 'room' && !ROOM_WORDS.test(reading.raw)) skipped.push({ i, op:'room', code:'room_not_asked', ...he('לא שיניתי את החדר – לא ביקשת.', 'The room was not changed – you did not ask.') });
  // 5. an action with no target: no explicit id, nothing added before it in this command, nothing selected → ask, never pick one
  let addedBefore = false;
  for (const [i, o] of ops.entries()) { if (o.op === 'add') addedBefore = true;
    if (TARGET_OPS.includes(o.op) && (o.target === null || o.target === undefined) && !addedBefore && (selected === null || selected === undefined))
      block(i, o, 'no_target', he('על איזה פריט? בחרו אותו או אמרו את שמו.', 'Which item? Select it or say its name.')); }
  const bad = new Set(blocked.map(b => b.i));
  // if anything in the command is blocked, nothing runs (V1: a command is executed whole or not at all – no half-done surprises)
  const stopAll = blocked.length > 0;
  for (const [i, o] of ops.entries()) { if (skipped.some(s => s.i === i)) continue; if (!stopAll && !bad.has(i)) run.push(o); }
  return { run, blocked, skipped, notes, stopped:stopAll };
}

// the scene before / after → what really changed (the message is built from this, never from the interpreter's words)
export function sceneSnap(items) { return Object.fromEntries((items || []).map(i => [i.id, { type:i.type, name:i.name, x:i.x, z:i.z, y:i.y || 0, rot:i.rot, cfg:JSON.stringify(i.cfg || {}), hidden:!!i.hidden, contents:i.contents || '' }])); }
export function sceneDiff(before, after) {
  const added = Object.keys(after).filter(k => !(k in before)).map(Number), removed = Object.keys(before).filter(k => !(k in after)).map(Number), changed = [];
  for (const k of Object.keys(after)) if (k in before) { const a = before[k], b = after[k], f = [];
    if (Math.abs((a.x ?? 0) - (b.x ?? 0)) > 1e-4 || Math.abs((a.z ?? 0) - (b.z ?? 0)) > 1e-4 || Math.abs(a.y - b.y) > 1e-4) f.push('position');
    if (a.rot !== b.rot) f.push('rotation'); if (a.cfg !== b.cfg) f.push('settings'); if (a.contents !== b.contents) f.push('contents'); if (a.hidden !== b.hidden) f.push('visibility');
    if (f.length) changed.push({ id:+k, fields:f }); }
  return { added, removed, changed };
}
export function resultMessage(diff, after, guard, lang = 'he') {
  const L = (h, e) => lang === 'en' ? e : h, parts = [];
  const byType = {}; for (const id of diff.added) { const t = after[id]; byType[t.name ? t.name.replace(/ \d+$/, '') : t.type] = (byType[t.name ? t.name.replace(/ \d+$/, '') : t.type] || 0) + 1; }
  if (diff.added.length) parts.push(L('נוסף: ', 'Added: ') + Object.entries(byType).map(([n, c]) => `${c} × ${n}`).join(', '));
  if (diff.removed.length) parts.push(L(`נמחקו ${diff.removed.length}`, `Removed ${diff.removed.length}`));
  const mv = diff.changed.filter(c => c.fields.includes('position')).length, rt = diff.changed.filter(c => c.fields.includes('rotation')).length, st = diff.changed.filter(c => c.fields.includes('settings')).length;
  if (mv) parts.push(L(`הוזזו ${mv}`, `Moved ${mv}`)); if (rt) parts.push(L(`סובבו ${rt}`, `Turned ${rt}`)); if (st) parts.push(L(`עודכנו הגדרות ב-${st}`, `Settings changed on ${st}`));
  const extra = [...(guard.blocked || []), ...(guard.skipped || [])].map(b => lang === 'en' ? b.en : b.he);
  if (!parts.length && !extra.length) return { status:'failed', text:L('לא בוצע שום שינוי בסצנה.', 'Nothing changed in the scene.') };
  return { status:guard.blocked && guard.blocked.length ? (parts.length ? 'partial' : 'failed') : parts.length ? 'succeeded' : 'failed', text:[...parts, ...extra].join(' · ') };
}

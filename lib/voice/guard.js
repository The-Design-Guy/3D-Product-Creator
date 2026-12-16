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
// "עוד אחד כזה" / "another one like it": the context names the product
const SAME_RE = /(עוד אחד|עוד אחת|עוד שניים|עוד שתיים|עוד \d+|כזה|כזאת|כאלה|אותו דבר|another|one more|more of|the same|same one|like (it|this|that))/i;
const get = (o, path) => path.split('.').reduce((x, k) => x == null ? x : x[k], o);
const allowedFor = (fam, path) => { const F = FAM[fam]; if (!F) return null; const [a, b] = path.split('.');
  if (!F.settings[a]) return null; const s = b ? F.settings[a] && F.settings[a][b] : F.settings[a]; return s && s.values ? s.values.filter(v => v !== null) : null; };
const ROOM_WORDS = /(חדר|קיר|קירות|רצפה|תקרה|גובה התקרה|room|wall|walls|floor|ceiling)/i;
const TARGET_OPS = ['move', 'move_to', 'rotate', 'rotate_to', 'delete', 'duplicate', 'set', 'bins', 'doors', 'tambour', 'contents', 'labels', 'select'];

// ops → { run:[ops to execute], blocked:[{ i, op, code, he, en, options? }], skipped:[…], notes:[…] }
// reading: lib/voice/normalize.readTranscript(text) · server: the /api/scene answer (v2.overCap, v2.rejected) · ctx: { selected, hasItems }
// ctx (V1.1): selectedType – the type of the selected item · lastAddType – what the previous voice command added ·
//   refs – lib/voice/refs.resolveRefs(text, whole scene) · sceneIds – every id in the scene · names – { id: name } for questions
export function guardOps(reading, ops, { server = {}, selected = null, selectedType = null, lastAddType = null, refs = null, sceneIds = null, names = {} } = {}) {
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
  // 2b (V1.1). WHICH product: an add is allowed only for a product the sentence names – or, with "עוד אחד כזה / another one like it",
  //   the selected item's type / what the previous voice command added. Several possible products → a short question, never a guess.
  const named = new Set(Object.keys(byFam)), amb = reading.products.filter(m => !m.family && m.ambiguous);
  const same = SAME_RE.test(reading.raw || ''), ctxTypes = new Set([same && selectedType, same && lastAddType].filter(Boolean));
  for (const [i, o] of ops.entries()) {
    if (o.op !== 'add' || !o.type || o.type === 'furn' || named.has(o.type) || ctxTypes.has(o.type) || reading.negation) continue;
    if (blocked.some(b => b.i === i)) continue;
    const m = amb.find(a => a.candidates.includes(o.type)) || (amb.length === 1 && !named.size ? amb[0] : null);
    if (m) block(i, o, 'ambiguous_product', he(`"${m.alias}" – לאיזה מוצר הכוונה?`, `"${m.alias}" – which product?`),
      { clarify:{ kind:'product', alias:m.alias, ops:ops.map((x, k) => k).filter(k => ops[k].op === 'add' && (m.candidates.includes(ops[k].type) || ops[k].type === o.type)),
        choices:m.candidates.map(c => ({ value:c, he:FAM[c].names.he, en:FAM[c].names.en })) } });
    else if (!named.size && !amb.length) block(i, o, 'unknown_product', he('לא ברור איזה מוצר להוסיף – אמרו את שמו (למשל "רב תא 6", "KING", "FORTIS"). לא הוספתי כלום.', 'Which product? Say its name (e.g. "Rav Ta 6", "KING", "FORTIS"). Nothing was added.'));
    else block(i, o, 'unasked_product', he(`${(FAM[o.type] || {}).names?.he || o.type} לא נאמר במשפט – לא הוספתי.`, `${o.type} was not in what you said – not added.`));
  }
  // 5. WHICH item (V1.1: resolved against the whole scene, any size): a name that fits several items → ask; an id that is not in the
  //    scene → stop; a name said + a different item proposed → ask; nothing said, nothing added before, nothing selected → ask
  const R = refs && refs.refs || [], one = R.filter(r => r.ids.length === 1), multi = R.filter(r => r.ids.length > 1);
  const nm = (id) => names[id] || `#${id}`, tq = (ids, k) => ({ clarify:{ kind:'target', ops:k, choices:ids.map(id => ({ value:id, he:nm(id), en:nm(id) })) } });
  let addedBefore = false;
  for (const [i, o] of ops.entries()) { if (o.op === 'add') addedBefore = true;
    if (!TARGET_OPS.includes(o.op)) continue;
    const t = o.target === undefined ? null : o.target;
    if (t !== null && sceneIds && !sceneIds.includes(t)) { block(i, o, 'unknown_target', he(`פריט ${t} לא קיים בסצנה.`, `Item ${t} is not in the scene.`)); continue; }
    if (multi.length && !addedBefore && (t === null || multi.some(r => r.ids.includes(t)))) { const r = multi[0];
      if (r.ids.length > 8) block(i, o, 'ambiguous_target', he(`יש ${r.ids.length} פריטים בשם "${r.phrase}" – בחרו אחד בסצנה ואמרו שוב.`, `${r.ids.length} items are called "${r.phrase}" – select one and say it again.`));
      else block(i, o, 'ambiguous_target', he(`"${r.phrase}" – יש ${r.ids.length} כאלה. איזה?`, `"${r.phrase}" – there are ${r.ids.length}. Which one?`), tq(r.ids, [i])); continue; }
    if (t === null && !addedBefore && !R.length && refs && refs.missing && refs.missing.length) {
      block(i, o, 'ref_not_found', he(`לא מצאתי "${refs.missing[0]}" בסצנה.`, `"${refs.missing[0]}" is not in the scene.`)); continue; }
    if (one.length === 1 && !addedBefore) { const id = one[0].ids[0];
      if (t === null) { o.target = id; notes.push(he(`יעד לפי השם שנאמר: ${nm(id)}`, `Target from the name you said: ${nm(id)}`)); continue; }
      if (t !== id) { block(i, o, 'ref_mismatch', he(`אמרת "${one[0].phrase}" – ההצעה הייתה ${nm(t)}. על איזה?`, `You said "${one[0].phrase}" – the proposal was ${nm(t)}. Which one?`), tq([id, t], [i])); continue; } }
    if (t === null && !addedBefore && (selected === null || selected === undefined))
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

// a clarification answered: the chosen product / item goes into the plan AND into the reading, then the plan is guarded again (never run as is)
export function applyChoice(reading, ops, clarify, value) {
  const R = JSON.parse(JSON.stringify(reading)), O = JSON.parse(JSON.stringify(ops));
  if (clarify.kind === 'product') {
    for (const m of R.products) if (!m.family && m.ambiguous && m.alias === clarify.alias) { m.family = value; m.ambiguous = false; m.candidates = [value]; }
    for (const k of clarify.ops) if (O[k] && O[k].op === 'add' && O[k].type !== value) { O[k].type = value; O[k].settings = {}; }   // the other product's settings do not carry over
  } else if (clarify.kind === 'target') for (const k of clarify.ops) if (O[k]) O[k].target = value;
  return { reading:R, ops:O };
}
// after the run: did EVERY part really happen? (adds counted per type, each targeted action changed its own item, room values set)
export function verifyRun(ops, diff, after, roomAfter = null) {
  const fail = [], f = (o, h, e) => fail.push({ op:o.op, he:h, en:e });
  const want = {}; for (const o of ops) if (o.op === 'add' && o.type) want[o.type] = (want[o.type] || 0) + (o.count || 1);
  const got = {}; for (const id of diff.added) { const t = after[id] && after[id].type; got[t] = (got[t] || 0) + 1; }
  for (const [t, n] of Object.entries(want)) if ((got[t] || 0) < n) f({ op:'add' }, `נוספו ${got[t] || 0} מתוך ${n} (${(FAM[t] || {}).names?.he || t})`, `${got[t] || 0} of ${n} ${t} were added`);
  for (const o of ops) {
    if (['opening', 'obstacle'].includes(o.op) && o._eff === false) f(o, o.op === 'opening' ? 'הפתח לא נוסף' : 'המכשול לא נוסף', `${o.op} not added`);
    if (o.op === 'delete' && o._tid !== undefined && o._tid !== null && !diff.removed.includes(o._tid)) f(o, 'הפריט לא נמחק', 'not deleted');
    if (o._tid === undefined || o.op === 'delete') continue;
    if (o._tid === null) { f(o, `${o.op}: לא נמצא פריט לפעולה`, `${o.op}: no item`); continue; }
    const ok = (['bins', 'doors', 'tambour', 'labels', 'select', 'duplicate'].includes(o.op) && o._eff) || diff.changed.some(c => c.id === o._tid) || diff.removed.includes(o._tid);
    if (!ok) f(o, `${o.op}: לא השתנה דבר בפריט`, `${o.op}: the item did not change`);
  }
  const room = ops.find(o => o.op === 'room'), RK = [['width_m', 'W', 'רוחב'], ['depth_m', 'D', 'עומק'], ['height_m', 'H', 'גובה']];
  if (room && room.room && roomAfter) for (const [k, K, h] of RK) { const v = room.room[k];          // e.g. the app's 2–100 m clamp is a failure, not a success
    if (typeof v === 'number' && v > 0 && Math.abs(roomAfter[K] - Math.round(v * 1000)) > 1) f(room, `החדר: ${h} ${v} מ' לא נקבע (נשאר ${roomAfter[K] / 1000} מ')`, `room ${k} ${v} m was not set`); }
  return { ok:!fail.length, failures:fail };
}

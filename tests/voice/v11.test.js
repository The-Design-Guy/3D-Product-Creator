// VOICE ENGINE 2.0 – V1.1: product identity, clarification, run-time all-or-nothing, big scenes. MOCK-labelled: the interpreter
// answers are hand-written mocks (deliberately wrong where needed); no model, no audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTranscript } from '../../lib/voice/normalize.js';
import { guardOps, applyChoice, verifyRun, sceneSnap, sceneDiff } from '../../lib/voice/guard.js';
import { resolveRefs, orderForPrompt, digitize } from '../../lib/voice/refs.js';

const add = (type, count = 1, settings = {}) => ({ op:'add', type, count, settings, target:null });
const G = (text, ops, opt) => guardOps(readTranscript(text), ops, opt);
// 1 ─ no product named, no context → nothing added
test('[mock] 1: "תוסיף 15 יחידות" (no product) → blocked, nothing runs', () => {
  const g = G('תוסיף 15 יחידות', [add('unit', 12)]); assert.ok(g.blocked.some(b => b.code === 'unknown_product')); assert.equal(g.run.length, 0);
});
test('[mock] 1: "add one more" with nothing selected and no earlier add → blocked', () => {
  assert.ok(G('add one more', [add('king')]).blocked.some(b => b.code === 'unknown_product'));
});
test('[mock] 1: "עוד אחד כזה" with a KING selected → a KING is allowed; another product is not', () => {
  assert.equal(G('תוסיף עוד אחד כזה', [add('king')], { selected:3, selectedType:'king' }).run.length, 1);
  assert.ok(G('תוסיף עוד אחד כזה', [add('tech')], { selected:3, selectedType:'king' }).blocked.length);
});
test('[mock] 1: "another one" after a voice add of SALUS → SALUS allowed', () => {
  assert.equal(G('add another one', [add('salus')], { lastAddType:'salus' }).run.length, 1);
});
test('[mock] 1: a product that was not said, next to one that was → blocked', () => {
  const g = G('add a KING', [add('king'), add('tech')]); assert.ok(g.blocked.some(b => b.code === 'unasked_product')); assert.equal(g.run.length, 0);
});
test('[mock] 1: furniture is not blocked by the product-identity rule', () => {
  assert.equal(G('תוסיף עציץ', [{ op:'add', type:'furn', count:1, settings:{}, target:null }]).run.length, 1);
});
// 2 ─ several possible products → a short question; the answer is guarded again
test('[mock] 2: "תוסיף ארון" → question with both cabinets; the answer runs the chosen one', () => {
  const r = readTranscript('תוסיף ארון'), ops = [add('mdoor')], g = guardOps(r, ops);
  const q = g.blocked.find(b => b.code === 'ambiguous_product'); assert.ok(q); assert.equal(g.run.length, 0);
  assert.deepEqual(q.clarify.choices.map(c => c.value).sort(), ['mdoor', 'tech']);
  const nx = applyChoice(r, ops, q.clarify, 'tech'); assert.equal(nx.ops[0].type, 'tech'); assert.deepEqual(nx.ops[0].settings, {});
  const g2 = guardOps(nx.reading, nx.ops); assert.deepEqual(g2.blocked, []); assert.equal(g2.run[0].type, 'tech');
  assert.equal(ops[0].type, 'mdoor');                                                    // the original plan is not mutated
});
test('[mock] 2: a name that fits several items → which one? (answer sets the target)', () => {
  const items = [{ id:1, type:'king', name:'KING 1' }, { id:2, type:'king', name:'KING 1' }];
  const refs = resolveRefs('move KING 1', items), ops = [{ op:'move', target:null, dx_cm:10 }];
  const g = G('move KING 1', ops, { refs, sceneIds:[1, 2], names:{ 1:'KING 1', 2:'KING 1' } });
  const q = g.blocked.find(b => b.code === 'ambiguous_target'); assert.ok(q); assert.deepEqual(q.clarify.choices.map(c => c.value), [1, 2]);
  const nx = applyChoice(readTranscript('move KING 1'), ops, q.clarify, 2); assert.equal(nx.ops[0].target, 2);
});
test('[mock] 2: the user named one item, the plan targets another → question, not a silent pick', () => {
  const items = [{ id:1, type:'king', name:'KING 1' }, { id:7, type:'king', name:'KING 2' }];
  const g = G('rotate KING 2', [{ op:'rotate', target:1, deg:90 }], { refs:resolveRefs('rotate KING 2', items), sceneIds:[1, 7], names:{ 1:'KING 1', 7:'KING 2' } });
  assert.ok(g.blocked.some(b => b.code === 'ref_mismatch'));
});
// 4 ─ all or nothing at run time
test('[mock] 4: fewer items added than planned → not ok (the page rolls back)', () => {
  const before = sceneSnap([]), after = sceneSnap([{ id:1, type:'king', name:'KING 1', x:0, z:0, rot:0 }]);
  const v = verifyRun([add('king', 2)], sceneDiff(before, after), after); assert.equal(v.ok, false); assert.match(v.failures[0].he, /1 מתוך 2/);
});
test('[mock] 4: a targeted action that changed nothing → not ok; one that did → ok', () => {
  const b = sceneSnap([{ id:1, type:'king', name:'KING 1', x:0, z:0, rot:0 }]), a = sceneSnap([{ id:1, type:'king', name:'KING 1', x:0, z:0, rot:90 }]);
  assert.equal(verifyRun([{ op:'rotate', _tid:1 }], sceneDiff(b, b), b).ok, false);
  assert.equal(verifyRun([{ op:'rotate', _tid:1 }], sceneDiff(b, a), a).ok, true);
  assert.equal(verifyRun([{ op:'doors', _tid:1, _eff:true }], sceneDiff(b, b), b).ok, true);
  assert.equal(verifyRun([{ op:'opening', _eff:false }], sceneDiff(b, b), b).ok, false);
});
test('[mock] 4: a room size the app clamps (150 m) is a failure, not a success', () => {
  const b = sceneSnap([]); const v = verifyRun([{ op:'room', room:{ width_m:150, depth_m:null, height_m:null } }], sceneDiff(b, b), b, { W:100000, D:8000, H:3000 });
  assert.equal(v.ok, false);
});
// 5 ─ big scenes: resolved against the whole scene
test('[mock] 5: 400 items – "KING 180", "רב תא מאה ועשרים" found by name; the named ones go first to the interpreter', () => {
  const items = []; for (let k = 1; k <= 400; k++) items.push({ id:k, type:k % 2 ? 'king' : 'unit', name:(k % 2 ? 'KING ' : 'רב תא ') + Math.ceil(k / 2) });
  assert.deepEqual(resolveRefs('move KING 180', items).ids, [359]);
  assert.deepEqual(resolveRefs('תבחר את רב תא מאה ועשרים', items).ids, [240]);
  assert.deepEqual(resolveRefs('rotate king one hundred and eighty', items).ids, [359]);        // never "KING 1" by mistake
  const o = orderForPrompt(items, { mentioned:[359], selected:5 }); assert.equal(o[0].id, 359); assert.equal(o[1].id, 5);
});
test('[mock] 5: a family + number that is not a full name ("קינג 3") still finds KING 3', () => {
  const items = [{ id:9, type:'king', name:'KING 3' }, { id:10, type:'king', name:'KING 4' }];
  assert.deepEqual(resolveRefs('תזיז את קינג שלוש', items).ids, [9]);
});
test('[mock] 5: an id that does not exist in the scene → blocked', () => {
  assert.ok(G('move it', [{ op:'move', target:999 }], { sceneIds:[1, 2], selected:1 }).blocked.some(b => b.code === 'unknown_target'));
});
test('digitize changes number words only', () => { assert.equal(digitize('KING שלוש'), 'king 3'); assert.equal(digitize('Rav Ta twelve'), 'rav ta 12'); });
test('[mock] 5: a name said that no item has → "not found", never another item', () => {
  const items = [{ id:1, type:'king', name:'KING 1' }], refs = resolveRefs('תסובב את KING 250', items);
  assert.deepEqual(refs.missing, ['king 250']);
  assert.ok(G('תסובב את KING 250', [{ op:'rotate', target:null, deg:90 }], { refs, selected:1, sceneIds:[1] }).blocked.some(b => b.code === 'ref_not_found'));
});
test('[mock] 5: 26 items with the same name → no 26 buttons; asked to select in the scene', () => {
  const items = Array.from({ length:26 }, (_, k) => ({ id:k + 1, type:'king', name:'KING 5' }));
  const g = G('move KING 5', [{ op:'move', target:null }], { refs:resolveRefs('move KING 5', items), sceneIds:items.map(i => i.id) });
  const b = g.blocked.find(x => x.code === 'ambiguous_target'); assert.ok(b && !b.clarify);
});

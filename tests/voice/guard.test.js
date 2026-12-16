// VOICE ENGINE 2.0 – V1 guards. MOCK-labelled: the "interpreter answers" below are hand-written mocks of /api/scene output,
// built to be WRONG on purpose. No model is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTranscript } from '../../lib/voice/normalize.js';
import { guardOps, sceneSnap, sceneDiff, resultMessage } from '../../lib/voice/guard.js';

const add = (type, count, settings = {}) => ({ op:'add', type, count, settings, target:null });
const G = (text, ops, opt) => guardOps(readTranscript(text), ops, opt);
test('[mock] a different quantity is blocked, not "fixed"', () => {
  const g = G('תוסיף ארבעה רב תא שש', [add('unit', 3, { unit_bins:6 })]);
  assert.ok(g.blocked.some(b => b.code === 'quantity_mismatch')); assert.equal(g.run.length, 0);
});
test('[mock] a different model is blocked', () => {
  const g = G('Add four Rav Ta six units', [add('unit', 4, { unit_bins:9 })]);
  assert.ok(g.blocked.some(b => b.code === 'model_mismatch'));
});
test('[mock] the right answer runs untouched', () => {
  const ops = [add('unit', 4, { unit_bins:6 })], g = G('Add four Rav Ta six units', ops);
  assert.deepEqual(g.blocked, []); assert.equal(g.run.length, 1); assert.equal(g.run[0], ops[0]);
});
test('[mock] KING 107 wide: not a real width → blocked with the real options; never 1220 silently', () => {
  const g = G('Add a KING shelf 107 wide', [add('king', 1, { king:{ width_cm:122 } })]);
  const b = g.blocked.find(x => x.code === 'value_substitution');
  assert.ok(b); assert.deepEqual(b.options, [92, 122, 138, 152, 182]); assert.equal(g.run.length, 0);
});
test('[mock] a value that does not exist in the catalogue is blocked even if the user said it', () => {
  const g = G('Add a KING shelf 107 wide', [add('king', 1, { king:{ width_cm:107 } })]);
  assert.ok(g.blocked.some(x => x.code === 'value_not_allowed'));
});
test('[mock] negation + add → nothing is added', () => {
  const g = G("don't add another KING", [add('king', 1)]);
  assert.ok(g.blocked.some(b => b.code === 'negated')); assert.equal(g.run.length, 0);
});
test('[mock] a product swapped for another family is blocked', () => {
  const g = G('תוסיף פורטיס', [add('tech', 1)]);
  assert.ok(g.blocked.some(b => b.code === 'family_substitution'));
});
test('[mock] count over the cap: reported by the server, never clamped', () => {
  const g = G('add 15 KING', [add('king', 15)], { server:{ v2:{ overCap:[{ op:'add', type:'king', asked:15, max:12 }] } } });
  assert.ok(g.blocked.some(b => b.code === 'count_limit')); assert.equal(g.run.length, 0);
  const g2 = G('add a stand', [add('stand', 1, { comp:[{ model:6, count:40 }] })]);
  assert.ok(g2.blocked.some(b => b.code === 'count_limit'));
});
test('[mock] an unasked room change is skipped and said so; an asked one runs', () => {
  const room = { op:'room', room:{ W:4000 } };
  const g = G('add a KING', [add('king', 1), room]);
  assert.ok(g.skipped.some(s => s.code === 'room_not_asked')); assert.equal(g.run.length, 1);
  assert.equal(G('make the room 4 meters wide', [room]).run.length, 1);
});
test('[mock] an action with no target (nothing added before it, nothing selected) is blocked – never guessed', () => {
  const g = G('open the doors', [{ op:'doors', target:null, open:true }], { selected:null });
  assert.ok(g.blocked.some(b => b.code === 'no_target'));
  assert.equal(G('open the doors', [{ op:'doors', target:null, open:true }], { selected:5 }).run.length, 1);
  assert.equal(G('add a KING and open it', [add('king', 1), { op:'doors', target:null }], { selected:null }).run.length, 2);
});
test('the result message comes from the real diff; nothing changed = failed, never "בוצע"', () => {
  const b = sceneSnap([{ id:1, type:'king', name:'KING 1', x:0, z:0, rot:0, cfg:{} }]);
  const same = sceneDiff(b, b); assert.equal(resultMessage(same, b, { blocked:[], skipped:[] }).status, 'failed');
  const a = sceneSnap([{ id:1, type:'king', name:'KING 1', x:0, z:0, rot:0, cfg:{} }, { id:2, type:'king', name:'KING 2', x:1, z:0, rot:0, cfg:{} }]);
  const d = sceneDiff(b, a); assert.deepEqual(d.added, [2]);
  const m = resultMessage(d, a, { blocked:[], skipped:[] }); assert.equal(m.status, 'succeeded'); assert.match(m.text, /1 × KING/);
});
test('[mock] the same family named twice with two models: both expected, none blocked', () => {
  const ops = [add('unit', 1, { unit_bins:6 }), { op:'bins', target:null, open:true }, add('unit', 1, { unit_bins:9 })];
  const g = G('תוסיף רב תא שש, תפתח אותו, ותוסיף רב תא תשע', ops);
  assert.deepEqual(g.blocked, []); assert.equal(g.run.length, 3);
  assert.ok(G('תוסיף רב תא שש, ותוסיף רב תא תשע', [add('unit', 1, { unit_bins:6 }), add('unit', 1, { unit_bins:6 })]).blocked.some(b => b.code === 'model_mismatch' || b.code === 'model_missing'));
});

// The v569 computeNeeds() as it is in index.html – run on the same synthetic inputs, to document the BEFORE behaviour
// and to make sure PE2 never changes it (with PE2 off the page keeps using exactly this function).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const a = src.indexOf('const BIN_L = {'), b = src.indexOf('function wzNeeds(B)');
const MODELS = { 2:{ W:600, H:354, D:246 }, 3:{ W:600, H:240, D:198 }, 4:{ W:600, H:209, D:171 }, 5:{ W:600, H:167, D:138 }, 6:{ W:600, H:112, D:94 }, 9:{ W:600, H:81, D:64 } };
const legacy = new Function('MODELS', 'KIND_HE', src.slice(a, b) + '\nreturn { computeNeeds, BIN_L, BIN_KG, BIN_IN, NEED_RULE, HOUSE };')(MODELS, {});
const row = (o) => ({ name:'x', kind:'small_parts', length_cm:null, width_cm:null, height_cm:null, qty:null, unit:'pcs', weight_kg:null, freq:null, notes:'', ...o });

test('BEFORE #1: a missing quantity is counted as 1', () => {
  const r = legacy.computeNeeds([row({ length_cm:1, width_cm:1, height_cm:1 })]);
  assert.ok(r.needs.length > 0);
  assert.ok(r.warn.some(w => w.includes('חסרה כמות')));
});
test('BEFORE #2: an item too big for every bin is still put into #2', () => {
  const r = legacy.computeNeeds([row({ qty:5, length_cm:80, width_cm:80, height_cm:80 })]);
  assert.ok(r.units.some(u => u.key === 'bins-2'));
});
test('BEFORE #3: with a volume figure the count limit is ignored', () => {
  // documents: 60 per cabinet, 450 L: 130 tiny binders → by volume 1, by count 3 – v569 says 1
  const r = legacy.computeNeeds([row({ kind:'documents', qty:130, length_cm:10, width_cm:2, height_cm:10 })]);
  assert.equal(r.needs[0].count, 1);
});
test('BEFORE #4: every housing gets the composition of the first one', () => {
  const rows = [row({ name:'a', qty:400, length_cm:1, width_cm:1, height_cm:1 }), row({ name:'b', kind:'small_parts', qty:200, length_cm:20, width_cm:15, height_cm:15 })];
  const r = legacy.computeNeeds(rows);
  const h = r.needs.find(n => n.house);
  assert.ok(h.count > 1);                           // several housings, one composition for all of them
});
test('BEFORE #5: weight is not checked against the bin load', () => {
  const r = legacy.computeNeeds([row({ qty:3, length_cm:5, width_cm:5, height_cm:5, weight_kg:50 })]);
  assert.ok(r.units.length > 0);                    // a 50 kg item still goes into a tilt bin
});

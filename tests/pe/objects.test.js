// Phase 2.1 – OBJECT INTELLIGENCE is mandatory: every object kind in the app's library (read from index.html itself) must have a
// full planning record. Adding a new door type, obstacle, furniture group or product without one fails this test.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { OBJECT_INTEL, INTEL_FIELDS, missingIntel, intelFor } from '../../lib/pe/objects/objectIntel.js';

const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const block = (start) => { const i = html.indexOf(start); let d = 0, j = html.indexOf('{', i); for (let k = j; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}' && --d === 0) return html.slice(j, k + 1); } return ''; };
const LIB = (() => {
  const ot = block('const OPEN_TYPES = {'), door = block.call(null, 'const OPEN_TYPES = {') && ot.match(/door:\s*\{(.*?)\}\s*\},/s)[1], win = ot.match(/window:\s*\{(.*)\}\s*\}/s)[1];
  const keys = (s) => [...s.matchAll(/(\w+):\{ he:/g)].map(m => m[1]);
  const obst = Object.keys(new Function('return ' + block('const OBST_HE = {'))());
  const fx = block('const FX = {'), groups = [...fx.matchAll(/\n  (\w+):\{/g)].map(m => m[1]);
  const types = Object.keys(new Function('return ' + block('const TYPE_NAME = {'))()).filter(t => t !== 'furn');
  return { openings:{ door:keys(door), window:keys(win) }, obstacles:obst, furniture:groups, products:types };
})();

test('the library was read from the app (sanity)', () => {
  assert.deepEqual(LIB.openings.door, ['single', 'double', 'sliding', 'passage', 'roll']);
  assert.ok(LIB.obstacles.includes('proxy') && LIB.obstacles.includes('elec'));
  assert.ok(LIB.furniture.length >= 15 && LIB.products.includes('fortis'));
});
test('MANDATORY: every library object has a full Object Intelligence record', () => {
  assert.deepEqual(missingIntel(LIB), []);
});
test('every field is evidence with a source and status; nothing is invented (code clearances stay unknown)', () => {
  for (const [k, r] of Object.entries(OBJECT_INTEL)) for (const f of INTEL_FIELDS) {
    const v = r[f]; const list = Array.isArray(v) ? v : [v];
    for (const e of list) { assert.ok(e && 'source' in e && 'status' in e, `${k}.${f}`); assert.notEqual(e.status, 'verified', `${k}.${f}`); if (e.status === 'unknown') assert.equal(e.value, null); }
  }
  assert.equal(OBJECT_INTEL['obstacle.elec'].accessSpace.status, 'unknown');
  assert.equal(OBJECT_INTEL['obstacle.fire'].accessSpace.status, 'unknown');
  assert.ok(/local regulations/.test(OBJECT_INTEL['obstacle.elec'].accessSpace.note));
});
test('products come from the Product DNA: the open clearance measured on the model, the family mounting', () => {
  const f = OBJECT_INTEL['product.fortis']; assert.equal(f.openingSpace.source, 'model_geometry'); assert.ok(f.openingSpace.value.drawersOut);
  assert.equal(OBJECT_INTEL['product.wall'].fixing.value, 'wall');
});
test('decorative furniture is not planning-critical; work furniture and unknown objects are', () => {
  assert.equal(intelFor('furniture', 'plant.palm').planningCritical.value, false);
  assert.equal(intelFor('furniture', 'desk.oak').planningCritical.value, true);
  assert.equal(intelFor('unknown', 'fridge').planningCritical.value, true);
});

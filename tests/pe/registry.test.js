// the read-only registry snapshot: shape and honesty (no unknown turned into a number, nothing marked verified)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const R = JSON.parse(fs.readFileSync(new URL('../../lib/pe/registry.v0.json', import.meta.url), 'utf8'));
test('every configuration has measured bounds and unknown SKU / price / load', () => {
  assert.equal(R.readOnly, true);
  const cfgs = R.productFamilies.flatMap(f => f.configurations);
  assert.ok(cfgs.length > 300);
  for (const c of cfgs) {
    assert.equal(c.outerBoundsMm.source, 'model_geometry'); assert.ok(c.outerBoundsMm.value.w > 0);
    for (const k of ['sku', 'price', 'loadsKg']) { assert.equal(c[k].value, null); assert.equal(c[k].status, 'unknown'); }
  }
});
test('tilt bin #9 load is unknown, not a number; nothing in the snapshot is verified', () => {
  assert.equal(R.components.tiltBin.maxKgPerCell['9'].value, null);
  assert.equal(R.components.tiltBin.maxKgPerCell['9'].status, 'unknown');
  assert.ok(!JSON.stringify(R).includes('"status":"verified"') && !JSON.stringify(R).includes('"status": "verified"'));
});
test('v0 snapshot (Phase 0): FORTIS was in the library but not known to the planner', () => {
  assert.ok(R.productFamilies.some(f => f.builderType === 'fortis'));
  assert.equal(R.knownBy.byType.fortis.planner_design, false);
});

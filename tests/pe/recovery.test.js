// Technical Data Recovery (Royi 15.12): shared components, not_applicable, model-extracted facts with a method, no invented loads,
// commercial data apart from the planning data, and a missing-data report without duplicates
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FAMILIES, COMPONENTS, missingFacts, allFacts, applicability, factsFor, contextFor } from '../../lib/pe/dna/index.js';
import { FAMILY_GEOM, TILT_GEOM } from '../../lib/pe/dna/geometry.gen.js';
import { STATUS, isKnown } from '../../lib/pe/units.js';

const facts = allFacts();
const LOAD = /kg$/i;
test('a shared part is described once: every tilt-bin product points to the רב תא components, none repeats their facts', () => {
  const hosts = Object.entries(FAMILIES).filter(([, F]) => F.compartments && F.compartments.kind === 'tilt_bin');
  assert.ok(hosts.length >= 9);
  for (const [t, F] of hosts) { assert.ok(F.compartments.components.every(id => COMPONENTS[id]), t); assert.equal(F.compartments.perCell, undefined, t); }
  assert.ok(!facts.some(f => f.path.startsWith('family:') && /litresPerCell|maxKgPerCell|apertureMm/.test(f.path)));
  for (const id of ['pick.1', 'tray.6040', 'simabin.bin', 'fortis.drawer.100']) assert.ok(COMPONENTS[id], id);
});
test('a model figure is never measured or verified, and always says how it was obtained', () => {
  for (const f of facts.filter(f => f.source === 'model_geometry')) { assert.equal(f.status, 'estimated', f.path); }
  for (const f of facts.filter(f => f.source === 'model_geometry' && f.value !== null && f.path.includes('Geom') === false && /innerMm|apertureMm|tiltOutMm|openAngleDeg|clearance|shelves|drawers|doors|tambour/.test(f.path))) assert.ok(f.method, `no method: ${f.path}`);
  assert.ok(!facts.some(f => f.status === 'verified' || f.status === 'measured'));
});
test('no invented loads: a known load comes from MEDIKUP / the manufacturer; a supplier reference stays needs_review; nothing from the model', () => {
  for (const f of facts.filter(f => LOAD.test(f.path.split('.').pop()) && isKnown(f))) {
    assert.ok(['manufacturer', 'catalog', 'supplier_reference'].includes(f.source), `${f.path}: ${f.source}`);
    if (f.source === 'supplier_reference') assert.equal(f.status, 'needs_review', f.path);
  }
  const geoTxt = fs.readFileSync(new URL('../../lib/pe/dna/geometry.gen.js', import.meta.url), 'utf8');
  assert.ok(!/Kg"/.test(geoTxt), 'the model extraction must not produce loads');
});
test('not_applicable is its own status: never "missing", never a value', () => {
  const na = facts.filter(f => f.status === STATUS.NOT_APPLICABLE);
  assert.ok(na.length >= 20);
  assert.ok(na.every(f => f.value === null && !isKnown(f)));
  const m = missingFacts(), all = [...Object.values(m.families), ...Object.values(m.components)].flatMap(x => x.missing);
  assert.ok(!all.some(x => x.status === 'not_applicable'));
});
test('per configuration: fields that do not exist for it become not_applicable', () => {
  assert.deepEqual(applicability('stand', { base:'legs' }).map(x => x.path), ['loads.mobileKg']);
  assert.equal(factsFor('stand', { base:'legs' }).loads.mobileKg.status, 'not_applicable');
  assert.equal(factsFor('stand', { base:'wheels' }).loads.mobileKg.status, 'unknown');
  const sh = factsFor('fortis', { fortis:{ preset:'item-3' } });
  assert.equal(sh.compartments.drawers.status, 'not_applicable'); assert.equal(sh.openings.shutterMm.status, 'unknown');
  assert.equal(factsFor('fortis', { fortis:{ preset:'trolley-5' } }).openings.shutterMm.status, 'not_applicable');
  assert.equal(FAMILIES.stand.loads.mobileKg.status, 'unknown');          // the shared record is not changed
});
test('the model extraction recovered the facts it can (insides, openings, shelf gaps, drawers, door swing, open clearances)', () => {
  for (const n of [2, 3, 4, 5, 6, 9]) { const g = TILT_GEOM[n]; assert.ok(g.innerMm.value.w > 0 && g.apertureMm.value.d > 0 && g.tiltOutMm.value > 0, `tilt ${n}`); }
  assert.ok(FAMILY_GEOM.mdoor.shelves.value.clearBetweenMm);
  assert.ok(FAMILY_GEOM.fortis.drawers.value.length && FAMILY_GEOM.fortis.openClearanceMm.value.drawersOut);
  assert.ok(FAMILY_GEOM.tech.doors.value[0].swingRadius > 0);
  assert.ok(FAMILY_GEOM.tena.wingsDisplaySpreadMm.method.includes('DISPLAY ONLY'));
});
test('commercial data is apart: no SKU / code / price in the planning DNA or in the AI context', () => {
  const txt = JSON.stringify(FAMILIES) + JSON.stringify(COMPONENTS);
  assert.ok(!/"sku"|"price"|"sellable"|PSA5319|"2020"/.test(txt));
  assert.ok(!/PSA|sku|price/i.test(contextFor({})));
});
test('the missing-data list has no duplicates (one row per component fact, not per host product)', () => {
  const m = missingFacts(), rows = Object.values(m.families).flatMap(f => f.missing.map(x => x.path));
  assert.ok(!rows.some(p => /innerMm|apertureMm/.test(p) && p.includes('perCell')));
  const n = Object.values(m.families).reduce((a, f) => a + f.missing.length, 0) + Object.values(m.components).reduce((a, c) => a + c.missing.length, 0);
  assert.ok(n < 257, `was 257 in Phase 1, now ${n}`);
});

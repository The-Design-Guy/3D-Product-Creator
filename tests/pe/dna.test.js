// Phase 1 – Product DNA, server-side validation, AI context size, the proposed candidate map, and the three API files
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FAMILIES, FAMILY_TYPES, COMPONENTS, validateProduct, pe2PlannerSchemaPatch, contextFor, missingFacts } from '../../lib/pe/dna/index.js';
import { COMMERCIAL, commercialFor } from '../../lib/pe/dna/commercial.js';
import { CANDIDATES, candidatesFor } from '../../lib/pe/storageRules.js';

const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const TYPE_NAME = Object.keys(new Function(html.slice(html.indexOf('const TYPE_NAME = {'), html.indexOf('};', html.indexOf('const TYPE_NAME = {')) + 2) + '\nreturn TYPE_NAME;')());
const STATUSES = new Set(['entered', 'estimated', 'measured', 'verified', 'needs_review', 'unknown', 'not_applicable']);

test('every product type in the library has a DNA record (FORTIS and the TOP families included)', () => {
  for (const t of TYPE_NAME) assert.ok(FAMILIES[t], `missing DNA: ${t}`);
  for (const t of ['fortis', 'tray', 'salus', 'simatop', 'simabin', 'tonon', 'king']) assert.ok(FAMILY_TYPES.includes(t));
});
test('every fact has a known status, nothing is verified, unknown has no value', () => {
  const walk = (o) => { if (!o || typeof o !== 'object') return;
    if ('status' in o && 'source' in o && 'value' in o) { assert.ok(STATUSES.has(o.status), o.status); assert.notEqual(o.status, 'verified'); if (o.status === 'unknown') assert.equal(o.value, null); return; }
    Object.values(o).forEach(walk); };
  walk(FAMILIES); walk(COMPONENTS);
  assert.equal(COMPONENTS['tilt.9'].maxKgPerCell.value, null);                          // #9 load: "no limit" in the brochure – not a number, not unlimited
  assert.equal(COMPONENTS['fortis.drawer.100'].maxKg.status, 'needs_review');           // 75 kg = supplier reference, not approved
});
test('three tiers: studio / model / sellable are separate; sellable is unknown unless a code exists', () => {
  for (const t of FAMILY_TYPES) assert.ok('status' in commercialFor(t), t);          // the sellable tier: commercial.js (apart from the planning data)
  assert.equal(COMMERCIAL.families.unit.items[0].sku, '2020');
  assert.equal(COMMERCIAL.families.unit.items[0].price.status, 'unknown');
  assert.equal(commercialFor('fortis').status, 'unknown');
  const R = JSON.parse(fs.readFileSync(new URL('../../lib/pe/registry.v1.json', import.meta.url), 'utf8'));
  const cfgs = R.productFamilies.flatMap(f => f.configurations);
  assert.equal(cfgs.length, 432);
  assert.ok(cfgs.every(c => c.tier === 'studio' && c.compartments && c.sellable.status === 'unknown'));
  const d4 = R.productFamilies.find(f => f.family === 'תא נע DELUXE').configurations[0];
  assert.equal(d4.compartments.value.tiltCells, 350);                                  // matches the catalogue table (350 cells)
});
test('server validation: unknown type, a setting of another family, values out of range', () => {
  assert.equal(validateProduct({ type:'economy', settings:{} }).ok, false);
  assert.equal(validateProduct({ type:'tech', settings:{ tena_size:4 } }).errors[0].code, 'setting_not_for_type');
  assert.equal(validateProduct({ type:'tena', settings:{ tena_size:5 } }).ok, false);
  assert.equal(validateProduct({ type:'tena', settings:{ tena_size:7, doors:true } }).errors[0].code, 'doors_size');
  assert.equal(validateProduct({ type:'excl', settings:{ comp:[{ model:2, count:3 }] } }).errors[0].code, 'model_not_for_type');
  assert.equal(validateProduct({ type:'fortis', settings:{ fortis:{ preset:'cabinet-6', finish:'grey' } } }).ok, true);
  assert.equal(validateProduct({ type:'fortis', settings:{ fortis:{ preset:'cabinet-9', finish:'grey' } } }).ok, false);
  assert.equal(validateProduct({ type:'king', settings:{ king:{ width_cm:100 } } }).ok, false);
  assert.equal(validateProduct({ type:'salus', settings:{ salus:{ columns:2, height_cm:188 } } }).ok, true);
});
test('the AI gets only what the task needs', () => {
  const three = contextFor({ types:['fortis', 'salus', 'tech'] });
  assert.equal(three.split('\n').length, 3);
  assert.ok(!three.includes('KING') && three.includes('FORTIS'));
  assert.ok(three.length < 2500, `context ${three.length} chars`);
  const all = contextFor();
  assert.ok(all.length < 12000);
});
test('the plan schema: patched only for PE2, then it knows every family and their settings', async () => {
  const { planSchema } = await import('../../api/design.js');
  const plain = planSchema().schema, p = pe2PlannerSchemaPatch(planSchema().schema);
  const typeEnum = (s) => s.properties.zones.items.properties.product.anyOf[0].properties.type.enum;
  assert.equal(typeEnum(plain).includes('fortis'), false);                              // v569 schema untouched
  for (const t of FAMILY_TYPES) assert.ok(typeEnum(p).includes(t), t);
  const st = p.properties.zones.items.properties.product.anyOf[0].properties.settings;
  assert.ok(st.properties.fortis && st.required.includes('fortis'));
});
test('the candidate map is PROPOSED only – nothing approved, hazardous items get no product', () => {
  assert.ok(CANDIDATES.length >= 15 && CANDIDATES.every(r => r.status === 'proposed' && r.approved === false));
  const c = candidatesFor('chemicals');
  assert.equal(c.status, 'proposed'); assert.deepEqual(c.rows[0].preferred, []);
});
test('missing facts list covers every family', () => {
  const m = missingFacts();
  for (const t of FAMILY_TYPES) assert.ok(m.families[t]);
  assert.ok(m.components['fortis.drawer.100'].missing.some(x => x.path === 'maxKg'));
  assert.ok(!m.families.fortis.missing.some(x => /drawerInnerMm|drawers/.test(x.path)));   // recovered from the model
});

// ---- the three API functions, with OpenAI mocked
const mockRes = () => { const r = { code:0, body:null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const withAI = async (answer, fn) => { const f = globalThis.fetch; globalThis.fetch = async () => ({ ok:true, json:async () => ({ choices:[{ message:{ content:JSON.stringify(answer) } }] }) }); try { return await fn(); } finally { globalThis.fetch = f; } };
const zone = (id, type, settings = {}) => ({ id, name:id, kind:'wall_storage', wall:'back', align:null, offset_cm:null, count:2, rows:null, product:{ type, settings }, partition:null, desk_cm:null, near:null, contents:null, labels:null, cart:null });
const plan = (clear) => ({ understood:'x', room:null, openings:null, clear_scene:clear, zones:[zone('z1', 'tech', { tech_variant:1 }), zone('z2', 'tech', { tena_size:4 }), zone('z3', 'economy')], details:[{ kind:'elec', wall:'back' }], notes:'' });
process.env.ADMIN_PASSWORD = 'pw'; process.env.OPENAI_API_KEY = 'test';
const req = (body) => ({ method:'POST', headers:{ 'x-admin-key':'pw' }, body, query:{} });

test('api/design.js – PE2 off: answer passes through as in v569', async () => {
  delete process.env.PE2_ENABLED;
  const { default: h } = await import('../../api/design.js'); const res = mockRes();
  await withAI(plan(false), () => h(req({ text:'תכנן' }), res));
  assert.equal(res.body.zones.length, 3); assert.equal(res.body.pe2, undefined); assert.ok(res.body.details);
});
test('api/design.js – PE2 on: invalid products rejected on the server, no invented details in a real room', async () => {
  process.env.PE2_ENABLED = '1';
  const { default: h } = await import('../../api/design.js');
  const a = mockRes(); await withAI(plan(false), () => h(req({ text:'תכנן כאן' }), a));
  assert.deepEqual(a.body.zones.map(z => z.id), ['z1']);
  assert.equal(a.body.pe2.rejected.length, 2); assert.equal(a.body.details, null);
  const b = mockRes(); await withAI(plan(true), () => h(req({ text:'תיצור לי מחסן חדש' }), b));
  assert.equal(b.body.pe2.detailsProposed, true);                                      // a new concept space: details kept, marked proposed
  delete process.env.PE2_ENABLED;
});
test('api/recreate.js – PE2 on: a real space never gets details, invalid products move to "seen"', async () => {
  process.env.PE2_ENABLED = '1';
  const { default: h } = await import('../../api/recreate.js'); const res = mockRes();
  const ans = { ...plan(true), seen:[], look:{ style:'', floor:'', wall_color:'', description_en:'', description_he:'' } };
  await withAI(ans, () => h(req({ images:['https://x.test/a.jpg'] }), res));
  assert.equal(res.body.details, null); assert.equal(res.body.pe2.realSpace, true);
  assert.equal(res.body.seen.filter(s => s.match_type === null).length, 2);
  delete process.env.PE2_ENABLED;
});
test('api/scene.js – PE2 on: an op with settings of another family is dropped', async () => {
  process.env.PE2_ENABLED = '1';
  const { default: h } = await import('../../api/scene.js'); const res = mockRes();
  const nullOp = (o) => ({ op:'add', target:null, type:null, saved_model:null, count:null, name:null, settings:null, x_cm:null, z_cm:null, rot:null, row:null, wall:null, fill:null, y_cm:null, dx_cm:null, dz_cm:null, dy_cm:null, deg:null, open:null, bins:null, which:null, door:null, text:null, labels:null, room:null, light:null, opening:null, obstacle:null, ...o });
  await withAI({ understood:'x', ops:[nullOp({ type:'fortis', settings:{ fortis:{ preset:'trolley-5', finish:'blue' } } }), nullOp({ type:'tech', settings:{ tena_size:4 } })] }, () => h(req({ text:'תוסיף עגלת פורטיס' }), res));
  assert.equal(res.body.ops.length, 1); assert.equal(res.body.ops[0].type, 'fortis'); assert.equal(res.body.pe2.rejected.length, 1);
  delete process.env.PE2_ENABLED;
});

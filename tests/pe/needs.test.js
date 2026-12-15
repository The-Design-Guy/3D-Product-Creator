// node --test tests/pe     – synthetic products only (made-up sizes), so the tests prove the arithmetic, not catalogue facts
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeNeedsV2, gridFit, planCoverage } from '../../lib/pe/needs.js';
import { legacyRowToCard, parseCount, STATUS, SOURCE } from '../../lib/pe/units.js';

// two made-up tilt-bin models: "9" small, "2" large; a made-up housing 400 mm tall
const MODELS = { 9:{ H:100 }, 6:{ H:150 }, 5:{ H:160 }, 4:{ H:180 }, 3:{ H:200 }, 2:{ H:300 } };
const INNER = { 9:[40, 60, 60], 6:[60, 80, 80], 5:[80, 100, 100], 4:[100, 120, 120], 3:[150, 150, 150], 2:[200, 250, 200] };
const ctx = {
  MODELS, BIN_IN:(n) => INNER[n].slice(),
  BIN_L:{ 9:0.144, 6:0.384, 5:0.8, 4:1.44, 3:3.375, 2:10 },
  BIN_KG:{ 9:null, 6:1, 5:2, 4:3, 3:5, 2:10 },
  NEED_RULE:{ small_parts:{ bins:6 }, documents:{ type:'cab', settings:{}, he:'ארון', perQty:60, litres:450 }, boxed_goods:{ type:'shelf', settings:{}, he:'מדף', perQty:24, litres:1400 } },
  HOUSE:{ wall:{ he:'מתלה', type:'wall', settings:{}, stack:400 }, tamb:{ he:'ארון', type:'tamb', settings:{}, stack:400 }, stand:{ he:'עגלה', type:'stand', settings:{}, stack:800 } },
  fill:1,                                                   // no fill factor in the arithmetic tests
};
const row = (o) => ({ name:'x', kind:'small_parts', length_cm:null, width_cm:null, height_cm:null, qty:null, unit:'pcs', weight_kg:null, freq:null, notes:'', from_photo:false, ...o });

test('#1 a missing quantity is unknown – not 1, nothing is counted, the plan is a draft', () => {
  const r = computeNeedsV2([row({ length_cm:1, width_cm:1, height_cm:1 })], ctx);
  assert.equal(r.needs.length, 0);
  assert.equal(r.unallocated[0].reason, 'qty_unknown');
  assert.equal(r.draft, true);
});
test('#1 zero allocates zero, negative and fractional counts are invalid', () => {
  const z = computeNeedsV2([row({ qty:0, length_cm:1, width_cm:1, height_cm:1 })], ctx);
  assert.equal(z.needs.length, 0); assert.equal(z.allocations[0].qty, 0); assert.equal(z.draft, false);
  for (const q of [-3, 2.5, 'abc']) { const r = computeNeedsV2([row({ qty:q, length_cm:1, width_cm:1, height_cm:1 })], ctx); assert.equal(r.invalid.length, 1); assert.equal(r.needs.length, 0); }
  assert.deepEqual(parseCount('12'), { ok:true, value:12 });
});
test('#2 an item that fits no tilt bin is unallocated – never a #2', () => {
  const r = computeNeedsV2([row({ qty:10, length_cm:50, width_cm:50, height_cm:50 })], ctx);
  assert.equal(r.needs.length, 0);
  assert.equal(r.unallocated[0].reason, 'too_big_for_bins');
});
test('#2 unknown size is not guessed into a default bin', () => {
  const r = computeNeedsV2([row({ qty:10 })], ctx);
  assert.equal(r.unallocated[0].reason, 'size_unknown'); assert.equal(r.needs.length, 0);
});
test('fit is by geometry, not by volume: a 60 mm cube in a 100 mm cube is ONE, not 4', () => {
  assert.equal(gridFit([100, 100, 100], [60, 60, 60]), 1);
  assert.equal(gridFit([100, 100, 100], [110, 10, 10]), 0);
  assert.equal(gridFit([100, 50, 20], [20, 50, 100]), 1);          // turned to fit
});
test('the smallest bin that holds the item is chosen, and the count per bin is the geometric one', () => {
  // 30×30×30 mm: model 9 inner 40×60×60 → 1×2×2 = 4 per bin; 8 items → 2 bins → 1 unit of 9
  const r = computeNeedsV2([row({ qty:8, length_cm:3, width_cm:3, height_cm:3 })], ctx);
  const a = r.allocations[0];
  assert.equal(a.target, 'רב תא 9'); assert.equal(a.perCell, 4); assert.equal(a.cells, 2); assert.equal(a.units, 1);
});
test('#3 both limits are honoured for other products (count AND volume)', () => {
  // 100 binders, each 30×8×30 cm = 7.2 L → by volume ceil(720/450)=2, by count ceil(100/60)=2; 200 binders → 4 vs 4; small binders: count wins
  const r = computeNeedsV2([row({ kind:'documents', qty:130, length_cm:10, width_cm:2, height_cm:10 })], ctx);   // 0.2 L each → by volume 1, by count 3
  assert.equal(r.needs[0].count, 3);
  const r2 = computeNeedsV2([row({ kind:'documents', qty:10, length_cm:100, width_cm:50, height_cm:50 })], ctx);   // 250 L each → by volume 6, by count 1
  assert.equal(r2.needs[0].count, 6);
});
test('#4 every housing keeps its own composition – no copy of the first one', () => {
  // housing 400 tall: units of 9 (100) and 2 (300). 3×#9 + 2×#2 → [9,9,9] (300) then 2 can't fit (100 left) → [2] → [2]
  const rows = [row({ name:'a', qty:4 * 9 * 3, length_cm:3, width_cm:3, height_cm:3 }), row({ name:'b', qty:2 * 2, length_cm:18, width_cm:22, height_cm:18 })];
  const r = computeNeedsV2(rows, ctx);
  const houses = r.needs.filter(n => n.house);
  const all = houses.flatMap(h => h.settings.comp.map(c => ({ ...c, times:h.count })));
  const total = (m) => all.filter(c => c.model === m).reduce((s, c) => s + c.count * c.times, 0);
  assert.equal(total(9), 3); assert.equal(total(2), 2);                 // every unit exactly once
  assert.ok(houses.length >= 2);                                        // two different compositions, not one cloned
});
test('#5 weight: a verified limit caps the count; an unknown limit is "unverified", never unlimited', () => {
  // 30 mm cube, 0.4 kg each: model 9 has no load figure → unverified (geometry 4 per bin)
  const a = computeNeedsV2([row({ qty:8, length_cm:3, width_cm:3, height_cm:3, weight_kg:0.4 })], ctx).allocations[0];
  assert.equal(a.target, 'רב תא 9'); assert.equal(a.load, 'unverified');
  // 5 cm cube 0.6 kg: fits 6 (60 mm inner) – geometry 1×1×1=1; load 1 kg → 1 → per 1, checked
  const b = computeNeedsV2([row({ qty:3, length_cm:5, width_cm:5, height_cm:5, weight_kg:0.6 })], ctx).allocations[0];
  assert.equal(b.target, 'רב תא 6'); assert.equal(b.load, 'checked'); assert.equal(b.perCell, 1);
  // 5 cm cube 1.5 kg: too heavy for #6 (1 kg) → next bin that fits and holds it (#5, 2 kg)
  const c = computeNeedsV2([row({ qty:3, length_cm:5, width_cm:5, height_cm:5, weight_kg:1.5 })], ctx).allocations[0];
  assert.equal(c.target, 'רב תא 5');
  // 20 kg: too heavy for every bin → unallocated
  const d = computeNeedsV2([row({ qty:1, length_cm:5, width_cm:5, height_cm:5, weight_kg:20 })], ctx);
  assert.equal(d.unallocated[0].reason, 'too_heavy_for_bins');
});
test('legacy rows: typed values are ENTERED, photo values ESTIMATED – nothing becomes verified or measured', () => {
  const t = legacyRowToCard(row({ qty:5, length_cm:10 }));
  assert.equal(t.unitDimensionsMm.l.status, STATUS.ENTERED); assert.equal(t.unitDimensionsMm.l.source, SOURCE.USER_ENTERED);
  assert.equal(t.qtyOnHand.status, STATUS.ENTERED);
  const p = legacyRowToCard(row({ length_cm:10, from_photo:true }));
  assert.equal(p.unitDimensionsMm.l.status, STATUS.ESTIMATED);
  assert.equal(p.unitDimensionsMm.w.status, STATUS.UNKNOWN); assert.equal(p.unitDimensionsMm.w.value, null);
  const all = JSON.stringify([t, p]);
  assert.ok(!all.includes('"verified"') && !all.includes('"measured"') && !all.includes('user_confirmed'));
});
test('#10 plan coverage: placed products count only up to what is required', () => {
  const req = [{ key:'a', count:4 }, { key:'b', count:2 }];
  assert.equal(planCoverage(req, { a:4, b:0 }), 4 / 6);
  assert.equal(planCoverage(req, { a:10, b:0 }), 4 / 6);        // extra "a" does not make up for missing "b"
  assert.equal(planCoverage(req, { a:4, b:2 }), 1);
  assert.equal(planCoverage([], {}), null);
});

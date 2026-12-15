// PLANNING ENGINE 2.0 – Phase 0: the inventory table → which storage products and how many.
// Pure and deterministic: the page passes its own tables in `ctx` (MODELS, BIN_L, BIN_KG, BIN_IN, NEED_RULE, HOUSE),
// so the tests can run on made-up products. Replaces nothing: the v569 computeNeeds() stays as it is while PE2 is off.
//
// What it fixes (Delta Audit 15.12.2026, Phase 0 #1–#5):
//  1. a missing quantity is unknown – the item is not counted (the plan is a DRAFT), never "1"
//  2. an item that fits no tilt bin is NOT put into a #2 – it is unallocated, with the reason
//  3. when both a volume limit and a count limit exist, both are honoured (the larger number of products)
//  4. every tilt-bin housing keeps its own composition (identical ones are grouped), every unit is used once
//  5. weight per bin is checked against the bin's limit when both are known; an unknown limit is "not verified", never unlimited
import { legacyRowToCard, isKnown, STATUS } from './units.js';

const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
// how many identical boxes fit in a box, axis-aligned, any of the 6 turns (the data has no "this side up" yet)
export function gridFit(inner, item) {
  if (!inner || !item || inner.some(v => !(v > 0)) || item.some(v => !(v > 0))) return null;
  let best = 0;
  for (const p of PERMS) best = Math.max(best, Math.floor(inner[0] / item[p[0]]) * Math.floor(inner[1] / item[p[1]]) * Math.floor(inner[2] / item[p[2]]));
  return best;
}

const TILT = [9, 6, 5, 4, 3, 2];                       // smallest bin first

export function computeNeedsV2(rows, ctx) {
  const { MODELS, BIN_L, BIN_KG, BIN_IN, NEED_RULE, HOUSE, KIND_HE = {}, fill = 0.7 } = ctx;
  const needs = [], warn = [], unallocated = [], invalid = [], allocations = [], cards = [];
  const units = { wall:[], tamb:[], stand:[] };       // one entry per tilt-bin unit: its model
  const addNeed = (key, type, settings, he, count, why, extra = {}) => {
    const e = needs.find(o => o.key === key);
    if (e) { e.count += count; e.why.push(why); } else needs.push({ key, type, settings, he, count, why:[why], ...extra });
  };
  const miss = (card, reason, he) => unallocated.push({ itemId:card.itemId, name:card.name, kind:card.kind, reason, he });

  (rows || []).forEach((row, i) => {
    const card = legacyRowToCard(row, i); cards.push(card);
    const name = card.name || KIND_HE[card.kind] || 'פריט', rule = NEED_RULE[card.kind];
    if (card.qtyOnHand.invalid) { invalid.push({ itemId:card.itemId, name, field:'qty', why:card.qtyOnHand.invalid, raw:card.qtyOnHand.raw }); miss(card, 'qty_invalid', `"${name}" – כמות לא תקינה (${card.qtyOnHand.raw}): צריך מספר שלם, 0 ומעלה.`); return; }
    if (!rule) { miss(card, 'no_rule', `"${name}" – לא משויך לשום מוצר.`); return; }
    if (!isKnown(card.qtyOnHand)) { miss(card, 'qty_unknown', `"${name}" – חסרה כמות. לא חושב (לא כ-1).`); return; }
    const qty = card.qtyOnHand.value;
    if (qty === 0) { allocations.push({ itemId:card.itemId, name, qty:0, target:null, note:'כמות 0 – לא נדרש אחסון' }); return; }
    const D = card.unitDimensionsMm, dims = [D.l, D.w, D.h].every(isKnown) ? [D.l.value, D.w.value, D.h.value] : null;
    const sizeStatus = dims ? (D.l.status === STATUS.ESTIMATED || D.w.status === STATUS.ESTIMATED || D.h.status === STATUS.ESTIMATED ? STATUS.ESTIMATED : STATUS.ENTERED) : STATUS.UNKNOWN;
    const vol = dims ? dims[0] * dims[1] * dims[2] / 1e6 : null;                   // litres
    const wt = isKnown(card.weightKg) ? card.weightKg.value : null;

    if (rule.bins) {                                                              // tilt bins
      if (!dims) { miss(card, 'size_unknown', `"${name}" – חסרות מידות: אי אפשר לבדוק לאיזה תא של רב תא הוא נכנס.`); return; }
      let pick = null;
      for (const n of TILT) {
        const inner = BIN_IN(n), geo = gridFit(inner, dims);
        if (!geo) continue;                                                        // does not fit this bin at all
        const byVol = BIN_L[n] ? Math.floor(BIN_L[n] * fill / vol) : null;
        const kg = BIN_KG[n], byWt = wt !== null && kg !== null && kg !== undefined ? Math.floor(kg / wt) : null;
        const per = Math.min(geo, byVol === null ? Infinity : byVol, byWt === null ? Infinity : byWt);
        if (per >= 1) { pick = { n, per, geo, byVol, byWt, load:byWt !== null ? 'checked' : 'unverified' }; break; }
      }
      if (!pick) {
        const tooHeavy = wt !== null && TILT.some(n => gridFit(BIN_IN(n), dims) && BIN_KG[n] !== null && Math.floor(BIN_KG[n] / wt) < 1);
        miss(card, tooHeavy ? 'too_heavy_for_bins' : 'too_big_for_bins', tooHeavy ? `"${name}" – כבד מדי לתא של רב תא (${wt} ק"ג).` : `"${name}" – לא נכנס לאף תא של רב תא.`);
        return;
      }
      const cells = Math.ceil(qty / pick.per), u = Math.ceil(cells / pick.n);
      const where = /נעול|יקר|מאובטח|סגור/.test(card.notes) ? 'tamb' : isKnown(card.frequency) && card.frequency.value === 'daily' && rows.length > 2 ? 'stand' : 'wall';
      for (let k = 0; k < u; k++) units[where].push(pick.n);
      allocations.push({ itemId:card.itemId, name, qty, target:`רב תא ${pick.n}`, perCell:pick.per, cells, units:u, freeCells:u * pick.n - cells,
        sizeStatus, capacityStatus:'estimated', load:pick.load, limits:{ geometry:pick.geo, volume:pick.byVol, weight:pick.byWt } });
      addNeed('bins-' + pick.n, 'unit', { unit_bins:pick.n }, `רב תא ${pick.n} (${pick.n} תאים ליחידה)`, u, `${name}: ${cells} תאים (~${pick.per} בתא)`);
      if (pick.load === 'unverified') warn.push(`"${name}" – משקל ${wt === null ? 'לא ידוע' : 'לא נבדק מול עומס התא (אין נתון עומס לרב תא ' + pick.n + ')'}.`);
      return;
    }
    // other products: the per-unit capacities in NEED_RULE are estimates (not verified) – both limits are used when both exist
    const byVol = vol !== null && rule.litres ? Math.ceil(qty * vol / rule.litres) : null;
    const byQty = rule.perQty ? Math.ceil(qty / rule.perQty) : null;
    if (byVol === null && byQty === null) { miss(card, 'no_capacity', `"${name}" – אין נתון קיבולת למוצר ${rule.he}.`); return; }
    const c = Math.max(byVol || 0, byQty || 0);
    if (card.kind === 'heavy' && wt !== null && wt * qty > 300) warn.push(`"${name}" – משקל כולל ${wt * qty} ק"ג: צריך מידוף כבד.`);
    allocations.push({ itemId:card.itemId, name, qty, target:rule.he, units:c, sizeStatus, capacityStatus:'estimated', load:'unverified', limits:{ volume:byVol, count:byQty } });
    addNeed(rule.type + JSON.stringify(rule.settings), rule.type, rule.settings, rule.he, c, `${name} × ${qty}`, { gap:rule.gap, status:'estimated' });
  });

  // the tilt-bin units go into housings, stacked by height – each housing keeps ITS OWN composition
  const unitNeeds = needs.filter(o => o.type === 'unit');
  for (const [h, list] of Object.entries(units)) {
    if (!list.length) continue;
    const H = HOUSE[h], comps = []; let left = 0;
    list.slice().sort((a, b) => a - b).forEach(m => { const uh = MODELS[m].H; if (uh > left) { comps.push({}); left = H.stack; } left -= uh; const c = comps[comps.length - 1]; c[m] = (c[m] || 0) + 1; });
    const groups = new Map();
    comps.forEach(c => { const sig = Object.keys(c).sort().map(m => `${m}x${c[m]}`).join('+'); const g = groups.get(sig) || { comp:c, count:0 }; g.count++; groups.set(sig, g); });
    for (const [sig, g] of groups) {
      const comp = Object.entries(g.comp).map(([model, count]) => ({ model:+model, count }));
      addNeed(`house-${h}-${sig}`, H.type, { ...H.settings, comp }, `${H.he} (${comp.map(c => `${c.count}× רב תא ${c.model}`).join(' + ')})`, g.count, `${list.length} יחידות רב תא`, { house:true });
    }
  }
  const total = (rows || []).length;
  return {
    needs:[...needs.filter(o => o.house), ...needs.filter(o => o.type !== 'unit' && !o.house)], units:unitNeeds, warn, unallocated, invalid, allocations, cards,
    draft:unallocated.length > 0 || invalid.length > 0,
    coverage:{ items:total, allocated:allocations.filter(a => a.qty > 0).length, zero:allocations.filter(a => a.qty === 0).length, unallocated:unallocated.length },
  };
}

// how much of the required storage a laid-out plan really holds (fix #10): products placed per required product,
// capped at what is required – an extra product never makes up for a missing one
export function planCoverage(required, placed) {
  let need = 0, got = 0;
  for (const r of required || []) { const have = placed[r.key] || 0; need += r.count; got += Math.min(r.count, have); }
  return need ? got / need : null;
}

// PLANNING ENGINE 2.0 – units, unknowns and evidence (pure: no DOM, no THREE; used by the page and by node:test).
//
// Rules (Royi 15.12.2026):
//  - a missing value is UNKNOWN – never 0, never 1, never unlimited;
//  - what was typed / dictated is ENTERED, what the AI read from a photo is ESTIMATED, what someone measured is MEASURED,
//    and only an explicit confirmation from a trusted source is VERIFIED. Entered text is never promoted to verified.

export const UNKNOWN = null;

// how sure a value is – four separate levels, plus unknown
export const STATUS = Object.freeze({ ENTERED:'entered', ESTIMATED:'estimated', MEASURED:'measured', VERIFIED:'verified', NEEDS_REVIEW:'needs_review', UNKNOWN:'unknown',
  NOT_APPLICABLE:'not_applicable' });   // not_applicable: the field does not exist for this product / configuration – NOT a missing value
// where it came from
export const SOURCE = Object.freeze({
  USER_ENTERED:'user_entered',          // typed or dictated by the user – not confirmed, not measured
  USER_MEASURED:'user_measured',        // the user says they measured it (a measuring field, not free text)
  USER_CONFIRMED:'user_confirmed',      // the user explicitly confirmed a shown value (a deliberate action – never automatic)
  VISION_ESTIMATE:'vision_estimate',    // the AI read it from a photo
  CALIBRATED_PHOTO:'calibrated_photo',  // read from a photo against a reference object of exact size – still an estimate
  CATALOG:'catalog', MANUFACTURER:'manufacturer', MODEL_GEOMETRY:'model_geometry',
  OWNER_STATED:'owner_stated',          // the product owner (Royi) said it – entered, not verified
  PHOTO_ESTIMATE:'photo_estimate',      // read off supplier / site photos
  SUPPLIER_REFERENCE:'supplier_reference', // another supplier's catalogue (e.g. HUNI) – a reference, never a MEDIKUP fact
  ASSUMPTION:'assumption', UNKNOWN:'unknown', NOT_APPLICABLE:'not_applicable',
});
export const notApplicable = (note) => ({ value:null, source:SOURCE.NOT_APPLICABLE, status:STATUS.NOT_APPLICABLE, ...(note ? { note } : {}) });

export function evidence(value, source, status, extra = {}) {
  const known = value !== null && value !== undefined && !(typeof value === 'number' && !Number.isFinite(value));
  return { value:known ? value : null, source:known ? source : SOURCE.UNKNOWN, status:known ? status : STATUS.UNKNOWN, evidenceRefs:[], uncertainty:null, ...extra };
}
export const isKnown = (e) => !!e && e.status !== STATUS.UNKNOWN && e.status !== STATUS.NOT_APPLICABLE && e.value !== null && e.value !== undefined;

// a positive measure (cm, kg …): a number > 0, else unknown
export function posNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}
// a count of things: unknown (null), or a whole number ≥ 0 – a negative or fractional count is INVALID (not rounded, not dropped silently)
export function parseCount(v) {
  if (v === null || v === undefined || v === '') return { ok:true, value:null };
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  if (!Number.isFinite(n)) return { ok:false, value:null, why:'not_a_number' };
  if (n < 0) return { ok:false, value:null, why:'negative' };
  if (!Number.isInteger(n)) return { ok:false, value:null, why:'not_whole' };
  return { ok:true, value:n };
}
export const cmToMm = (v) => v === null ? null : Math.round(v * 10 * 100) / 100;

// the inventory row as the v569 wizard stores it → an item card with evidence per field.
// Nothing here is VERIFIED or MEASURED: the old rows do not say that anyone measured or confirmed a value.
export function legacyRowToCard(row, index = 0) {
  const r = row || {};
  const sizeSrc = r.from_photo ? [SOURCE.VISION_ESTIMATE, STATUS.ESTIMATED] : [SOURCE.USER_ENTERED, STATUS.ENTERED];
  const dim = (cm) => { const v = posNum(cm); return evidence(v === null ? null : cmToMm(v), ...sizeSrc, { unit:'mm' }); };
  const q = parseCount(r.qty);
  return {
    itemId:r.itemId || `legacy-${index + 1}`,
    name:String(r.name || '').trim(),
    kind:r.kind || 'other',
    unitDimensionsMm:{ l:dim(r.length_cm), w:dim(r.width_cm), h:dim(r.height_cm) },
    sizeBasis:r.size_basis || '',
    qtyOnHand:q.ok ? evidence(q.value, SOURCE.USER_ENTERED, STATUS.ENTERED, { unit:r.unit || 'pcs' }) : evidence(null, SOURCE.UNKNOWN, STATUS.UNKNOWN, { invalid:q.why, raw:r.qty }),
    quantityUnit:r.unit || 'pcs',
    weightKg:evidence(posNum(r.weight_kg), SOURCE.USER_ENTERED, STATUS.ENTERED, { unit:'kg' }),
    frequency:evidence(r.freq || null, SOURCE.USER_ENTERED, STATUS.ENTERED),
    notes:String(r.notes || ''),
    legacy:{ ...r },                      // the original row, untouched
  };
}

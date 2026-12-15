// PLANNING ENGINE 2.0 – COMMERCIAL data, kept apart from the planning data (Royi 15.12).
// SKUs, catalogue codes, prices and "which configurations are sold". The planner AI never gets this file (contextFor reads only
// families.js / components.js); it is for quotes and the catalogue. Mostly unknown.
const U = (note) => ({ value:null, source:'unknown', status:'unknown', ...(note ? { note } : {}) });
const none = { status:'unknown', note:'which configurations MEDIKUP sells, their SKUs and prices are not in the data', items:[] };
const TILT_SKU = { 2:'2020', 3:'2030', 4:'2040', 5:'2050', 6:'2060', 9:'2090' };
const PICK_CODE = { 1:'PSA5319', 2:'PSA3219', 3:'PSA2113', 4:'PSA1108' };
export const COMMERCIAL = {
  components:{
    ...Object.fromEntries(Object.entries(TILT_SKU).map(([n, sku]) => [`tilt.${n}`, { sku:{ value:sku, source:'catalog', status:'entered', ref:'MEDIKUP list in the code' }, price:U() }])),
    ...Object.fromEntries(Object.entries(PICK_CODE).map(([m, code]) => [`pick.${m}`, { code:{ value:code, source:'catalog', status:'entered' }, price:U() }])),
  },
  families:{
    unit:{ status:'entered', note:'SKU per model (components tilt.*); price unknown', items:Object.entries(TILT_SKU).map(([m, sku]) => ({ model:+m, sku, price:U() })) },
    arc:{ status:'entered', note:'codes from the catalogue (components pick.*); price unknown', items:Object.entries(PICK_CODE).map(([m, code]) => ({ model:+m, code, price:U() })) },
    lf:{ status:'unknown', note:'a BOM table exists in the model (codes from the manufacturer catalogue), no prices', items:[] },
    fortis:{ status:'unknown', note:'supplier reference codes exist in the brief – not MEDIKUP SKUs', items:[] },
    furn:{ status:'not_for_sale', items:[] },
  },
};
export const commercialFor = (type) => COMMERCIAL.families[type] || none;

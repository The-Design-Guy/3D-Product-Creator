// PLANNING ENGINE 2.0 – Phase 1: the DNA API. Pure; used by the page, by api/*.js (server-side validation) and by tests.
//   plannerTypes()             every family the planner may use (all of them – FORTIS and the TOP families included)
//   validateProduct(p)         { ok, errors[] } – a product the AI proposed: known type, only that family's settings, values in range
//   pe2PlannerSchemaPatch(s)   adds the missing families and their settings to a strict JSON schema (design.js / scene.js / recreate.js)
//   contextFor({ types })      a SHORT text about the families a task needs – the AI never gets the whole registry
//   missingFacts()             every unknown / needs-review PLANNING fact, once: shared components once, families only for their own
//                              facts; not_applicable fields and commercial data are left out
//   applicability(type, s)     the fields that do not exist for THIS configuration (e.g. no mobile load for a stand on legs)
//   factsFor(type, s)          the family's facts with those fields set to not_applicable
// Commercial data (SKU / codes / prices) lives in commercial.js and is never part of the planner context.
import { FAMILIES, FAMILY_TYPES, SETTING_ENUMS, COMPONENTS } from './families.js';
export { FAMILIES, FAMILY_TYPES, COMPONENTS };

export const plannerTypes = () => FAMILY_TYPES.slice();
const nul = (t) => ({ anyOf:[t, { type:'null' }] });

// the settings objects of the families that the v569 planner did not know (same shapes as api/scene.js, + FORTIS)
export const PLANNER_OBJECTS = {
  tonon:{ bays_cm:{ type:'array', items:{ type:'number' } }, depth_cm:{ enum:[30, 37.5, 45, 52.5, 60] }, height_cm:{ enum:[95, 125, 155, 170, 185, 200, 215, 245] }, shelves:{ type:'integer' }, wheels:{ type:'boolean' },
    rails:{ enum:['none', 'front', 'back', 'back_sides', 'front_back', 'all'] }, back_to_back:{ type:'boolean' }, corner:{ enum:['none', 'left', 'right', 'both'] } },
  salus:{ kind:{ enum:['static', 'cart'] }, front:{ enum:['E', 'U'] }, columns:{ enum:[1, 2, 3] }, height_cm:{ enum:[113, 137, 164, 188] }, fill:{ enum:['none', '5', '10', '20', 'mixed'] },
    tray_kind:{ enum:['tray', 'basket'] }, tray_color:{ enum:['grey', 'clear', 'blue', 'cream'] }, top_cover:{ type:'boolean' }, push_handle:{ type:'boolean' }, basket_pull:{ type:'boolean' },
    labels:{ enum:['none', 'w', 'y', 'b', 'g', 'r', 'mix'] }, dividers:{ enum:['none', '2', '2x4', '1x1'] } },
  king:{ width_cm:{ enum:[92, 122, 138, 152, 182] }, depth_cm:{ enum:[46, 61] }, post_height_cm:{ enum:[160, 188, 218] }, mobile:{ type:'boolean' }, shelves:{ type:'integer', minimum:1, maximum:8 }, guards:{ enum:['none', 'middle', 'all', 'keep'] } },
  simabin:{ kind:{ enum:['stat', 'trol', 'single'] }, cols:{ type:'integer', minimum:1, maximum:15 }, upper_shelves:{ type:'integer', minimum:0, maximum:2 }, color:{ enum:['blue', 'grey'] },
    div_long:{ type:'boolean' }, div_trans:{ type:'integer', minimum:0, maximum:3 }, side_panels:{ type:'boolean' }, back_panel:{ type:'boolean' }, top_panel:{ type:'boolean' } },
  simatop:{ kind:{ enum:['cabinet', 'trolley'] }, cols:{ enum:[2, 3] }, stack:{ enum:['grey34', 'clear6', 'trolley43', 'empty'] }, side_panels:{ type:'boolean' }, back_panel:{ type:'boolean' }, top_panel:{ type:'boolean' },
    trolley_walls:{ type:'boolean' }, labels:{ enum:['none', 'w', 'y', 'b', 'g', 'r', 'mix'] }, dividers:{ enum:['none', '2', '2x4', '1x1'] }, rails:{ enum:['h', 't', 'a'] } },
  tray:{ size:{ enum:['6040', '3040'] }, kind:{ enum:['tray', 'basket'] }, height_cm:{ enum:[5, 10, 15, 20] }, color:{ enum:['grey', 'clear', 'blue', 'cream'] }, front:{ enum:['long', 'short'] }, handle:{ type:'boolean' },
    dividers:{ enum:['none', '2', '2x4', '1x1'] }, label:{ enum:['none', 'w', 'y', 'b', 'g', 'r'] } },
  fortis:{ preset:{ enum:['cabinet-6', 'cabinet-7', 'trolley-5', 'trolley-6', 'item-1', 'item-3', 'item-5', 'item-6', 'item-8'] }, finish:{ enum:['grey', 'blue', 'mix', 'dark'] } },
};
const jsonType = (d) => d.enum ? (typeof d.enum[0] === 'number' ? 'number' : 'string') : d.type;
const objSchema = (key, desc) => { const P = PLANNER_OBJECTS[key];
  return nul({ type:'object', additionalProperties:false, required:Object.keys(P), description:desc, properties:Object.fromEntries(Object.entries(P).map(([k, d]) => [k, d.type === 'array' ? d : nul({ type:jsonType(d), ...(d.enum ? { enum:d.enum } : {}), ...(d.minimum !== undefined ? { minimum:d.minimum } : {}), ...(d.maximum !== undefined ? { maximum:d.maximum } : {}) })])) }); };

// a strict JSON schema of the plan / scene commands → the same schema that also knows every family (PE2 only)
// returns a PATCHED COPY – the shared enum arrays of the v569 schema (e.g. PTYPES) are never mutated
export function pe2PlannerSchemaPatch(schema0) {
  const schema = JSON.parse(JSON.stringify(schema0));
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.enum) && o.enum.includes('mdoor') && o.enum.includes('tech')) for (const t of FAMILY_TYPES) if (!o.enum.includes(t)) o.enum.push(t);
    if (o.properties && o.properties.tech_variant && Array.isArray(o.required)) {            // the product's settings object
      for (const k of Object.keys(PLANNER_OBJECTS)) if (!o.properties[k]) { o.properties[k] = objSchema(k, `${k} only; null = keep / not this product`); o.required.push(k); }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  walk(schema); return schema;
}

const inEnum = (v, list) => list.includes(v);
const settingOk = (key, v, type) => {
  if (v === null || v === undefined) return true;
  if (key === 'comp') return Array.isArray(v) && v.every(c => c && inEnum(c.model, SETTING_ENUMS.comp_model) && Number.isInteger(c.count) && c.count >= 0);
  if (key === 'height_cm') return typeof v === 'number' && (type === 'wall' ? [60, 120, 200] : type === 'stand' ? [116, 180, 200] : [v]).includes(v);
  if (key === 'doors') return typeof v === 'boolean';
  if (key === 'wb_tools') return typeof v === 'boolean';
  if (SETTING_ENUMS[key]) return inEnum(v, SETTING_ENUMS[key]);
  if (PLANNER_OBJECTS[key]) { if (typeof v !== 'object') return false;
    return Object.entries(v).every(([k, x]) => { const d = PLANNER_OBJECTS[key][k]; if (!d) return false; if (x === null) return true; if (d.enum) return d.enum.includes(x);
      if (d.type === 'boolean') return typeof x === 'boolean'; if (d.type === 'integer') return Number.isInteger(x) && (d.minimum === undefined || x >= d.minimum) && (d.maximum === undefined || x <= d.maximum);
      if (d.type === 'array') return Array.isArray(x); return true; }); }
  return true;                                       // the object settings of the v569 schema (shelving, lafortezza) are checked by their own JSON schema
};
const COMP_MODELS = { excl:[4, 5, 6, 9], part:[3, 4, 5, 6, 9], tamb:[3, 4, 5, 6, 9] };
// which family a setting belongs to – a bound setting on another family is an error; settings not listed here are
// generic scene options (labels, fill, wings …) and are left to the JSON schema
export const BOUND = {
  comp:['stand', 'excl', 'part', 'quad', 'wall', 'tamb'], base:['stand', 'quad'], top:['excl', 'part', 'quad'], stand_type:['stand'], height_cm:['stand', 'wall'],
  cols:['part'], tena_size:['tena'], doors:['tena'], md_color:['mdoor'], bin_layout:['mtamb', 'mdoor'], tech_variant:['tech'], door_acc:['tech'],
  wb_variant:['wb'], wb_tools:['wb'], wb_top:['wb'], furn_kind:['furn'], width_cm:['furn'], shelving:['shelf'], lafortezza:['lf'],
  tonon:['tonon'], salus:['salus'], king:['king'], simabin:['simabin'], simatop:['simatop'], tray:['tray'], fortis:['fortis'],
};
// a product the AI proposed → { ok, errors }. Checked on the SERVER (api/design.js, scene.js, recreate.js) when PE2 is on
export function validateProduct(p) {
  const errors = [];
  if (!p || typeof p !== 'object') return { ok:false, errors:[{ code:'no_product', he:'אין מוצר' }] };
  const F = FAMILIES[p.type];
  if (!F) return { ok:false, errors:[{ code:'unknown_type', he:`סוג מוצר לא קיים בספרייה: ${p.type}` }] };
  const st = p.settings || {};
  for (const [k, v] of Object.entries(st)) {
    if (v === null || v === undefined || (Array.isArray(v) && !v.length)) continue;
    if (BOUND[k] && !BOUND[k].includes(p.type)) { errors.push({ code:'setting_not_for_type', key:k, he:`ההגדרה ${k} לא שייכת ל${F.name.he}` }); continue; }
    if (!settingOk(k, v, p.type)) errors.push({ code:'bad_value', key:k, he:`ערך לא חוקי ב-${k} של ${F.name.he}` });
    if (k === 'comp' && COMP_MODELS[p.type] && Array.isArray(v) && v.some(c => c && !COMP_MODELS[p.type].includes(c.model))) errors.push({ code:'model_not_for_type', key:k, he:`דגם רב תא שלא נכנס ל${F.name.he}` });
    if (k === 'doors' && v === true && st.tena_size === 7) errors.push({ code:'doors_size', key:k, he:'דלתות הזזה רק בתא נע 4 / 10' });
  }
  return { ok:errors.length === 0, errors };
}

// only what the task needs: one short line per requested family
export function contextFor({ types = FAMILY_TYPES, floorOnly = false, max = 30 } = {}) {
  const fmt = (f) => typeof f === 'object' && f && 'value' in f ? (f.value === null ? 'unknown' : `${typeof f.value === 'object' ? JSON.stringify(f.value) : f.value} [${f.status}]`) : '';
  const clr = (F) => { const c = F.openings && F.openings.clearanceFrontMm; if (!c || !c.value) return ''; const v = Object.entries(c.value).map(([k, x]) => `${k} ${Array.isArray(x.front) ? x.front.join('–') : x.front}`).join(', ');
    return `; open reaches past the front (model, mm): ${v}`; };
  const out = [];
  for (const t of types) { const F = FAMILIES[t]; if (!F || (floorOnly && !F.floorProduct)) continue;
    const outer = F.outer ? Object.entries(F.outer).slice(0, 2).map(([k, v]) => `${k} ${fmt(v)}`).join('; ') : F.presets ? Object.entries(F.presets).map(([k, v]) => `${k} ${fmt(v)}`).join('; ') : F.options ? Object.entries(F.options).map(([k, v]) => `${k} ${fmt(v)}`).join('; ') : F.variants ? Object.entries(F.variants).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : fmt(v)}`).join('; ') : '';
    out.push(`- ${t} – "${F.name.he}" (${F.name.en}) – ${F.role}; ${F.floorProduct ? 'floor' : 'not a floor product'}; mounting: ${(F.mounting || []).join(', ')}${F.accessFaces ? `; access: ${F.accessFaces.join(', ')}` : ''}${outer ? `; size mm: ${outer}` : ''}; settings: ${(F.planner || []).join(', ') || 'none'}${clr(F)}${F.restrictions ? `; MUST: ${F.restrictions.join('; ')}` : ''}`);
    if (out.length >= max) break; }
  return out.join('\n');
}

const isFact = (o) => o && typeof o === 'object' && 'status' in o && 'source' in o && 'value' in o;
const NAf = (note) => ({ value:null, source:'not_applicable', status:'not_applicable', note });
// the fields that do not exist for one configuration (planner settings) – applied on top of the family's own not_applicable fields
export function applicability(type, s = {}) {
  const out = [], na = (path, why) => out.push({ path, why });
  const fx = (s.fortis || {}).preset, sal = (s.salus || {}).kind, st = (s.simatop || {}).kind, sb = (s.simabin || {}).kind;
  if (['stand', 'quad'].includes(type) && s.base === 'legs') na('loads.mobileKg', 'on legs – not mobile');
  if (type === 'tech' && [1, 2].includes(s.tech_variant)) na('compartments.drawers', 'this variant has no drawers');
  if (type === 'tech' && [3, 4].includes(s.tech_variant)) na('compartments.components', 'no pick bins inside – door bins only (door_acc)');
  if (type === 'salus' && sal === 'static') na('loads.mobileKg', 'a static rack');
  if (type === 'simatop' && st === 'cabinet') na('loads.mobileKg', 'a cabinet on feet');
  if (type === 'simabin' && sb === 'stat') na('loads.mobileKg', 'a stationary unit');
  if (type === 'fortis' && fx) {
    if (/^item-(1|3|5)$/.test(fx)) { na('compartments.drawers', 'a shutter cabinet – no drawers'); na('loads.perCompartmentKg', 'no drawers'); }
    else na('openings.shutterMm', 'no shutter in this product');
    if (!/^trolley-/.test(fx)) na('loads.mobileKg', 'not on casters');
  }
  return out;
}
export function factsFor(type, settings = {}) {
  const F = FAMILIES[type]; if (!F) return null;
  const C = JSON.parse(JSON.stringify(F));
  for (const { path, why } of applicability(type, settings)) { const k = path.split('.'), last = k.pop(); let o = C; for (const x of k) o = o && o[x]; if (o && last in o) o[last] = NAf(why); }
  return C;
}
// every unknown / needs-review PLANNING fact – a shared component's facts once (under the component), a family only for its own
export function missingFacts() {
  const walk = (o, path, list) => {
    if (!o || typeof o !== 'object') return;
    if (isFact(o)) { if (o.status === 'unknown' || o.status === 'needs_review') list.push({ path, status:o.status, value:o.value, note:o.note || '', ref:o.ref || '' }); return; }
    if (o.ref === 'components') return;                                     // a pointer – the fact is asked for in the component
    for (const [k, v] of Object.entries(o)) walk(v, path ? `${path}.${k}` : k, list);
  };
  const families = {}, components = {};
  for (const [id, C] of Object.entries(COMPONENTS)) { const list = []; walk(C, '', list); components[id] = { he:C.he, kind:C.kind, missing:list }; }
  for (const [t, F] of Object.entries(FAMILIES)) { const list = []; walk(F, '', list); families[t] = { name:F.name, missing:list, components:(F.compartments && F.compartments.components) || [] }; }
  return { components, families };
}
// every fact of the DNA (families + components) with its path – for the checks in tests/pe
export function allFacts() {
  const out = [], walk = (o, path) => { if (!o || typeof o !== 'object') return; if (isFact(o)) { out.push({ path, ...o }); return; } for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`); };
  for (const [id, C] of Object.entries(COMPONENTS)) walk(C, `component:${id}`);
  for (const [t, F] of Object.entries(FAMILIES)) walk(F, `family:${t}`);
  return out;
}

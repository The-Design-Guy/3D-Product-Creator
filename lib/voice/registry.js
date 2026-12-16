// VOICE ENGINE 2.0 – the PRODUCT VOICE REGISTRY. Generated on the fly from the code's own sources – never a separate catalogue:
//   families, names, settings  → the Product DNA (lib/pe/dna: FAMILIES, SETTING_ENUMS, PLANNER_OBJECTS)
//   what people call them      → lib/voice/aliases.js (each alias with its source)
//   doors / windows / obstacles / furniture → lib/voice/objects.gen.js (generated from index.html by tools/voice-objects.mjs)
// The registry lists what the 3D builder can CONFIGURE (the model tier). It says nothing about what MEDIKUP sells, SKUs, prices or loads.
// Works whether PE2 is on or off (it only reads the DNA files).
import { FAMILIES, SETTING_ENUMS } from '../pe/dna/families.js';
import { PLANNER_OBJECTS } from '../pe/dna/index.js';
import { FAMILY_ALIASES, NOT_PRODUCTS } from './aliases.js';
import { OBJECT_LIBRARY } from './objects.gen.js';

export const REGISTRY_VERSION = 1;
// the scene ops the app's executor really implements (index.html executeOps0) – per family, only those that apply
const BASE_ACTIONS = ['add', 'delete', 'duplicate', 'move', 'move_to', 'rotate', 'rotate_to', 'select', 'set', 'contents', 'labels'];
const TILT_HOSTS = ['unit', 'stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb'];
const DOORS = ['mdoor', 'tech', 'lock', 'tena'];
const TAMBOUR = ['tamb', 'mtamb'];
// the legacy voice schema (api/scene.js TYPES, v576): FORTIS is missing there – it reaches voice only through the V2 path
export const LEGACY_SCENE_TYPES = ['unit', 'stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb', 'mtamb', 'mdoor', 'tech', 'arc', 'furn', 'lock', 'wb', 'shelf', 'lf', 'tonon', 'salus', 'simatop', 'simabin', 'king', 'tray'];
// numbers that NAME a model (not a quantity): "רב תא 6" = model 6, "ארקלית 3" = model 3, "דלוקס 4 כנפיים" = size 4
export const MODEL_NUMBERS = { unit:{ setting:'comp.model', values:[2, 3, 4, 5, 6, 9] }, arc:{ setting:'arc', values:[1, 2, 3, 4] }, tena:{ setting:'tena_size', values:[4, 7, 10], word:['כנפיים', 'wings'] }, tech:{ setting:'tech_variant', values:[1, 2, 3, 4] }, wb:{ setting:'wb_variant', values:[1, 2, 3] } };

const settingsOf = (t, F) => {
  const out = {};
  for (const k of F.planner || []) {
    if (PLANNER_OBJECTS[k]) out[k] = Object.fromEntries(Object.entries(PLANNER_OBJECTS[k]).map(([s, d]) => [s, d.enum ? { values:d.enum } : { type:d.type, ...(d.minimum !== undefined ? { min:d.minimum } : {}), ...(d.maximum !== undefined ? { max:d.maximum } : {}) }]));
    else if (SETTING_ENUMS[k]) out[k] = { values:SETTING_ENUMS[k] };
    else if (k === 'comp') out[k] = { type:'array', of:{ model:SETTING_ENUMS.comp_model, count:'integer ≥ 0' } };
    else if (k === 'height_cm') out[k] = { values:t === 'wall' ? [60, 120, 200] : t === 'stand' ? [116, 180, 200] : null };
    else out[k] = { type:'object', note:'settings object of the legacy voice schema (api/scene.js)' };
  }
  return out;
};
export function buildRegistry() {
  const families = Object.entries(FAMILIES).map(([id, F]) => ({
    id, kind:'product', names:{ he:F.name.he, en:F.name.en }, aliases:FAMILY_ALIASES[id] || [],
    settings:settingsOf(id, F), modelNumber:MODEL_NUMBERS[id] || null,
    actions:[...BASE_ACTIONS, ...(TILT_HOSTS.includes(id) ? ['bins'] : []), ...(DOORS.includes(id) ? ['doors'] : []), ...(TAMBOUR.includes(id) ? ['tambour'] : [])],
    floorProduct:F.floorProduct !== false, legacyVoice:LEGACY_SCENE_TYPES.includes(id), tier:'model (configurable in the builder) – not a statement of what is sold' }));
  const objects = [
    ...OBJECT_LIBRARY.openings.map(o => ({ id:`opening.${o.kind}.${o.k}`, kind:'opening', names:{ he:o.he, en:`${o.k} ${o.kind}` }, actions:['add', 'set', 'remove'] })),
    ...OBJECT_LIBRARY.obstacles.map(o => ({ id:`obstacle.${o.k}`, kind:'obstacle', names:{ he:o.he, en:o.k }, actions:o.k === 'proxy' ? ['set'] : ['add', 'set', 'remove'] })),
    ...OBJECT_LIBRARY.furniture.map(o => ({ id:`furniture.${o.k}`, kind:'furniture', names:{ he:`${o.groupHe} – ${o.he}`, en:o.k }, actions:BASE_ACTIONS.filter(x => x !== 'contents' && x !== 'labels') })),
  ];
  return { version:REGISTRY_VERSION, families, objects, protectedNote:'existing objects of an approved room baseline (SCN.room.actual) are facts – changed only through the room review, never by a voice command' };
}
export const REGISTRY = buildRegistry();

// ---- matching names in a transcript (no guessing: every family an alias may mean is returned; shared aliases = ambiguous)
export const normText = (s) => String(s || '').toLowerCase().replace(/[״"׳'`]/g, '').replace(/[-–—_]/g, ' ').replace(/\s+/g, ' ').trim();
const ALIAS_INDEX = (() => {
  const m = new Map();
  for (const f of REGISTRY.families) for (const t of new Set([f.names.he, f.names.en, ...f.aliases.map(x => x.text)])) {
    const k = normText(t); if (!k || NOT_PRODUCTS.includes(k)) continue; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(f.id); }
  return [...m.entries()].map(([k, ids]) => ({ k, ids:[...ids] })).sort((a, b) => b.k.length - a.k.length);
})();
export const ambiguousAliases = () => ALIAS_INDEX.filter(x => x.ids.length > 1);
// Hebrew prefixes that may stick to a name: ו ה ב ל מ ש כ (e.g. "והקינג", "לסלוס")
const HEB_PREFIX = '(?:[והבלמשכ]{0,2})';
export function matchFamilies(text) {
  const s = ' ' + normText(text) + ' ', used = new Array(s.length).fill(false), out = [];
  for (const { k, ids } of ALIAS_INDEX) {
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`(?<=[\\s(])${/[א-ת]/.test(k[0]) ? HEB_PREFIX : ''}${esc}(?=[\\s.,!?)])`, 'g');
    let m; while ((m = re.exec(s))) { const a = m.index, b = a + m[0].length; if (used.slice(a, b).some(Boolean)) continue; for (let i = a; i < b; i++) used[i] = true;
      out.push({ alias:k, ids, ambiguous:ids.length > 1, at:a - 1 }); }
  }
  return out.sort((x, y) => x.at - y.at);
}
// ---- a short vocabulary for the transcription prompt: every family's names (HE + EN) and the scene's own words. Not the 800 KB catalogue.
export function vocabulary({ sceneNames = [], max = 900 } = {}) {
  // priority: every family name (both languages) → the scene's own names → units → extra aliases (cut first when the prompt is full)
  const fams = REGISTRY.families.filter(f => f.id !== 'furn'), names = fams.flatMap(f => [f.names.he, f.names.en]);
  const extra = fams.flatMap(f => f.aliases.filter(x => x.source !== 'translit').slice(0, 3).map(x => x.text));
  const words = [...new Set([...names, ...sceneNames.map(String).slice(0, 20), 'ס"מ', 'מטר', 'מ"מ', 'cm', 'meter', 'mm', 'inch', ...extra])];
  let out = ''; for (const w of words) { if ((out + ', ' + w).length > max) break; out += (out ? ', ' : '') + w; }
  return out;
}
// ---- coverage: the app's families / object library against the registry (used by the tests and the audit report)
export function coverage({ appTypes = [], library = OBJECT_LIBRARY } = {}) {
  const fids = new Set(REGISTRY.families.map(f => f.id)), oids = new Set(REGISTRY.objects.map(o => o.id));
  const missingFamilies = appTypes.filter(t => !fids.has(t));
  const missingObjects = [...library.openings.map(o => `opening.${o.kind}.${o.k}`), ...library.obstacles.map(o => `obstacle.${o.k}`), ...library.furniture.map(o => `furniture.${o.k}`)].filter(k => !oids.has(k));
  const noAliases = REGISTRY.families.filter(f => !f.aliases.length).map(f => f.id);
  const badSettings = REGISTRY.families.flatMap(f => (FAMILIES[f.id].planner || []).filter(k => !(k in f.settings)).map(k => `${f.id}.${k}`));
  const noLegacyVoice = REGISTRY.families.filter(f => !f.legacyVoice).map(f => f.id);
  return { missingFamilies, missingObjects, noAliases, badSettings, ambiguous:ambiguousAliases(), noLegacyVoice };
}

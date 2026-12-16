// PE2 Phase 2.1 – OBJECT INTELLIGENCE: the planning layer of every object the app can place or recognise.
// For every kind (openings, obstacles, furniture, storage products) the same fields, each Evidence { value, source, status, method?, note? }:
//   envelope        its physical size / how it is measured
//   openingSpace    the room its moving parts need (door swing, drawers, tilt bins …)
//   serviceSpace    room needed to service / maintain it
//   accessSpace     room needed to reach / operate it
//   heightFromFloor where it sits in height
//   fixing          wall / floor / ceiling / none
//   movable, removable
//   placementRules  limits on placing products around it
//   planningCritical whether its geometry must be MEASURED for a room to be "planning ready" (decorative things are not)
// RULE (Royi 15.12): no invented sizes or code clearances. A value the data does not have stays UNKNOWN with a note of what is missing.
// MANDATORY: every object kind in the app's library must have a record here – tests/pe/objects.test.js fails the build otherwise.
import { FAMILIES } from '../dna/families.js';
import { FAMILY_GEOM } from '../dna/geometry.gen.js';

const E = (value, source, status, extra = {}) => ({ value, source, status, ...extra });
const U = (note) => ({ value:null, source:'unknown', status:'unknown', ...(note ? { note } : {}) });
const NA = (note) => ({ value:null, source:'not_applicable', status:'not_applicable', ...(note ? { note } : {}) });
const DER = (v, method) => E(v, 'derived', 'estimated', { method });                 // follows from the object's own geometry
const ASM = (v, note) => E(v, 'assumption', 'estimated', { note });                  // a reasonable default, to confirm
const RULE = (v, note) => E(v, 'app_rule', 'needs_review', { note });                // a HISTORGIC planning rule – not a code requirement
const PER = (field) => E(`per object: ${field}`, 'observed', 'per_object', { note:'measured / estimated on each object in the room' });
const NO_CODE = (what) => U(`${what} – set by local regulations / the site; not in the data, never assumed`);

const base = (o) => ({ envelope:U(), openingSpace:U(), serviceSpace:U(), accessSpace:U(), heightFromFloor:U(), fixing:U(), movable:U(), removable:U(), placementRules:[], planningCritical:E(true, 'app_rule', 'entered'), ...o });

// ---- openings (OPEN_TYPES)
const DOOR_ZONE = RULE('keep 1000 mm clear in front of a door', 'the planner\'s own check (PE2 Phase 0 planCheck) – a HISTORGIC rule, not a building-code clearance');
const door = (o) => base({ envelope:PER('clear width × height, offset along the wall'), heightFromFloor:E(0, 'derived', 'estimated', { method:'a door starts at the floor' }), fixing:ASM('wall'),
  movable:ASM(false, 'part of the building'), removable:ASM(false, 'part of the building'), accessSpace:NO_CODE('the clear passage a door needs'), placementRules:[DOOR_ZONE, ASM('nothing may block the opening')], ...o });
const OPENINGS = {
  'door.single':door({ openingSpace:DER({ kind:'swing', radius:'= leaf width', side:'unknown', direction:'unknown' }, 'a hinged leaf sweeps a quarter circle of its own width; hinge side and in / out are not recognised from photos yet') }),
  'door.double':door({ openingSpace:DER({ kind:'swing', radius:'= half the width (each leaf)', side:'both', direction:'unknown' }, 'two leaves, each sweeps a quarter circle of its width') }),
  'door.sliding':door({ openingSpace:NA('slides along the wall'), placementRules:[DOOR_ZONE, DER('the wall beside the opening must stay free for the leaf (length ≈ the door width)', 'where a sliding leaf goes when open')] }),
  'door.passage':door({ openingSpace:NA('no leaf'), placementRules:[DOOR_ZONE] }),
  'door.roll':door({ openingSpace:NA('rolls up'), serviceSpace:U('the roll box / motor above the opening – size not in the data'), placementRules:[DOOR_ZONE, ASM('nothing under the roll path')] }),
  'window.std':base({ envelope:PER('width × height, sill height'), heightFromFloor:PER('sill'), fixing:ASM('wall'), movable:ASM(false), removable:ASM(false), openingSpace:U('how the sash opens is not recognised'),
    placementRules:[DER('a product under the window should not rise above the sill', 'keeps the window usable – the sill is per object')] }),
};
OPENINGS['window.shop'] = { ...OPENINGS['window.std'] }; OPENINGS['window.high'] = { ...OPENINGS['window.std'], placementRules:[ASM('usually above tall products – check the sill')] };

// ---- obstacles (OBST_HE)
const OBST = {
  fire:base({ envelope:PER('w × d × h, height from the floor'), fixing:ASM('wall'), movable:ASM(false, 'safety equipment'), removable:ASM(false), accessSpace:NO_CODE('the clear area in front of fire equipment'),
    placementRules:[RULE('must stay visible and reachable – nothing in front of it', 'HISTORGIC policy; the distance is not in the data')] }),
  elec:base({ envelope:PER('w × d × h, height from the floor'), fixing:ASM('wall'), movable:ASM(false, 'building infrastructure'), removable:ASM(false), accessSpace:NO_CODE('the working space in front of an electrical panel'),
    serviceSpace:NO_CODE('room to open the panel door'), placementRules:[RULE('keep the front reachable – nothing in front of it', 'HISTORGIC policy; the distance is not in the data')] }),
  radiator:base({ envelope:PER('w × d × h, height from the floor'), fixing:ASM('wall'), movable:ASM(false), removable:U('the owner decides'), placementRules:[ASM('a product in front of a radiator blocks its heat')] }),
  column:base({ envelope:PER('w × d (or diameter), full height'), heightFromFloor:E(0, 'derived', 'estimated', { method:'floor to ceiling' }), fixing:ASM('floor + ceiling'), movable:ASM(false, 'structural'), removable:ASM(false, 'structural') }),
  pipe:base({ envelope:PER('diameter, length, direction, height'), fixing:ASM('wall / ceiling'), movable:ASM(false), removable:U('the owner decides'), serviceSpace:U('access to valves / joints – not in the data') }),
  gypsum:base({ envelope:PER('length × thickness × height'), fixing:ASM('floor + ceiling'), movable:ASM(false), removable:PER('its own status: fixed / removable / new') }),
  tap:base({ envelope:PER('height above the floor'), fixing:ASM('wall'), movable:ASM(false), removable:ASM(false), accessSpace:U('room to use the tap – not in the data'), placementRules:[ASM('keep it reachable')] }),
  step:base({ envelope:PER('w × d × h'), heightFromFloor:E(0, 'derived', 'estimated', { method:'stands on the floor' }), fixing:ASM('floor'), movable:ASM(false), removable:U('the owner decides'),
    placementRules:[DER('a product cannot stand across a step edge', 'the app\'s collision check (obstHit)')] }),
  proxy:base({ envelope:PER('the box as seen / measured'), fixing:U('not known for an unrecognised thing'), movable:U('not known – ask'), removable:U('not known – ask'), placementRules:[ASM('treated as occupied space')] }),
};

// ---- furniture (FX groups). Floor-standing work furniture counts for planning; small / decorative things do not.
const DECOR = ['top', 'light', 'sign', 'plant', 'screen', 'chair', 'ppl'];
const furn = (g) => base({ envelope:E('the built model of the chosen look', 'model_geometry', 'estimated', { method:'measureEnvelope(furn, cfg)' }), fixing:ASM(['light', 'sign'].includes(g) ? 'wall / ceiling' : 'floor'),
  movable:ASM(!['kit', 'mach', 'wh'].includes(g), ['kit', 'mach', 'wh'].includes(g) ? 'kitchens, machines and warehouse equipment are usually installed' : 'free-standing furniture'), removable:U('the owner decides'),
  accessSpace:g === 'station' || g === 'desk' || g === 'meet' ? U('room for the chair / the person – a planning rule, not in the data') : g === 'mach' ? NO_CODE('the operating / safety zone around a machine') : U(),
  serviceSpace:g === 'mach' ? NO_CODE('the service access to a machine') : U(),
  planningCritical:E(!DECOR.includes(g), 'app_rule', 'entered', { note:DECOR.includes(g) ? 'decorative / small – its exact size is not needed for planning' : 'takes floor space – needed for planning' }) });
const FURN_GROUPS = ['station', 'desk', 'chair', 'screen', 'plant', 'equip', 'top', 'kit', 'meet', 'shop', 'wh', 'mach', 'light', 'sign', 'med', 'ppl'];

// ---- storage products: from the Product DNA (families.js + the model extraction)
function product(t) {
  const F = FAMILIES[t]; if (!F) return null;
  const G = FAMILY_GEOM[t] || {}, m = (F.mounting || []).join(' ');
  return base({ envelope:G.closedMm || U('not extracted'), openingSpace:G.openClearanceMm || (F.openings && F.openings.clearanceFrontMm) || U('no open state in the model'),
    serviceSpace:U('not in the data'), accessSpace:E(F.accessFaces || null, F.accessFaces ? 'catalog' : 'unknown', F.accessFaces ? 'entered' : 'unknown', { note:'faces that must stay reachable' }),
    heightFromFloor:F.mounting && /wall/.test(m) && !/floor/.test(m) ? U('hangs on the wall – its height is per object') : E(0, 'derived', 'estimated', { method:'stands on the floor' }),
    fixing:E(/wall/.test(m) && !/floor/.test(m) ? 'wall' : 'floor', 'catalog', 'entered', { method:'family mounting' }), movable:E(/caster|wheel/.test(m) ? 'on casters (some configurations)' : false, 'catalog', 'entered', { method:'family mounting' }),
    removable:U('an existing product – the owner decides'), placementRules:(F.restrictions || []).map(r => E(r, 'catalog', 'entered')), planningCritical:E(F.floorProduct !== false || t === 'wall', 'app_rule', 'entered') });
}

export const OBJECT_INTEL = {
  ...Object.fromEntries(Object.entries(OPENINGS).map(([k, v]) => [`opening.${k}`, v])),
  ...Object.fromEntries(Object.entries(OBST).map(([k, v]) => [`obstacle.${k}`, v])),
  ...Object.fromEntries(FURN_GROUPS.map(g => [`furniture.${g}`, furn(g)])),
  ...Object.fromEntries(Object.keys(FAMILIES).map(t => [`product.${t}`, product(t)]).filter(([, v]) => v)),
};
export const INTEL_FIELDS = ['envelope', 'openingSpace', 'serviceSpace', 'accessSpace', 'heightFromFloor', 'fixing', 'movable', 'removable', 'placementRules', 'planningCritical'];
// the record of one recognised / placed thing (cls + kind as in ActualRoom); null = the library has no record (a test failure for library kinds)
export function intelKey(cls, kind, subtype) {
  if (cls === 'opening') return `opening.${/window/.test(kind) ? 'window' : 'door'}.${subtype || (/window/.test(kind) ? 'std' : 'single')}`;
  if (cls === 'obstacle') return `obstacle.${kind}`;
  if (cls === 'furniture') return `furniture.${String(kind).split('.')[0]}`;
  if (cls === 'product') return `product.${kind}`;
  return 'obstacle.proxy';                                     // unknown things are generic objects
}
export const intelFor = (cls, kind, subtype) => OBJECT_INTEL[intelKey(cls, kind, subtype)] || null;
// every library key without a full record → [] when complete. lib = { openings:{door:[...],window:[...]}, obstacles:[...], furniture:[groups], products:[types] }
export function missingIntel(lib) {
  const keys = [...Object.entries(lib.openings || {}).flatMap(([k, L]) => L.map(t => `opening.${k}.${t}`)), ...(lib.obstacles || []).map(k => `obstacle.${k}`),
    ...(lib.furniture || []).map(g => `furniture.${g}`), ...(lib.products || []).map(t => `product.${t}`)];
  return keys.filter(k => { const r = OBJECT_INTEL[k]; return !r || INTEL_FIELDS.some(f => !(f in r)); });
}

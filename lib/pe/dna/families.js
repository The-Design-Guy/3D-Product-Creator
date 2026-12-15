// PLANNING ENGINE 2.0 – Phase 1: PRODUCT DNA, one record per product family (builder type).
// Pure data + small helpers: imported by the page, by the API functions (server-side validation) and by node:test.
//
// THREE TIERS of configuration (Royi 15.12):
//   studio   – the versions the photo studio shoots (lib/pe/registry.v0.json: 432 distinct, measured on the model)
//   model    – ANY configuration the 3D builder accepts (the editor, voice, the planner) – described on demand by the page's
//              peDescribe(type, cfg): measured size and the compartments counted on the built model
//   sellable – what MEDIKUP really sells (SKU / price): COMMERCIAL data, kept apart in commercial.js (the planner never gets it).
// Shared parts (רב תא models, pick bins, ISO trays, SIMA bins, FORTIS drawers) are described once in components.js;
// a family points to them (compartments.components / REF) instead of repeating their facts.
// Model-extracted facts (clear heights, drawer insides, open clearances, door swing) come from geometry.gen.js – model_geometry /
// estimated, each with its method.
//
// Every fact: { value, source, status, method?, ref?, note? }. status: entered / estimated / measured / verified / needs_review / not_applicable / unknown.
// Nothing here is 'verified' – no figure was confirmed by MEDIKUP inside this project. Typed-in catalogue numbers are 'entered'.
import { E as E0, U as U0, NA, SUP, DER, COMPONENTS } from './components.js';
import { FAMILY_GEOM } from './geometry.gen.js';
const E = (value, source, status, note) => E0(value, source, status, note ? { note } : {});
const U = (note) => U0(note);
const CAT = (v, note) => E(v, 'catalog', 'entered', note);                // a catalogue / supplier figure as typed into the code
const OWN = (v, note) => E(v, 'owner_stated', 'entered', note);           // Royi said it
const MOD = (v, note) => E(v, 'model_geometry', 'estimated', note);       // built into the 3D model
const EST = (v, note) => E(v, 'assumption', 'estimated', note);           // a working guess
const PHOTO = (v, note) => E(v, 'photo_estimate', 'estimated', note);     // read off supplier / site photos
const REV = (v, note) => E(v, 'catalog', 'needs_review', note);           // a figure whose meaning is unclear
// a fact extracted from the model over the studio configurations (geometry.gen.js) – or unknown when the model has nothing
const G = (type, key, note) => { const f = FAMILY_GEOM[type] && FAMILY_GEOM[type][key]; return f ? { ...f, ...(note ? { note } : {}) } : U(note || 'not extractable from the model'); };
// a pointer to the shared components that hold this fact (not a fact itself – asked for once, in the component)
const REF = (ids, key) => ({ ref:'components', ids, key });
const tiltIds = (models) => models.map(m => `tilt.${m}`);
const tiltCompartments = (models, note) => ({ kind:'tilt_bin', components:tiltIds(models), perCellFacts:REF(tiltIds(models), 'innerMm / apertureMm / litresPerCell / maxKgPerCell'), ...(note ? { note } : {}) });
// loads: unknown unless MEDIKUP gave a figure; not_applicable where the product has no such part
const LOADS = ({ comp = true, shelf = false, mobile = false } = {}) => ({ perCompartmentKg:comp === true ? U('no load figure in the data') : comp === false ? NA('no compartments of its own') : comp,
  perShelfKg:shelf ? U() : NA('no shelves'), totalKg:U(), mobileKg:mobile ? U() : NA('no mobile version') });
const TILT_LOADS = (mobile) => ({ ...LOADS({ comp:REF(['tilt.*'], 'maxKgPerCell'), mobile }) });
const clear = (t) => G(t, 'openClearanceMm');

// the planner's settings for each family (what the AI may set) – the server rejects anything else (lib/pe/dna/index.js validateProduct)
export const SETTING_ENUMS = {
  comp_model:[2, 3, 4, 5, 6, 9], cols:[2, 3, 4], top:['black', 'white'], base:['wheels', 'legs'], stand_type:['single', 'double'],
  tena_size:[4, 7, 10], md_color:['7035'], bin_layout:['mixed', 'full'], tech_variant:[1, 2, 3, 4], door_acc:['tools', 'bins', 'both', 'none'],
  furn_kind:['station', 'desk', 'chair', 'plant', 'kit'], width_cm:[120, 150, 160, 200], wb_variant:[1, 2, 3], wb_top:['green', 'white'],
};

export const FAMILIES = {
  unit:{ name:{ he:'רב תא', en:'TILT BIN' }, role:'module', floorProduct:false, mounting:['in a housing: stand / cart / wall rack / gondola / partition / cabinet'],
    planner:[], compartments:tiltCompartments([2, 3, 4, 5, 6, 9]), outer:REF(tiltIds([2, 3, 4, 5, 6, 9]), 'outerMm'),
    loads:{ perCompartmentKg:REF(['tilt.*'], 'maxKgPerCell'), perSetKg:REF(['tilt.*'], 'totalKgPerSet'), perShelfKg:NA('no shelves'), mobileKg:NA('a module – the housing decides') },
    openings:{ tiltOut:REF(['tilt.*'], 'tiltOutMm / openAngleDeg / apertureMm') },
    accessories:[{ id:'label', he:'תווית / ברקוד' }, { id:'divider', he:'מחיצה בתא' }, { id:'lock_rod', he:'מוט נעילה' }],
    combinations:{ hostedIn:['stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb'] } },

  stand:{ name:{ he:'מתקן חד צדדי / עגלה דו צדדית', en:'STANDING UNIT' }, role:'storage', floorProduct:true, mounting:['floor', 'feet or casters'], accessFaces:['front', 'back (double-sided)'],
    planner:['comp', 'base', 'stand_type', 'height_cm'], heights_cm:[116, 180, 200], compartments:tiltCompartments([2, 3, 4, 5, 6, 9], 'double-sided: models 3–9'),
    outer:{ single:MOD({ w:613, d:329, h:'1290 / 1930 / 2130' }), double:MOD({ w:653, d:499, h:'1290 / 1930 / 2130' }) }, profileMm:OWN(30, 'SIMA 30×30 profile'),
    loads:TILT_LOADS(true), openings:{ clearanceFrontMm:clear('stand') }, accessories:[{ id:'wheels', he:'גלגלים' }, { id:'legs', he:'רגליים' }], combinations:{ hosts:['unit'] } },

  excl:{ name:{ he:'עגלת EXCLUSIVE', en:'EXCLUSIVE CART' }, role:'storage', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['front', 'back'],
    planner:['comp', 'top'], compartments:tiltCompartments([4, 5, 6, 9]), outer:{ default:MOD({ w:807, d:445, h:1257 }), depth:CAT(392, 'EXV.excl.D'), heightRangeMm:CAT([1100, 1500]) },
    loads:TILT_LOADS(true), openings:{ clearanceFrontMm:clear('excl'), clearanceAroundMm:OWN(300, 'Royi 9.12: ~30 cm free around every cart so bins can open and it can move') },
    accessories:[{ id:'top', he:'גג שחור / לבן' }, { id:'handle', he:'ידית' }], combinations:{ hosts:['unit'] } },

  part:{ name:{ he:'מחיצת EXCLUSIVE', en:'EXCLUSIVE PARTITION' }, role:'storage + divider', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['both long faces'],
    planner:['comp', 'cols', 'top'], compartments:tiltCompartments([3, 4, 5, 6, 9]), outer:{ cols2:MOD({ w:1437, d:454, h:2015 }), cols3:MOD({ w:2067, d:562, h:2015 }), cols4:MOD({ w:2697, d:662, h:2015 }), cols5:MOD({ w:3327, d:662, h:2015 }), heightRangeMm:CAT([1100, 2150]) },
    loads:TILT_LOADS(true), openings:{ clearanceFrontMm:clear('part'), clearanceBesideMm:OWN(300, 'Royi 9.12: ~30 cm free beside every partition') },
    restrictions:['stands perpendicular to the wall / between desks, never inside a desk', 'min depth 500 (3 columns) / 600 (4–5) for stability – code rule'],
    accessories:[{ id:'top', he:'גג' }], combinations:{ hosts:['unit'], with:['furn station'] } },

  quad:{ name:{ he:'מעמד 4 דפנות', en:'4-SIDED STAND' }, role:'storage', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['all four'],
    planner:['comp', 'base', 'top'], compartments:tiltCompartments([2, 3, 4, 5, 6, 9], 'default 36 × #4'), outer:{ default:MOD({ w:823, d:823, h:1962 }) },
    loads:TILT_LOADS(true), openings:{ clearanceFrontMm:clear('quad', 'on each of the four faces') }, restrictions:['every face must be reachable'], accessories:[{ id:'top', he:'גג' }], combinations:{ hosts:['unit'] } },

  wall:{ name:{ he:'מתלה קיר', en:'WALL MOUNT UNIT' }, role:'storage', floorProduct:false, mounting:['wall'], accessFaces:['front'],
    planner:['comp', 'height_cm'], heights_cm:[60, 120, 200], compartments:tiltCompartments([2, 3, 4, 5, 6, 9]), outer:{ widthMm:CAT(600), depth:MOD('207–303 by the deepest unit') },
    loads:{ ...TILT_LOADS(false), wallFixing:U('anchoring / wall type not specified') }, openings:{ clearanceFrontMm:clear('wall') }, restrictions:['hangs on a wall – never free-standing'],
    accessories:[], combinations:{ hosts:['unit'] } },

  tena:{ name:{ he:'תא נע DELUXE', en:'DELUXE GONDOLA' }, role:'high-density storage', floorProduct:true, mounting:['floor'], accessFaces:['front (sliding wings)'],
    planner:['tena_size', 'doors'], sizes:{ 4:CAT({ wings:'1F+1M+2R', W:1270 }), 7:CAT({ wings:'2F+2M+3R', W:1900 }), 10:CAT({ wings:'3F+3M+4R', W:2500 }) },
    compartments:tiltCompartments([4, 5, 6, 9], 'standard depth: rear 4/5/6/9, middle and front 5/6/9'), outer:{ heightMm:CAT(2200), depthStdMm:CAT(625) },
    loads:TILT_LOADS(false), openings:{ wingTravelMm:MOD('innerW/2 − 300 − 8 per side', 'sliding wing travel in the model'), clearanceFrontMm:clear('tena'),
      spreadMm:NA('in the model the wings slide sideways inside the frame – nothing is pulled out to the front (the drawings\' "spread" is a display layout only)') },
    accessories:[{ id:'sliding_doors', he:'דלתות הזזה (4 / 10 בלבד)' }], combinations:{ hosts:['unit'] } },

  smart:{ name:{ he:'תא נע SMART', en:'SMART GONDOLA' }, role:'high-density storage', floorProduct:true, mounting:['floor'], accessFaces:['front (sliding wings)'],
    planner:[], compartments:tiltCompartments([4, 5, 6, 9]), outer:{ default:CAT({ w:1350, d:680, h:2100 }, 'one size only, blue steel (Royi)') },
    loads:TILT_LOADS(false), openings:{ clearanceFrontMm:clear('smart'), spreadMm:NA('the wings slide sideways inside the frame (model) – no front pull-out') }, accessories:[], combinations:{ hosts:['unit'] } },

  tamb:{ name:{ he:'ארון מאובטח לרב תא', en:'SECURED TILT-BIN CABINET' }, role:'secured storage', floorProduct:true, mounting:['floor'], accessFaces:['front (tambour)'],
    planner:['comp'], compartments:tiltCompartments([3, 4, 5, 6, 9], 'default 11 × #5'), outer:{ default:MOD({ w:670, d:450, h:1950 }) },
    loads:TILT_LOADS(false), openings:{ tambourTravelMm:G('tamb', 'tambourTravelMm'), clearanceFrontMm:clear('tamb', 'the cells tilt inside the cabinet line') }, restrictions:['a lock is not a regulatory certification'],
    accessories:[{ id:'lock', he:'מנעול' }, { id:'pegboard', he:'לוח מחורר (דלתות)' }], combinations:{ hosts:['unit'] } },

  mtamb:{ name:{ he:'ארון תריס', en:'ROLLING DOOR CABINET' }, role:'closed storage', floorProduct:true, mounting:['floor'], accessFaces:['front (tambour)'],
    planner:['bin_layout'], compartments:{ kind:'shelves', plus:'pick bins (mixed / #3 only)', components:['pick.2', 'pick.3'], shelves:G('mtamb', 'shelves') }, outer:{ default:CAT({ w:900, d:450, h:1950 }) },
    loads:LOADS({ comp:NA('shelves are the compartments'), shelf:true }), openings:{ tambourTravelMm:G('mtamb', 'tambourTravelMm') }, accessories:[{ id:'pick_bins', he:'ארקליות על המדפים' }], combinations:{ hosts:['arc'] } },

  mdoor:{ name:{ he:'ארון 4 מדפים / 2 דלתות · SIMA הזזה', en:'2-DOOR CABINET' }, role:'closed storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['md_color', 'bin_layout'], compartments:{ kind:'shelves', plus:'pick bins', components:['pick.2', 'pick.3'], shelves:G('mdoor', 'shelves') },
    outer:{ hinged:MOD({ w:900, d:419, h:1950 }), simaSliding:E({ w:1800, d:600, h:1950 }, 'photo_estimate', 'estimated', 'SIMA sliding-door cabinet – in development, from photos') },
    colours:OWN(['7035'], 'Royi: light grey RAL 7035 only'), loads:LOADS({ comp:NA('shelves are the compartments'), shelf:true }),
    openings:{ doors:G('mdoor', 'doors'), clearanceFrontMm:clear('mdoor'), slidingMm:MOD('one door open at a time (SIMA)') },
    accessories:[{ id:'pick_bins', he:'ארקליות' }, { id:'lock', he:'מנעול (SIMA)' }], combinations:{ hosts:['arc'] } },

  tech:{ name:{ he:'ארון עבודה טכני', en:'TECHNICAL CABINET' }, role:'workshop storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['tech_variant', 'door_acc'], variants:{ 1:'4 מדפים', 2:'8 מדפים / 32 ארקליות #2', 3:'מגירה אחת', 4:'3 מגירות' },
    compartments:{ kind:'shelves / drawers / door accessories', components:['pick.2', 'pick.4'], shelves:G('tech', 'shelves'), drawers:G('tech', 'drawers') }, outer:{ default:MOD({ w:1000, d:579, h:1950 }) },
    colours:OWN(['blue', 'body 7035 + blue doors']), loads:LOADS({ shelf:true }), openings:{ doors:G('tech', 'doors'), clearanceFrontMm:clear('tech') },
    accessories:[{ id:'door_tools', he:'כלים בדלתות' }, { id:'door_bins', he:'ארקליות בדלתות' }, { id:'pegboard', he:'גב מחורר' }], combinations:{ hosts:['arc'] } },

  lock:{ name:{ he:'לוקר 6 / 2 דלתות', en:'LOCKER' }, role:'personal storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:[], variants:{ 6:MOD({ w:900, d:457, h:1950 }), 2:MOD({ w:309, d:457, h:1950 }) }, compartments:{ kind:'lockers', count:'6 / 2', innerMm:U('a locker\'s clear inside – the model draws no inside') },
    loads:LOADS(), openings:{ doors:G('lock', 'doors'), clearanceFrontMm:clear('lock') }, accessories:[{ id:'lock', he:'מנעול לכל דלת' }], combinations:{} },

  wb:{ name:{ he:'שולחן עבודה מאסיבי', en:'HEAVY-DUTY WORKBENCH' }, role:'workstation', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['wb_variant', 'wb_tools', 'wb_top'], variants:{ 1:'2 מגירות', 2:'2 מגירות + גב מחורר', 3:'4 מגירות' }, outer:{ top:MOD({ w:1500, d:750, h:841 }), withBack:MOD({ h:1700 }) },
    compartments:{ kind:'drawers', drawers:G('wb', 'drawers', 'the model\'s drawer has no back wall the rays can hit – its clear depth is not in the model') }, restrictions:['the anti-static (ESD) top is a colour option in the model – ESD suitability not verified'],
    loads:{ ...LOADS(), topKg:U() }, openings:{ clearanceFrontMm:clear('wb'), workingSpaceMm:NA('room to work in front of a bench is a HISTORGIC planning rule, not a product fact') },
    accessories:[{ id:'tools', he:'כלים' }, { id:'perforated_back', he:'גב מחורר' }], combinations:{} },

  shelf:{ name:{ he:'מידוף לעומס בינוני', en:'MEDIUM-DUTY SHELVING' }, role:'bulk storage', floorProduct:true, mounting:['floor'], accessFaces:['front', 'back (back to back)'],
    planner:['shelving'], options:{ bays_cm:CAT([120, 150, 180, 210, 240]), depth_cm:CAT([50, 60, 80]), height_cm:CAT([200, 250]) },
    compartments:{ kind:'shelf levels', levels:EST('4 (200) / 5 (250)'), shelves:G('shelf', 'shelves', 'clear between levels at the default level heights – levels can be moved on the 50 mm pitch'), deckWidthMm:OWN(295, 'deck 29.5 cm, module 30') },
    profile:{ uprightMm:EST({ w:70, d:50 }), holePitchMm:EST(50), beamMm:EST({ h:60, d:40 }) }, loads:{ ...LOADS({ comp:NA('shelves are the compartments'), shelf:true }), note:'a 600 / 650 kg sticker was seen on one shelf – research note only' },
    openings:{ clearanceFrontMm:NA('open shelving – nothing opens; the aisle in front is a planning rule') }, accessories:[{ id:'back_to_back', he:'גב אל גב' }, { id:'corner', he:'פינה 90°' }], combinations:{} },

  lf:{ name:{ he:'LA FORTEZZA', en:'LA FORTEZZA' }, role:'shelving', floorProduct:true, mounting:['floor', 'anchoring + diagonal bracing (policy)'], accessFaces:['front', 'back (back to back)'],
    planner:['lafortezza'], options:{ bays_cm:CAT([97, 117]), depth_cm:CAT([30, 40, 50, 60]), height_cm:CAT([200, 225, 250]), shelves:CAT([2, 8]) },
    compartments:{ kind:'shelves', plus:'pick bins (mixed / #3 only)', components:['pick.1', 'pick.2', 'pick.3'], shelves:G('lf', 'shelves', 'clear between levels at the default level heights – levels move on the 25 mm slot pitch'), shelfEdgeMm:CAT(33, 'MFR p.43') },
    profile:{ uprightMm:CAT({ l:28, p:49 }, 'MFR p.18'), slotPitchMm:CAT(25) }, loads:{ ...LOADS({ comp:NA('shelves are the compartments'), shelf:true }), note:'not engineering-approved: no load is shown' },
    openings:{ clearanceFrontMm:NA('open shelving – nothing opens') }, restrictions:['diagonal bracing in every system (HISTORGIC policy)', 'not engineering-approved'], accessories:[{ id:'pick_bins', he:'ארקליות' }, { id:'bracing', he:'אלכסונים' }, { id:'anchor_feet', he:'רגלי עיגון' }],
    combinations:{ hosts:['arc'] } },

  arc:{ name:{ he:'ארקליות', en:'PICKING BINS' }, role:'module', floorProduct:false, mounting:['on a shelf / in a cabinet / on a door'], planner:[],
    compartments:{ kind:'open bin', components:['pick.1', 'pick.2', 'pick.3', 'pick.4'] },
    loads:{ perCompartmentKg:REF(['pick.*'], 'maxKg'), perShelfKg:NA('a module'), mobileKg:NA('a module') }, openings:{ accessFromFront:OWN(true, 'open front lip') }, combinations:{ hostedIn:['mtamb', 'mdoor', 'tech', 'lf'] } },

  tray:{ name:{ he:'מגשים / סלים ISO', en:'ISO TRAYS / BASKETS' }, role:'module', floorProduct:false, mounting:['on rails: SALUS / SIMA + TOP'], planner:['tray'],
    options:{ size:CAT(['6040', '3040']), height_cm:CAT([5, 10, 15, 20], '15 ABS only – provisional'), material:PHOTO(['grey ABS', 'clear ABS', 'blue PC', 'cream']) },
    compartments:{ kind:'tray', components:['tray.6040', 'tray.3040'], dividers:PHOTO(['none', '2', '2x4', '1x1']) },
    pull:{ aluminiumPullMm:PHOTO({ h:24, proj:7.5 }) }, loads:{ perCompartmentKg:REF(['tray.*'], 'maxKg'), perShelfKg:NA('a module'), mobileKg:NA('a module') },
    openings:{ pullOutMm:NA('set by the rails of the host (SALUS / SIMA + TOP)') }, combinations:{ hostedIn:['salus', 'simatop'] } },

  salus:{ name:{ he:'SALUS', en:'SALUS' }, role:'tray storage', floorProduct:true, mounting:['floor (static) / casters (cart)'], accessFaces:['front (trays pull out)'],
    planner:['salus'], options:{ kind:CAT(['static', 'cart']), front:CAT(['E', 'U']), columns:CAT([1, 2, 3]), height_cm:CAT([113, 137, 164, 188]) },
    dims:{ E:CAT({ starterW:715, addW:680, D:430 }, 'PEGASUS p.159'), U:CAT({ starterW:515, addW:480, D:630 }), railPitchMm:CAT(120), railLengthMm:CAT({ E:400, U:600 }, 'PEGASUS p.157'), postMm:OWN(30) },
    compartments:{ kind:'tray rails', components:['tray.6040'], maxRails:CAT('6/8/10/12 by height', 'max rails – not a guaranteed tray count'), trays:G('salus', 'drawers') },
    loads:LOADS({ comp:U('per rail / per tray – no figure'), mobile:true }), openings:{ trayPullMm:G('salus', 'openClearanceMm', 'how far a pulled tray reaches past the closed rack (model rails) – the real rail stop is not known') },
    accessories:[{ id:'push_handle', he:'ידיות דחיפה (2)' }, { id:'top_cover', he:'כיסוי עליון' }, { id:'brakes', he:'בלמים' }], combinations:{ hosts:['tray'] } },

  simatop:{ name:{ he:'SIMA + TOP', en:'SIMA + TOP' }, role:'tray storage', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['simatop'], options:{ kind:CAT(['cabinet', 'trolley']), cols:CAT([2, 3]), rails:PHOTO(['horizontal', 'telescopic', 'angled']) },
    compartments:{ kind:'tray rails', components:['tray.6040'], innerWidthMm:EST(610, '600 tray + 5 each side – not measured'), pullOut:EST({ horizontal:0.67, telescopic:0.95, angled:0.67 }), trays:G('simatop', 'drawers'), upperShelf:G('simatop', 'shelves') },
    loads:LOADS({ comp:U('per rail / per tray – no figure'), mobile:true }), openings:{ trayPullMm:G('simatop', 'openClearanceMm') },
    accessories:[{ id:'panels', he:'פנלים' }, { id:'trolley_walls', he:'קירות עגלה' }], combinations:{ hosts:['tray'] } },

  simabin:{ name:{ he:'ארגזי תאים', en:'SIMA INDUSTRY BINS' }, role:'bin storage', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['simabin'], compartments:{ kind:'bins on telescopic slides', components:['simabin.bin'], perColumn:EST('12 stationary / 6 trolley'), columnInnerWidthMm:E(332, 'catalog', 'needs_review', 'brief: W = 392 + 362(n−1) with the 30 mm profile → 332 between profiles'), rowPitchMm:E(113.5, 'catalog', 'needs_review', '12 bins in the 1462 unit – not measured') },
    loads:LOADS({ comp:REF(['simabin.bin'], 'maxKg'), mobile:true }), openings:{ binPullMm:U('the model\'s bins do not slide – the telescopic slide length is not known') },
    accessories:[{ id:'dividers', he:'מחיצות' }, { id:'upper_shelves', he:'מדפים פתוחים למעלה' }], combinations:{} },

  tonon:{ name:{ he:'TONON CLASSIC', en:'TONON CLASSIC' }, role:'shelving', floorProduct:true, mounting:['floor / casters'], accessFaces:['front', 'back'],
    planner:['tonon'], options:{ height_mm:CAT([950, 1250, 1550, 1700, 1850, 2000, 2150, 2450]), depth_mm:CAT([300, 375, 450, 525, 600]), length_mm:CAT('400 + 75n, n = 0…21') },
    compartments:{ kind:'slatted shelves', levels:CAT('by height (catalogue p.16)'), clearHeightMm:DER('150 × k − 55 (k = 150 mm grid steps between two shelves); 265 under the lowest shelf', 'TONON p.16: shelves on a 150 grid, shelf 55 thick (320 − 265)', 'TONON catalogue p.16') },
    loads:LOADS({ comp:NA('shelves are the compartments'), shelf:true, mobile:true }), openings:{ clearanceFrontMm:NA('open shelving – nothing opens') },
    accessories:[{ id:'rails', he:'מעקות' }, { id:'wheels', he:'גלגלים' }, { id:'corner', he:'פינה' }], combinations:{} },

  king:{ name:{ he:'מדפי קינג', en:'KING WIRE SHELVING' }, role:'shelving', floorProduct:true, mounting:['feet / casters'], accessFaces:['front', 'sides'],
    planner:['king'], options:{ width_mm:OWN([920, 1220, 1380, 1520, 1820]), depth_mm:OWN([460, 610]), post_mm:OWN([1600, 1880, 2180], 'post length; overall height adds foot 16 / caster 150 (both unverified)') },
    compartments:{ kind:'wire shelves', shelves:G('king', 'shelves', 'at the default shelf heights – shelves snap to a provisional 25.4 mm pitch') },
    loads:LOADS({ comp:NA('shelves are the compartments'), shelf:true, mobile:true }), openings:{ clearanceFrontMm:NA('open shelving – nothing opens') },
    accessories:[{ id:'guards', he:'מעקות' }, { id:'divider', he:'מחיצה' }, { id:'casters', he:'גלגלים' }], restrictions:['rear rail 1380 compatibility unverified'], combinations:{} },

  fortis:{ name:{ he:'FORTIS', en:'FORTIS' }, role:'drawer cabinets, trolleys, shutter cabinets, workbench', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['fortis'], presets:{ 'cabinet-6':OWN({ w:725, d:565, h:800, drawers:6 }, 'brief; fronts provisional'), 'cabinet-7':OWN({ w:725, d:565, h:1000, drawers:7 }),
      'trolley-5':OWN({ w:725, d:565, h:850, drawers:5 }), 'trolley-6':OWN({ w:725, d:565, h:950, drawers:6 }), 'item-1':OWN({ w:1023, d:725, h:2300 }, 'shutter + 3 shelves (Royi drawing)'),
      'item-3':OWN({ w:725, d:565, h:2000 }, 'shutter'), 'item-5':OWN({ w:1170, d:400, h:2000 }, 'shutter + 8 inclined shelves'), 'item-6':OWN({ w:1023, d:572 }, 'drawers + doors'), 'item-8':OWN({ L:2440, D:750 }, 'workbench') },
    heightRule:OWN('standing = Σ fronts + 100 (plinth 60 + top 40) · trolley = Σ fronts + 100 + casters 125 + top lip 25', 'fortis-catalog'),
    compartments:{ kind:'drawers / shelves', components:['fortis.drawer.50', 'fortis.drawer.75', 'fortis.drawer.100', 'fortis.drawer.125', 'fortis.drawer.150', 'fortis.drawer.200', 'fortis.drawer.250', 'fortis.drawer.300', 'fortis.drawer.400', 'fortis.drawer.450'],
      drawers:G('fortis', 'drawers'), frontsMm:EST('provisional, from photos') },
    loads:{ perCompartmentKg:REF(['fortis.drawer.*'], 'maxKg'), perShelfKg:SUP(200, 'HUNI: adjustable shelves 200 kg, pull-out shelves 75 kg'), totalKg:U(), mobileKg:SUP(400, 'HUNI: castor cabinets 400 kg total (even load)') },
    openings:{ clearanceFrontMm:clear('fortis'), shutterMm:U('shutter opening height of items 1 / 3 / 5') },
    finishes:EST(['grey', 'blue', 'mix', 'dark'], 'provisional – no RAL from photos'), accessories:[{ id:'dividers', he:'מחיצות מגירה' }, { id:'lock', he:'מנעול' }, { id:'push_handle', he:'ידית דחיפה' }, { id:'casters', he:'גלגלים' }],
    interlock:SUP('one drawer open at a time (anti-tilt interlock)', 'HUNI catalogue – confirm for FORTIS'), combinations:{} },

  furn:{ name:{ he:'ריהוט ואביזרים', en:'FURNITURE / PROPS' }, role:'non-storage', floorProduct:true, mounting:['floor / wall / ceiling by item'], planner:['furn_kind', 'width_cm'],
    compartments:{ kind:'none (does not count as storage)' }, loads:{}, openings:{ chairPullOutMm:NA('a planning rule, not a product fact') }, combinations:{} },
};
export const FAMILY_TYPES = Object.keys(FAMILIES);
export { COMPONENTS };

// PLANNING ENGINE 2.0 – Phase 1: PRODUCT DNA, one record per product family (builder type).
// Pure data + small helpers: imported by the page, by the API functions (server-side validation) and by node:test.
//
// THREE TIERS of configuration (Royi 15.12):
//   studio   – the versions the photo studio shoots (lib/pe/registry.v0.json: 432 distinct, measured on the model)
//   model    – ANY configuration the 3D builder accepts (the editor, voice, the planner) – described on demand by the page's
//              peDescribe(type, cfg): measured size and the compartments counted on the built model
//   sellable – what MEDIKUP really sells (SKU / price). Unknown for almost everything: listed only where a code exists in the data.
//
// Every fact: { value, source, status, note? }. status: entered / estimated / measured / verified / needs_review / unknown.
// Nothing here is 'verified' – no figure was confirmed by MEDIKUP inside this project. Typed-in catalogue numbers are 'entered'.
const E = (value, source, status, note) => (value === null || value === undefined)
  ? { value:null, source:'unknown', status:'unknown', ...(note ? { note } : {}) }
  : { value, source, status, ...(note ? { note } : {}) };
const U = (note) => E(null, 'unknown', 'unknown', note);
const CAT = (v, note) => E(v, 'catalog', 'entered', note);                // a catalogue / supplier figure as typed into the code
const OWN = (v, note) => E(v, 'owner_stated', 'entered', note);           // Royi said it
const MOD = (v, note) => E(v, 'model_geometry', 'estimated', note);       // measured on / built into the 3D model
const EST = (v, note) => E(v, 'assumption', 'estimated', note);           // a working guess
const PHOTO = (v, note) => E(v, 'photo_estimate', 'estimated', note);     // read off supplier / site photos
const REV = (v, note) => E(v, 'catalog', 'needs_review', note);           // a figure whose meaning is unclear

const LOADS_UNKNOWN = { perCompartmentKg:U('no load figure in the data'), perShelfKg:U(), totalKg:U(), mobileKg:U() };
const OPEN_UNKNOWN = { clearanceFrontMm:U('opening / pull-out space not measured – Phase 5 derives a draft from the model') };
const sellNone = { status:'unknown', note:'which configurations MEDIKUP sells, their SKUs and prices are not in the data', items:[] };

export const TILT_MODELS = {                                                   // רב תא – the cells inside every tilt-bin product
  2:{ sku:'2020', cells:2, outer:{ w:600, h:354, d:246 }, litres:14.2, kg:10, cellW:265 },
  3:{ sku:'2030', cells:3, outer:{ w:600, h:240, d:198 }, litres:4.222, kg:5, cellW:176 },
  4:{ sku:'2040', cells:4, outer:{ w:600, h:209, d:171 }, litres:2.144, kg:3.8, cellW:125 },
  5:{ sku:'2050', cells:5, outer:{ w:600, h:167, d:138 }, litres:1.037, kg:2, cellW:99.5 },
  6:{ sku:'2060', cells:6, outer:{ w:600, h:112, d:94 }, litres:0.369, kg:0.9, cellW:80 },
  9:{ sku:'2090', cells:9, outer:{ w:600, h:81, d:64 }, litres:0.1, kg:null, cellW:49 },
};
export const PICK_BINS = {                                                     // ארקליות
  1:{ code:'PSA5319', outer:{ l:504, w:307, h:194 }, inner:'415x271x190', litres:21.4, divider:true },
  2:{ code:'PSA3219', outer:{ l:350, w:210, h:196 }, inner:'265x172x191', litres:8.7, divider:true },
  3:{ code:'PSA2113', outer:{ l:238, w:145, h:129 }, inner:'195x127x127', litres:3.1, divider:false },
  4:{ code:'PSA1108', outer:{ l:170, w:96, h:80 }, inner:'134x80x77', litres:0.83, divider:false },
};
const tiltCompartments = (models, note) => ({ kind:'tilt_bin', hosts:'tilt-bin units', models,
  perCell:Object.fromEntries(models.map(m => [m, { litres:E(TILT_MODELS[m].litres, 'manufacturer', 'entered'), maxKg:TILT_MODELS[m].kg === null ? U('no numeric limit given – NOT unlimited') : E(TILT_MODELS[m].kg, 'manufacturer', 'entered'),
    innerMm:EST(null), cellWidthMm:E(TILT_MODELS[m].cellW, 'manufacturer', 'entered'), apertureMm:U('the opening a part goes in through') }])), note });

// the planner's settings for each family (what the AI may set) – the server rejects anything else (lib/pe/dna/index.js validateProduct)
export const SETTING_ENUMS = {
  comp_model:[2, 3, 4, 5, 6, 9], cols:[2, 3, 4], top:['black', 'white'], base:['wheels', 'legs'], stand_type:['single', 'double'],
  tena_size:[4, 7, 10], md_color:['7035'], bin_layout:['mixed', 'full'], tech_variant:[1, 2, 3, 4], door_acc:['tools', 'bins', 'both', 'none'],
  furn_kind:['station', 'desk', 'chair', 'plant', 'kit'], width_cm:[120, 150, 160, 200], wb_variant:[1, 2, 3], wb_top:['green', 'white'],
};

export const FAMILIES = {
  unit:{ name:{ he:'רב תא', en:'TILT BIN' }, role:'module', floorProduct:false, mounting:['in a housing: stand / cart / wall rack / gondola / partition / cabinet'],
    planner:[], compartments:tiltCompartments([2, 3, 4, 5, 6, 9]), outer:Object.fromEntries(Object.entries(TILT_MODELS).map(([m, t]) => [m, CAT(t.outer, 'outer size')])),
    loads:{ perCompartmentKg:E('see compartments', 'manufacturer', 'entered'), totalKg:U() }, openings:{ tiltDepthMm:U('how far a bin tilts out') },
    accessories:[{ id:'label', he:'תווית / ברקוד' }, { id:'divider', he:'מחיצה בתא' }, { id:'lock_rod', he:'מוט נעילה' }],
    combinations:{ hostedIn:['stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb'] },
    sellable:{ status:'entered', note:'SKU per model from the MEDIKUP list; price unknown', items:Object.entries(TILT_MODELS).map(([m, t]) => ({ model:+m, sku:t.sku, price:U() })) } },

  stand:{ name:{ he:'מתקן חד צדדי / עגלה דו צדדית', en:'STANDING UNIT' }, role:'storage', floorProduct:true, mounting:['floor', 'feet or casters'], accessFaces:['front', 'back (double-sided)'],
    planner:['comp', 'base', 'stand_type', 'height_cm'], heights_cm:[116, 180, 200], compartments:tiltCompartments([2, 3, 4, 5, 6, 9], 'double-sided: models 3–9'),
    outer:{ single:MOD({ w:613, d:329, h:'1290 / 1930 / 2130' }), double:MOD({ w:653, d:499, h:'1290 / 1930 / 2130' }) }, profileMm:OWN(30, 'SIMA 30×30 profile'),
    loads:LOADS_UNKNOWN, openings:OPEN_UNKNOWN, accessories:[{ id:'wheels', he:'גלגלים' }, { id:'legs', he:'רגליים' }], combinations:{ hosts:['unit'] }, sellable:sellNone },

  excl:{ name:{ he:'עגלת EXCLUSIVE', en:'EXCLUSIVE CART' }, role:'storage', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['front', 'back'],
    planner:['comp', 'top'], compartments:tiltCompartments([4, 5, 6, 9]), outer:{ default:MOD({ w:807, d:445, h:1257 }), depth:CAT(392, 'EXV.excl.D'), heightRangeMm:CAT([1100, 1500]) },
    loads:LOADS_UNKNOWN, openings:{ ...OPEN_UNKNOWN, clearanceAroundMm:OWN(300, 'Royi 9.12: ~30 cm free around every cart so bins can open and it can move') },
    accessories:[{ id:'top', he:'גג שחור / לבן' }, { id:'handle', he:'ידית' }], combinations:{ hosts:['unit'] }, sellable:sellNone },

  part:{ name:{ he:'מחיצת EXCLUSIVE', en:'EXCLUSIVE PARTITION' }, role:'storage + divider', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['both long faces'],
    planner:['comp', 'cols', 'top'], compartments:tiltCompartments([3, 4, 5, 6, 9]), outer:{ cols2:MOD({ w:1437, d:454, h:2015 }), cols3:MOD({ w:2067, d:562, h:2015 }), cols4:MOD({ w:2697, d:662, h:2015 }), cols5:MOD({ w:3327, d:662, h:2015 }), heightRangeMm:CAT([1100, 2150]) },
    loads:LOADS_UNKNOWN, openings:{ ...OPEN_UNKNOWN, clearanceBesideMm:OWN(300, 'Royi 9.12: ~30 cm free beside every partition') },
    restrictions:['stands perpendicular to the wall / between desks, never inside a desk', 'min depth 500 (3 columns) / 600 (4–5) for stability – code rule'],
    accessories:[{ id:'top', he:'גג' }], combinations:{ hosts:['unit'], with:['furn station'] }, sellable:sellNone },

  quad:{ name:{ he:'מעמד 4 דפנות', en:'4-SIDED STAND' }, role:'storage', floorProduct:true, mounting:['floor', 'casters'], accessFaces:['all four'],
    planner:['comp', 'base', 'top'], compartments:tiltCompartments([2, 3, 4, 5, 6, 9], 'default 36 × #4'), outer:{ default:MOD({ w:823, d:823, h:1962 }) },
    loads:LOADS_UNKNOWN, openings:OPEN_UNKNOWN, restrictions:['every face must be reachable'], accessories:[{ id:'top', he:'גג' }], combinations:{ hosts:['unit'] }, sellable:sellNone },

  wall:{ name:{ he:'מתלה קיר', en:'WALL MOUNT UNIT' }, role:'storage', floorProduct:false, mounting:['wall'], accessFaces:['front'],
    planner:['comp', 'height_cm'], heights_cm:[60, 120, 200], compartments:tiltCompartments([2, 3, 4, 5, 6, 9]), outer:{ widthMm:CAT(600), depth:MOD('207–303 by the deepest unit') },
    loads:{ ...LOADS_UNKNOWN, wallFixing:U('anchoring / wall type not specified') }, openings:OPEN_UNKNOWN, restrictions:['hangs on a wall – never free-standing'],
    accessories:[], combinations:{ hosts:['unit'] }, sellable:sellNone },

  tena:{ name:{ he:'תא נע DELUXE', en:'DELUXE GONDOLA' }, role:'high-density storage', floorProduct:true, mounting:['floor'], accessFaces:['front (sliding wings)'],
    planner:['tena_size', 'doors'], sizes:{ 4:CAT({ wings:'1F+1M+2R', W:1270 }), 7:CAT({ wings:'2F+2M+3R', W:1900 }), 10:CAT({ wings:'3F+3M+4R', W:2500 }) },
    compartments:tiltCompartments([4, 5, 6, 9], 'standard depth: rear 4/5/6/9, middle and front 5/6/9'), outer:{ heightMm:CAT(2200), depthStdMm:CAT(625) },
    loads:LOADS_UNKNOWN, openings:{ wingTravelMm:MOD('innerW/2 − 300 − 8 per side', 'sliding wing travel in the model'), spreadMm:U('room needed in front to slide / pull out a wing') },
    accessories:[{ id:'sliding_doors', he:'דלתות הזזה (4 / 10 בלבד)' }], combinations:{ hosts:['unit'] }, sellable:sellNone },

  smart:{ name:{ he:'תא נע SMART', en:'SMART GONDOLA' }, role:'high-density storage', floorProduct:true, mounting:['floor'], accessFaces:['front (sliding wings)'],
    planner:[], compartments:tiltCompartments([4, 5, 6, 9]), outer:{ default:CAT({ w:1350, d:680, h:2100 }, 'one size only, blue steel (Royi)') },
    loads:LOADS_UNKNOWN, openings:{ spreadMm:U() }, accessories:[], combinations:{ hosts:['unit'] }, sellable:sellNone },

  tamb:{ name:{ he:'ארון מאובטח לרב תא', en:'SECURED TILT-BIN CABINET' }, role:'secured storage', floorProduct:true, mounting:['floor'], accessFaces:['front (tambour)'],
    planner:['comp'], compartments:tiltCompartments([3, 4, 5, 6, 9], 'default 11 × #5'), outer:{ default:MOD({ w:670, d:450, h:1950 }) },
    loads:LOADS_UNKNOWN, openings:{ tambourMm:U('tambour opening height / clearance') }, restrictions:['a lock is not a regulatory certification'],
    accessories:[{ id:'lock', he:'מנעול' }, { id:'pegboard', he:'לוח מחורר (דלתות)' }], combinations:{ hosts:['unit'] }, sellable:sellNone },

  mtamb:{ name:{ he:'ארון תריס', en:'ROLLING DOOR CABINET' }, role:'closed storage', floorProduct:true, mounting:['floor'], accessFaces:['front (tambour)'],
    planner:['bin_layout'], compartments:{ kind:'shelves', plus:'pick bins (mixed / #3 only)', shelfClearMm:U(), shelfDepthMm:U() }, outer:{ default:CAT({ w:900, d:450, h:1950 }) },
    loads:LOADS_UNKNOWN, openings:{ tambourMm:U() }, accessories:[{ id:'pick_bins', he:'ארקליות על המדפים' }], combinations:{ hosts:['arc'] }, sellable:sellNone },

  mdoor:{ name:{ he:'ארון 4 מדפים / 2 דלתות · SIMA הזזה', en:'2-DOOR CABINET' }, role:'closed storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['md_color', 'bin_layout'], compartments:{ kind:'shelves', plus:'pick bins', shelfClearMm:U(), shelfDepthMm:U() },
    outer:{ hinged:MOD({ w:900, d:419, h:1950 }), simaSliding:E({ w:1800, d:600, h:1950 }, 'photo_estimate', 'estimated', 'SIMA sliding-door cabinet – in development, from photos') },
    colours:OWN(['7035'], 'Royi: light grey RAL 7035 only'), loads:LOADS_UNKNOWN, openings:{ doorSwingMm:U('hinged door swing'), slidingMm:MOD('one door open at a time (SIMA)') },
    accessories:[{ id:'pick_bins', he:'ארקליות' }, { id:'lock', he:'מנעול (SIMA)' }], combinations:{ hosts:['arc'] }, sellable:sellNone },

  tech:{ name:{ he:'ארון עבודה טכני', en:'TECHNICAL CABINET' }, role:'workshop storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['tech_variant', 'door_acc'], variants:{ 1:'4 מדפים', 2:'8 מדפים / 32 ארקליות #2', 3:'מגירה אחת', 4:'3 מגירות' },
    compartments:{ kind:'shelves / drawers / door accessories', drawerInnerMm:U(), shelfClearMm:U() }, outer:{ default:MOD({ w:1000, d:579, h:1950 }) },
    colours:OWN(['blue', 'body 7035 + blue doors']), loads:LOADS_UNKNOWN, openings:{ doorSwingMm:U(), drawerTravelMm:U() },
    accessories:[{ id:'door_tools', he:'כלים בדלתות' }, { id:'door_bins', he:'ארקליות בדלתות' }, { id:'pegboard', he:'גב מחורר' }], combinations:{ hosts:['arc'] }, sellable:sellNone },

  lock:{ name:{ he:'לוקר 6 / 2 דלתות', en:'LOCKER' }, role:'personal storage', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:[], variants:{ 6:MOD({ w:900, d:457, h:1950 }), 2:MOD({ w:309, d:457, h:1950 }) }, compartments:{ kind:'lockers', count:'6 / 2', innerMm:U() },
    loads:LOADS_UNKNOWN, openings:{ doorSwingMm:U() }, accessories:[{ id:'lock', he:'מנעול לכל דלת' }], combinations:{}, sellable:sellNone },

  wb:{ name:{ he:'שולחן עבודה מאסיבי', en:'HEAVY-DUTY WORKBENCH' }, role:'workstation', floorProduct:true, mounting:['floor'], accessFaces:['front'],
    planner:['wb_variant', 'wb_tools', 'wb_top'], variants:{ 1:'2 מגירות', 2:'2 מגירות + גב מחורר', 3:'4 מגירות' }, outer:{ top:MOD({ w:1500, d:750, h:841 }), withBack:MOD({ h:1700 }) },
    compartments:{ kind:'drawers', drawerInnerMm:U() }, restrictions:['the anti-static (ESD) top is a colour option in the model – ESD suitability not verified'],
    loads:{ ...LOADS_UNKNOWN, topKg:U() }, openings:{ drawerTravelMm:U(), workingSpaceMm:U() }, accessories:[{ id:'tools', he:'כלים' }, { id:'perforated_back', he:'גב מחורר' }], combinations:{}, sellable:sellNone },

  shelf:{ name:{ he:'מידוף לעומס בינוני', en:'MEDIUM-DUTY SHELVING' }, role:'bulk storage', floorProduct:true, mounting:['floor'], accessFaces:['front', 'back (back to back)'],
    planner:['shelving'], options:{ bays_cm:CAT([120, 150, 180, 210, 240]), depth_cm:CAT([50, 60, 80]), height_cm:CAT([200, 250]) },
    compartments:{ kind:'shelf levels', levels:EST('4 (200) / 5 (250)'), clearHeightMm:U(), deckWidthMm:OWN(295, 'deck 29.5 cm, module 30') },
    profile:{ uprightMm:EST({ w:70, d:50 }), holePitchMm:EST(50), beamMm:EST({ h:60, d:40 }) }, loads:{ ...LOADS_UNKNOWN, note:'a 600 / 650 kg sticker was seen on one shelf – research note only' },
    openings:OPEN_UNKNOWN, accessories:[{ id:'back_to_back', he:'גב אל גב' }, { id:'corner', he:'פינה 90°' }], combinations:{}, sellable:sellNone },

  lf:{ name:{ he:'LA FORTEZZA', en:'LA FORTEZZA' }, role:'shelving', floorProduct:true, mounting:['floor', 'anchoring + diagonal bracing (policy)'], accessFaces:['front', 'back (back to back)'],
    planner:['lafortezza'], options:{ bays_cm:CAT([97, 117]), depth_cm:CAT([30, 40, 50, 60]), height_cm:CAT([200, 225, 250]), shelves:CAT([2, 8]) },
    compartments:{ kind:'shelves', plus:'pick bins (mixed / #3 only)', shelfClearMm:U(), shelfEdgeMm:CAT(33, 'MFR p.43') },
    profile:{ uprightMm:CAT({ l:28, p:49 }, 'MFR p.18'), slotPitchMm:CAT(25) }, loads:{ ...LOADS_UNKNOWN, note:'not engineering-approved: no load is shown' },
    openings:OPEN_UNKNOWN, restrictions:['diagonal bracing in every system (HISTORGIC policy)', 'not engineering-approved'], accessories:[{ id:'pick_bins', he:'ארקליות' }, { id:'bracing', he:'אלכסונים' }, { id:'anchor_feet', he:'רגלי עיגון' }],
    combinations:{ hosts:['arc'] }, sellable:{ status:'unknown', note:'a BOM table exists in the model (codes from the manufacturer catalogue), no prices', items:[] } },

  arc:{ name:{ he:'ארקליות', en:'PICKING BINS' }, role:'module', floorProduct:false, mounting:['on a shelf / in a cabinet / on a door'], planner:[],
    compartments:{ kind:'open bin', models:Object.fromEntries(Object.entries(PICK_BINS).map(([m, b]) => [m, { outerMm:CAT(b.outer), innerMm:REV(b.inner, 'listed as inner – top or bottom of the tapered bin unknown'), litres:CAT(b.litres), divider:b.divider, maxKg:U() }])) },
    loads:LOADS_UNKNOWN, openings:{ accessFromFront:OWN(true, 'open front lip') }, combinations:{ hostedIn:['mtamb', 'mdoor', 'tech', 'lf'] },
    sellable:{ status:'entered', note:'codes from the catalogue; price unknown', items:Object.entries(PICK_BINS).map(([m, b]) => ({ model:+m, code:b.code, price:U() })) } },

  tray:{ name:{ he:'מגשים / סלים ISO', en:'ISO TRAYS / BASKETS' }, role:'module', floorProduct:false, mounting:['on rails: SALUS / SIMA + TOP'], planner:['tray'],
    options:{ size:CAT(['6040', '3040']), height_cm:CAT([5, 10, 15, 20], '15 ABS only – provisional'), material:PHOTO(['grey ABS', 'clear ABS', 'blue PC', 'cream']) },
    compartments:{ kind:'tray', innerMm:U('wall 2.5 mm is unmeasured'), grossLitres:EST('L×W×H nominal'), dividers:PHOTO(['none', '2', '2x4', '1x1']) },
    pull:{ aluminiumPullMm:PHOTO({ h:24, proj:7.5 }) }, loads:LOADS_UNKNOWN, openings:{ pullOutMm:U() }, combinations:{ hostedIn:['salus', 'simatop'] }, sellable:sellNone },

  salus:{ name:{ he:'SALUS', en:'SALUS' }, role:'tray storage', floorProduct:true, mounting:['floor (static) / casters (cart)'], accessFaces:['front (trays pull out)'],
    planner:['salus'], options:{ kind:CAT(['static', 'cart']), front:CAT(['E', 'U']), columns:CAT([1, 2, 3]), height_cm:CAT([113, 137, 164, 188]) },
    dims:{ E:CAT({ starterW:715, addW:680, D:430 }, 'PEGASUS p.159'), U:CAT({ starterW:515, addW:480, D:630 }), railPitchMm:CAT(120), postMm:OWN(30) },
    compartments:{ kind:'tray rails', maxRails:CAT('6/8/10/12 by height', 'max rails – not a guaranteed tray count') }, loads:LOADS_UNKNOWN, openings:{ trayPullMm:U() },
    accessories:[{ id:'push_handle', he:'ידיות דחיפה (2)' }, { id:'top_cover', he:'כיסוי עליון' }, { id:'brakes', he:'בלמים' }], combinations:{ hosts:['tray'] }, sellable:sellNone },

  simatop:{ name:{ he:'SIMA + TOP', en:'SIMA + TOP' }, role:'tray storage', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['simatop'], options:{ kind:CAT(['cabinet', 'trolley']), cols:CAT([2, 3]), rails:PHOTO(['horizontal', 'telescopic', 'angled']) },
    compartments:{ kind:'tray rails', innerWidthMm:EST(610, 'not measured'), pullOut:EST({ horizontal:0.67, telescopic:0.95, angled:0.67 }) }, loads:LOADS_UNKNOWN, openings:{ trayPullMm:U() },
    accessories:[{ id:'panels', he:'פנלים' }, { id:'trolley_walls', he:'קירות עגלה' }], combinations:{ hosts:['tray'] }, sellable:sellNone },

  simabin:{ name:{ he:'ארגזי תאים', en:'SIMA INDUSTRY BINS' }, role:'bin storage', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['simabin'], bin:{ outerMm:CAT({ w:310, d:450, h:100 }), dividers:CAT('1 long + up to 3 across'), grossLitres:EST(14) },
    compartments:{ kind:'bins on telescopic slides', perColumn:EST('12 stationary / 6 trolley'), innerMm:U() }, loads:LOADS_UNKNOWN, openings:{ binPullMm:U() },
    accessories:[{ id:'dividers', he:'מחיצות' }, { id:'upper_shelves', he:'מדפים פתוחים למעלה' }], combinations:{}, sellable:sellNone },

  tonon:{ name:{ he:'TONON CLASSIC', en:'TONON CLASSIC' }, role:'shelving', floorProduct:true, mounting:['floor / casters'], accessFaces:['front', 'back'],
    planner:['tonon'], options:{ height_mm:CAT([950, 1250, 1550, 1700, 1850, 2000, 2150, 2450]), depth_mm:CAT([300, 375, 450, 525, 600]), length_mm:CAT('400 + 75n, n = 0…21') },
    compartments:{ kind:'slatted shelves', levels:CAT('by height (catalogue p.16)'), clearHeightMm:U() }, loads:LOADS_UNKNOWN, openings:OPEN_UNKNOWN,
    accessories:[{ id:'rails', he:'מעקות' }, { id:'wheels', he:'גלגלים' }, { id:'corner', he:'פינה' }], combinations:{}, sellable:sellNone },

  king:{ name:{ he:'מדפי קינג', en:'KING WIRE SHELVING' }, role:'shelving', floorProduct:true, mounting:['feet / casters'], accessFaces:['front', 'sides'],
    planner:['king'], options:{ width_mm:OWN([920, 1220, 1380, 1520, 1820]), depth_mm:OWN([460, 610]), post_mm:OWN([1600, 1880, 2180], 'post length; overall height adds foot 16 / caster 150 (both unverified)') },
    compartments:{ kind:'wire shelves', clearHeightMm:U() }, loads:LOADS_UNKNOWN, openings:OPEN_UNKNOWN, accessories:[{ id:'guards', he:'מעקות' }, { id:'divider', he:'מחיצה' }, { id:'casters', he:'גלגלים' }],
    restrictions:['rear rail 1380 compatibility unverified'], combinations:{}, sellable:sellNone },

  fortis:{ name:{ he:'FORTIS', en:'FORTIS' }, role:'drawer cabinets, trolleys, shutter cabinets, workbench', floorProduct:true, mounting:['floor / casters'], accessFaces:['front'],
    planner:['fortis'], presets:{ 'cabinet-6':OWN({ w:725, d:565, h:800, drawers:6 }, 'brief; fronts provisional'), 'cabinet-7':OWN({ w:725, d:565, h:1000, drawers:7 }),
      'trolley-5':OWN({ w:725, d:565, h:850, drawers:5 }), 'trolley-6':OWN({ w:725, d:565, h:950, drawers:6 }), 'item-1':OWN({ w:1023, d:725, h:2300 }, 'shutter + 3 shelves (Royi drawing)'),
      'item-3':OWN({ w:725, d:565, h:2000 }, 'shutter'), 'item-5':OWN({ w:1170, d:400, h:2000 }, 'shutter + 8 inclined shelves'), 'item-6':OWN({ w:1023, d:572 }, 'drawers + doors'), 'item-8':OWN({ L:2440, D:750 }, 'workbench') },
    compartments:{ kind:'drawers / shelves', drawerInnerMm:U('clear drawer depth not supplied'), frontsMm:EST('provisional, from photos') },
    loads:{ ...LOADS_UNKNOWN, perDrawerKg:E(75, 'supplier_reference', 'needs_review', 'Huliot states 75 kg – NOT approved by MEDIKUP') }, openings:{ drawerTravelMm:U(), shutterMm:U() },
    finishes:EST(['grey', 'blue', 'mix', 'dark'], 'provisional – no RAL from photos'), accessories:[{ id:'dividers', he:'מחיצות מגירה' }, { id:'lock', he:'מנעול' }, { id:'push_handle', he:'ידית דחיפה' }, { id:'casters', he:'גלגלים' }],
    combinations:{}, sellable:{ status:'unknown', note:'supplier reference codes exist in the brief – not MEDIKUP SKUs', items:[] } },

  furn:{ name:{ he:'ריהוט ואביזרים', en:'FURNITURE / PROPS' }, role:'non-storage', floorProduct:true, mounting:['floor / wall / ceiling by item'], planner:['furn_kind', 'width_cm'],
    compartments:{ kind:'none (does not count as storage)' }, loads:{}, openings:{ chairPullOutMm:U() }, combinations:{}, sellable:{ status:'not_for_sale', items:[] } },
};
export const FAMILY_TYPES = Object.keys(FAMILIES);

// PLANNING ENGINE 2.0 – Technical Data Recovery (Royi 15.12): SHARED COMPONENTS.
// A part that appears in many products (a רב תא model, a pick bin, an ISO tray, a SIMA bin, a FORTIS drawer) is described ONCE here;
// every family that holds it points to it by id (families.js → compartments.components). A missing fact of a component is
// therefore asked for once, not once per product that holds it.
//
// Every fact: { value, source, status, method?, ref?, note? }
//   status  entered (typed from a catalogue / said by the owner) · estimated (model / photo / assumption) · needs_review (a figure
//           whose meaning or approval is unclear) · not_applicable · unknown. Nothing here is 'verified'; a model figure is never
//           'measured' or 'verified' – it says what the 3D model draws, not what the physical product is.
//   loads   only from a MEDIKUP / manufacturer figure; a supplier reference (HUNI …) stays needs_review and is never used as a limit.
// Commercial data (SKU, codes, prices) is NOT here – lib/pe/dna/commercial.js.
import { TILT_GEOM, ARC_GEOM } from './geometry.gen.js';

export const E = (value, source, status, extra = {}) => (value === null || value === undefined)
  ? { value:null, source:'unknown', status:'unknown', ...extra }
  : { value, source, status, ...extra };
export const U = (note) => E(null, 'unknown', 'unknown', note ? { note } : {});
export const NA = (note) => ({ value:null, source:'not_applicable', status:'not_applicable', ...(note ? { note } : {}) });
export const MFR = (v, ref, note) => E(v, 'manufacturer', 'entered', { ...(ref ? { ref } : {}), ...(note ? { note } : {}) });
export const CATF = (v, ref, note) => E(v, 'catalog', 'entered', { ...(ref ? { ref } : {}), ...(note ? { note } : {}) });
export const SUP = (v, ref, note) => E(v, 'supplier_reference', 'needs_review', { ref, note:note || 'another supplier\'s figure – a reference only, never a MEDIKUP fact or limit' });
export const DER = (v, method, ref) => E(v, 'catalog', 'estimated', { method, ...(ref ? { ref } : {}) });          // computed from catalogue figures
export const ASM = (v, method) => E(v, 'assumption', 'estimated', { method });
export const PHO = (v, ref) => E(v, 'photo_estimate', 'estimated', ref ? { ref } : {});
const geo = (g, extra) => g ? { ...g, ...(extra || {}) } : U('not extracted from the model');

const G1 = 'Huliot "רב תא G1" brochure (Drive) + MEDIKUP list in the code';
// רב תא – one record per model; every tilt-bin product holds these
const TILT = { 2:{ outer:{ w:600, h:354, d:246 }, litres:14.2, kg:10, cellW:265 }, 3:{ outer:{ w:600, h:240, d:198 }, litres:4.222, kg:5, cellW:176 },
  4:{ outer:{ w:600, h:209, d:171 }, litres:2.144, kg:3.8, cellW:125 }, 5:{ outer:{ w:600, h:167, d:138 }, litres:1.037, kg:2, cellW:99.5 },
  6:{ outer:{ w:600, h:112, d:94 }, litres:0.369, kg:0.9, cellW:80 }, 9:{ outer:{ w:600, h:81, d:64 }, litres:0.1, kg:null, cellW:49 } };
export const TILT_MODELS = TILT;
const tiltComp = (n) => { const t = TILT[n], g = TILT_GEOM[n] || {};
  return { kind:'tilt_bin_model', he:`רב תא ${n}`, cells:MFR(+n, G1), outerMm:MFR(t.outer, G1, 'outer size of one set'), cellWidthMm:MFR(t.cellW, G1, 'רוחב תא בודד'),
    litresPerCell:MFR(t.litres, G1, 'קיבולת מקסימלית לתא'),
    maxKgPerCell:t.kg === null ? E(null, 'manufacturer', 'needs_review', { ref:G1, note:'the brochure says "ללא הגבלה" (no limit) – not a number: the planner uses no limit value and checks no load for this model' }) : MFR(t.kg, G1, 'משקל מקסימלי לתא'),
    cellOuterMm:geo(g.cellOuterMm), innerMm:geo(g.innerMm), apertureMm:geo(g.apertureMm), openAngleDeg:geo(g.openAngleDeg), tiltOutMm:geo(g.tiltOutMm),
    totalKgPerSet:t.kg === null ? NA('no numeric per-cell limit') : DER(Math.round(t.kg * n * 10) / 10, 'cells × max kg per cell (a sum, not a tested set load)', G1) }; };

const PICK = { 1:{ outer:{ l:504, w:307, h:194 }, inner:'415x271x190', litres:21.4, divider:true }, 2:{ outer:{ l:350, w:210, h:196 }, inner:'265x172x191', litres:8.7, divider:true },
  3:{ outer:{ l:238, w:145, h:129 }, inner:'195x127x127', litres:3.1, divider:false }, 4:{ outer:{ l:170, w:96, h:80 }, inner:'134x80x77', litres:0.83, divider:false } };
export const PICK_BINS = PICK;
const pickComp = (m) => { const b = PICK[m], g = ARC_GEOM[m] || {};
  return { kind:'pick_bin', he:`ארקלית ${m}`, outerMm:CATF(b.outer, 'MEDIKUP pick-bin list in the code'), innerCatalogMm:E(b.inner, 'catalog', 'needs_review', { note:'listed as "inner" – not said whether at the rim or at the floor of the tapered bin' }),
    innerLowMm:geo(g.innerLowMm), innerHighMm:geo(g.innerHighMm, { note:'l = null: the open front – no front wall at the rim' }), modelOuterMm:geo(g.outerMm),
    litres:CATF(b.litres), divider:CATF(b.divider), maxKg:U('no load figure for pick bins') }; };

// ISO trays / baskets (SALUS, SIMA + TOP)
const trayComp = (size) => { const [L, W] = size === '6040' ? [600, 400] : [400, 300];
  return { kind:'iso_tray', he:`מגש / סל ISO ${size === '6040' ? '60×40' : '30×40'}`, outerMm:CATF({ l:L, w:W }, 'PEGASUS p.203–207 · ISO nominal envelope'), heightsMm:CATF(size === '6040' ? [50, 100, 150, 200] : [50, 100, 200], 'PEGASUS; 150 ABS only – provisional'),
    wallMm:E(2.5, 'assumption', 'needs_review', { note:'wall thickness – needs measurement' }), taperPerSide:PHO(0.06, 'Sharon photos 05, 08'),
    innerMm:ASM({ l:L - 2 * 2.5, w:W - 2 * 2.5, note:'at the rim; the floor is smaller by the taper' }, 'nominal size − 2 × the 2.5 mm wall (wall unverified); the model keeps its own inside per tray (FAMILY_GEOM.salus / simatop drawers.modelInsideMm)'),
    grossLitres:DER(size === '6040' ? { 50:12, 100:24, 150:36, 200:48 } : { 50:6, 100:12, 200:24 }, 'L × W × H nominal – no wall, no taper (the real volume is smaller)'),
    maxKg:U('no load figure for trays') }; };

// SIMA industry bin (ארגזי תאים)
const simaBin = { kind:'sima_bin', he:'ארגז תאים', outerMm:CATF({ w:310, d:450, h:100 }, 'legacy catalogue p.53–55'), wallMm:E(2.2, 'assumption', 'needs_review'), taperPerSideMm:E(6, 'assumption', 'needs_review'),
  innerMm:ASM({ w:310 - 2 * 2.2, d:450 - 2 * 2.2, h:100 - 2.2, note:'at the rim; minus the 6 mm taper per side at the floor' }, 'catalogue outer − 2 × wall (wall and taper unverified)'),
  grossLitres:DER(14, '31 × 45 × 10 cm – no wall, no taper'), dividers:CATF('1 lengthwise + up to 3 across'), maxKg:U('no load figure') };

// FORTIS drawer – one record per front height. Drawer body heights: the FORTIS brief table (= the HUNI table). HUNI's own clear heights are a reference.
const FX_FRONTS = { 50:[31, 32], 75:[49, 57], 100:[77, 82], 125:[77, 107], 150:[127, 132], 200:[177, 182], 250:[227, 232], 300:[277, 282], 400:[277, 382], 450:[277, 432] };
const fxDrawer = (h) => ({ kind:'fortis_drawer', he:`מגירת FORTIS ${h}`, frontMm:E(h, 'owner_stated', 'entered', { ref:'FORTIS brief / project doc fortis-catalog' }),
  bodyHeightMm:E(FX_FRONTS[h][0], 'owner_stated', 'entered', { ref:'fortis-catalog: drawer body height by front height (from the HUNI table) – provisional, for approval' }),
  clearHeightMm:SUP(FX_FRONTS[h][1], 'HUNI catalogue (huni-reference): clear height by front height'),
  innerMm:E({ w:633, d:492, note:'gross inside, dividers out – 725 × 565 cabinets' }, 'model_geometry', 'estimated', { method:'the model\'s own drawer body (fxDrawer): body width − 4, body depth − 4 – FAMILY_GEOM.fortis.drawers' }),
  dividerSlotPitchMm:E(17, 'owner_stated', 'entered', { ref:'fortis-catalog: comb strips every 17 mm' }), travelMm:E(502, 'model_geometry', 'estimated', { method:'full-extension slide in the model (565-deep cabinet)' }),
  maxKg:SUP(75, 'HUNI catalogue: 75 or 200 kg per drawer, evenly distributed', 'NOT approved by MEDIKUP – no load is checked against it') });

export const COMPONENTS = {
  ...Object.fromEntries(Object.keys(TILT).map(n => [`tilt.${n}`, tiltComp(+n)])),
  ...Object.fromEntries(Object.keys(PICK).map(m => [`pick.${m}`, pickComp(+m)])),
  'tray.6040':trayComp('6040'), 'tray.3040':trayComp('3040'), 'simabin.bin':simaBin,
  ...Object.fromEntries(Object.keys(FX_FRONTS).map(h => [`fortis.drawer.${h}`, fxDrawer(+h)])),
};
export const COMPONENT_IDS = Object.keys(COMPONENTS);

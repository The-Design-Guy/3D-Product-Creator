// PLANNING ENGINE 2.0 – Phase 2 / 2.1: ROOM INTELLIGENCE. The ActualRoom contract and the engine that builds it from photo
// observations, measured anchors and the user's corrections. Pure (no DOM, no THREE): the page, the API and node:test use it.
//
// RULES (Master Brief §3, Royi 15.12):
//  - faithful: only what the photos show or the user entered; nothing is invented;
//  - every number is Evidence { value, source, status, method, range? }. Precedence: the user MEASURED it > the user typed it
//    (an estimate) > calibrated from a photo (an estimate) > the AI's estimate. Confirming never turns an estimate into a measurement;
//  - the ORIGINAL OBSERVATIONS are kept untouched (A.observations); an entity only points to them. Merging / splitting recomputes
//    the entity from its observations. The user's CORRECTIONS are a separate, structured log (A.corrections: what was recognised,
//    what the user made of it) – ground for future learning;
//  - one thing seen in several photos = ONE entity with several observations – merged by wall + place + size (+ the same kind for
//    unrecognised things), never by name alone;
//  - anchors that disagree are a CONFLICT (both kept); a perspective / length calibration applies ONLY to its own plane in its own photo;
//  - an unseen wall is not a verified wall; an L-shaped / irregular room is a draft the rectangle cannot represent;
//  - no auto-layout: every object keeps the place it was seen at; an object that cannot be placed is listed, never dropped silently;
//  - three levels: visual_draft (photos only) · calibrated (measured anchors, estimates remain) · planning_ready (every
//    PLANNING-CRITICAL value measured – decorative things excluded). A draft can be saved and rendered.
//
// Frame: mm; x from the rear-left corner along the BACK wall, z from the back wall toward the front, y up.
// Walls: w-back (start: left) · w-right (start: back) · w-front (start: left) · w-left (start: back) – the app's opening convention.
import { intelFor } from '../objects/objectIntel.js';

export const SCHEMA_VERSION = 2;
export const WALLS = ['back', 'right', 'front', 'left'];
export const wallId = (w) => `w-${w}`;
const wallOf = (id) => String(id || '').replace(/^w-/, '');
const R10 = (v) => Math.round(v / 10) * 10;
const now = () => new Date().toISOString();
const deep = (x) => JSON.parse(JSON.stringify(x));

// ---- evidence
export const EV = (value, source, status, extra = {}) => (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value)))
  ? { value:null, source:'unknown', status:'unknown', ...extra } : { value, source, status, ...extra };
const known = (e) => !!e && e.value !== null && e.value !== undefined;
const riw = (he) => he;
const RANK = { user_measured:6, user_confirmed:5, user_entered:5, calibrated_photo:4, derived:3, vision_estimate:2, assumption:1, unknown:-1 };
export const best = (...list) => list.filter(known).sort((a, b) => (RANK[b.source] ?? 0) - (RANK[a.source] ?? 0))[0] || EV(null);
const statusOf = (...evs) => evs.every(e => known(e) && e.status === 'measured') ? 'measured' : evs.some(e => !known(e)) ? 'unknown' : 'estimated';

// ---- units: "2.4 m", "240cm", "2400 mm", "94.5 in", "8'2\"" → mm (a bare number is cm). allowZero: 0 is a real value (a gap, a height from the floor)
export function parseLength(input, defUnit = 'cm', allowZero = false) {
  if (input === null || input === undefined) return null;
  const ok = (v) => Number.isFinite(v) && (v > 0 || (allowZero && v === 0));
  if (typeof input === 'number') return ok(input) ? Math.round(input * ({ mm:1, cm:10, m:1000, in:25.4 })[defUnit]) : null;
  const s = String(input).trim().toLowerCase().replace(',', '.').replace(/\s+/g, '');
  const ft = s.match(/^(\d+(?:\.\d+)?)'(?:(\d+(?:\.\d+)?)(?:"|in)?)?$/); if (ft) return Math.round((+ft[1] * 12 + (+ft[2] || 0)) * 25.4);
  const m = s.match(/^(\d+(?:\.\d+)?)(mm|מ"מ|ממ|cm|ס"מ|סמ|m|מ'|מטר|in|inch|"|אינץ')?$/);
  if (!m) return null;
  const v = +m[1], u = m[2] || defUnit;
  const f = /^(mm|מ"מ|ממ)$/.test(u) ? 1 : /^(cm|ס"מ|סמ)$/.test(u) ? 10 : /^(m|מ'|מטר)$/.test(u) ? 1000 : /^(in|inch|"|אינץ')$/.test(u) ? 25.4 : null;
  return f && ok(v) ? Math.round(v * f) : null;
}
// an AI range in cm {min,max} → evidence in mm. allowZero: for gaps / heights from the floor 0 is a real answer (touching / on the floor)
const rangeEv = (r, method, allowZero = false) => {
  if (!r || typeof r !== 'object') return EV(null);
  const a = Number.isFinite(+r.min) && r.min !== null ? +r.min : null, b = Number.isFinite(+r.max) && r.max !== null ? +r.max : null;
  if (a === null && b === null) return EV(null);
  const lo = Math.max(0, Math.min(a ?? b, b ?? a)), hi = Math.max(a ?? b, b ?? a, 0);
  if (!allowZero && hi <= 0) return EV(null);
  return EV(R10((lo + hi) / 2 * 10), 'vision_estimate', 'estimated', { range:[R10(lo * 10), R10(hi * 10)], method }); };
export const ZERO_OK_FIELDS = ['gap', 'fromFloor', 'offset', 'x', 'z'];

// ---- the empty contract
export function newActualRoom({ captureMode = 'quick_photo', projectId = null } = {}) {
  return { schemaVersion:SCHEMA_VERSION, roomId:'room-' + Math.random().toString(36).slice(2, 10), projectId, revision:0, captureMode,
    coordinateFrame:{ origin:'rear-left floor corner', x:'along the back wall', z:'toward the front', y:'up', units:'mm' }, units:'mm',
    shape:{ value:'rectangular', status:'estimated', source:'vision_estimate', override:null },
    dims:{ W:EV(null), D:EV(null), H:EV(null) },
    walls:Object.fromEntries(WALLS.map(w => [wallId(w), { id:wallId(w), side:w, status:'unseen', seenIn:[], userStatus:null }])),
    measuredAnchors:[], images:[], observations:[], entities:[], corrections:[], sourcePhotos:null,
    coverage:{ wallsSeen:[], wallsUnseen:[...WALLS] }, unknownRegions:[], conflicts:[], warnings:[], level:'visual_draft', levelMissing:[],
    reviewStatus:'draft', baselineRevision:null };
}

// ---- geometry of a wall
export function alongToOffset(wall, a, b, L) {
  const lo = Math.max(0, Math.min(1, Math.min(a, b))), hi = Math.max(0, Math.min(1, Math.max(a, b)));
  return (wall === 'front' || wall === 'left') ? { off:(1 - hi) * L, len:(hi - lo) * L } : { off:lo * L, len:(hi - lo) * L };
}
export const wallLength = (wall, W, D) => (wall === 'back' || wall === 'front') ? W : D;
export const wallRot = (wall) => ({ back:0, right:-90, front:180, left:90 })[wall] ?? 0;
export function wallPoint(wall, offCenter, gap, d, W, D) {
  const n = gap + d / 2;
  if (wall === 'back') return { x:offCenter, z:n };
  if (wall === 'front') return { x:offCenter, z:D - n };
  if (wall === 'right') return { x:W - n, z:offCenter };
  return { x:n, z:offCenter };
}

// ---- 1. observations: expand groups, decide what is the same thing
const normKind = (k) => String(k || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const iou = (a, b) => { const lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]), u = Math.max(a[1], b[1]) - Math.min(a[0], b[0]); return u > 0 ? Math.max(0, hi - lo) / u : 0; };
const mid = (r) => r && (Number.isFinite(+r.min) || Number.isFinite(+r.max)) ? ((+r.min || +r.max || 0) + (+r.max || +r.min || 0)) / 2 : null;
const sizeOk = (a, b) => { const x = mid(a.size_cm && a.size_cm.w), y = mid(b.size_cm && b.size_cm.w); return !x || !y ? true : Math.max(x, y) / Math.min(x, y) <= 1.7; };
const hasPos = (o) => !!(o && o.pos && Number.isFinite(+o.pos.a) && Number.isFinite(+o.pos.b));
export function sameThing(a, b) {
  if (a.image === b.image) return false;                                       // two in one photo are two things
  if (a.cls !== b.cls) return false;
  if (normKind(a.kind) !== normKind(b.kind)) return false;                     // unrecognised things too: a fridge is not a rack
  if (!sizeOk(a, b) || a.wall !== b.wall) return false;
  if (a.wall === 'none') { const p = a.floor_pos, q = b.floor_pos; return !!(p && q) && Math.hypot(p.x - q.x, p.z - q.z) <= 0.15; }
  if (!hasPos(a) || !hasPos(b)) return false;                                  // no place along the wall → cannot tell, keep apart
  const A = [Math.min(a.pos.a, a.pos.b), Math.max(a.pos.a, a.pos.b)], B = [Math.min(b.pos.a, b.pos.b), Math.max(b.pos.a, b.pos.b)];
  return iou(A, B) >= 0.25 || Math.abs((A[0] + A[1]) / 2 - (B[0] + B[1]) / 2) <= 0.12;
}
// a group ("3 cabinets side by side", count 3) → its members: along the wall over the seen span; free-standing ones in a row
// around the seen place (the row is an ASSUMPTION, marked so)
export function expandGroups(obs) {
  const out = [];
  for (const o of obs) {
    const n = Math.max(1, Math.min(40, Math.round(+o.count || 1)));
    if (n === 1) { out.push({ ...o, count:1 }); continue; }
    if (o.wall !== 'none' && hasPos(o)) {
      const a = Math.min(o.pos.a, o.pos.b), b = Math.max(o.pos.a, o.pos.b), step = (b - a) / n;
      for (let i = 0; i < n; i++) out.push({ ...o, count:1, groupOf:n, groupIdx:i, groupObs:o.obsId, pos:{ a:a + i * step, b:a + (i + 1) * step }, obsId:`${o.obsId}#${i + 1}` });
    } else for (let i = 0; i < n; i++) out.push({ ...o, count:1, groupOf:n, groupIdx:i, groupObs:o.obsId, groupRow:true, obsId:`${o.obsId}#${i + 1}` });
  }
  return out;
}
export function dedupe(obs) {
  const parent = obs.map((_, i) => i), find = (i) => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (let i = 0; i < obs.length; i++) for (let j = i + 1; j < obs.length; j++) {
    if ((obs[i].groupRow || obs[j].groupRow) && obs[i].groupIdx !== obs[j].groupIdx) continue;   // row members match only their own place in the row
    if (!sameThing(obs[i], obs[j])) continue;
    const ri = find(i), rj = find(j); if (ri === rj) continue;
    const imgs = (r) => new Set(obs.map((o, k) => find(k) === r ? o.image : null).filter(x => x !== null));
    const A = imgs(ri), B = imgs(rj); if ([...A].some(x => B.has(x))) continue;   // never two observations of one photo in one entity
    parent[rj] = ri;
  }
  const groups = new Map(); obs.forEach((o, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o.obsId); });
  return [...groups.values()];
}

// ---- 2. the AI answer → a fresh ActualRoom
export function fromObservations(ai, { captureMode = 'quick_photo', images = [] } = {}) {
  const A = newActualRoom({ captureMode });
  A.images = (ai.images || []).map((im, k) => ({ index:im.index ?? k, facing:im.facing || 'unknown', wallsSeen:im.walls_seen || [], usable:im.usable !== false, problem:im.problem || '', w:(images[k] || {}).w || null, h:(images[k] || {}).h || null }));
  for (const im of A.images) if (im.usable) for (const w of new Set([...(im.wallsSeen || []), ...(WALLS.includes(im.facing) ? [im.facing] : [])])) if (WALLS.includes(w)) A.walls[wallId(w)].seenIn.push(im.index);
  const r = ai.room || {};
  A.aiRoom = deep(r);                                                    // the original room reading – kept untouched
  A.dims.W = rangeEv(r.width_cm, 'AI estimate from the photos (known-size references) – not a measurement');
  A.dims.D = rangeEv(r.depth_cm, 'AI estimate from the photos – not a measurement');
  A.dims.H = rangeEv(r.height_cm, 'AI estimate from the photos – not a measurement');
  A.shape = { value:r.shape || 'unknown', source:'vision_estimate', status:'estimated', override:null };
  for (const w of WALLS) { const W = A.walls[wallId(w)], said = r.walls && r.walls[w];
    W.status = W.seenIn.length ? (said === 'open' ? 'open' : said === 'solid' ? 'solid' : 'seen_unclear') : 'unseen'; }
  A.observations = expandGroups((ai.observations || []).map((o, i) => ({ ...o, obsId:o.obsId || `o${i + 1}` }))).map(o => Object.freeze(o));
  let n = 0;
  for (const ids of dedupe(A.observations)) A.entities.push(newEntity(`e${++n}`, ids, A));
  return resolve(A);
}
function newEntity(id, obsIds, A) {
  const o0 = A.observations.find(o => o.obsId === obsIds[0]) || {};
  return { id, obsIds:[...obsIds], user:{}, over:{}, match:null, disposition:o0.cls === 'opening' ? 'fixed' : 'keep', locked:false, dismissed:false, critical:null, reviewStatus:'unreviewed' };
}
// what the observations of one entity say (recomputed on every resolve – merge / split never lose the originals)
function fromObs(e, A) {
  const g = e.obsIds.map(id => A.observations.find(o => o.obsId === id)).filter(Boolean);
  const o0 = g[0] || {}, wp = g.filter(hasPos), fp = g.filter(x => x.floor_pos);
  const merge = (k) => { const rs = g.map(x => x.size_cm && x.size_cm[k]).filter(r => r && (Number.isFinite(+r.min) || Number.isFinite(+r.max))); if (!rs.length) return null;
    return { min:Math.min(...rs.map(r => Number.isFinite(+r.min) ? +r.min : +r.max)), max:Math.max(...rs.map(r => Number.isFinite(+r.max) ? +r.max : +r.min)) }; };
  const firstRange = (k) => (g.find(x => x[k]) || {})[k] || null;
  return { cls:o0.cls || 'unknown', kind:o0.kind || 'object', subtype:o0.subtype || null, label:o0.label || '', wall:o0.wall || 'none',
    evidence:g.map(x => ({ obsId:x.obsId, image:x.image, bbox:x.bbox || null, visible:x.visible || 'full', confidence:x.confidence || 'low', groupOf:x.groupOf || null })),
    group:o0.groupOf ? { of:o0.groupOf, idx:o0.groupIdx, row:!!o0.groupRow } : null,
    est:{ along:wp.length ? [wp.reduce((s, x) => s + Math.min(x.pos.a, x.pos.b), 0) / wp.length, wp.reduce((s, x) => s + Math.max(x.pos.a, x.pos.b), 0) / wp.length] : null,
      floor:fp.length ? { x:fp.reduce((s, x) => s + x.floor_pos.x, 0) / fp.length, z:fp.reduce((s, x) => s + x.floor_pos.z, 0) / fp.length } : null,
      w:rangeEv(merge('w'), 'AI estimate'), d:rangeEv(merge('d'), 'AI estimate'), h:rangeEv(merge('h'), 'AI estimate'),
      gap:rangeEv(firstRange('from_wall_cm'), 'AI estimate', true), fromFloor:rangeEv(firstRange('from_floor_cm'), 'AI estimate', true), faces:o0.faces || null } };
}

// ---- 3. corrections – a structured log, separate from the observations: what was recognised and what the user made of it
function logCorrection(A, c) { A.corrections.push({ at:now(), revision:A.revision, ...c }); }
const recognised = (A, e) => { const o = fromObs(e, A); return { cls:o.cls, kind:o.kind, subtype:o.subtype, label:o.label, wall:o.wall, obsIds:[...e.obsIds] }; };

// anchors: { kind:'room', dim:'W'|'D'|'H', mm, measured } · { kind:'segment', image, p:[[x,y]×2] px, mm, plane } ·
//          { kind:'rect', image, p:[[x,y]×4] px (around the rectangle, from its top-left), wMm, hMm, plane } – a perspective calibration
export function addAnchor(A, a) {
  const id = 'a' + (A.measuredAnchors.length + 1) + '-' + Math.random().toString(36).slice(2, 6);
  const src = a.kind === 'room' ? (a.measured === false ? 'user_entered' : 'user_measured') : 'calibrated_photo';
  A.measuredAnchors.push({ id, ...a, source:src, at:now() });
  logCorrection(A, { kind:'anchor', anchor:{ id, ...a, source:src } });
  return resolve(A);
}
export function removeAnchor(A, id) { const a = A.measuredAnchors.find(x => x.id === id); A.measuredAnchors = A.measuredAnchors.filter(x => x.id !== id); if (a) logCorrection(A, { kind:'anchor_removed', anchor:a }); return resolve(A); }
export function setRoomDim(A, dim, mm, measured = true) { return addAnchor(A, { kind:'room', dim, mm, measured, original:A.dims[dim] ? deep(A.dims[dim]) : null }); }
// a value the user typed for one entity: measured=true only when the user says they measured it, else an entered estimate
export function setField(A, entityId, field, mm, measured = false) {
  const e = A.entities.find(x => x.id === entityId); if (!e) return A;
  const before = e.res && e.res[field] ? deep(e.res[field]) : null;
  if (mm === null || mm === undefined) delete e.user[field];
  else e.user[field] = EV(mm, measured ? 'user_measured' : 'user_entered', measured ? 'measured' : 'entered', { method:measured ? 'measured by the user' : 'typed by the user (an estimate, not a measurement)' });
  e.reviewStatus = 'edited';
  logCorrection(A, { kind:'field', entityId, field, original:before, corrected:mm, measured:!!measured, recognised:recognised(A, e) });
  return resolve(A);
}
export function setEntity(A, id, patch) {
  const e = A.entities.find(x => x.id === id); if (!e) return A;
  for (const [k, v] of Object.entries(patch)) {
    const before = k === 'match' ? e.match : k in e.over ? e.over[k] : e.res && e.res[k] !== undefined ? e.res[k] : e[k];
    if (k === 'match') e.match = v; else if (['disposition', 'locked', 'critical', 'dismissed'].includes(k)) e[k] = k === 'dismissed' ? !!v : v; else e.over[k] = v;
    logCorrection(A, { kind:['match', 'cls', 'kind', 'subtype'].includes(k) ? 'identification' : k, entityId:id, field:k, original:before === undefined ? null : deep(before), corrected:v === undefined ? null : deep(v), recognised:recognised(A, e) });
  }
  e.reviewStatus = 'edited'; return resolve(A);
}
export function mergeEntities(A, keepId, otherId) {
  const k = A.entities.find(x => x.id === keepId), o = A.entities.find(x => x.id === otherId); if (!k || !o || k === o) return A;
  logCorrection(A, { kind:'merge', entityId:keepId, merged:otherId, obsIds:[...o.obsIds], recognised:[recognised(A, k), recognised(A, o)] });
  k.obsIds = [...k.obsIds, ...o.obsIds]; A.entities = A.entities.filter(x => x !== o); k.reviewStatus = 'edited';
  return resolve(A);                                                    // place / size recomputed from all the observations
}
export function splitEntity(A, id, obsId) {
  const e = A.entities.find(x => x.id === id); if (!e || e.obsIds.length < 2 || !e.obsIds.includes(obsId)) return A;
  e.obsIds = e.obsIds.filter(x => x !== obsId);
  const nid = `e${Date.now().toString(36)}${A.entities.length}`;
  A.entities.push({ ...newEntity(nid, [obsId], A), splitFrom:id, reviewStatus:'edited' });
  logCorrection(A, { kind:'split', entityId:id, newEntityId:nid, obsId });
  return resolve(A);                                                    // both recomputed from their own observations
}
export function addEntity(A, { cls = 'unknown', kind = 'proxy', label = '', wall = 'back', w = 600, d = 400, h = 1000 } = {}) {
  const id = `e${Date.now().toString(36)}${A.entities.length}`;
  const e = { ...newEntity(id, [], A), over:{ cls, kind, label, wallId:wall === 'none' ? null : wallId(wall), est:{ along:[0.45, 0.55], floor:wall === 'none' ? { x:0.5, z:0.5 } : null } }, reviewStatus:'added_by_user' };
  e.user = { w:EV(w, 'user_entered', 'entered'), d:EV(d, 'user_entered', 'entered'), h:EV(h, 'user_entered', 'entered') };
  A.entities.push(e); logCorrection(A, { kind:'added', entityId:id, corrected:{ cls, kind, label, wall } });
  return resolve(A);
}
export const dismissEntity = (A, id, on = true) => setEntity(A, id, { dismissed:!!on });
export function setWallStatus(A, w, status) { const W = A.walls[wallId(w)]; if (!W) return A; logCorrection(A, { kind:'wall', wall:w, original:W.status, corrected:status || null }); W.userStatus = status || null; return resolve(A); }
export function setShapeOverride(A, on) { A.shape.override = on ? 'rectangle_draft' : null; logCorrection(A, { kind:'shape', original:A.shape.value, corrected:on ? 'rectangle_draft' : null }); return resolve(A); }

// ---- perspective: a homography from 4 image points to a known rectangle on one plane (DLT, 8×8 solve)
export function homography(src, dst) {
  const M = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i];
    M.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); M.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null; [M[c], M[p]] = [M[p], M[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 8; k++) M[r][k] -= f * M[c][k]; b[r] -= f * b[c]; } }
  const h = b.map((v, i) => v / M[i][i]); return [...h, 1];
}
export const applyH = (H, [x, y]) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

// ---- 4. resolve: every derived number from the strongest source; conflicts, warnings, the level
export function resolve(A) {
  A.conflicts = []; A.warnings = []; A.unknownRegions = [];
  for (const dim of ['W', 'D', 'H']) {
    const an = A.measuredAnchors.filter(x => x.kind === 'room' && x.dim === dim), ms = an.filter(x => x.source === 'user_measured'), en = an.filter(x => x.source === 'user_entered');
    if (ms.length > 1) { const v = [...new Set(ms.map(x => x.mm))]; if (Math.max(...v) / Math.min(...v) > 1.02) A.conflicts.push({ kind:'anchors_disagree', dim, values:v, anchors:ms.map(x => x.id), he:`שתי מדידות שונות ל${dim === 'W' ? 'רוחב' : dim === 'D' ? 'עומק' : 'גובה'} החדר: ${v.join(' / ')} מ"מ – מחקו את השגויה` }); }
    const a = ms[ms.length - 1] || en[en.length - 1];                // a measurement always wins over a typed estimate, whichever came last
    A.dims[dim + 'res'] = a ? EV(a.mm, a.source, a.source === 'user_measured' ? 'measured' : 'entered', { method:a.source === 'user_measured' ? 'measured by the user' : 'typed by the user (an estimate)', anchors:an.length }) : A.dims[dim];
  }
  const W = A.dims.Wres.value, D = A.dims.Dres.value;
  A.coverage = { wallsSeen:WALLS.filter(w => A.walls[wallId(w)].seenIn.length), wallsUnseen:WALLS.filter(w => !A.walls[wallId(w)].seenIn.length && !A.walls[wallId(w)].userStatus) };
  for (const w of A.coverage.wallsUnseen) A.unknownRegions.push({ wallId:wallId(w), he:`הקיר ה${({ back:'אחורי', right:'ימני', front:'קדמי', left:'שמאלי' })[w]} לא צולם – הוא לא מאומת. צלמו אותו או סמנו מה יש בו` });
  if (A.shape.value && !['rectangular', 'unknown'].includes(A.shape.value) && A.shape.override !== 'rectangle_draft')
    A.conflicts.push({ kind:'shape_unsupported', he:'החדר לא מלבני (צורת L / לא סדיר) – עדיין לא נתמך. אפשר להמשיך רק כטיוטה במלבן חוסם, ולסמן זאת במפורש.' });
  const seg = A.measuredAnchors.filter(x => x.kind === 'segment' && x.p && x.mm > 0).map(x => ({ ...x, mmPerPx:x.mm / Math.hypot(x.p[1][0] - x.p[0][0], x.p[1][1] - x.p[0][1]) }));
  const rect = A.measuredAnchors.filter(x => x.kind === 'rect' && x.p && x.p.length === 4 && x.wMm > 0 && x.hMm > 0).map(x => ({ ...x, H:homography(x.p, [[0, 0], [x.wMm, 0], [x.wMm, x.hMm], [0, x.hMm]]) })).filter(x => x.H);
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) if (seg[i].image === seg[j].image && seg[i].plane === seg[j].plane) {
    const r = seg[i].mmPerPx / seg[j].mmPerPx; if (r > 1.15 || r < 1 / 1.15) A.conflicts.push({ kind:'anchors_disagree', anchors:[seg[i].id, seg[j].id], he:`שני סימוני אורך בתמונה ${seg[i].image + 1} על אותו מישור נותנים קנה מידה שונה (פער ${Math.round(Math.abs(1 - r) * 100)}%) – בדקו אותם` }); }
  for (const e of A.entities) resolveEntity(A, e, W, D, seg, rect);
  const placed = A.entities.filter(e => !e.dismissed && e.res.place && e.res.wallId && known(e.res.offset) && known(e.res.w));
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) { const a = placed[i], b = placed[j];
    if (a.res.wallId !== b.res.wallId || a.res.cls !== b.res.cls) continue;
    const ov = Math.min(a.res.offset.value + a.res.w.value, b.res.offset.value + b.res.w.value) - Math.max(a.res.offset.value, b.res.offset.value);
    if (ov > 0.5 * Math.min(a.res.w.value, b.res.w.value) && (a.res.gap.value || 0) === (b.res.gap.value || 0)) A.warnings.push({ kind:'maybe_duplicate', entities:[a.id, b.id], he:`${a.res.label || a.res.kind} ו${b.res.label || b.res.kind} חופפים על אותו קיר – אולי אותו פריט? אפשר למזג` }); }
  if (!W || !D) A.conflicts.push({ kind:'room_size_missing', he:'אין מידות לחדר בכלל – הזינו רוחב ועומק' });
  const L = level(A); A.level = L.level; A.levelMissing = L.missing;
  A.revision++;
  return A;
}
function resolveEntity(A0, e, W, D, seg, rect) {
  const A = e.dismissed ? { ...A0, conflicts:[], warnings:[] } : A0;     // a thing marked "not in the room" raises no conflict or warning
  const o = fromObs(e, A), ov = e.over || {};
  const cls = ov.cls || o.cls, kind = ov.kind || o.kind, subtype = ov.subtype !== undefined ? ov.subtype : o.subtype, label = ov.label !== undefined ? ov.label : o.label;
  const wid = ov.wallId !== undefined ? ov.wallId : (o.wall && o.wall !== 'none' ? wallId(o.wall) : null), wall = wallOf(wid);
  const est = { ...o.est, along:o.est.along || (ov.est && ov.est.along) || null, floor:o.est.floor || (ov.est && ov.est.floor) || null };
  // calibrated sizes: only from a calibration on the SAME photo and the SAME plane as the evidence (perspective first, then a length)
  const cal = { w:null, h:null }, inPlane = !wid || cls === 'opening' || ov.inPlane === true
    || (e.user.gap && e.user.gap.status === 'measured' && e.user.d && e.user.d.status === 'measured' && e.user.gap.value + e.user.d.value <= 50);
  for (const ev of (inPlane ? o.evidence : [])) { if (!ev.bbox) continue; const im = A.images.find(x => x.index === ev.image) || {}; if (!im.w || !im.h) continue;
    const plane = wid || 'floor', [x0, y0, x1, y1] = [ev.bbox[0] * im.w, ev.bbox[1] * im.h, ev.bbox[2] * im.w, ev.bbox[3] * im.h];
    const r = rect.find(x => x.image === ev.image && x.plane === plane);
    if (r) { const p0 = applyH(r.H, [x0, y1]), p1 = applyH(r.H, [x1, y1]), pt = applyH(r.H, [x0, y0]), m = `perspective-corrected from a ${Math.round(r.wMm)}×${Math.round(r.hMm)} mm rectangle marked on the same plane in photo ${ev.image + 1} – valid on that plane only, an estimate`;
      cal.w = EV(R10(Math.hypot(p1[0] - p0[0], p1[1] - p0[1])), 'calibrated_photo', 'estimated', { method:m });
      if (plane !== 'floor') cal.h = EV(R10(Math.hypot(pt[0] - p0[0], pt[1] - p0[1])), 'calibrated_photo', 'estimated', { method:m }); break; }
    const s = seg.find(x => x.image === ev.image && x.plane === plane);
    if (s) { const m = `a marked length of ${s.mm} mm on the same plane in photo ${ev.image + 1} – perspective ignored, valid on that plane only, an estimate`;
      cal.w = EV(R10((x1 - x0) * s.mmPerPx), 'calibrated_photo', 'estimated', { method:m }); if (plane !== 'floor') cal.h = EV(R10((y1 - y0) * s.mmPerPx), 'calibrated_photo', 'estimated', { method:m }); }
  }
  const res = { cls, kind, subtype, label, wallId:wid, evidence:o.evidence, group:o.group,
    w:best(e.user.w, cal.w, est.w), d:best(e.user.d, est.d), h:best(e.user.h, cal.h, est.h), fromFloor:best(e.user.fromFloor, est.fromFloor),
    gap:best(e.user.gap, est.gap, wid ? EV(0, 'assumption', 'estimated', { method:'no gap seen – assumed against the wall' }) : null) };
  res.intel = intelFor(cls, kind, subtype);
  if (wall && WALLS.includes(wall)) {
    const L = wallLength(wall, W, D);
    if (L && est.along) { const { off, len } = alongToOffset(wall, est.along[0], est.along[1], L);
      res.offset = best(e.user.offset, EV(R10(off), 'derived', 'estimated', { method:'where it is seen along the wall × the wall length' }));
      if (!known(res.w) && len) res.w = EV(R10(len), 'derived', 'estimated', { method:'its span along the wall × the wall length' }); }
    else res.offset = best(e.user.offset);
    const w = res.w.value, d = res.d.value || 0;
    if (known(res.offset) && w && L) { const p = wallPoint(wall, res.offset.value + w / 2, res.gap.value || 0, d, W, D);
      res.place = { xMm:R10(p.x), zMm:R10(p.z), rotDeg:e.user.rot ? e.user.rot.value : wallRot(wall),
        status:{ position:statusOf(res.offset), size:statusOf(res.w), rotation:e.user.rot ? e.user.rot.status : 'derived', depth:known(res.d) ? (res.d.status === 'measured' && res.gap.status === 'measured' ? 'measured' : 'estimated') : 'unknown' } };
      if (res.offset.value < -50 || res.offset.value + w > L + 50) A.conflicts.push({ kind:'outside_wall', entity:e.id, he:`${label || kind}: חורג מאורך הקיר (${res.offset.value} + ${w} > ${L} מ"מ)` });
    } else res.place = null;
  } else {
    const fx = est.floor, x = best(e.user.x, W && fx ? EV(R10(fx.x * W), 'derived', 'estimated', { method:'its place on the floor as a share of the room' }) : null);
    const z = best(e.user.z, D && fx ? EV(R10(fx.z * D), 'derived', 'estimated', { method:'its place on the floor as a share of the room' }) : null);
    if (known(x) && known(z)) {
      let xm = x.value; const g = o.group, row = g && g.row && !e.user.x;
      if (row && res.w.value) xm = R10(x.value + (g.idx - (g.of - 1) / 2) * res.w.value);      // a free-standing group: an assumed row
      res.place = { xMm:xm, zMm:z.value, rotDeg:e.user.rot ? e.user.rot.value : wallRot(est.faces || 'back'),
        status:{ position:row ? 'estimated' : statusOf(x, z), size:statusOf(res.w), rotation:e.user.rot ? e.user.rot.status : est.faces ? 'estimated' : 'unknown', depth:statusOf(res.d) },
        ...(row ? { note:`one of ${g.of} seen together – laid out in a row (assumed)` } : {}) };
    } else res.place = null;
  }
  if (res.place && cls !== 'opening') {                                  // the whole 3D envelope must be inside the room
    const a = res.place.rotDeg * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), w = res.w.value || 0, d = res.d.value || 0;
    const ex = (c * w + sn * d) / 2, ez = (sn * w + c * d) / 2, y0 = res.fromFloor.value || 0, y1 = y0 + (res.h.value || 0), H = A.dims.Hres.value, x = res.place.xMm, zz = res.place.zMm;
    const out = [];
    if (W && (x - ex < -50 || x + ex > W + 50)) out.push(riw('רוחב', 'width')); if (D && (zz - ez < -50 || zz + ez > D + 50)) out.push(riw('עומק', 'depth'));
    if (H && res.h.value && y1 > H + 50) out.push(riw('גובה', 'height')); if (y0 < -1) out.push(riw('מתחת לרצפה', 'below the floor'));
    if (out.length) A.conflicts.push({ kind:'outside_room', entity:e.id, he:`${label || kind}: יוצא מגבולות החדר (${out.join(', ')})` });
  }
  if (!e.dismissed && (!res.place || !known(res.w))) A.warnings.push({ kind:'unplaced', entity:e.id, cls, he:`${label || kind}: חסר ${!res.place ? 'מיקום' : 'רוחב'} – לא ייבנה עד שיושלם (לא נמחק)` });
  if (cls === 'opening' && res.h.value && A.dims.Hres.value && res.h.value + (res.fromFloor.value || 0) > A.dims.Hres.value + 50) A.conflicts.push({ kind:'opening_too_high', entity:e.id, he:`${label || 'פתח'}: גבוה מהחדר` });
  if (e.user.w && cal.w && known(cal.w) && Math.abs(e.user.w.value - cal.w.value) / e.user.w.value > 0.15) A.warnings.push({ kind:'calibration_mismatch', entity:e.id, he:`${label || kind}: הרוחב שהוזן (${e.user.w.value}) רחוק מהמדידה בתמונה (${cal.w.value})` });
  e.res = res;
  e.cls = cls; e.kind = kind; e.subtype = subtype; e.label = label; e.wallId = wid; e.evidence = o.evidence; e.est = est;   // readers of the resolved identity
}

// ---- 5. the level: visual draft → calibrated → planning ready (critical values only; decorative things excluded)
export function isCritical(e) { if (e.critical === true || e.critical === false) return e.critical; const pc = e.res && e.res.intel && e.res.intel.planningCritical; return pc ? pc.value !== false : true; }
// symmetric footprints (a round / square column, a square thing) need no orientation; everything else does
const symmetric = (e) => (e.res.kind === 'column') || (known(e.res.w) && known(e.res.d) && Math.abs(e.res.w.value - e.res.d.value) <= 0.05 * Math.max(e.res.w.value, e.res.d.value) && e.res.cls === 'obstacle');
// standing on the floor by the kind's own data (Object Intelligence) → no "height from the floor" needed; otherwise (wall-hung,
// unknown things) it is needed, because it decides what fits under / above it
const onFloor = (e) => { const h = e.res.intel && e.res.intel.heightFromFloor; return !!h && h.value === 0; };
export function criticalFields(e) {
  const cls = e.res.cls, wall = !!e.res.wallId;
  if (cls === 'opening') return ['w', 'h', 'offset', ...(/window/.test(e.res.kind) ? ['fromFloor'] : [])];
  return [...(wall ? ['offset', 'gap'] : ['x', 'z']), 'w', 'd', 'h', ...(onFloor(e) ? [] : ['fromFloor']), ...(symmetric(e) ? [] : ['rot'])];
}
// a measured value – or, for the orientation, one the user confirmed on site (an orientation is observed, not measured)
const fieldMeasured = (e, f) => f === 'rot' ? !!e.user.rot : f === 'x' || f === 'z' ? !!(e.user[f] && e.user[f].status === 'measured') : !!(e.res[f] && e.res[f].status === 'measured');
export function setRotation(A, id, deg) { return setFieldRaw(A, id, 'rot', deg === null ? null : EV(((+deg % 360) + 360) % 360 > 180 ? (((+deg % 360) + 360) % 360) - 360 : ((+deg % 360) + 360) % 360, 'user_confirmed', 'entered', { method:'orientation confirmed by the user on site' })); }
function setFieldRaw(A, id, f, ev) { const e = A.entities.find(x => x.id === id); if (!e) return A; const before = e.user[f] ? deep(e.user[f]) : null;
  if (ev) e.user[f] = ev; else delete e.user[f]; e.reviewStatus = 'edited'; logCorrection(A, { kind:'field', entityId:id, field:f, original:before, corrected:ev ? ev.value : null, measured:false, recognised:recognised(A, e) }); return resolve(A); }
export function confirmShape(A, shape = 'rectangular') { logCorrection(A, { kind:'shape', original:A.shape.value, corrected:shape }); A.shape.userConfirmed = shape; return resolve(A); }
export function level(A) {
  const missing = [];
  const anyAnchor = A.measuredAnchors.some(a => a.source === 'user_measured' || a.source === 'calibrated_photo') || A.entities.some(e => Object.values(e.user || {}).some(v => v && v.status === 'measured'));
  for (const d of ['W', 'D', 'H']) if (!(A.dims[d + 'res'] && A.dims[d + 'res'].status === 'measured')) missing.push({ what:'room', field:d, he:`מידת החדר: ${({ W:'רוחב', D:'עומק', H:'גובה' })[d]} – לא נמדדה` });
  for (const w of WALLS) { const s = A.walls[wallId(w)]; if (!s.seenIn.length && !s.userStatus) missing.push({ what:'wall', field:w, he:`קיר ${({ back:'אחורי', right:'ימני', front:'קדמי', left:'שמאלי' })[w]} לא צולם ולא סומן` }); }
  if (A.shape.override === 'rectangle_draft') missing.push({ what:'shape', he:'החדר מסומן כטיוטה במלבן חוסם (לא מלבני)' });
  else if (A.shape.value !== 'rectangular' && A.shape.userConfirmed !== 'rectangular') missing.push({ what:'shape', he:'צורת החדר לא ידועה – אשרו שהוא מלבני' });
  for (const w of WALLS) { const s = A.walls[wallId(w)]; if (s.seenIn.length && s.status === 'seen_unclear' && !s.userStatus) missing.push({ what:'wall', field:w, he:`קיר ${({ back:'אחורי', right:'ימני', front:'קדמי', left:'שמאלי' })[w]} צולם אבל לא ברור (קיר / פתוח) – סמנו` }); }
  for (const e of A.entities) { if (e.dismissed || !isCritical(e)) continue;
    if (!e.res.place) { missing.push({ what:'entity', entity:e.id, fields:['place'], he:`${e.res.label || e.res.kind}: פריט קריטי שלא מוקם בפועל` }); continue; }
    const f = criticalFields(e).filter(x => !fieldMeasured(e, x)); if (f.length) missing.push({ what:'entity', entity:e.id, fields:f, he:`${e.res.label || e.res.kind}: לא נמדד – ${f.join(', ')}` }); }
  const blocking = A.conflicts.some(c => ['anchors_disagree', 'outside_wall', 'outside_room', 'shape_unsupported', 'room_size_missing', 'opening_too_high'].includes(c.kind));
  return { level:!missing.length && !blocking ? 'planning_ready' : anyAnchor ? 'calibrated' : 'visual_draft', missing };
}

export const BLOCKING = ['room_size_missing', 'shape_unsupported', 'anchors_disagree', 'outside_wall', 'outside_room', 'opening_too_high'];
// ---- 6. confirm (a draft is allowed – the level travels with it); hard conflicts block
export function canConfirm(A) {
  const blocking = A.conflicts.filter(c => BLOCKING.includes(c.kind));
  return { ok:blocking.length === 0, blocking, level:A.level };
}
export function confirmBaseline(A) {
  const c = canConfirm(A); if (!c.ok) return { ok:false, blocking:c.blocking };
  A.reviewStatus = 'confirmed'; A.baselineRevision = A.revision; A.confirmedAt = now();
  return { ok:true, baseline:deep(A), level:A.level };
}

// ---- 7. the confirmed room → the scene (no auto-layout). lib: { openings, obstacles, products:[types], furniture:{ group:{ look } } }
export function toScene(A, lib) {
  const W = A.dims.Wres.value, D = A.dims.Dres.value, H = A.dims.Hres.value || null;
  const room = { W, D, ...(H ? { H } : {}), openings:[], obstacles:[], wallStatus:{} };
  for (const w of WALLS) { const s = A.walls[wallId(w)], st = s.userStatus || s.status; room[w] = st !== 'open'; room.wallStatus[w] = s.userStatus ? `user_${s.userStatus}` : st; }
  const items = [], unplaced = [];
  for (const e of A.entities) {
    if (e.dismissed) continue;
    const r = e.res, wall = wallOf(r.wallId), w = r.w.value, h = r.h.value, d = r.d.value;
    if (!r.place || !w) { unplaced.push({ entityId:e.id, cls:r.cls, kind:r.kind, label:r.label || r.kind, why:!r.place ? 'no place' : 'no width' }); continue; }
    const ev = { entityId:e.id, level:A.level, status:r.place.status, sources:{ w:r.w.source, h:r.h.source, d:r.d.source, place:r.offset ? r.offset.source : 'derived' } };
    const m = e.match || autoMatch(r, lib);
    if (r.cls === 'opening' && m && m.kind === 'opening' && WALLS.includes(wall)) {
      room.openings.push({ kind:m.openKind, type:m.openType, wall, w, h:h || null, off:r.offset.value, sill:m.openKind === 'window' ? (r.fromFloor.value || 0) : 0, pe2:ev }); continue; }
    if (m && m.kind === 'obstacle') { const o = { kind:m.obstKind, x:r.place.xMm, z:r.place.zMm, w, d:d || 300, h:h || 1000, y:r.fromFloor.value || 0, rot:r.place.rotDeg, pe2:ev };
      if (m.obstKind === 'column') o.d = d || w; room.obstacles.push(o); continue; }
    if (m && (m.kind === 'product' || m.kind === 'furniture')) { items.push({ kind:m.kind, type:m.kind === 'product' ? m.type : 'furn', furn:m.kind === 'furniture' ? { group:m.group, look:m.look } : null,
      name:r.label || null, xMm:r.place.xMm, zMm:r.place.zMm, rotDeg:r.place.rotDeg, wallId:r.wallId, gapMm:r.gap.value || 0, sizeMm:{ w, d, h }, locked:!!e.locked, disposition:e.disposition, pe2:ev }); continue; }
    room.obstacles.push({ kind:'proxy', label:r.label || 'פריט לא מזוהה', x:r.place.xMm, z:r.place.zMm, w, d:d || 400, h:h || 1000, y:r.fromFloor.value || 0, rot:r.place.rotDeg, pe2:ev });
  }
  return { room, items, unplaced, skipped:unplaced, level:A.level };
}
export function autoMatch(e, lib = {}) {
  if (e.cls === 'opening') { const k = /window/.test(e.kind) ? 'window' : 'door', T = (lib.openings || {})[k] || {};
    const t = T[e.subtype] ? e.subtype : Object.keys(T)[0]; return t ? { kind:'opening', openKind:k, openType:t } : null; }
  if (e.cls === 'obstacle' && (lib.obstacles || {})[e.kind]) return { kind:'obstacle', obstKind:e.kind };
  if (e.cls === 'product' && (lib.products || []).includes(e.kind)) return { kind:'product', type:e.kind };
  if (e.cls === 'furniture') { const [g, l] = String(e.kind).split('.'); const G = (lib.furniture || {})[g]; if (G && (!l || G[l])) return { kind:'furniture', group:g, look:G[l] ? l : null }; }
  return null;
}
export const LEVEL_HE = { visual_draft:['טיוטה חזותית', 'Visual draft'], calibrated:['חלל מכויל', 'Calibrated room'], planning_ready:['מוכן לתכנון', 'Planning ready'] };

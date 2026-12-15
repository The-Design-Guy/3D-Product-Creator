// PLANNING ENGINE 2.0 – Phase 2: ROOM INTELLIGENCE. The ActualRoom contract and the engine that builds it from photo
// observations, measured anchors and the user's corrections. Pure (no DOM, no THREE): the page, the API and node:test use it.
//
// RULES (Master Brief §3, Royi 15.12):
//  - faithful: only what the photos show; nothing is added that was not observed or entered by the user;
//  - every number is Evidence { value, source, status, method, range? }: measured (the user measured it) > calibrated photo >
//    the AI's estimate. A user-confirmed ESTIMATE stays an estimate – only a value the user says they measured is 'measured';
//  - one thing seen in several photos is ONE entity with several evidence records – merged by wall + place + size, never by
//    name alone; the user can split / merge;
//  - anchors that disagree are a CONFLICT: both kept, the user decides;
//  - an unseen wall stays 'unseen'; an L-shaped / irregular room is a DRAFT the rectangle cannot represent – never flattened
//    silently;
//  - no auto-layout: every object keeps the place it was seen at.
//
// Coordinate frame: mm; x from the rear-left corner along the BACK wall, z from the back wall toward the front, y up.
// Walls: w-back (start: left corner) · w-right (start: back) · w-front (start: left corner) · w-left (start: back) –
// the same "offset from the corner" convention as the app's openings. Item rotation: degrees about y, 0 = facing +z (front).

export const SCHEMA_VERSION = 2;
export const WALLS = ['back', 'right', 'front', 'left'];
export const wallId = (w) => `w-${w}`;
const wallOf = (id) => String(id || '').replace(/^w-/, '');
const R10 = (v) => Math.round(v / 10) * 10;

// ---- evidence
export const EV = (value, source, status, extra = {}) => (value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value)))
  ? { value:null, source:'unknown', status:'unknown', ...extra } : { value, source, status, ...extra };
const RANK = { user_measured:5, calibrated_photo:3, user_entered:4, vision_estimate:1, derived:2, assumption:0, unknown:-1 };
export const best = (...list) => list.filter(e => e && e.value !== null && e.value !== undefined).sort((a, b) => (RANK[b.source] ?? 0) - (RANK[a.source] ?? 0))[0] || EV(null);

// ---- units: "2.4 m", "240cm", "2400 mm", "94.5 in", "8'2\"" → mm (a bare number is cm unless told otherwise)
export function parseLength(input, defUnit = 'cm') {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') return Number.isFinite(input) && input > 0 ? Math.round(input * ({ mm:1, cm:10, m:1000, in:25.4 })[defUnit]) : null;
  const s = String(input).trim().toLowerCase().replace(',', '.').replace(/\s+/g, '');
  const ft = s.match(/^(\d+(?:\.\d+)?)'(?:(\d+(?:\.\d+)?)(?:"|in)?)?$/); if (ft) return Math.round((+ft[1] * 12 + (+ft[2] || 0)) * 25.4);
  const m = s.match(/^(\d+(?:\.\d+)?)(mm|מ"מ|ממ|cm|ס"מ|סמ|m|מ'|מטר|in|inch|"|אינץ')?$/);
  if (!m) return null;
  const v = +m[1], u = m[2] || defUnit;
  const f = /^(mm|מ"מ|ממ)$/.test(u) ? 1 : /^(cm|ס"מ|סמ)$/.test(u) ? 10 : /^(m|מ'|מטר)$/.test(u) ? 1000 : /^(in|inch|"|אינץ')$/.test(u) ? 25.4 : null;
  return f && v > 0 ? Math.round(v * f) : null;
}

// an AI range in cm {min,max} → evidence in mm (the value shown is the middle, the range travels with it)
const rangeEv = (r, method) => { if (!r || !(r.min > 0 || r.max > 0)) return EV(null);
  const lo = Math.max(0, +r.min || +r.max), hi = Math.max(lo, +r.max || +r.min);
  return EV(R10((lo + hi) / 2 * 10), 'vision_estimate', 'estimated', { range:[R10(lo * 10), R10(hi * 10)], method }); };
const fmtRange = (e) => e && e.range ? `${e.range[0]}–${e.range[1]}` : '';

// ---- the empty contract
export function newActualRoom({ captureMode = 'quick_photo', projectId = null } = {}) {
  return { schemaVersion:SCHEMA_VERSION, roomId:'room-' + Math.random().toString(36).slice(2, 10), projectId, revision:0, captureMode,
    coordinateFrame:{ origin:'rear-left floor corner', x:'along the back wall', z:'toward the front', y:'up', units:'mm' }, units:'mm',
    shape:{ value:'rectangular', status:'estimated', source:'vision_estimate' },
    dims:{ W:EV(null), D:EV(null), H:EV(null) },
    walls:Object.fromEntries(WALLS.map(w => [wallId(w), { id:wallId(w), side:w, status:'unseen', seenIn:[] }])),
    measuredAnchors:[], images:[], entities:[], coverage:{ wallsSeen:[], wallsUnseen:[...WALLS] }, unknownRegions:[], conflicts:[], warnings:[],
    reviewStatus:'draft', baselineRevision:null };
}

// ---- where an observation sits in the frame (mm), from its wall + place along the wall as seen facing that wall
// facing a wall from inside the room: back – image left = left wall; right – image left = back; front – image left = right
// wall; left – image left = front. Offsets are kept from each wall's START (the app's convention), so front / left flip.
export function alongToOffset(wall, a, b, L) {
  const lo = Math.max(0, Math.min(1, Math.min(a, b))), hi = Math.max(0, Math.min(1, Math.max(a, b)));
  return (wall === 'front' || wall === 'left') ? { off:(1 - hi) * L, len:(hi - lo) * L } : { off:lo * L, len:(hi - lo) * L };
}
export const wallLength = (wall, W, D) => (wall === 'back' || wall === 'front') ? W : D;
export const wallRot = (wall) => ({ back:0, right:-90, front:180, left:90 })[wall] ?? 0;
// the centre of an object of depth d (mm) standing at offset off..off+w along a wall, gap mm from it
export function wallPoint(wall, offCenter, gap, d, W, D) {
  const n = gap + d / 2;
  if (wall === 'back') return { x:offCenter, z:n };
  if (wall === 'front') return { x:offCenter, z:D - n };
  if (wall === 'right') return { x:W - n, z:offCenter };
  return { x:n, z:offCenter };                                                                          // left
}

// ---- 1. observations → entities (dedupe across photos)
const KIND_EQ = (a, b) => a.cls === b.cls && (a.cls === 'unknown' ? true : String(a.kind) === String(b.kind));
const iou = (a, b) => { const lo = Math.max(a[0], b[0]), hi = Math.min(a[1], b[1]), u = Math.max(a[1], b[1]) - Math.min(a[0], b[0]); return u > 0 ? Math.max(0, hi - lo) / u : 0; };
const mid = (r) => r ? ((+r.min || +r.max || 0) + (+r.max || +r.min || 0)) / 2 : null;
const sizeOk = (a, b) => { const x = mid(a.size_cm && a.size_cm.w), y = mid(b.size_cm && b.size_cm.w); return !x || !y ? true : Math.max(x, y) / Math.min(x, y) <= 1.7; };
export function sameThing(a, b) {
  if (a.image === b.image) return false;                                       // two in one photo are two things
  if (!KIND_EQ(a, b) || !sizeOk(a, b)) return false;
  if (a.wall !== b.wall) return false;
  if (a.wall === 'none') { const p = a.floor_pos, q = b.floor_pos; return !!(p && q) && Math.hypot(p.x - q.x, p.z - q.z) <= 0.15; }
  const A = [Math.min(a.pos.a, a.pos.b), Math.max(a.pos.a, a.pos.b)], B = [Math.min(b.pos.a, b.pos.b), Math.max(b.pos.a, b.pos.b)];
  return iou(A, B) >= 0.25 || Math.abs((A[0] + A[1]) / 2 - (B[0] + B[1]) / 2) <= 0.12;
}
// a group ("3 cabinets side by side", count 3) is expanded into its members across the seen span
export function expandGroups(obs) {
  const out = [];
  for (const o of obs) {
    const n = Math.max(1, Math.min(40, Math.round(+o.count || 1)));
    if (n === 1 || o.wall === 'none' || !o.pos) { out.push({ ...o, count:1, groupOf:n > 1 ? n : undefined }); continue; }
    const a = Math.min(o.pos.a, o.pos.b), b = Math.max(o.pos.a, o.pos.b), step = (b - a) / n;
    for (let i = 0; i < n; i++) out.push({ ...o, count:1, groupOf:n, groupIdx:i, pos:{ a:a + i * step, b:a + (i + 1) * step }, obsId:`${o.obsId}#${i + 1}` });
  }
  return out;
}
export function dedupe(obs) {
  const parent = obs.map((_, i) => i), find = (i) => parent[i] === i ? i : (parent[i] = find(parent[i]));
  for (let i = 0; i < obs.length; i++) for (let j = i + 1; j < obs.length; j++) if (sameThing(obs[i], obs[j])) {
    const ri = find(i), rj = find(j);
    // never let one cluster take two observations from the same photo
    const imgs = (r) => new Set(obs.map((o, k) => find(k) === r ? o.image : null).filter(x => x !== null));
    const A = imgs(ri), B = imgs(rj); if ([...A].some(x => B.has(x))) continue;
    parent[rj] = ri;
  }
  const groups = new Map(); obs.forEach((o, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o); });
  return [...groups.values()];
}

// ---- 2. the AI answer (api/room.js) → a fresh ActualRoom
export function fromObservations(ai, { captureMode = 'quick_photo', images = [] } = {}) {
  const A = newActualRoom({ captureMode });
  A.images = (ai.images || []).map((im, k) => ({ index:im.index ?? k, facing:im.facing || 'unknown', wallsSeen:im.walls_seen || [], usable:im.usable !== false, problem:im.problem || '', w:(images[k] || {}).w || null, h:(images[k] || {}).h || null }));
  for (const im of A.images) for (const w of new Set([...(im.wallsSeen || []), ...(WALLS.includes(im.facing) ? [im.facing] : [])])) if (WALLS.includes(w) && im.usable) A.walls[wallId(w)].seenIn.push(im.index);
  const r = ai.room || {};
  A.dims.W = rangeEv(r.width_cm, 'AI estimate from the photos (known-size references) – not a measurement');
  A.dims.D = rangeEv(r.depth_cm, 'AI estimate from the photos – not a measurement');
  A.dims.H = rangeEv(r.height_cm, 'AI estimate from the photos – not a measurement');
  A.shape = { value:r.shape || 'unknown', source:'vision_estimate', status:'estimated' };
  for (const w of WALLS) { const W = A.walls[wallId(w)], said = r.walls && r.walls[w];
    W.status = W.seenIn.length ? (said === 'open' ? 'open' : said === 'solid' ? 'solid' : 'seen_unclear') : 'unseen'; }
  const obs = expandGroups((ai.observations || []).map((o, i) => ({ ...o, obsId:o.obsId || `o${i + 1}` })));
  let n = 0;
  for (const g of dedupe(obs)) {
    const o0 = g[0], avg = (f) => g.reduce((s, x) => s + f(x), 0) / g.length;
    const e = { id:`e${++n}`, cls:o0.cls, kind:o0.kind, subtype:o0.subtype || null, label:o0.label || '', wallId:o0.wall && o0.wall !== 'none' ? wallId(o0.wall) : null,
      evidence:g.map(x => ({ obsId:x.obsId, image:x.image, bbox:x.bbox || null, visible:x.visible || 'full', confidence:x.confidence || 'low', groupOf:x.groupOf || null })),
      est:{ along:o0.pos ? [avg(x => Math.min(x.pos.a, x.pos.b)), avg(x => Math.max(x.pos.a, x.pos.b))] : null,
        floor:o0.floor_pos ? { x:avg(x => (x.floor_pos || o0.floor_pos).x), z:avg(x => (x.floor_pos || o0.floor_pos).z) } : null,
        w:rangeEv(merge(g, 'w'), 'AI estimate'), d:rangeEv(merge(g, 'd'), 'AI estimate'), h:rangeEv(merge(g, 'h'), 'AI estimate'),
        gap:rangeEv(o0.from_wall_cm, 'AI estimate'), fromFloor:rangeEv(o0.from_floor_cm, 'AI estimate'), faces:o0.faces || null },
      user:{}, match:null, disposition:o0.cls === 'opening' ? 'fixed' : 'keep', locked:false, reviewStatus:'unreviewed', groupOf:o0.groupOf || null };
    A.entities.push(e);
  }
  return resolve(A);
}
function merge(g, k) { const rs = g.map(x => x.size_cm && x.size_cm[k]).filter(r => r && (r.min || r.max)); if (!rs.length) return null;
  return { min:Math.min(...rs.map(r => +r.min || +r.max)), max:Math.max(...rs.map(r => +r.max || +r.min)) }; }

// ---- 3. anchors and corrections
// anchor kinds: { kind:'room', dim:'W'|'D'|'H', mm }   measured room size
//               { kind:'segment', image, p:[[x,y],[x,y]] (pixels), mm, plane:'w-back'|…|'floor' }   a marked length in a photo
export function addAnchor(A, a) {
  const id = 'a' + (A.measuredAnchors.length + 1) + '-' + Math.random().toString(36).slice(2, 6);
  A.measuredAnchors.push({ id, ...a, source:a.kind === 'segment' ? 'calibrated_photo' : 'user_measured', at:new Date().toISOString() });
  return resolve(A);
}
export function removeAnchor(A, id) { A.measuredAnchors = A.measuredAnchors.filter(x => x.id !== id); return resolve(A); }
// a field the user typed: measured=true only when the user says they measured it (a checkbox), else it is an entered estimate
export function setField(A, entityId, field, mm, measured = false) {
  const e = A.entities.find(x => x.id === entityId); if (!e) return A;
  if (mm === null || mm === undefined) delete e.user[field];
  else e.user[field] = EV(mm, measured ? 'user_measured' : 'user_entered', measured ? 'measured' : 'entered', { method:measured ? 'measured by the user' : 'typed by the user (an estimate, not a measurement)' });
  e.reviewStatus = 'edited'; return resolve(A);
}
export function setRoomDim(A, dim, mm, measured = true) {
  A.measuredAnchors = A.measuredAnchors.filter(x => !(x.kind === 'room' && x.dim === dim && x.typed));
  if (mm) A.measuredAnchors.push({ id:`room-${dim}-${Date.now()}`, kind:'room', dim, mm, typed:true, source:measured ? 'user_measured' : 'user_entered' });
  return resolve(A);
}
export const setEntity = (A, id, patch) => { const e = A.entities.find(x => x.id === id); if (e) Object.assign(e, patch, { reviewStatus:'edited' }); return resolve(A); };
export function mergeEntities(A, keepId, otherId) {
  const k = A.entities.find(x => x.id === keepId), o = A.entities.find(x => x.id === otherId); if (!k || !o || k === o) return A;
  k.evidence.push(...o.evidence); A.entities = A.entities.filter(x => x !== o); k.reviewStatus = 'edited'; k.mergedFrom = [...(k.mergedFrom || []), otherId]; return resolve(A);
}
export function splitEntity(A, id, obsId) {
  const e = A.entities.find(x => x.id === id); if (!e || e.evidence.length < 2) return A;
  const ev = e.evidence.find(x => x.obsId === obsId); if (!ev) return A;
  e.evidence = e.evidence.filter(x => x !== ev);
  A.entities.push({ ...JSON.parse(JSON.stringify(e)), id:`e${Date.now().toString(36)}`, evidence:[ev], user:{}, reviewStatus:'edited', splitFrom:id });
  return resolve(A);
}
// the user adds a missing item: by default an editable generic object (proxy)
export function addEntity(A, { cls = 'unknown', kind = 'proxy', label = '', wall = 'back', w = 600, d = 400, h = 1000 } = {}) {
  const e = { id:`e${Date.now().toString(36)}${A.entities.length}`, cls, kind, subtype:null, label, wallId:wall === 'none' ? null : wallId(wall), evidence:[],
    est:{ along:[0.45, 0.55], floor:wall === 'none' ? { x:0.5, z:0.5 } : null, w:EV(null), d:EV(null), h:EV(null), gap:EV(null), fromFloor:EV(null) },
    user:{ w:EV(w, 'user_entered', 'entered'), d:EV(d, 'user_entered', 'entered'), h:EV(h, 'user_entered', 'entered') }, match:null, disposition:'keep', locked:false, reviewStatus:'added_by_user' };
  A.entities.push(e); return resolve(A);
}
// remove = a false detection (the user explicitly says it is not there) – kept for traceability, never placed
export const dismissEntity = (A, id, on = true) => setEntity(A, id, { dismissed:!!on });

// ---- 4. resolve: every derived number, from the strongest source available; conflicts and warnings
export function resolve(A) {
  A.conflicts = []; A.warnings = []; A.unknownRegions = [];
  // room size: typed / measured anchors > the AI's estimate; two anchors for one dimension that disagree = conflict
  for (const dim of ['W', 'D', 'H']) {
    const an = A.measuredAnchors.filter(x => x.kind === 'room' && x.dim === dim);
    if (an.length > 1) { const v = an.map(x => x.mm); if (Math.max(...v) / Math.min(...v) > 1.02) A.conflicts.push({ kind:'anchors_disagree', dim, values:v, he:`שתי מדידות שונות ל${dim === 'W' ? 'רוחב' : dim === 'D' ? 'עומק' : 'גובה'} החדר: ${v.join(' / ')} מ"מ – בחרו אחת` }); }
    const a = an[an.length - 1];
    A.dims[dim + 'res'] = a ? EV(a.mm, a.source, a.source === 'user_measured' ? 'measured' : 'entered', { method:a.source === 'user_measured' ? 'measured by the user' : 'typed by the user' }) : A.dims[dim];
  }
  const W = A.dims.Wres.value, D = A.dims.Dres.value;
  // coverage
  A.coverage = { wallsSeen:WALLS.filter(w => A.walls[wallId(w)].seenIn.length), wallsUnseen:WALLS.filter(w => !A.walls[wallId(w)].seenIn.length && !A.walls[wallId(w)].userStatus) };
  for (const w of A.coverage.wallsUnseen) A.unknownRegions.push({ wallId:wallId(w), he:`הקיר ה${({ back:'אחורי', right:'ימני', front:'קדמי', left:'שמאלי' })[w]} לא צולם – צלמו אותו או סמנו מה יש בו` });
  if (A.shape.value && !['rectangular', 'unknown'].includes(A.shape.value) && A.shape.override !== 'rectangle_draft')
    A.conflicts.push({ kind:'shape_unsupported', he:'החדר לא מלבני (צורת L / לא סדיר) – עדיין לא נתמך. אפשר להמשיך רק כטיוטה במלבן חוסם, ולסמן זאת במפורש.' });
  // scale from marked segments (calibrated photo): mm per pixel, per photo and plane
  const seg = A.measuredAnchors.filter(x => x.kind === 'segment' && x.p && x.mm > 0).map(x => ({ ...x, mmPerPx:x.mm / Math.hypot(x.p[1][0] - x.p[0][0], x.p[1][1] - x.p[0][1]) }));
  // two segments on the same photo + plane that imply very different scales = conflict
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) if (seg[i].image === seg[j].image && seg[i].plane === seg[j].plane) {
    const r = seg[i].mmPerPx / seg[j].mmPerPx; if (r > 1.15 || r < 1 / 1.15) A.conflicts.push({ kind:'anchors_disagree', anchors:[seg[i].id, seg[j].id], he:`שני סימוני אורך בתמונה ${seg[i].image + 1} נותנים קנה מידה שונה (פער ${Math.round(Math.abs(1 - r) * 100)}%) – בדקו אותם` }); }
  for (const e of A.entities) {
    const wall = wallOf(e.wallId), img = (k) => A.images.find(x => x.index === k) || {};
    // calibrated size: an evidence box on a photo that has a segment on the same plane
    const cal = { w:null, h:null };
    for (const ev of e.evidence) { const s = seg.find(x => x.image === ev.image && (x.plane === e.wallId || (x.plane === 'floor' && !e.wallId))); const im = img(ev.image);
      if (s && ev.bbox && im.w && im.h) { cal.w = EV(R10((ev.bbox[2] - ev.bbox[0]) * im.w * s.mmPerPx), 'calibrated_photo', 'estimated', { method:`marked length ${s.mm} mm in photo ${ev.image + 1} on the same plane – perspective ignored, an estimate` });
        if (e.wallId) cal.h = EV(R10((ev.bbox[3] - ev.bbox[1]) * im.h * s.mmPerPx), 'calibrated_photo', 'estimated', { method:cal.w.method }); } }
    const f = (k) => best(e.user[k], cal[k], e.est[k]);
    e.res = { w:f('w'), d:best(e.user.d, e.est.d), h:f('h'), fromFloor:best(e.user.fromFloor, e.est.fromFloor), gap:best(e.user.gap, e.est.gap, EV(0, 'assumption', 'estimated', { method:'no gap seen – against the wall' })) };
    // place: along the wall (offset of the near edge from the wall's start) or on the floor
    if (wall && WALLS.includes(wall)) {
      const L = wallLength(wall, W, D);
      if (L && e.est.along) { const { off, len } = alongToOffset(wall, e.est.along[0], e.est.along[1], L);
        e.res.offset = best(e.user.offset, EV(R10(off), 'derived', 'estimated', { method:'where it is seen along the wall × the wall length' }));
        if (!e.res.w.value && len) e.res.w = EV(R10(len), 'derived', 'estimated', { method:'its span along the wall × the wall length' }); }
      else e.res.offset = best(e.user.offset);
      const w = e.res.w.value, d = e.res.d.value || 0;
      if (e.res.offset.value !== null && w && L) { const p = wallPoint(wall, e.res.offset.value + w / 2, e.res.gap.value || 0, d, W, D);
        e.res.place = { xMm:R10(p.x), zMm:R10(p.z), rotDeg:wallRot(wall), status:statusOf(e.res.offset, e.res.w) };
        if (e.res.offset.value < -50 || e.res.offset.value + w > L + 50) A.conflicts.push({ kind:'outside_wall', entity:e.id, he:`${e.label || e.kind}: חורג מאורך הקיר (${e.res.offset.value} + ${w} > ${L} מ"מ)` }); }
      else e.res.place = null;
    } else if (e.est.floor || e.user.x) {
      const x = best(e.user.x, W && e.est.floor ? EV(R10(e.est.floor.x * W), 'derived', 'estimated', { method:'its place on the floor as a share of the room' }) : null);
      const z = best(e.user.z, D && e.est.floor ? EV(R10(e.est.floor.z * D), 'derived', 'estimated', { method:'its place on the floor as a share of the room' }) : null);
      e.res.place = x.value !== null && z.value !== null ? { xMm:x.value, zMm:z.value, rotDeg:e.user.rot ? e.user.rot.value : wallRot(e.est.faces || 'back'), status:statusOf(x, z) } : null;
    } else e.res.place = null;
    if (!e.dismissed && (!e.res.place || !e.res.w.value)) A.warnings.push({ kind:'unplaced', entity:e.id, he:`${e.label || e.kind}: חסר מיקום או רוחב – לא ייבנה עד שיושלם` });
    if (e.cls === 'opening' && e.res.h.value && A.dims.Hres.value && e.res.h.value + (e.res.fromFloor.value || 0) > A.dims.Hres.value + 50) A.conflicts.push({ kind:'opening_too_high', entity:e.id, he:`${e.label || 'פתח'}: גבוה מהחדר` });
    if (e.user.w && cal.w && cal.w.value && Math.abs(e.user.w.value - cal.w.value) / e.user.w.value > 0.15) A.warnings.push({ kind:'calibration_mismatch', entity:e.id, he:`${e.label || e.kind}: הרוחב שהוזן (${e.user.w.value}) רחוק מהמדידה בתמונה (${cal.w.value})` });
  }
  // two placed things on one wall that overlap a lot = maybe a duplicate the merge missed (warning only – the user decides)
  const placed = A.entities.filter(e => !e.dismissed && e.res && e.res.place && e.wallId && e.res.offset && e.res.offset.value !== null && e.res.w.value);
  for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) { const a = placed[i], b = placed[j];
    if (a.wallId !== b.wallId || a.cls !== b.cls) continue;
    const ov = Math.min(a.res.offset.value + a.res.w.value, b.res.offset.value + b.res.w.value) - Math.max(a.res.offset.value, b.res.offset.value);
    if (ov > 0.5 * Math.min(a.res.w.value, b.res.w.value) && (a.res.gap.value || 0) === (b.res.gap.value || 0)) A.warnings.push({ kind:'maybe_duplicate', entities:[a.id, b.id], he:`${a.label || a.kind} ו${b.label || b.kind} חופפים על אותו קיר – אולי אותו פריט? אפשר למזג` }); }
  if (!W || !D) A.conflicts.push({ kind:'room_size_missing', he:'חסרות מידות החדר – הזינו רוחב ועומק (מדידה) כדי לבנות' });
  A.revision++;
  return A;
}
const statusOf = (...evs) => evs.every(e => e && e.status === 'measured') ? 'measured' : evs.some(e => !e || e.status === 'unknown') ? 'unknown' : 'estimated';

// ---- 5. ready to build? (critical: room size, shape supported or explicitly a draft, no open conflicts)
export function canConfirm(A) {
  const blocking = A.conflicts.filter(c => ['room_size_missing', 'shape_unsupported', 'anchors_disagree', 'outside_wall'].includes(c.kind));
  return { ok:blocking.length === 0, blocking };
}
// confirm the baseline: a frozen copy with its revision (planning may never change it – Phase 3 works on proposals with a diff)
export function confirmBaseline(A) {
  const c = canConfirm(A); if (!c.ok) return { ok:false, blocking:c.blocking };
  A.reviewStatus = 'confirmed'; A.baselineRevision = A.revision; A.confirmedAt = new Date().toISOString();
  return { ok:true, baseline:JSON.parse(JSON.stringify(A)) };
}

// ---- 6. the confirmed room → what the scene needs (the page turns this into SCN.room / SCN.items; no auto-layout)
// lib: { openings:{ door:{single:…}, window:{…} }, obstacles:{ elec:…, … }, products:[types], furniture:{ group:{ key:… } } }
export function toScene(A, lib) {
  const W = A.dims.Wres.value, D = A.dims.Dres.value, H = A.dims.Hres.value || null;
  const room = { W, D, ...(H ? { H } : {}), openings:[], obstacles:[] };
  for (const w of WALLS) { const s = A.walls[wallId(w)]; room[w] = (s.userStatus || s.status) !== 'open'; }
  const items = [], skipped = [];
  for (const e of A.entities) {
    if (e.dismissed) continue;
    const wall = wallOf(e.wallId), r = e.res || {}, w = r.w && r.w.value, h = r.h && r.h.value, d = r.d && r.d.value;
    if (!r.place || !w) { skipped.push({ id:e.id, why:'no place or width' }); continue; }
    const ev = { entityId:e.id, status:r.place.status, sources:{ w:r.w.source, h:r.h ? r.h.source : 'unknown', place:r.offset ? r.offset.source : 'derived' } };
    const m = e.match || autoMatch(e, lib);
    if (e.cls === 'opening' && m && m.kind === 'opening' && WALLS.includes(wall)) {
      room.openings.push({ kind:m.openKind, type:m.openType, wall, w, h:h || null, off:r.offset.value, sill:m.openKind === 'window' ? (r.fromFloor.value || 0) : 0, pe2:ev });
      continue; }
    if (m && m.kind === 'obstacle') { const o = { kind:m.obstKind, x:r.place.xMm, z:r.place.zMm, w, d:d || 300, h:h || 1000, y:r.fromFloor.value || 0, pe2:ev };
      if (m.obstKind === 'column') { o.d = d || w; } room.obstacles.push(o); continue; }
    if (m && (m.kind === 'product' || m.kind === 'furniture')) { items.push({ kind:m.kind, type:m.kind === 'product' ? m.type : 'furn', furn:m.kind === 'furniture' ? { group:m.group, look:m.look } : null,
      name:e.label || null, xMm:r.place.xMm, zMm:r.place.zMm, rotDeg:r.place.rotDeg, wallId:e.wallId, gapMm:r.gap ? r.gap.value || 0 : 0, sizeMm:{ w, d, h }, locked:!!e.locked, disposition:e.disposition, pe2:ev }); continue; }
    // no matching model: an editable generic object (a labelled box) – never a guessed product
    room.obstacles.push({ kind:'proxy', label:e.label || 'פריט לא מזוהה', x:r.place.xMm, z:r.place.zMm, w, d:d || 400, h:h || 1000, y:r.fromFloor.value || 0, rot:r.place.rotDeg, pe2:ev });
  }
  return { room, items, skipped };
}
// the AI's own suggestion, checked against the library – anything that does not exist becomes a proxy
export function autoMatch(e, lib = {}) {
  if (e.cls === 'opening') { const k = /window/.test(e.kind) ? 'window' : 'door', T = (lib.openings || {})[k] || {};
    const t = T[e.subtype] ? e.subtype : Object.keys(T)[0]; return t ? { kind:'opening', openKind:k, openType:t } : null; }
  if (e.cls === 'obstacle' && (lib.obstacles || {})[e.kind]) return { kind:'obstacle', obstKind:e.kind };
  if (e.cls === 'product' && (lib.products || []).includes(e.kind)) return { kind:'product', type:e.kind };
  if (e.cls === 'furniture') { const [g, l] = String(e.kind).split('.'); const G = (lib.furniture || {})[g]; if (G && (!l || G[l])) return { kind:'furniture', group:g, look:G[l] ? l : null }; }
  return null;
}
export const describeEv = (e) => !e || e.value === null ? 'חסר' : `${e.value}${e.range ? ` (${fmtRange(e)})` : ''}`;

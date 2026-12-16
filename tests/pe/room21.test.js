// Phase 2.1 – regression tests for the review findings (GPT / Royi 15.12), the three levels, the corrections log, perspective
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../lib/pe/room/actualRoom.js';

const LIB = { openings:{ door:{ single:{} }, window:{ std:{} } }, obstacles:{ elec:{}, column:{} }, products:['tech', 'mdoor'], furniture:{ desk:{ oak:{} }, plant:{ palm:{} } } };
const ob = (o) => ({ cls:'product', kind:'tech', subtype:null, label:'ארון', wall:'back', pos:{ a:0.1, b:0.3 }, floor_pos:null, faces:null, from_wall_cm:null,
  size_cm:{ w:{ min:95, max:105 }, d:{ min:55, max:60 }, h:{ min:190, max:200 } }, from_floor_cm:null, count:1, visible:'full', bbox:null, confidence:'medium', ...o });
const AI = (observations, room = {}) => ({ images:[0, 1, 2, 3].map(i => ({ index:i, facing:['back', 'right', 'front', 'left'][i], walls_seen:[['back', 'right', 'front', 'left'][i]], usable:true })),
  room:{ shape:'rectangular', width_cm:{ min:580, max:620 }, depth_cm:{ min:390, max:410 }, height_cm:{ min:270, max:290 }, walls:{ back:'solid', right:'solid', front:'solid', left:'solid' }, ...room }, observations });

test('#1 sameThing does not crash on wall objects without a place (pos:null) – and keeps them apart', () => {
  assert.equal(R.sameThing(ob({ image:0, pos:null }), ob({ image:1, pos:null })), false);
  const A = R.fromObservations(AI([ob({ image:0, pos:null }), ob({ image:1, pos:null })])); assert.equal(A.entities.length, 2);
});
test('#2 unrecognised things of different kinds never merge (a fridge is not a rack)', () => {
  const u = (image, kind) => ob({ image, cls:'unknown', kind });
  assert.equal(R.sameThing(u(0, 'fridge'), u(1, 'pallet_rack')), false);
  assert.equal(R.sameThing(u(0, 'Pallet rack'), u(1, 'pallet_rack')), true);
});
test('#3 a group in the middle of the room keeps all its members (an assumed row), and they match their own place in another photo', () => {
  const g = (image) => ob({ image, wall:'none', pos:null, floor_pos:{ x:0.5, z:0.5 }, count:3, cls:'furniture', kind:'desk.oak' });
  let A = R.fromObservations(AI([g(0), g(1)]));
  assert.equal(A.entities.length, 3); assert.ok(A.entities.every(e => e.evidence.length === 2));
  A = R.setRoomDim(A, 'W', 6000); A = R.setRoomDim(A, 'D', 4000);
  const xs = A.entities.map(e => e.res.place.xMm).sort((a, b) => a - b); assert.ok(xs[0] < xs[1] && xs[1] < xs[2]);
  assert.ok(A.entities.every(e => /row \(assumed\)/.test(e.res.place.note)));
});
test('#4 merge and split recompute the place and size from the original observations', () => {
  let A = R.fromObservations(AI([ob({ image:0, pos:{ a:0.1, b:0.3 } }), ob({ image:1, pos:{ a:0.5, b:0.7 }, size_cm:{ w:{ min:150, max:160 }, d:null, h:null } })]));
  A = R.setRoomDim(A, 'W', 6000); A = R.setRoomDim(A, 'D', 4000);
  const [a, b] = A.entities.map(e => e.id), off0 = A.entities[0].res.offset.value, w0 = A.entities[0].res.w.value;
  A = R.mergeEntities(A, a, b); const m = A.entities[0];
  assert.notEqual(m.res.offset.value, off0); assert.deepEqual(m.res.w.range, [950, 1600]); assert.equal(A.observations.length, 2);
  A = R.splitEntity(A, a, m.obsIds[1]); assert.equal(A.entities.find(e => e.id === a).res.offset.value, off0); assert.equal(A.entities.find(e => e.id === a).res.w.value, w0);
});
test('#5 a measurement always wins over a typed estimate, whichever came last; two measurements that disagree = a conflict', () => {
  let A = R.fromObservations(AI([]));
  A = R.setRoomDim(A, 'W', 6000, true); A = R.setRoomDim(A, 'W', 6500, false);
  assert.equal(A.dims.Wres.value, 6000); assert.equal(A.dims.Wres.status, 'measured');
  A = R.setRoomDim(A, 'W', 6300, true); assert.ok(A.conflicts.some(c => c.kind === 'anchors_disagree' && c.dim === 'W'));
});
test('#6 zero is a real value for a gap, an offset and a height from the floor', () => {
  assert.equal(R.parseLength('0', 'cm', true), 0); assert.equal(R.parseLength('0'), null);
  let A = R.fromObservations(AI([ob({ image:0, from_wall_cm:{ min:0, max:0 }, from_floor_cm:{ min:0, max:0 } })]));
  const e = A.entities[0]; assert.equal(e.res.gap.value, 0); assert.equal(e.res.gap.source, 'vision_estimate'); assert.equal(e.res.fromFloor.value, 0);
  A = R.setField(A, e.id, 'offset', 0, true); assert.equal(A.entities[0].res.offset.value, 0); assert.equal(A.entities[0].res.place.status.position, 'measured');
});
test('#7 position, size, rotation and depth each carry their own status', () => {
  let A = R.fromObservations(AI([ob({ image:0 })])); A = R.setRoomDim(A, 'W', 6000); A = R.setRoomDim(A, 'D', 4000);
  const id = A.entities[0].id; A = R.setField(A, id, 'offset', 500, true);
  const s = A.entities[0].res.place.status; assert.equal(s.position, 'measured'); assert.equal(s.size, 'estimated'); assert.equal(s.rotation, 'derived'); assert.equal(s.depth, 'estimated');
});
test('#8 an unseen wall is not a verified wall: it blocks "planning ready" until photographed or marked', () => {
  let A = R.fromObservations({ ...AI([]), images:[{ index:0, facing:'back', walls_seen:['back'], usable:true }] });
  for (const d of ['W', 'D', 'H']) A = R.setRoomDim(A, d, 3000);
  assert.notEqual(A.level, 'planning_ready'); assert.ok(A.levelMissing.some(m => m.what === 'wall'));
  const S = R.toScene(A, LIB); assert.equal(S.room.wallStatus.front, 'unseen');
  for (const w of ['right', 'front', 'left']) A = R.setWallStatus(A, w, 'solid');
  assert.equal(A.level, 'planning_ready');
});
test('#9 an obstacle that cannot be placed is reported, never dropped silently', () => {
  let A = R.fromObservations(AI([ob({ image:0, cls:'obstacle', kind:'elec', pos:null })]));
  assert.ok(A.warnings.some(w => w.kind === 'unplaced' && w.cls === 'obstacle'));
  const S = R.toScene(A, LIB); assert.equal(S.unplaced.length, 1); assert.equal(S.unplaced[0].cls, 'obstacle');
});
test('#10 free-standing things are checked against the room bounds too', () => {
  let A = R.fromObservations(AI([ob({ image:0, wall:'none', pos:null, floor_pos:{ x:0.98, z:0.5 } })]));
  A = R.setRoomDim(A, 'W', 6000); A = R.setRoomDim(A, 'D', 4000);
  assert.ok(A.conflicts.some(c => c.kind === 'outside_room')); assert.equal(R.canConfirm(A).ok, false);
});
test('levels: visual draft → calibrated → planning ready; decorative things do not block; confirming never changes the level', () => {
  let A = R.fromObservations(AI([ob({ image:0 }), ob({ image:2, wall:'none', pos:null, floor_pos:{ x:0.5, z:0.5 }, cls:'furniture', kind:'plant.palm', size_cm:{ w:{ min:40, max:50 }, d:{ min:40, max:50 }, h:null } })]));
  assert.equal(A.level, 'visual_draft');
  A = R.setRoomDim(A, 'W', 6000); assert.equal(A.level, 'calibrated');
  A = R.setRoomDim(A, 'D', 4000); A = R.setRoomDim(A, 'H', 2800);
  const id = A.entities.find(e => e.kind === 'tech').id; for (const [f, v] of [['offset', 500], ['gap', 0], ['w', 1000], ['d', 580], ['h', 1950]]) A = R.setField(A, id, f, v, true); A = R.setRotation(A, id, 0);
  assert.equal(A.level, 'planning_ready');                           // the plant is decorative: its size was never measured
  const c = R.confirmBaseline(A); assert.equal(c.level, 'planning_ready');
  let B = R.fromObservations(AI([ob({ image:0 })])); const cb = R.confirmBaseline(B); assert.ok(cb.ok); assert.equal(cb.level, 'visual_draft');   // a draft can be confirmed / rendered
  B = R.setField(B, B.entities[0].id, 'w', 1000, false); assert.equal(B.level, 'visual_draft');   // a typed estimate is not an anchor
});
test('corrections are a separate, structured log: what was recognised and what the user made of it; observations untouched', () => {
  let A = R.fromObservations(AI([ob({ image:0 })])); const obs0 = JSON.stringify(A.observations);
  const id = A.entities[0].id;
  A = R.setEntity(A, id, { match:{ kind:'product', type:'mdoor' }, cls:'product', kind:'mdoor' }); A = R.setField(A, id, 'w', 900, true); A = R.setEntity(A, id, { label:'ארון אפור' });
  assert.equal(JSON.stringify(A.observations), obs0);
  const c = A.corrections.filter(x => x.entityId === id);
  assert.ok(c.some(x => x.kind === 'identification' && x.recognised.kind === 'tech' && x.corrected.type === 'mdoor'));
  assert.ok(c.some(x => x.kind === 'field' && x.field === 'w' && x.measured === true && x.corrected === 900 && x.original.source === 'vision_estimate'));
  assert.ok(c.every(x => x.at && x.recognised.obsIds.length === 1));
});
test('perspective: a marked rectangle rectifies its own plane in its own photo – never another plane or another photo', () => {
  // a 1000 × 2000 mm door seen in perspective; the cabinet's box sits on the same wall in the same photo
  const imgs = [{ w:1000, h:1000 }, { w:1000, h:1000 }];
  let A = R.fromObservations(AI([ob({ image:0, bbox:[0.2, 0.2, 0.6, 0.8] }), ob({ image:1, wall:'right', bbox:[0.2, 0.2, 0.6, 0.8] })]), { images:imgs });
  const H = R.homography([[100, 100], [300, 120], [300, 480], [100, 500]], [[0, 0], [1000, 0], [1000, 2000], [0, 2000]]);
  const p = R.applyH(H, [300, 480]); assert.ok(Math.abs(p[0] - 1000) < 1e-6 && Math.abs(p[1] - 2000) < 1e-6);
  A = R.setEntity(A, A.entities.find(e => e.wallId === 'w-back').id, { inPlane:true });
  A = R.addAnchor(A, { kind:'rect', image:0, p:[[100, 100], [300, 120], [300, 480], [100, 500]], wMm:1000, hMm:2000, plane:'w-back' });
  const back = A.entities.find(e => e.wallId === 'w-back'), right = A.entities.find(e => e.wallId === 'w-right');
  assert.equal(back.res.w.source, 'calibrated_photo'); assert.equal(back.res.w.status, 'estimated'); assert.ok(/same plane/.test(back.res.w.method));
  assert.equal(right.res.w.source, 'vision_estimate');                // another wall / photo: untouched
  A = R.addAnchor(A, { kind:'rect', image:0, p:[[100, 100], [300, 120], [300, 480], [100, 500]], wMm:1000, hMm:2000, plane:'floor' });
  assert.equal(A.entities.find(e => e.wallId === 'w-right').res.w.source, 'vision_estimate');
});

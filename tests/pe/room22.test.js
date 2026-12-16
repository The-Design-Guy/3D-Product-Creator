// Phase 2.1b – regression tests for the second review (GPT on v575, Royi 15.12)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../lib/pe/room/actualRoom.js';

const ob = (o) => ({ cls:'product', kind:'tech', subtype:null, label:'ארון', wall:'back', pos:{ a:0.1, b:0.3 }, floor_pos:null, faces:null, from_wall_cm:null,
  size_cm:{ w:{ min:95, max:105 }, d:{ min:55, max:60 }, h:{ min:190, max:200 } }, from_floor_cm:null, count:1, visible:'full', bbox:null, confidence:'medium', ...o });
const AI = (observations, room = {}) => ({ images:[0, 1, 2, 3].map(i => ({ index:i, facing:['back', 'right', 'front', 'left'][i], walls_seen:[['back', 'right', 'front', 'left'][i]], usable:true })),
  room:{ shape:'rectangular', width_cm:{ min:580, max:620 }, depth_cm:{ min:390, max:410 }, height_cm:{ min:270, max:290 }, walls:{ back:'solid', right:'solid', front:'solid', left:'solid' }, ...room }, observations });
const room = (A, W = 6000, D = 4000, H = 2800) => { A = R.setRoomDim(A, 'W', W); A = R.setRoomDim(A, 'D', D); return R.setRoomDim(A, 'H', H); };
const measure = (A, id, f) => { for (const [k, v] of Object.entries(f)) A = R.setField(A, id, k, v, true); return A; };
const full = { offset:500, gap:0, w:1000, d:580, h:1950 };

test('#1 a critical cabinet with an unknown height is NOT planning ready; a wall-hung thing also needs its height from the floor', () => {
  let A = room(R.fromObservations(AI([ob({ image:0 })]))); const id = A.entities[0].id;
  A = measure(A, id, { offset:500, gap:0, w:1000, d:580 }); A = R.setRotation(A, id, 0);
  assert.notEqual(A.level, 'planning_ready'); assert.ok(A.levelMissing.some(m => m.fields && m.fields.includes('h')));
  A = measure(A, id, { h:1950 }); assert.equal(A.level, 'planning_ready');                         // a floor product: no height from the floor needed
  let B = room(R.fromObservations(AI([ob({ image:0, cls:'unknown', kind:'wall_shelf' })]))); const b = B.entities[0].id;
  B = measure(B, b, { ...full, h:400 }); B = R.setRotation(B, b, 0); assert.ok(B.levelMissing.some(m => m.fields && m.fields.includes('fromFloor')));
  B = measure(B, b, { fromFloor:1200 }); assert.equal(B.level, 'planning_ready');
});
test('#2 the room bounds use the full 3D envelope – depth, rotation, height and place – for wall things too', () => {
  let A = room(R.fromObservations(AI([ob({ image:0, pos:{ a:0.1, b:0.3 } })])), 6000, 4000, 2800); const id = A.entities[0].id;
  A = measure(A, id, { gap:3600, d:600 }); assert.ok(A.conflicts.some(c => c.kind === 'outside_room' && /עומק/.test(c.he)));    // 3600 + 600 > 4000 deep
  A = measure(A, id, { gap:0, h:3000 }); assert.ok(A.conflicts.some(c => c.kind === 'outside_room' && /גובה/.test(c.he)));      // taller than the room
  A = measure(A, id, { h:1950 }); assert.ok(!A.conflicts.some(c => c.kind === 'outside_room'));
  let B = room(R.fromObservations(AI([ob({ image:0, wall:'none', pos:null, floor_pos:{ x:0.5, z:0.95 }, size_cm:{ w:{ min:200, max:200 }, d:{ min:40, max:40 }, h:null } })])));
  assert.ok(!B.conflicts.some(c => c.kind === 'outside_room'));                                       // 2000 wide, facing front: fits
  B = R.setRotation(B, B.entities[0].id, 90); assert.ok(B.conflicts.some(c => c.kind === 'outside_room'));   // turned 90°: 2000 deep at z 3800 → out
});
test('#3 an opening higher than the room blocks confirming and planning ready', () => {
  let A = room(R.fromObservations(AI([ob({ image:0, cls:'opening', kind:'door', subtype:'single', size_cm:{ w:{ min:90, max:90 }, d:null, h:{ min:300, max:300 } } })])));
  assert.ok(A.conflicts.some(c => c.kind === 'opening_too_high'));
  assert.equal(R.canConfirm(A).ok, false); assert.notEqual(A.level, 'planning_ready');
});
test('#4 an unknown room shape and "seen but unclear" walls are not verified until the user confirms', () => {
  let A = room(R.fromObservations(AI([], { shape:'unknown', walls:{ back:'solid', right:'solid', front:'solid', left:'unseen' } })));   // left was photographed but not classified → seen_unclear
  assert.equal(A.walls['w-left'].status, 'seen_unclear');
  assert.ok(A.levelMissing.some(m => m.what === 'shape')); assert.ok(A.levelMissing.some(m => m.what === 'wall' && m.field === 'left'));
  A = R.confirmShape(A, 'rectangular'); A = R.setWallStatus(A, 'left', 'solid'); assert.equal(A.level, 'planning_ready');
});
test('#5 the orientation of a critical, non-symmetric thing must be confirmed; a square column needs none', () => {
  let A = room(R.fromObservations(AI([ob({ image:0 })]))); const id = A.entities[0].id;
  A = measure(A, id, full); assert.ok(A.levelMissing.some(m => m.fields && m.fields.includes('rot')));
  assert.equal(A.entities[0].res.place.status.rotation, 'derived');                                  // from the wall – an assumption, not confirmed
  A = R.setRotation(A, id, 0); assert.equal(A.level, 'planning_ready'); assert.equal(A.entities[0].res.place.status.rotation, 'entered');
  let B = room(R.fromObservations(AI([ob({ image:0, cls:'obstacle', kind:'column', wall:'none', pos:null, floor_pos:{ x:0.5, z:0.5 }, size_cm:{ w:{ min:40, max:40 }, d:{ min:40, max:40 }, h:{ min:280, max:280 } } })])));
  const c = B.entities[0].id; B = measure(B, c, { x:3000, z:2000, w:400, d:400, h:2800 }); assert.equal(B.level, 'planning_ready');
});
test('#6 a dismissed thing raises no conflict and blocks nothing', () => {
  let A = room(R.fromObservations(AI([ob({ image:0, cls:'opening', kind:'door', subtype:'single', size_cm:{ w:{ min:90, max:90 }, d:null, h:{ min:350, max:350 } } }), ob({ image:1, wall:'none', pos:null, floor_pos:{ x:1.2, z:0.5 } })])));
  assert.equal(R.canConfirm(A).ok, false);
  for (const e of [...A.entities]) A = R.dismissEntity(A, e.id);
  assert.equal(A.conflicts.length, 0); assert.ok(R.canConfirm(A).ok); assert.ok(!A.warnings.some(w => A.entities.find(e => e.id === w.entity && e.dismissed)));
});
test('#7 a wall-assigned thing is not on the wall plane: no perspective / length calibration without evidence it is', () => {
  const imgs = [{ w:1000, h:1000 }];
  let A = R.fromObservations(AI([ob({ image:0, bbox:[0.2, 0.2, 0.6, 0.8] })]), { images:imgs });
  A = R.addAnchor(A, { kind:'rect', image:0, p:[[100, 100], [300, 120], [300, 480], [100, 500]], wMm:1000, hMm:2000, plane:'w-back' });
  assert.equal(A.entities[0].res.w.source, 'vision_estimate');                                       // a 58 cm deep cabinet: its face is not on the wall
  const id = A.entities[0].id; A = measure(A, id, { gap:0, d:20 }); assert.equal(A.entities[0].res.w.source, 'calibrated_photo');   // measured flat on the wall (≤ 50 mm)
  let B = R.fromObservations(AI([ob({ image:0, cls:'opening', kind:'door', subtype:'single', bbox:[0.2, 0.2, 0.6, 0.8] })]), { images:imgs });
  B = R.addAnchor(B, { kind:'rect', image:0, p:[[100, 100], [300, 120], [300, 480], [100, 500]], wMm:1000, hMm:2000, plane:'w-back' });
  assert.equal(B.entities[0].res.w.source, 'calibrated_photo');                                      // an opening IS in the wall plane
});
test('#8 planning ready requires every critical thing to be really placed', () => {
  let A = room(R.fromObservations(AI([ob({ image:0, pos:null })]))); const id = A.entities[0].id;
  A = measure(A, id, { w:1000, d:580, h:1950, gap:0 }); A = R.setRotation(A, id, 0);
  assert.ok(A.levelMissing.some(m => m.fields && m.fields.includes('place'))); assert.notEqual(A.level, 'planning_ready');
  A = measure(A, id, { offset:500 }); assert.equal(A.level, 'planning_ready');
});

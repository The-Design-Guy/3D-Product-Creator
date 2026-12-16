// Phase 2 – ROOM INTELLIGENCE: the ActualRoom engine (pure)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../lib/pe/room/actualRoom.js';

const LIB = { openings:{ door:{ single:{}, double:{} }, window:{ std:{} } }, obstacles:{ elec:{}, column:{}, radiator:{} }, products:['tech', 'mdoor', 'unit'], furniture:{ desk:{ oak:{} }, mach:{ press:{} } } };
const obs = (o) => ({ cls:'product', kind:'tech', subtype:null, label:'ארון כחול', wall:'back', pos:{ a:0.1, b:0.3 }, floor_pos:null, from_wall_cm:null, size_cm:{ w:{ min:95, max:105 }, d:{ min:55, max:60 }, h:{ min:190, max:200 } }, from_floor_cm:null, count:1, visible:'full', bbox:[0.1, 0.2, 0.3, 0.9], confidence:'medium', faces:null, ...o });
const AI = (observations, room = {}) => ({ images:[{ index:0, facing:'back', walls_seen:['back'], usable:true }, { index:1, facing:'corner', walls_seen:['back', 'right'], usable:true }, { index:2, facing:'right', walls_seen:['right'], usable:true }],
  room:{ shape:'rectangular', width_cm:{ min:580, max:620 }, depth_cm:{ min:390, max:410 }, height_cm:{ min:270, max:290 }, walls:{ back:'solid', right:'solid', front:'solid', left:'solid' }, ...room }, observations });

test('units: mm / cm / m / inches / feet-inches, a bare number is cm', () => {
  assert.equal(R.parseLength('2.4 m'), 2400); assert.equal(R.parseLength('240cm'), 2400); assert.equal(R.parseLength('2400mm'), 2400);
  assert.equal(R.parseLength('94.5in'), 2400); assert.equal(R.parseLength("7'10\""), 2388); assert.equal(R.parseLength('90'), 900); assert.equal(R.parseLength('2,5 מ\''), 2500);
  assert.equal(R.parseLength('abc'), null); assert.equal(R.parseLength('-3'), null); assert.equal(R.parseLength(''), null);
});
test('one thing seen in two photos = ONE entity with two evidence records; two in one photo stay two', () => {
  const A = R.fromObservations(AI([obs({ image:0 }), obs({ image:1, pos:{ a:0.12, b:0.33 } }), obs({ image:0, pos:{ a:0.6, b:0.8 } })]));
  assert.equal(A.entities.length, 2);
  assert.equal(A.entities.find(e => e.evidence.length === 2).evidence.map(x => x.image).join(), '0,1');
});
test('not merged by name alone: same kind on another wall, far along the wall, or a very different size', () => {
  const A = R.fromObservations(AI([obs({ image:0 }), obs({ image:2, wall:'right' }), obs({ image:1, pos:{ a:0.7, b:0.9 } }), obs({ image:1, pos:{ a:0.1, b:0.3 }, size_cm:{ w:{ min:300, max:320 }, d:null, h:null } })]));
  assert.equal(A.entities.length, 4);
});
test('a group ("3 side by side") is expanded, and still merges with the same group in another photo', () => {
  const A = R.fromObservations(AI([obs({ image:0, count:3, pos:{ a:0, b:0.5 } }), obs({ image:1, count:3, pos:{ a:0.02, b:0.5 } })]));
  assert.equal(A.entities.length, 3); assert.ok(A.entities.every(e => e.evidence.length === 2 && e.res.group.of === 3));
});
test('AI sizes are estimates with a range; nothing from the photos is ever "measured"', () => {
  const A = R.fromObservations(AI([obs({ image:0 })]));
  assert.equal(A.dims.Wres.status, 'estimated'); assert.deepEqual(A.dims.Wres.range, [5800, 6200]);
  const e = A.entities[0]; assert.equal(e.res.w.source, 'vision_estimate'); assert.equal(e.res.place.status.position, 'estimated');
});
test('measured anchors win; an entered value stays an estimate; a measured one is measured', () => {
  let A = R.fromObservations(AI([obs({ image:0 })]));
  A = R.setRoomDim(A, 'W', 6400); assert.equal(A.dims.Wres.value, 6400); assert.equal(A.dims.Wres.status, 'measured');
  const id = A.entities[0].id;
  A = R.setField(A, id, 'w', 1000, false); assert.equal(A.entities[0].res.w.status, 'entered');
  A = R.setField(A, id, 'w', 1000, true); assert.equal(A.entities[0].res.w.status, 'measured');
  assert.equal(A.entities[0].res.place.status.position, 'estimated');  // its place along the wall is still from the photo
  A = R.setField(A, id, 'offset', 600, true); assert.equal(A.entities[0].res.place.status.position, 'measured');
  assert.equal(A.entities[0].res.place.xMm, 600 + 500);
});
test('two anchors for one dimension that disagree = a conflict, both kept, no build until resolved', () => {
  let A = R.fromObservations(AI([]));
  A = R.addAnchor(A, { kind:'room', dim:'W', mm:6000 }); A = R.addAnchor(A, { kind:'room', dim:'W', mm:6500 });
  assert.ok(A.conflicts.some(c => c.kind === 'anchors_disagree')); assert.equal(R.canConfirm(A).ok, false);
  assert.equal(A.measuredAnchors.length, 2);
});
test('a marked length in a photo calibrates things on the same wall in that photo (calibrated_photo, still an estimate)', () => {
  let A = R.fromObservations(AI([obs({ image:0, bbox:[0.1, 0.2, 0.3, 0.9] })]), { images:[{ w:1000, h:800 }] });
  A = R.setEntity(A, A.entities[0].id, { inPlane:true });                                                  // its face is on the wall (the user confirmed)
  A = R.addAnchor(A, { kind:'segment', image:0, p:[[100, 700], [300, 700]], mm:1000, plane:'w-back' });     // 200 px = 1000 mm → 5 mm/px
  const e = A.entities[0]; assert.equal(e.res.w.source, 'calibrated_photo'); assert.equal(e.res.w.value, 1000); assert.equal(e.res.w.status, 'estimated');
});
test('walls not in any photo stay unseen (never closed silently); an L-shaped room is a draft that cannot be confirmed', () => {
  let A = R.fromObservations(AI([]));
  assert.deepEqual(A.coverage.wallsUnseen, ['front', 'left']); assert.equal(A.walls['w-front'].status, 'unseen');
  A = R.fromObservations(AI([], { shape:'L' })); assert.ok(A.conflicts.some(c => c.kind === 'shape_unsupported')); assert.equal(R.canConfirm(A).ok, false);
  A.shape.override = 'rectangle_draft'; A = R.resolve(A); assert.ok(!A.conflicts.some(c => c.kind === 'shape_unsupported'));
});
test('wall mapping: what you see facing each wall → the app\'s offsets (front / left flip)', () => {
  assert.deepEqual(R.alongToOffset('back', 0.1, 0.3, 6000), { off:600, len:1200 });
  assert.deepEqual(R.alongToOffset('front', 0.1, 0.3, 6000), { off:4200, len:1200 });
  assert.deepEqual(R.alongToOffset('left', 0, 0.25, 4000), { off:3000, len:1000 });
  assert.deepEqual(R.wallPoint('right', 1000, 0, 600, 6000, 4000), { x:5700, z:1000 });
  assert.equal(R.wallRot('right'), -90); assert.equal(R.wallRot('left'), 90);
});
test('merge / split by the user; dismiss keeps the record but never builds it', () => {
  let A = R.fromObservations(AI([obs({ image:0 }), obs({ image:0, pos:{ a:0.6, b:0.8 } })]));
  const [a, b] = A.entities.map(e => e.id);
  A = R.mergeEntities(A, a, b); assert.equal(A.entities.length, 1); assert.equal(A.entities[0].evidence.length, 2);
  A = R.splitEntity(A, a, A.entities[0].evidence[1].obsId); assert.equal(A.entities.length, 2);
  A = R.dismissEntity(A, A.entities[1].id); const S = R.toScene(A, LIB); assert.equal(S.items.length, 1);
});
test('toScene: openings / obstacles / products / furniture from the library; anything else = an editable generic object, at the place it was seen', () => {
  let A = R.fromObservations(AI([obs({ image:0 }), obs({ image:0, cls:'opening', kind:'door', subtype:'single', pos:{ a:0.8, b:0.95 }, size_cm:{ w:{ min:88, max:92 }, d:null, h:{ min:205, max:210 } } }),
    obs({ image:0, cls:'obstacle', kind:'elec', pos:{ a:0.45, b:0.55 }, size_cm:{ w:{ min:60, max:60 }, d:{ min:20, max:20 }, h:{ min:80, max:80 } }, from_floor_cm:{ min:120, max:120 } }),
    obs({ image:2, wall:'right', cls:'unknown', kind:'fridge', label:'מקרר', pos:{ a:0.4, b:0.55 } }),
    obs({ image:2, wall:'none', cls:'furniture', kind:'desk.oak', label:'שולחן', floor_pos:{ x:0.5, z:0.6 }, pos:null }),
    obs({ image:2, wall:'right', cls:'product', kind:'king_heavy', label:'מדף כבד', pos:{ a:0.7, b:0.9 } })]));
  A = R.setRoomDim(A, 'W', 6000); A = R.setRoomDim(A, 'D', 4000);
  const S = R.toScene(A, LIB);
  assert.equal(S.room.openings.length, 1); assert.equal(S.room.openings[0].off, 4800);
  assert.equal(S.room.obstacles.filter(o => o.kind === 'elec').length, 1);
  assert.equal(S.room.obstacles.filter(o => o.kind === 'proxy').length, 2);            // the fridge AND the product that is not in the catalogue
  assert.equal(S.items.filter(i => i.type === 'tech').length, 1); assert.equal(S.items.filter(i => i.type === 'furn').length, 1);
  const p = S.room.obstacles.find(o => o.label === 'מקרר'); assert.equal(p.rot, -90); assert.ok(p.x > 5000);
  assert.ok(S.items.every(i => i.pe2 && i.pe2.status && i.pe2.status.position));
});
test('confirm: blocked while the room size is missing; the baseline is a frozen copy with its revision', () => {
  let A = R.fromObservations({ images:[], room:{ shape:'rectangular', width_cm:null, depth_cm:null, height_cm:null, walls:{} }, observations:[] });
  assert.equal(R.confirmBaseline(A).ok, false);
  A = R.setRoomDim(A, 'W', 5000); A = R.setRoomDim(A, 'D', 4000);
  const c = R.confirmBaseline(A); assert.ok(c.ok); assert.equal(c.baseline.baselineRevision, A.revision);
  A.entities.push({ id:'x' }); assert.equal(c.baseline.entities.length, 0);
});

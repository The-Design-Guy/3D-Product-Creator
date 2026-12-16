// Phase 2 – the server side: /api/room (PE2 only, admin only, sanitises the AI answer), /api/flags (server-authoritative switch)
import test from 'node:test';
import assert from 'node:assert/strict';
import room, { roomSchema, roomSystem } from '../../api/room.js';
import flags from '../../api/flags.js';
import { pe2Enabled } from '../../api/_flags.js';

const mockRes = () => { const r = { code:0, body:null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const req = (body, admin = true, method = 'POST') => ({ method, headers:admin ? { 'x-admin-key':'pw' } : {}, body });
process.env.ADMIN_PASSWORD = 'pw'; process.env.OPENAI_API_KEY = 'test';
const AI = { images:[{ index:0, facing:'back', walls_seen:['back'], usable:true, problem:'' }], room:{ shape:'rectangular', width_cm:{ min:600, max:500 }, depth_cm:null, height_cm:{ min:0, max:0 }, walls:{ back:'solid', right:'unseen', front:'unseen', left:'unseen' } },
  observations:[{ image:0, cls:'opening', kind:'door', subtype:'single', label:'דלת', wall:'back', pos:{ a:-0.2, b:1.4 }, floor_pos:null, faces:null, from_wall_cm:null, size_cm:{ w:{ min:90, max:80 }, d:null, h:null }, from_floor_cm:null, count:0, visible:'full', bbox:[0, 0, 2, 1], confidence:'high' },
    { image:7, cls:'unknown', kind:'ghost', subtype:null, label:'x', wall:'back', pos:null, floor_pos:null, faces:null, from_wall_cm:null, size_cm:{ w:null, d:null, h:null }, from_floor_cm:null, count:1, visible:'full', bbox:null, confidence:'low' }] };
const withAI = async (answer, fn) => { const f = globalThis.fetch; let sent = null; globalThis.fetch = async (u, o) => { sent = JSON.parse(o.body); return { ok:true, json:async () => ({ choices:[{ message:{ content:JSON.stringify(answer) } }] }) }; }; try { const r = await fn(); return { r, sent }; } finally { globalThis.fetch = f; } };

test('the server flag decides: PE2_ENABLED=0 forces off, =1 forces on, no Redis = off', async () => {
  process.env.PE2_ENABLED = '0'; assert.equal(await pe2Enabled(), false);
  process.env.PE2_ENABLED = '1'; assert.equal(await pe2Enabled(), true);
  delete process.env.PE2_ENABLED; assert.equal(await pe2Enabled(), false);      // no Redis configured in tests → off, never on
});
test('/api/flags: GET says who decided; POST needs the admin password and cannot override Vercel', async () => {
  process.env.PE2_ENABLED = '1'; let r = mockRes(); await flags(req(null, false, 'GET'), r); assert.equal(r.body.pe2, true); assert.equal(r.body.forced, 'on'); assert.equal(r.body.voice2, false);
  r = mockRes(); await flags(req({ pe2:false }, false), r); assert.equal(r.code, 401);
  r = mockRes(); await flags(req({ pe2:false }), r); assert.equal(r.code, 409);
});
test('/api/room: off → 409, no admin → 401, no photo → 400', async () => {
  process.env.PE2_ENABLED = '0'; let r = mockRes(); await room(req({ images:['data:image/jpeg;base64,AA'] }), r); assert.equal(r.code, 409);
  process.env.PE2_ENABLED = '1'; r = mockRes(); await room(req({ images:['data:image/jpeg;base64,AA'] }, false), r); assert.equal(r.code, 401);
  r = mockRes(); await room(req({ images:['ftp://x'] }), r); assert.equal(r.code, 400);
});
test('/api/room: sends the photos with their walls and the whole library; cleans the answer (positions 0..1, ranges ordered, bad image index dropped)', async () => {
  process.env.PE2_ENABLED = '1';
  const lib = { products:[{ t:'tech', he:'ארון טכני' }], openings:{ door:['single'], window:['std'] }, obstacles:[{ k:'elec', he:'ארון חשמל' }], furniture:[{ k:'desk.oak', he:'שולחן' }] };
  const { r, sent } = await withAI(AI, async () => { const r = mockRes(); await room(req({ images:['data:image/jpeg;base64,AA', 'https://x.test/a.jpg'], facings:['back', 'right'], library:lib, lang:'he' }), r); return r; });
  assert.equal(r.code, 200);
  assert.ok(sent.messages[0].content.includes('tech = ארון טכני') && sent.messages[0].content.includes('desk.oak') && sent.messages[0].content.includes('#1 right'));
  assert.equal(sent.messages[1].content.filter(c => c.type === 'image_url').length, 2);
  const o = r.body.observations; assert.equal(o.length, 1);                                   // image 7 does not exist
  assert.deepEqual(o[0].pos, { a:0, b:1 }); assert.deepEqual(o[0].size_cm.w, { min:80, max:90 }); assert.equal(o[0].count, 1); assert.deepEqual(o[0].bbox, [0, 0, 1, 1]);
  assert.deepEqual(r.body.room.width_cm, { min:500, max:600 }); assert.equal(r.body.room.height_cm, null);
});
test('the AI is told to be faithful: report only what is visible, sizes as ranges, unseen walls stay unseen, no forced matches', () => {
  const s = roomSystem({}, ['back'], 'he');
  for (const k of ['ONLY what is visible', 'never add', 'ESTIMATES', 'do NOT assume', 'never force a wrong match', 'same door seen in two photos']) assert.ok(s.includes(k), k);
});
test('the response schema is strict (every object closed, every property required)', () => {
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.type === 'object' && o.properties) { assert.equal(o.additionalProperties, false); assert.deepEqual([...o.required].sort(), Object.keys(o.properties).sort()); } Object.values(o).forEach(walk); };
  walk(roomSchema());
});

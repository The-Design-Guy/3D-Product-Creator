// VOICE ENGINE 2.0 – V1 server paths. MOCK-labelled: OpenAI is a mocked fetch; nothing leaves the machine. VOICE_V2_ENABLED forces the flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import scene from '../../api/scene.js';
import transcribe from '../../api/transcribe.js';
import flags from '../../api/flags.js';
import { voice2Enabled, pe2Enabled } from '../../api/_flags.js';

process.env.ADMIN_PASSWORD = 'pw'; process.env.OPENAI_API_KEY = 'test';
const mockRes = () => { const r = { code:0, body:null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const req = (body, extra = {}) => ({ method:'POST', headers:{ 'x-admin-key':'pw', ...(extra.headers || {}) }, body, query:extra.query || {} });
const withFetch = async (answer, fn) => { const f = globalThis.fetch, sent = []; globalThis.fetch = async (u, o) => { sent.push({ u, o }); return { ok:true, json:async () => answer }; }; try { await fn(sent); } finally { globalThis.fetch = f; } };
const opsAnswer = (ops) => ({ choices:[{ message:{ content:JSON.stringify({ understood:'ok', ops }) } }] });

test('[mock] VOICE2 is its own flag: on/off independent of PE2, and never turns PE2 on', async () => {
  process.env.VOICE_V2_ENABLED = '1'; process.env.PE2_ENABLED = '0';
  assert.equal(await voice2Enabled(), true); assert.equal(await pe2Enabled(), false);
  const r = mockRes(); await flags({ method:'GET', headers:{}, body:null }, r); assert.equal(r.body.voice2, true); assert.equal(r.body.voice2Forced, 'on'); assert.equal(r.body.pe2, false);
  const r2 = mockRes(); await flags(req({ voice2:false }), r2); assert.equal(r2.code, 409);                         // Vercel decides
  delete process.env.VOICE_V2_ENABLED; assert.equal(await voice2Enabled(), false);                                   // no Redis in tests → off
});
test('[mock] /api/scene v2: FORTIS in the schema with PE2 off; counts over the cap reported, not clamped', async () => {
  process.env.VOICE_V2_ENABLED = '1'; process.env.PE2_ENABLED = '0';
  await withFetch(opsAnswer([{ op:'add', type:'fortis', count:20, settings:null, target:null }]), async (sent) => {
    const r = mockRes(); await scene(req({ text:'תוסיף 20 פורטיס', v2:true, items:[] }), r);
    const body = JSON.parse(sent[0].o.body), schema = JSON.stringify(body.response_format.json_schema.schema);
    assert.ok(schema.includes('fortis')); assert.match(body.messages[1].content, /VOICE2 RULES/);
    assert.equal(r.body.ops[0].count, 20); assert.deepEqual(r.body.v2.overCap, [{ op:'add', type:'fortis', asked:20, max:12 }]);
  });
});
test('[mock] /api/scene without v2 (or flag off): byte-for-byte the legacy behaviour – clamp to 12, no FORTIS, no v2 field', async () => {
  process.env.VOICE_V2_ENABLED = '0'; process.env.PE2_ENABLED = '0';
  await withFetch(opsAnswer([{ op:'add', type:'unit', count:20, settings:null, target:null }]), async (sent) => {
    const r = mockRes(); await scene(req({ text:'x', v2:true, items:[] }), r);
    assert.equal(r.body.ops[0].count, 12); assert.equal(r.body.v2, undefined);
    assert.ok(!JSON.stringify(JSON.parse(sent[0].o.body).response_format).includes('"fortis"'));
  });
});
test('[mock] /api/scene v2: a large scene – 150 full, the next 600 in short form (targetable), only the rest counted', async () => {
  process.env.VOICE_V2_ENABLED = '1';
  const items = Array.from({ length:900 }, (_, i) => ({ id:i + 1, type:'unit', name:'u' + i, x_cm:i, z_cm:0 }));
  await withFetch(opsAnswer([{ op:'move', target:400, dx_cm:10, dz_cm:0 }]), async (sent) => {
    const r = mockRes(); await scene(req({ text:'move u399', v2:true, items }), r);
    const msg = JSON.parse(sent[0].o.body).messages[1].content;
    assert.equal(r.body.v2.short, 600); assert.equal(r.body.v2.omitted, 150);
    assert.match(msg, /short form/); assert.match(msg, /"id":400,"type":"unit","name":"u399"/); assert.match(msg, /150 more products exist/);
    assert.match(msg, /Never add a product the user did not name/);
  });
  await withFetch(opsAnswer([]), async () => { const r = mockRes(); await scene(req({ text:'x', v2:true, items:items.slice(0, 170) }), r); assert.equal(r.body.v2.short, 20); assert.equal(r.body.v2.omitted, 0); });
});
test('[mock] /api/transcribe v2: auto language (no forced language), registry prompt, raw + request id back; legacy unchanged', async () => {
  process.env.VOICE_V2_ENABLED = '1';
  await withFetch({ text:' Add four Rav Ta six ' }, async (sent) => {
    const r = mockRes(); await transcribe({ ...req(Buffer.alloc(1000), { headers:{ 'content-type':'audio/webm' }, query:{ v:'2', sid:'v1-1', ctx:'מחסן 7' } }) }, r);
    const fd = sent[0].o.body; assert.equal(fd.get('language'), null); assert.match(fd.get('prompt'), /FORTIS/); assert.match(fd.get('prompt'), /מחסן 7/);
    assert.equal(r.body.text, 'Add four Rav Ta six'); assert.equal(r.body.raw, ' Add four Rav Ta six '); assert.equal(r.body.requestId, 'v1-1'); assert.equal(r.body.language, 'auto');
    assert.equal(r.body.usage, null);                                                    // not sent by the mock → not invented
  });
  process.env.VOICE_V2_ENABLED = '0';
  await withFetch({ text:'שלום' }, async (sent) => {
    const r = mockRes(); await transcribe({ ...req(Buffer.alloc(1000), { headers:{ 'content-type':'audio/webm' }, query:{ v:'2', lang:'en' } }) }, r);
    assert.deepEqual(r.body, { text:'שלום' }); assert.equal(sent[0].o.body.get('language'), 'en');
  });
});

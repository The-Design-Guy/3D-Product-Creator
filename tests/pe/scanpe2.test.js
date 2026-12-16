// Phase 2.1 – the phone path: with PE2 on the phone only sends the photos (one analysis, on the computer); off → the old path
import test from 'node:test';
import assert from 'node:assert/strict';
import scan from '../../api/scan.js';

const DB = new Map();
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
let openai = 0;
globalThis.fetch = async (u, o) => {
  if (String(u).startsWith('https://redis.test')) { const [cmd, k, v] = JSON.parse(o.body);
    if (cmd === 'GET') return { json:async () => ({ result:DB.has(k) ? DB.get(k) : null }) };
    if (cmd === 'SET') { DB.set(k, v); return { json:async () => ({ result:'OK' }) }; } return { json:async () => ({ result:null }) }; }
  if (String(u).includes('openai')) openai++;
  return { ok:false, json:async () => ({}) };
};
const mockRes = () => { const r = { code:0, body:null }; r.status = (c) => { r.code = c; return r; }; r.json = (b) => { r.body = b; return r; }; r.setHeader = () => {}; return r; };
const seed = (id) => DB.set(`scan:${id}`, JSON.stringify({ status:'capturing', created:Date.now(), photos:['https://b/1.jpg', 'https://b/2.jpg', 'https://b/3.jpg', 'https://b/4.jpg', null, null, null, null], result:null, error:'' }));
const call = async (a, id) => { const r = mockRes(); await scan({ method:'POST', query:{ a, id }, headers:{}, body:{} }, r); return r; };

test('PE2 off: "finish" is refused (409) – the phone falls back to the usual analysis path', async () => {
  process.env.PE2_ENABLED = '0'; seed('s1aaaaaaaaaaaaaaaaaa'); const r = await call('finish', 's1aaaaaaaaaaaaaaaaaa');
  assert.equal(r.code, 409); assert.equal(JSON.parse(DB.get('scan:s1aaaaaaaaaaaaaaaaaa')).status, 'capturing');
});
test('PE2 on: "finish" hands the photos to the computer with no analysis on the phone (no OpenAI call)', async () => {
  process.env.PE2_ENABLED = '1'; seed('s2aaaaaaaaaaaaaaaaaa'); openai = 0; const r = await call('finish', 's2aaaaaaaaaaaaaaaaaa');
  assert.equal(r.code, 200); const s = JSON.parse(DB.get('scan:s2aaaaaaaaaaaaaaaaaa'));
  assert.equal(s.status, 'done'); assert.equal(s.pe2, true); assert.equal(s.result, null); assert.equal(openai, 0);
});
test('fewer than 4 photos: refused', async () => {
  process.env.PE2_ENABLED = '1'; DB.set('scan:s3aaaaaaaaaaaaaaaaaa', JSON.stringify({ status:'capturing', photos:['https://b/1.jpg', null, null, null, null, null, null, null] }));
  assert.equal((await call('finish', 's3aaaaaaaaaaaaaaaaaa')).code, 400);
});

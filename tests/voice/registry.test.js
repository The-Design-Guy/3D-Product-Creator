// VOICE ENGINE 2.0 – V1: the Product Voice Registry is GENERATED from code (Product DNA + the app's own library) and must cover it all.
// MOCK-FREE: these read index.html and lib/ only. No model, no audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { REGISTRY, coverage, matchFamilies, vocabulary, ambiguousAliases } from '../../lib/voice/registry.js';
import { OBJECT_LIBRARY } from '../../lib/voice/objects.gen.js';

const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const block = (start) => { const i = html.indexOf(start); let d = 0, j = html.indexOf('{', i); for (let k = j; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}' && --d === 0) return html.slice(j, k + 1); } return ''; };
const APP_TYPES = Object.keys(new Function('return ' + block('const TYPE_NAME = {'))());

test('every product type of the app is a registry family (FORTIS included, PE2 off)', () => {
  const c = coverage({ appTypes:APP_TYPES });
  assert.deepEqual(c.missingFamilies, []);
  assert.ok(REGISTRY.families.some(f => f.id === 'fortis'));
});
test('every library object (openings, obstacles, furniture) is in the registry', () => {
  assert.deepEqual(coverage({ appTypes:APP_TYPES }).missingObjects, []);
});
test('objects.gen.js is in sync with index.html (regenerate with: node tools/voice-objects.mjs)', () => {
  const before = fs.readFileSync(new URL('../../lib/voice/objects.gen.js', import.meta.url), 'utf8');
  execFileSync(process.execPath, ['tools/voice-objects.mjs'], { cwd:new URL('../..', import.meta.url).pathname, stdio:'pipe' });
  const after = fs.readFileSync(new URL('../../lib/voice/objects.gen.js', import.meta.url), 'utf8');
  assert.equal(after, before);
  assert.ok(OBJECT_LIBRARY.openings.length >= 8 && OBJECT_LIBRARY.obstacles.length >= 9 && OBJECT_LIBRARY.furniture.length >= 100);
});
test('every family has names in both languages, aliases with a source, and its settings', () => {
  const c = coverage({ appTypes:APP_TYPES });
  assert.deepEqual(c.noAliases, []); assert.deepEqual(c.badSettings, []);
  for (const f of REGISTRY.families) {
    assert.ok(f.names.he && f.names.en, f.id);
    for (const a of f.aliases) assert.ok(['code', 'brief', 'translit'].includes(a.source), `${f.id}: ${a.text}`);
  }
});
test('FORTIS is known to the voice registry but not to the legacy voice schema (reported, not hidden)', () => {
  const f = REGISTRY.families.find(x => x.id === 'fortis');
  assert.equal(f.legacyVoice, false);
  assert.ok(coverage({ appTypes:APP_TYPES }).noLegacyVoice.includes('fortis'));
});
test('aliases resolve in Hebrew, English and transliteration – with Hebrew prefixes', () => {
  const ids = (t) => matchFamilies(t).flatMap(m => m.ids);
  assert.ok(ids('תוסיף פורטיס').includes('fortis'));
  assert.ok(ids('add a FORTIS trolley').includes('fortis'));
  assert.ok(ids('ורב תא').includes('unit'));
  assert.ok(ids('add 3 SALUS carts').includes('salus'));
  assert.ok(ids('KING shelf').includes('king'));
});
test('an ambiguous alias is reported as ambiguous, never resolved silently', () => {
  const amb = ambiguousAliases();
  assert.ok(Array.isArray(amb));
  for (const a of amb) { assert.ok(a.k && a.ids.length > 1); }
  assert.ok(amb.some(a => a.k === "ארון"));
  const m = matchFamilies('ארון').find(x => x.ids.length > 1);
  if (m) assert.equal(m.ambiguous, true);
});
test('the transcription vocabulary is bounded and carries the scene names', () => {
  const v = vocabulary({ sceneNames:['מחסן ציוד 7'] });
  assert.ok(v.length <= 900); assert.ok(v.includes('FORTIS')); assert.ok(v.includes('מחסן ציוד 7'));
});

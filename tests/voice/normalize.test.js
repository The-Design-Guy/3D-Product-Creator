// VOICE ENGINE 2.0 – V1: the transcript reader. The raw transcript is kept; the normalized one NEVER rewrites a quantity, a size,
// a negation or a product identity. MOCK-labelled: the inputs are typed sentences, not audio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTranscript } from '../../lib/voice/normalize.js';

const P = (t) => readTranscript(t).products, M = (t) => readTranscript(t).measurements;
test('[mock] raw is kept verbatim; only canonical name spellings may change', () => {
  const r = readTranscript('תוסיף רבתא שש ופור טיס');
  assert.equal(r.raw, 'תוסיף רבתא שש ופור טיס');
  for (const c of r.changes) assert.ok(/רב תא|FORTIS/.test(c.to) && c.why === 'known product name spelling', JSON.stringify(c));
  assert.equal(r.products[0].model, 6);
});
test('[mock] quantity and model in Hebrew and English words', () => {
  assert.deepEqual(P('תוסיף ארבעה רב תא שש').map(p => [p.family, p.quantity, p.model]), [['unit', 4, 6]]);
  assert.deepEqual(P('Add four Rav Ta six units.').map(p => [p.family, p.quantity, p.model]), [['unit', 4, 6]]);
});
test('[mock] two products in one sentence keep their own counts', () => {
  const r = P('add 3 SALUS carts and two KING');
  assert.deepEqual(r.map(p => [p.family, p.quantity]), [['salus', 3], ['king', 2]]);
});
test('[mock] the next product does not reuse the previous model number as its quantity', () => {
  const r = P('תוסיף רבתא שש ופור טיס');
  assert.equal(r[0].model, 6); assert.equal(r[1].family, 'fortis'); assert.equal(r[1].quantity, null);
});
test('[mock] sizes: unit and dimension in both languages, Hebrew dimension BEFORE the number, English after', () => {
  const en = M('Add a KING shelf, 122 wide, 46 deep, 188 high.');
  assert.deepEqual(en.map(m => [m.dim, m.value]), [['width', 122], ['depth', 46], ['height', 188]]);
  assert.deepEqual(M('two meters high and 610 millimeters deep').map(m => [m.dim, m.mm]), [['height', 2000], ['depth', 610]]);
  assert.equal(M('move it 1.5 meters')[0].mm, 1500);
});
test('[mock] negation and self-repair are flagged (never executed as plain adds)', () => {
  assert.equal(readTranscript('אין לי צורך בעוד ארון').negation, true);
  assert.equal(readTranscript("don't add another cabinet").negation, true);
  assert.equal(readTranscript('תזיז 30 סנטימטר, לא, בעצם 20').repair, true);
});
test('[mock] language is detected from the words, not from the page', () => {
  assert.equal(readTranscript('Add four Rav Ta six units').language, 'en');
  assert.equal(readTranscript('תוסיף שלוש עגלות סלוס').language, 'he');
  assert.equal(readTranscript('תוסיף 3 SALUS carts').language, 'mixed');
});
test('[mock] KNOWN GAP (documented): a quantity with no product name is not attached to anything', () => {
  assert.equal(P('תוסיף 15 יחידות').length, 0);
});
test('[mock] punctuation after a model number does not hide it ("רב תא שש, …")', () => {
  assert.deepEqual(P('תוסיף רב תא שש, תפתח אותו, ותוסיף רב תא תשע').map(p => p.model), [6, 9]);
});

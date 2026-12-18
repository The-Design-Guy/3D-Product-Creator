// Speech to text for the voice commands: the browser records, this sends the audio to OpenAI's transcription model
// with the product words as a hint (the browser's own Hebrew recognition does not know "רב תא", "ארקלית"...).
//
//   POST /api/transcribe?lang=he|en   (admin)  raw audio body (webm / mp4 / ogg / wav) → { text }
import { isAdmin } from './_auth.js';
import { voice2Enabled } from './_flags.js';
//   VOICE ENGINE 2.0 (?v=2, its server flag on): the language is NOT taken from the page – lang=auto (default) lets the model detect
//   Hebrew / English / mixed speech, lang=he|en forces it; the hint is built from the live product registry + the scene's own names (ctx);
//   the answer carries the raw text, the request id, timings and the provider's usage when it sends one (nothing is invented).

export const config = { maxDuration: 60 };
const MODEL = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-transcribe';
const EXT = { 'audio/webm':'webm', 'audio/mp4':'mp4', 'audio/x-m4a':'m4a', 'audio/m4a':'m4a', 'audio/ogg':'ogg', 'audio/wav':'wav', 'audio/mpeg':'mp3', 'audio/aac':'mp4' };
const HINT_HE = 'שיחה על תכנון אחסון ב-HISTORGIC של MEDIKUP. מילים שיכולות להופיע: רב תא, רב-תא 2, 3, 4, 5, 6, 9, מגירות מתהפכות, ארקלית, ארקליות, '
  + 'מעמד, מעמד 4 דפנות, עגלה, עגלת רב תא, ארון, ארון תריס, ארון 2 דלתות, ארון מנעול, תא נע, מדפים, מדף בעומס בינוני, מתקן קיר, '
  + 'שולחן עבודה, עמדת מחשב, כיסא, עציץ, קיר אחורי, קיר שמאלי, קיר ימני, קיר קדמי, ויטרינה, דלת הזזה, מעבר, עמוד, צינור, קיר גבס, '
  + 'רצפה, אפוקסי, בטון חשוף, גומי כחול, פח מרוג, דק עץ, אריחים, קירות, פח גלי, איסכורית, בלוקים, לבנים, בטון יצוק, גובה תקרה, '
  + 'חלון נטוי, קיפ, קלרסטורי, טרנסום, חלון גבוה, דלת כפולה, דלת אלון, דלת זכוכית, משקוף, קשת, ארון חשמל, לוח חשמל, עמדת כיבוי אש, '
  + 'רדיאטור, תעלת מיזוג, צינור אופקי, צינור אנכי, קורת I, ברז, מדרגות, במה, חצי קיר, אנתרציט, אגוז, כסוף, תפתח, תסגור, '
  + 'רב תא שתיים, רב תא שלוש, רב תא ארבע, רב תא חמש, רב תא שש, רב תא תשע, ארקלית אחת, ארקלית שתיים, ארקלית שלוש, ארקלית ארבע, שתי ארקליות, שלוש ארקליות, '
  + 'אחסונית, ארגז ליקוט, תא נע סמארט, תא נע דלוקס, לה פורטצה, טונון, טופ, ארון משרדי, ארון טכני, ארון טכני עם מגירה, ארון טכני עם 3 מגירות, מדפים לעומס בינוני, מדפי רשת, '
  + 'לוקר, לוקר 6 תאים, לוקר כפול, מתלה קיר 60, 120, 200, מעמד חד צדדי, עגלה חד צדדית, על עמודים, על גלגלים, עגלת אקסקלוסיב, מחיצת אקסקלוסיב, שולחן טכני, מודול 60 על 40, מעמד ארבע דפנות, מעמד 180, מעמד 200, לה פורטצה עם ארקליות, '
  + 'עגלות רפואיות, עגלת החייאה, פס ספוטים, ספוטים, גוף תאורה, תאורה תעשייתית, פלורסנט, שלט יציאת חירום, אין לעשן, חובת קסדה, סכנת חשמל, זהירות מלגזות, שקע, מפסק, גלאי עשן, ספרינקלר, שולחן עבודה עם כלים, לוח כלים, עגלת כלים, עגלת שירות, סולם, מדחס, קומפרסור, עגלת משטחים, טרנספלט, משטח, קרטונים, מכולת פסולת, מעקה בטיחות, רמפה, זרוע רובוטית, מכונת CNC, ארון שרתים, מזגן תעשייתי, מזגן עומד, מזגן עילי, רשת אוורור, תעלת כבלים, מאוורר תקרה, תריס גלילה, דלת רמפה, מטבחון, פינת קפה, ארון כיור, מכונת אספרסו, מיקרוגל, מתקן מים, בר מים, שולחן ישיבות, חדר ישיבות, שולחן אוכל, מיטת בית חולים, מיטת בדיקה, כיסא גלגלים, עמדת אחיות, מקרר רפואי, וילון הפרדה, מתקן כפפות, עמדת חיטוי, מתקן חיטוי, אלכוג\'ל, שולחן אלון, שולחן לבן, שולחן סקנדינבי, שולחן תעשייתי, עם מגירות, כיסא מנהלים, כיסא רשת, כיסא בד אפור, מסך, מוניטור, מסך מעוקל, מסך רחב, שני מסכים, שולחן בר, כיסא בר, שרפרף, טלוויזיה, מלגזה, מקרר, מכונת חטיפים, מכונת שתייה, כוס קפה, ספל, דקל, מונסטרה, קקטוס, סנסווריה, שרך, סוקולנטים, צבעונים, שורה, טור, עמודה, קבוצה, מחיצה, אורך, רוחב, עומק, '
  + 'סנטימטר, מטר, מילימטר, תוסיף, תמחק, תזיז, תסובב, תקרב, תרחיק, צמוד, ליד, מול, באמצע, בפינה, מתחת ל, מעל.';
const HINT_EN = 'Storage planning in HISTORGIC by MEDIKUP: tilt-bin units, tilt bin unit two, three, four, five, six, nine, pick bin one, two, three, four, pick bins, stands, carts, cabinets, tambour cabinet, shelving, wall rack, desk, back wall, left wall, right wall, front wall, shop window, storefront, epoxy floor, exposed concrete, diamond plate, wood deck, corrugated metal, cinder block, brick, tilt window, clerestory, transom, double door, sliding door, archway, electrical cabinet, breaker panel, fire hose cabinet, radiator, HVAC duct, I-beam, faucet, steps, half wall, drywall, anthracite, walnut, pick bin, gondola, La Fortezza, Smart, Deluxe, office cabinet, technical cabinet, single drawer, three drawer, mid-weight shelf system, wire shelving, 6 door locker, 2 door locker, wall mount tilt bin unit, one sided stand, one sided cart, on legs, on wheels, exclusive cart, exclusive partition, technical table, four sided stand, Top tray, 60x40 module, medical carts, emergency cart, oak desk, white desk, Scandinavian desk, executive chair, mesh chair, monitor, curved monitor, dual monitors, bar table, bar stool, TV, forklift, track spotlights, UFO high bay light, fluorescent fixture, emergency exit sign, no smoking sign, hard hat sign, electrical hazard sign, smoke detector, sprinkler, workbench, pegboard, tool cart, utility cart, ladder, air compressor, pallet jack, pallet, cardboard boxes, dumpster, guardrail, ramp, robot arm, CNC machine, server rack, rooftop unit, tower air conditioner, split air conditioner, ventilation grille, cable tray, ceiling fan, rolling shutter, loading dock door, kitchenette, sink cabinet, espresso machine, microwave, water cooler, meeting table, conference table, dining table, hospital bed, exam couch, wheelchair, crash cart, nurses station, medical fridge, privacy curtain, glove dispenser, hand sanitizer, fridge, vending machine, coffee cup, mug, palm, monstera, cactus, snake plant, fern, succulents, tulips, row, column, group, partition, length, width, height, depth.';

async function rawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks);
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return res.status(405).json({ error:'method not allowed' });
    if (!isAdmin(req)) return res.status(401).json({ error:'נדרש מצב ניהול' });
    if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error:'OPENAI_API_KEY is not set' });
    const type = String(req.headers['content-type'] || '').split(';')[0].trim();
    if (!EXT[type]) return res.status(400).json({ error:'פורמט שמע לא נתמך: ' + type });
    const buf = await rawBody(req);
    if (buf.length < 800) return res.status(200).json({ text:'' });                 // nothing was said
    if (buf.length > 4_300_000) return res.status(413).json({ error:'ההקלטה ארוכה מדי' });
    const en = String(req.query?.lang || '') === 'en';
    const v2 = String(req.query?.v || '') === '2' && await voice2Enabled(), t0 = Date.now();
    const lang = v2 ? (['he', 'en'].includes(String(req.query?.lang)) ? String(req.query.lang) : 'auto') : (en ? 'en' : 'he');
    let prompt = en ? HINT_EN : HINT_HE;
    if (v2) { const { vocabulary } = await import('../lib/voice/registry.js');
      const ctx = String(req.query?.ctx || '').slice(0, 600).split('|').map(x => x.trim()).filter(Boolean);
      prompt = `HISTORGIC by MEDIKUP – storage planning; Hebrew, English or both in one sentence. Product names: ${vocabulary({ sceneNames:ctx })}. Numbers, sizes (ס"מ / cm / mm / מטר / inch) and counts exactly as said.`; }
    const f = new FormData();
    f.append('file', new Blob([buf], { type }), 'speech.' + EXT[type]);
    f.append('model', MODEL);
    if (lang !== 'auto') f.append('language', lang);
    f.append('prompt', prompt);
    f.append('response_format', 'json');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method:'POST', headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}` }, body:f });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(502).json({ error:j.error?.message || `OpenAI ${r.status}` });
    // the model keeps writing "ארכלית" (with כ) although the hint spells "ארקלית" – fixed here, every time (Royi 18.12)
    const text = String(j.text || '').trim().replace(/([אע])רכלי(ת|ות)/g, 'ארקלי$2');
    if (!v2) return res.status(200).json({ text });
    return res.status(200).json({ v:2, text, raw:j.text ?? '', requestId:String(req.query?.sid || '').slice(0, 40) || null, model:MODEL, language:lang,
      ms:Date.now() - t0, bytes:buf.length, usage:j.usage || null });          // usage only when the provider sends it
  } catch (e) {
    return res.status(500).json({ error:e.message || 'transcribe failed' });
  }
}

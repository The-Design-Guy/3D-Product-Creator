// PE2 Phase 2 – ROOM INTELLIGENCE: what each photo shows (per-image observations). Admin only, PE2 only (off → 409).
// POST { images:[data:image/… | https://…] (≤ 12), facings:['back'|'right'|'front'|'left'|'corner'|'closeup'|'unknown'],
//        library:{ products:[{t,he}], openings:{door:[…],window:[…]}, obstacles:[{k,he}], furniture:[{k,he}] }, note, lang }
//   → { images:[…], room:{…}, observations:[…] }
// The AI only REPORTS what it sees, per photo, with ranges – it does not merge photos, place things, or measure anything.
// Merging duplicates, scale from anchors and the user's measurements are done by lib/pe/room/actualRoom.js.
import { isAdmin } from './_auth.js';
import { pe2Enabled } from './_flags.js';
export const config = { maxDuration: 60 };
const VISION_MODEL = process.env.OPENAI_VISION_MODEL || 'gpt-4.1';
const nul = (t) => ({ anyOf:[t, { type:'null' }] });
const RANGE = nul({ type:'object', additionalProperties:false, required:['min', 'max'], properties:{ min:{ type:'number' }, max:{ type:'number' } } });
const WALL = { type:'string', enum:['back', 'right', 'front', 'left', 'none'] };
export function roomSchema() {
  return { type:'object', additionalProperties:false, required:['images', 'room', 'observations'], properties:{
    images:{ type:'array', items:{ type:'object', additionalProperties:false, required:['index', 'facing', 'walls_seen', 'usable', 'problem'], properties:{
      index:{ type:'integer' }, facing:{ type:'string', enum:['back', 'right', 'front', 'left', 'corner', 'closeup', 'unknown'] },
      walls_seen:{ type:'array', items:{ type:'string', enum:['back', 'right', 'front', 'left'] } }, usable:{ type:'boolean' }, problem:{ type:'string' } } } },
    room:{ type:'object', additionalProperties:false, required:['shape', 'width_cm', 'depth_cm', 'height_cm', 'walls'], properties:{
      shape:{ type:'string', enum:['rectangular', 'L', 'irregular', 'unknown'] },
      width_cm:RANGE, depth_cm:RANGE, height_cm:RANGE,
      walls:{ type:'object', additionalProperties:false, required:['back', 'right', 'front', 'left'], properties:Object.fromEntries(['back', 'right', 'front', 'left'].map(w => [w, { type:'string', enum:['solid', 'open', 'unseen'] }])) } } },
    observations:{ type:'array', items:{ type:'object', additionalProperties:false,
      required:['image', 'cls', 'kind', 'subtype', 'label', 'wall', 'pos', 'floor_pos', 'faces', 'from_wall_cm', 'size_cm', 'from_floor_cm', 'count', 'visible', 'bbox', 'confidence'],
      properties:{
        image:{ type:'integer', description:'0-based index of the photo this observation is from' },
        cls:{ type:'string', enum:['opening', 'product', 'furniture', 'obstacle', 'unknown'] },
        kind:{ type:'string', description:'opening: door / window · product: a catalogue type key · furniture: group.key from the list · obstacle: a key from the list · unknown: one or two English words (e.g. fridge, pallet_rack)' },
        subtype:nul({ type:'string' }), label:{ type:'string', description:'what it is, short, in the user\'s language' },
        wall:WALL, pos:nul({ type:'object', additionalProperties:false, required:['a', 'b'], properties:{ a:{ type:'number' }, b:{ type:'number' } }, description:'where it spans along its wall, 0..1, AS SEEN STANDING IN THE ROOM FACING THAT WALL (0 = that wall\'s left end, 1 = its right end)' }),
        floor_pos:nul({ type:'object', additionalProperties:false, required:['x', 'z'], properties:{ x:{ type:'number' }, z:{ type:'number' } }, description:'free-standing only: x 0..1 from the LEFT wall, z 0..1 from the BACK wall' }),
        faces:nul({ type:'string', enum:['back', 'right', 'front', 'left'] }),
        from_wall_cm:RANGE, size_cm:{ type:'object', additionalProperties:false, required:['w', 'd', 'h'], properties:{ w:RANGE, d:RANGE, h:RANGE } }, from_floor_cm:RANGE,
        count:{ type:'integer', description:'identical things side by side in one row, counted once as a group' }, visible:{ type:'string', enum:['full', 'partial'] },
        bbox:nul({ type:'array', items:{ type:'number' }, description:'[x0,y0,x1,y1] in this photo, 0..1 of its width / height' }),
        confidence:{ type:'string', enum:['low', 'medium', 'high'] } } } } } };
}
export function roomSystem(library, facings, lang) {
  const L = library || {};
  return `You READ AN EXISTING ROOM from photos. Report ONLY what is visible – never add, complete, improve or guess things that are not in a photo.
Photos: ${facings.map((f, i) => `#${i} ${f}`).join(', ')} (the user's own labels; "back" = the starting wall, then clockwise: right, front, left; corner = between two walls; closeup = a detail). Check each label against the photo and correct "facing" if it is clearly wrong.
For EVERY photo report every opening (door, doorway, window), every storage product, every piece of furniture, every obstacle (columns, pipes, radiators, electrical / fire cabinets, steps, gypsum walls, taps …) and every other object that takes floor or wall space. One observation per thing PER PHOTO: the same door seen in two photos is reported in both (the app merges them).
POSITION: give the wall it stands against, and where it spans along that wall as 0..1 SEEN STANDING IN THE ROOM FACING THAT WALL (0 = left end, 1 = right end), even when the photo shows it from a corner. Free-standing things: wall "none" + floor_pos. from_wall_cm: the gap to the wall (0 = touching).
SIZES are ESTIMATES: always a range (min..max) wide enough to be honest. Known sizes (doors ~80–100 × 200–220, tiles, sockets, our cabinets 195 cm) help but are not measurements. Unknown = null. Never one exact number pretending to be measured.
Room: shape (rectangular / L / irregular – say L or irregular whenever the floor is not a simple rectangle), width (the BACK wall) and depth ranges, height; each wall solid / open / unseen (unseen = not in any photo – do NOT assume).
Images that are too dark / blurred / repeated: usable false + a short problem in the user's language.
MATCHING (use these keys exactly; if nothing is close → cls "unknown" with a plain English kind – never force a wrong match):
products (storage MEDIKUP catalogue): ${(L.products || []).map(p => `${p.t} = ${p.he}`).join('; ')}
openings: doors ${(L.openings && L.openings.door || []).join(', ')} · windows ${(L.openings && L.openings.window || []).join(', ')} (put it in subtype)
obstacles: ${(L.obstacles || []).map(o => `${o.k} = ${o.he}`).join('; ')}
furniture (group.key): ${(L.furniture || []).map(o => `${o.k} = ${o.he}`).join('; ')}
Labels in ${lang === 'en' ? 'English' : 'Hebrew'}. Answer only with the JSON.`;
}
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error:'method not allowed' });
  if (!isAdmin(req)) return res.status(401).json({ error:'נדרש מצב ניהול' });
  if (!(await pe2Enabled())) return res.status(409).json({ error:'PE2 כבוי – זיהוי החלל החדש לא זמין' });
  if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error:'OPENAI_API_KEY is not set' });
  const images = (Array.isArray(req.body?.images) ? req.body.images : []).filter(u => typeof u === 'string' && /^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/.test(u)).slice(0, 12);
  if (!images.length) return res.status(400).json({ error:'העלו לפחות תמונה אחת של החלל' });
  const facings = images.map((_, i) => String((req.body.facings || [])[i] || 'unknown').slice(0, 10));
  const lang = req.body?.lang === 'en' ? 'en' : 'he', note = String(req.body?.note || '').slice(0, 1500);
  const content = [{ type:'text', text:`${images.length} photos of the room, in order.${note ? `\nThe user says: ${note}` : ''}` },
    ...images.flatMap((u, i) => [{ type:'text', text:`Photo #${i} (${facings[i]})` }, { type:'image_url', image_url:{ url:u, detail:'high' } }])];
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST', headers:{ 'content-type':'application/json', authorization:`Bearer ${process.env.OPENAI_API_KEY}` },
      body:JSON.stringify({ model:VISION_MODEL, temperature:0.1, messages:[{ role:'system', content:roomSystem(req.body?.library, facings, lang) }, { role:'user', content }],
        response_format:{ type:'json_schema', json_schema:{ name:'room_observations', strict:true, schema:roomSchema() } } }) });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error:'OpenAI: ' + ((j.error && j.error.message) || r.status) });
    const out = JSON.parse(j.choices[0].message.content);
    // server-side sanity: image indexes in range, positions clamped to 0..1, no negative sizes
    const cl = (v) => Math.max(0, Math.min(1, +v || 0)), rg = (x) => x && (x.min > 0 || x.max > 0) ? { min:Math.max(0, Math.min(x.min, x.max)), max:Math.max(x.min, x.max, 0) } : null;
    out.observations = (out.observations || []).filter(o => o.image >= 0 && o.image < images.length).map(o => ({ ...o,
      pos:o.pos ? { a:cl(o.pos.a), b:cl(o.pos.b) } : null, floor_pos:o.floor_pos ? { x:cl(o.floor_pos.x), z:cl(o.floor_pos.z) } : null,
      size_cm:{ w:rg(o.size_cm && o.size_cm.w), d:rg(o.size_cm && o.size_cm.d), h:rg(o.size_cm && o.size_cm.h) }, from_wall_cm:rg(o.from_wall_cm), from_floor_cm:rg(o.from_floor_cm),
      count:Math.max(1, Math.min(40, o.count | 0)), bbox:Array.isArray(o.bbox) && o.bbox.length === 4 ? o.bbox.map(cl) : null }));
    for (const k of ['width_cm', 'depth_cm', 'height_cm']) out.room[k] = rg(out.room[k]);
    return res.status(200).json({ ...out, model:VISION_MODEL, pe2:true });
  } catch (e) { return res.status(500).json({ error:e.message }); }
}

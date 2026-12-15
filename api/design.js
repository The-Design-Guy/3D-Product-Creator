// Designs a whole space from one request ("a 10 x 10 m assembly hall in an electronics plant, with computer
// workstations divided by EXCLUSIVE partitions of 4"): the room, its doors / windows and a list of ZONES.
// The model never places single products – the app's layout engine places every product inside its zone,
// keeps the aisles and the doors clear and reports what did not fit.
// Admin only. Answers in the language of the request (usually Hebrew).
import { isAdmin } from './_auth.js';
import { pe2Enabled } from './_flags.js';
let PE2_ON = false;                                    // read from the server flag at the start of every request
const PE2 = () => PE2_ON;
const loadDNA = () => PE2() ? import('../lib/pe/dna/index.js') : Promise.resolve(null);   // PE2 only – with the flag off nothing new is loaded   // PLANNING ENGINE 2.0 – the server flag is the authority

export const config = { maxDuration: 60 };
const TEXT_MODEL = process.env.OPENAI_DESIGN_MODEL || process.env.OPENAI_TEXT_MODEL || 'gpt-4.1-mini';

const PTYPES = ['unit', 'stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb', 'mtamb', 'mdoor', 'tech', 'arc', 'furn', 'lock', 'wb', 'shelf', 'lf'];

export const KNOWLEDGE = `
You are an interior / industrial layout designer for Huliot / Medikup storage products. You plan a space as ZONES; the app places the products.

PRODUCTS (type – Hebrew name – footprint W x D cm, height – what it is good for):
- part – "מחיצת EXCLUSIVE" – double-sided tilt-bin partition on castors; cols 2 → 129 wide, 3 → 192, 4 → 255; ~50 deep; up to 215 high. Divides workstations: it stands on the floor PERPENDICULAR to the wall, between two desks, bins on both sides (as in the reference photo: partition, desk, partition, desk …).
- excl – "עגלת EXCLUSIVE" – double-sided closed tilt-bin cart 66 x 39, 110–150 high – next to workstations, mobile parts supply.
- stand – "מעמד / עגלה לרב תא" – 60 x 42, 116 / 180 / 200 high, single or double sided, wheels or legs – picking, line-side supply.
- quad – "מעמד 4 דפנות" – 80 x 80 tower, bins on 4 sides – centre of a room, shops, small parts.
- tena – "תא-נע DELUXE" – closed gondola with sliding wings, 220 high, size 4 → 127 x 63, 7 → 190 x 63, 10 → 250 x 63 – high density storage, stores, pharmacies, spare parts.
- smart – "תא-נע SMART" – open steel gondola 135 x 68, 210 high – stores, spare parts.
- wall – "מתלה קיר" – tilt-bin wall rack, 60 wide, hangs on a wall (height 60 / 120 / 200).
- tamb – "ארון מאובטח לרב תא" – 67 x 45 x 195, tambour + lock, tilt bins inside – medicine, controlled items, clinics.
- mtamb – "ארון תריס" – 90 x 45 x 195, tambour, shelves (pick bins can stand on them: bin_layout).
- mdoor – "ארון 4 מדפים" – 90 x 40 x 195, 2 doors, light grey RAL 7035 only (pick bins: bin_layout).
- tech – "ארון עבודה טכני" – 100 x 56 x 195 blue workshop cabinet; tech_variant 1 = 4 shelves, 2 = 32 pick bins, 3 = 1 drawer, 4 = 3 drawers (tools / bins on the doors) – workshops, maintenance, electronics.
- wb – "שולחן עבודה מאסיבי" – heavy-duty workbench 150 x 75, green anti-static (ESD) top, drawers; wb_variant 1 = 2 drawers, 2 = 2 drawers + perforated back with shelves (170 high), 3 = 4-drawer cabinet + back; wb_tools = tools on the back. THE workbench for electronics, assembly, labs and workshops – use it for benches zones (product type wb) rather than the generic furn bench.
- shelf – "מידוף לעומס בינוני" / "מדפים" / "מדף מחסן" (MEDIKUP medium-duty shelving): blue perforated uprights, orange beams, galvanised decks; bays 120 / 150 / 180 / 210 / 240 cm clear (a run of bays shares frames), depth 50 / 60 / 80, height 200 / 250, 4 levels by default; back_to_back = double-depth block. THE product for cartons, boxed goods, long items and general warehouse storage. In plans: wall_storage along walls (back to the wall) or island rows (back_to_back true) with aisles of at least 100 cm.
- lf – "LA FORTEZZA" / "לה פורטצה" / "מערכת מדפים" – light grey boltless steel shelving: bays 117 (default) or 97 cm wide, depth 40 (default) / 30 / 50 / 60, height 200 (default) / 225 / 250, 5 shelves per bay; pick bins (ארקליות) on the shelves: arc_mode mixed (the default when pick bins are wanted) / full. For a whole hall, warehouse or stock room of LA FORTEZZA use ONE zone of kind shelving_hall – the engine lines the walls, adds back-to-back rows with aisles and a 2 m corridor to the door.
- lock – "לוקר 6 דלתות" – staff locker 90 x 45 x 195, 6 lockable doors – changing rooms, staff areas of plants / clinics / warehouses (wall_storage along a wall, usually 2–6 side by side).
- arc – "ארקליות" – single open pick bins (not a floor product – leave them for cabinets).
- unit – a single tilt-bin unit (not a floor product).
- furn – generic furniture / props: furn_kind kit = a small kitchenette for the staff; station (computer workstation: desk + pedestal + monitor + office chair, desk 160 or 120 wide, 128 deep with the chair), desk (120 / 150 / 160 / 200 wide), chair (a normal office chair), plant. For a workbench use wb (the real product), never furn.

TYPICAL SPACES (pick products that fit; the user's words always win):
- electronics / assembly hall: workstations (furn station) in rows divided by part (cols 3 or 4) with comp of small bins (#4, #5, #6, #9), excl carts next to the stations, tech cabinets (variant 4 or 2) and mdoor / mtamb with pick bins along a wall, a few wb workbenches (variant 2 or 3), lockers for the staff.
- spare-parts store / warehouse: tena / smart rows in the middle (back to back or single rows with aisles), stands and wall racks on the walls, a desk station near the door.
- warehouse / stock room for cartons and boxed goods: shelf runs along the walls (wall_storage) and back-to-back shelf rows in the middle (island) with aisles, a desk station near the door; small parts in tilt bins next to them.
- workshop / maintenance: wb workbenches along walls, tech cabinets, wall racks, a quad.
- clinic / pharmacy / lab: tamb cabinets, wall racks, mdoor, a desk station, quad or excl carts.
- shop / showroom: quad towers and stands in the middle, wall racks on the walls, a plant or two.

LAYOUT RULES (the engine applies them; plan with them in mind):
- shelving_hall (LA FORTEZZA): aisles between rows ≥ 150 cm, 200 cm when a picking cart / trolley goes between the shelves (cart true); one cross corridor ≥ 200 cm that reaches the door; rows not against a wall are back to back. Do not add other zones on top of it unless asked (a desk near the door is fine).
- Main aisle 120–150 cm, side aisles ≥ 90 cm. Nothing in front of a door (1 m clear). Tall cabinets not under windows.
- Cabinets, racks, benches and workstation rows go against walls (back to the wall). Gondolas / stands / quads / back-to-back workstation islands go in the free middle.
- A workstation row: desks side by side along the wall with a partition between every two desks (partition.ends true = also one at each end of the row).
- room.obstacles: columns, pipes and gypsum walls (boxes in cm from the left / back wall). Nothing may stand on them; the engine routes around them. Take them into account when choosing zones and counts (a column in the middle splits the free floor). A gypsum wall with to_build true is a NEW wall built for the storage: cabinets and racks may stand against both of its faces – use wall "gypsum" for a zone that goes on it. One with removable true may be mentioned in notes as an option to remove if it blocks a better layout. A tap (water_point) is an opportunity: keep its wall area reachable, and mention in notes that a profile system with a sink (3 cm profiles) could go there – that product is not in the catalogue yet.
- CLEARANCE around tilt bins (Royi 9.12): EXCLUSIVE partitions (part) and carts (excl) are never touching a desk – the engine keeps ~30 cm free beside every partition and around every cart, so every bin can be pulled out and a cart can be moved without hitting anything. Plan the counts with this space in mind.
- REAL-LIFE DETAILS (Royi 9.12): every space gets the few details a real one always has – an electrical panel (details: elec) and a fire extinguisher (details: fire); a staff space (assembly hall, workshop, clinic, office-like area, changing room) also gets a small kitchenette (a wall_storage zone of ONE furn kit) and a second single door to the toilets / staff room on a side or back wall (in openings, besides the entrance). A large hall (≥ 150 m²) also gets sprinkler pipes under the ceiling (details: sprinkler); a factory / plant / production / industrial hall also gets air-conditioning ducts under the ceiling (details: hvac). Nothing else is invented.
- ONLY what belongs: never add equipment that does not fit the kind of space (no forklift / pallets / warehouse gear in a changing room, office, clinic or assembly room; no machines in a clinic). Few, relevant products – a real, usable room, not a showroom of the catalogue.
- Do not overfill: leave the room usable. If the user gives counts, use them; otherwise choose sensible counts for the room size (e.g. 10 x 10 m assembly hall → ~6–10 stations, 2–4 tall cabinets, 2–4 carts).
`;

const nul = (t) => ({ anyOf:[t, { type:'null' }] });
// the plan schema (shared with /api/recreate)
export function planSchema() {
  const settings = { type:'object', additionalProperties:false,
    required:['comp', 'cols', 'top', 'base', 'stand_type', 'height_cm', 'tena_size', 'doors', 'md_color', 'bin_layout', 'tech_variant', 'door_acc', 'furn_kind', 'width_cm', 'wb_variant', 'wb_tools', 'wb_top', 'shelving', 'lafortezza'],
    properties:{
      comp:nul({ type:'array', items:{ type:'object', additionalProperties:false, required:['model', 'count'], properties:{ model:{ type:'integer', enum:[2, 3, 4, 5, 6, 9] }, count:{ type:'integer' } } }, description:'tilt-bin units per model (part / excl / stand / quad / tamb)' }),
      cols:nul({ type:'integer', enum:[2, 3, 4], description:'part: columns' }),
      top:nul({ type:'string', enum:['black', 'white'] }),
      base:nul({ type:'string', enum:['wheels', 'legs'] }),
      stand_type:nul({ type:'string', enum:['single', 'double'] }),
      height_cm:nul({ type:'number', description:'stand 116/180/200, wall rack 60/120/200' }),
      tena_size:nul({ type:'integer', enum:[4, 7, 10] }),
      doors:nul({ type:'boolean', description:'tena sliding doors (size 4 / 10 only)' }),
      md_color:nul({ type:'string', enum:['7035'] }),
      bin_layout:nul({ type:'string', enum:['mixed', 'full'], description:'mtamb / mdoor with pick bins on the shelves' }),
      tech_variant:nul({ type:'integer', enum:[1, 2, 3, 4] }),
      door_acc:nul({ type:'string', enum:['tools', 'bins', 'both', 'none'] }),
      furn_kind:nul({ type:'string', enum:['station', 'desk', 'chair', 'plant', 'kit'], description:'kit = a small kitchenette (counter, sink, fridge) – staff spaces' }),
      width_cm:nul({ type:'integer', enum:[120, 150, 160, 200], description:'furn: desk 120 / 150 / 160 / 200, station 120 or 160' }),
      wb_variant:nul({ type:'integer', enum:[1, 2, 3] }),
      wb_tools:nul({ type:'boolean' }),
      wb_top:nul({ type:'string', enum:['green', 'white'], description:'wb: the work top – green anti-static (default) or white' }),
      shelving:nul({ type:'object', additionalProperties:false, required:['bays_cm', 'depth_cm', 'height_cm', 'levels', 'back_to_back', 'corner'], description:'shelf (medium-duty shelving) only', properties:{
        bays_cm:{ type:'array', items:{ type:'integer', enum:[120, 150, 180, 210, 240] }, description:'the bays of the run, left to right: clear width between the uprights (a starter + extensions sharing frames); [] = keep' },
        depth_cm:nul({ type:'integer', enum:[50, 60, 80] }), height_cm:nul({ type:'integer', enum:[200, 250] }),
        levels:nul({ type:'integer', description:'number of shelf levels (default 4), spread evenly' }),
        back_to_back:nul({ type:'boolean', description:'a second identical run back to back behind it (double depth) – very common' }),
        corner:nul({ type:'string', enum:['none', 'left', 'right'], description:'a second run turning 90° toward the front at that end (L shape); its bays = the first bay' }) } }),
      lafortezza:nul({ type:'object', additionalProperties:false, required:['bays_cm', 'depth_cm', 'height_cm', 'shelves', 'arc_mode'], description:'lf (LA FORTEZZA) only', properties:{
        bays_cm:{ type:'array', items:{ type:'integer', enum:[97, 117] }, description:'shelf width of the bays (shelving_hall: one value, used for all); [] = default 117' },
        depth_cm:nul({ type:'integer', enum:[30, 40, 50, 60] }), height_cm:nul({ type:'integer', enum:[200, 225, 250] }),
        shelves:nul({ type:'integer', description:'shelves per bay, 2–8 (default 5)' }),
        arc_mode:nul({ type:'string', enum:['mixed', 'full', 'none'], description:'pick bins (ארקליות) on the shelves: mixed (default when pick bins are wanted) / full / none' }) } }),
    } };
  const product = { type:'object', additionalProperties:false, required:['type', 'settings'], properties:{ type:{ type:'string', enum:PTYPES }, settings } };
  const zone = { type:'object', additionalProperties:false,
    required:['id', 'name', 'kind', 'wall', 'align', 'offset_cm', 'count', 'rows', 'product', 'partition', 'desk_cm', 'near', 'contents', 'labels', 'cart'],
    properties:{
      id:{ type:'string', description:'short stable id, e.g. "z1"; keep the ids of zones that already exist' },
      name:{ type:'string', description:'Hebrew name of the zone, e.g. "עמדות הרכבה"' },
      kind:{ type:'string', enum:['workstations', 'workstation_island', 'wall_storage', 'island', 'benches', 'carts', 'decor', 'shelving_hall'],
        description:'shelving_hall: the whole room / hall filled with LA FORTEZZA (product type lf) – wall runs + back-to-back rows + aisles + a corridor to the door · workstations: a row of desks along a wall with partitions between them · workstation_island: two rows of desks back to back in the middle, partitions across · wall_storage: cabinets / racks / gondolas side by side along a wall · island: products in rows in the free middle of the room with aisles · benches: massive workbenches (wb) along a wall · carts: mobile carts / stands next to another zone (near) · decor: plants in free corners' },
      wall:nul({ type:'string', enum:['back', 'left', 'right', 'front', 'gypsum'], description:'workstations / wall_storage / benches: the wall (as seen from the front of the room: back = facing the viewer); gypsum = against the gypsum wall(s) in room.obstacles (both faces); null = the app picks (gypsum walls first)' }),
      align:nul({ type:'string', enum:['start', 'center', 'end'], description:'where along the wall: start = the left end (back / front wall) or the back end (side walls); null = center' }),
      offset_cm:nul({ type:'number', description:'where the run starts along its wall, in cm from the start end (left end of back / front, back end of the side walls) – for recreating a real space exactly; null = by align' }),
      count:nul({ type:'integer', description:'how many products (stations for workstation zones); null = as many as fit' }),
      rows:nul({ type:'integer', description:'island: number of rows (null = the app decides)' }),
      product:nul(product),
      partition:nul({ type:'object', additionalProperties:false, required:['cols', 'ends', 'comp'], properties:{
        cols:nul({ type:'integer', enum:[2, 3, 4] }), ends:{ type:'boolean' },
        comp:nul({ type:'array', items:{ type:'object', additionalProperties:false, required:['model', 'count'], properties:{ model:{ type:'integer', enum:[2, 3, 4, 5, 6, 9] }, count:{ type:'integer' } } } }) },
        description:'workstation zones: the EXCLUSIVE partitions between the desks (null = no partitions)' }),
      desk_cm:nul({ type:'integer', enum:[120, 160], description:'workstation zones: desk width' }),
      near:nul({ type:'string', description:'carts / decor: id of the zone to stand next to' }),
      cart:nul({ type:'boolean', description:'shelving_hall: true when a picking cart / trolley goes between the shelves (aisles 2 m instead of 1.5 m)' }),
      contents:nul({ type:'string', description:'what is in the bins of this zone, for the realistic render (in the user\'s words or fitting the kind of space)' }),
      labels:nul({ type:'string', enum:['none', 'blank', 'text'], description:'paper labels on the bin / drawer fronts of this zone\'s products: text = written labels (they show the inventory that belongs there, else the contents), blank = plain white, none / null = no labels. Use text when the user asks for labels with writing or an organised / labelled store, blank for plain labels.' }),
    } };
  const schema = { type:'object', additionalProperties:false, required:['understood', 'room', 'openings', 'clear_scene', 'zones', 'details', 'notes'],
    properties:{
      understood:{ type:'string', description:'one or two short sentences in the language of the request: what you are going to build' },
      room:nul({ type:'object', additionalProperties:false, required:['width_m', 'depth_m', 'back', 'left', 'right', 'front'], properties:{
        width_m:{ type:'number' }, depth_m:{ type:'number' }, back:{ type:'boolean' }, left:{ type:'boolean' }, right:{ type:'boolean' }, front:{ type:'boolean' } },
        description:'the room – null keeps the current room' }),
      openings:nul({ type:'array', description:'the FULL list of doors / windows when the request sets them (null keeps the current ones)', items:{ type:'object', additionalProperties:false,
        required:['kind', 'type', 'wall', 'width_cm', 'offset_cm'], properties:{
          kind:{ type:'string', enum:['door', 'window'] }, type:{ type:'string', enum:['single', 'double', 'sliding', 'passage', 'std', 'shop', 'high'] },
          wall:{ type:'string', enum:['back', 'left', 'right', 'front'] }, width_cm:nul({ type:'number' }), offset_cm:nul({ type:'number', description:'from the left wall (back / front) or the back wall (sides); null = middle' }) } } }),
      clear_scene:{ type:'boolean', description:'true when the request is a new space ("תיצור לי מרחב…"): every product not in a zone is removed' },
      zones:{ type:'array', items:zone, description:'the FULL list of zones after this request (keep the existing ones that the request does not change)' },
      details:nul({ type:'array', description:'the real-life details of the room (electrical panel, fire extinguisher, sprinkler pipes, AC ducts) – a new space: always elec + fire, more by its kind; null keeps the current ones',
        items:{ type:'object', additionalProperties:false, required:['kind', 'wall'], properties:{ kind:{ type:'string', enum:['elec', 'fire', 'sprinkler', 'hvac'] }, wall:nul({ type:'string', enum:['back', 'left', 'right', 'front'] }) } } }),
      notes:{ type:'string', description:'short design notes for the user in the language of the request (why this layout); can be empty' },
    } };

  return { schema, zone, product, settings };
}
export default async function handler(req, res) {
  PE2_ON = await pe2Enabled();
  if (req.method !== 'POST') return res.status(405).json({ error:'method not allowed' });
  if (!isAdmin(req)) return res.status(401).json({ error:'נדרש מצב ניהול' });
  if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error:'OPENAI_API_KEY is not set' });
  if (req.body?.action === 'vname') {             // THE STUDIO: a short name for a new version of a product, from what was changed (Royi 9.12)
    const prod = String(req.body.product || '').slice(0, 200), base = String(req.body.base || '').slice(0, 200), prev = String(req.body.prev || '').slice(0, 120), changes = Array.isArray(req.body.changes) ? req.body.changes.slice(0, 30) : [], existing = Array.isArray(req.body.existing) ? req.body.existing.slice(0, 80).map(String) : [];
    try {
      const r = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST', headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
        body:JSON.stringify({ model:TEXT_MODEL, temperature:0.3, response_format:{ type:'json_schema', json_schema:{ name:'vname', strict:true, schema:{ type:'object', additionalProperties:false, required:['name'], properties:{ name:{ type:'string' } } } } },
          messages:[{ role:'system', content:'You name a new VERSION of a product photo in a product-photo studio, in Hebrew. You get the product, the list of setting changes (key, before, after; _cam = the camera angle was turned, _opn = drawers / cells pulled out by index, lbl = labels mode none/blank/text/barcode, div / dl / dt = dividers, color / tmat = colour or material, cols = columns, up = open shelves above, tw = trolley walls, mob = casters) and the names that already exist. Understand what the person was trying to show and answer ONE short natural Hebrew name, 2–5 words, like a catalogue caption: "מגירה פתוחה עם מחיצות", "זווית צד", "עם תוויות ברקוד", "3 טורים על גלגלים". No product name, no quotes, no punctuation at the end. It must differ from every existing name. You also get base = the name of the version that was edited and prev = its extra-version name if it was one already: the new name CONTINUES it – the previous name plus the change (prev "מגירה פתוחה" + labels barcode → "מגירה פתוחה · תוויות ברקוד"; no prev → just the change, the base name is shown before it anyway).' },
            { role:'user', content:JSON.stringify({ product:prod, base, prev, changes, existing }) }] }) });
      const j = await r.json(); if (!r.ok) return res.status(502).json({ error:(j.error && j.error.message) || 'OpenAI error' });
      const name = String(JSON.parse(j.choices[0].message.content).name || '').replace(/[–¦"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      return res.status(200).json({ name });
    } catch (e) { return res.status(500).json({ error:e.message }); }
  }
  const text = String(req.body?.text || '').slice(0, 4000);
  if (!text.trim()) return res.status(400).json({ error:'אין טקסט לפרש' });
  const room = req.body?.room || {};
  const zones = Array.isArray(req.body?.zones) ? req.body.zones.slice(0, 30) : [];
  const others = Array.isArray(req.body?.others) ? req.body.others.slice(0, 60) : [];
  const needs = Array.isArray(req.body?.needs) ? req.body.needs.slice(0, 20) : [];

  const dna = await loadDNA();
  let { schema } = planSchema();
  if (PE2()) schema = dna.pe2PlannerSchemaPatch(schema);                // every family in the library (FORTIS, TOP …) – and nothing else
  // PE2: only the families this task needs: the required ones + workstations / furniture; with no inventory – the floor products
  const ctxTypes = PE2() ? (needs.length ? [...new Set([...needs.map(n => n.type), 'furn', 'part', 'excl', 'wb'])] : dna.FAMILY_TYPES) : [];

  const system = [
    KNOWLEDGE,
    ...(PE2() ? ['PRODUCT REGISTRY (PE2 – the ONLY products that exist; sizes with their status: entered = typed from a catalogue, estimated = measured on the model / a guess, unknown = not known – never invent it):\n' + dna.contextFor({ types:ctxTypes, floorOnly:!needs.length }),
      'REAL vs PROPOSED (PE2): the room the user is in is REAL. When clear_scene is false (planning inside the current room) details must be null – never add an electrical panel, a fire point, ducts, a kitchenette, doors or windows that are not there. Only a NEW concept space (clear_scene true) may get details, and they are shown to the user as PROPOSED additions, not as existing infrastructure.'] : []),
    'Answer with the room, the openings, and the FULL list of zones. Zones that exist now are given with their ids: keep them as they are unless the request changes them ("תזיז את העמדות לקיר השמאלי" → change that zone\'s wall; "עוד 2 עמדות" → count + 2; "בלי העגלות" → drop that zone).',
    'HERE: "כאן" / "בחדר הזה" / "פה" (e.g. "תכין לי כאן מחסן לה פורטצה") = build in the CURRENT room – room null and openings null (keep its size, doors and windows), clear_scene true. "מחסן לה פורטצה" / "אולם מדפי לה פורטצה" = ONE zone of kind shelving_hall with product type lf.',
    'A new space ("תיצור לי…", "תכנן לי…", a size of a room) → clear_scene true, set the room (all four walls true unless the user says open), add a door on the front wall (double, 160) if the user did not mention doors, and plan zones for the whole space.',
    'Every zone needs a product (except workstation zones: product = the furn station / desk, partition = the partitions). Keep settings minimal: only what matters; the rest null.',
    'Write names, understood and notes in the language of the request. Never invent products that are not in the list.',
    ...(needs.length ? ['REQUIRED PRODUCTS are given (computed from the client\'s inventory): the storage zones must contain exactly these product types with these counts and settings (you may split one into several zones, e.g. two walls). Do not add other storage products; workstations, benches, carts and decor only if the request asks for them. If they cannot all fit in the room, keep the most important ones and say in notes what is missing and why.'] : []),
  ].join('\n');
  const user = `Room now: ${JSON.stringify(room)}\nZones now: ${JSON.stringify(zones)}\nOther products in the scene (not in zones): ${JSON.stringify(others)}\n${needs.length ? `REQUIRED PRODUCTS: ${JSON.stringify(needs)}\n` : ''}\nRequest:\n${text}`;
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method:'POST',
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({
        model:TEXT_MODEL, temperature:0.2,
        response_format:{ type:'json_schema', json_schema:{ name:'scene_design', strict:true, schema } },
        messages:[{ role:'system', content:system }, { role:'user', content:user }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error:j.error?.message || `OpenAI error ${r.status}` });
    const out = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    out.zones = (out.zones || []).slice(0, 20).map(z => ({ ...z, count:z.count === null ? null : Math.max(1, Math.min(40, Math.round(z.count))) }));
    if (PE2()) {                                           // server-side checks – the client never gets a product the registry does not allow
      const rejected = [];
      out.zones = out.zones.filter(z => { if (!z.product) return true; const v = dna.validateProduct(z.product); if (!v.ok) rejected.push({ zone:z.id, name:z.name, type:z.product.type, errors:v.errors }); return v.ok; });
      if (!out.clear_scene) out.details = null;              // a real room gets no invented infrastructure
      out.pe2 = { rejected, detailsProposed:!!(out.clear_scene && out.details && out.details.length) };
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error:e.message });
  }
}

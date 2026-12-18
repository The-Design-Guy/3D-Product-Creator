import { TILTBIN_REF } from './_tiltbin_ref.js';
import { PICKBIN_REF } from './_pickbin_ref.js';
import { LOCKER2_REF } from './_locker2_ref.js';
import { TRAYPULL_REF, TRAYPULL_SIDE_REF, TRAYPULL_LABEL_REF, TRAYPULL_GOOD_REF } from './_traypull_ref.js';
// Realistic product photo from the current 3D view, via the OpenAI Images "edits" endpoint.
// Admin only (it spends API credit). The key never leaves the server.
import { isAdmin } from './_auth.js';

export const config = { maxDuration: 300 };

const MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.5-sunburst';
const QUALITY = process.env.OPENAI_IMAGE_QUALITY || 'high';
// model that checks the bin count of the result against the 3D view (any OpenAI model that reads images)
const CHECK_MODEL = process.env.OPENAI_CHECK_MODEL || 'gpt-4.1';
// second engine: Google Gemini image (Nano Banana) – used for shots it draws better (e.g. many steps). Key: GEMINI_API_KEY
const GEMINI_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-2.1';
const G_RATIOS = ['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const gRatio = (w, h) => G_RATIOS.reduce((b, r) => { const [a, c] = r.split(':').map(Number); return Math.abs(Math.log(a / c / (w / h))) < Math.abs(Math.log(b.split(':')[0] / b.split(':')[1] / (w / h))) ? r : b; }, '1:1');
// the first inline image found anywhere in the response (the REST layout differs between API versions)
function gFindImage(o, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 12) return null;
  const d = o.inlineData || o.inline_data;
  if (d && d.data && /^image\//.test(d.mimeType || d.mime_type || '')) return { data:d.data, mime:d.mimeType || d.mime_type };
  if (o.type === 'image' && typeof o.data === 'string' && o.data.length > 1000) return { data:o.data, mime:o.mime_type || o.mimeType || 'image/png' };
  for (const v of Array.isArray(o) ? o : Object.values(o)) { const f = gFindImage(v, depth + 1); if (f) return f; }
  return null;
}
async function geminiImage(text, images, w, h) {
  const parts = [{ text }, ...images.map(([mime, b64]) => ({ inline_data:{ mime_type:mime, data:b64 } }))];
  const big = Math.max(w || 0, h || 0);
  const body = { contents:[{ role:'user', parts }], generationConfig:{ responseModalities:['IMAGE'], imageConfig:{ aspectRatio:gRatio(w || 1, h || 1), imageSize:big > 2400 ? '4K' : '2K' } } };
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method:'POST', headers:{ 'x-goog-api-key':process.env.GEMINI_API_KEY, 'content-type':'application/json' }, body:JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Gemini: ' + (j.error?.message || `error ${r.status}`));
  const img = gFindImage(j);
  if (!img) throw new Error('Gemini לא החזיר תמונה' + (j.candidates?.[0]?.finishReason ? ' (' + j.candidates[0].finishReason + ')' : ''));
  return `data:${img.mime};base64,${img.data}`;
}

// numbered list of the extra images after the first one: "image 2 = bin contents reference …"
const refLines = (labels, offset = 2) => labels.map((l, i) => `image ${i + offset} = ${l}`).join(', ');
const REF_TEXT = {
  contents:'a reference photo of the ITEMS that go inside the bins (copy the items, not the storage)',
  room:'a reference photo of the ROOM / SPACE for the background (copy the space, not any storage in it)',
  client:'a client reference file',
  looks:'a FINISHES SHEET of this room: labelled tiles showing the real floor, the wall finishes, the exact style of each door, window and fixed element (cabinets, pipes, columns, radiators, taps, steps) and a real photo of every piece of furniture, equipment, machine, light, sign and plant in the scene (each with its own name, e.g. "CHAIR SHELL"). The 3D view only shows these as simple blocks: make each one in the photo look exactly like its tile – its real shape, proportions, materials, colours and details (material, colour, panels, frames, handles), at the size and place it has in the first image; never add an element that is not in the first image',
  model:'the 3D MODEL of this very shot with the drawer(s) / cell(s) pulled out – copy ONLY the opened part from it (where it is, how far it is out, its inside and dividers); the rest of the product stays exactly as in the first image',
  tech:'a TECHNICAL DRAWING of this same product: front and side orthographic views, flat colour-coded parts (orange = aluminium profiles, blue = tilt-bin units, tan = base board) with dimensions in mm. Use it ONLY to understand the construction, the proportions and the true thickness and depth of every part – for example the aluminium profiles are only 30 mm thick and the depth comes from the tilt-bin units. NEVER copy its flat colours, lines, arrows, labels, numbers or text into the result',
};

const HOLES = 'BACK WALL: the back wall of every tilt-bin housing is SOLID, smooth grey plastic – no keyhole hanging slots, no holes, no openings, no screws, no rivets, no metal studs or circles anywhere on it. Keep the side walls as in the model.';
// stage 1 (or the single-stage render): photorealistic photo from the 3D view
const ROOM_RULES = [
  'GEOMETRY LOCK: the first image is the exact geometry of the shot. Floor appears ONLY where it is floor in the first image (none if the frame shows no floor); walls only where they are; a door, window, opening or fixed element ONLY where it is in the first image, at exactly its size and place in the frame – never one added, moved, enlarged or removed. Follow the "WHAT THE FRAME REALLY SHOWS" line of the description.',
  'THE ROOM (when the first image shows one) is exactly the room built there: the same walls – only those, in the same places –, the same floor, the same ceiling height; doors, windows and other openings ONLY where the first image and the description put them, none added and none removed – also when the brief names a kind of place (e.g. "מרפאה" / a clinic): the brief only sets the finishes, colours, decor and loose furniture of THIS room, never its structure.',
  'TRUE SCALE: every product keeps its real size (the description gives it in cm) against the room (its height in the description), a standard door (about 210 cm high, 80–90 cm wide) and furniture; people, if the brief asks for them, are 160–190 cm tall, stand on the floor at believable distances and are never larger or smaller than the products allow. Never enlarge or shrink a product to fill the frame. PEOPLE NEVER CHANGE THE SCALE: a person is drawn at true size next to the products and, in a close-up, is simply CROPPED by the frame edge (half a body is right) – never shrink or enlarge the products, the room or the camera distance so that a whole person fits in; follow the FRAME SCALE line of the description.',
  'STAND-INS: a smooth plain grey mannequin (a featureless figure) in the first image is a stand-in for a REAL PERSON that the description names: draw that real person at EXACTLY the mannequin\'s height, place and facing in the frame (the same feet on the same floor spot, the head at the same height) – never taller, shorter or moved, and never resize a product around them; the mannequin itself never appears in the photo.',
].join('\n');
// pick bins (ארקליות) are coloured, never clear – the clear tilt bins in the same prompt must not turn them into clear bins
const PICK_RULE = 'PICK BINS (ארקליות – open-front bins standing on shelves or hanging on panels) are solid, fully opaque, glossy injection-moulded polypropylene in a strong saturated royal blue (like a blue LEGO brick), the same blue as the pick bins in the first image, unless the description says grey. Every pick bin is the same solid blue all over – front, sides and back – and hides what is behind it.';
// the material line only names what is in the picture: tilt-bin wording never reaches a scene of pick bins only
const materials = (d) => 'Make the materials real: ' + [
  'matte powder-coated light grey RAL 7035 steel and grey plastic housings',
  /tilt-bin|tilt bin/i.test(d) ? 'crystal-clear polystyrene tilt-bin drawers with real refraction, subtle reflections and slightly brighter edges where the plastic is thick' : '',
  /pick bin|ארקלי/i.test(d) ? 'solid opaque royal-blue polypropylene pick bins with a soft glossy sheen' : '',
  'brushed metal where there is metal'].filter(Boolean).join(', ') + '.';
// chairs: the image model tends to tip the backrest forward over the seat
const CHAIR = 'CHAIRS: every chair backrest rises from the BACK edge of the seat and leans slightly BACKWARDS, away from the seat (a normal relaxed recline); it never leans forward over the seat. Armrests sit at elbow height, about 20 cm above the seat, lower than the top of the backrest.';
// one single tray / basket is the subject: from the tray list (scene, PHOTOSHOOT, studio) or, without one, from the product text
const oneTray = (structure, description) => /ONE single ISO tray/.test(String(structure)) || (!/ISO TRAYS/.test(String(structure)) && /^\s*One single ISO/i.test(String(description)));
const pickRule = (d) => /pick bin|ארקלי/i.test(d) ? PICK_RULE : '';
// PHOTOGRAPHIC STYLE (experimental): a layer added to the prompt – never a replacement. catalog = nothing added (the current result).
// It changes only the character of the photograph: never the camera, composition, lens, geometry, contents or the products.
const REALISM = {
  professional: 'a professional architectural / industrial photograph of a real installation – natural, balanced but NOT uniform light, believable materials',
  onsite: 'a natural on-site documentary photograph taken with the available light – moderate exposure and micro-contrast, the honest look of a real place, no advertising polish',
};
function realismLayer(style, transparent) {
  if (!REALISM[style]) return '';
  return [
    `PHOTOGRAPHIC STYLE: ${REALISM[style]}. Render the supplied scene as an authentic photograph of the exact existing installation. Preserve the camera framing, perspective, product geometry, dimensions, quantities, bin counts, arrangement, door positions, contents and all architectural elements.`,
    transparent ? 'Light the product as if it stood in a real room: one consistent directional key light with a gradual falloff from light to shade across each surface.'
      : 'Use plausible directional lighting consistent with the windows and the light fixtures already in the scene (never invent a new light source): a gradual falloff from light to shade, deeper shade in corners and under shelves, realistic soft contact shadows where things meet the floor and each other.',
    'Materials: a subtle real microtexture – the fine orange-peel of powder-coated steel, the grain of brushed aluminium, clear plastic with plausible reflections and refraction' + (transparent ? '' : ', walls and floor with their natural fine roughness') + '. Keep every product colour and RAL exactly; no rust, dirt, scratches or wear on the products.',
    'Optics: natural photographic exposure, natural white balance, restrained contrast, realistic optical sharpness (depth of field only as the camera allows). Avoid synthetic CGI gloss, excessive HDR, halos, bloom, vignetting, aggressive sharpening, cinematic grading and exaggerated depth of field.',
    'Do not add, remove, relocate, resize or redesign any object – no furniture, openings, people or equipment that are not already there. Photographic realism must never override product fidelity.',
  ].join('\n');
}
function prompt(description, background, lighting, brief, labels, structure, productRef, stage, shadow, pickRef, lockRef, style = '', trayRef = false, traySide = false, trayLbl = false, pullMaster = false, pullClose = false, pullOther = false, pullCart = false) {
  const n = 1 + labels.length + (trayRef ? 2 : 0) + (traySide ? 1 : 0) + (pullClose ? 1 : 0) + (pullMaster ? 1 : 0) + (productRef ? 1 : 0) + (pickRef ? 1 : 0) + (lockRef ? 1 : 0);
  return [
    `You receive ${n} image${n > 1 ? 's' : ''}. The FIRST image is the 3D viewport render of the product: turn it into a photorealistic photograph of the exact same object.`,
    labels.length ? `Reference images: ${refLines(labels)}. Use each one ONLY for what it is labelled; never copy a product, shelf or storage unit from a reference image.` : '',
    trayRef ? `IMAGE ${2 + labels.length} is a photo of a REAL ISO tray with its REAL aluminium pull. Every ISO tray in the result that has a pull carries EXACTLY this pull, IDENTICAL on every tray and in every picture: a slim satin-anodised aluminium extrusion along the tray's whole front edge: on top a narrow FLAT cap lying over the tray's front rim (the rim slides into a slot under that cap), from the cap's outer edge a THIN aluminium wall drops down in front of the tray front, its front a shallow CONCAVE channel between a small rounded bead at the top edge and a small round HOOK curled back up toward the tray; seen from the front it reads as a flat top band, a wide smooth face and a thin rounded bead along the bottom edge; the profile ends cut square, flush with the tray's sides; it is only about 24 mm tall and stands only about 7 mm in front of the tray; The tray's horizontal top rim is pushed all the way INTO the slot at the back of the pull: the cap lies on the rim, the pull's lower back jaw is UNDER the rim, hidden by the rim and the tray wall – it is never seen, the slot is never empty, and there is no gap between the pull and the tray's front. Not a round bar, not a tube, not a chunky moulded handle, not a plastic edge, never thicker or taller than this. COLOURED LABELS: when a tray has a coloured label, the pull is STILL this bare satin ALUMINIUM extrusion – the colour is ONLY a thin flat label card slid in from the side into the shallow channel on the pull's front face, between the aluminium top cap and the aluminium bottom hook, which stay visible as metal above and below it. NEVER a coloured plastic handle, never a plastic profile, never a moulded handle in the label's colour. The pull's ends are OPEN: no end caps, nothing closing its sides – the cut aluminium cross-section shows at both ends. Use this image ONLY for the pull and how it sits on the tray rim – never copy its tray size, its colour of plastic, its dividers or its background.` : '',
    trayRef ? 'ISO TRAYS (brief): produce a photorealistic studio product photograph of the exact supplied 3D product. Preserve the camera pose, silhouette, dimensions, material boundaries and all product features. The aluminium drawer pull is the exact continuous extrusion shown in the original product reference. Preserve the exposed open end and every visible contour. Do not close, fill, cap, round, replace or redesign the extrusion. Do not invent additional components. Improve photographic lighting and material appearance only. If a colour label is present, preserve its position and colour. No separate clip tags.' : '',
    traySide && trayLbl ? `IMAGE ${3 + labels.length} shows the SAME aluminium pull from its OPEN cut end, with the place of the coloured label painted in (the red here only MARKS where a label card sits – its real colour is the one the description gives each tray): a thin flat card slid into the shallow channel of the pull's front face, held by the aluminium top cap above and the aluminium hook below – the pull itself stays metal. Read the cross-section from it too: the flat cap with the slot under it that takes the tray rim, the thin wall with its shallow concave front channel, the small hook curled up at the bottom. Only the pull and its label from this photo, nothing else.` : '',
    trayRef ? `IMAGE ${4 + labels.length} is an APPROVED close-up of a finished photo – THE target for the pull: copy exactly how it looks and how it holds the tray. The tray's flat top rim slides straight INTO the slot at the back of the pull, under its top cap (the slot is filled by the rim, no gap); the pull hangs in front of the tray wall; its front is a shallow concave channel between a small rounded bead at the top and a small round hook at the bottom; its open cut end shows exactly this profile; any label card lies flat in that channel (the green here is only this sample's label colour – use the colour the description gives, or no card at all). Copy only the pull and the way it sits on the rim, nothing else.` : '',
    pullClose ? `IMAGE ${5 + labels.length} is a close-up of the pull's open end rendered from the product's OWN 3D model (the composition and the exact profile of this product's pull): read the profile from it – the photos above govern how the aluminium looks, this close-up and the first image govern its shape and where it sits. It is a render, not a photo: never copy its flat CG look.` : '',
    pullMaster && pullOther ? `IMAGE ${5 + labels.length + (pullClose ? 1 : 0)} is an APPROVED catalogue photo of a single ISO tray (from another camera angle): EVERY tray pull in the result is this same aluminium extrusion – copy its exact shape, thickness, shallow concave front, top cap and bottom hook, the way the tray rim sits in its slot and its open cut end, seen from THIS picture's own angle and at its own size. Copy only the pull, never that tray or its angle.` : '',
    pullMaster && pullCart ? `IMAGE ${5 + labels.length + (pullClose ? 1 : 0)} is an APPROVED catalogue photo of this SAME kind of product (a cart / rack of ISO trays) taken from this SAME camera angle. EVERY tray pull in the result must be IDENTICAL to the pulls in that photo, as if the same pieces of aluminium: the same thickness, the same shallow concave front, the same top cap and bottom hook, the same size relative to each tray, the same height above the rim, the same way they sit on the rims, the same satin finish and the same look of their open cut ends – drawn the same way on every tray. Copy only the pulls from it – never its size, number of bays or trays, its trays, their colours or its labels.` : '',
    pullMaster && !pullOther && !pullCart ? `IMAGE ${5 + labels.length + (pullClose ? 1 : 0)} is an APPROVED catalogue photo of a single ISO tray taken from this SAME camera angle. The pull in the result must be IDENTICAL to the pull in that photo, as if the same piece of aluminium: the same thickness, the same shallow concave front, the same top cap and bottom hook, the same size relative to the tray, the same height above the rim, the same way it sits on the rim, the same look of its open cut end – drawn the same way in every photo. Only the tray itself (its height, plastic colour, dividers, contents) and the label colour may differ from that photo; never copy its tray, only its pull.` : '',
    traySide && !trayLbl ? `IMAGE ${3 + labels.length} shows the SAME pull from its cut end, close up: read its cross-section from it – the flat cap with the slot under it that takes the tray rim, the thin wall with its shallow concave front channel, the small hook curled up at the bottom. Its proportions matter in this close view: the pull is only about 24 mm tall (about a quarter of a 10 cm tray's front) and stands only about 7 mm in front of the rim, with crisp edges and a soft satin sheen. Again: only the pull, nothing else from this photo. Where a pull is close to the camera and large in the picture (an open drawer, a tray in front), show it in full detail: its square-cut end must show exactly this cross-section – the clip over the rim, the thin wall with its shallow concave front, the small lip curling up at the bottom – NEVER a round tube, a cylinder or a solid rounded bar.` : '',
    pickRef ? `The ${productRef ? 'SECOND-TO-LAST' : 'LAST'} image is a photo of real MEDIKUP pick bins (ארקליות) on shelving: every pick bin in the result has exactly this solid, opaque royal-blue plastic, this colour and this sheen – never clear, never grey. Use it ONLY for the pick bins; never copy the shelving, their number or their layout from it.` : '',
    productRef ? `The LAST image is an official catalogue photo of ONE real tilt-bin unit (a 5-bin unit). Use it ONLY as the construction and material reference for every tilt-bin unit in the result: the light grey housing with flat, solid side walls that run the full depth of the unit, its rounded edges, the clear angled bin fronts with their label window, and exactly how each clear bin sits INSIDE the housing between the side walls – a bin never sticks out past the side walls and its clear sides are hidden by the housing, only the clear front shows. Do NOT copy its number of bins, its size, angle or position: the units, their sizes and the number of bins come ONLY from the FIRST image.` : '',
    lockRef ? 'The LAST image is a photo of the real MEDIKUP 2-door single-column locker. Use it ONLY for its materials, colours and door details: the light grey powder-coated steel body, the medium-blue doors, the cream recessed handle, the small key lock, the pressed label holder and the horizontal louvres. Its size, its proportions (309 mm wide, 450 mm deep, 1950 mm high) and the number of doors come from the FIRST image and the description – exactly two doors one above the other, never more columns or doors. Never copy any text, logo or drawing from it.' : '',
    `Product: ${description}`,
    oneTray(structure, description) ? 'ONE SINGLE TRAY OR BASKET – it is the whole subject, so it must be FAITHFUL TO THE 3D VIEW in every detail: its exact outline and taper, its height and proportions, the rim and flange, the ribs and the stiffening grooves on its walls, a basket\'s slots exactly where and as many as the 3D view shows them, the dividers if any, and – when the 3D view shows one – the aluminium pull exactly as in the reference photos (no pull where the 3D view has none). Nothing is simplified, added, reshaped or idealised; photographic realism never overrides this.' : '',
    /ISO TRAYS/.test(String(structure)) ? 'TRAY SHAPE – follow the FIRST image exactly: every ISO tray, open or closed, has the shape the 3D view gives it. Its walls taper: seen from the side a tray is a TRAPEZOID – the bottom is a little shorter than the top rim – and the front and back walls lean the same way; an open drawer shows that taper clearly. Never square the tray off into a box, never stretch, enlarge or skew it: its width, depth, height and taper match the closed trays in its column.' : '',
    /tilt-bin/i.test(description) ? HOLES : '',
    /chair/i.test(description) ? CHAIR : '',
    'Keep EVERYTHING about the object identical: geometry, proportions, number of bins and units, their order, the camera angle, framing and perspective.',
    'CAMERA LOCKED: the photograph is taken from EXACTLY the camera of the first image – the same position, height, angle, tilt, lens (field of view) and framing. Do not move, raise, lower, rotate, zoom, straighten, re-centre or re-crop the view, and do not "correct" the perspective: every product, wall, door and floor line stays where it is in the frame. Only the background around the edges may be filled in.',
    'Do not add, remove, move or redesign any part of the product. Do not add text or logos (only the label texts the description gives).',
    ROOM_RULES,
    brief
      ? 'Client brief (may be in Hebrew). Apply it ONLY to what each section names – the bin contents, the background and surroundings, props around the product – never to the product\'s shape, size, colours or construction:\n<<' + brief + '>>'
      : 'Do not add extra objects.',
    stage === 'base' ? 'All bins stay EMPTY in this image: nothing inside any bin.' : '',
    brief && background === 'transparent' ? 'The background must stay fully transparent: ignore any background request, apply only what concerns the bin contents.' : '',
    realismLayer(style, background === 'transparent'),                 // the photographic style layer (experimental) – before the locks, so they win
    // the structure lock comes AFTER the brief on purpose: the last instructions weigh the most
    brief && stage !== 'base' ? OPAQUE : '',
    'STRUCTURE LOCK – this overrides everything above, including the client brief:',
    pickRule(description),
    structure ? `Exact layout from the CAD data:\n${structure}\nGo through this layout column by column and row by row: every row of the result must have exactly the number of bins listed (a 6-bin unit is a row of exactly 6 bins, never 5 or 7).` : '',
    'Before drawing, count in the FIRST image every unit, every column, every row and every single bin (drawer), from left to right and from top to bottom. The result must have EXACTLY the same number of units, columns, rows and bins, in the same arrangement and sizes. Never add, remove, merge, split, enlarge or shrink bins, rows, columns, shelves or units.',
    'PROFILES AND HARDWARE: every aluminium or steel profile, rail, band, upright and frame keeps exactly the cross-section, width, thickness, slots, rounded corners, colour and finish it has in the FIRST image, and the joints stay exactly as drawn. Do not add screws, bolts, rivets, brackets, connectors, wall plugs, end caps, holes, labels or any fitting that is not in the first image.',
    brief && stage !== 'base' ? 'Anything the brief puts "in the bins" goes INSIDE the bins that already exist (behind the clear front of a tilt bin; in the open front of a pick bin, which stays opaque and coloured); it never creates new bins or changes how many there are. If something cannot be done without changing the count, leave it out.' : '',
    materials(description),
    // pick bins (ארקליות) are coloured, never clear – the clear tilt bins (and their catalogue photo) must not turn them into clear bins
    pickRule(description),
    background === 'transparent'
      ? (shadow ? 'Isolated product on a fully transparent background with a soft, natural, semi-transparent contact shadow on the ground directly under and just around it, cast from the light described (the shadow stays; no floor, no background – everything else fully transparent).'
        : 'Isolated product with a fully transparent background, no floor and no shadow outside the object.')
      : /BACKGROUND/.test(brief) ? 'Build the background and surroundings as the brief describes, around the product exactly where it stands, with natural contact shadows.'
      : 'Seamless light grey-white studio background with a soft natural contact shadow under the product.',
    `Lighting: ${lighting || (REALISM[style] ? 'natural directional light consistent with the scene, not uniform.' : 'soft, even professional catalogue lighting.')}`,
  ].filter(Boolean).join('\n');
}

// closed opaque storage hides its contents (Royi 13.12: closed grey trays came out see-through with items in them)
const OPAQUE = 'OPAQUE PARTS STAY OPAQUE – this overrides the brief: a closed tray, drawer or door, a solid grey / coloured plastic tray front or bin wall, a steel wall shows NOTHING of what is inside it. Never make it transparent, translucent, frosted, see-through or cut away, never lighten or tint it to suggest contents, and never draw items on, in or through its front. In a closed opaque tray or drawer the items are simply HIDDEN – the front looks exactly as in the FIRST image (same solid colour, same label, same pull). Contents may be seen ONLY through a part that is clear (transparent) in the FIRST image, or in a tray / drawer / bin that is open there (its open top or open front).';
// stage 2 of the two-stage render: the approved, empty base photo is edited – only additions from the brief
function editPrompt(description, background, brief, labels, structure, masked, itemsOnly, pickRef, trayRef = false, pullLock = false) {
  const n = 1 + labels.length + (trayRef ? 3 : 0) + (pickRef ? 1 : 0);
  return [
    `You receive ${n} image${n > 1 ? 's' : ''}. The FIRST image is an approved photorealistic photograph of the product(s) with EMPTY bins. EDIT this photograph: keep every product, unit, bin, profile, frame, wall and floor, the materials, the lighting, the camera angle, perspective and framing exactly as they are – the result must look like the same photograph with things added.`,
    labels.length ? `Reference images: ${refLines(labels)}. Use each one ONLY for what it is labelled; never copy a product, shelf or storage unit from a reference image.` : '',
    trayRef ? `IMAGES ${2 + labels.length}, ${3 + labels.length} and ${4 + labels.length} show the REAL aluminium pull of the ISO trays (a tray with its pull, the cut end of the profile, and an approved close-up of how it sits on the tray rim – the rim slides into the slot under its top cap). The pulls in the FIRST image are already right: keep every pull exactly as it is there; wherever a pull has to be redrawn it is EXACTLY this one – a slim satin-anodised aluminium extrusion along the tray's whole front edge: on top a narrow FLAT cap lying over the tray's front rim (the rim slides into a slot under that cap), from the cap's outer edge a THIN aluminium wall drops down in front of the tray front, its front a shallow CONCAVE channel between a small rounded bead at the top edge and a small round HOOK curled back up toward the tray; seen from the front it reads as a flat top band, a wide smooth face and a thin rounded bead along the bottom edge; the profile ends cut square, flush with the tray's sides; it is only about 24 mm tall and stands only about 7 mm in front of the tray; The tray's horizontal top rim is pushed all the way INTO the slot at the back of the pull: the cap lies on the rim, the pull's lower back jaw is UNDER the rim, hidden by the rim and the tray wall – it is never seen, the slot is never empty, and there is no gap between the pull and the tray's front. COLOURED LABELS: when a tray has a coloured label, the pull is STILL this bare satin ALUMINIUM extrusion – the colour is ONLY a thin flat label card slid in from the side into the shallow channel on the pull's front face, between the aluminium top cap and the aluminium bottom hook, which stay visible as metal above and below it. NEVER a coloured plastic handle, never a plastic profile, never a moulded handle in the label's colour. The pull's ends are OPEN: no end caps, nothing closing its sides – the cut aluminium cross-section shows at both ends. Use these photos ONLY for the pull.` : '',
    pickRef ? 'The LAST image is a photo of real MEDIKUP pick bins (ארקליות): every pick bin keeps exactly this solid, opaque royal-blue plastic – never clear, never grey. Use it ONLY for the colour and material of the pick bins.' : '',
    `Product: ${description}`,
    oneTray(structure, description) ? 'THE SINGLE TRAY OR BASKET stays exactly as in the FIRST image – its outline, taper, ribs, slots, dividers and pull unchanged; only the items are added inside it.' : '',
    /ISO TRAYS/.test(String(structure)) ? 'TRAYS: every tray – open or closed – keeps EXACTLY the shape, size, angle and taper it has in the FIRST image (seen from the side a trapezoid, the bottom a little shorter than the top). Putting items into a tray never reshapes, enlarges, straightens or moves it; the items sit inside its walls, below or at its rim.' : '',
    /tilt-bin/i.test(description) ? HOLES : '',
    /chair/i.test(description) ? CHAIR : '',
    ROOM_RULES,
    brief
      ? 'Client brief (may be in Hebrew). Carry it out ONLY by putting contents inside the bins that already exist. Add an object outside the bins only if the brief names that exact object in so many words; add NO furniture, desks, tables, chairs, computers, screens, carts, racks, shelving, signs, labels, posters or people on your own. Never change, move, resize or recolour the products themselves, and keep the room exactly as it is:\n<<' + brief + '>>'
      : 'Do not add anything.',
    brief && background === 'transparent' ? 'The background must stay fully transparent: apply only what concerns the bin contents.' : '',
    brief ? OPAQUE : '',
    'STRUCTURE LOCK – this overrides everything above, including the client brief:',
    pickRule(description),
    structure ? `Exact layout of the products in the photograph:\n${structure}\nEvery row of the result must keep exactly the number of bins listed (a 6-bin unit is a row of exactly 6 bins, never 5 or 7).` : '',
    'Keep EXACTLY the units, columns, rows and bins of the FIRST image: never add, remove, merge, split, enlarge or shrink bins, rows, columns, shelves or units. Every profile, rail, upright, side wall and frame keeps its shape, width, colour and finish; add no screws, brackets or fittings.' + (/tilt-bin/i.test(description) ? ' The clear tilt bins stay INSIDE their grey housings.' : '') + ' Every bin, drawer, door and shutter keeps EXACTLY its position in the FIRST image: one shown tilted OPEN stays open at the same angle (its contents visible in the open bin), a closed one stays closed – never close an open bin or open a closed one.',
    brief ? 'Anything the brief puts "in the bins" goes INSIDE the bins that already exist (behind the clear front of a tilt bin; in the open front of a pick bin, which stays opaque and coloured); it never creates new bins or changes how many there are. If something cannot be done without changing the products, leave it out.' : '',
    'New items get the same lighting as the photograph, with natural contact shadows.',
    masked && pullLock ? 'The masked (protected) parts are ONLY the aluminium tray pulls and their label cards: they stay exactly as they are in the first image, pixel for pixel – never redraw, resize, recolour or restyle a pull. Everything else may change only as the description asks (the contents inside the trays).' :
    masked && /ISO TRAYS/.test(String(structure)) ? 'Only the INSIDE OF THE OPEN DRAWER(S) may change (the masked area – what is seen through the open top of each pulled-out tray): place the contents there, lying inside the tray below or at its rim, one kind per compartment if it has dividers, in the light and perspective of the photo. The drawer itself – its walls, rim, pull, label – and everything outside the mask stay exactly as they are.' : masked ? 'Only the inside of the bins may change (the masked area): fill it with the contents, sitting naturally inside each bin behind its clear front; everything outside stays exactly as it is.' : '',
    // items only (ארקליות): the page lays the items on the approved empty photo itself, so nothing of the bin can change
    itemsOnly ? 'OUTPUT ONLY THE ITEMS – this overrides everything above: draw ONLY the contents (the items), exactly where they lie inside the bin(s) of the input photograph – behind a clear front they are seen through it, with its slight tint and reflections – at the same scale, perspective and light. EVERYTHING ELSE MUST BE FULLY TRANSPARENT in the output: do NOT draw the bin itself – no walls, no inner walls, no floor, no rim, no dividers, no label, no background, no shadow outside the items. The result is a cut-out layer of the items alone that will be placed on the input photograph.' : '',
  ].filter(Boolean).join('\n');
}

// the studio's background photo: an approved product photo laid on a flat backdrop (a wall and a floor) – only the backdrop becomes real
function bgPrompt(description, floor, wall, lighting) {
  return [
    'You receive ONE image: a catalogue photograph of a product laid over a flat studio backdrop – a wall at the back and a floor below it. EDIT it into ONE realistic studio product photograph.',
    `Product: ${description}`,
    'THE PRODUCT IS LOCKED: keep it EXACTLY as it is – the same position, size, shape, colours, every part, every bin and everything inside the bins. Do not redraw, move, resize, recolour or add anything to it.',
    `The wall behind it: ${wall || 'a smooth painted plaster wall'}. The floor: ${floor || 'a plain light grey smooth floor'}.`,
    'Make the wall and the floor real: the floor runs back in correct perspective for this camera and meets the wall in a straight horizontal line behind the product; the textures at a natural scale for the size of the product.',
    'The product stands on the floor: add natural soft contact shadows under and around it, and a soft shadow on the wall if the light makes one; light the wall and the floor to match the light on the product.' + (lighting ? ` Light: ${lighting}` : ''),
    'Nothing else in the picture: no props, no people, no text, no logos.',
  ].join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
  if (!isAdmin(req)) return res.status(401).json({ error: 'נדרש מצב ניהול' });
  if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: 'OPENAI_API_KEY is not set' });

  const { image, background = 'transparent', description = '' } = req.body || {};
  const lighting = String(req.body?.lighting || '').slice(0, 300);
  // stage: 'base' = photo from the 3D view with the room but EMPTY bins, 'edit' = the approved base gets the bin contents, none = one stage
  const stage = ['base', 'edit'].includes(req.body?.stage) ? req.body.stage : '';
  const style = REALISM[req.body?.style] ? req.body.style : '';             // '' = catalog (as before)
  const txt = (k, n = 1500) => String(req.body?.[k] || '').replace(/[<>]/g, '').trim().slice(0, n);
  let contents = txt('contents'), bg = txt('backdrop'), extra = txt('extra', 3000);
  if (!contents && !bg && !extra) extra = txt('notes', 1200);               // older pages: free notes only
  { const DOF = ['', 'DEPTH OF FIELD: slight – the front of the product is perfectly sharp; its farthest parts and anything behind it are only a little soft.',
      'DEPTH OF FIELD: medium (about f/2.8) – focus on the front of the product; its back parts and the background are clearly soft, the front stays razor sharp.',
      'DEPTH OF FIELD: very shallow (about f/1.4) – focus on the nearest front of the product; everything behind that plane is strongly blurred with a creamy bokeh.'][Math.max(0, Math.min(3, +req.body?.dof || 0))];
    if (DOF) extra = (extra ? extra + ' ' : '') + DOF; }   // "עומק שדה" from the shot settings (none = nothing)
  // which part of the brief goes into which stage: the room in stage 1, the bin contents in stage 2, "extra" in both
  const useContents = stage !== 'base', useBg = stage !== 'edit';
  const brief = [
    useContents && contents ? `IN THE BINS: ${contents}` : '',
    useBg && (bg || (req.body?.roomRefs || []).length) ? `BACKGROUND AND SURROUNDINGS: ${bg || 'the room shown in the room reference photo'}` : '',
    useContents && !contents && (req.body?.contentRefs || []).length ? 'IN THE BINS: the items shown in the bin contents reference photo' : '',
    extra ? `ALSO IMPORTANT: ${extra}` : '',
    // a real room (a photo of it, its finishes sheet, a plan) is copied as it is; an invented one may get the details that make it believable (Royi 13.12)
    ((req.body?.roomRefs || []).length || (req.body?.lookRefs || []).length || req.body?.realRoom)
      ? 'THE SETTING IS A REAL, EXISTING ROOM (from a photo / plan): reproduce it as it is – add NO objects, fixtures, pipes, ducts, cables, furniture, machines, signs or decoration that are not in it, and remove nothing.'
      : useBg && bg ? 'THE SETTING IS INVENTED from a short description: make it a believable real place of that kind – you may add the architectural details and everyday fixtures such a place really has (pipes, ducts, cable trays, lights, signs, equipment far in the background) to make it realistic, as long as they never touch, cover, change or stand in front of the products and add no other storage furniture.'
      : stage === 'edit' ? 'THE ROOM stays exactly as in the FIRST image – nothing added to it or removed from it in this step.' : '',
  ].filter(Boolean).join('\n');
  const structure = String(req.body?.structure || '').replace(/[<>]/g, '').slice(0, 4000);
  const t0 = Date.now();
  // output size: WIDTHxHEIGHT, edges multiple of 16, each ≤ 3840, ratio ≤ 3:1, 655,360–8,294,400 pixels
  let size = 'auto';
  const sm = /^(\d{3,4})x(\d{3,4})$/.exec(String(req.body?.size || ''));
  if (sm) {
    const w = +sm[1], h = +sm[2];
    const ok = w % 16 === 0 && h % 16 === 0 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 3 && w*h >= 655360 && w*h <= 8294400;
    if (!ok) return res.status(400).json({ error: 'גודל תמונה לא חוקי' });
    size = `${w}x${h}`;
  }
  const m = /^data:image\/(png|webp|jpeg);base64,(.+)$/.exec(image || '');
  if (!m) return res.status(400).json({ error: 'expected a data:image/... base64 image' });

  // reference images, already shrunk by the browser: 2 for the bin contents, 2 for the room (older pages: 4 general)
  const refs = [], labels = [];
  const take = (arr, label, max) => {
    for (const r of (Array.isArray(arr) ? arr : []).slice(0, max)) {
      const rm = /^data:image\/(png|webp|jpeg);base64,(.+)$/.exec(String(r || ''));
      if (!rm) return false;
      refs.push(rm); labels.push(REF_TEXT[label]);
    }
    return true;
  };
  const okRefs = (useContents ? take(req.body?.contentRefs, 'contents', 2) : true)
    && (useBg ? take(req.body?.roomRefs, 'room', 2) : true)
    && (stage === '' ? take(req.body?.refs, 'client', 4) : true)
    && (stage !== 'edit' ? take(req.body?.lookRefs, 'looks', 1) : true)
    && (stage !== 'edit' && req.body?.tech ? take([req.body.tech], 'tech', 1) : true)
    && (stage === 'edit' && req.body?.modelRef ? take([req.body.modelRef], 'model', 1) : true);   // an open version edited from its closed photo: the 3D picture of the open drawer
  if (!okRefs) return res.status(400).json({ error: 'קובץ ייחוס לא תקין (רק JPG, PNG, WebP)' });
  const blob = (mm) => new Blob([Buffer.from(mm[2], 'base64')], { type: `image/${mm[1]}` });
  const ext = (mm) => (mm[1] === 'jpeg' ? 'jpg' : mm[1]);

  // with tilt bins in the picture, a real catalogue photo of one unit goes last, as the construction reference
  const productRef = /\d+-bin/.test(structure) && /tilt-bin/i.test(String(description)) && stage !== 'edit';   // only with tilt-bin units really in the frame
  const studioBg = !!req.body?.studioBg;
  // a GREY single pick bin (Royi 18.12): the blue reference photo ("never grey") turned it blue – no reference for it
  const greyArc = /pick bin[^.]*dark grey polypropylene/i.test(String(description));
  const pickRef = !studioBg && !greyArc && /pick bin|ארקלי/i.test(String(description) + ' ' + String(req.body?.contents || ''));   // also when the contents bring pick bins in (cabinets: Royi 13.12)
  const lockRef = !studioBg && stage !== 'edit' && !productRef && !pickRef && /single-column locker|2-door locker/i.test(String(description));   // the real 2-door locker, last (only when no other product reference is sent)
  const trayRef = !studioBg && /ISO tray/i.test(String(structure) + String(description)) && /aluminium pull/i.test(String(description));   // the real tray pull, right after the client's references
  const pcm = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(String(req.body?.pullClose || '')), pullClose = !!(pcm && stage !== 'edit' && pcm[2].length < 1.6e6);   // studio: the pull's end, close up, from the 3D model
  const pmm = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(String(req.body?.pullRef || '')), pullMaster = !!(pmm && stage !== 'edit' && pmm[2].length < 2.2e6);   // studio: an approved photo of a single tray from this angle – its pull is the master
  const trayLbl = trayRef && /label card is slid in from the side/i.test(String(description) + String(structure));   // coloured labels: the end photo with the label's place marked
  const traySide = trayRef;   // both photos, always: the pull must look the same in every picture   // a single tray, or a pull big in the frame: the end-on photo of the profile too   // a single tray (a close view): the end-on photo of the profile too
  const gm = TRAYPULL_GOOD_REF.match(/^data:image\/(webp);base64,(.+)$/);
  const sm2 = (trayLbl ? TRAYPULL_LABEL_REF : TRAYPULL_SIDE_REF).match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  const tm = TRAYPULL_REF.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  const lm = LOCKER2_REF.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  const km = PICKBIN_REF.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  const pm = TILTBIN_REF.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  const form = new FormData();
  form.append('model', MODEL);
  if (refs.length || productRef || pickRef || lockRef || trayRef) {
    // several input images: the view first, then the client files in order, then the product reference
    form.append('image[]', blob(m), stage === 'edit' ? `base.${ext(m)}` : `view.${ext(m)}`);
    refs.forEach((rm, i) => form.append('image[]', blob(rm), `reference-${i + 1}.${ext(rm)}`));
    if (trayRef) form.append('image[]', blob(tm), 'tray-pull-reference.webp');
    if (traySide) form.append('image[]', blob(sm2), 'tray-pull-end-reference.webp');
    if (trayRef) form.append('image[]', blob(gm), 'tray-pull-approved.webp');
    if (trayRef && pullClose) form.append('image[]', blob(pcm), `tray-pull-closeup.${ext(pcm)}`);
    if (trayRef && pullMaster) form.append('image[]', blob(pmm), `tray-pull-master.${ext(pmm)}`);
    if (pickRef) form.append('image[]', blob(km), 'pick-bin-reference.webp');
    if (productRef) form.append('image[]', blob(pm), 'tilt-bin-reference.webp');
    if (lockRef) form.append('image[]', blob(lm), 'locker-2-door-reference.webp');
  } else {
    form.append('image', blob(m), `view.${ext(m)}`);
  }
  // a mask (PNG, same size as the first image): only its transparent part may change – the rest of the photo stays pixel for pixel
  const mk = /^data:image\/png;base64,(.+)$/.exec(String(req.body?.mask || ''));
  if (mk) form.append('mask', new Blob([Buffer.from(mk[1], 'base64')], { type:'image/png' }), 'mask.png');
  const promptText = studioBg ? bgPrompt(String(description).slice(0, 400), txt('floor', 300), txt('wall', 300), lighting)
    : stage === 'edit'
    ? editPrompt(String(description).slice(0, 4000), background, brief, labels, structure, !!mk, !!req.body?.itemsOnly, pickRef, trayRef, !!req.body?.pullLock)
    : prompt(String(description).slice(0, 4000), background, lighting, brief, labels, structure, productRef, stage, !!req.body?.shadow, pickRef, lockRef, style, trayRef, traySide, trayLbl, trayRef && pullMaster, trayRef && pullClose, !!req.body?.pullOther, !!req.body?.pullCart);
  form.append('prompt', promptText);
  const gImages = [[`image/${m[1]}`, m[2]], ...refs.map(rm => [`image/${rm[1]}`, rm[2]]), ...(trayRef ? [[`image/${tm[1]}`, tm[2]]] : []), ...(traySide ? [[`image/${sm2[1]}`, sm2[2]]] : []), ...(trayRef ? [['image/webp', gm[2]]] : []), ...(trayRef && pullClose ? [[`image/${pcm[1]}`, pcm[2]]] : []), ...(trayRef && pullMaster ? [[`image/${pmm[1]}`, pmm[2]]] : []), ...(pickRef ? [[`image/${km[1]}`, km[2]]] : []), ...(productRef ? [[`image/${pm[1]}`, pm[2]]] : []), ...(lockRef ? [[`image/${lm[1]}`, lm[2]]] : [])];
  // engine: 'gemini' (asked for) or 'auto-gemini' (the page's default for shots on steps: OpenAI when there is no Gemini key)
  const eng = String(req.body?.engine || '');
  const useGemini = (eng === 'gemini' || eng === 'auto-gemini') && background !== 'transparent' && !mk && (process.env.GEMINI_API_KEY || eng === 'gemini');
  if (useGemini && !process.env.GEMINI_API_KEY) return res.status(400).json({ error:'חסר מפתח GEMINI_API_KEY ב-Vercel – אי אפשר לרנדר עם Gemini' });
  form.append('background', background === 'transparent' ? 'transparent' : 'opaque');
  form.append('output_format', 'webp');          // smaller response than PNG, keeps transparency
  form.append('output_compression', '95');
  form.append('quality', ['low', 'medium', 'high', 'xhigh', 'max'].includes(req.body?.quality) ? req.body.quality : QUALITY);   // the studio's economy tiles ask for medium
  form.append('size', size);
  form.append('input_fidelity', 'high');          // stay as close as possible to the input image (a model that does not know it: sent again without it)

  try {
    let out;
    if (useGemini) {
      const [zw, zh] = size === 'auto' ? [0, 0] : size.split('x').map(Number);
      out = await geminiImage(promptText, gImages, zw, zh);
    } else {
      const call = () => fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, body: form });
      let r = await call(), j = await r.json();
      if (!r.ok && /input_fidelity/i.test(j.error?.message || '')) { form.delete('input_fidelity'); r = await call(); j = await r.json(); }
      if (!r.ok) return res.status(502).json({ error: j.error?.message || `OpenAI error ${r.status}` });
      const b64 = j.data?.[0]?.b64_json;
      if (!b64) return res.status(502).json({ error: 'OpenAI returned no image' });
      out = `data:image/webp;base64,${b64}`;
    }
    // count check: compare the bins in the result with the 3D view (skipped when time is short)
    // with a list of the units expected (shots on steps): a second, BLIND count – it does not see the expected layout, so it cannot just repeat it
    const expect = Array.isArray(req.body?.expect) ? req.body.expect.map(n => Math.round(+n)).filter(n => n > 0 && n < 100).slice(0, 30) : [];
    const late = Date.now() - t0 >= 220000;
    const [check, blind] = late || req.body?.itemsOnly || req.body?.noCheck ? [{ ok:null, detail:late ? 'time' : 'items only' }, null] : await Promise.all([
      checkCount(image, out, structure, productRef ? TILTBIN_REF : null, stage === 'edit', !!req.body?.frame),
      expect.length > 1 ? blindCount(out) : null]);
    if (blind && blind.units) {
      const a = [...expect].sort((x, y) => x - y), b = [...blind.units].sort((x, y) => x - y);
      const same = a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) <= 1);
      check.blind = blind.units;
      if (!same) { check.ok = false; check.detail = [`בספירה עיוורת נמצאו ${b.length} יחידות (${blind.units.join(', ')}) במקום ${a.length} (${expect.join(', ')})`, check.ok === false ? check.detail : ''].filter(Boolean).join(' · '); }
    }
    // a big image (Gemini returns PNG) would pass Vercel's response limit: it goes to Blob storage and the page fetches it from there
    let outImg = out;
    if (out.length > 3_200_000 && (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)) {
      try { const mm = /^data:(image\/[a-z]+);base64,(.+)$/.exec(out); const { put } = await import('@vercel/blob');
        const b = await put(`scenes/render-${Date.now()}.${mm[1].split('/')[1]}`, Buffer.from(mm[2], 'base64'), { access:'public', contentType:mm[1], addRandomSuffix:true }); outImg = b.url; } catch (e) {}
    }
    return res.status(200).json({ image:outImg, check, engine: useGemini ? 'gemini' : 'openai', style:style || 'catalog', prompt:promptText, ms:Date.now() - t0, model:useGemini ? 'gemini' : MODEL, quality:req.body?.quality || QUALITY });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}

// ---- blind count: the result alone, no layout to lean on ----
async function blindCount(result) {
  const schema = { type:'object', additionalProperties:false, required:['units'], properties:{ units:{ type:'array', items:{ type:'object', additionalProperties:false, required:['where', 'bins'],
    properties:{ where:{ type:'string', description:'where the unit is, e.g. "lowest step, front"' }, bins:{ type:'integer', description:'number of clear bins (drawers) side by side in this unit' } } } } } };
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 45000);
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method:'POST', signal:ctl.signal,
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({ model:CHECK_MODEL, temperature:0, response_format:{ type:'json_schema', json_schema:{ name:'blind_units', strict:true, schema } },
        messages:[{ role:'user', content:[
          { type:'text', text:'This photo shows storage units: each unit is one grey/white plastic housing with a single horizontal row of clear tilt-out bins (drawers). List EVERY unit you can see, from the lowest/front to the highest/back, and count the bins in each unit one by one, carefully. Do not guess and do not assume a pattern – count only what is actually in the photo.' },
          { type:'image_url', image_url:{ url:result, detail:'high' } } ] }] }) });
    clearTimeout(t);
    const j = await r.json(); if (!r.ok) return null;
    const v = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    return Array.isArray(v.units) ? { units:v.units.map(u => u.bins).filter(n => n > 0) } : null;
  } catch (e) { return null; }
}

// ---- bin count check ----
// Reads the 3D view and the result, counts the bins in both, and says whether they match.
// ok: true (match) | false (mismatch) | null (the check could not run – never blocks the render)
async function checkCount(view, result, structure, ref, fromPhoto, frame) {
  const schema = {
    type:'object', additionalProperties:false,
    required:['view_counts', 'result_counts', 'match', 'problem', 'parts_ok', 'parts_problem', 'frame_ok', 'frame_problem'],
    properties:{
      view_counts:{ type:'string', description:'bins in each row, top to bottom, per column left to right, in the 3D view, e.g. "col1: 9,6,6,5 | col2: ..."' },
      result_counts:{ type:'string', description:'the same, row by row, counted in the realistic result' },
      match:{ type:'boolean' },
      problem:{ type:'string', description:'empty if they match; otherwise a short Hebrew description of the difference, naming the column and the row from the top' },
      parts_ok:{ type:'boolean', description:'true if the profiles/rails/frames in B keep the shape, width and colour of A and B adds no screws, bolts, brackets, connectors or other hardware that A does not have' },
      parts_problem:{ type:'string', description:'empty if parts_ok; otherwise a short Hebrew description of what changed or was added' },
      frame_ok:{ type:'boolean', description:'true if B keeps the camera of A: the same viewpoint and angle, and every product at about the same place and size in the frame (not zoomed in or out, not shifted or re-cropped by more than a few percent)' },
      frame_problem:{ type:'string', description:'empty if frame_ok; otherwise a short Hebrew description (e.g. "התמונה התקרבה", "המוצרים זזו שמאלה")' },
    },
  };
  const instructions = [
    fromPhoto
      ? 'Image A is an approved photograph of storage products built from tilt-bin units (grey plastic housings holding clear tilt-out bins), with empty bins. Image B is an edited version of A with items added; the products themselves must be exactly the same as in A.'
      : 'Image A is a 3D CAD viewport of a storage product built from tilt-bin units: grey plastic frames holding clear tilt-out bins (drawers). Image B is a photo-realistic rendering that must show exactly the same product.',
    'Count carefully in BOTH images, unit by unit and column by column, left to right and top to bottom: the number of units, and the number of bins in each unit. Count only bins that are visible in each image.',
    structure ? `The CAD data gives this layout (some bins may be hidden from this camera angle):\n${structure}\nIn image B, count the bins in EVERY horizontal row of EVERY column separately and compare each row with the layout and with image A. A single row with one bin more or less is a mismatch.` : '',
    /ISO TRAYS/.test(structure) ? 'The products may also be racks, carts or cabinets holding ISO trays (drawers) in columns: count the trays in every column, top to bottom, like bins – a tray missing or added (an empty slot where the CAD has a tray) is a mismatch (match = false, name the column and the tray from the top). A tray that lost the aluminium pull the CAD data gives it, a pull drawn as a round tube or bar, or an open tray drawn tilted / sagging instead of level = parts_ok false.' : '',
    'Items placed inside the bins, props, background and lighting do not matter. Only the number and arrangement of bins, units, columns, rows and shelves matter.',
    'match = true only if every count in B equals the count in A. If anything differs, match = false and describe it in Hebrew in "problem".',
    frame ? 'Also compare the framing: B must keep the camera of A – same viewpoint, same angle, every product at the same place and size in the frame. A zoom, a re-crop, a shift or a different viewpoint = frame_ok false.' : 'frame_ok: always true here.',
    ref ? 'Image C is an official photo of one real tilt-bin unit. Every unit in B must be built like C: flat solid grey side walls over the full depth, clear bins sitting INSIDE the housing between the side walls (never sticking out past them, their clear sides hidden). If units in B are built differently (e.g. bins protruding past the side walls with visible clear sides, shortened side walls), parts_ok = false. The number of bins in C is irrelevant.' : '',
    'Also compare the construction: the tilt-bin housings (side walls over the full depth, bins inside them) and the stand, cabinet, rack or frame they sit on – its profiles, rails, bands, uprights, panels, base and feet – must have the same shape, width, slots and colour in B as in A, and B must not add screws, bolts, rivets, brackets, connectors, end caps or other hardware that A does not show. If B changes them or adds any, parts_ok = false and describe it in Hebrew in "parts_problem".',
  ].filter(Boolean).join('\n');
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 60000);
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method:'POST', signal:ctl.signal,
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({
        model:CHECK_MODEL, temperature:0,
        response_format:{ type:'json_schema', json_schema:{ name:'bin_count_check', strict:true, schema } },
        messages:[{ role:'user', content:[
          { type:'text', text:instructions },
          { type:'text', text:fromPhoto ? 'Image A (approved base photo):' : 'Image A (3D view):' }, { type:'image_url', image_url:{ url:view, detail:'high' } },
          { type:'text', text:'Image B (realistic result):' }, { type:'image_url', image_url:{ url:result, detail:'high' } },
          ...(ref ? [{ type:'text', text:'Image C (real tilt-bin unit, construction reference only):' }, { type:'image_url', image_url:{ url:ref, detail:'low' } }] : []),
        ] }],
      }),
    });
    clearTimeout(t);
    const j = await r.json();
    if (!r.ok) return { ok:null, detail:j.error?.message || `check error ${r.status}` };
    const v = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    const ok = !!v.match && v.parts_ok !== false && (!frame || v.frame_ok !== false);
    return { ok, frameOk:frame ? v.frame_ok !== false : null, detail:[v.problem, v.parts_ok === false ? v.parts_problem : '', frame && v.frame_ok === false ? v.frame_problem : ''].filter(Boolean).join(' · '), view:v.view_counts || '', result:v.result_counts || '' };
  } catch (e) {
    return { ok:null, detail:e.name === 'AbortError' ? 'timeout' : e.message };
  }
}

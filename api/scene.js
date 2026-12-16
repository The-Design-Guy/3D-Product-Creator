// Turns a spoken / typed request (usually Hebrew) into actions on the 3D scene:
// add / move / turn / duplicate / delete products, change their settings, open bins and doors,
// set what goes inside the bins (for the realistic render), change the room.
// Admin only. The model only uses the product catalogue and the products listed with the request.
import { isAdmin } from './_auth.js';
import { pe2Enabled, voice2Enabled } from './_flags.js';
let PE2_ON = false;                                    // read from the server flag at the start of every request
const PE2 = () => PE2_ON;
const loadDNA = () => PE2() ? import('../lib/pe/dna/index.js') : Promise.resolve(null);   // PE2 only – with the flag off nothing new is loaded

export const config = { maxDuration: 60 };
const TEXT_MODEL = process.env.OPENAI_SCENE_MODEL || 'gpt-4.1';      // voice / text commands: the full model understands free Hebrew much better than mini

const TYPES = ['unit', 'stand', 'excl', 'part', 'quad', 'wall', 'tena', 'smart', 'tamb', 'mtamb', 'mdoor', 'tech', 'arc', 'furn', 'lock', 'wb', 'shelf', 'lf', 'tonon', 'salus', 'simatop', 'simabin', 'king', 'tray'];
const OPS = ['add', 'move', 'move_to', 'rotate', 'rotate_to', 'delete', 'duplicate', 'set', 'bins', 'doors', 'tambour', 'contents', 'labels', 'select', 'room', 'light', 'opening', 'obstacle', 'photo', 'clear', 'commit', 'design'];

const CATALOGUE = `
Product types (type key – Hebrew name – footprint width x depth in cm with rot 0 – what can be set):
- unit – "רב תא" – a single tilt-bin unit, 60 wide – unit_bins (2,3,4,5,6,9 = the model / number of bins).
  MEDIKUP's data per model (unit W x H x D cm · one bin's width · one bin's capacity · max load per bin):
  2: 60 x 35.4 x 24.6 · 26.5 cm · 14.2 L · 10 kg | 3: 60 x 24 x 19.8 · 17.6 cm · 4.2 L · 5 kg | 4: 60 x 20.9 x 17.1 · 12.5 cm · 2.1 L · 3.8 kg
  5: 60 x 16.7 x 13.8 · 9.95 cm · 1 L · 2 kg | 6: 60 x 11.2 x 9.4 · 8 cm · 0.37 L · 0.9 kg | 9: 60 x 8.1 x 6.4 · 4.9 cm · 0.1 L · no set limit.
  Heavy items go in a model whose max load per bin holds them (and never above it); when you choose models for the client's items, check weight as well as size.
- stand – "מעמד" / "עגלה ומעמד לרב תא" – 60 x 42 – stand_type (single / double sided), base (wheels / legs), height_cm (116, 180 or 200), comp.
- excl – "עגלת רב-תא EXCLUSIVE" / "עגלת אקסקלוסיב" – double-sided closed cart, 66 x 39, 110–150 cm high – comp (models 4,5,6,9), top (black / white ABS).
- part – "מחיצת EXCLUSIVE מודולרית" / "מחיצה" – double-sided room-divider, width 30 + cols x 63 cm (2 cols ≈ 129, 3 ≈ 192, 4 ≈ 255, 5 ≈ 318), depth ≈ 40–60, up to 215 cm high – cols (2,3,4,5), comp (models 3,4,5,6,9), top.
- quad – "מעמד 4 דפנות" – four-sided tilt-bin tower, ≈ 80 x 80 – comp (each level one model; 160–200 cm of bins), base (wheels / legs), top.
- wall – "מתלה קיר" – wall rack, 60 wide, 1 deep, hangs on a wall – height_cm (60, 120 or 200), comp.
- tena – "תא-נע DELUX" – closed gondola cabinet with sliding wings, 220 cm high; tena_size 4 → 127 x 63, 7 → 190 x 63, 10 → 250 x 63 – tena_size, doors (lockable sliding doors exist only for size 4 or 10).
- smart – "תא-נע SMART" – open steel gondola rack, 135 x 68, 210 cm high.
- tamb – "ארון מתכת מאובטח לרב תא" – 67 x 45, 195 high, tambour (roller shutter) front, a stack of tilt bins inside – comp (models 3,4,5,6,9), align (back / front).
- mtamb – "ארון תריס" – metal tambour cabinet with shelves, 90 x 45, 195 high.
- arc – "ארקליות" / "ארקלית" – ONE single open-front plastic pick bin (like Huliot's "אחסוניות"): settings.arc = model (1: 50.4 deep x 30.7 wide x 19.4 high cm, 2: 35 x 21 x 19.6, 3: 23.8 x 14.5 x 12.9, 4: 17 x 9.6 x 8), color blue (default) / grey, divider (one lengthwise divider, models 1–2 only); cols, rows, height_cm stay null. Several bins = count (side by side with row), or more adds; a bin on top of something = y_cm.
- Pick bins (ארקליות 2, 3, 4 – not 1, too deep) can stand on the shelves of mtamb and mdoor: settings.shelf_bins. "ארון תריס עם ארקליות" / "ארון 2 דלתות עם ארקליות" = that cabinet with shelf_bins (no layout given → bin_layout 'mixed'; "מלא בארקליות 3" / "רק ארקלית 3" → bin_layout 'full'; shelf_bins changes single shelves after it): model 2, cols 4, rows 1).
- mdoor – "ארון 4 מדפים" – metal cabinet with 2 hinged doors, 90 x 40, 195 high – light grey RAL 7035 only (md_color always 7035 or null).
- tech – "ארון עבודה טכני" – blue workshop cabinet 100 x 56 x 195 with 2 hinged doors – tech_variant: 1 = 4 shelves, 2 = 8 levels with 4 x ארקלית 2 each (32 bins), 3 = one drawer + 2 shelves, 4 = 3 drawers + 2 shelves. Variants 3 / 4 have a pegboard back and perforated / louvre doors with ארקלית 4 hanging on them – door_bins {left, right} (default 2 and 1, 0–3 each); door_acc = what hangs inside the doors: tools ("כלי עבודה"), bins ("ארקליות"), both ("גם וגם", default) or none ("כלום", "דלתות ריקות"). shelf_bins work here too (a deep bin can't sit at the height of the door bins).
- lock – "לוקר 6 דלתות" – staff locker 90 x 45 x 195, light grey body, 6 blue lockable doors (3 columns x 2 rows), shelf + hanging rod in each compartment. Doors: op doors with door = 1–6 (1 = top-left, 2 = top-middle, 3 = top-right, 4 = bottom-left, 5 = bottom-middle, 6 = bottom-right) or door null = all. Names: "לוקר", "לוקרים", "ארון לוקרים", "ארון הלבשה", "ארון עובדים".
- wb – "שולחן עבודה מאסיבי" – heavy-duty workbench 150 x 75, green anti-static top at 84 cm; wb_variant 1 = hanging 2-drawer unit, 2 = 2 drawers + blue perforated back with 2 shelves (170 high), 3 = 4-drawer floor cabinet + the back; wb_tools true = tools hanging on the back; wb_top green (anti-static, default) or white. Names: "שולחן עבודה", "שולחן עבודה טכני", "שולחן מאסיבי", "שולחן אנטי סטטי". (furn bench is only a generic prop.)
- shelf – "מידוף לעומס בינוני" / "מדפים" / "מדף מחסן" (MEDIKUP medium-duty shelving): blue perforated uprights, orange beams, galvanised decks; bays 120 / 150 / 180 / 210 / 240 cm clear (a run of bays shares frames), depth 50 / 60 / 80, height 200 / 250, 4 levels by default; back_to_back = double-depth block. THE product for cartons, boxed goods, long items and general warehouse storage.
- lf – "LA FORTEZZA" / "לה פורטצה" / "מערכת מדפים LA FORTEZZA" (Huliot boltless steel shelving, light grey): shelves 97 or 117 cm wide (catalogue width), depth 30 / 40 / 50 / 60, uprights 200 / 225 / 250 high, 2–8 shelves per bay, a row of bays shares uprights; diagonal bracing is always included. Only when the user names it (or 'מדפי פח' / 'מדף משרדי' clearly meaning it); NOT engineering-approved – never state loads or prices for it. Its current set-up is in items[].lafortezza: when changing an existing one, keep what was not mentioned (e.g. more bays = the same shelf width as now, unless a width is said).
- tonon – "טונון" / "TONON" / "TONON CLASSIC" / "מדפי טונון" / "מדפים לחדר קירור" (cold-room shelving): satin aluminium ladder frames with shelves of white plastic slats (food may lie on them bare); a run of bays sharing frames. settings.tonon: bays_cm = shelf lengths (40–197.5 in steps of 7.5, common 70 / 100 / 130), depth_cm 30 / 37.5 / 45 / 52.5 / 60, height_cm 95 / 125 / 155 / 170 / 185 / 200 / 215 / 245, shelves, wheels, rails (guard rails on the shelves: front / back / back_sides = back + the outer ends / front_back / all), back_to_back, corner (left / right / both = U "ח"). Footprint ≈ run length (bays + 3.5 cm per frame) x (depth + 2).
- salus – "סאלוס" / "סלוס" / "SALUS" – an ISO 6040 tray rack (static, on feet) or tray cart (on casters, red brakes, D push handle), aluminium posts with tray runners: settings.salus: kind static / cart, front E (trays' 60 cm side to the front; one column ≈ 66 x 46) or U (40 cm side to the front; ≈ 46 x 66), columns 1–2 (cart U: up to 3), height_cm (cart 113 / 137 / 164 / 188; static is 188), fill (none / 5 / 10 / 20 cm trays / mixed), tray_kind tray / basket, tray_color grey / clear / blue / cream, top_cover, push_handle (cart), labels (a red label holder on every tray), dividers in the trays (none / 2 = 3 compartments / 2x4).
- simabin – "ארגזי תאים" / "ארגזים כחולים" / "מגירות כחולות" / "סימה עם ארגזים" – blue plastic storage bins (310×450×100) on telescopic slides in a SIMA frame: settings.simabin: kind stat (נייח) / trol (עגלה) / single (ארגז בודד), cols 1–15 (trolley up to 4), upper_shelves 0 / 1 / 2 open compartments above ("משולב" = 2), color blue / grey, div_long (one divider לאורך) and div_trans 0–3 (dividers לרוחב), side / back / top panels.
- king – "מדפי קינג" / "קינג" / "מדפי רשת" / "מדף רשת כרום" / "KING" – MEDIKUP KING chrome wire shelving: 4 round grooved chrome posts, open wire shelves, feet or casters, low wire guards and dividers per shelf: settings.king: width_cm 92 / 122 / 138 / 152 / 182, depth_cm 46 / 61, post_height_cm 160 / 188 / 218, mobile (on casters, "על גלגלים"), shelves 1–8 (default 4), guards none / middle / all / keep ("עם מעקות" = middle). Never state loads or prices.
- simatop – "סימה" / "סימה טופ" / "SIMA + TOP" / "סימה עם מגשים" – a SIMA aluminium cabinet (2 or 3 columns, side / back / top panels) or an open double trolley, full of ISO 6040 trays with aluminium pulls: settings.simatop: kind cabinet / trolley, cols 2 / 3 (cabinet), stack grey34 (3 shallow + 4 deep grey) / clear6 (6 clear) / trolley43 (4 shallow + 3 deep) / empty, side_panels, back_panel, top_panel, labels, dividers in the trays (none / 2 / 2x4 / 1x1 = one along + one across, 4 compartments; "מחיצות"), coloured labels in the pulls ("תוויות צבעוניות" – "כחולות" b, "צהובות" y, "ירוקות" g, "אדומות" r, "לבנות" w, "בצבעים שונים" mix), rails h / t / a ("מסילות": "אופקיות"/"לבנות" = h, "טלסקופיות"/"כסופות"/"מתכת" = t, "אלכסוניות"/"משופעות" = a).
- tray – "מגש" / "מגשים" / "סל" / "סלים" / "מגש ISO" / "מגשי TOP" / "מגירת ISO" – ONE single ISO tray or basket (a basket has slotted walls): settings.tray: size 6040 (60 x 40) / 3040 (30 x 40), kind tray / basket, height_cm 5 / 10 / 15 / 20, color grey / clear / blue / cream, front long (the 60 side to the front) / short, handle (an aluminium pull along the front), dividers none / 2 (3 compartments) / 2x4, label (a red-framed label card on the front). Several trays = count.
- furn – generic furniture / props (not catalogue products): furn_kind station ("עמדת מחשב": desk + pedestal + monitor + chair, 160 x 128), desk ("שולחן"), chair ("כיסא"), plant ("עציץ", "צמח"); furn_w_cm = width (desk 120 / 150 / 160 / 200, station 120 or 160). "שולחן עבודה" / workbench = wb (the real product), never furn.
comp = how many tilt-bin units of each model, e.g. [{model:4,count:9}] (model = number of bins in the unit: 2,3,4,5,6,9; bigger ones at the bottom automatically). For "add one more level of #5" give the FULL new comp.
The context room.obstacles lists columns, pipes and gypsum walls as boxes (cm from the left / back wall, from_floor_cm..to_cm). Never place or move a product into one (the app also refuses it); place products next to them instead. Obstacles are set by the user in the scene settings, not by ops.

Names people use (Hebrew speech, also with transcription mistakes):
- unit: "רב תא", "רב-תא 5", "רבתא", "יחידה", "מגירות מתהפכות". The number after it is the model: "רב תא 6" = model 6.
- stand: "מעמד", "מתקן", "מתקן חד צדדי" (stand_type single), "עגלה דו צדדית" / "מתקן דו צדדי" (double), "מעמד רב תא".
- excl: "עגלת אקסקלוסיב", "עגלת EXCLUSIVE", "אקסקלוסיב" (a cart). part: "מחיצה", "מחיצת אקסקלוסיב", "מחיצת EXCLUSIVE" ("טורים" = cols; "משני הצדדים" = it is double-sided anyway).
- quad: "מעמד 4 דפנות", "מגדל", "ארבע צדדי". wall: "מתלה קיר", "מתלי קיר" (also mis-heard as "מתחי קיר", "מטלה קיר"). "של שני מטר" / "2 מ'" = height_cm 200.
- arc: "ארקליות", "ארקלית 2", "אחסונית", "ארגז ליקוט". "4 ארקליות 3 בשורה" → add arc model 3, count 4, row x.
- tena: "תא נע", "תא-נע דלוקס", "דלוקס", "DELUXE" – sized by WINGS: "דלוקס 4 כנפיים" = tena_size 4, "7 כנפיים" = 7, "10 כנפיים" = 10.
- smart: "תא נע סמארט", "סמארט", "SMART". tamb: "ארון מאובטח", "ארון רב תא מאובטח". mtamb: "ארון תריס". mdoor: "ארון מדפים", "ארון 4 מדפים", "ארון דלתות". tech: "ארון עבודה טכני", "ארון טכני", "ארון עבודה", "ארון מגירות", "ארון סדנה".
MEDIKUP glossary (the team's own words, Hebrew / spoken / English; transcription may spell them phonetically, e.g. "ARKALIT", "TA NA", "ARON TECHNI"):
- arc: "ארקלית", "אחסונית", "ארגז ליקוט", "pick bin", "arkalit". tena / smart: "תא נע" ("ta na", "gondola"); "תא נע סמארט" / "smart" = smart (the blue one); "תא נע דלוקס" / "deluxe" = tena (the grey one).
- lf: "לה פורטצה" / "La Fortezza"; "לה פורטצה עם ארקליות" = lf with lafortezza.arc_mode mixed ("רק ארקלית 3" / "מלא בארקליות" = full). mtamb: "ארון תריס", "rolling door cabinet", "tambour cabinet"; "ארון תריס עם ארקליות" = mtamb with shelf_bins. mdoor: "ארון משרדי", "office cabinet", "two door office cabinet".
- tech: "ארון טכני", "ארון כחול", "ארון 100 ס\"מ", "technical cabinet" (plain = tech_variant 1, 4 shelves); "ארון טכני עם מגירה" / "single drawer technical cabinet" = 3; "ארון טכני עם 3 מגירות" / "three drawer technical cabinet" = 4.
- shelf: "מדפים לעומס בינוני", "מדפים", "mid-weight shelf system", "mid level shelves" ("madafim le'omes beynoni"). lock: "לוקר", "לוקר 6 תאים", "ארונית שישה לוקרים", "6 door locker".
- wall: "מתלה קיר", "מתלה לרב תא", "wall unit", "wall mount tilt bin unit"; "מתלה קיר 60 / 120 / 200" = height_cm 60 / 120 / 200 (wall racks come only in these 3 heights; 180 is a STAND height, not a wall rack).
- quad: "מעמד 4 דפנות", "מעמד ארבע דפנות" ("ma'amad arba dfanot"), "four sided stand".
- stand heights: "מעמד 180" / "מעמד 200" (also "116") = height_cm 180 / 200 / 116.
- stand: "מעמד חד צדדי" / "one sided stand" = stand_type single; "עגלה חד צדדית" / "one sided cart" = single on wheels; "על עמודים" / "on legs" = base legs; "על גלגלים" / "on wheels" = base wheels. excl: "עגלת אקסקלוסיב", "exclusive cart", "עגלה דו צדדית מיושרת לחזית". part: "מחיצת אקסקלוסיב", "מחיצת אחסון", "exclusive partition".
- TOP family (spoken also as "טופ"): "מגש" / "מגשון" / "טריי" / "tray" = tray (kind tray); "סל" / "סלסלה" / "basket" = tray (kind basket); "מגש שקוף" color clear, "מגש כחול" blue, "קרם" cream, "אפור" grey; "חצי מגש" / "30 על 40" = size 3040. "טונון" (also mis-heard "טונונ", "תונון", "טון און") = tonon; "עם גלגלים" wheels; "מעקה" / "מעקות" = rails ("מעקה מאחור ובצדדים" = back_sides); "פינה" corner; "ח" / "חית" / "U" = corner both. "סאלוס" / "סלוס" / "סלוס עגלה" = salus ("עגלה" kind cart, "מתלה" / "קבוע" static; "עגלת מגשים" = salus cart); "סימה" / "סימה טופ" / "ארון סימה" / "ארון מגשים" = simatop ("עגלה כפולה" kind trolley).
- wb: "שולחן טכני", "שולחן עבודה טכני", "technical table".
- General: "עמוד" = a shelving upright / stand pole, or a room column (decide by context); "שורה" row; "טור" / "עמודה" column; "קבוצה" group; "מחיצה" partition; "אורך" length; "רוחב" width; "גובה" height; "עומק" depth; "עגלה" cart; "מדרגה/ות" step(s); "הזזה" sliding; "החייאה" emergency (e.g. "עגלת החייאה" = an emergency cart → furn is not it; say it is not in the catalogue yet).
- NUMBERS SPOKEN AS WORDS (very common – treat exactly like the digit): אחת / אחד / one = 1; שתיים / שתים / שניים / שני / שתי / two = 2; שלוש / שלושה / שלש / three = 3; ארבע / ארבעה / four = 4; חמש / חמישה / five = 5; שש / שישה / six = 6; שבע / seven = 7; שמונה / eight = 8; תשע / תשעה / nine = 9; עשר / עשרה / ten = 10. The number right after a product name is its MODEL: "רב תא שתיים" = "רב תא 2" = unit model 2, "רב תא שלוש" = model 3, "רב תא תשע" = 9 (unit models: 2,3,4,5,6,9); "ארקלית אחת" = "ארקלית 1" = arc model 1, "ארקלית שתיים" = 2, "ארקלית שלוש" = 3, "ארקלית ארבע" = 4 (arc models 1–4). The same in comp ("שלוש שורות של רב תא חמש" = comp [{model:5,count:3}]), in counts ("תוסיף שתי ארקליות שלוש" = 2 x arc model 3: the number BEFORE the name is how many, the number AFTER it is the model), in tena wings ("דלוקס עשר כנפיים" = 10) and in English ("tilt bin unit five", "pick bin two"). Transcription may glue them ("רבתא שתיים", "ארקלית2") – same meaning.
- EXTRAS (furn) looks – furn_look by furn_kind: station ("עמדת מחשב", a whole workstation): office1 (with a drawer pedestal), office2 (perforated panel), office3 (with a lamp), office4 (wooden panel), cafe ("קופה", café cashier), corner ("דלפק פינתי"), bar ("עמדה גבוהה", bar stool), dual ("שני מסכים"). desk: oak ("אלון", oak top on a charcoal frame), industrial ("תעשייתי"), scandi ("סקנדינבי", wooden legs), white ("לבן"), bar ("שולחן בר"), barL ("שולחן בר L", "שולחן פינתי"); furn_drawers true = "עם מגירות" / "with drawers". chair: bar ("כיסא בר", "שרפרף"), mesh ("רשת", black), exec ("מנהלים", "עור", leather), grey ("בד אפור"), shell ("מעטפת לבנה"). screen ("מסך", "מוניטור", "monitor"): std ("27"), slim ("24"), ultra ("רחב"), curved ("מעוקל"), dual ("שני מסכים", "מסך כפול"), tvwall ("טלוויזיה" on the wall – "טלוויזיה תלויה"), tvstand ("טלוויזיה על רגליות"); equip: forklift ("מלגזה"), fridge ("מקרר"), vending ("מכונת חטיפים", "מכונת שתייה"); top (put on the nearest desk by the app): cup ("כוס קפה", "כוס לקחת"), mug ("ספל"); med ("רפואה", hospital / clinic decor): bed ("מיטת בית חולים"), exam ("מיטת בדיקה"), cart ("עגלת החייאה" – a decor crash cart only; MEDIKUP "עגלות רפואיות" stay coming soon), wheelchair ("כיסא גלגלים"), nurse ("עמדת אחיות"), fridge ("מקרר רפואי", "מקרר תרופות"), curtain ("וילון", "וילון הפרדה"), gloves ("מתקן כפפות", wall), sanstand ("עמדת חיטוי"), sanwall ("מתקן חיטוי", "אלכוג'ל", wall); kit ("מטבחון"): kitchen ("מטבחון", "פינת קפה", "מטבח"), sink ("ארון כיור", "כיור"), espresso ("מכונת אספרסו", "מכונת קפה" – put on the nearest desk / sink cabinet by the app), micro ("מיקרוגל" – same), water ("מתקן מים", "בר מים"), fridge ("מקרר"), vending ("מכונת חטיפים", "מכונת שתייה"); meet ("ישיבות", a table with its chairs): m6 ("שולחן ישיבות", 6 chairs – the default), m4 ("4 כיסאות", small), laptop ("עם מחשב נייד"), long ("שולחן ישיבות ארוך", "חדר ישיבות גדול"), dining ("שולחן אוכל", "פינת אוכל"); fridge / vending are now under kit; shop ("סדנה"): bench1 ("שולחן עבודה עם כלים", vice), bench2 ("שולחן עבודה עם מגירות"), bench3 ("שולחן עבודה עם ארונות"), peg ("לוח כלים", wall), toolcart ("עגלת כלים"), cart ("עגלת שירות", "עגלה 3 קומות"), ladder ("סולם"), comp ("מדחס", "קומפרסור"); wh ("מחסן"): forklift ("מלגזה" – use furn_kind wh), jack ("עגלת משטחים", "ג'ק", "טרנספלט"), pallet ("משטח"), boxes ("קרטונים", "ארגזים"), dumpster ("מכולה", "פח אשפה גדול"), rail ("מעקה בטיחות"), ramp ("רמפה"); mach ("מכונות ותשתית"): robot ("זרוע רובוטית", "רובוט"), cnc ("CNC", "מכונת כרסום"), server ("ארון שרתים", "ארון תקשורת"), rooftop ("מזגן תעשייתי", "יחידת מיזוג"), actower ("מזגן עומד"), acsplit ("מזגן", "מזגן עילי", wall), grille ("רשת אוורור", wall), tray ("תעלת כבלים", ceiling), fan ("מאוורר תקרה", ceiling). light ("תאורה" – real lights that light the scene, hung from the ceiling by the app): track ("פס ספוטים", "ספוטים"), track2 ("פס ספוטים מודרני"), ufo ("UFO", "תאורה תעשייתית", "היי ביי"), tube ("פלורסנט", "נאון"); sign ("שילוט ובטיחות"): exit ("יציאת חירום", hung from the ceiling), exit2 ("יציאת חירום" on the wall above a door, bilingual), nosmoke ("אין לעשן"), nosmoke2 ("No Smoking"), ppe ("חובת קסדה", "נעלי בטיחות"), elec ("סכנת חשמל"), forklift ("זהירות מלגזות"), outlet ("שקע", "מפסק"), smoke ("גלאי עשן", ceiling), sprinkler ("ספרינקלר", "מתז", ceiling). For several lights add several ops, spread over the room. Industrial doors are openings, not furn: room.openings kind door type roll, style shutter ("תריס", "תריס גלילה") or dock ("דלת רמפה", "רמפת פריקה") by the app – just add it. plant: palm ("דקל"), monstera / monstera2 / monstera3 / monstera4 ("מונסטרה", white / concrete / round / stone pot), cactus ("קקטוס"), snake ("סנסווריה", "לשון חמותי"), fern ("שרך"), succulent ("סוקולנטים"), tulips ("צבעונים", "פרחים").
- NOT AVAILABLE YET (no type exists): "טונון" / "טופ" / "Top" trays, "מודול 60X40" / "מגש 60 על 40", "לוקר כפול" / "2 door locker", "מדפי רשת", "עגלות רפואיות". Do not substitute another product; return no op for it and say in the reply that it is coming soon.
Rows of tilt bins: "השורות הראשונות" / "השורה הראשונה" = the BOTTOM rows (counted from the floor up). Bigger models always sit lower.
To fill up to a height: give the fixed part in comp (e.g. "three first rows #5" → comp [{model:5,count:3}]) and fill_model = the model for "the rest" + fill_to_cm = the total height asked ("עד גובה 2 מטר" → 200). The app computes how many fit. Use fill_model also for "full of #6" / "רק רב תא 6" (comp empty, fill_model 6).
Wings of a tena / smart: settings.wings = [{layer:'rear'|'middle'|'front', model, count}] – "הכנפיים האחוריות רק רב תא 3" → {layer:'rear', model:3, count:null} (null = as many as fit). Wings not mentioned are left as they are.
Room coordinates: x_cm = distance of the product's CENTRE from the LEFT wall, z_cm = distance of its CENTRE from the BACK wall (as seen from the front of the room).
rot: 0 = the product's front faces the viewer (away from the back wall); 90 = turned a quarter clockwise seen from above (front faces the right wall); 180 = facing the back wall; 270 = facing the left wall.
Moving: dx_cm > 0 = to the right (as seen from the front of the room), dx_cm < 0 = left, dz_cm > 0 = toward the front / the viewer, dz_cm < 0 = toward the back wall, dy_cm = up / down.
Turning: deg > 0 = clockwise seen from above ("ימינה"), deg < 0 = counter-clockwise ("שמאלה").
`;

const nul = (t) => ({ anyOf:[t, { type:'null' }] });
export default async function handler(req, res) {
  PE2_ON = await pe2Enabled();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
  if (!isAdmin(req)) return res.status(401).json({ error: 'נדרש מצב ניהול' });
  if (!process.env.OPENAI_API_KEY) return res.status(500).json({ error: 'OPENAI_API_KEY is not set' });
  const text = String(req.body?.text || '').slice(0, 4000);
  if (!text.trim()) return res.status(400).json({ error: 'אין טקסט לפרש' });
  const room = req.body?.room || {};
  // VOICE ENGINE 2.0 (its own server flag, independent of PE2): the whole product catalogue, no silent count cap, more of the scene
  const V2 = req.body?.v2 === true && await voice2Enabled();
  // V1.1: beyond 150 full entries, every further item is still listed in a short form (id, type, name, position) – up to 600 more;
  //   the page sends what the sentence names first, so a big scene never hides the item the user means
  const allItems = Array.isArray(req.body?.items) ? req.body.items : [], existing = allItems.slice(0, V2 ? 150 : 60);
  const short = V2 ? allItems.slice(150, 750).filter(i => i && typeof i === 'object').map(i => ({ id:i.id, type:i.type, name:i.name, x_cm:i.x_cm, z_cm:i.z_cm })) : [];
  const omitted = Math.max(0, allItems.length - existing.length - short.length);
  const models = req.body?.models && typeof req.body.models === 'object' ? req.body.models : {};
  const selected = req.body?.selected ?? null;
  const light = req.body?.light || null;
  const looks = req.body?.looks && typeof req.body.looks === 'object' ? req.body.looks : null;   // the styles / finishes the app offers (from the client)
  const editor = req.body?.context === 'product_editor';
  if (req.body?.context === 'hero') return heroShot(req, res, text);
  if (req.body?.context === 'labels') return labelNames(req, res, text);

  const settings = nul({
    type:'object', additionalProperties:false,
    required:['stand_type', 'base', 'height_cm', 'comp', 'arc', 'bin_layout', 'shelf_bins', 'fill_model', 'fill_to_cm', 'wings', 'cols', 'top', 'tena_size', 'doors', 'unit_bins', 'md_color', 'align', 'tech_variant', 'door_bins', 'door_acc', 'furn_kind', 'furn_w_cm', 'furn_look', 'furn_drawers', 'wb_variant', 'wb_tools', 'wb_top', 'shelving', 'lafortezza', 'tonon', 'salus', 'simatop', 'simabin', 'king', 'tray'],
    properties:{
      stand_type:nul({ type:'string', enum:['single', 'double'] }),
      base:nul({ type:'string', enum:['wheels', 'legs'] }),
      height_cm:nul({ type:'number' }),
      comp:nul({ type:'array', items:{ type:'object', additionalProperties:false, required:['model', 'count'], properties:{ model:{ type:'integer', enum:[2, 3, 4, 5, 6, 9] }, count:{ type:'integer' } } } }),
      arc:nul({ type:'object', additionalProperties:false, required:['model', 'cols', 'rows', 'height_cm', 'color', 'divider'], properties:{
        model:nul({ type:'integer', enum:[1, 2, 3, 4] }), cols:nul({ type:'integer' }), rows:nul({ type:'integer' }), height_cm:nul({ type:'number' }),
        color:nul({ type:'string', enum:['blue', 'grey'] }), divider:nul({ type:'boolean' }) } }),
      bin_layout:nul({ type:'string', enum:['mixed', 'full'], description:'mtamb / mdoor: a ready layout of pick bins (moves the shelves): mixed = floor 4 x #2, 4x2 #2, 6x2 #3, 6x3 #3, top 4x2 #2; full = only ארקלית 3, 6 across on the floor and every shelf' }),
      shelf_bins:nul({ type:'array', description:'mtamb / mdoor / tech: ארקליות standing on the shelves', items:{ type:'object', additionalProperties:false, required:['shelf', 'model', 'cols', 'rows'], properties:{
        shelf:{ type:'integer', description:'1 = the top shelf, 2 the one under it …; 0 = the floor of the cabinet' }, model:nul({ type:'integer', enum:[2, 3, 4], description:'null = take the bins off this shelf' }),
        cols:nul({ type:'integer', description:'null = as many as fit across' }), rows:nul({ type:'integer', description:'how many stacked; null = as many as fit' }) } } }),
      fill_model:nul({ type:'integer', enum:[2, 3, 4, 5, 6, 9], description:'"the rest" / "only" this model: the app adds as many as fit (up to fill_to_cm, or the product\'s height)' }),
      fill_to_cm:nul({ type:'number', description:'total height of the product asked for, in cm' }),
      wings:nul({ type:'array', items:{ type:'object', additionalProperties:false, required:['layer', 'model', 'count'], properties:{
        layer:{ type:'string', enum:['rear', 'middle', 'front'] }, model:{ type:'integer', enum:[2, 3, 4, 5, 6, 9] }, count:nul({ type:'integer' }) } } }),
      cols:nul({ type:'integer', enum:[2, 3, 4, 5] }),
      top:nul({ type:'string', enum:['black', 'white'] }),
      tena_size:nul({ type:'integer', enum:[4, 7, 10] }),
      doors:nul({ type:'boolean' }),
      unit_bins:nul({ type:'integer', enum:[2, 3, 4, 5, 6, 9] }),
      md_color:nul({ type:'string', enum:['7035'] }),
      tech_variant:nul({ type:'integer', enum:[1, 2, 3, 4], description:'tech: 1 = 4 shelves, 2 = 8 levels with ארקליות 2, 3 = one drawer, 4 = 3 drawers' }),
      door_acc:nul({ type:'string', enum:['tools', 'bins', 'both', 'none'], description:'tech (variants 3 / 4): what hangs inside the doors – tools = hand tools (screwdrivers, spanners), bins = ארקליות 4, both (default), none' }),
      door_bins:nul({ type:'object', additionalProperties:false, required:['left', 'right'], description:'tech (variants 3 / 4): ארקלית 4 hanging on each door', properties:{ left:{ type:'integer' }, right:{ type:'integer' } } }),
      align:nul({ type:'string', enum:['back', 'front'] }),
      furn_kind:nul({ type:'string', enum:['station', 'desk', 'chair', 'plant', 'screen', 'equip', 'top', 'med', 'kit', 'meet', 'shop', 'wh', 'mach', 'light', 'sign'] }),
      furn_look:nul({ type:'string', enum:['office1', 'office2', 'office3', 'office4', 'cafe', 'corner', 'bar', 'dual', 'oak', 'industrial', 'scandi', 'white', 'bar', 'barL', 'mesh', 'exec', 'grey', 'shell', 'std', 'slim', 'ultra', 'curved', 'dual', 'tvwall', 'tvstand', 'forklift', 'fridge', 'vending', 'cup', 'mug', 'palm', 'monstera', 'monstera2', 'monstera3', 'monstera4', 'cactus', 'snake', 'fern', 'succulent', 'tulips'], description:'the look of a desk / chair / screen / plant (see EXTRAS)' }),
      furn_drawers:nul({ type:'boolean', description:'desk only: a 3-drawer pedestal under it' }),
      furn_w_cm:nul({ type:'integer', enum:[120, 150, 160, 200] }),
      wb_variant:nul({ type:'integer', enum:[1, 2, 3] }),
      wb_tools:nul({ type:'boolean' }),
      wb_top:nul({ type:'string', enum:['green', 'white'], description:'wb: the work top – green anti-static (default) or white' }),
      shelving:nul({ type:'object', additionalProperties:false, required:['bays_cm', 'depth_cm', 'height_cm', 'levels', 'back_to_back', 'corner'], description:'shelf (medium-duty shelving) only', properties:{
        bays_cm:{ type:'array', items:{ type:'integer', enum:[120, 150, 180, 210, 240] }, description:'the bays of the run, left to right: clear width between the uprights (a starter + extensions sharing frames); [] = keep' },
        depth_cm:nul({ type:'integer', enum:[50, 60, 80] }), height_cm:nul({ type:'integer', enum:[200, 250] }),
        levels:nul({ type:'integer', description:'number of shelf levels (default 4), spread evenly' }),
        back_to_back:nul({ type:'boolean', description:'a second identical run back to back behind it (double depth) – very common' }),
        corner:nul({ type:'string', enum:['none', 'left', 'right', 'both'], description:'a second run turning 90° toward the front at that end (L shape); both = one at each end (U shape, "ח"); its bays = the first bay' }) } }),
      tonon:nul({ type:'object', additionalProperties:false, required:['bays_cm', 'depth_cm', 'height_cm', 'shelves', 'wheels', 'rails', 'back_to_back', 'corner'], description:'tonon (TONON CLASSIC) only; null fields = keep', properties:{
        bays_cm:{ type:'array', items:{ type:'number' }, description:'shelf lengths of the run, left to right (40–197.5 step 7.5); [] = keep' },
        depth_cm:nul({ type:'number', enum:[30, 37.5, 45, 52.5, 60] }), height_cm:nul({ type:'integer', enum:[95, 125, 155, 170, 185, 200, 215, 245] }),
        shelves:nul({ type:'integer' }), wheels:nul({ type:'boolean' }),
        rails:nul({ type:'string', enum:['none', 'front', 'back', 'back_sides', 'front_back', 'all'] }), back_to_back:nul({ type:'boolean' }),
        corner:nul({ type:'string', enum:['none', 'left', 'right', 'both'] }) } }),
      salus:nul({ type:'object', additionalProperties:false, required:['kind', 'front', 'columns', 'height_cm', 'fill', 'tray_kind', 'tray_color', 'top_cover', 'push_handle', 'basket_pull', 'labels', 'dividers'], description:'salus only; null = keep', properties:{
        kind:nul({ type:'string', enum:['static', 'cart'] }), front:nul({ type:'string', enum:['E', 'U'] }), columns:nul({ type:'integer', enum:[1, 2, 3] }),
        height_cm:nul({ type:'integer', enum:[113, 137, 164, 188] }), fill:nul({ type:'string', enum:['none', '5', '10', '20', 'mixed'] }),
        tray_kind:nul({ type:'string', enum:['tray', 'basket'] }), tray_color:nul({ type:'string', enum:['grey', 'clear', 'blue', 'cream'] }),
        top_cover:nul({ type:'boolean' }), push_handle:nul({ type:'boolean' }), basket_pull:nul({ type:'boolean', description:'baskets with the aluminium pull (and its label) too' }), labels:nul({ type:'string', enum:['none', 'w', 'y', 'b', 'g', 'r', 'mix'], description:'coloured label insert in the aluminium pull of every tray: w white, y yellow, b blue, g green, r red, mix = each tray another colour; none = no insert (the stickers with text / barcode are the labels op)' }), dividers:nul({ type:'string', enum:['none', '2', '2x4', '1x1'], description:'dividers inside the trays: 2 = 3 compartments, 2x4 = 8' }) } }),
      king:nul({ type:'object', additionalProperties:false, required:['width_cm', 'depth_cm', 'post_height_cm', 'mobile', 'shelves', 'guards'], description:'king only; null = keep', properties:{
        width_cm:nul({ type:'integer', enum:[92, 122, 138, 152, 182] }), depth_cm:nul({ type:'integer', enum:[46, 61] }), post_height_cm:nul({ type:'integer', enum:[160, 188, 218] }),
        mobile:nul({ type:'boolean' }), shelves:nul({ type:'integer', minimum:1, maximum:8 }), guards:nul({ type:'string', enum:['none', 'middle', 'all', 'keep'] }) } }),
      simabin:nul({ type:'object', additionalProperties:false, required:['kind', 'cols', 'upper_shelves', 'color', 'div_long', 'div_trans', 'side_panels', 'back_panel', 'top_panel'], description:'simabin only; null = keep', properties:{
        kind:nul({ type:'string', enum:['stat', 'trol', 'single'], description:'stat = stationary bin cabinet (12 bins a column), trol = trolley with HPL top (6 bins a column), single = one bin alone' }),
        cols:nul({ type:'integer', minimum:1, maximum:15 }), upper_shelves:nul({ type:'integer', minimum:0, maximum:2, description:'open full-width compartments above the bins (stationary): "מדף אחד למעלה" 1, "שני מדפים" / "משולב" 2' }), color:nul({ type:'string', enum:['blue', 'grey'] }),
        div_long:nul({ type:'boolean', description:'one divider front to back in every bin' }), div_trans:nul({ type:'integer', minimum:0, maximum:3, description:'dividers across every bin, 0–3' }), side_panels:nul({ type:'boolean' }), back_panel:nul({ type:'boolean' }), top_panel:nul({ type:'boolean' }) } }),
      simatop:nul({ type:'object', additionalProperties:false, required:['kind', 'cols', 'stack', 'side_panels', 'back_panel', 'top_panel', 'trolley_walls', 'labels', 'dividers', 'rails'], description:'simatop only; null = keep', properties:{
        kind:nul({ type:'string', enum:['cabinet', 'trolley'] }), cols:nul({ type:'integer', enum:[2, 3] }), stack:nul({ type:'string', enum:['grey34', 'clear6', 'trolley43', 'empty'] }),
        side_panels:nul({ type:'boolean' }), back_panel:nul({ type:'boolean' }), top_panel:nul({ type:'boolean' }), trolley_walls:nul({ type:'boolean', description:'trolley closed with white panels on both sides and the back, open in front' }), labels:nul({ type:'string', enum:['none', 'w', 'y', 'b', 'g', 'r', 'mix'], description:'coloured label insert in the aluminium pull of every tray: w white, y yellow, b blue, g green, r red, mix = each tray another colour; none = no insert (the stickers with text / barcode are the labels op)' }), dividers:nul({ type:'string', enum:['none', '2', '2x4', '1x1'], description:'dividers inside the trays: 2 = 3 compartments, 2x4 = 8' }), rails:nul({ type:'string', enum:['h', 't', 'a'], description:'tray runners: h = white plastic horizontal rails (default), t = silver telescopic slides, a = angled rails (trays tilt forward)' }) } }),
      tray:nul({ type:'object', additionalProperties:false, required:['size', 'kind', 'height_cm', 'color', 'front', 'handle', 'dividers', 'label'], description:'tray (one ISO tray / basket) only; null = keep', properties:{
        size:nul({ type:'string', enum:['6040', '3040'] }), kind:nul({ type:'string', enum:['tray', 'basket'] }), height_cm:nul({ type:'integer', enum:[5, 10, 15, 20] }),
        color:nul({ type:'string', enum:['grey', 'clear', 'blue', 'cream'] }), front:nul({ type:'string', enum:['long', 'short'] }), handle:nul({ type:'boolean' }),
        dividers:nul({ type:'string', enum:['none', '2', '2x4', '1x1'] }), label:nul({ type:'string', enum:['none', 'w', 'y', 'b', 'g', 'r'], description:'coloured label insert in the aluminium pull of every tray: w white, y yellow, b blue, g green, r red; none = no insert (the stickers with text / barcode are the labels op)' }) } }),
      lafortezza:nul({ type:'object', additionalProperties:false, required:['bays_cm', 'depth_cm', 'height_cm', 'shelves', 'arc_mode'], description:'lf (LA FORTEZZA) only', properties:{
        bays_cm:{ type:'array', items:{ type:'integer', enum:[97, 117] }, description:'the bays of the row, left to right (shelf width); [] = keep' },
        depth_cm:nul({ type:'integer', enum:[30, 40, 50, 60] }), height_cm:nul({ type:'integer', enum:[200, 225, 250] }),
        shelves:nul({ type:'integer', description:'shelves per bay, 2–8 (default 5)' }),
        arc_mode:nul({ type:'string', enum:['mixed', 'full', 'none'], description:'ארקליות on the shelves: mixed = a mixed layout of pick bins, full = only ארקלית 3, none = take them off, null = keep. "לה פורטצה עם ארקליות" with no layout given = mixed' }) } }),
    },
  });
  const bins = nul({ type:'object', additionalProperties:false, required:['face', 'rows', 'cols', 'random', 'all'], properties:{
    face:{ type:'string', enum:['front', 'back', 'left', 'right', 'all'], description:'which side of the product (as listed in its faces); "front" when not said' },
    rows:{ type:'array', items:{ type:'integer' }, description:'row numbers counted from the TOP (1 = top row); negative counts from the bottom (-1 = bottom row); empty = every row' },
    cols:{ type:'array', items:{ type:'integer' }, description:'bin numbers in the row counted from the LEFT as you face that side (1 = leftmost); negative from the right; empty = every bin' },
    random:{ type:'integer', description:'>0: open / close only this many bins chosen at random among the selected ones' },
    all:{ type:'boolean', description:'true = every bin of the product on every side' } } });
  const op = { type:'object', additionalProperties:false,
    required:['op', 'target', 'type', 'saved_model', 'count', 'name', 'settings', 'x_cm', 'z_cm', 'rot', 'row', 'wall', 'fill', 'y_cm', 'dx_cm', 'dz_cm', 'dy_cm', 'deg', 'open', 'bins', 'which', 'door', 'text', 'labels', 'room', 'light', 'opening', 'obstacle', 'photo'],
    properties:{
      op:{ type:'string', enum:OPS },
      target:nul({ type:'integer', description:'id of the product the action is about; null = the selected product (or, right after an add, the product just added)' }),
      type:nul({ type:'string', enum:TYPES }),
      saved_model:nul({ type:'string', description:'exact name of one of the user\'s saved models (add only)' }),
      count:nul({ type:'integer' }),
      name:nul({ type:'string' }),
      settings,
      x_cm:nul({ type:'number' }), z_cm:nul({ type:'number' }), rot:nul({ type:'number' }),
      row:nul({ type:'string', enum:['x', 'z'], description:'add with count > 1: copies side by side along x or along z' }),
      wall:nul({ type:'string', enum:['back', 'left', 'right', 'front'], description:'add: put the products against this wall (their back to it, side by side); the app places and turns them – leave x_cm, z_cm, rot null' }),
      fill:nul({ type:'boolean', description:'add with wall: as many as fit along the whole wall ("על שלושה קירות" → one add per wall, each fill true)' }),
      y_cm:nul({ type:'number', description:'add: height of the bottom of the product above the floor ("20 ס\"מ מעל הרצפה" → 20)' }),
      dx_cm:nul({ type:'number' }), dz_cm:nul({ type:'number' }), dy_cm:nul({ type:'number' }),
      deg:nul({ type:'number' }),
      open:nul({ type:'boolean' }),
      bins,
      which:nul({ type:'string', enum:['all', 'left', 'right'], description:'doors: which door(s)' }),
      door:nul({ type:'integer', description:'doors on a lock (locker): door number 1–6 (top row 1–3 from the left, bottom row 4–6); null = all its doors' }),
      text:nul({ type:'string', description:'contents (and add): what goes inside the bins of this product (for the realistic render), in the user\'s words' }),
      labels:nul({ type:'object', additionalProperties:false, required:['mode', 'texts', 'per_label', 'clear_texts'], description:'labels op: the paper labels on the bin / drawer fronts of the product', properties:{
        mode:{ type:'string', enum:['none', 'blank', 'text', 'barcode'], description:'none = no labels, blank = plain white labels ("ללא כיתוב"), text = labels with writing, barcode = labels with a barcode ("עם ברקוד")' },
        texts:{ type:'array', items:{ type:'string' }, description:'what to write, in the user\'s words (Hebrew as said), short (≤ 40 chars each); empty = keep the texts it has (with mode text and no texts the labels show the product\'s contents)' },
        per_label:{ type:'boolean', description:'true = texts[0] on label 1, texts[1] on label 2 … ("על התא הראשון…"); false = the texts are spread over all its labels, each over a run of neighbours' },
        clear_texts:{ type:'boolean', description:'true = erase the texts written before' } } }),
      room:nul({ type:'object', additionalProperties:false, required:['width_m', 'depth_m', 'back', 'left', 'right', 'front', 'height_m', 'floor', 'walls_look'], properties:{
        width_m:{ type:'number' }, depth_m:{ type:'number' }, back:{ type:'boolean' }, left:{ type:'boolean' }, right:{ type:'boolean' }, front:nul({ type:'boolean' }),
        height_m:nul({ type:'number', description:'ceiling height; null = keep' }),
        floor:nul({ type:'string', description:'a floor key from Looks.floors; null = keep' }),
        walls_look:nul({ type:'array', description:'the finish of walls (only the walls the user talked about)', items:{ type:'object', additionalProperties:false, required:['wall', 'kind', 'tint'], properties:{
          wall:{ type:'string', enum:['back', 'left', 'right', 'front', 'all'] }, kind:{ type:'string', description:'a key from Looks.walls' }, tint:nul({ type:'string', description:'a tint key from that wall kind\'s tints; null = its first' }) } } }) } }),
      opening:nul({ type:'object', additionalProperties:false, required:['action', 'index', 'kind', 'type', 'wall', 'width_cm', 'height_cm', 'offset_cm', 'sill_cm', 'style', 'tint', 'open'], properties:{
        style:nul({ type:'string', description:'a style key from Looks.styles["<kind>.<type>"] (e.g. door.single → white / oak / charcoal / glazed); null = keep / plain' }),
        tint:nul({ type:'string', description:'a colour key from Looks.tints (white, oak, walnut, anth, silver, black, grey…); null = keep' }),
        open:nul({ type:'boolean', description:'show this door / window open (true) or closed (false) in the 3D view' }),
        action:{ type:'string', enum:['add', 'set', 'remove'] },
        index:nul({ type:'integer', description:'set / remove: the opening\'s index from room.openings (null = the last one of that kind / wall)' }),
        kind:nul({ type:'string', enum:['door', 'window'] }),
        type:nul({ type:'string', enum:['single', 'double', 'sliding', 'passage', 'roll', 'std', 'shop', 'high'], description:'door: single (דלת רגילה), double (כפולה), sliding (הזזה / זכוכית), passage (מעבר פתוח), roll (דלת תעשייתית – style shutter "תריס גלילה" / dock "דלת רמפה", "רמפת פריקה"). window: std (חלון רגיל), shop (ויטרינה), high (חלון גבוה צר)' }),
        wall:nul({ type:'string', enum:['back', 'left', 'right', 'front'] }),
        width_cm:nul({ type:'number' }), height_cm:nul({ type:'number' }),
        offset_cm:nul({ type:'number', description:'distance from the corner: on the back / front wall from the LEFT wall, on the side walls from the BACK wall; null = in the middle of the wall' }),
        sill_cm:nul({ type:'number', description:'window: height of its bottom above the floor' }) } }),
      obstacle:nul({ type:'object', additionalProperties:false, required:['action', 'index', 'kind', 'x_cm', 'z_cm', 'width_cm', 'depth_cm', 'height_cm', 'style', 'axis', 'from_floor_cm'], properties:{
        style:nul({ type:'string', description:'a style key from Looks.styles["obst.<kind>"] (pipes: obst.pipeV for vertical, obst.pipeH for horizontal); null = plain' }),
        axis:nul({ type:'string', enum:['y', 'x', 'z'], description:'pipe: y = vertical, x = horizontal across the room, z = horizontal along its depth; gypsum: x / z' }),
        from_floor_cm:nul({ type:'number', description:'elec / fire / radiator / horizontal pipe / tap: height of its bottom (pipe / tap: its centre) above the floor' }),
        action:{ type:'string', enum:['add', 'set', 'remove', 'clear'], description:'clear = remove every obstacle of that kind (kind null = all)' },
        index:nul({ type:'integer', description:'set / remove: its index from room.obstacles (1-based; null = the last one of that kind)' }),
        kind:nul({ type:'string', enum:['step', 'column', 'pipe', 'gypsum', 'tap', 'elec', 'fire', 'radiator'], description:'step = a display step / plinth or a short flight of stairs (הגבהה, מדרגה, במה, פודסט); column = עמוד; pipe = צינור (axis y vertical, x / z horizontal); gypsum = gypsum / drywall partition or half-wall (קיר גבס, חצי קיר); tap = ברז; elec = electrical / utility cabinet or panel (ארון חשמל, לוח חשמל); fire = fire-hose cabinet (עמדת כיבוי אש); radiator = רדיאטור' }),
        x_cm:nul({ type:'number', description:'its CENTRE from the left wall' }), z_cm:nul({ type:'number', description:'its CENTRE from the back wall' }),
        width_cm:nul({ type:'number', description:'size along x (gypsum: its length, running across the room)' }), depth_cm:nul({ type:'number', description:'size along z' }),
        height_cm:nul({ type:'number' }) } }),
      photo:nul({ type:'object', additionalProperties:false, required:['ratio', 'view'], properties:{
        ratio:nul({ type:'string', enum:['1:1', '3:4', '4:3', '5:4', '4:5', '2:3', '3:2', '9:16', '16:9'], description:'the picture ratio for the realistic render' }),
        view:nul({ type:'string', enum:['front', 'three_quarter', 'top'], description:'front = straight on, slightly from above (catalogue); three_quarter = from the front-right corner' }) } }),
      light:nul({ type:'object', additionalProperties:false, required:['type', 'clock', 'elevation_deg', 'power_pct', 'power_change_pct', 'soft', 'soft_level'], properties:{
        type:nul({ type:'string', enum:['studio', 'sun', 'cloudy', 'fluor', 'bulb'], description:'סטודיו / שמש / מעונן-חלון / פלורסנט / נורה חמה' }),
        clock:nul({ type:'number', description:'where the light comes from, as a clock seen from above: 12 = from the back wall, 3 = from the right, 6 = from the front (the viewer), 9 = from the left' }),
        elevation_deg:nul({ type:'number', description:'height of the light: 90 = straight above, 10 = low' }),
        power_pct:nul({ type:'number', description:'absolute strength, 100 = normal (30–200)' }),
        power_change_pct:nul({ type:'number', description:'relative change: "פחות חזק ב-20%" → -20, "חזק יותר" → +20' }),
        soft:nul({ type:'string', enum:['softer', 'sharper'], description:'"צל רך יותר" → softer, "צל חד יותר" → sharper' }),
        soft_level:nul({ type:'number', description:'absolute shadow softness 1 (sharp) – 20 (very soft)' }) } }),
    } };
  const schema = { type:'object', additionalProperties:false, required:['understood', 'ops'], properties:{
    understood:{ type:'string', description:'one short sentence, in the language of the request, saying what you did' },
    ops:{ type:'array', items:op } } };

  const system = [
    'You control a 3D showroom scene of storage furniture (tilt-bin units and the stands, carts and cabinets that hold them). Turn the user\'s request into a list of actions (ops), in order.',
    CATALOGUE,
    'Ops:',
    '- add: type (+ saved_model, settings, count, name), x_cm, z_cm, rot, row. Place sensibly inside the room, not overlapping other products, with walking space between them unless asked otherwise.',
    '- move: dx_cm / dz_cm / dy_cm relative. move_to: x_cm / z_cm absolute. rotate: deg relative. rotate_to: rot absolute.',
    '- duplicate: count copies (default 1). delete. select (make it the selected product). clear: remove every product.',
    '- set: change settings of an existing product (only the settings the user mentioned; the rest null).',
    '- bins: open (true/false) bins / drawers of a product – bins.all, or a face with rows / cols, or random. "תפתח את התאים / הידיות / המגירות" = bins.',
    '- doors: open (true/false) the doors (mdoor / tech hinged doors, tena sliding doors), which = all / left / right. tambour: open (true/false) the roller shutter of tamb / mtamb.',
    '- contents: text = what is inside the bins of that product for the realistic render ("שים ברגים ירוקים" → contents "ברגים ירוקים"). The 3D model does not show contents.',
    '- room: change the room size / walls. "החדר שלי 4 על 6" = width 4, depth 6 (the first number is the width, across the front, unless the user says otherwise); keep the walls that are on and switch on any wall that products are put against.',
    '- add with wall: "על הקיר הימני", "צמוד לקיר האחורי", "על שלושה קירות" (= back, left, right – one add per wall). Several identical products on one wall = ONE add with count; "מלא את הקיר" / "על כל הקיר" / "על שלושה קירות" without a number → fill true. "מימין" for one more product = against the right wall. Height above the floor → y_cm.',
    '- ONLY WHAT BELONGS (Royi 9.12): when you add extras (furn) or equipment on your own, they must fit the kind of space – never a forklift, pallets or warehouse gear in a changing room, office, clinic or assembly room; no machines in a clinic. Few and relevant, never a showroom of the catalogue. Tilt-bin partitions and carts keep ~30 cm free from desks and other products, so the bins pull out and a cart moves freely.',
    '- Names: products, openings and obstacles may carry a name the user gave them (name). When the user refers to something by that name ("הדלת של המחסן", "העמדה של רוני"), act on that one.',
    '- opening: doors and windows in the walls (room.openings lists the ones there are). "תוסיף דלת כפולה ברוחב 1.6 בקיר השמאלי" → add, kind door, type double, wall left, width_cm 160. Sizes the user did not say stay null (the app uses the type\'s standard size). The app never places products in front of doors or windows.',
    '- obstacle: columns, pipes, gypsum walls, taps and display STEPS (room.obstacles lists them, 1-based). A step ("הגבהה", "מדרגה", "במה", "פודסט", "על הגבהה של הרצפה") is a box in the floor\'s own colour that products stand ON – for catalogue photos. To put a product on a step give its add / move_to x_cm, z_cm INSIDE the step (the app lifts it onto the top). "חלקן על הגבהה" → 2–3 steps of different heights (e.g. 10, 20, 35 cm), each a little wider / deeper than the products on it, some products on them and the rest on the floor next to / in front of them, all close together as one composition.',
    '- LOOKS: the room\'s finishes and the look of each door, window and obstacle come from Looks (below): floors, wall kinds (with their tints), styles per "<kind>.<type>" (each with its Hebrew name), and colour tints. Match the user\'s words to the Hebrew names ("רצפת בטון" → floor concrete; "קיר לבנים" → walls_look kind brick; "חלון נטוי" → window std style tilt; "דלת אלון" → door single style oak; "צינור מיזוג לאורך התקרה" → pipe axis x style hvac; "ארון חשמל" → elec; "רדיאטור ישן" → radiator style iron). Use only keys that exist in Looks. When a whole space is described ("מחסן תעשייתי", "חנות בוטיק"), choose fitting finishes yourself: e.g. warehouse → floor epoxy or concrete, walls metal / blockframe, steel I-beam columns, horizontal galvanised pipes, a tall electrical cabinet, a fire-hose cabinet; boutique → floor deck / tiles, white plain walls, oak or glazed doors, a storefront with doors.',
    '- WORDS (Hebrew, English, slang and common mis-hearings of the speech-to-text) → keys. FLOORS: אפוקסי / epoxy / רצפה תעשייתית חלקה → epoxy; בטון / בטון חשוף / בטון מוחלק / concrete / polished concrete → concrete; גומי / רצפת גומי / גומי כחול / rubber → rubber; פח מרוג / יהלום / פלטת פח / diamond plate / checker plate → diamond; דק / דק עץ / פרקט / עץ / wood / deck (בהיר → deckLight, בינוני → deckMid, כהה → deck); אריחים / קרמיקה / פורצלן / שיש / tiles / stone → tiles; רגילה / חלקה / אפורה → plain.',
    '  WALLS: לבן / טיח / צבוע / חלק / gypsum-white / plaster / painted → plain; פח / פח גלי / איסכורית / אסכורית / סנדוויץ / מתכת / corrugated / metal cladding → metal; בטון יצוק / בטון אדריכלי / ברגים בבטון / cast concrete / tie-rod → panels; בלוקים / בלוק / בלוקי בטון / blocks / cinder block / CMU → blocks; בלוקים עם עמודים / בלוקים בין קורות / מסגרת בטון → blockframe; בטון חשוף / בטון חלק / exposed concrete → concrete; לבנים / לבנים אדומות / brick / bricks → brick. "כל הקירות" / "all walls" → wall all.',
    '  DOORS (kind door): דלת / דלת רגילה / door → single; דלת כפולה / שתי כנפיים / דו כנפית / double door → double; דלת הזזה / הזזה / sliding door / patio door → sliding; מעבר / פתח / פתח בקיר / משקוף בלי דלת / קשת / archway / opening / doorway → passage (קשת / arch → style arch or stone; פסים צהובים / תעשייתי → industrial). Styles: לבנה / פאנלים / קלאסית → white; עץ / אלון → oak; אפורה כהה / שחורה / פחם / אנתרציט → charcoal; עם זכוכית / מזוגגת / glazed → glazed; תעשייתית / מתכת / יציאת חירום / fire exit → industrial; זכוכית / מזכוכית / glass → glass; חלבית / frosted → frosted.',
    '  WINDOWS (kind window): חלון / window → std; חלון נטוי / קיפ / נפתח החוצה / מנגנון נטוי / tilt / awning / top-hung → std style tilt; חלון הזזה / sliding window → std style sliding; חלון משרדים / רשת / שמשות / grid / factory window → std style industrial; ויטרינה / חלון ראווה / חזית חנות / storefront / shop window → shop (עם דלת / כניסה → style doors); חלון גבוה / חלון עליון / רצועה / צר וגבוה / קלרסטורי / טרנסום / clerestory / transom / high window → high.',
    '  OBSTACLES: עמוד / עמוד בטון / פילר / column / pillar → column (קורה / קורת I / קורת פלדה / H / I-beam / steel beam → style ibeam; פלדה → steelplates); צינור / צנרת / pipe: עומד / אנכי / יורד מהתקרה / vertical → axis y; לאורך / לרוחב / על הקיר / בתקרה / אופקי / horizontal → axis x (along the back wall) or z (along a side wall); תעלה / תעלת מיזוג / מיזוג / מזגן / duct / HVAC → style hvac; ספרינקלר / כיבוי אש אדום / sprinkler → red; חשמל / שרשורי / צינור גמיש / conduit → conduit; ניקוז / PVC / drain → pvc; נחושת / copper → copper; ברז / נקודת מים / faucet / tap → tap (ברז גינה → brass; שחור → black; חם קר / מים חמים וקרים → hotcold; מכונת כביסה / קופסת ברזים → box); קיר גבס / מחיצה / חצי קיר / קיר נמוך / drywall / partition / half wall → gypsum (עם זכוכית → glass; עם עץ / אלון למעלה → oak); מדרגות / מדרגה / במה / פודסט / הגבהה / steps / stairs / platform → step; ארון חשמל / לוח חשמל / לוח / ארון תקשורת / ארון פיקוד / electrical cabinet / breaker panel / switchboard → elec (שקוע / בקיר → panel; גבוה → tall; פיקוד → control; תשתיות / מים → utility); עמדת כיבוי / ארון כיבוי / זרנוקים / מטף / fire hose / fire cabinet / extinguisher → fire; רדיאטור / מפזר חום / תנור / חימום / radiator / heater → radiator (ישן / יצקת / קלאסי → iron; מודרני / פנל → modern).',
    '  COLOURS (tint): לבן white, שמנת cream, אפור grey, אפור בהיר lgrey, אפור כהה dgrey, אנתרציט / גרפיט / anthracite anth, שחור black, כסוף / אלומיניום / נירוסטה / silver silver, אלון / עץ / oak oak, אגוז / עץ כהה / walnut walnut, כחול blue, אדום red, צהוב yellow.',
    '- POSITIONS of doors, windows and obstacles: room.openings gives each one\'s centre_x_cm / centre_z_cm and room.obstacles their boxes, so you can place things relative to them. "ליד הדלת" / "next to the door" = 60–100 cm beside it along the same wall, outside its width; "מתחת לחלון" / "under the window" = same x / z, below its sill; "בפינה" / "in the corner" (שמאלית אחורית = x small, z small; ימנית אחורית = x near the room width, z small; קדמית = z near the depth); "באמצע הקיר" = offset null; "בין שני העמודים" = midway between their centres; "החלון השני מימין" = sort the windows of that wall and count. offset_cm is measured from the LEFT wall on the back / front walls and from the BACK wall on the side walls – convert "1 מטר מהפינה הימנית" on the back wall to offset = room width − 100 − width.',
    '- CHANGING WHAT IS THERE: "תפתח את הדלת" / "open the door" → opening set, open true (only those with can_open); "תסגור את כל החלונות" → one set per window, open false; "תעשה את הדלת אגוז" → set, tint walnut; "תחליף את הדלת לדלת זכוכית" → set, style glass (type double / sliding when needed); "תחליף את הקירות לבלוקים" → room with walls_look (keep width, depth and the walls that are on as they are); "תוריד את הרדיאטור" → obstacle remove, kind radiator; "תזיז את הארון 50 ס״מ ימינה" → obstacle set with x_cm = its centre + 50 (right = larger x, forward / toward the camera = larger z); "תגביה את התקרה ל-4 מטר" → room height_m 4. Refer to an opening or obstacle by index when there are several of that kind.',
    '- Placement of fixed elements: cabinets, fire cabinets, radiators and taps stand AGAINST a wall (z_cm = half their depth for the back wall; x_cm near 0 / the room width for the side walls); keep them clear of doors and windows; horizontal pipes run high (from_floor_cm 240–300) close to a wall; columns stand in the room on a grid, not in front of doors.',
    '- photo: a catalogue / product picture ("תמונה לקטלוג", "בתמונה 4:5", "צילום מוצר") → photo with the ratio (default 4:5) and view (default front); it frames the camera on the products and presets the render ratio. Put it LAST, after the products. For a catalogue shot also clear the scene first if the user asks for only these products, keep the room with no side walls, and use light type studio.',
    '- light: the lighting of the scene (only the fields the user mentioned; the rest null). "תאורת סטודיו משעה 5" → type studio, clock 5. "פחות חזקה ב-20%" → power_change_pct -20. "צל רך יותר" / "צל רק יותר" (a common mis-hearing of רך) → soft softer.',
    '- design: planning a WHOLE space or AREAS / ZONES – "תיצור לי מרחב / אולם / חנות / מחסן…", "תכין לי כאן מחסן לה פורטצה", "תעשה לי אזור של עמדות עם מחיצות", "תכנן לי את החדר", "תסדר את החדר", or changing such zones ("תזיז את אזור העמדות לקיר השמאלי", "עוד שתי עמדות", "בלי העגלות" when the products are in a zone). Then return ONE op design with text = the user\'s full request, and no other op. Single products ("תוסיף מחיצה", "תזיז את זה") are NOT design.',
    '- labels: the paper labels on the fronts of bins, pick bins and drawers (tilt-bin products, ארקליות, the workbench and technical-cabinet drawers). "תשים תוויות" → mode blank; "תוויות עם כיתוב" / "תכתוב על התוויות ברגים, אומים" → mode text with texts ["ברגים","אומים"] (per_label false); "בלי תוויות" → none. With mode text and no texts, the labels show what the product holds (its contents). Each product in the scene lists its labels mode.',
    '- contents also fits the kind of shop: "זו חנות ממתקים" → contents "ממתקים" on every product added (or the add\'s text field).',
    '"המתקן הזה / המוצר הזה / זה" = the selected product (target null). Products can also be named by their name, type or position ("המחיצה השנייה", "זה שליד הקיר").',
    ...(editor ? [
      'CONTEXT: the user is in the PRODUCT EDITOR, setting up ONE product before it goes into the scene (it is the selected product, if any). There is no room here: never use move / rotate / room / clear / select / duplicate / delete.',
      'Use: set (change its settings), bins, doors, tambour, contents; "add" (with type, saved_model, settings) only to switch to / pick another product to set up; "commit" = add the product being set up to the scene (count = how many times, e.g. "תוסיף שלושה כאלה לסצנה" → commit count 3).',
    ] : ['Never use commit.']),
    'Every field that is not used by an op is null. Use only the product ids listed. Do not invent things the user did not ask for.',
  ].join('\n');
  const dna = V2 && !PE2() ? await import('../lib/pe/dna/index.js') : await loadDNA();
  const schemaPE = PE2() || V2 ? dna.pe2PlannerSchemaPatch(schema) : schema;       // PE2 / VOICE2: FORTIS (and every registry family) can be added / set
  const vreg = V2 ? await import('../lib/voice/registry.js') : null, named = V2 ? [...new Set(vreg.matchFamilies(text).flatMap(m => m.ids))] : [];
  const pe2Ctx = PE2() || V2 ? `${V2 ? 'VOICE2' : 'PE2'} – families added to the catalogue above (settings in settings.<type>):\n${dna.contextFor({ types:[...new Set(['fortis', ...named])] })}\n` : '';
  const v2Rules = V2 ? '\nVOICE2 RULES: never change a number the user said – if a size / count / model they asked for is not an allowed value, keep the nearest op OUT and explain in "understood" which values exist. A count is the number of items asked (not capped by you). Never add a "room" op unless the user asked to change the room. Words of negation ("אל תוסיף", "אין צורך", "don\'t add") = no add.' + (short.length ? `\nMore products in the scene (short form, same ids – they can be targets): ${JSON.stringify(short)}` : '') + (omitted ? `\n${omitted} more products exist in the scene but are not listed here – if the user means one of them, say so in "understood" and use no op.` : '') + '\nNever add a product the user did not name; if the product is unclear or could be several products, use no add op and ask in "understood".' : '';
  const user = pe2Ctx + v2Rules + `${looks ? `Looks: ${JSON.stringify(looks)}\n` : ''}Room now: ${JSON.stringify(room)}\nLighting now: ${JSON.stringify(light)}\nSelected product id: ${selected === null ? 'none' : selected}\nProducts in the scene: ${JSON.stringify(existing)}\nSaved models per type: ${JSON.stringify(models)}\n\nRequest:\n${text}`;
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method:'POST',
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({
        model:TEXT_MODEL, temperature:0,
        response_format:{ type:'json_schema', json_schema:{ name:'scene_ops', strict:true, schema:schemaPE } },
        messages:[{ role:'system', content:system }, { role:'user', content:user }],
      }),
    });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error:j.error?.message || `OpenAI error ${r.status}` });
    const out = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    const overCap = [];
    out.ops = (out.ops || []).filter(o => OPS.includes(o.op)).slice(0, 40)
      .map(o => { const c = o.count === null || o.count === undefined ? null : Math.round(o.count);
        if (V2 && c !== null && (c < 1 || c > 12)) { overCap.push({ op:o.op, type:o.type || null, asked:c, max:12 }); return { ...o, count:c }; }   // VOICE2: reported, never clamped silently
        return { ...o, count:c === null ? null : Math.max(1, Math.min(12, c)) }; });
    if (V2) out.v2 = { version:2, omitted, short:short.length, overCap, named };
    if (PE2() || V2) {                                           // server-side: a product type / its settings must exist in the registry
      const typeOf = (o) => o.type || (([...existing, ...short].find(e => e && e.id === (o.target ?? selected)) || {}).type) || null, rejected = [];
      out.ops = out.ops.filter(o => { if (!o.settings && !o.type) return true; const t = typeOf(o); if (!t) return true;
        const v = dna.validateProduct({ type:t, settings:o.settings || {} }); if (!v.ok) rejected.push({ op:o.op, type:t, errors:v.errors }); return v.ok; });
      if (PE2()) out.pe2 = { rejected }; if (V2) out.v2.rejected = rejected;
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error:e.message });
  }
}

// ---- צילומי תדמית: a spoken request in the hero-shots drawer → a few clear actions on the shot that is on screen ----
// The app sends the shot as it is now (products with numbers, which step each stands on, left → right), the steps, the current
// choices and the families. The model only picks from those lists; it never swaps the whole family unless asked to in so many words.
async function heroShot(req, res, text) {
  const fams = Array.isArray(req.body?.families) ? req.body.families.slice(0, 40) : [], cur = req.body?.current || {};
  const shot = req.body?.shot || { products:[], steps:[] };
  const famNames = fams.map(f => String(f.name)), allVars = [...new Set(fams.flatMap(f => (f.variants || []).map(String)))];
  if (!famNames.length) return res.status(400).json({ error:'אין משפחות' });
  const PH = ['frame', 'motion', 'depth', 'street', 'light'];
  const op = { type:'object', additionalProperties:false, required:['op', 'product', 'product2', 'step', 'side', 'variant', 'camera', 'height_cm'], properties:{
    op:{ type:'string', enum:['move', 'swap', 'remove', 'add', 'step_add', 'step_remove', 'step_height', 'camera'],
      description:'move = put product N on step S (0 = the floor) and/or to a side; swap = product N and product2 change places; remove = take product N out of the shot; add = put a variant (from the CURRENT family) into the shot, on step S; step_add = one more step at the back; step_remove = remove step S (what stood on it goes to the floor); step_height = step S to height_cm; camera = move the camera' },
    product:nul({ type:'integer', description:'the number of a product in the shot (from the list)' }),
    product2:nul({ type:'integer' }),
    step:nul({ type:'integer', description:'0 = the floor, 1… = the steps from the front' }),
    side:nul({ type:'string', enum:['left', 'center', 'right'], description:'where on that step / floor, as seen from the camera' }),
    variant:nul({ type:'string', enum:allVars.length ? allVars : ['-'] }),
    camera:nul({ type:'string', enum:['closer', 'farther', 'left', 'right', 'higher', 'lower', 'auto'], description:'closer / farther, orbit left / right, higher / lower; auto = the automatic framing' }),
    height_cm:nul({ type:'integer' }) } };
  const schema = { type:'object', additionalProperties:false, required:['understood', 'question', 'ops', 'set', 'render'],
    properties:{
      understood:{ type:'string', description:'one short Hebrew sentence: what will be done' },
      question:nul({ type:'string', description:'ONLY when the request cannot be done with the lists given or is truly ambiguous (which product?): one short Hebrew question; then ops = [] and set all null' }),
      ops:{ type:'array', items:op },
      set:{ type:'object', additionalProperties:false, required:['family', 'variants', 'layout', 'ratio', 'angle', 'contents', 'contents_text', 'photographer', 'name', 'notes'], properties:{
        family:nul({ type:'string', enum:famNames, description:'ONLY when the user explicitly asks for a different product family / a new shot of another family ("תחליף ל…", "צילום חדש של…"). Putting or moving a product is NEVER a family change.' }),
        variants:nul({ type:'array', items:{ type:'string', enum:allVars.length ? allVars : ['-'] }, description:'only with family, or "only these products" – rebuilds the shot' }),
        layout:nul({ type:'string', enum:['row', 'steps', 'group'], description:'only to rebuild the whole arrangement' }),
        ratio:nul({ type:'string', enum:['4:5', '1:1', '3:2', '16:9', '9:16'] }),
        angle:nul({ type:'string', enum:['tq', 'low', 'front'] }),
        contents:nul({ type:'array', items:{ type:'string', enum:['empty', 'ind', 'med', 'tech'] }, description:'which contents to shoot (each one is a render): empty, ind = industrial, med = medical, tech = electronics. Only when asked.' }),
        contents_text:nul({ type:'string', description:'a content the user describes that is not one of the four ("ברגים צבעוניים") – in their words' }),
        photographer:nul({ type:'string', enum:PH, description:'frame = Noah Vale (symmetric, eye level, soft warm), motion = Kai Nakamura (low diagonal, dynamic), depth = Amara Diallo (close detail, shallow focus), street = Omar Khalil (low angle, real industrial space, hard daylight), light = Lena Vasquez (backlight, glow, haze)' }),
        name:nul({ type:'string' }), notes:nul({ type:'string', description:'wishes for the render that are not actions above, in English' }) } },
      render:{ type:'boolean', description:'true ONLY for an explicit request to render / shoot now: "תרנדר", "לך על זה", "תצלם", "go for it"' },
    } };
  const system = [
    'You edit a catalogue hero photo (צילום תדמית) that is already set up on screen, from a spoken request (usually Hebrew, may have transcription mistakes).',
    'The shot lists its products with numbers (left → right as seen from the camera, front step first) and which step each stands on (0 = floor), and the steps.',
    'Turn the request into ops on THAT shot. "שים את X על המדרגה" / "תעלה את X" / "תוריד את X" = move. "תחליף בין X ל-Y" = swap. "תוציא את X" = remove. "תוסיף עוד X" = add (a variant of the current family). "עוד מדרגה" = step_add. "תתקרב / תתרחק / מלמעלה / סובב שמאלה" = camera.',
    'Identify products by their label in the list ("רב תא 6" = the product whose label says 6; "הגדול" = the tallest; "השמאלי" = the first). If two fit equally, ask.',
    'NEVER change the family because a product name was said – a product name means a product IN the shot. Change family only when explicitly asked for another family or a new shot.',
    'Use set only for what was asked; everything else null. Photographers: "נוח" / Noah / "סימטרי קלאסי" = frame; "קאי" / Kai / "דינמי" = motion; "אמארה" / Amara / "תקריב" = depth; "עומר" / Omar / "במחסן אמיתי" = street; "לנה" / Lena / "אור אחורי" = light.',
    'If current.single_product is true the shot holds ONE product only (only tilt-bin units and pick bins are shot as a family): "add" / "another" means REPLACE it with that variant (op add); never put two products in it.',
    'render = true only for an explicit request to render now.',
  ].join('\n');
  const user = `The shot now: ${JSON.stringify(shot)}\nCurrent choices: ${JSON.stringify(cur)}\nFamilies and their variants: ${JSON.stringify(fams)}\nRequest: ${text}`;
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST',
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({ model:TEXT_MODEL, temperature:0, response_format:{ type:'json_schema', json_schema:{ name:'hero_shot', strict:true, schema } },
        messages:[{ role:'system', content:system }, { role:'user', content:user }] }) });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error:j.error?.message || `OpenAI error ${r.status}` });
    return res.status(200).json({ hero:JSON.parse(j.choices?.[0]?.message?.content || '{}') });
  } catch (e) { return res.status(500).json({ error:e.message }); }
}

// labels "with text": from what the user wrote goes in the product, a short name for what sits in each bin
async function labelNames(req, res, text) {
  const n = Math.max(0, Math.min(200, +req.body?.n || 0));
  const sizes = Array.isArray(req.body?.sizes) ? req.body.sizes.slice(0, n).map(v => +v || 0) : [];
  const schema = { type:'object', additionalProperties:false, required:['labels', 'shelves'], properties:{ labels:{ type:'array', items:{ type:'string' } }, shelves:{ type:'array', items:{ type:'string' } } } };
  const system = [
    'A storage product has N bins, each with a paper label. The user wrote what goes in the product (usually Hebrew).',
    'Split those items over the bins and return exactly N short label texts (see the length rule below, max 22 characters), one per bin, in bin order (labels). Bins can be tilt bins, pick bins (ארקליות) or drawers – kind tells which.',
    'If SHELVES are listed (lowest first; w x d = the shelf, gap = free height above it, mm), return one short text per shelf (shelves) saying what stands on it – heavy and bulky at the bottom, light and small higher up, each fitting its free height. Otherwise shelves = [].',
    'Each label names what is IN that bin – in the language the user wrote in (unless told otherwise). Keep the user\'s own words for an item (sizes, codes like M6). The render will put in each bin exactly what its label says, so name concrete items.',
    'Trade words: "LN" / "אלן" = Allen key (L-shaped hex key); its screws are Allen bolts = hex socket head cap screws ("ברגי אלן"). A product of Allen keys can hold the keys in some bins and the matching Allen bolts / sizes in others.',
    'An item must REALLY FIT its bin: inside_mm = inner width x height x depth of that bin (litres = its volume). A tilt bin #9 (~49 x 69 x 54 mm) takes only tiny items (pins, fuses, earplugs, small screws); #6 small ones; #2–#3 bulky ones (rolls, boxes, gloves). Never give a bin an item bigger than its inside.',
    'Arrange it like a real tidy storage wall: small items in the small (top) bins, bulky ones in the big (bottom) bins; similar items next to each other in the same row; a row reads as one category where it can.',
    'FIXED lists labels the user already wrote (same order as the bins; "" = free). Return those texts unchanged in their places. Plan the free bins around them: an item the fixed labels already cover (e.g. "כפפות S" / "כפפות M" / "כפפות L" = gloves) gets NO other bin – not even a generic one ("כפפות") – give the free bins other items from the list.',
    'Keep labels SHORT and clean: 1–2 words when there are more than 12 bins (else 1–3); one language per label (Hebrew, or a Latin code/brand alone – never mixed words like "כבלי Thunderbolt" when a plain Hebrew name exists); every label different from the others unless the bins really hold the same item; no near-duplicates (not five "כבלי מתאם X").',
    'Masks ("מסכות") in medical contents = the light-blue disposable surgical masks, unless the user named another kind (N95 / FFP2).',
    'Bigger items go to bigger bins (sizes = the label widths in mm, a proxy for bin size); neighbouring bins may repeat an item when there are more bins than items; never invent items that were not written.',
  ].join('\n');
  const he = req.body?.lang === 'he';
  const bins = Array.isArray(req.body?.bins) ? req.body.bins.slice(0, n).map(b => ({ w:+b.w || 0, row:+b.row || 0, col:+b.col || 0, ...(b.kind ? { kind:String(b.kind).slice(0, 12) } : {}), ...(b.model ? { model:+b.model } : {}), ...(b.inside_mm ? { inside_mm:(b.inside_mm || []).slice(0, 3).map(Number) } : {}), ...(b.litres ? { litres:+b.litres } : {}) })) : [];
  const shelves = Array.isArray(req.body?.shelves) ? req.body.shelves.slice(0, 30).map(x => ({ w:+x.w || 0, d:+x.d || 0, gap:+x.gap || 0 })) : [];
  const fixed = Array.isArray(req.body?.fixed) ? req.body.fixed.slice(0, n).map(t => String(t || '').slice(0, 40)) : [];
  const user = `N = ${n}\n${fixed.some(Boolean) ? `FIXED (the user's own labels, in bin order): ${JSON.stringify(fixed)}\n` : ''}Shelves (lowest first): ${JSON.stringify(shelves)}\nThe bins in order (w = label width mm ≈ bin size; row 1 = top, col 1 = left): ${JSON.stringify(bins.length ? bins : sizes)}\nWhat goes in the product: ${text}${he ? `\n(This is the app's ready-made contents "${String(req.body?.preset || '').slice(0, 30)}" – write the labels in HEBREW, naming specific items of that kind, e.g. "ברגים M6", "מחברי USB".)` : ''}`;
  try {
    const r = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST',
      headers:{ Authorization:`Bearer ${process.env.OPENAI_API_KEY}`, 'content-type':'application/json' },
      body:JSON.stringify({ model:TEXT_MODEL, temperature:0, response_format:{ type:'json_schema', json_schema:{ name:'labels', strict:true, schema } },
        messages:[{ role:'system', content:system }, { role:'user', content:user }] }) });
    const j = await r.json();
    if (!r.ok) return res.status(502).json({ error:j.error?.message || `OpenAI error ${r.status}` });
    const out = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    return res.status(200).json({ labels:(out.labels || []).slice(0, n).map(t => String(t).slice(0, 40)), shelves:(out.shelves || []).slice(0, shelves.length).map(t => String(t).slice(0, 60)) });
  } catch (e) { return res.status(500).json({ error:e.message }); }
}

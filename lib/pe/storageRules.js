// PLANNING ENGINE 2.0 – Phase 1: the candidate map (item need → product families), from the Master Brief §6.1.
// STATUS: PROPOSED. Nothing here is a rule until Royi approves a row (approved:true + who + when). The engine may SHOW the
// candidates as suggestions to check; it must never force them, and computeNeeds still uses NEED_RULE (v569) until approval.
export const RULES_VERSION = 'candidates-2026-12-15-proposed';

export const CANDIDATES = [
  { id:'small_loose', he:'ברגים / חלקים קטנים / שליפה תכופה', kinds:['small_parts'], preferred:['unit', 'arc'], alternatives:['simabin', 'fortis'], checks:['גודל פתח התא', 'משקל לתא'] },
  { id:'many_skus', he:'הרבה מק"טים קטנים, ליקוט צפוף', kinds:['small_parts', 'electronics'], preferred:['tena', 'smart', 'stand', 'wall', 'quad'], alternatives:['lf', 'fortis', 'simabin'], checks:['גישה לכל כנף / צד'] },
  { id:'electronics', he:'רכיבי אלקטרוניקה', kinds:['electronics'], preferred:['unit', 'fortis', 'simabin'], alternatives:[], checks:['ESD – רק אם נדרש ואומת, אין טענת ESD אוטומטית'] },
  { id:'medium_parts', he:'חלקים בינוניים / צורות גדולות', kinds:['small_parts', 'other'], preferred:['simabin', 'arc', 'tray'], alternatives:['fortis', 'lf'], checks:['מידת הכנסה', 'מחיצות'] },
  { id:'flat_consumables', he:'אריזות שטוחות, מתכלים, מודולים', kinds:['consumables'], preferred:['tray', 'salus', 'simatop'], alternatives:['king', 'tonon', 'lf', 'shelf'], checks:['מגש מול סל'] },
  { id:'mobile', he:'אספקה ניידת לקו / ערכות', kinds:['mobile'], preferred:['salus', 'excl', 'simabin', 'fortis'], alternatives:['king'], checks:['עומס', 'רוחב דלתות ומסלול', 'בלמים', 'יציבות'] },
  { id:'hand_tools', he:'כלי עבודה ידניים', kinds:['hand_tools'], preferred:['fortis', 'tech', 'wb'], alternatives:['arc', 'unit', 'simabin'], checks:['עומס מגירה / דלת', 'גובה הכלי'] },
  { id:'power_tools', he:'כלי עבודה חשמליים / כלים גדולים', kinds:['power_tools'], preferred:['tech', 'fortis'], alternatives:['shelf', 'lf'], checks:['סוללות ודרישות מיוחדות'] },
  { id:'cartons', he:'קרטונים וסחורה ארוזה', kinds:['boxed_goods'], preferred:['lf', 'shelf', 'king', 'tonon'], alternatives:[], checks:['עומק מדף נטו', 'מרווח בין מפלסים', 'עומס – לא מאומת'] },
  { id:'heavy_long', he:'כבד / ארוך / לא שגרתי', kinds:['heavy', 'long_items'], preferred:[], alternatives:['shelf', 'lf'], checks:['רק אם הכיוון והעומס מאומתים – אחרת פער / פתרון חיצוני'] },
  { id:'visible', he:'מלאי שצריך לראות ולהגיע מהר', kinds:[], preferred:['arc', 'tray', 'king', 'tonon'], alternatives:['unit'], checks:['אבק / סביבה'] },
  { id:'closed', he:'הגנה מאבק / גישה מבוקרת', kinds:[], preferred:['tamb', 'mtamb', 'mdoor', 'fortis'], alternatives:[], checks:['סגור ≠ אטום לאבק, נעול ≠ אחסון מוסדר'] },
  { id:'documents', he:'מסמכים / קלסרים', kinds:['documents'], preferred:['mtamb', 'mdoor'], alternatives:['shelf', 'lf'], checks:['מעטפת קלסר אמיתית, עמידה'] },
  { id:'personal', he:'ציוד אישי', kinds:['personal'], preferred:['lock'], alternatives:[], checks:['לפי מספר אנשים, לא לפי ליטרים'] },
  { id:'hazardous', he:'כימיקלים / שמנים / חומרים מסוכנים', kinds:['chemicals'], preferred:[], alternatives:[], checks:['חסום: רק פתרון מתועד ומאושר לשימוש – אחרת בדיקת מומחה'] },
  { id:'unknown', he:'לא ידוע / שונות', kinds:['other'], preferred:[], alternatives:[], checks:['לשאול מה מאוחסן ואיך'] },
].map(r => ({ ...r, status:'proposed', approved:false, approvedBy:null, approvedAt:null }));

// suggestions for one item kind – always labelled as proposed; never a decision
export function candidatesFor(kind) {
  const rows = CANDIDATES.filter(r => r.kinds.includes(kind));
  return { kind, status:rows.every(r => r.approved) && rows.length ? 'approved' : 'proposed', rows:rows.map(r => ({ id:r.id, he:r.he, preferred:r.preferred, alternatives:r.alternatives, checks:r.checks, approved:r.approved })) };
}

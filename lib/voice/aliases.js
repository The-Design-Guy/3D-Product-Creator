// VOICE ENGINE 2.0 – the names people say for each family. Not a catalogue: canonical IDs and settings come from the Product DNA
// (lib/pe/dna). Every alias carries where it comes from:
//   code  – already used by the app's prompts (api/scene.js / api/transcribe.js) – the team's own words
//   brief – named in Royi's Voice Engine 2.0 brief
//   translit – a transliteration / spacing variant of a name above (recognition help only)
// Aliases shared by two families are kept – the registry reports them as AMBIGUOUS instead of picking one.
const a = (text, source = 'code') => ({ text, source });
export const FAMILY_ALIASES = {
  unit:[a('רב תא'), a('רב-תא'), a('רבתא'), a('מגירות מתהפכות'), a('tilt bin'), a('tilt-bin unit'), a('Rav Ta', 'brief'), a('rav ta', 'translit')],
  stand:[a('מעמד'), a('מתקן'), a('מתקן חד צדדי'), a('עגלה דו צדדית'), a('מעמד רב תא'), a('stand'), a('one sided stand')],
  excl:[a('עגלת אקסקלוסיב'), a('עגלת EXCLUSIVE'), a('אקסקלוסיב'), a('exclusive cart')],
  part:[a('מחיצה'), a('מחיצת אקסקלוסיב'), a('מחיצת EXCLUSIVE'), a('partition')],
  quad:[a('מעמד 4 דפנות'), a('מעמד ארבע דפנות'), a('מגדל'), a('four sided stand')],
  wall:[a('מתלה קיר'), a('מתלי קיר'), a('מתלה לרב תא'), a('wall rack'), a('wall unit')],
  tena:[a('תא נע'), a('תא-נע דלוקס'), a('תא נע דלוקס'), a('דלוקס'), a('DELUXE'), a('gondola'), a('Ta Na', 'brief')],
  smart:[a('תא נע סמארט'), a('סמארט'), a('SMART'), a('תא נע'), a('Ta Na', 'brief')],
  tamb:[a('ארון מאובטח'), a('ארון רב תא מאובטח'), a('secured cabinet')],
  mtamb:[a('ארון תריס'), a('rolling door cabinet'), a('tambour cabinet')],
  mdoor:[a('ארון מדפים'), a('ארון 4 מדפים'), a('ארון 2 דלתות'), a('ארון'), a('two door cabinet')],
  tech:[a('ארון טכני'), a('ארון עבודה טכני'), a('ארון כחול'), a('ארון'), a('technical cabinet')],
  lock:[a('לוקר'), a('לוקר 6 תאים'), a('לוקר כפול'), a('locker'), a('two-door locker', 'brief')],
  wb:[a('שולחן עבודה'), a('שולחן טכני'), a('שולחן עבודה מאסיבי'), a('workbench'), a('technical table')],
  shelf:[a('מדפים לעומס בינוני'), a('מדף מחסן'), a('מדפים'), a('medium duty shelving'), a('shelving')],
  lf:[a('לה פורטצה'), a('LA FORTEZZA'), a('La Fortezza'), a('לה-פורטצה', 'translit')],
  arc:[a('ארקלית'), a('ארקליות'), a('אחסונית'), a('ארגז ליקוט'), a('pick bin'), a('arkalit'), a('Arkaliot', 'brief')],
  tray:[a('מגש'), a('מגשים'), a('סל'), a('סלים'), a('מגש ISO'), a('מגשי TOP'), a('טופ'), a('tray'), a('basket'), a('TOP', 'brief')],
  salus:[a('סאלוס'), a('סלוס'), a('SALUS'), a('Salus', 'brief')],
  simatop:[a('סימה'), a('סימה טופ'), a('SIMA + TOP'), a('SIMA TOP'), a('סימה עם מגשים')],
  simabin:[a('ארגזי תאים'), a('ארגזים כחולים'), a('סימה עם ארגזים'), a('סימה'), a('SIMA bins')],
  tonon:[a('טונון'), a('TONON'), a('TONON CLASSIC'), a('מדפי טונון'), a('מדפים לחדר קירור')],
  king:[a('מדפי קינג'), a('קינג'), a('מדפי רשת'), a('מדף רשת כרום'), a('KING'), a('King', 'brief')],
  fortis:[a('FORTIS', 'brief'), a('Fortis', 'brief'), a('פורטיס', 'brief'), a('פור טיס', 'translit'), a('for tis', 'translit')],
  furn:[a('ריהוט'), a('furniture')],
};
// words that are NOT a product even though they sound like one (kept out of entity matching)
export const NOT_PRODUCTS = ['עמוד'];          // "עמוד" = a shelving upright or a room column – decided by context, never a product match

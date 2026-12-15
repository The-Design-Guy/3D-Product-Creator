# HISTORGIC – נתונים טכניים חסרים לפי משפחת מוצר (להשלמה מול MEDIKUP)

נוצר אוטומטית מתוך Product DNA (`lib/pe/dna/families.js`) – PE2 Phase 1, 15.12.2026.

בכל שורה: הנתון, המיקום שלו ברישום, והמצב: **unknown** = אין נתון בכלל; **needs_review** = יש מספר, אבל לא ברור מה הוא מודד או שהוא לא מאושר.

בנוסף לטבלאות, לכל המשפחות חסרים: **מק"טים לכל תצורה, מחירים, ואילו תצורות נמכרות בפועל** (סעיף "מכירה" בכל משפחה).

## רב תא (TILT BIN) – `unit`

**מכירה:** SKU per model from the MEDIKUP list; price unknown

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.2.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.2.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| כמה התא יוצא כשהוא נפתח | `openings.tiltDepthMm` | unknown | how far a bin tilts out |
| מחיר | `sellable.items.0.price` | unknown |  |
| מחיר | `sellable.items.1.price` | unknown |  |
| מחיר | `sellable.items.2.price` | unknown |  |
| מחיר | `sellable.items.3.price` | unknown |  |
| מחיר | `sellable.items.4.price` | unknown |  |
| מחיר | `sellable.items.5.price` | unknown |  |

## מתקן חד צדדי / עגלה דו צדדית (STANDING UNIT) – `stand`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.2.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.2.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## עגלת EXCLUSIVE (EXCLUSIVE CART) – `excl`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## מחיצת EXCLUSIVE (EXCLUSIVE PARTITION) – `part`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## מעמד 4 דפנות (4-SIDED STAND) – `quad`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.2.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.2.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## מתלה קיר (WALL MOUNT UNIT) – `wall`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.2.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.2.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| עיגון לקיר וסוג קיר | `loads.wallFixing` | unknown | anchoring / wall type not specified |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## תא נע DELUXE (DELUXE GONDOLA) – `tena`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב נדרש להוצאת כנף | `openings.spreadMm` | unknown | room needed in front to slide / pull out a wing |

## תא נע SMART (SMART GONDOLA) – `smart`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב נדרש להוצאת כנף | `openings.spreadMm` | unknown |  |

## ארון מאובטח לרב תא (SECURED TILT-BIN CABINET) – `tamb`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.perCell.3.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.3.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.4.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.4.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.5.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.5.apertureMm` | unknown | the opening a part goes in through |
| מידות פנים נטו | `compartments.perCell.6.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.6.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא | `compartments.perCell.9.maxKg` | unknown | no numeric limit given – NOT unlimited |
| מידות פנים נטו | `compartments.perCell.9.innerMm` | unknown |  |
| מידות פתח ההכנסה | `compartments.perCell.9.apertureMm` | unknown | the opening a part goes in through |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| פתח התריס וגובהו | `openings.tambourMm` | unknown | tambour opening height / clearance |

## ארון תריס (ROLLING DOOR CABINET) – `mtamb`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מרווח נטו בין מדפים | `compartments.shelfClearMm` | unknown |  |
| עומק מדף נטו | `compartments.shelfDepthMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| פתח התריס וגובהו | `openings.tambourMm` | unknown |  |

## ארון 4 מדפים / 2 דלתות · SIMA הזזה (2-DOOR CABINET) – `mdoor`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מרווח נטו בין מדפים | `compartments.shelfClearMm` | unknown |  |
| עומק מדף נטו | `compartments.shelfDepthMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| רדיוס פתיחת דלת | `openings.doorSwingMm` | unknown | hinged door swing |

## ארון עבודה טכני (TECHNICAL CABINET) – `tech`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים של מגירה | `compartments.drawerInnerMm` | unknown |  |
| מרווח נטו בין מדפים | `compartments.shelfClearMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| רדיוס פתיחת דלת | `openings.doorSwingMm` | unknown |  |
| מהלך שליפת מגירה | `openings.drawerTravelMm` | unknown |  |

## לוקר 6 / 2 דלתות (LOCKER) – `lock`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.innerMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| רדיוס פתיחת דלת | `openings.doorSwingMm` | unknown |  |

## שולחן עבודה מאסיבי (HEAVY-DUTY WORKBENCH) – `wb`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים של מגירה | `compartments.drawerInnerMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| עומס על משטח העבודה | `loads.topKg` | unknown |  |
| מהלך שליפת מגירה | `openings.drawerTravelMm` | unknown |  |
| שטח עבודה נדרש מול השולחן | `openings.workingSpaceMm` | unknown |  |

## מידוף לעומס בינוני (MEDIUM-DUTY SHELVING) – `shelf`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| גובה נטו בין מפלסים | `compartments.clearHeightMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## LA FORTEZZA (LA FORTEZZA) – `lf`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מרווח נטו בין מדפים | `compartments.shelfClearMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## ארקליות (PICKING BINS) – `arc`

**מכירה:** codes from the catalogue; price unknown

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.models.1.innerMm` | needs_review (כרגע: 415x271x190) | listed as inner – top or bottom of the tapered bin unknown |
| עומס מרבי לתא | `compartments.models.1.maxKg` | unknown |  |
| מידות פנים נטו | `compartments.models.2.innerMm` | needs_review (כרגע: 265x172x191) | listed as inner – top or bottom of the tapered bin unknown |
| עומס מרבי לתא | `compartments.models.2.maxKg` | unknown |  |
| מידות פנים נטו | `compartments.models.3.innerMm` | needs_review (כרגע: 195x127x127) | listed as inner – top or bottom of the tapered bin unknown |
| עומס מרבי לתא | `compartments.models.3.maxKg` | unknown |  |
| מידות פנים נטו | `compartments.models.4.innerMm` | needs_review (כרגע: 134x80x77) | listed as inner – top or bottom of the tapered bin unknown |
| עומס מרבי לתא | `compartments.models.4.maxKg` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מחיר | `sellable.items.0.price` | unknown |  |
| מחיר | `sellable.items.1.price` | unknown |  |
| מחיר | `sellable.items.2.price` | unknown |  |
| מחיר | `sellable.items.3.price` | unknown |  |

## מגשים / סלים ISO (ISO TRAYS / BASKETS) – `tray`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.innerMm` | unknown | wall 2.5 mm is unmeasured |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מהלך שליפה | `openings.pullOutMm` | unknown |  |

## SALUS (SALUS) – `salus`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מהלך שליפת מגש | `openings.trayPullMm` | unknown |  |

## SIMA + TOP (SIMA + TOP) – `simatop`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מהלך שליפת מגש | `openings.trayPullMm` | unknown |  |

## ארגזי תאים (SIMA INDUSTRY BINS) – `simabin`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים נטו | `compartments.innerMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מהלך שליפת ארגז | `openings.binPullMm` | unknown |  |

## TONON CLASSIC (TONON CLASSIC) – `tonon`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| גובה נטו בין מפלסים | `compartments.clearHeightMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## מדפי קינג (KING WIRE SHELVING) – `king`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| גובה נטו בין מפלסים | `compartments.clearHeightMm` | unknown |  |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| מרחב פתיחה / שליפה מלפנים | `openings.clearanceFrontMm` | unknown | opening / pull-out space not measured – Phase 5 derives a draft from the model |

## FORTIS (FORTIS) – `fortis`

**מכירה:** לא ידוע אילו תצורות נמכרות, מק"טים ומחירים

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מידות פנים של מגירה | `compartments.drawerInnerMm` | unknown | clear drawer depth not supplied |
| עומס מרבי לתא / למגירה | `loads.perCompartmentKg` | unknown | no load figure in the data |
| עומס מרבי למדף | `loads.perShelfKg` | unknown |  |
| עומס כולל למוצר | `loads.totalKg` | unknown |  |
| עומס מרבי בגרסה ניידת (על גלגלים) | `loads.mobileKg` | unknown |  |
| עומס למגירה | `loads.perDrawerKg` | needs_review (כרגע: 75) | Huliot states 75 kg – NOT approved by MEDIKUP |
| מהלך שליפת מגירה | `openings.drawerTravelMm` | unknown |  |
| פתח התריס | `openings.shutterMm` | unknown |  |

## ריהוט ואביזרים (FURNITURE / PROPS) – `furn`

**מכירה:** לא למכירה (ריהוט / אביזרי סצנה)

| נתון | שדה ברישום | מצב | הערה |
|---|---|---|---|
| מרחב הזזת כיסא | `openings.chairPullOutMm` | unknown |  |


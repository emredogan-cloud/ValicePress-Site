/**
 * parts.mjs — which printed parts each product page can turn, and where the studio's
 * records keep their facts.
 *
 *   file    the STL in the product folder's `cikti/`, without the prefix that every
 *           file of the product shares (`prefix`)
 *   row     the first cell of its row in the print guide's table (`kaynak/rehber.json`):
 *           size, notes, filament and time are read from there, never typed here
 *   name    what the page calls it
 *   lies    "flat": printed on its back and hung up afterwards
 *   turn    how it is turned to us, in degrees; the light comes from the left
 *   opens   the colour version it is shown in first, where that is not the crowned one
 *   says    filament and time of this one piece, where the guide's row counts several
 *           together; every number in it has to stand in that row
 *
 * The first part is the one a page opens with. Never every part of a set: what a page
 * gets is a thinned copy, and the set itself stays in the shops.
 *
 * VP002 has no print guide table; `hold` is where its numbers are written down: a
 * file in the product folder and the words that have to stand in it.
 */
export const MODELS = [
  { slug: "love-notes-reliquary", code: "VP018", prefix: "Valice_LoveNotes_", parts: [
    { file: "CardStand", name: "Card stand", row: "Card Stand ×1", triangles: 13000 },
    { file: "NoteStand", name: "Note stand", row: "Note Stand ×2", triangles: 8000 },
    { file: "HeartTag_RoseWindow", name: "Heart tag", row: "Heart Tags ×6", lies: "flat", triangles: 7000, says: ["3.6 g", "up to 27 min"], opens: "Ivory" },
  ] },
  { slug: "eternal-rose", code: "VP016", prefix: "Valice_EternalRose_", parts: [
    { file: "FullRose", name: "Full rose", row: "01 FullRose", turn: -20 },
    { file: "Tulip", name: "Tulip", row: "03 Tulip", turn: -20 },
    { file: "Lily", name: "Lily", row: "04 Lily", turn: -20 },
  ] },
  { slug: "crown-ring-box", code: "VP017", prefix: "Valice_CrownRingBox_", parts: [
    { file: "Lid", name: "Chapel dome lid", row: "Chapel Dome Lid", triangles: 12000 },
    { file: "Tray", name: "Trinket tray", row: "Lancet Trinket Tray", triangles: 14000, turn: -34 },
  ] },
  { slug: "rose-window-hearts", code: "VP014", prefix: "Valice_RoseWindowHearts_", parts: [
    { file: "ReliquaryStand", name: "Display stand", row: "Reliquary Display Stand", triangles: 12000 },
    { file: "Cutter_03_RoseWindow_L", name: "Rose window cutter", row: "03 / 09 Rose Window (L / S)", lies: "flat", triangles: 8000, says: ["4.7 g", null] },
  ] },
  { slug: "heirloom-lockets", code: "VP023", prefix: "Valice_HeirloomLockets_", parts: [
    { file: "ReliquaryStand", name: "Display stand", row: "Reliquary Display Stand", triangles: 13000 },
    { file: "Cutter_02_PeonyCameo_L", name: "Peony cameo cutter", row: "02 / 08 Peony Cameo (L / S)", lies: "flat", triangles: 7500, says: [null, null] },
  ] },
  { slug: "spring-florals", code: "VP020", prefix: "Valice_SpringFlorals_", parts: [
    { file: "ConservatoryStand", name: "Conservatory stand", row: "Conservatory Stand", triangles: 13000 },
    { file: "Cutter_04_Blossom_L", name: "Blossom cutter", row: "04 / 10 Quatrefoil Blossom (L / S)", lies: "flat", triangles: 7500, says: ["5.2 g", null] },
  ] },
  { slug: "cathedral-clay-impressions", code: "VP019", prefix: "Valice_ClayImpressions_", parts: [
    { file: "Rack", name: "Reliquary rack", row: "Reliquary Rack", triangles: 13000, turn: -30 },
    { file: "TexturePlate_01_RoseWindow", name: "Rose window plate", row: "12 Texture Plates", lies: "flat", triangles: 13000, says: ["17–19 g", "1.9–2.3 h"] },
    { file: "CrownHandle", name: "Crown handle", row: "Crown Handle", triangles: 7000 },
  ] },
  { slug: "gothic-wedding-collection", code: "VP022", prefix: "Valice_GothicWedding_", parts: [
    { file: "CardBox_Body", name: "Card box body", row: "Card Box Body", triangles: 14000, turn: -28 },
    { file: "TableNumberArch", name: "Table number arch", row: "Table Number Arch", triangles: 12000 },
    { file: "PenRingStand", name: "Pen and ring stand", row: "Pen & Ring Stand" },
    { file: "PlaceCardHolder", name: "Place card holder", row: "Place Card Holder ×6", triangles: 6000 },
  ] },
  { slug: "gothic-gallery-frames", code: "VP021", prefix: "Valice_GalleryFrames_", parts: [
    { file: "Frame_5x7", name: "Frame for 5 × 7 in", row: "Frame 5x7", lies: "flat", triangles: 8000, turn: -26 },
    { file: "BudVase", name: "Bud vase", row: "Bud Vase", triangles: 7000 },
  ] },
  { slug: "crown-patisserie", code: "VP009", prefix: "Valice_CrownPatisserie_", parts: [
    { file: "Tower", name: "Display tower", row: "Display & Vase Tower", triangles: 14000 },
    { file: "Stamp_06_RoseWindow", name: "Rose window stamp", row: "06 Rose Window (C + S)", lies: "flat", triangles: 9000, says: ["18 g", null] },
    { file: "Cutter_03_Crown", name: "Crown cutter", row: "03 Five-Point Crown (C + S)", triangles: 5000, says: ["12 g", null] },
  ] },
  { slug: "cathedral-light", code: "VP013", prefix: "Valice_CathedralLight_", parts: [
    { file: "Lantern_Body", name: "Lantern", row: "Lantern Body (×1)", triangles: 12000, turn: -30 },
    { file: "TaperHolder", name: "Taper holder", row: "Taper Holder (×2)", triangles: 8000 },
    { file: "Votive", name: "Votive cage", row: "Votive Cage (×3)", triangles: 9000 },
  ] },
  // One swap: the panes and what lies under the lead in one translucent filament, black from there on.
  { slug: "cathedral-suncatchers", code: "VP028", prefix: "Valice_Suncatchers_", parts: [
    { file: "RoseWindow_OneSwap", name: "Rose window", lies: "flat", triangles: 15000, turn: -26, says: ["37 g", "1.3 h"], hold: ["ilan/README.txt", "Rose Window, OneSwap           37 g, 4.5 h                    37 g, 1.3 h"] },
    { file: "CatAtVespers_OneSwap", name: "Cat at Vespers", lies: "flat", triangles: 14000, turn: -26, says: ["47 g", "1.5 h"], hold: ["ilan/README.txt", "Cat at Vespers, OneSwap        48 g, 5.2 h                    47 g, 1.5 h"] },
    { file: "SillStand", name: "Windowsill stand", row: "Windowsill stand", triangles: 12000 },
  ] },
  { slug: "crown-collection", code: "VP004", prefix: "Valice_Crown_", parts: [
    { file: "04_Monument", name: "Monument", row: "04 Monument", triangles: 12000, turn: -20 },
    { file: "03_Spire", name: "Spire", row: "03 Spire", triangles: 10000, turn: -20 },
    { file: "02_Rise", name: "Rise", row: "02 Rise", triangles: 10000, turn: -20 },
    { file: "01_Seed", name: "Seed", row: "01 Seed", triangles: 10000, turn: -20 },
    { file: "05_Chalice", name: "Chalice", row: "05 Chalice", triangles: 11000, turn: -20 },
  ] },
  { slug: "crown-desk-system", code: "VP012", prefix: "Valice_CrownDesk_", parts: [
    { file: "PhoneCardSlot", name: "Phone and card slot", row: "PhoneCardSlot", triangles: 11000 },
    { file: "PenCup", name: "Pen cup", row: "PenCup", triangles: 9000 },
    { file: "BudVase", name: "Bud vase", row: "BudVase", triangles: 8000 },
    { file: "Tray", name: "Tray", row: "Tray", triangles: 8000 },
  ] },
  { slug: "crown-reliquary", code: "VP003", prefix: "Valice_CrownCharging_", parts: [
    { file: "Stand", name: "Charging stand", row: "Charging stand", triangles: 13000 },
  ] },
  { slug: "crown-atelier", code: "VP005", prefix: "Valice_CrownAtelier_", parts: [
    { file: "CathedralStand", name: "Cathedral stand", row: "Cathedral stand", triangles: 12000 },
    { file: "Cutter_07_VeinedLeaf", name: "Veined leaf cutter", row: "Lower cutters (07–12)", lies: "flat", triangles: 5000, says: ["3.3–4.7 g", "20–41 min"] },
  ] },
  { slug: "crown-easter", code: "VP015", prefix: "Valice_CrownEaster_", parts: [
    { file: "EggDisplay", name: "Egg display", row: "Egg Display & Bud Vase", triangles: 14000, turn: -26 },
    { file: "Stamp_05_SittingBunny", name: "Bunny stamp", row: "05 Sitting Bunny (C + S)", lies: "flat", triangles: 9000, says: ["12.3 g", null] },
  ] },
  { slug: "fleur-reliquary", code: "VP006", prefix: "Valice_FleurReliquary_", parts: [
    { file: "Stand", name: "Jewelry stand", row: "Stand", triangles: 13000 },
    { file: "Tray", name: "Vanity tray", row: "Tray", triangles: 9000 },
  ] },
  { slug: "cathedral-pair", code: "VP007", prefix: "Valice_CathedralPair_", parts: [
    { file: "BookendRightVase", name: "Bookend with bud vase", row: "Bookend, right (vase)", triangles: 13000 },
    { file: "PageHolder", name: "Page holder", row: "Page holder", triangles: 6000 },
  ] },
  { slug: "spire-crest", code: "VP008", prefix: "Valice_SpireCrest_", parts: [
    { file: "SucculentPlanter", name: "Succulent planter", row: "Succulent planter", triangles: 13000, turn: -20 },
    { file: "SelfWateringOuter", name: "Self-watering planter", row: "Self-watering outer", triangles: 13000 },
  ] },
  { slug: "crown-pet-atelier", code: "VP010", prefix: "Valice_CrownPetAtelier_", parts: [
    { file: "BowlStand_M", name: "Bowl stand, medium", row: "Bowl Stand M", triangles: 13000, turn: -20 },
    { file: "WallValet", name: "Wall valet", row: "Wall Valet", lies: "flat", triangles: 7500 },
  ] },
  { slug: "tidal-arch", code: "VP002", prefix: "Valice_", parts: [
    { file: "TidalArch_CollectionI", name: "Tidal Arch", triangles: 14000, says: ["184 g", "20 h"], hold: ["ilan/KOLEKSIYON_ILAN_METINLERI.md", "About 184 g of filament; about 20 h"] },
  ] },
  { slug: "ridge-line", code: "VP002", prefix: "Valice_", parts: [
    { file: "RidgeLine_CollectionI", name: "Ridge Line", triangles: 14000, says: ["191 g", "20 h"], hold: ["ilan/KOLEKSIYON_ILAN_METINLERI.md", "About 191 g of filament; about 20 h"] },
  ] },
  { slug: "fluted-desk-organizer", code: "VP002", prefix: "Valice_", parts: [
    { file: "FlutedDeskOrganizer", name: "Fluted Desk Organizer", triangles: 9000, says: ["175 g", "20 h"], hold: ["ilan/ILAN_METINLERI.md", "About 175 g of filament"] },
  ] },
];

/** The filament colours of the studio's own renders. */
export const FILAMENT = { ivory: "#efe5d0", gold: "#c8973b", red: "#a51c26", sage: "#7f9474", black: "#26272c", amber: "#f5a30a", blue: "#1f56d2" };

/** What the page calls the colour versions the files come in, the one it opens with first. */
export const VERSION_NAME = {
  GoldCrown: "Gold crown",
  Gilded: "Gilded",
  GoldRim: "Gold rim",
  GoldTop: "Gold top",
  GoldRelief: "Gold relief",
  Crimson: "Crimson",
  CrimsonGoldTips: "Crimson, gold tips",
  Ivory: "Ivory",
  IvoryGoldTips: "Ivory, gold tips",
  Gold: "Gold",
  OneSwap: "One swap",
};

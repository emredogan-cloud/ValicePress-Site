/**
 * sets.mjs — how each product stands on the shelves of /studio: the whole set in use, as
 * our own renders arrange it. The places come from the product's scene file
 * (`kaynak/sahneler.json`), so nothing about a set is typed here twice.
 *
 *   code     the product folder
 *   scene    which scene of its file (`file`, where a product has several)
 *   turn     turns the whole arrangement, in degrees; the light comes from the left
 *   without  leaves pieces out, by their name in the scene file
 *   move     [name, dx, dy (away from us), dz] puts pieces elsewhere, in millimetres;
 *            the ledge is 260 mm deep
 *   add      pieces of another product: { code, scene, only, move: [dx, dy, dz] }
 *   flip     pieces whose file has them inside out
 *   hangs    its rearmost piece hangs on the wall, so the set moves back to it
 *   goods    printed goods, built in goods.mjs instead
 */
const EARRINGS = /^(kil_|kupe)/;

export const SETS = {
  "love-notes-reliquary": { code: "VP018", scene: "01_kahraman" },
  "crown-ring-box": { code: "VP017", scene: "01_kahraman" },
  "gothic-wedding-collection": { code: "VP022", scene: "07_seffaf", move: [[/^(kalem|alyans)/, 6, 34], [/^yer/, 22, 44], [/^(kemer|masa)/, 50, -8]] },
  "fleur-reliquary": { code: "VP006", scene: "01_kahraman", turn: -8 },
  "crown-collection": { code: "VP004", scene: "10_gilded" },
  "spire-crest": { code: "VP008", scene: "01_kahraman" },
  // The five flowers, in the smallest vase of the Crown Collection.
  "eternal-rose": { code: "VP016", scene: "06_seffaf", without: [/^spire/], move: [[/./, 0, 0, -80]], add: [{ code: "VP004", scene: "10_gilded", only: /^01_Seed/, move: [216, 10, 0] }] },
  "cathedral-light": { code: "VP013", scene: "07_seffaf" },
  "cathedral-suncatchers": { code: "VP028", scene: "site_01", hangs: true },
  "gothic-gallery-frames": { code: "VP021", scene: "01_kahraman", move: [[/^(vz|tup|sap|cicek)/, -4, 84], [/^(fr|tb|pr)5x7/, 0, -26]] },
  "crown-desk-system": { code: "VP012", scene: "01_kahraman" },
  "cathedral-pair": { code: "VP007", scene: "01_kahraman", move: [["tutucu_fildisi", 0, 26]], flip: ["zambak_cicek"] },
  "crown-reliquary": { code: "VP003", scene: "01_kahraman", without: [/^telefon/], turn: -14 },
  "tidal-arch": { code: "VP002", file: "koleksiyon_sahneler.json", scene: "A_01_kahraman" },
  "ridge-line": { code: "VP002", file: "koleksiyon_sahneler.json", scene: "B_01_kahraman" },
  "fluted-desk-organizer": { code: "VP002", scene: "01_kahraman" },
  "crown-atelier": { code: "VP005", file: "sahneler_crown.json", scene: "crown_07_seffaf", turn: -14 },
  "rose-window-hearts": { code: "VP014", scene: "01_kahraman", without: [EARRINGS], turn: -14 },
  "spring-florals": { code: "VP020", scene: "01_kahraman", without: [EARRINGS], turn: -14 },
  "heirloom-lockets": { code: "VP023", scene: "01_kahraman", without: [EARRINGS], turn: -14 },
  "cathedral-clay-impressions": { code: "VP019", scene: "06_seffaf", turn: -14 },
  "crown-patisserie": { code: "VP009", scene: "01_kahraman", without: [/^cookie_0[12]/], move: [[/^cookie/, 0, 8]] },
  "crown-easter": { code: "VP015", scene: "01_kahraman", without: [/^ck/] },
  "crown-pet-atelier": { code: "VP010", scene: "01_kahraman", without: ["studio_wall"], hangs: true, move: [[/^(stand|bowl)/, -48, 0]] },
  "lily-arch": { goods: true },
  "rose-window": { goods: true },
  "cathedral-library": { goods: true },
  "crown-vase": { goods: true },
  "cathedral-botanicals": { goods: true },
  "monogram-mug": { goods: true },
};

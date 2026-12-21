// S6 — contrôles par type : chaque clé d'opération pointe vers un compte PCN de même nature que le compte actuel
// (charge ↔ Charge, produit ↔ Produit, actif ↔ Actif, passif ↔ Passif), et chaque sous-compte est postable sous un parent existant.
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const tbl = fs.readFileSync(path.join(dossier, "73-cles-operation.jsx"), "utf8");
const seed = fs.readFileSync(path.join(dossier, "72-plan-comptable-pcn.jsx"), "utf8");
const LIGNES = new Function("return " + tbl.match(/const CLES_OPERATION = (\[[\s\S]*?\n\]);/)[1])();
const PCN = {};
for (const m of seed.matchAll(/\{ code: "([^"]+)", name: "[^"]*", type: "([^"]+)", parent: (null|"[^"]+"), postable: (true|false) \}/g))
  PCN[m[1]] = { type: m[2], parent: m[3] === "null" ? null : m[3].slice(1, -1), postable: m[4] === "true" };
const attendu = (actuel) => {
  const c = String(actuel)[0];
  if (c === "6") return "Charge";
  if (c === "7") return "Produit";
  if (c === "1") return "Passif|Capitaux propres";
  if (c === "2" || c === "3") return "Actif";
  return null; // 4 et 5 : mixtes, pas de contrôle de type
};
// Exceptions documentées (non des erreurs) :
//  178 : taxe déductible sur achats = actif au PCN (le plan actuel la range en classe 1).
//  6022 : variante « stock d'animaux » (382, actif) à côté de la charge (7020) : le type dépend de la nature.
//  709 : rabais obtenus sur achats = contre-compte de charges (PCN Charge) ; le plan actuel le range en produit.
//  619 : rabais accordés = contre-compte de ventes (PCN Produit) ; le plan actuel le range en charge.
const EXCEPTIONS_TYPE = new Set(["178", "6022", "709", "619"]);
let fails = 0, verifies = 0, ignores = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
for (const l of LIGNES) {
  if (!l.pcn) continue;
  const cibles = typeof l.pcn === "object" ? Object.values(l.pcn) : [l.pcn];
  const type = attendu(l.actuel);
  for (const code of cibles) {
    const p = PCN[code];
    if (!p) { ignores++; continue; }
    verifies++;
    if (type && !EXCEPTIONS_TYPE.has(String(l.actuel))) check(type.split("|").includes(p.type), `type : actuel ${l.actuel} (${type}) → PCN ${code} (${p.type}) [${l.cle}]`);
    check(p.postable, `compte PCN non postable : ${code} [${l.cle}]`);
  }
}
// Subdivisions : parent existant, et parent non postable dès qu'il a des enfants.
for (const [code, p] of Object.entries(PCN)) {
  if (!p.parent) continue;
  check(PCN[p.parent] !== undefined, `sous-compte ${code} sous un parent absent de la nomenclature (${p.parent})`);
  if (PCN[p.parent]) check(PCN[p.parent].postable === false, `parent ${p.parent} postable alors qu'il a le sous-compte ${code}`);
}
console.log(`cibles contrôlées : ${verifies} ; non vérifiées (absentes de la seed, cas traités par les tests de la clé) : ${ignores}`);
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

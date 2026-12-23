// Test du seed du Plan comptable national (PCN) — src/72-plan-comptable-pcn.jsx
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "src", "72-plan-comptable-pcn.jsx"), "utf8");
const m = src.match(/const PLAN_COMPTABLE_PCN = (\[[\s\S]*?\n\]);/);
if (!m) { console.log("fails=1 : tableau introuvable"); process.exit(1); }
const PLAN = new Function("return " + m[1])();
const EN_ATTENTE = new Function("return " + src.match(/const PCN_POINTS_EN_ATTENTE = (\[[\s\S]*?\n\]);/)[1])();
let fails = 0;
const check = (cond, msg) => { if (!cond) { fails++; console.log("ECHEC : " + msg); } };
const codes = PLAN.map((c) => c.code);
const set = new Set(codes);
check(set.size === codes.length, "codes en double");
check(PLAN.every((c) => /^[1-7]\d{1,4}$/.test(c.code)), "code hors classes 1 à 7 (classe 9 exclue)");
check(PLAN.every((c) => ["Actif", "Passif", "Capitaux propres", "Produit", "Charge"].includes(c.type)), "type inconnu");
check(PLAN.every((c) => c.name && c.name.length >= 3), "intitulé vide");
check(PLAN.every((c) => !/\s\d{4,5}\.\s/.test(c.name)), "intitulé contenant un sous-compte fusionné");
for (const c of PLAN) {
  if (c.parent === null) continue;
  check(set.has(c.parent), "parent absent pour " + c.code);
  check(c.code.startsWith(c.parent) && c.parent.length < c.code.length, "parent incohérent pour " + c.code);
}
for (const c of PLAN.filter((x) => x.code.length === 4)) check(c.parent !== null, "subdivision à 4 chiffres sans parent : " + c.code);
for (const c of PLAN) {
  const enfants = PLAN.some((o) => o.parent === c.code);
  check(c.postable === !enfants, "postable incohérent pour " + c.code);
}
const sens = (code, type) => {
  const k = code[0];
  if (k === "6") return type === "Produit";
  if (k === "7") return type === "Charge";
  if (k === "4") return type === "Passif";
  if (k === "1" || k === "2" || k === "3") return type === "Actif";
  return true;
};
check(PLAN.every((c) => sens(c.code, c.type) || c.code === "68" || c.code === "78" || c.code === "76" || c.code === "59" || c.code[0] === "5"), "type non conforme à la classe");
const attendus = { "101": "Actif", "1111": "Actif", "178": "Actif", "405": "Passif", "611": "Produit", "6111": "Produit", "707": "Charge", "7344": "Charge", "7473": "Charge" };
for (const [code, type] of Object.entries(attendus)) {
  const c = PLAN.find((x) => x.code === code);
  check(c && c.type === type, "compte attendu absent ou mal typé : " + code);
}
for (const code of ["445", "4456", "179", "311", "3113", "66", "9011"]) check(!set.has(code), "code qui ne doit pas être dans le seed : " + code);
check(EN_ATTENTE.length >= 4, "points en attente non listés");
check(PLAN.length >= 300, "seed trop court : " + PLAN.length);
// v429 : 7 comptes de la nomenclature officielle (texte OCPAH) qui manquaient au plan, tous sous un parent existant.
const OFFICIELS_V429 = { "20084": "2008", "20085": "2008", "20086": "2008", "75102": "7510", "75103": "7510", "75104": "7510", "75152": "7515" };
for (const [code, parent] of Object.entries(OFFICIELS_V429)) {
  const c = PLAN.find((x) => x.code === code);
  check(!!c && c.parent === parent && c.postable === true, "compte officiel v429 absent ou mal rattaché : " + code);
}
console.log("comptes : " + PLAN.length + " — fails=" + fails);
console.log(fails === 0 ? "TOUT PASSE" : "ECHECS");
process.exit(fails ? 1 : 0);

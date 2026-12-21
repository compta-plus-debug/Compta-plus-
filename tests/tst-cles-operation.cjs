// Test des clés logiques d'opération — src/73-cles-operation.jsx
// Contrôles : complétude (tout code de compte utilisé dans src/ a une ligne), cohérence PCN (toute cible
// existe dans la nomenclature ou est un sous-compte créable sous un compte existant), statuts, aucune
// écriture PCN pour un statut non tranché.
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const lire = (f) => fs.readFileSync(path.join(dossier, f), "utf8");
const cles = lire("73-cles-operation.jsx");
const pcnSrc = lire("72-plan-comptable-pcn.jsx");
const LIGNES = new Function("return " + cles.match(/const CLES_OPERATION = (\[[\s\S]*?\n\]);/)[1])();
const PLAN = new Function("return " + pcnSrc.match(/const PLAN_COMPTABLE_PCN = (\[[\s\S]*?\n\]);/)[1])();
const pcnCodes = new Set(PLAN.map((c) => c.code));
let fails = 0;
const check = (cond, msg) => { if (!cond) { fails++; console.log("ECHEC : " + msg); } };
const STATUTS = ["exact", "selon_nature", "selon_devise", "selon_solde", "selon_fonction", "sous_compte_a_creer", "a_trancher", "hors_nomenclature"];

// 1. structure
check(LIGNES.length >= 100, "table trop courte : " + LIGNES.length);
for (const l of LIGNES) {
  check(/^\d{2,5}$/.test(l.actuel), "code actuel invalide : " + l.actuel);
  check(STATUTS.includes(l.statut), "statut inconnu pour " + l.actuel + " : " + l.statut);
  check(l.libelle && l.libelle.length > 2, "libellé vide pour " + l.actuel);
  check(l.note && l.note.length > 2, "note vide pour " + l.actuel);
}
const actuels = LIGNES.map((l) => l.actuel);
const actuelsSansUsage = LIGNES.filter((l) => !l.usage).map((l) => l.actuel);
check(new Set(actuelsSansUsage).size === actuelsSansUsage.length, "code actuel en double dans la table (hors clés d'usage)");
const cleUnique = LIGNES.filter((l) => !l.legacy);
check(new Set(cleUnique.map((l) => l.cle)).size === cleUnique.length, "clé logique non unique (hors anciens codes)");

// 2. cohérence PCN
const parentExiste = (code) => { for (let n = code.length - 1; n >= 2; n--) if (pcnCodes.has(code.slice(0, n))) return true; return false; };
for (const l of LIGNES) {
  const cibles = l.pcn === null ? [] : typeof l.pcn === "object" ? Object.values(l.pcn) : [l.pcn];
  if (l.statut === "hors_nomenclature") check(l.pcn === null, "hors nomenclature avec cible : " + l.actuel);
  if (l.statut === "exact") check(cibles.length === 1 && pcnCodes.has(cibles[0]), "exact sans compte PCN existant : " + l.actuel + " → " + cibles);
  if (l.statut.startsWith("selon_")) check(cibles.length >= 2 && cibles.every((c) => pcnCodes.has(c)), "variante sans compte PCN existant : " + l.actuel);
  if (l.statut === "sous_compte_a_creer") check(cibles.length === 1 && !pcnCodes.has(cibles[0]) && parentExiste(cibles[0]), "sous-compte à créer sans parent existant : " + l.actuel + " → " + cibles);
  if (l.statut === "a_trancher") check(cibles.every((c) => pcnCodes.has(c) || parentExiste(c)), "cible proposée inexistante : " + l.actuel + " → " + cibles);
  for (const c of cibles) check(/^[1-7]\d{1,4}$/.test(c), "cible hors classes 1 à 7 : " + c + " pour " + l.actuel);
}


// 2bis. cible postable : une écriture ne va jamais sur un compte de regroupement (postable: false)
const postable = (code) => { const c = PLAN.find((x) => x.code === code); return c ? c.postable : null; };
for (const l of LIGNES) {
  const cibles = l.pcn === null ? [] : typeof l.pcn === "object" ? Object.values(l.pcn) : [l.pcn];
  if (l.statut === "exact" || l.statut.startsWith("selon_")) for (const c of cibles) check(postable(c) === true, "cible non postable (groupe) : " + l.actuel + " → " + c);
  if (l.statut === "sous_compte_a_creer") for (const c of cibles) check(postable(c.slice(0, -1)) !== null || parentExiste(c), "parent introuvable pour " + c);
  if (l.statut === "a_trancher") for (const c of cibles) if (pcnCodes.has(c)) check(postable(c) === true, "proposition non postable : " + l.actuel + " → " + c);
}

// 3. complétude : codes de compte cités dans src/ (hors fichier de table et du seed)
const codesSrc = new Set();
const motif = /(?:account|acc|compte|debit|credit|code|cleCompte)\s*[:=]\s*"(\d{2,5})"|\[\s*"(\d{2,5})"\s*\]|\{\s*code:\s*"(\d{2,5})"/g;
for (const f of fs.readdirSync(dossier).filter((x) => /\.jsx?$/.test(x) && !/^7[23]-/.test(x))) {
  const t = lire(f);
  let m; while ((m = motif.exec(t))) codesSrc.add(m[1] || m[2] || m[3]);
}
const absents = [...codesSrc].filter((c) => !actuels.includes(c));
check(absents.length === 0, "codes cités dans src/ sans ligne de la table : " + absents.join(", "));
console.log("codes cités dans src/ : " + codesSrc.size + " ; lignes : " + LIGNES.length);
console.log("comptes PCN : " + PLAN.length + " ; à trancher : " + LIGNES.filter((l) => l.statut === "a_trancher").length + " ; à créer : " + LIGNES.filter((l) => l.statut === "sous_compte_a_creer").length);
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

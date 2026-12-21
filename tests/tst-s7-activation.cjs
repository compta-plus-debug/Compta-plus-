// S7 — activation du PCN : le choix charge le plan PCN (comptes postables), garde les comptes personnalisés
// et réaffecte les produits existants aux comptes PCN.
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "src", "38-administration-stock-et-sauvegardes.jsx"), "utf8");
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
check(/if \(cible === "pcn"\)/.test(src), "le choix PCN ne charge pas le plan");
check(/PLAN_COMPTABLE_PCN\.filter\(\(c\) => c\.postable\)/.test(src), "le plan chargé ne se limite pas aux comptes postables");
check(/DEFAULT_ACCOUNTS\.some/.test(src), "les comptes personnalisés ne sont pas conservés");
check(/setPlanComptableCourant\("pcn"\)/.test(src), "la résolution PCN n'est pas activée avant la réaffectation des produits");
check(/compteOperation\("prestations_services"\)/.test(src) && /compteOperation\("ventes_marchandises"/.test(src), "produits non réaffectés");
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

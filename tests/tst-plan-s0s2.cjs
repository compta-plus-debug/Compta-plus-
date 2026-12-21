// Plan comptable de l'entreprise (S0 + S2) : plan actuel restauré, clés de taxe, verrouillage.
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "..", "src");
const lire = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const fichiers = fs.readdirSync(dir).filter((f) => f.endsWith(".jsx") && f !== "72-plan-comptable-pcn.jsx");
let fails = 0;
const check = (cond, msg) => { if (!cond) { fails++; console.log("ECHEC : " + msg); } };
const c07 = lire("07-constantes-metier.jsx");
const bloc = c07.match(/const DEFAULT_ACCOUNTS = \[([\s\S]*?)\n\];/)[1];
check(/code: "445", name: "Taxe collectée sur ventes \(TCA\)", type: "Passif"/.test(bloc), "445 absent du plan actuel par défaut (intitulé d'origine)");
check(/code: "4456", name: "Taxe déductible sur achats \(TCA\)", type: "Actif"/.test(bloc), "4456 absent du plan actuel par défaut (intitulé d'origine)");
check(!/code: "405"|code: "178"/.test(bloc), "405 ou 178 présent dans le plan actuel par défaut");
check(/planComptable: "actuel"/.test(c07), "réglage planComptable absent des paramètres par défaut");
check(/taxAccount: "445"/.test(c07), "taxAccount par défaut doit être 445 (plan actuel)");
check(/const PCN_DISPONIBLE = false;/.test(c07), "PCN_DISPONIBLE doit rester à false tant que S3 à S7 ne sont pas livrés");
check(/const cleTaxeCollectee = \(\) => \(_planComptableCourant === "pcn" \? "405" : "445"\);/.test(c07), "clé de taxe collectée incorrecte");
check(/const cleTaxeDeductible = \(\) => \(_planComptableCourant === "pcn" \? "178" : "4456"\);/.test(c07), "clé de taxe déductible incorrecte");
const c12 = lire("12-application-principale.jsx");
check(/planComptable: "actuel"/.test(c12) && /setPlanComptableCourant\(settings\.planComptable\)/.test(c12), "migration ou rappel du plan absent de l'application principale");
check(!/taxAccount === "445"\) r = \{ \.\.\.r, taxAccount: "405"/.test(c12), "ancienne migration 445 -> 405 encore présente");
const c38 = lire("38-administration-stock-et-sauvegardes.jsx");
check(/function PlanComptablePanel\(/.test(c38) && /verrouillé : des écritures existent/.test(c38), "panneau du plan absent ou sans verrouillage");
const c39 = lire("39-administration-module.jsx");
check(/<PlanComptablePanel /.test(c39), "panneau du plan non affiché dans l'administration");
check(!/<select value=\{taxForm\.taxAccount\}/.test(c39), "le choix libre du compte de taxe est encore proposé");
const interdits = [/account: "405"/, /account: "178"/, /\["405"\]/, /\["178"\]/, /push\("405"\)/];
for (const f of fichiers) {
  const s = lire(f);
  for (const re of interdits) check(!re.test(s), f + " : compte de taxe en dur " + re);
}
console.log("fichiers analysés : " + fichiers.length + " — fails=" + fails);
console.log(fails === 0 ? "TOUT PASSE" : "ECHECS");
process.exit(fails ? 1 : 0);

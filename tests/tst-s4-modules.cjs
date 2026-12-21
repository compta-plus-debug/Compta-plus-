// S4 (fin) — modules caisse, créances, chèques, achats, stock, calculs, écrans, inventaire, paie :
// plus aucun code de compte en dur dans les écritures, sauf les points connus listés ci-dessous.
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const modules = ["20-cheques.jsx", "21-caisse-et-banque.jsx", "24-achats.jsx", "25-stock.jsx", "26-creances-et-clients.jsx",
  "27-paie.jsx", "29-gestion-calculs.jsx", "30-gestion-documents.jsx", "32-gestion-ecrans.jsx"];
const CODES = /"(530|512|5112|411|419|409|401|370|607|6037|658|706|707)"/;
// Exceptions connues et volontaires (à traiter avant S7) :
//  - listes de création de comptes (définitions de comptes à ajouter au plan) ;
const EXCEPTIONS = [/\{ code: "/, /Pertes sur stocks \(péremption/];
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
for (const f of modules) {
  const lignes = fs.readFileSync(path.join(dossier, f), "utf8").split("\n");
  lignes.forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return;
    if (!CODES.test(l.replace(/codeAffiche\("\d+"\)/g, ""))) return; // codeAffiche : libellé seulement
    if (EXCEPTIONS.some((r) => r.test(l))) return;
    check(false, `${f}:${i + 1} code en dur : ${l.trim().slice(0, 120)}`);
  });
}
for (const f of modules) check(/compteOperation/.test(fs.readFileSync(path.join(dossier, f), "utf8")), f + " sans compteOperation");
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

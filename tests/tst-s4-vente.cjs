// S4c — module Ventes (src/23) : comptes de vente, caisse, banque, clients, chèques via les clés.
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const src = fs.readFileSync(path.join(dossier, "23-vente.jsx"), "utf8");
const cles = fs.readFileSync(path.join(dossier, "73-cles-operation.jsx"), "utf8");
const LIGNES = new Function("return " + cles.match(/const CLES_OPERATION = (\[[\s\S]*?\n\]);/)[1])();
const actuelDe = (cle) => { const l = LIGNES.find((x) => x.cle === cle && !x.legacy); return l ? l.actuel : null; };
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
const attendus = { stock_marchandises: "370", achats_marchandises: "607", cout_marchandises_vendues: "6037", dons: "6238", banque: "512", caisse: "530", cheques_a_encaisser: "5112", clients: "411", clients_avances: "4191", prestations_services: "706", ventes_marchandises: "707" };
for (const [cle, code] of Object.entries(attendus)) check(actuelDe(cle) === code, cle + " ≠ " + code);
const corps = src.split("\n").filter((l) => !l.trim().startsWith("//") && !/^\s*\/\//.test(l)).join("\n").replace(/codeAffiche\("\d+"\)/g, ""); // codeAffiche : libellé seulement
check(!/"(512|530|5112|411|419|706|707|370|607|6037|6238)"/.test(corps), "code de vente en dur restant dans src/23");
check(/compteOperation\("cheques_a_encaisser"\)/.test(src), "chèques non branchés");
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

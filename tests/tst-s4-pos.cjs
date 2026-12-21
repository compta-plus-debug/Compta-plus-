// S4a — import POS : les comptes d'écriture passent par les clés logiques (src/31).
// Contrôle : sur le plan actuel, les codes résolus sont exactement ceux d'avant (512, 411, 530, 707).
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const src31 = fs.readFileSync(path.join(dossier, "31-gestion-import-caisse.jsx"), "utf8");
const cles = fs.readFileSync(path.join(dossier, "73-cles-operation.jsx"), "utf8");
const LIGNES = new Function("return " + cles.match(/const CLES_OPERATION = (\[[\s\S]*?\n\]);/)[1])();
const actuel = (cle, variante) => { const l = LIGNES.find((x) => x.cle === cle && !x.legacy); return l ? l.actuel : null; };
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
check(actuel("banque") === "512", "banque ≠ 512");
check(actuel("clients", "haiti") === "411", "clients ≠ 411");
check(actuel("caisse") === "530", "caisse ≠ 530");
check(actuel("ventes_marchandises", "haiti") === "707", "ventes_marchandises ≠ 707");
const zone = src31.slice(src31.indexOf("function posPayAccountFor"), src31.indexOf("function posBuildImport"));
check(!/"(512|411|530)"/.test(zone), "codes en dur encore présents dans posPayAccountFor");
check(!/revenueAccount \|\| "707"/.test(src31), "707 en dur encore présent dans posBuildImport");
check(/compteOperation/.test(src31), "compteOperation non utilisé dans src/31");
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

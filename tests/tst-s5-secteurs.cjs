// S5 — modules sectoriels et administration : écritures branchées sur les clés d'opération.
// Points volontairement non résolus (à trancher, listés dans le LISEZ) : provisions pour risques (151, 6815, 7815),
// report d'ouverture (108), dotations aux amortissements selon la fonction (6811), créations de comptes.
const fs = require("fs");
const path = require("path");
const dossier = path.join(__dirname, "..", "src");
const fichiers = fs.readdirSync(dossier).filter((f) => /^(1[3-9]|[2-6][0-9]|3[89])-.*\.jsx$/.test(f));
const CODES = /account: "(\d{3,4})"/;
const EXCEPTIONS = [/\{ code: "/, /"6811"|"151"|"6815"|"7815"|"108"/, /\{ actuel: /];
let fails = 0;
const check = (c, m) => { if (!c) { fails++; console.log("ECHEC : " + m); } };
for (const f of fichiers) {
  const lignes = fs.readFileSync(path.join(dossier, f), "utf8").split("\n");
  lignes.forEach((l, i) => {
    if (/^\s*\/\//.test(l)) return;
    if (!CODES.test(l)) return;
    if (EXCEPTIONS.some((r) => r.test(l))) return;
    check(false, `${f}:${i + 1} code en dur : ${l.trim().slice(0, 110)}`);
  });
}
console.log(`modules analysés : ${fichiers.length}`);
console.log(fails === 0 ? "TOUT PASSE — fails=0" : "fails=" + fails);
process.exit(fails ? 1 : 0);

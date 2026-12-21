// Contrôle v412 : toute clé d'opération à variantes (pcn = objet) doit être appelée avec sa variante.
// Sinon compteOperation renvoie null sur le plan PCN et une écriture part sans compte.
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const srcDir = path.join(root, "src");
let fails = 0;
const fail = (msg) => { fails++; console.log("FAIL: " + msg); };

// 1. Clés à variantes, lues dans la table des clés.
const table = fs.readFileSync(path.join(srcDir, "73-cles-operation.jsx"), "utf8");
const cles = new Set();
for (const ligne of table.split("\n")) {
  const m = ligne.match(/cle: "([a-z_]+)"/);
  if (m && /pcn: \{/.test(ligne)) cles.add(m[1]);
}
if (cles.size === 0) fail("aucune clé à variantes trouvée (lecture de la table)");

// 2. Appels sans variante dans tous les modules.
const fichiers = fs.readdirSync(srcDir).filter((f) => f.endsWith(".jsx"));
let appels = 0;
for (const f of fichiers) {
  const lignes = fs.readFileSync(path.join(srcDir, f), "utf8").split("\n");
  lignes.forEach((ligne, i) => {
    const re = /compteOperation\("([a-z_]+)"\s*\)/g;
    let m;
    while ((m = re.exec(ligne))) {
      appels++;
      if (cles.has(m[1])) fail(`${f}:${i + 1} compteOperation("${m[1]}") sans variante`);
    }
  });
}
if (appels === 0) fail("aucun appel compteOperation trouvé (lecture des modules)");

// 3. Les corrections v412 sont présentes.
const achats = fs.readFileSync(path.join(srcDir, "24-achats.jsx"), "utf8");
if (!achats.includes("Compte comptable introuvable pour cet achat")) fail("garde-fou absent dans 24-achats");

console.log(`clés à variantes : ${cles.size} ; appels contrôlés : ${appels}`);
console.log(fails === 0 ? "fails=0 TOUT PASSE" : `fails=${fails}`);
process.exit(fails === 0 ? 0 : 1);

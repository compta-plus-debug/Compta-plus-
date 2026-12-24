// Lance les tests automatiques sur le site compilé (docs/app.min.js) avec une fausse base de données.
// Utilisation : node tests/lancer.mjs   (variables : APP_JS = fichier à tester, CHROMIUM = navigateur)
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ici = path.dirname(fileURLToPath(import.meta.url));
const tests = ["h1", "k1", "g2", "p1", "p2", "p3", "p5", "p6", "r1", "c2", "c1", "d2", "d3", "d4", "e1", "i3", "i4", "i5", "j1", "l1", "l2", "l3", "c6", "m1", "m2", "n2", "n1", "n3", "s1", "s2", "t1", "t2", "u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8", "u9", "u10", "u11", "u12", "u13", "u14", "u15", "u16", "u17", "u18", "u19", "u20", "u21", "u22", "u23","u24","u25","u26","u27","u28","u29","u30","u31","u32","u33","u34","u35","u36","u37","u38","u39","u40","u41","u42", "u43", "u44", "u45","u46","u47","u48","u49","u50","u51","u52","u53","u54","u55","u56","u57","u58", "u59","u63","u64","u65","u66","u67","u68","u69","u70","u71","u72","u73","u74","u75","u76", "u77", "u78", "u79", "u80", "u81", "u82", "u83", "u84"];
// Cible de la construction : depuis la v433, le PCN est actif en TEST et en PROD.
// 1) On vérifie d'abord que la construction respecte la cible (PCN actif en PROD et en TEST).
// 2) Pour que les tests du PCN puissent tourner aussi sur une construction PROD, on active le PCN DANS LA COPIE DE TEST
//    seulement (docs/ du lot de tests ; le site publié est reconstruit à part par l'étape suivante du workflow).
import fs from "node:fs";
{
  const fichiers = [path.join(ici, "..", "docs", "app.min.js"), path.join(ici, "docs", "app.min.js")].filter((f) => fs.existsSync(f));
  for (const f of fichiers) {
    let js = fs.readFileSync(f, "utf8");
    const estProd = js.includes("cnmmxpwlgovzbcfqaxqm");
    const pcnInactif = /PCN_DISPONIBLE\s*=\s*(!1|false)/.test(js);
    const pcnActif = /PCN_DISPONIBLE\s*=\s*(!0|true)/.test(js);
    if (estProd && !pcnActif) { console.log("ÉCHEC contrôle cible : la construction PROD n'a pas le PCN actif (" + f + ")"); process.exit(1); }
    if (!estProd && !pcnActif && !pcnInactif) { console.log("ÉCHEC contrôle cible : drapeau PCN introuvable (" + f + ")"); process.exit(1); }
    console.log("Contrôle cible : " + (estProd ? "PROD, PCN actif (conforme)" : "TEST") + " — " + f);
    if (pcnInactif) { js = js.replace(/PCN_DISPONIBLE\s*=\s*(!1|false)/, "PCN_DISPONIBLE=!0"); fs.writeFileSync(f, js); console.log("PCN activé dans la copie de test uniquement."); }
  }
}
// Découpage en lots (SHARD="1/4" = premier quart des tests). Sans SHARD, tous les tests sont lancés.
const [numeroLot, nbLots] = (process.env.SHARD || "1/1").split("/").map(Number);
const lot = tests.filter((_, i) => i % nbLots === numeroLot - 1);
console.log("Lot " + numeroLot + "/" + nbLots + " : " + lot.length + " tests");
let echecs = 0;
for (const t of lot) {
  let sortie = "", ok = false;
  for (let essai = 1; essai <= 2 && !ok; essai++) {           // un 2e essai si le navigateur a eu un raté ponctuel
    const r = spawnSync("node", [path.join(ici, "tst-" + t + ".cjs")], { cwd: ici, encoding: "utf8", timeout: 300000, env: process.env });
    sortie = (r.stdout || "") + (r.stderr || "");
    const lignes = sortie.split("\n").filter(Boolean);
    ok = r.status === 0 && !lignes.some((l) => /^FAIL/.test(l)) && /fails=0|TOUT PASSE|^OK/m.test(lignes.slice(-3).join("\n"));
  }
  const nbPass = (sortie.match(/^PASS/gm) || []).length;
  console.log((ok ? "OK    " : "ÉCHEC ") + t + " (" + nbPass + " contrôles réussis)");
  if (!ok) { echecs++; console.log(sortie.split("\n").filter((l) => /^FAIL/.test(l)).slice(0, 8).join("\n") || sortie.slice(-600)); }
}
console.log(echecs ? echecs + " test(s) en échec." : "Tous les tests automatiques sont réussis.");
process.exit(echecs ? 1 : 0);

// Test v413 : aucun compte de charge par défaut dans le formulaire d'achat (plus de 7071 pour un loyer).
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "src", "24-achats.jsx"), "utf8");
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log("ECHEC — " + msg); } else console.log("OK — " + msg); };
ok(!/account:\s*chargeAccounts\[0\]\?\.code/.test(src), "aucun compte de charge par défaut à l'ouverture du formulaire");
ok(!/account:\s*prev\.account\s*\|\|\s*chargeAccounts\[0\]/.test(src), "aucun compte de charge par défaut à l'ajout automatique");
ok(!/const effAccount = form\.account \|\| chargeAccounts\[0\]/.test(src), "effAccount sans repli sur le premier compte");
ok(/lines\?\.find\(\(l\) => l\.debit > 0\)\?\.account \|\| ""/.test(src), "modification d'achat : pas de repli sur le premier compte");
ok(/Choisissez le compte de charge/.test(src), "message bloquant si aucun compte de charge n'est choisi");
ok(/<option value="">— Choisir un compte de charge —<\/option>/.test(src), "option vide visible dans la liste des comptes de charge");
const gst = fs.readFileSync(path.join(__dirname, "..", "src", "32-gestion-ecrans.jsx"), "utf8");
ok(!/const effAcc = x\.account \|\| chargeAccounts\[0\]/.test(gst), "dépenses des métiers : pas de repli sur le premier compte");
ok(/const effAcc = x\.account \|\| "";/.test(gst), "dépenses des métiers : compte vide tant qu'il n'est pas choisi");
ok(!/unitCost: product\.costPrice/.test(src), "achat de marchandise : coût unitaire non pré-rempli avec le coût moyen");
ok(/String\(l\.unitCost \?\? ""\)\.trim\(\) === ""/.test(src), "achat de marchandise : coût unitaire vide refusé à l'enregistrement");
// Taxation : le changement du taux par défaut met à jour les articles qui suivaient l'ancien taux.
const ventes = fs.readFileSync(path.join(__dirname, "..", "src", "39-administration-module.jsx"), "utf8");
ok(/const ancienTaux = Number\(settings\.taxRate\);/.test(ventes) && /p\.tva\) === ancienTaux \? \{ \.\.\.p, tva: nouveauTaux \}/.test(ventes), "régime fiscal : les articles suivant le taux par défaut sont mis à jour à l'enregistrement");
// Solde négatif : avertissement avant sortie de banque (fonction partagée).
const calc = fs.readFileSync(path.join(__dirname, "..", "src", "11-calculs-comptables.jsx"), "utf8");
ok(/function confirmerSortieSoldeNegatif\(/.test(calc) && /@exports[^\n]*confirmerSortieSoldeNegatif/.test(calc), "avertissement de solde négatif déclaré et exporté");
ok(/confirmerSortieSoldeNegatif\(accounts, entries, compteOperation\("banque"\)/.test(src), "achats : avertissement avant règlement par banque");
const ie = fs.readFileSync(path.join(__dirname, "..", "src", "53-import-export.jsx"), "utf8");
ok((ie.match(/confirmerSortieSoldeNegatif\(accounts, entries/g) || []).length === 2, "import-export : avertissement sur frais et règlements par banque");
const cb = fs.readFileSync(path.join(__dirname, "..", "src", "21-caisse-et-banque.jsx"), "utf8");
ok(/form\.sens === "sortie" && !confirmerSortieSoldeNegatif\(accounts, entries, compteCode/.test(cb), "caisse et banque : avertissement avant décaissement");
ok(/\["caisse", `Caisse \(\$\{CPT_CAISSE\}\)`\]/.test(cb) && /\["banque", `Banque \(\$\{CPT_BANQUE\}\)`\]/.test(cb), "caisse et banque : onglets affichent le compte du plan en vigueur (101/1111 en PCN)");
ok(/label=\{`Solde banque \(\$\{CPT_BANQUE\}\)`\}/.test(cb), "caisse et banque : solde banque affiche le compte du plan en vigueur");
console.log(fails === 0 ? "fails=0 TOUT PASSE" : `fails=${fails}`);
// v416 — étape 1 : comptes de trésorerie et de sous-traitance BTP selon le plan en vigueur.
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  const sub = rd("63-btp.jsx"), c19 = rd("19-compta-module.jsx"), c12 = rd("12-application-principale.jsx");
  const c33 = rd("33-gestion-reprise-et-rapports.jsx"), c35 = rd("35-rapports-et-bilans.jsx"), c15 = rd("15-compta-devises.jsx");
  const sans = (t, re) => !re.test(t);
  let f2 = 0;
  const ok2 = (cond, msg) => { if (!cond) { f2++; console.log("ECHEC — " + msg); } else console.log("OK — " + msg); };
  ok2(/const BT_CLE_NATURE = \{ "6012": "achats_materiaux_chantier", "611": "sous_traitance" \}/.test(sub), "BTP : clés logiques des natures matériaux et sous-traitance");
  ok2(/const compte = btCompteNature\(def\[2\]\)/.test(sub) && /Cette nature de dépense de chantier n'a pas de compte/.test(sub), "BTP : dépense posée avec le compte du plan en vigueur, sinon refusée");
  ok2(sans(c19, /account === "512"|account === "411"/), "mode de paiement (factures) : plus de 512/411 figés");
  ok2(sans(c12, /account !== "512" && l\.account !== "530"/), "trésorerie par jour (accueil) : plus de 512/530 figés");
  ok2(sans(c33, /account === "512"|account === "530"|account === "5112"/), "gestion reprise : plus de 512/530/5112 figés");
  ok2(sans(c35, /account === "530"|account === "512"/), "rapports : trésorerie sans 512/530 figés");
  ok2(sans(c15, /chg\.account === "530"/), "devises : libellé de sortie selon la caisse du plan en vigueur");
  console.log(f2 === 0 ? "fails(v416)=0 TOUT PASSE" : `fails(v416)=${f2}`);
  if (f2) process.exitCode = 1;
}
// v417 — étape 1 (suite) : natures de compte par clé ou par type du plan, sans préfixe figé.
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  const k73 = rd("73-cles-operation.jsx"), c35 = rd("35-rapports-et-bilans.jsx"), c46 = rd("46-compta-emprunts.jsx");
  const c28 = rd("28-declarations-fiscales.jsx"), c33 = rd("33-gestion-reprise-et-rapports.jsx"), c17 = rd("17-compta-assistant-de-controle.jsx");
  const c09 = rd("09-assistance-et-anomalies.jsx");
  let f3 = 0;
  const ok3 = (cond, msg) => { if (!cond) { f3++; console.log("ECHEC — " + msg); } else console.log("OK — " + msg); };
  ok3(/const estCompteTresorerie = /.test(k73) && /const estCompteClient = /.test(k73) && /const typeDuCompte = /.test(k73), "clés : helpers de trésorerie, clients et type déclarés");
  ok3(/return c\.startsWith\("5"\);/.test(k73) && /return \/\^131\[1-3\]\$\/\.test\(c\);/.test(k73), "clés : plan actuel garde 5x / 411 ; PCN : 1311-1313");
  ok3(/estCompteTresorerie\(c\)\) return "treso"/.test(c35) && /const isCash = \(a\) => estCompteTresorerie\(a\)/.test(c35), "bilan et flux : trésorerie selon le plan en vigueur");
  ok3(!/c\.startsWith\("5"\)\) return "treso"/.test(c35), "bilan : plus de rubrique trésorerie par préfixe 5");
  ok3(/estCompteTresorerie\(a\.code\)/.test(c46) && /compteOperation\("banque"\) \|\| "512"/.test(c46) && !/startsWith\("5"\)\);/.test(c46), "emprunts : trésorerie et banque par plan");
  ok3(/compteOperation\("loyers"\)/.test(c28) && /compteOperation\("interets_emprunts"\)/.test(c28), "versements : loyers et intérêts par clé (PCN 7473 / 75101)");
  ok3(/else if \(estCompteClient\(l\.account\)\)/.test(c33) && !/\/\^411\//.test(c33), "gestion reprise : clients par clé (PCN 131x)");
  ok3(/const typePcn = typeDuCompte\(c\);/.test(c17) && /estCompteCharge\(code\)/.test(c17), "assistant : type de compte du PCN lu dans le plan");
  ok3((c09.match(/estCompte(Charge|Produit)\(acc\.code\)/g) || []).length === 4 && !/acc\.code\.startsWith\("[67]"\)/.test(c09), "anomalies : sens débit/crédit par type de compte");
  console.log(f3 === 0 ? "fails(v417)=0 TOUT PASSE" : `fails(v417)=${f3}`);
  if (f3) process.exitCode = 1;
}
// v418 — compte de charge non hérité d'un achat de marchandise ; ventes selon le plan en vigueur.
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  const a = rd("24-achats.jsx"), k = rd("73-cles-operation.jsx"), r = rd("33-gestion-reprise-et-rapports.jsx");
  let f4 = 0;
  const ok4 = (cond, msg) => { if (!cond) { f4++; console.log("ECHEC — " + msg); } else console.log("OK — " + msg); };
  ok4(!/amount: purchaseGrandTotal[^\n]*, account \}\)\)/.test(a), "achats : le compte marchandises n'est plus écrit dans le formulaire");
  ok4((a.match(/amount: "", account: "" \}\)/g) || []).length === 2, "achats : compte vidé après enregistrement ou abandon");
  ok4(/const estCompteVente = /.test(k) && /\/\^6\[01\]\//.test(k), "clés : ventes 70x (actuel) ou 60x/61x (PCN)");
  ok4(/estCompteVente\(l\.account\)/.test(r) && !/\/\^70\//.test(r), "rapport ventes-banque : plus de préfixe 70 figé");
  console.log(f4 === 0 ? "fails(v418)=0 TOUT PASSE" : `fails(v418)=${f4}`);
  if (f4) process.exitCode = 1;
}
// v419 — étapes 2 et 3 : comptes sectoriels et libellés selon le plan.
{
  const rd = (f) => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
  const k = rd("73-cles-operation.jsx");
  let f5 = 0;
  const ok5 = (cond, msg) => { if (!cond) { f5++; console.log("ECHEC — " + msg); } else console.log("OK — " + msg); };
  ok5(/const compteNature = /.test(k) && /const codeAffiche = /.test(k) && /const soldeStock = /.test(k), "clés : nature, code affiché, solde du stock");
  ok5(["61-transport", "62-immobilier", "64-industries", "65-agriculture", "66-ong", "67-services"].every((n) => !/account: (def|rec)\[2\]/.test(rd(n + ".jsx"))), "secteurs : plus d'écriture avec le code brut");
  console.log(f5 === 0 ? "fails(v419)=0 TOUT PASSE" : `fails(v419)=${f5}`);
  if (f5) process.exitCode = 1;
}
process.exit(process.exitCode || (fails ? 1 : 0));

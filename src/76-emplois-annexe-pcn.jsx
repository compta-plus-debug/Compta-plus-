// ═══ MODULE ═══
// @module Sources et emplois de fonds, tableau des amortissements et annexe (PCN)
// @depends useState, useMemo, fmt, loansTotals, todayStr, pcnExercices, pcnEtatResultat
// @exports EmploisPcnView, AnnexePcnView, pcnEmplois, pcnImmobilisations, pcnAnnexe, pcnEmploisRows, pcnImmoRows, pcnAnnexeRows
// ═══ FIN DE L'EN-TÊTE ═══
// v437 — Lecture seule des écritures, sauf le texte libre de l'annexe (réglage « annexePcn »).
const annR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const annBase = (code) => String(code).split(".")[0];
const annTypeDe = (accounts, code) => { const a = (accounts || []).find((x) => x.code === code); return a ? a.type : ""; };
const annNom = (accounts, code) => { const a = (accounts || []).find((x) => x.code === code); return a ? a.name : code; };
const estAmort = (c) => c.startsWith("39") && !c.startsWith("397");
const estImmo = (c) => c.startsWith("3") && !c.startsWith("39");
const estLongTerme = (c) => c.startsWith("42") || c.startsWith("50");
const CLOTURE_ANN = /^Clôture de l'exercice au /;

// Découpe les écritures d'un exercice : soldes au début (ouvertures comprises) et mouvements de la période.
// Écartées : les clôtures, et les paires écriture / contrepassation entièrement comprises dans la période.
function annPeriode(entries, ex) {
  const liste = entries || [];
  const clotures = new Set(liste.filter((e) => CLOTURE_ANN.test(String(e.label || ""))).map((e) => e.id));
  const dans = (e) => !(ex.from && !(e.date > ex.from)) && !(ex.to && !(e.date <= ex.to));
  const utiles = liste.filter((e) => !clotures.has(e.id) && !clotures.has(e.reversalOf));
  const parId = new Map(utiles.map((e) => [e.id, e]));
  const annulees = new Set();
  utiles.forEach((e) => { const o = e.reversalOf && parId.get(e.reversalOf); if (o && dans(o) && dans(e)) { annulees.add(o.id); annulees.add(e.id); } });
  const ouverture = [], mouvements = [];
  utiles.forEach((e) => {
    if (annulees.has(e.id)) return;
    if ((ex.from && e.date <= ex.from) || (e.kind === "ouverture" && dans(e))) ouverture.push(e);
    else if (dans(e)) mouvements.push(e);
  });
  return { ouverture, mouvements };
}
function annSoldes(liste) {
  const s = {};
  liste.forEach((e) => (e.lines || []).forEach((l) => { s[l.account] = annR2((s[l.account] || 0) + Number(l.debit || 0) - Number(l.credit || 0)); }));
  return s;
}
const ANN_GROUPES = [
  ["Terrains", (c) => c.startsWith("33")], ["Immeubles", (c) => c.startsWith("34")], ["Équipements", (c) => c.startsWith("35")],
  ["Matériel de bureau", (c) => c.startsWith("36")], ["Immobilisations incorporelles", (c) => c.startsWith("37")],
  ["Titres, dépôts et autres valeurs actives", (c) => /^3[0128]/.test(c)],
];
const annGroupe = (c) => (ANN_GROUPES.find((g) => g[1](c)) || ["Autres immobilisations"])[0];

// État de sources et d'emplois de fonds. La variation du fonds de roulement (A - B) est recoupée avec le bilan.
function pcnEmplois(accounts, entries, ex) {
  const { ouverture, mouvements } = annPeriode(entries, ex);
  const t = { dotations: 0, sorties: 0, capital: 0, retraits: 0, emprunts: 0, remboursements: 0, autresFonds: 0, dividendes: 0 };
  const acquis = {};
  mouvements.forEach((e) => {
    const lignes = e.lines || [];
    let dImmo = 0, cImmo = 0, dAm = 0, cAm = 0, premier = "";
    lignes.forEach((l) => {
      const c = annBase(l.account), d = Number(l.debit || 0), cr = Number(l.credit || 0), type = annTypeDe(accounts, l.account);
      if (type === "Actif" && estImmo(c)) { dImmo += d; cImmo += cr; if (d > 0 && !premier) premier = annGroupe(c); }
      else if (estAmort(c)) { dAm += d; cAm += cr; }
      else if (estLongTerme(c) && (type === "Passif" || type === "Actif")) { t.emprunts += cr; t.remboursements += d; }
      else if (type === "Capitaux propres") {
        if (c.startsWith("54")) { t.capital += cr; t.retraits += d; } else { t.autresFonds += cr; t.dividendes += d; }
      }
    });
    const virement = Math.min(dImmo, cImmo); // reclassement d'une immobilisation à une autre
    if (dImmo - virement > 0.004) acquis[premier] = annR2((acquis[premier] || 0) + dImmo - virement);
    const sortie = cImmo - virement;
    if (sortie > 0.004) { t.sorties += sortie - dAm; t.dotations += cAm; } else t.dotations += cAm - dAm;
  });
  // Un transfert entre comptes d'une même famille (capital, emprunts) n'est ni une source ni un emploi.
  const net = (a, b) => { const v = Math.min(t[a], t[b]); t[a] -= v; t[b] -= v; };
  net("capital", "retraits"); net("autresFonds", "dividendes");
  Object.keys(t).forEach((k) => { t[k] = annR2(t[k]); });
  const res = pcnEtatResultat(accounts, entries, ex);
  const gain = annR2(mouvements.reduce((s, e) => s + (e.lines || []).reduce((u, l) => u + (/^[67]85/.test(annBase(l.account)) ? Number(l.credit || 0) - Number(l.debit || 0) : 0), 0), 0));
  const exploitation = annR2(res.t.net - gain + t.dotations);
  const sources = [["Bénéfice net", res.t.net], ["Amortissements (frais sans sortie de fonds)", t.dotations]];
  if (gain) sources.push(["Moins : résultat des cessions (compris dans le prix de cession)", -gain]);
  const autresSources = [["Cessions d'immobilisations", annR2(t.sorties + gain)], ["Émission d'actions et apports", t.capital], ["Emprunts à long terme", t.emprunts], ["Autres apports aux fonds propres", t.autresFonds]].filter((x) => x[1]);
  const emplois = [...Object.keys(acquis).map((g) => ["Acquisition — " + g.toLowerCase(), acquis[g]]), ["Dividendes et prélèvements sur les bénéfices", t.dividendes], ["Retraits de capital", t.retraits], ["Remboursement d'emprunts", t.remboursements]].filter((x) => x[1]);
  const A = annR2(exploitation + autresSources.reduce((s, x) => s + x[1], 0));
  const B = annR2(emplois.reduce((s, x) => s + x[1], 0));
  // Fonds de roulement : tous les comptes de bilan à court terme (ni immobilisations, ni long terme, ni capitaux).
  const courtTerme = (soldes) => annR2(Object.keys(soldes).reduce((s, code) => {
    const c = annBase(code), type = annTypeDe(accounts, code);
    const ct = (type === "Actif" && !estImmo(c) && !estAmort(c) && !estLongTerme(c)) || (type === "Passif" && !estLongTerme(c) && !estAmort(c));
    return ct ? s + soldes[code] : s;
  }, 0));
  const frDebut = courtTerme(annSoldes(ouverture)), frFin = courtTerme(annSoldes([...ouverture, ...mouvements]));
  const variation = annR2(A - B);
  return { sources, autresSources, emplois, exploitation, A, B, variation, frDebut, frFin, ecart: annR2(frFin - frDebut - variation) };
}
function pcnEmploisRows(r) {
  return [["PROVENANCE DES FONDS", ""], ...r.sources.map((x) => [x[0], fmt(x[1])]), ["Fonds provenant de l'exploitation", fmt(r.exploitation)],
    ...r.autresSources.map((x) => [x[0], fmt(x[1])]), ["Total de la provenance des fonds (A)", fmt(r.A)],
    ["UTILISATION DES FONDS", ""], ...r.emplois.map((x) => [x[0], fmt(x[1])]), ["Total de l'utilisation des fonds (B)", fmt(r.B)],
    ["Augmentation (diminution) du fonds de roulement (C = A - B)", fmt(r.variation)],
    ["Fonds de roulement au début", fmt(r.frDebut)], ["Fonds de roulement à la fin", fmt(r.frFin)]];
}

// État de l'actif immobilisé et tableau des amortissements, d'après les comptes.
function pcnImmobilisations(accounts, entries, ex) {
  const { ouverture, mouvements } = annPeriode(entries, ex);
  const debut = annSoldes(ouverture);
  const bouge = {};
  mouvements.forEach((e) => (e.lines || []).forEach((l) => {
    const b = bouge[l.account] || (bouge[l.account] = { d: 0, c: 0 });
    b.d = annR2(b.d + Number(l.debit || 0)); b.c = annR2(b.c + Number(l.credit || 0));
  }));
  const codes = [...new Set([...Object.keys(debut), ...Object.keys(bouge)])].sort();
  const brut = codes.filter((c) => estImmo(annBase(c)) && annTypeDe(accounts, c) === "Actif").map((code) => {
    const a = debut[code] || 0, b = bouge[code] || { d: 0, c: 0 };
    return { code, name: annNom(accounts, code), groupe: annGroupe(annBase(code)), debut: a, plus: b.d, moins: b.c, fin: annR2(a + b.d - b.c) };
  }).filter((x) => x.debut || x.plus || x.moins);
  const amort = codes.filter((c) => estAmort(annBase(c))).map((code) => {
    const a = annR2(-(debut[code] || 0)), b = bouge[code] || { d: 0, c: 0 };
    return { code, name: annNom(accounts, code), groupe: annBase(code).startsWith("398") ? "Autres valeurs actives et incorporelles" : "Immobilisations corporelles", debut: a, plus: b.c, moins: b.d, fin: annR2(a + b.c - b.d) };
  }).filter((x) => x.debut || x.plus || x.moins);
  const somme = (l, k) => annR2(l.reduce((s, x) => s + x[k], 0));
  const tot = (l) => ({ debut: somme(l, "debut"), plus: somme(l, "plus"), moins: somme(l, "moins"), fin: somme(l, "fin") });
  const totalBrut = tot(brut), totalAmort = tot(amort);
  return { brut, amort, totalBrut, totalAmort, net: annR2(totalBrut.fin - totalAmort.fin) };
}
function pcnImmoRows(lignes, total) {
  const groupes = [...new Set(lignes.map((x) => x.groupe))];
  const cel = (x) => [fmt(x.debut), fmt(x.plus), fmt(x.moins), fmt(x.fin)];
  return [...groupes.flatMap((g) => [[g.toUpperCase(), "", "", "", ""], ...lignes.filter((x) => x.groupe === g).map((x) => [x.code + " — " + x.name, ...cel(x)])]), ["Total", ...cel(total)]];
}

// Éléments de l'annexe (liste du PCN) non couverts par les tableaux. « auto » : ce que Compta+ sait ; le reste se saisit.
const PCN_ANNEXE_ITEMS = [
  ["derogations", "1. Dérogations aux règles et méthodes (motif et effet)"], ["evaluation", "2. Modes d'évaluation appliqués"],
  ["amortMethodes", "4. Méthodes de calcul des amortissements"], ["reevaluation", "5. Valeurs réévaluées"], ["creditBail", "6. Engagements de crédit-bail"],
  ["echeances", "7. Échéances des créances et des dettes"], ["suretes", "8. Dettes garanties par des sûretés réelles"],
  ["regularisation", "9. Frais d'établissement, comptes de régularisation, écarts de conversion, éléments extraordinaires"],
  ["interets", "10. Intérêts inclus dans le coût des immobilisations"], ["stocksMarche", "11. Écart entre valeur comptable et prix du marché des stocks"],
  ["horsBilan", "12. Engagements financiers hors bilan"], ["participations", "13. Sociétés détenues à plus de 10 %"],
  ["actionsEmises", "14. Actions émises pendant l'exercice (nombre, valeur nominale)"], ["avancesDirigeants", "15. Avances et crédits aux dirigeants"],
  ["titres", "16. Parts bénéficiaires, obligations convertibles, titres similaires"], ["capital", "17. Composition du capital (nombre et valeur des actions)"],
  ["effectif", "18. Effectif moyen par catégorie"], ["remunerations", "19. Rémunérations et pensions des dirigeants"],
];
function pcnAnnexe({ accounts, entries, settings, ex, assets, loans, employees }) {
  const { ouverture, mouvements } = annPeriode(entries, ex);
  const soldes = annSoldes([...ouverture, ...mouvements]);
  const solde = (re) => annR2(Object.keys(soldes).reduce((s, c) => (re.test(annBase(c)) ? s + soldes[c] : s), 0));
  const res = pcnEtatResultat(accounts, entries, ex);
  const auto = {};
  auto.evaluation = "Coûts historiques. Stocks : " + (settings.stockValuationMethod === "actif" ? "inscrits à l'actif, coût moyen pondéré." : "achats passés en charges.") +
    " Disponibilités en devises au cours de clôture, écarts au résultat ; écarts latents sur créances et dettes estimés, non comptabilisés.";
  const biens = (assets || []).filter((a) => !a.cededAt);
  if (biens.length) auto.amortMethodes = biens.map((a) => a.name + " : " + (a.method === "degressif" ? "dégressif, taux " + annR2(a.degressiveRate * 100) + " %" : "linéaire sur " + a.usefulLifeYears + " an(s)") + ", valeur d'origine " + fmt(a.originalValue)).join(" ; ") + ".";
  const fin = ex.to || todayStr();
  const lt = loansTotals((loans || []).filter((l) => !l.date || l.date <= fin), fin);
  const treso = /^1[01]/;
  const parts = [];
  const creances = annR2(Object.keys(soldes).reduce((s, c) => (annTypeDe(accounts, c) === "Actif" && /^1[2-9]/.test(annBase(c)) && !treso.test(annBase(c)) ? s + soldes[c] : s), 0));
  const dettes = annR2(-Object.keys(soldes).reduce((s, c) => (annTypeDe(accounts, c) === "Passif" && /^4/.test(annBase(c)) && !annBase(c).startsWith("42") ? s + soldes[c] : s), 0));
  if (creances) parts.push("Créances à court terme : " + fmt(creances));
  if (dettes) parts.push("Dettes d'exploitation : " + fmt(dettes));
  if (!ex.to && lt.remaining > 0) parts.push("Emprunts : " + fmt(lt.remaining) + ", dont " + fmt(lt.dueWithinYear) + " à moins d'un an");
  else if (solde(/^(42|50)/)) parts.push("Emprunts et dettes à long terme : " + fmt(-solde(/^(42|50)/)));
  if (parts.length) auto.echeances = parts.join(" ; ") + ".";
  const reg = [["Frais d'établissement", solde(/^371/)], ["Frais payés d'avance", solde(/^18/)], ["Charges à payer", -solde(/^48/)],
    ["Revenus extraordinaires", res.t.extraRevenus], ["Pertes extraordinaires", res.t.extraPertes]].filter((x) => x[1]);
  if (reg.length) auto.regularisation = reg.map((x) => x[0] + " : " + fmt(x[1])).join(" ; ") + ".";
  if (!ex.to && (employees || []).length) auto.effectif = (employees || []).length + " employé(s) enregistré(s) à ce jour (moyenne et catégories à préciser).";
  const textes = ((settings.annexePcn || {})[annCle(ex)]) || {};
  return PCN_ANNEXE_ITEMS.map(([cle, titre]) => ({ cle, titre, auto: auto[cle] || "", texte: textes[cle] || "" }));
}
// La clé suit le DÉBUT de l'exercice : elle ne change pas lorsqu'on le clôture.
const annCle = (ex) => "apres-" + (ex.from || "debut");
const pcnAnnexeRows = (items) => items.map((x) => [x.titre, [x.auto, x.texte].filter(Boolean).join("\n") || "Non renseigné"]);

function AnnChoix({ exercices, ex, setChoix }) {
  return (
    <select value={ex.key} onChange={(e) => setChoix(e.target.value)} data-testid="ann-exercice" className="border rounded px-2 py-1 text-sm mb-3 no-print" style={{ borderColor: "#DDD6C4" }}>
      {exercices.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
    </select>
  );
}
function EmploisPcnView({ accounts, entries, choix, setChoix }) {
  const exercices = useMemo(() => pcnExercices(entries), [entries]);
  const ex = exercices.find((e) => e.key === choix) || exercices[0];
  const r = pcnEmplois(accounts, entries, ex);
  return (
    <div className="bg-white rounded-lg p-6" style={{ border: "1px solid #E4DFD1" }} data-testid="emplois">
      <div className="text-sm font-semibold mb-2" style={{ color: "#152238" }}>État de sources et d'emplois de fonds — {ex.label}</div>
      <AnnChoix exercices={exercices} ex={ex} setChoix={setChoix} />
      {Math.abs(r.ecart) > 0.004 && <div className="text-xs p-2 rounded mb-2" data-testid="emplois-ecart" style={{ background: "#FBEAE5", color: "#A6432F" }}>Écart de {fmt(r.ecart)} avec la variation du fonds de roulement au bilan : signalez-le avant de diffuser cet état.</div>}
      <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>
        {pcnEmploisRows(r).map((l, i) => (
          <tr key={i} style={{ borderTop: "1px solid #EEE9DA", background: /^(PROVENANCE|UTILISATION|Total|Augmentation)/.test(l[0]) ? "#FAF8F1" : "transparent" }}>
            <td className="py-1.5 px-3" style={{ color: "#152238" }}>{l[0]}</td><td className="py-1.5 px-3 text-right tabular">{l[1]}</td>
          </tr>
        ))}
      </tbody></table></div>
    </div>
  );
}
function AnnexePcnView({ accounts, entries, settings, setSettings, canEdit, assets, loans, employees, choix, setChoix }) {
  const exercices = useMemo(() => pcnExercices(entries), [entries]);
  const ex = exercices.find((e) => e.key === choix) || exercices[0];
  const items = pcnAnnexe({ accounts, entries, settings, ex, assets, loans, employees });
  const immo = pcnImmobilisations(accounts, entries, ex);
  const ecrire = (cle, v) => setSettings((prev) => ({ ...prev, annexePcn: { ...(prev.annexePcn || {}), [annCle(ex)]: { ...((prev.annexePcn || {})[annCle(ex)] || {}), [cle]: v.slice(0, 1500) } } }));
  const tableau = (titre, colonnes, lignes, total, id) => (
    <div className="mb-4" data-testid={id}>
      <div className="text-sm font-semibold mb-1" style={{ color: "#152238" }}>{titre}</div>
      {!lignes.length ? <div className="text-xs" style={{ color: "#8A8370" }}>Aucun montant.</div> : (
        <div className="overflow-x-auto"><table className="w-full text-xs">
          <thead><tr style={{ background: "#C7CCDA" }}>{colonnes.map((c, i) => <th key={c} className={"py-1.5 px-2 " + (i ? "text-right" : "text-left")}>{c}</th>)}</tr></thead>
          <tbody>{pcnImmoRows(lignes, total).map((l, n) => <tr key={n} style={{ borderTop: "1px solid #EEE9DA" }}>{l.map((v, i) => <td key={i} className={"py-1 px-2 " + (i ? "text-right tabular" : "")}>{v}</td>)}</tr>)}</tbody>
        </table></div>
      )}
    </div>
  );
  return (
    <div className="bg-white rounded-lg p-6" style={{ border: "1px solid #E4DFD1" }} data-testid="annexe-pcn">
      <div className="text-sm font-semibold mb-2" style={{ color: "#152238" }}>Annexe — {ex.label}</div>
      <AnnChoix exercices={exercices} ex={ex} setChoix={setChoix} />
      {tableau("3. État de l'actif immobilisé (valeurs brutes)", ["Poste", "Début", "Entrées", "Sorties", "Fin"], immo.brut, immo.totalBrut, "annexe-brut")}
      {tableau("Tableau des amortissements", ["Rubrique", "Cumul au début (A)", "Dotation (B)", "Diminution (C)", "Cumul à la clôture (D)"], immo.amort, immo.totalAmort, "annexe-amort")}
      <div className="text-xs mb-4" data-testid="annexe-net" style={{ color: "#152238" }}>Valeur nette des immobilisations : <b>{fmt(immo.net)}</b></div>
      {items.map((x) => (
        <div key={x.cle} className="mb-3" data-testid={"annexe-" + x.cle}>
          <div className="text-xs font-semibold" style={{ color: "#152238" }}>{x.titre}</div>
          {x.auto && <div className="text-xs" style={{ color: "#4A4636" }}>{x.auto}</div>}
          {canEdit ? (
            <textarea value={x.texte} onChange={(e) => ecrire(x.cle, e.target.value)} rows={2} maxLength={1500} placeholder="À compléter, ou « Néant »" data-testid={"annexe-texte-" + x.cle}
              className="border rounded px-2 py-1 text-xs w-full mt-1" style={{ borderColor: "#DDD6C4" }} />
          ) : <div className="text-xs" style={{ color: "#8A8370" }}>{x.texte || (x.auto ? "" : "Non renseigné")}</div>}
        </div>
      ))}
    </div>
  );
}

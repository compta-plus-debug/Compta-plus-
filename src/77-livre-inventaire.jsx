// ═══ MODULE ═══
// @module Livre d'inventaire (PCN) : inventaire annuel, bilan et compte de résultat transcrits
// @depends useState, useMemo, fmt, todayStr, uid, pcnExercices, pcnEtatResultat, pcnEtatLignes, pcnEtatPdfRows, pcnBilanSections, pcnImmobilisations, repriseSoldes, repriseTiers, downloadTablePDF
// @exports LivreInventaireView, livreEtablir
// ═══ FIN DE L'EN-TÊTE ═══
// v438 — Ne modifie aucune écriture. Une transcription (réglage « livreInventaire ») n'est jamais modifiée ni supprimée
// depuis l'écran : une correction ajoute une nouvelle transcription qui remplace la précédente, laquelle reste lisible.
const livR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const livSomme = (l, k) => livR2(l.reduce((s, x) => s + x[k], 0));

function livreEtablir({ accounts, entries, settings, products, assets, invoices, purchases, ex, date, comptees }) {
  const tables = [];
  const table = (titre, colonnes, lignes) => tables.push({ titre, colonnes, lignes: lignes.length ? lignes : [["Néant", ...Array(colonnes.length - 1).fill("")]] });

  // 1. Immobilisations : soldes des comptes à la date, puis détail du registre.
  const immo = pcnImmobilisations(accounts, entries, ex);
  table("Inventaire — immobilisations (comptes)", ["Compte", "Intitulé", "Valeur à la date"],
    [...immo.brut.map((x) => [x.code, x.name, fmt(x.fin)]), ...immo.amort.map((x) => [x.code, x.name, fmt(-x.fin)]), ["", "Valeur nette", fmt(immo.net)]]);
  const biens = (assets || []).filter((a) => (!a.acquisitionDate || a.acquisitionDate <= date) && !(a.cededAt && a.cededAt <= date));
  table("Inventaire — détail des immobilisations (registre)", ["Acquis le", "Bien", "Valeur d'origine"],
    biens.map((a) => [a.acquisitionDate || "", a.name, fmt(a.originalValue)]));

  // 2. Stocks : quantité comptée si elle a été saisie, sinon quantité de l'application.
  const stocks = (products || []).filter((p) => p.type === "marchandise").map((p) => {
    const theorique = Number(p.stock) || 0, saisie = (comptees || {})[p.id];
    const comptee = saisie === undefined || saisie === "" ? null : Math.max(0, Number(saisie) || 0);
    const cout = Number(p.costPrice) || 0;
    return { name: (p.code ? p.code + " — " : "") + p.name, theorique, comptee, cout, valeur: livR2((comptee === null ? theorique : comptee) * cout) };
  }).filter((x) => x.theorique || x.comptee !== null);
  table("Inventaire — stocks de marchandises", ["Article", "Qté application", "Qté comptée", "Coût unitaire", "Valeur"],
    [...stocks.map((x) => [x.name, String(x.theorique), x.comptee === null ? "non comptée" : String(x.comptee), fmt(x.cout), fmt(x.valeur)]),
      ...(stocks.length ? [["Total", "", "", "", fmt(livSomme(stocks, "valeur"))]] : [])]);

  // 3. Créances et dettes, pièce par pièce.
  const tiers = (titre, qui, liste) => table(titre, ["Date", qui, "Pièce", "Reste dû"],
    [...liste.map((x) => [x.date, x.name, x.note, fmt(x.amount)]), ...(liste.length ? [["", "Total", "", fmt(livSomme(liste, "amount"))]] : [])]);
  tiers("Inventaire — créances sur les clients", "Client", repriseTiers(invoices, date, (x) => x.client, (x) => x.total));
  tiers("Inventaire — dettes envers les fournisseurs", "Fournisseur", repriseTiers(purchases, date, (x) => x.supplier, (x) => x.amount));

  // 4. Récapitulation et bilan : tous les comptes à la date.
  const soldes = repriseSoldes(accounts, entries, date);
  const actif = soldes.filter((l) => l.type === "Actif").map((l) => ({ code: l.code, name: l.name, solde: l.solde }));
  const passif = soldes.filter((l) => l.type === "Passif" || l.type === "Capitaux propres").map((l) => ({ code: l.code, name: l.name, solde: livR2(-l.solde) }));
  const resultat = livR2(-soldes.filter((l) => l.type === "Charge" || l.type === "Produit").reduce((s, l) => s + l.solde, 0));
  if (Math.abs(resultat) > 0.004) passif.push({ code: "—", name: "Résultat non encore affecté", solde: resultat });
  const totalActif = livSomme(actif, "solde"), totalPassif = livSomme(passif, "solde");
  table("Récapitulation de l'inventaire", ["Élément", "Montant"], [["Total des éléments d'actif", fmt(totalActif)], ["Total des dettes et des capitaux propres", fmt(totalPassif)], ["Écart", fmt(livR2(totalActif - totalPassif))]]);
  const sections = pcnBilanSections((k) => (k === "immo" ? actif : k === "capitaux" ? passif : []), new Set(["—"]));
  const cote = (liste) => liste.filter(([, r]) => r.length).flatMap(([titre, r]) => [["", titre.toUpperCase(), ""], ...r.map((x) => [x.code, x.name, fmt(x.solde)]), ["", "Total — " + titre.toLowerCase(), fmt(livSomme(r, "solde"))]]);
  table("Bilan — actif", ["Compte", "Rubrique", "Montant"], [...cote(sections.actif), ["", "TOTAL DE L'ACTIF", fmt(totalActif)]]);
  table("Bilan — passif", ["Compte", "Rubrique", "Montant"], [...cote(sections.passif), ["", "TOTAL DU PASSIF", fmt(totalPassif)]]);

  // 5. Compte de résultat.
  table("Compte de résultat (état des revenus et dépenses)", ["Compte", "Rubrique", "Montant"], pcnEtatPdfRows(pcnEtatLignes(pcnEtatResultat(accounts, entries, ex), null), false));

  return { exercice: ex.to || "", depuis: ex.from || "", date, ecart: livR2(totalActif - totalPassif), stockMethode: settings.stockValuationMethod === "actif" ? "actif" : "charges", tables };
}

const livrePdf = (t, settings) => downloadTablePDF({
  title: "Livre d'inventaire — " + (t.etabliLe ? "exercice clos au " + t.exercice : "BROUILLON au " + t.date), settings,
  columns: t.tables[0].colonnes, rows: t.tables[0].lignes.map((l) => l.slice()),
  suite: t.tables.slice(1).map((x) => ({ titre: x.titre, columns: x.colonnes, rows: x.lignes })),
  sousTitre: t.tables[0].titre,
  footerLines: [t.etabliLe ? "Transcrit le " + t.etabliLe.slice(0, 10) + (t.par ? " par " + t.par : "") : "BROUILLON — non transcrit", "Signature du responsable : ______________________"],
});

function LivreTables({ tables }) {
  return tables.map((x) => (
    <div key={x.titre} className="mb-4">
      <div className="text-sm font-semibold mb-1" style={{ color: "#152238" }}>{x.titre}</div>
      <div className="overflow-x-auto"><table className="w-full text-xs">
        <thead><tr style={{ background: "#C7CCDA" }}>{x.colonnes.map((c, i) => <th key={c} className={"py-1.5 px-2 " + (i === x.colonnes.length - 1 ? "text-right" : "text-left")}>{c}</th>)}</tr></thead>
        <tbody>{x.lignes.map((l, n) => <tr key={n} style={{ borderTop: "1px solid #EEE9DA" }}>{l.map((v, i) => <td key={i} className={"py-1 px-2 " + (i === l.length - 1 ? "text-right tabular" : "")}>{v}</td>)}</tr>)}</tbody>
      </table></div>
    </div>
  ));
}

function LivreInventaireView({ accounts, entries, settings, setSettings, canEdit, par, products, assets, invoices, purchases, showToast }) {
  const exercices = useMemo(() => pcnExercices(entries), [entries]);
  const clos = exercices.filter((e) => e.to);
  const [choix, setChoix] = useState(clos.length ? clos[0].key : "cours");
  const [comptees, setComptees] = useState({});
  const [confirmer, setConfirmer] = useState(false);
  const [ouverte, setOuverte] = useState("");
  const ex = exercices.find((e) => e.key === choix) || exercices[0];
  const date = ex.to || todayStr();
  const livre = settings.livreInventaire || [];
  const duExercice = livre.filter((t) => ex.to && t.exercice === ex.to);
  const courante = duExercice.length ? duExercice[duExercice.length - 1] : null;
  const brouillon = livreEtablir({ accounts, entries, settings, products, assets, invoices, purchases, ex, date, comptees });
  const articles = (products || []).filter((p) => p.type === "marchandise");
  const retard = ex.to ? Math.round((Date.parse(todayStr()) - Date.parse(ex.to)) / 86400000) : 0;
  const card = { border: "1px solid #E4DFD1" };
  const bouton = "text-xs px-3 py-1.5 rounded";

  const transcrire = () => {
    const t = { ...brouillon, id: uid(), etabliLe: new Date().toISOString(), par: par || "" };
    setSettings((prev) => ({ ...prev, livreInventaire: [...(prev.livreInventaire || []), t] }));
    setConfirmer(false); setComptees({});
    if (showToast) showToast("Inventaire transcrit au livre.");
  };

  return (
    <div className="bg-white rounded-lg p-6" style={card} data-testid="livre">
      <div className="text-sm font-semibold mb-1" style={{ color: "#152238" }}>Livre d'inventaire</div>
      <div className="text-xs mb-3" style={{ color: "#7A7460" }}>Inventaire, récapitulation, bilan et compte de résultat de chaque exercice clôturé. Une transcription ne se modifie pas : une correction en ajoute une nouvelle.</div>

      {livre.length > 0 && (
        <div className="mb-4" data-testid="livre-transcriptions">
          {livre.map((t, i) => {
            const remplacee = livre.slice(i + 1).some((u) => u.exercice === t.exercice);
            return (
              <div key={t.id} className="flex flex-wrap items-center gap-2 py-1 text-xs" style={{ borderTop: "1px solid #EEE9DA", color: "#152238" }}>
                <span className="flex-1">N° {i + 1} — exercice clos au {t.exercice}, transcrit le {t.etabliLe.slice(0, 10)}{t.par ? " par " + t.par : ""}{remplacee ? " (remplacée)" : ""}</span>
                <button className={bouton} style={card} onClick={() => setOuverte(ouverte === t.id ? "" : t.id)} data-testid={"livre-voir-" + (i + 1)}>{ouverte === t.id ? "Fermer" : "Voir"}</button>
                <button className={bouton} style={card} onClick={() => livrePdf(t, settings)} data-testid={"livre-pdf-" + (i + 1)}>PDF</button>
                {ouverte === t.id && <div className="w-full mt-2" data-testid="livre-lecture"><LivreTables tables={t.tables} /></div>}
              </div>
            );
          })}
        </div>
      )}

      <select value={ex.key} onChange={(e) => { setChoix(e.target.value); setComptees({}); setConfirmer(false); }} data-testid="livre-exercice" className="border rounded px-2 py-1 text-sm mb-3" style={{ borderColor: "#DDD6C4" }}>
        {exercices.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
      </select>

      {!ex.to && <div className="text-xs p-2 rounded mb-3" style={{ background: "#FBF3E0", color: "#8A6D1D" }}>Brouillon : on ne transcrit qu'un exercice clôturé.</div>}
      {retard > 0 && <div className="text-xs p-2 rounded mb-3" style={{ background: "#FBF3E0", color: "#8A6D1D" }} data-testid="livre-retard">La clôture date de {retard} jour(s). Les quantités en stock, les coûts et le registre des biens sont ceux d'aujourd'hui : saisissez les quantités comptées à la date de clôture.</div>}
      {brouillon.stockMethode === "charges" && <div className="text-xs mb-3" style={{ color: "#7A7460" }}>Vos achats passent en charges : la valeur des stocks listée ici n'apparaît pas au bilan.</div>}
      {Math.abs(brouillon.ecart) > 0.004 && <div className="text-xs p-2 rounded mb-3" style={{ background: "#FBEAE5", color: "#A6432F" }} data-testid="livre-ecart">Actif et passif diffèrent de {fmt(brouillon.ecart)} : la transcription est bloquée.</div>}

      {canEdit && ex.to && articles.length > 0 && (
        <details className="mb-3" data-testid="livre-comptage">
          <summary className="text-xs cursor-pointer" style={{ color: "#152238" }}>Saisir les quantités comptées ({articles.length} article(s))</summary>
          {articles.map((p) => (
            <label key={p.id} className="flex items-center gap-2 py-1 text-xs">
              <span className="flex-1">{p.name} (application : {Number(p.stock) || 0})</span>
              <input type="number" min="0" value={comptees[p.id] ?? ""} onChange={(e) => setComptees((c) => ({ ...c, [p.id]: e.target.value }))} data-testid={"livre-qte-" + p.id} className="border rounded px-2 py-1 w-24" style={{ borderColor: "#DDD6C4" }} />
            </label>
          ))}
        </details>
      )}

      <div className="flex flex-wrap gap-2 mb-3">
        <button className={bouton} style={card} onClick={() => livrePdf(brouillon, settings)} data-testid="livre-pdf-brouillon">PDF du brouillon</button>
        {canEdit && ex.to && Math.abs(brouillon.ecart) <= 0.004 && !confirmer && (
          <button className={bouton} style={{ background: "#152238", color: "#fff" }} onClick={() => setConfirmer(true)} data-testid="livre-transcrire">{courante ? "Transcrire une correction" : "Transcrire au livre"}</button>
        )}
        {confirmer && (
          <span className="flex flex-wrap items-center gap-2 text-xs">
            <span>Cette transcription ne pourra plus être modifiée.</span>
            <button className={bouton} style={{ background: "#A6432F", color: "#fff" }} onClick={transcrire} data-testid="livre-confirmer">Confirmer</button>
            <button className={bouton} style={card} onClick={() => setConfirmer(false)}>Annuler</button>
          </span>
        )}
      </div>
      <div data-testid="livre-brouillon"><LivreTables tables={brouillon.tables} /></div>
    </div>
  );
}

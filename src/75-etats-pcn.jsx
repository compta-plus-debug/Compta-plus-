// ═══ MODULE ═══
// @module États financiers au format PCN
// @depends useState, useMemo, fmt, PLAN_COMPTABLE_PCN, downloadTablePDF
// @exports EtatRevenusDepensesView, pcnExercices, pcnEtatResultat, pcnEtatLignes, pcnEtatPdfRows, pcnBilanSections
// ═══ FIN DE L'EN-TÊTE ═══
// v436 — « État des revenus et dépenses » selon le modèle schématique du PCN : revenus nets, coût des marchandises
// vendues, bénéfice brut, frais de vente et d'administration, autres revenus et frais, impôt, postes extraordinaires,
// avec la colonne de l'exercice précédent. Lecture seule des écritures : rien n'est créé ni modifié.
const PCN_CLOTURE_RE = /^Clôture de l'exercice au (\d{4}-\d{2}-\d{2})/;
const pcnR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Exercices, du plus récent au plus ancien : l'exercice en cours puis un par clôture effective.
function pcnExercices(entries) {
  const clot = (entries || []).filter((e) => !e.reversalOf && !e.cancelledBy && PCN_CLOTURE_RE.test(String(e.label || "")))
    .map((e) => e.date || String(e.label).match(PCN_CLOTURE_RE)[1]).sort();
  const list = [{ key: "cours", from: clot.length ? clot[clot.length - 1] : "", to: "", label: "Exercice en cours" }];
  for (let i = clot.length - 1; i >= 0; i--) list.push({ key: clot[i], from: i > 0 ? clot[i - 1] : "", to: clot[i], label: "Exercice clos au " + clot[i] });
  return list;
}
// Rubrique d'un compte de gestion d'après son code officiel ; les comptes hors modèle restent visibles à part.
function pcnRubrique(code, type) {
  const c = String(code).split(".")[0];
  if (type === "Produit") {
    if (/^6[01]9/.test(c)) return "rabaisVentes";
    if (/^6[01]/.test(c)) return "revenus";
    if (c.startsWith("65")) return "autresRevenus";
    if (c.startsWith("68")) return "extraRevenus";
    if (/^7[0-2]/.test(c)) return "cout"; // rabais obtenus sur achats : en diminution du coût
    return "horsProduits";
  }
  if (/^6[01]9/.test(c)) return "rabaisVentes";
  if (/^7[0-2]/.test(c)) return "cout";
  if (c.startsWith("73")) return "vente";
  if (c.startsWith("74")) return "admin";
  if (c.startsWith("75")) return "autresFrais";
  if (c.startsWith("76")) return "impot";
  if (c.startsWith("78")) return "extraPertes";
  return "horsCharges";
}
const PCN_RUBRIQUES_PRODUIT = ["revenus", "autresRevenus", "extraRevenus", "horsProduits"];
// Calcule les rubriques d'un exercice. Montants présentés positifs dans le sens normal de la rubrique.
function pcnEtatResultat(accounts, entries, ex) {
  const clotures = new Set((entries || []).filter((e) => PCN_CLOTURE_RE.test(String(e.label || ""))).map((e) => e.id));
  const soldes = {};
  (entries || []).forEach((e) => {
    if (clotures.has(e.id) || clotures.has(e.reversalOf)) return;
    if ((ex.from && !(e.date > ex.from)) || (ex.to && !(e.date <= ex.to))) return;
    (e.lines || []).forEach((l) => { soldes[l.account] = pcnR2((soldes[l.account] || 0) + Number(l.debit || 0) - Number(l.credit || 0)); });
  });
  const rub = {};
  Object.keys(soldes).forEach((code) => {
    if (Math.abs(soldes[code]) < 0.005) return;
    const a = (accounts || []).find((x) => x.code === code) || PLAN_COMPTABLE_PCN.find((x) => x.code === code.split(".")[0]);
    if (!a || (a.type !== "Produit" && a.type !== "Charge")) return;
    const k = pcnRubrique(code, a.type);
    const produit = PCN_RUBRIQUES_PRODUIT.includes(k);
    (rub[k] = rub[k] || []).push({ code, name: a.name, montant: pcnR2(produit ? -soldes[code] : soldes[code]) });
  });
  const s = (k) => pcnR2((rub[k] || []).reduce((t, x) => t + x.montant, 0));
  const t = {};
  t.revenusNets = pcnR2(s("revenus") - s("rabaisVentes"));
  t.cout = s("cout");
  t.brut = pcnR2(t.revenusNets - t.cout);
  t.vente = s("vente"); t.admin = s("admin");
  t.exploitationFrais = pcnR2(t.vente + t.admin + s("horsCharges"));
  t.exploitation = pcnR2(t.brut - t.exploitationFrais + s("horsProduits"));
  t.autresRevenus = s("autresRevenus"); t.autresFrais = s("autresFrais");
  t.avantImpot = pcnR2(t.exploitation + t.autresRevenus - t.autresFrais);
  t.impot = s("impot");
  t.avantExtra = pcnR2(t.avantImpot - t.impot);
  t.extraRevenus = s("extraRevenus"); t.extraPertes = s("extraPertes");
  t.net = pcnR2(t.avantExtra + t.extraRevenus - t.extraPertes);
  return { rub, t };
}
// Lignes à afficher : t = "h" (titre), "r" (compte), "s" (sous-total), "T" (résultat).
function pcnEtatLignes(cur, prev) {
  const rows = [];
  const comptes = (k) => {
    const m = new Map();
    (cur.rub[k] || []).forEach((x) => m.set(x.code, { t: "r", code: x.code, name: x.name, cur: x.montant, prev: 0 }));
    if (prev) (prev.rub[k] || []).forEach((x) => { const e = m.get(x.code); if (e) e.prev = x.montant; else m.set(x.code, { t: "r", code: x.code, name: x.name, cur: 0, prev: x.montant }); });
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  };
  const titre = (label) => rows.push({ t: "h", label });
  const bloc = (label, k) => { const l = comptes(k); if (l.length) { if (label) titre(label); rows.push(...l); } return l.length; };
  const total = (label, k, fort) => rows.push({ t: fort ? "T" : "s", k, label, cur: cur.t[k], prev: prev ? prev.t[k] : 0 });
  bloc("Revenus", "revenus"); bloc("Moins : rabais, remises et escomptes sur ventes", "rabaisVentes");
  total("Revenus nets (A)", "revenusNets");
  bloc("Coût des marchandises vendues", "cout"); total("Coût des marchandises vendues (B)", "cout");
  total("Bénéfice brut (C = A - B)", "brut", true);
  bloc("Frais de vente", "vente"); total("Total des frais de vente (D)", "vente");
  bloc("Frais d'administration", "admin"); total("Total des frais d'administration (E)", "admin");
  bloc("Autres charges d'exploitation (hors modèle)", "horsCharges");
  total("Total des frais d'exploitation (F)", "exploitationFrais");
  bloc("Autres produits d'exploitation (hors modèle)", "horsProduits");
  total("Bénéfice d'exploitation (G)", "exploitation", true);
  bloc("Autres revenus", "autresRevenus"); total("Total des autres revenus (H)", "autresRevenus");
  bloc("Autres frais", "autresFrais"); total("Total des autres frais (I)", "autresFrais");
  total("Bénéfice avant impôt, hors postes extraordinaires (J = G + H - I)", "avantImpot", true);
  bloc("Impôt sur le revenu", "impot"); total("Impôt sur le revenu (K)", "impot");
  total("Bénéfice, hors postes extraordinaires (L = J - K)", "avantExtra");
  bloc("Revenus extraordinaires", "extraRevenus"); total("Revenus extraordinaires (M)", "extraRevenus");
  bloc("Pertes extraordinaires", "extraPertes"); total("Pertes extraordinaires (N)", "extraPertes");
  total("Bénéfice net (L + M - N)", "net", true);
  return rows;
}
function pcnEtatPdfRows(lignes, avecPrec) {
  return lignes.map((r) => [r.t === "r" ? r.code : "", r.t === "r" ? r.name : r.t === "h" ? r.label.toUpperCase() : r.label,
    r.t === "h" ? "" : fmt(r.cur), ...(avecPrec ? [r.t === "h" ? "" : fmt(r.prev)] : [])]);
}
// Bilan : regroupement des mêmes comptes selon le bilan schématique du PCN (les totaux généraux ne changent pas).
function pcnBilanSections(rowsDe, avecResultat) {
  const actif = ["immo", "amort", "stocks", "creances", "treso"].flatMap(rowsDe);
  const passif = ["capitaux", "provisions", "dettesFin", "dettesExpl"].flatMap(rowsDe);
  const c2 = (r) => String(r.code).slice(0, 2);
  const corporelle = (r) => ["33", "34", "35", "36"].includes(c2(r)) || (c2(r) === "39" && !String(r.code).startsWith("397"));
  const longTerme = (r) => c2(r) === "42" || c2(r) === "50";
  const capitaux = ["54", "55", "56", "59"];
  return {
    actif: [
      ["Actif à court terme", actif.filter((r) => !corporelle(r) && !["30", "31", "32", "37", "38"].includes(c2(r)))],
      ["Participation permanente", actif.filter((r) => c2(r) === "30")],
      ["Immobilisations corporelles", actif.filter(corporelle)],
      ["Immobilisations incorporelles", actif.filter((r) => c2(r) === "37")],
      ["Autres valeurs actives", actif.filter((r) => ["31", "32", "38"].includes(c2(r)))],
    ],
    passif: [
      ["Passif à court terme", passif.filter((r) => !longTerme(r) && !capitaux.includes(c2(r)) && !avecResultat.has(r.code))],
      ["Passif à long terme", passif.filter(longTerme)],
      ["Avoir des actionnaires", passif.filter((r) => capitaux.includes(c2(r)) || avecResultat.has(r.code))],
    ],
  };
}

function EtatRevenusDepensesView({ accounts, entries, settings }) {
  const exercices = useMemo(() => pcnExercices(entries), [entries]);
  const [choix, setChoix] = useState("cours");
  const i = Math.max(0, exercices.findIndex((e) => e.key === choix));
  const ex = exercices[i], precedent = exercices[i + 1] || null;
  const lignes = pcnEtatLignes(pcnEtatResultat(accounts, entries, ex), precedent ? pcnEtatResultat(accounts, entries, precedent) : null);
  const periode = (e) => (e.from ? "après le " + e.from : "depuis le début") + (e.to ? " jusqu'au " + e.to : "");
  const exporter = () => downloadTablePDF({
    title: "État des revenus et dépenses — " + ex.label, settings,
    columns: ["Code", "Rubrique", "Exercice", ...(precedent ? ["Précédent"] : [])],
    rows: pcnEtatPdfRows(lignes, !!precedent), footerLines: ["Période : " + periode(ex)],
  });
  return (
    <div className="bg-white rounded-lg p-6" style={{ border: "1px solid #E4DFD1" }} data-testid="erd">
      <div className="text-sm font-semibold mb-2" style={{ color: "#152238" }}>État des revenus et dépenses</div>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <select value={ex.key} onChange={(e) => setChoix(e.target.value)} data-testid="erd-exercice" className="border rounded px-2 py-1 text-sm" style={{ borderColor: "#DDD6C4" }}>
          {exercices.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
        </select>
        <button onClick={exporter} data-testid="erd-pdf" className="text-xs px-3 py-1.5 rounded" style={{ background: "#152238", color: "#fff" }}>PDF de cet état</button>
      </div>
      <p className="text-xs mb-3" style={{ color: "#8A8370" }}>
        Période : {periode(ex)}. {precedent ? "Colonne « Précédent » : " + precedent.label.toLowerCase() + "." : "Aucun exercice précédent à comparer."}
        {settings.stockValuationMethod !== "actif" && " Méthode « stock en charge » : le coût des marchandises vendues correspond aux achats, sans variation de stock."}
      </p>
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr style={{ background: "#C7CCDA" }}>
          <th className="py-2 px-3 text-left">Rubrique</th><th className="py-2 px-3 text-right">Exercice</th>{precedent && <th className="py-2 px-3 text-right">Précédent</th>}
        </tr></thead>
        <tbody>
          {lignes.map((r, n) => (
            <tr key={n} data-testid={r.k ? "erd-" + r.k + "-" + r.t : undefined} style={{ borderTop: "1px solid #EEE9DA", background: r.t === "T" ? "#FAF8F1" : "transparent" }}>
              <td className={"py-1.5 px-3" + (r.t === "r" ? " pl-6" : " font-semibold")} style={{ color: "#152238" }}>{r.t === "r" ? r.code + " — " + r.name : r.label}</td>
              <td className={"py-1.5 px-3 text-right tabular" + (r.t === "r" ? "" : " font-semibold")}>{r.t === "h" ? "" : fmt(r.cur)}</td>
              {precedent && <td className="py-1.5 px-3 text-right tabular" style={{ color: "#8A8370" }}>{r.t === "h" ? "" : fmt(r.prev)}</td>}
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
}

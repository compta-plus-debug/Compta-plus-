// ═══ MODULE ═══
// @module Reprise des soldes vers une entreprise au PCN
// @depends useState, fmt, todayStr, uid, CLES_OPERATION, PLAN_COMPTABLE_PCN, DEFAULT_ACCOUNTS, balanceDue, isFutureDate, isLocked
// @exports ReprisePcnPanel, repriseProposer, repriseSoldes, repriseValider, repriseTiers
// ═══ FIN DE L'EN-TÊTE ═══
// v435 — Passage au PCN d'une entreprise qui a déjà des écritures : on ne renumérote rien (les écritures scellées
// ne changent jamais, et plusieurs codes désignent des comptes différents d'un plan à l'autre). L'ancienne entreprise
// produit un fichier de ses soldes de clôture ; une NOUVELLE entreprise au PCN l'importe en une écriture d'ouverture.
const REPRISE_TYPE = "compta-plus-reprise-pcn";
const repR2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const repLendemain = (d) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
const repPcn = (code) => PLAN_COMPTABLE_PCN.find((c) => c.code === code && c.postable) || null;
const repCibleValide = (code) => !!repPcn(String(code || "").split(".")[0]) && /^\d+(\.\d+)?$/.test(String(code || ""));

// Soldes (débit positif) à la date de clôture, comptes non nuls seulement.
function repriseSoldes(accounts, entries, date) {
  const b = {};
  (entries || []).forEach((e) => {
    if (!e.date || e.date > date) return;
    (e.lines || []).forEach((l) => { b[l.account] = repR2((b[l.account] || 0) + Number(l.debit || 0) - Number(l.credit || 0)); });
  });
  return Object.keys(b).filter((c) => Math.abs(b[c]) > 0.004).sort().map((code) => {
    const a = (accounts || []).find((x) => x.code === code) || DEFAULT_ACCOUNTS.find((x) => x.code === code);
    return { code, name: a ? a.name : "(compte hors plan)", type: a ? a.type : "", solde: b[code] };
  });
}
// Correspondance proposée pour un compte du plan actuel. cible "" = à choisir par l'utilisateur.
function repriseProposer(ligne) {
  const [base, suffixe] = String(ligne.code).split(".");
  const l = CLES_OPERATION.find((x) => x.actuel === base);
  let cible = "", choix = [];
  if (suffixe) {
    // Sous-comptes par associé : 101.N (capital) et 457.N (dividendes).
    const parent = CLES_OPERATION.find((x) => x.actuel === base && (x.cle === "capital_social" || x.cle === "associes_dividendes"));
    if (parent) cible = typeof parent.pcn === "string" ? parent.pcn : parent.pcn.social_ordinaires;
    return { cible: cible ? cible + "." + suffixe : "", choix };
  }
  if (l && typeof l.pcn === "string") cible = l.pcn;
  else if (l && l.pcn) {
    choix = [...new Set(Object.values(l.pcn))].filter((c) => repPcn(c));
    if (l.statut === "selon_solde") cible = ligne.solde < 0 ? l.pcn.crediteur : l.pcn.debiteur;
    else if (choix.length === 1) cible = choix[0];
  }
  return { cible: cible && repPcn(cible) ? cible : "", choix };
}
// Contrôle d'un fichier de reprise. Renvoie "" si tout est correct, sinon le motif du refus.
function repriseValider(f) {
  if (!f || f.type !== REPRISE_TYPE || f.v !== 1) return "Ce fichier n'est pas un fichier de reprise Compta+.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.dateCloture || "")) return "Date de clôture absente.";
  if (!Array.isArray(f.lignes) || !f.lignes.length) return "Aucun solde dans le fichier.";
  const mauvais = f.lignes.filter((l) => !repCibleValide(l.code) || !Number.isFinite(Number(l.solde)));
  if (mauvais.length) return "Compte(s) absent(s) du PCN : " + mauvais.map((l) => l.code).join(", ") + ".";
  if (Math.abs(f.lignes.reduce((s, l) => s + Number(l.solde), 0)) > 0.004) return "Les soldes du fichier ne sont pas équilibrés.";
  const tiers = [...(f.clients || []), ...(f.fournisseurs || [])];
  if (tiers.some((t) => !String(t.name || "").trim() || !(Number(t.amount) > 0))) return "Une créance ou une dette du fichier est invalide.";
  return "";
}
// Factures et achats restant dus à la date de clôture.
function repriseTiers(pieces, date, nom, montant) {
  return (pieces || []).filter((x) => x.date && x.date <= date && !/^annul/.test(x.status || "") && x.status !== "perte" && x.status !== "proforma").map((x) => {
    const payments = (x.payments || []).filter((p) => !p.date || p.date <= date);
    const regle = !(x.payments || []).length && x.status === "payé";
    const du = regle || x.paymentMode !== "credit" ? 0 : repR2(balanceDue({ total: montant(x), payments }));
    return { name: nom(x), amount: du, note: (x.number || x.label || "").toString(), date: x.date };
  }).filter((x) => x.name && x.amount > 0.004);
}

function ReprisePcnPanel({ settings, accounts, entries, invoices, purchases, clients, suppliers, setAccounts, setEntries, setInvoices, setPurchases, setClients, setSuppliers, isPrimaryAdmin, showToast, logAudit }) {
  const auPcn = settings.planComptable === "pcn";
  const actives = (entries || []).filter((e) => e && !e.deleted);
  const dateCloture = settings.lastClosingDate || "";
  const [choisi, setChoisi] = useState({});
  const [fichier, setFichier] = useState(null);
  const [erreur, setErreur] = useState("");
  const [coller, setColler] = useState(false);
  const [texteColle, setTexteColle] = useState("");
  const card = { border: "1px solid #E4DFD1" };
  if (!isPrimaryAdmin) return null;

  if (!auPcn) {
    if (!actives.length) return null;
    const soldes = dateCloture ? repriseSoldes(accounts, actives, dateCloture) : [];
    const gestion = soldes.filter((l) => l.type === "Charge" || l.type === "Produit");
    const lignes = soldes.map((l) => { const p = repriseProposer(l); return { ...l, ...p, cible: choisi[l.code] !== undefined ? choisi[l.code] : p.cible }; });
    const aChoisir = lignes.filter((l) => !repCibleValide(l.cible));
    const apres = actives.filter((e) => e.date > dateCloture).length;
    const creances = dateCloture ? repriseTiers(invoices, dateCloture, (x) => x.client, (x) => x.total) : [];
    const dettes = dateCloture ? repriseTiers(purchases, dateCloture, (x) => x.supplier, (x) => x.amount) : [];
    const postables = PLAN_COMPTABLE_PCN.filter((c) => c.postable);
    const telecharger = () => {
      if (aChoisir.length) { showToast("Choisissez un compte PCN pour chaque ligne avant de télécharger."); return; }
      const somme = {};
      lignes.forEach((l) => {
        const s = somme[l.cible] || (somme[l.cible] = { code: l.cible, name: l.cible.includes(".") ? l.name : repPcn(l.cible).name, solde: 0, origine: [] });
        s.solde = repR2(s.solde + l.solde); s.origine.push(l.code);
      });
      const f = { type: REPRISE_TYPE, v: 1, societe: settings.companyName || "", dateCloture, lignes: Object.values(somme).filter((l) => Math.abs(l.solde) > 0.004), clients: creances, fournisseurs: dettes };
      const motif = repriseValider(f);
      if (motif) { showToast(motif); return; }
      const url = URL.createObjectURL(new Blob([JSON.stringify(f, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = "reprise-pcn-" + dateCloture + ".json";
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      logAudit("Administration", "Fichier de reprise PCN préparé", "Soldes au " + dateCloture + " — " + f.lignes.length + " compte(s)");
      showToast("Fichier de reprise téléchargé.");
    };
    return (
      <div className="bg-white rounded-lg p-6" style={card} data-testid="reprise-preparer">
        <div className="text-sm font-medium mb-1" style={{ color: "#152238" }}>Passer au PCN avec une nouvelle entreprise</div>
        <p className="text-xs mb-3" style={{ color: "#8A8370" }}>
          Cette entreprise garde son plan et son historique. Après une clôture, préparez ici le fichier des soldes, puis importez-le dans une nouvelle entreprise au PCN (Administration).
        </p>
        {!dateCloture && <div className="text-xs" style={{ color: "#8A8370" }} data-testid="reprise-sans-cloture">Aucun exercice clôturé : clôturez d'abord l'exercice (Comptabilité, Clôture).</div>}
        {dateCloture && gestion.length > 0 && <div className="text-xs p-2 rounded" style={{ background: "#FBEAE5", color: "#A6432F" }}>Des comptes de charges ou de produits ne sont pas soldés au {dateCloture} : {gestion.map((l) => l.code).join(", ")}. Refaites la clôture avant la reprise.</div>}
        {dateCloture && gestion.length === 0 && (
          <div>
            <div className="text-xs mb-2" style={{ color: "#152238" }}>Soldes au <b>{dateCloture}</b> — {creances.length} créance(s) et {dettes.length} dette(s) ouvertes reprises.</div>
            {apres > 0 && <div className="text-xs p-2 rounded mb-2" data-testid="reprise-apres" style={{ background: "#FBF1DC", color: "#8A5A12" }}>{apres} écriture(s) sont datées après le {dateCloture}. Elles ne sont PAS reprises : saisissez-les à nouveau dans la nouvelle entreprise.</div>}
            <div className="overflow-x-auto"><table className="w-full text-xs">
              <thead><tr style={{ background: "#F1EEE4" }}><th className="p-2 text-left">Plan actuel</th><th className="p-2 text-right">Solde (débit +)</th><th className="p-2 text-left">Compte PCN</th></tr></thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.code} data-testid="reprise-ligne" style={{ borderTop: "1px solid #EEE9DA" }}>
                    <td className="p-2">{l.code} — {l.name}</td>
                    <td className="p-2 text-right tabular">{fmt(l.solde)}</td>
                    <td className="p-2">
                      {l.code.includes(".") && l.cible ? <span>{l.cible}</span> : (
                        <select value={l.cible} onChange={(e) => setChoisi({ ...choisi, [l.code]: e.target.value })} data-testid={"reprise-cible-" + l.code}
                          className="border rounded px-1 py-1 w-full" style={{ borderColor: l.cible ? "#DDD6C4" : "#A6432F", maxWidth: 260 }}>
                          <option value="">— Choisir un compte —</option>
                          {l.choix.length > 0 && <optgroup label="Proposés">{l.choix.map((c) => <option key={c} value={c}>{c} — {repPcn(c).name}</option>)}</optgroup>}
                          <optgroup label="Tous les comptes">{postables.filter((c) => !l.choix.includes(c.code)).map((c) => <option key={c.code} value={c.code}>{c.code} — {c.name}</option>)}</optgroup>
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            {aChoisir.length > 0 && <div className="text-xs mt-2" style={{ color: "#A6432F" }} data-testid="reprise-reste">{aChoisir.length} compte(s) à choisir. En cas de doute, demandez à votre expert-comptable.</div>}
            <p className="text-xs mt-2" style={{ color: "#8A8370" }}>Ne sont pas repris : articles et quantités en stock, immobilisations, emprunts, paie et position en dollars (seuls leurs soldes comptables le sont).</p>
            <button onClick={telecharger} data-testid="reprise-telecharger" className="mt-3 text-xs px-3 py-1.5 rounded" style={{ background: "#152238", color: "#fff", opacity: aChoisir.length ? 0.5 : 1 }}>Télécharger le fichier de reprise</button>
          </div>
        )}
      </div>
    );
  }

  if (actives.length) return null;
  // v445 : tout échec (lecture, contrôle) reste affiché sous le bouton ; le contenu peut aussi être collé.
  const refuser = (motif) => { setFichier(null); setErreur(motif); showToast(motif); };
  const analyser = (texte) => {
    let f = null;
    try { f = JSON.parse(String(texte || "").replace(/^\uFEFF/, "").trim()); }
    catch (e) { refuser("Le contenu n'a pas pu être lu : ce n'est pas un fichier de reprise complet."); return; }
    const motif = repriseValider(f);
    if (motif) { refuser(motif); return; }
    setErreur(""); setFichier(f);
  };
  const lire = (ev) => {
    const input = ev.target, file = input.files && input.files[0];
    if (!file) { refuser("Aucun fichier n'a été reçu du téléphone. Utilisez « Coller le contenu du fichier »."); return; }
    if (file.size > 2000000) { input.value = ""; refuser("Fichier trop volumineux pour une reprise."); return; }
    setFichier(null); setErreur("Lecture du fichier « " + file.name + " »…");
    const echec = () => { input.value = ""; refuser("Le téléphone n'a pas permis de lire « " + file.name + " ». Utilisez « Coller le contenu du fichier »."); };
    try {
      const r = new FileReader();
      r.onload = () => { input.value = ""; analyser(r.result); };
      r.onerror = echec; r.onabort = echec;
      r.readAsText(file);
    } catch (e) { echec(); }
  };
  const importer = () => {
    const f = fichier, date = repLendemain(f.dateCloture);
    if (isFutureDate(date)) { showToast("La date d'ouverture (" + date + ") est dans le futur : importez à partir de ce jour."); return; }
    if (isLocked(date, settings)) { showToast("La période est clôturée : import impossible."); return; }
    if (!window.confirm("Enregistrer l'écriture d'ouverture au " + date + " ? Le plan comptable sera ensuite verrouillé.")) return;
    const nowIso = new Date().toISOString(), openId = uid();
    const lines = f.lignes.map((l) => ({ account: String(l.code), debit: l.solde > 0 ? repR2(l.solde) : 0, credit: l.solde < 0 ? repR2(-l.solde) : 0 }));
    const nouveaux = f.lignes.filter((l) => !accounts.some((a) => a.code === String(l.code))).map((l) => {
      const def = repPcn(String(l.code).split(".")[0]);
      return { code: String(l.code), name: String(l.name || def.name).slice(0, 120), type: def.type };
    });
    if (nouveaux.length) setAccounts((prev) => [...prev, ...nouveaux.filter((n) => !prev.some((a) => a.code === n.code))]);
    setEntries((prev) => [...prev, { id: openId, date, createdAt: nowIso, label: "Bilan d'ouverture — reprise au " + f.dateCloture, kind: "ouverture", lines }]);
    const note = (t) => "Solde d'ouverture" + (t.note ? " — " + String(t.note).slice(0, 80) : "");
    const cl = f.clients || [], fo = f.fournisseurs || [];
    if (cl.length) setInvoices((prev) => [...prev, ...cl.map((t) => ({ id: uid(), date, createdAt: nowIso, client: String(t.name).trim(), items: [{ name: note(t), qty: 1, price: repR2(t.amount) }], total: repR2(t.amount), paymentMode: "credit", status: "impayé", isOpeningBalance: true, openingEntryId: openId }))]);
    if (fo.length) setPurchases((prev) => [...prev, ...fo.map((t) => ({ id: uid(), date, createdAt: nowIso, supplier: String(t.name).trim(), label: note(t), amount: repR2(t.amount), paymentMode: "credit", status: "à payer", isOpeningBalance: true, openingEntryId: openId }))]);
    const ajout = (liste, existants, extra) => (prev) => [...prev, ...[...new Set(liste.map((t) => String(t.name).trim()))].filter((n) => !prev.some((x) => x.name.trim().toLowerCase() === n.toLowerCase())).map((n) => ({ id: uid(), name: n, ...extra }))];
    if (cl.length) setClients(ajout(cl, clients, { phone: "", note: "Ajouté par la reprise" }));
    if (fo.length) setSuppliers(ajout(fo, suppliers, { contact: "" }));
    logAudit("Administration", "Reprise des soldes au PCN", "Depuis « " + (f.societe || "?") + " » au " + f.dateCloture + " — " + lines.length + " compte(s)");
    showToast("Soldes repris : écriture d'ouverture au " + date + ".");
    setFichier(null); setTexteColle(""); setColler(false);
  };
  const actif = fichier ? fichier.lignes.filter((l) => l.solde > 0).reduce((s, l) => s + l.solde, 0) : 0;
  return (
    <div className="bg-white rounded-lg p-6" style={card} data-testid="reprise-importer">
      <div className="text-sm font-medium mb-1" style={{ color: "#152238" }}>Reprendre les soldes d'une autre entreprise</div>
      <p className="text-xs mb-3" style={{ color: "#8A8370" }}>Importez le fichier de reprise préparé dans votre ancienne entreprise. Possible seulement tant qu'aucune écriture n'est enregistrée.</p>
      <input type="file" accept=".json,application/json" onChange={lire} data-testid="reprise-fichier" className="text-xs" />
      {erreur && <div className="text-xs p-2 rounded mt-2" data-testid="reprise-erreur" role="alert" style={{ background: "#FBEAE5", color: "#A6432F" }}>{erreur}</div>}
      <div className="mt-3">
        <button type="button" onClick={() => setColler(!coller)} data-testid="reprise-coller-ouvrir" className="text-xs underline" style={{ color: "#152238" }}>Coller le contenu du fichier</button>
        {coller && (
          <div className="mt-2">
            <textarea value={texteColle} onChange={(e) => setTexteColle(e.target.value)} rows={6} data-testid="reprise-texte" placeholder="Ouvrez le fichier de reprise, sélectionnez tout, copiez, puis collez ici." className="border rounded px-2 py-1 text-xs w-full" style={{ borderColor: "#DDD6C4" }} />
            <button type="button" onClick={() => analyser(texteColle)} data-testid="reprise-texte-lire" className="mt-2 text-xs px-3 py-1.5 rounded" style={{ border: "1px solid #152238", color: "#152238" }}>Vérifier le contenu</button>
          </div>
        )}
      </div>
      {fichier && (
        <div className="mt-3" data-testid="reprise-apercu">
          <div className="text-xs mb-2" style={{ color: "#152238" }}>De « <b>{fichier.societe}</b> », soldes au <b>{fichier.dateCloture}</b> : {fichier.lignes.length} compte(s), total des débits {fmt(actif)}, {(fichier.clients || []).length} créance(s), {(fichier.fournisseurs || []).length} dette(s).</div>
          <div style={{ maxHeight: 240, overflowY: "auto", border: "1px solid #EEE9DA", borderRadius: 6 }}>
            {fichier.lignes.map((l) => <div key={l.code} className="flex justify-between gap-2 px-2 py-1 text-xs" style={{ borderTop: "1px solid #F1EEE4" }}><span>{l.code} — {l.name}</span><span className="tabular">{fmt(l.solde)}</span></div>)}
          </div>
          <button onClick={importer} data-testid="reprise-valider" className="mt-3 text-xs px-3 py-1.5 rounded" style={{ background: "#152238", color: "#fff" }}>Enregistrer l'écriture d'ouverture</button>
        </div>
      )}
    </div>
  );
}

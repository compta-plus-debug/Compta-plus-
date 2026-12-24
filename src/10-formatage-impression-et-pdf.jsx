// ═══ MODULE ═══
// @module Formatage impression et pdf
// @depends CURRENCIES, CURRENT_CURRENCY, MENTION_EXPERT_COURTE, todayStr
// @exports HEADER_RGB, InvoiceSheet, MENTION_FRANCHISE_TCA, RecordedStamp, TicketBody
//   adresseClientFacture, connectThermalPrinter, disconnectThermalPrinter
//   downloadEtatsFinanciersPDF, downloadInvoicePDF, downloadTablePDF, factureDateHeure, fmt
//   getRememberedPrinterName, invoicePrefix, isThermalPrinterConnected, nifLigne, pdfSafe
//   printInvoiceBluetooth, tauxFactureTexte
// ═══ FIN DE L'EN-TÊTE ═══
// Mentions fiscales de la facture (nouveau Code fiscal : identité du vendeur et NIF obligatoires ; entreprise en
// franchise de TCA : mention « TCA non applicable - article 193 du CGI »). Sources à confirmer dans le texte officiel.
const MENTION_FRANCHISE_TCA = "TCA non applicable - article 193 du CGI";
// Article 191 : la facture mentionne le taux de TCA appliqué. Déduit des lignes (montant de taxe / sous-total).
function tauxFactureTexte(inv) {
  const taux = new Set();
  (inv && inv.lines || []).forEach((l) => { const st = Number(l.subtotal) || 0; if (st > 0) taux.add(Math.round(((Number(l.taxAmount) || 0) / st) * 1000) / 10); });
  const t = [...taux];
  if (t.length === 0) return "";
  return t.length === 1 ? String(t[0]).replace(".", ",") + " %" : "taux variables";
}
// Adresse du client à imprimer : seulement si l'administrateur n'a pas désactivé l'option (Administration → Entreprise).
function adresseClientFacture(inv, settings) {
  if (settings && settings.clientAddressOnInvoice === false) return "";
  return (inv && inv.clientAddress) || "";
}
// Préfixe de la série de numérotation des factures (réglable dans Administration ; « F » par défaut).
function invoicePrefix(settings) {
  const p = String((settings && settings.invoicePrefix) || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 8);
  return p || "F";
}
function nifLigne(settings) { return settings && String(settings.companyNIF || "").trim() ? "NIF : " + String(settings.companyNIF).trim() : ""; }

// ── Ticket / facture : date + heure d'émission, nombre d'articles, libellé du paiement ──
const _p2 = (n) => String(n).padStart(2, "0");
// « 23/10/2026 13:15 » : date de la vente + heure exacte d'émission (heure locale de l'appareil, tirée de createdAt).
// Si la vente a été saisie un autre jour que sa date, on le précise : « 20/10/2026 (saisie le 23/10/2026 13:15) ».
function factureDateHeure(inv) {
  const d = String((inv && inv.date) || "");
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  const dFr = m ? m[3] + "/" + m[2] + "/" + m[1] : d;
  const c = inv && inv.createdAt ? new Date(inv.createdAt) : null;
  if (!c || isNaN(c.getTime())) return dFr;
  const cIso = c.getFullYear() + "-" + _p2(c.getMonth() + 1) + "-" + _p2(c.getDate());
  const cFr = _p2(c.getDate()) + "/" + _p2(c.getMonth() + 1) + "/" + c.getFullYear();
  const h = _p2(c.getHours()) + ":" + _p2(c.getMinutes());
  return !m || cIso === m[0] ? dFr + " " + h : dFr + " (saisie le " + cFr + " " + h + ")";
}
function factureNbArticles(inv) { return ((inv && inv.lines) || []).reduce((t, l) => t + (Number(l.qty) || 0), 0); }
function factureModeLibelle(inv) {
  return inv.paymentMode === "caisse" ? "Espèces" : inv.paymentMode === "banque" ? "Banque" : inv.paymentMode === "don" ? "Don" : "Crédit";
}
// Lignes « Détails de paiement » : [libellé, montant] — le comptant est réglé en totalité ; le crédit montre les versements et le solde.
function facturePaiementLignes(inv) {
  const paid = (inv.payments || []).reduce((t, p) => t + (Number(p.amount) || 0), 0);
  const total = Number(inv.total) || 0;
  if (inv.paymentMode === "caisse" || inv.paymentMode === "banque") return [[factureModeLibelle(inv), total]];
  if (inv.paymentMode === "don") return [["Don", 0]];
  const out = [];
  if (paid > 0) out.push(["Versé", paid]);
  out.push(["Solde dû", Math.max(0, total - paid)]);
  return out;
}

// Corps du ticket (aperçu à l'écran et impression système). Mise en page : logo, titre, identité, numéro + date/heure,
// client, colonnes Article / Qté / Montant, nombre d'articles, grand « Montant total », détails de paiement.
function TicketBody({ inv, settings, tp }) {
  const row = { display: "flex", justifyContent: "space-between", gap: 6 };
  const sep = { borderTop: "1px dashed #000", margin: "8px 0" };
  const nif = nifLigne(settings);
  const adr = adresseClientFacture(inv, settings);
  const taux = tauxFactureTexte(inv);
  return (
    <>
      <div style={{ textAlign: "center", marginBottom: 8 }}>
        {settings.companyLogo && <img src={settings.companyLogo} alt="" data-testid={tp + "-logo"} style={{ width: 48, height: 48, objectFit: "contain", margin: "0 auto 6px", display: "block" }} />}
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 2 }}>Facture</div>
        <div style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.4 }}>{settings.companyName || "Mon Entreprise"}</div>
        {settings.companyAddress && <div style={{ fontSize: 9, lineHeight: 1.5 }}>{settings.companyAddress}</div>}
        {settings.companyPhone && <div style={{ fontSize: 9, lineHeight: 1.5 }}>{settings.companyPhone}</div>}
        {settings.companyEmail && <div style={{ fontSize: 9, lineHeight: 1.5, wordBreak: "break-all" }}>{settings.companyEmail}</div>}
        {nif && <div style={{ fontSize: 9, lineHeight: 1.5 }} data-testid="print-nif">{nif}</div>}
      </div>
      <div style={sep} />
      <div style={{ ...row, lineHeight: 1.6 }}><span>Facture <b>{inv.number}</b></span><span data-testid={tp + "-dateheure"}>{factureDateHeure(inv)}</span></div>
      <div style={sep} />
      <div style={{ lineHeight: 1.6 }}>
        <div>Client : {inv.client || "Client comptant"}</div>
        {inv.clientPhone && <div data-testid={tp + "-tel-client"}>Tél. : {inv.clientPhone}</div>}
        {adr && <div>Adresse : {adr}</div>}
        {inv.soldByName && <div>Vendeur : {inv.soldByName}</div>}
      </div>
      <div style={sep} />
      <div style={{ ...row, fontWeight: 700, marginBottom: 6 }}><span style={{ flex: 1 }}>Article</span><span style={{ width: 28, textAlign: "center" }}>Qté</span><span style={{ width: 62, textAlign: "right" }}>Montant</span></div>
      {(inv.lines || []).map((l, i) => (
        <div key={i} style={{ marginBottom: 8, lineHeight: 1.5 }}>
          <div style={{ wordBreak: "break-word" }}>{l.name}</div>
          <div className="tabular" style={{ ...row, color: "#222" }}><span style={{ flex: 1 }}>{fmt(l.price)}</span><span style={{ width: 28, textAlign: "center" }}>{l.qty}</span><span style={{ width: 62, textAlign: "right" }}>{fmt(l.subtotal)}</span></div>
        </div>
      ))}
      <div style={sep} />
      <div className="tabular" style={{ ...row, lineHeight: 1.7 }}><span>Articles au total</span><span>{factureNbArticles(inv)}</span></div>
      <div className="tabular" style={{ ...row, lineHeight: 1.7 }}><span>Sous-total HT</span><span>{fmt(inv.totalHT)}</span></div>
      {inv.globalDiscountAmount > 0 && <div className="tabular" style={{ ...row, lineHeight: 1.7 }}><span>Remise</span><span>-{fmt(inv.globalDiscountAmount)}</span></div>}
      {(inv.fees || []).map((f, i) => <div key={i} className="tabular" style={{ ...row, lineHeight: 1.7 }}><span>{f.label || "Frais"}</span><span>+{fmt(f.amount)}</span></div>)}
      <div className="tabular" style={{ ...row, lineHeight: 1.7 }}><span data-testid="print-taux">{inv.taxLabel || "Taxe"}{taux ? " (" + taux + ")" : ""}</span><span>{fmt(inv.totalTax)}</span></div>
      <div style={sep} />
      <div style={{ fontWeight: 700, fontSize: 11, marginTop: 4 }}>Montant total</div>
      <div className="tabular" data-testid={tp + "-total"} style={{ textAlign: "right", fontWeight: 800, fontSize: 20, lineHeight: 1.4, marginBottom: 4 }}>{fmt(inv.total)}</div>
      <div style={sep} />
      <div style={{ fontWeight: 700, marginBottom: 4 }}>Détails de paiement :</div>
      {facturePaiementLignes(inv).map(([lib, mt], i) => <div key={i} className="tabular" style={{ ...row, lineHeight: 1.7 }}><span>{lib}</span><span>{fmt(mt)}</span></div>)}
      <div style={sep} />
      <div style={{ textAlign: "center", fontSize: 9, lineHeight: 1.6 }}>
        {settings.tcaFranchise && <><span data-testid="print-franchise">{MENTION_FRANCHISE_TCA}</span><br /></>}
        Merci de votre confiance !
        {settings.invoiceFooterNote && settings.invoiceFooterNote.trim() && <><br />{settings.invoiceFooterNote.trim()}</>}
      </div>
    </>
  );
}

// Aperçu à l'écran d'une facture, identique à la feuille qui sort de l'imprimante (A4 ou ticket 80/58 mm selon le
// format choisi dans Administration). Utilisé par Comptes clients ; l'impression de la caisse garde sa propre mise en page.
function InvoiceSheet({ invoice, settings, testPrefix }) {
  const inv = invoice || {};
  const tp = testPrefix || "apercu";
  const paid = (inv.payments || []).reduce((t, p) => t + (Number(p.amount) || 0), 0);
  const reste = Math.max(0, (inv.total || 0) - paid);
  const modeTxt = inv.paymentMode === "caisse" ? "Caisse" : inv.paymentMode === "banque" ? "Banque" : inv.paymentMode === "don" ? "Don" : "Crédit";
  const nif = nifLigne(settings);
  const ticket = settings.receiptFormat === "ticket80" || settings.receiptFormat === "ticket58";
  if (ticket) {
    return (
      <div style={{ color: "#000", background: "#fff", fontFamily: "'IBM Plex Mono', monospace", fontSize: 10, width: settings.receiptFormat === "ticket80" ? "74mm" : "52mm", maxWidth: "100%", margin: "0 auto", padding: "12px 8px" }} data-testid={tp + "-ticket"}>
        <TicketBody inv={inv} settings={settings} tp={tp} />
      </div>
    );
  }
  const th = { textAlign: "right", padding: "10px 6px" };
  const td = { textAlign: "right", padding: "10px 6px" };
  const flex = { display: "flex", justifyContent: "space-between", padding: "5px 0" };
  return (
    <div style={{ color: "#152238", background: "#fff", fontFamily: "'Inter', sans-serif", width: "100%", maxWidth: 794, minHeight: 400, margin: "0 auto", padding: "32px 36px", boxSizing: "border-box" }} data-testid={tp + "-a4"}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 28, borderBottom: "2px solid #152238", paddingBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          {settings.companyLogo && <img src={settings.companyLogo} alt="" data-testid={tp + "-logo"} style={{ width: 60, height: 60, objectFit: "contain", flexShrink: 0 }} />}
          <div>
            <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.2 }}>{settings.companyName || "Mon Entreprise"}</div>
            {settings.companyAddress && <div style={{ fontSize: 12, color: "#555", marginTop: 2 }}>{settings.companyAddress}</div>}
            {(settings.companyPhone || settings.companyEmail) && <div style={{ fontSize: 12, color: "#555", marginTop: 1 }}>{[settings.companyPhone, settings.companyEmail].filter(Boolean).join(" · ")}</div>}
            {nif && <div style={{ fontSize: 12, color: "#555", marginTop: 1 }}>{nif}</div>}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>FACTURE</div>
          <div className="tabular" style={{ fontSize: 13, lineHeight: 1.6 }}>N° {inv.number}</div>
          <div className="tabular" style={{ fontSize: 13, lineHeight: 1.6 }} data-testid={tp + "-dateheure"}>{factureDateHeure(inv)}</div>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 24, fontSize: 13 }}>
        <div>
          <div style={{ color: "#888", fontSize: 11, textTransform: "uppercase", letterSpacing: 1 }}>Facturé à</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{inv.client || "Client comptant"}</div>
          {inv.clientPhone && <div style={{ fontSize: 12, color: "#555", marginTop: 3 }} data-testid={tp + "-tel-client"}>Tél. : {inv.clientPhone}</div>}
          {adresseClientFacture(inv, settings) && <div style={{ fontSize: 12, color: "#555", marginTop: 3 }} data-testid="facture-adresse-client">{adresseClientFacture(inv, settings)}</div>}
          {inv.soldByName && <div style={{ fontSize: 12, color: "#7A7460", marginTop: 2 }}>Vendeur : {inv.soldByName}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ color: "#888", fontSize: 11, textTransform: "uppercase", letterSpacing: 1 }}>Statut</div>
          <div style={{ fontWeight: 600, marginTop: 2 }}>{inv.status === "payée" ? "Payée" : inv.status === "partielle" ? `Partiellement payée (reste ${fmt(reste)})` : inv.status === "annulée" ? "Annulée" : "Impayée"}</div>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr style={{ borderBottom: "1px solid #152238" }}>
            <th style={{ ...th, textAlign: "left" }}>Article</th><th style={th}>Qté</th><th style={th}>Prix unit.</th><th style={th}>Remise</th><th style={th}>Sous-total HT</th><th style={th}>{inv.taxLabel || "Taxe"}</th>
          </tr></thead>
          <tbody>
            {(inv.lines || []).map((l, i) => (
              <tr key={i} style={{ borderBottom: "1px solid #E4DFD1" }}>
                <td style={{ padding: "10px 6px" }}>{l.name}</td>
                <td className="tabular" style={td}>{l.qty}</td><td className="tabular" style={td}>{fmt(l.price)}</td>
                <td className="tabular" style={td}>{l.discountAmt > 0 ? `-${fmt(l.discountAmt)}` : l.discountPct > 0 ? `-${l.discountPct}%` : "—"}</td>
                <td className="tabular" style={td}>{fmt(l.subtotal)}</td><td className="tabular" style={td}>{fmt(l.taxAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <div style={{ width: 260, maxWidth: "100%", fontSize: 13 }}>
          <div className="tabular" style={flex}><span>Sous-total HT</span><span>{fmt(inv.totalHT)}</span></div>
          {inv.globalDiscountAmount > 0 && <div className="tabular" style={flex}><span>Remise globale</span><span>-{fmt(inv.globalDiscountAmount)}</span></div>}
          {(inv.fees || []).map((f, i) => <div key={i} className="tabular" style={flex}><span>{f.label || "Frais"}</span><span>+{fmt(f.amount)}</span></div>)}
          <div className="tabular" style={flex}><span>{inv.taxLabel || "Taxe"}{tauxFactureTexte(inv) ? " (" + tauxFactureTexte(inv) + ")" : ""}</span><span>{fmt(inv.totalTax)}</span></div>
          <div className="tabular" style={{ ...flex, padding: "8px 0", borderTop: "2px solid #152238", marginTop: 4, fontWeight: 700, fontSize: 15 }}><span>Total {inv.totalTax > 0 ? "TTC" : ""}</span><span>{fmt(inv.total)}</span></div>
        </div>
      </div>
      <div style={{ marginTop: 32, fontSize: 12, color: "#888", borderTop: "1px solid #E4DFD1", paddingTop: 12 }}>
        Mode de paiement : {modeTxt} — Merci de votre confiance.
        {(inv.payments || []).length > 0 && <div style={{ marginTop: 4 }}>Versé : {fmt(paid)} — Solde dû : {fmt(reste)}</div>}
        {settings.tcaFranchise && <div style={{ marginTop: 6 }}>{MENTION_FRANCHISE_TCA}</div>}
        <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: 240, fontSize: 11, color: "#555" }}>Visa de l'entreprise et signature :<div style={{ height: 70, border: "1px solid #999", marginTop: 4 }} /></div>
        </div>
        {settings.invoiceFooterNote && settings.invoiceFooterNote.trim() && <div style={{ marginTop: 6 }}>{settings.invoiceFooterNote.trim()}</div>}
      </div>
    </div>
  );
}

const fmt = (n) => {
  const code = CURRENT_CURRENCY;
  const locale = CURRENCIES[code]?.locale || "fr-FR";
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: code, maximumFractionDigits: 0 }).format(n || 0);
  } catch (e) {
    return `${Math.round(n || 0)} ${code}`;
  }
};

// Formate un horodatage ISO (createdAt) en "12/08/2026 à 14:32:07" (heure locale de
// l'appareil). Utilisé partout où on affiche à quel moment exact une opération a
// réellement été enregistrée dans le système — distinct de la "date" saisie par
// l'utilisateur, qui peut être antidatée ou postdatée volontairement.
const fmtTimestamp = (iso) => {
  if (!iso) return null;
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    const datePart = d.toLocaleDateString("fr-FR");
    const timePart = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    return `${datePart} à ${timePart}`;
  } catch (e) { return null; }
};

// Petit composant réutilisable : ligne discrète "Enregistré le ... à ..." affichée
// sous une ligne de tableau ou dans un panneau de détail, dans tous les modules.
const RecordedStamp = ({ createdAt }) => {
  const label = fmtTimestamp(createdAt);
  if (!label) return null;
  return <div className="text-xs mt-0.5" style={{ color: "#A39C87" }}>Enregistré le {label}</div>;
};

// --- Impression directe sur mini-imprimante thermique Bluetooth (ESC/POS via Web
// Bluetooth) ------------------------------------------------------------------
// Contrairement à window.print() (qui dépend de la boîte de dialogue d'impression
// du système, et donc d'une appli tierce type RawBT pour convertir en ESC/POS), le
// navigateur se connecte ici DIRECTEMENT à l'imprimante en Bluetooth Low Energy
// (API navigator.bluetooth) et lui envoie lui-même les commandes ESC/POS. Zéro
// appli à installer côté vendeur, une seule connexion à faire une fois par session.
//
// Limite connue : l'API Web Bluetooth n'existe que sur Chrome/Edge (desktop et
// Android) — pas sur Safari/iOS (restriction d'Apple, pas un manque côté Compta+).
//
// Les imprimantes thermiques chinoises bon marché (GOOJPRT, "Cat printer", etc.)
// exposent en général l'une de ces 3 paires service/caractéristique BLE pour
// recevoir des données en écriture — on essaie chacune dans l'ordre jusqu'à ce
// qu'une connexion réussisse, car ça varie selon le lot de fabrication même pour
// un modèle identique.
const BLE_PRINTER_CANDIDATES = [
  { service: "49535343-fe7d-4ae5-8fa9-9fafd205e455", write: "49535343-8841-43f4-a8d4-ecbe34729bb3" }, // ISSC Transparent UART (GOOJPRT PT-210 et clones)
  { service: "000018f0-0000-1000-8000-00805f9b34fb", write: "00002af1-0000-1000-8000-00805f9b34fb" },
  { service: "0000fee7-0000-1000-8000-00805f9b34fb", write: "0000fec7-0000-1000-8000-00805f9b34fb" },
];
const BLE_PRINTER_NAME_KEY = "comptaplus_bt_printer_name";
let _btPrinter = { device: null, characteristic: null };

function isThermalPrinterConnected() {
  return !!(_btPrinter.device && _btPrinter.device.gatt && _btPrinter.device.gatt.connected && _btPrinter.characteristic);
}
function getRememberedPrinterName() {
  try { return localStorage.getItem(BLE_PRINTER_NAME_KEY) || ""; } catch (e) { return ""; }
}

// Ouvre la fenêtre native de sélection Bluetooth du téléphone, se connecte, et
// trouve laquelle des paires service/caractéristique ci-dessus fonctionne sur
// l'appareil choisi. Doit être appelée depuis un clic direct de l'utilisateur
// (exigence du navigateur pour l'API Web Bluetooth, question de sécurité).
async function connectThermalPrinter() {
  if (!navigator.bluetooth) {
    throw new Error("Bluetooth non disponible sur ce navigateur. Utilisez Chrome sur Android (pas Safari/iPhone).");
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_CANDIDATES.map((c) => c.service),
  });
  const server = await device.gatt.connect();
  let found = null;
  for (const candidate of BLE_PRINTER_CANDIDATES) {
    try {
      const service = await server.getPrimaryService(candidate.service);
      const characteristic = await service.getCharacteristic(candidate.write);
      found = characteristic;
      break;
    } catch (e) { /* ce candidat ne correspond pas à cet appareil, on essaie le suivant */ }
  }
  if (!found) {
    try { device.gatt.disconnect(); } catch (e) {}
    throw new Error("Imprimante connectée en Bluetooth, mais son protocole n'a pas été reconnu. Contactez le support avec le nom exact du modèle.");
  }
  device.addEventListener("gattserverdisconnected", () => {
    _btPrinter = { device: null, characteristic: null };
  });
  _btPrinter = { device, characteristic: found };
  try { localStorage.setItem(BLE_PRINTER_NAME_KEY, device.name || "Imprimante"); } catch (e) {}
  return device.name || "Imprimante";
}

function disconnectThermalPrinter() {
  try { if (_btPrinter.device && _btPrinter.device.gatt) _btPrinter.device.gatt.disconnect(); } catch (e) {}
  _btPrinter = { device: null, characteristic: null };
}

// Envoie les octets à l'imprimante par petits blocs — les caractéristiques BLE
// refusent les écritures trop volumineuses d'un coup (limite typique ~180-512
// octets selon l'appareil).
async function writeToThermalPrinter(bytes) {
  const chunkSize = 100;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    await _btPrinter.characteristic.writeValue(chunk);
  }
}

// Remplace chaque caractère accentué par son équivalent sans accent. En théorie,
// un encodage CP1252/Latin-1 correct devrait suffire (voir plus bas), mais dans la
// pratique, le firmware de certaines imprimantes bon marché (confirmé sur le
// GOOJPRT PT-210 en test réel) n'affiche pas ces caractères correctement, peu
// importe l'octet envoyé. Plutôt que parier sur un réglage de police propre à
// chaque modèle, on évite complètement le problème : le texte reste lisible sur
// n'importe quel matériel, au prix de l'accent.
const ACCENT_FOLD = { "à": "a", "â": "a", "ä": "a", "á": "a", "ã": "a", "å": "a", "À": "A", "Â": "A", "Ä": "A", "Á": "A",
  "é": "e", "è": "e", "ê": "e", "ë": "e", "É": "E", "È": "E", "Ê": "E", "Ë": "E",
  "î": "i", "ï": "i", "í": "i", "ì": "i", "Î": "I", "Ï": "I",
  "ô": "o", "ö": "o", "ó": "o", "ò": "o", "õ": "o", "Ô": "O", "Ö": "O",
  "û": "u", "ü": "u", "ú": "u", "ù": "u", "Û": "U", "Ü": "U",
  "ç": "c", "Ç": "C", "ñ": "n", "Ñ": "N", "œ": "oe", "Œ": "OE" };
function foldAccents(str) {
  return String(str ?? "").replace(/[àâäáãåÀÂÄÁéèêëÉÈÊËîïíìÎÏôöóòõÔÖûüúùÛÜçÇñÑœŒ]/g, (ch) => ACCENT_FOLD[ch] || ch);
}

// Encodage des caractères accentués français : la plupart de ces imprimantes ne
// comprennent pas l'UTF-8 (multi-octets) mais un jeu de caractères sur un seul
// octet (CP1252/Latin-1), où les lettres accentuées françaises (é, è, à, ç, ô...)
// occupent justement les mêmes codes qu'en Unicode ≤ 255. Quelques symboles
// spécifiques (œ, Œ, guillemets typographiques) sont mappés à la main car ils
// sortent de cette plage. Les accents sont malgré tout retirés au préalable (voir
// foldAccents ci-dessus) avant d'arriver ici, pour les imprimantes qui ignorent cet
// encodage — cette fonction reste utile pour les guillemets/tirets typographiques.
const CP1252_EXTRA = { "œ": 0x9c, "Œ": 0x8c, "€": 0x80, "’": 0x27, "‘": 0x27, "“": 0x22, "”": 0x22, "–": 0x2d, "—": 0x2d, "…": "...", "\u00A0": 0x20, "\u202F": 0x20 };
function escposTextToBytes(str) {
  const out = [];
  for (const ch of foldAccents(str)) {
    const mapped = CP1252_EXTRA[ch];
    if (typeof mapped === "string") { for (const c2 of mapped) out.push(c2.charCodeAt(0)); continue; }
    if (typeof mapped === "number") { out.push(mapped); continue; }
    const code = ch.charCodeAt(0);
    out.push(code <= 0xff ? code : 0x3f); // caractère non supporté -> "?"
  }
  return out;
}

// Découpe un texte en lignes ne dépassant pas `width` caractères, en coupant de
// préférence sur un espace plutôt qu'en plein milieu d'un mot.
function wrapPlain(str, width) {
  const words = String(str ?? "").split(" ");
  const lines = [];
  let cur = "";
  for (const w of words) {
    const candidate = cur ? cur + " " + w : w;
    if (candidate.length > width) {
      if (cur) lines.push(cur);
      if (w.length > width) {
        // Le mot seul dépasse la largeur de la ligne (ex. une longue adresse
        // email) : on le découpe en plusieurs lignes complètes plutôt que de
        // couper silencieusement les derniers caractères (perdus autrement).
        let rest = w;
        while (rest.length > width) {
          lines.push(rest.slice(0, width));
          rest = rest.slice(width);
        }
        cur = rest;
      } else {
        cur = w;
      }
    } else {
      cur = candidate;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [""];
}
// Aligne deux morceaux de texte sur une même ligne (gauche + droite), avec des
// espaces au milieu — utilisé pour "qté x prix ... sous-total" et les totaux.
function twoCols(left, right, width) {
  left = String(left ?? ""); right = String(right ?? "");
  const space = Math.max(1, width - left.length - right.length);
  if (left.length + right.length >= width) {
    left = left.slice(0, Math.max(0, width - right.length - 1));
    return left + " " + right;
  }
  return left + " ".repeat(space) + right;
}

// Commandes ESC/POS de base
const ESC_INIT = [0x1b, 0x40];
const ESC_ALIGN = (n) => [0x1b, 0x61, n]; // 0 gauche, 1 centre, 2 droite
const ESC_BOLD = (on) => [0x1b, 0x45, on ? 1 : 0];
const ESC_FEED = (n) => [0x1b, 0x64, n];
const LF = [0x0a];

// Construit le ticket complet en octets ESC/POS prêts à envoyer à l'imprimante,
// à partir des mêmes données de facture que downloadInvoiceTicketPDF ci-dessous.
// charsPerLine=32 correspond à la largeur d'impression réelle du GOOJPRT PT-210
// (384 points / 12 points par caractère en police standard) — indépendant du
// réglage "Format d'impression" (A4/ticket80/58) qui, lui, ne concerne que le PDF
// et l'impression système.
function buildInvoiceEscPos(inv, settings, charsPerLine = 32, logoBytes = null) {
  const bytes = [];
  const push = (arr) => bytes.push(...arr);
  const line = (str = "") => { push(escposTextToBytes(str)); push(LF); };
  const dashLine = () => line("-".repeat(charsPerLine));
  const blank = () => push(LF);
  const GS_SIZE = (n) => [0x1d, 0x21, n]; // 0x00 normal, 0x11 double largeur + hauteur
  const ESC_SPACING = (n) => [0x1b, 0x33, n]; // interligne un peu plus aéré (lignes moins collées)

  push(ESC_INIT);
  push(ESC_SPACING(36));
  push(ESC_ALIGN(1));
  if (logoBytes && logoBytes.length) { push(logoBytes); blank(); }
  push(ESC_BOLD(true));
  line("Facture");
  line(settings.companyName || "Mon Entreprise");
  push(ESC_BOLD(false));
  // Coordonnées en petite police (police B : 42 caractères par ligne) pour qu'une adresse e-mail longue ne soit pas coupée.
  const wB = Math.round(charsPerLine * 1.3);
  push([0x1b, 0x4d, 0x01]);
  if (settings.companyAddress) wrapPlain(settings.companyAddress, wB).forEach(line);
  if (settings.companyPhone) wrapPlain(settings.companyPhone, wB).forEach(line);
  if (settings.companyEmail) wrapPlain(settings.companyEmail, wB).forEach(line);
  if (nifLigne(settings)) line(nifLigne(settings));
  push([0x1b, 0x4d, 0x00]);
  push(ESC_ALIGN(0));
  dashLine();

  { const g = `Facture ${inv.number}`, d = factureDateHeure(inv);
    if (g.length + d.length + 1 <= charsPerLine) line(twoCols(g, d, charsPerLine)); else { wrapPlain(g, charsPerLine).forEach(line); wrapPlain(d, charsPerLine).forEach(line); } }
  dashLine();
  wrapPlain(`Client : ${inv.client || "Client comptant"}`, charsPerLine).forEach(line);
  if (inv.clientPhone) line(`Tel : ${inv.clientPhone}`);
  if (adresseClientFacture(inv, settings)) wrapPlain(`Adresse : ${adresseClientFacture(inv, settings)}`, charsPerLine).forEach(line);
  if (inv.soldByName) line(`Vendeur : ${inv.soldByName}`);
  dashLine();

  push(ESC_BOLD(true));
  line(twoCols("Article  (prix x qte)", "Montant", charsPerLine));
  push(ESC_BOLD(false));
  (inv.lines || []).forEach((l) => {
    wrapPlain(l.name, charsPerLine).forEach(line);
    line(twoCols(`${fmt(l.price)} x ${l.qty}`, fmt(l.subtotal), charsPerLine));
    blank();
  });
  dashLine();

  line(twoCols("Articles au total", String(factureNbArticles(inv)), charsPerLine));
  line(twoCols("Sous-total HT", fmt(inv.totalHT), charsPerLine));
  if (inv.globalDiscountAmount > 0) line(twoCols("Remise", `-${fmt(inv.globalDiscountAmount)}`, charsPerLine));
  (inv.fees || []).forEach((f) => line(twoCols(f.label || "Frais", `+${fmt(f.amount)}`, charsPerLine)));
  line(twoCols(inv.taxLabel || "Taxe", fmt(inv.totalTax), charsPerLine));
  dashLine();
  push(ESC_BOLD(true));
  line("Montant total");
  push(ESC_BOLD(false));
  // Grand total, à droite, en double taille (comme sur le ticket modèle)
  push(ESC_ALIGN(2)); push(ESC_BOLD(true)); push(GS_SIZE(0x11));
  line(fmt(inv.total));
  push(GS_SIZE(0x00)); push(ESC_BOLD(false)); push(ESC_ALIGN(0));
  dashLine();

  push(ESC_BOLD(true));
  line("Details de paiement :");
  push(ESC_BOLD(false));
  facturePaiementLignes(inv).forEach(([lib, mt]) => line(twoCols(lib, fmt(mt), charsPerLine)));
  dashLine();

  push(ESC_ALIGN(1));
  if (settings.tcaFranchise) wrapPlain(MENTION_FRANCHISE_TCA, charsPerLine).forEach(line);
  line("Merci de votre confiance !");
  if (settings.invoiceFooterNote && settings.invoiceFooterNote.trim()) {
    wrapPlain(settings.invoiceFooterNote.trim(), charsPerLine).forEach(line);
  }
  push(ESC_FEED(4)); // marge pour la déchirure manuelle du papier (pas de massicot sur le PT-210)
  return new Uint8Array(bytes);
}

// Convertit le logo de l'entreprise (image encodée) en image noir et blanc pour l'imprimante thermique
// (commande « raster » GS v 0). Largeur limitée à 160 points ; les zones transparentes restent blanches.
// Renvoie null si le logo est absent ou illisible : le ticket s'imprime alors sans logo, sans erreur.
function escposLogoBytes(dataUrl, maxDots = 160) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof document === "undefined") return resolve(null);
    let done = false;
    const fin = (v) => { if (!done) { done = true; resolve(v); } };
    setTimeout(() => fin(null), 4000);
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const ratio = Math.min(1, maxDots / Math.max(img.width, img.height));
          const w = Math.max(8, Math.round(img.width * ratio / 8) * 8) || 8;
          const h = Math.max(1, Math.round(img.height * (w / img.width)));
          const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
          const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
          const px = cx.getImageData(0, 0, w, h).data;
          const wb = w / 8; const out = [0x1d, 0x76, 0x30, 0x00, wb & 255, wb >> 8, h & 255, h >> 8];
          for (let y = 0; y < h; y++) for (let bx = 0; bx < wb; bx++) {
            let b = 0;
            for (let k = 0; k < 8; k++) { const i = (y * w + bx * 8 + k) * 4; const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2]; if (lum < 140) b |= 0x80 >> k; }
            out.push(b);
          }
          fin(out);
        } catch (e) { fin(null); }
      };
      img.onerror = () => fin(null);
      img.src = dataUrl;
    } catch (e) { fin(null); }
  });
}

// Point d'entrée appelé depuis les boutons "Imprimer (Bluetooth)" — se connecte
// automatiquement si aucune imprimante n'est déjà attachée à cette session.
async function printInvoiceBluetooth(inv, settings, showToast) {
  try {
    if (!isThermalPrinterConnected()) {
      showToast && showToast("Choisissez l'imprimante dans la liste Bluetooth…");
      await connectThermalPrinter();
    }
    const logoBytes = await escposLogoBytes(settings.companyLogo);
    const bytes = buildInvoiceEscPos(inv, settings, 32, logoBytes);
    await writeToThermalPrinter(bytes);
    showToast && showToast("Ticket envoyé à l'imprimante.");
  } catch (e) {
    showToast && showToast("Impression Bluetooth impossible. Vérifiez que l\'imprimante est allumée et à portée, puis réessayez.");
  }
}

// --- Génération de vrais fichiers PDF téléchargeables (jsPDF, chargé via CDN dans
// index.html) — déclenche un téléchargement direct du fichier, contrairement à
// window.print() qui dépend de la boîte de dialogue d'impression du système et se
// révèle peu fiable pour "Enregistrer en PDF" sur certains navigateurs mobiles
// (Android/iOS). Utilisé pour les factures et les rapports comptables.
const HEADER_RGB = [21, 34, 56];

// jsPDF utilise les polices PDF standards (Helvetica/Times/Courier), qui ne
// contiennent pas le caractère d'espace fine insécable qu'utilise Intl.NumberFormat
// (fmt()) comme séparateur de milliers en français — ce caractère s'affiche alors
// comme un symbole de remplacement (souvent une barre oblique visible dans le PDF)
// au lieu d'un simple espace. On le remplace par une espace normale uniquement au
// moment d'écrire dans le PDF — l'affichage à l'écran, lui, n'a jamais ce problème
// (les polices web gèrent ce caractère correctement) et reste inchangé.
const pdfSafe = (s) => String(s ?? "").replace(/[\u00A0\u202F\u2000-\u200B\u2007\u2009]/g, " ");

// Génère un PDF en format ticket étroit (58 ou 80 mm), mise en page condensée dédiée
// — pas simplement le PDF A4 rétréci. Une seule colonne, texte centré pour l'en-tête,
// séparateurs en pointillés, adapté à l'impression sur mini-imprimante (via pilote
// système standard — voir note dans l'interface pour les limites de ce mécanisme).
function downloadInvoiceTicketPDF(inv, settings, widthMm) {
  if (!window.jspdf) { alert("Le générateur de PDF n'a pas fini de charger — réessayez dans quelques secondes."); return; }
  const { jsPDF } = window.jspdf;
  const lineCount = (inv.lines || []).length;
  const estHeight = 130 + lineCount * 12 + (inv.fees || []).length * 6;
  const doc = new jsPDF({ unit: "mm", format: [widthMm, Math.max(120, estHeight)] });
  const cx = widthMm / 2;
  const margin = 4;
  const R = widthMm - margin;
  const innerW = widthMm - margin * 2;
  let y = 6;
  const dashLine = () => { y += 1; doc.setLineDashPattern([0.5, 0.5], 0); doc.line(margin, y, R, y); doc.setLineDashPattern([], 0); y += 5; };
  const centered = (txt, size, bold) => {
    doc.setFontSize(size); doc.setFont(undefined, bold ? "bold" : "normal");
    doc.splitTextToSize(pdfSafe(txt), innerW).forEach((t) => { doc.text(t, cx, y, { align: "center" }); y += size * 0.5 + 0.8; });
  };
  const duo = (l, r, size, bold) => { doc.setFontSize(size); doc.setFont(undefined, bold ? "bold" : "normal"); doc.text(pdfSafe(l), margin, y); doc.text(pdfSafe(r), R, y, { align: "right" }); y += size * 0.5 + 1.6; };

  if (settings.companyLogo) {
    try { doc.addImage(settings.companyLogo, "JPEG", cx - 8, y, 16, 16); y += 19; } catch (e) {}
  }
  centered("Facture", 11, true);
  centered(settings.companyName || "Mon Entreprise", 10, true);
  if (settings.companyAddress) centered(settings.companyAddress, 7, false);
  if (settings.companyPhone) centered(settings.companyPhone, 7, false);
  if (settings.companyEmail) centered(settings.companyEmail, 7, false);
  if (nifLigne(settings)) centered(nifLigne(settings), 7, false);
  dashLine();

  duo(`Facture ${inv.number}`, factureDateHeure(inv), 7.5, false);
  dashLine();
  doc.setFont(undefined, "normal"); doc.setFontSize(8);
  doc.splitTextToSize(pdfSafe(`Client : ${inv.client || "Client comptant"}`), innerW).forEach((t) => { doc.text(t, margin, y); y += 4.2; });
  if (inv.clientPhone) { doc.text(pdfSafe(`Tél. : ${inv.clientPhone}`), margin, y); y += 4.2; }
  if (adresseClientFacture(inv, settings)) { doc.splitTextToSize(pdfSafe(`Adresse : ${adresseClientFacture(inv, settings)}`), innerW).forEach((t) => { doc.text(t, margin, y); y += 4.2; }); }
  if (inv.soldByName) { doc.text(pdfSafe(`Vendeur : ${inv.soldByName}`), margin, y); y += 4.2; }
  dashLine();

  duo("Article", "Montant", 7.5, true);
  y += 1;
  (inv.lines || []).forEach((l) => {
    doc.setFont(undefined, "normal"); doc.setFontSize(7.5);
    doc.splitTextToSize(pdfSafe(l.name), innerW).forEach((t) => { doc.text(t, margin, y); y += 3.8; });
    doc.text(pdfSafe(`${fmt(l.price)} x ${l.qty}`), margin, y);
    doc.text(pdfSafe(fmt(l.subtotal)), R, y, { align: "right" });
    y += 6;
  });
  dashLine();

  duo("Articles au total", String(factureNbArticles(inv)), 7.5, false);
  duo("Sous-total HT", fmt(inv.totalHT), 7.5, false);
  if (inv.globalDiscountAmount > 0) duo("Remise", `-${fmt(inv.globalDiscountAmount)}`, 7.5, false);
  (inv.fees || []).forEach((f) => duo(f.label || "Frais", `+${fmt(f.amount)}`, 7.5, false));
  duo(inv.taxLabel || "Taxe", fmt(inv.totalTax), 7.5, false);
  dashLine();
  doc.setFont(undefined, "bold"); doc.setFontSize(8); doc.text("Montant total", margin, y); y += 7;
  doc.setFontSize(14); doc.text(pdfSafe(fmt(inv.total)), R, y, { align: "right" }); y += 4;
  dashLine();

  doc.setFont(undefined, "bold"); doc.setFontSize(8); doc.text("Détails de paiement :", margin, y); y += 5;
  facturePaiementLignes(inv).forEach(([lib, mt]) => duo(lib, fmt(mt), 7.5, false));
  dashLine();

  if (settings.tcaFranchise) centered(MENTION_FRANCHISE_TCA, 7, false);
  centered("Merci de votre confiance !", 7.5, false);
  if (settings.invoiceFooterNote && settings.invoiceFooterNote.trim()) { y += 1; centered(settings.invoiceFooterNote.trim(), 7, false); }

  doc.save(`Facture-${inv.number}-ticket.pdf`);
}

function downloadInvoicePDF(inv, settings) {
  if (settings.receiptFormat === "ticket80") return downloadInvoiceTicketPDF(inv, settings, 80);
  if (settings.receiptFormat === "ticket58") return downloadInvoiceTicketPDF(inv, settings, 58);
  if (!window.jspdf) { alert("Le générateur de PDF n'a pas fini de charger — réessayez dans quelques secondes."); return; }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const pageRight = 196; // marge droite (A4, 210mm de large moins ~14mm de marge)
  // Logo en en-tête (n'échoue jamais le PDF si l'image est invalide/corrompue — la
  // génération continue sans logo dans ce cas).
  let headerX = 14;
  if (settings.companyLogo) {
    try { doc.addImage(settings.companyLogo, "JPEG", 14, 10, 18, 18); headerX = 36; } catch (e) {}
  }
  doc.setFontSize(16);
  doc.text(pdfSafe(settings.companyName || "Mon Entreprise"), headerX, 18);
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  let y = 24;
  if (settings.companyAddress) { doc.text(pdfSafe(settings.companyAddress), headerX, y); y += 5; }
  const contact = [settings.companyPhone, settings.companyEmail].filter(Boolean).join("  ·  ");
  if (contact) { doc.text(pdfSafe(contact), headerX, y); y += 5; }
  if (nifLigne(settings)) { doc.text(pdfSafe(nifLigne(settings)), headerX, y); y += 5; }
  // Bloc "FACTURE / N° / date" aligné à droite sur la marge de page (pas seulement
  // aligné à gauche sur un même point de départ) — évite l'effet "en escalier" que
  // donnaient des lignes de largeurs différentes toutes démarrées au même endroit.
  doc.setTextColor(21, 34, 56);
  doc.setFontSize(14);
  doc.text("FACTURE", pageRight, 18, { align: "right" });
  doc.setFontSize(10);
  doc.text(pdfSafe(`N° ${inv.number}`), pageRight, 25, { align: "right" });
  doc.text(pdfSafe(factureDateHeure(inv)), pageRight, 30, { align: "right" });
  // Séparateur horizontal sous tout l'en-tête, pour la même clarté visuelle que la
  // version imprimée depuis l'écran (bordure sous l'en-tête).
  const headerBottom = Math.max(y + 4, settings.companyLogo ? 32 : 24);
  doc.setDrawColor(21, 34, 56);
  doc.setLineWidth(0.6);
  doc.line(14, headerBottom, pageRight, headerBottom);
  doc.setTextColor(21, 34, 56);
  doc.setFontSize(10);
  doc.text(pdfSafe(`Client : ${inv.client || "Client comptant"}`), 14, headerBottom + 8);
  let clientY = headerBottom + 8;
  doc.setFontSize(9);
  if (inv.clientPhone) { clientY += 5; doc.text(pdfSafe(`Tél. : ${inv.clientPhone}`), 14, clientY); }
  if (adresseClientFacture(inv, settings)) { clientY += 5; doc.text(pdfSafe(`Adresse : ${adresseClientFacture(inv, settings)}`), 14, clientY); }
  doc.setFontSize(10);
  doc.autoTable({
    startY: clientY + 7,
    head: [["Article", "Qté", "Prix unit.", "Remise", "Sous-total HT", inv.taxLabel || "Taxe"]],
    body: (inv.lines || []).map((l) => [
      l.name, String(l.qty), fmt(l.price),
      l.discountAmt > 0 ? `-${fmt(l.discountAmt)}` : l.discountPct > 0 ? `-${l.discountPct}%` : "—",
      fmt(l.subtotal), fmt(l.taxAmount),
    ].map(pdfSafe)),
    styles: { fontSize: 9, cellPadding: 3.2 },
    headStyles: { fillColor: HEADER_RGB },
  });
  let ty = doc.lastAutoTable.finalY + 10;
  doc.setFontSize(10);
  doc.text(pdfSafe(`Sous-total HT : ${fmt(inv.totalHT)}`), 130, ty); ty += 6;
  if (inv.globalDiscountAmount > 0) { doc.text(pdfSafe(`Remise globale : -${fmt(inv.globalDiscountAmount)}`), 130, ty); ty += 6; }
  (inv.fees || []).forEach((f) => { doc.text(pdfSafe(`${f.label || "Frais"} : +${fmt(f.amount)}`), 130, ty); ty += 6; });
  doc.text(pdfSafe(`${inv.taxLabel || "Taxe"}${tauxFactureTexte(inv) ? " (" + tauxFactureTexte(inv) + ")" : ""} : ${fmt(inv.totalTax)}`), 130, ty); ty += 8;
  doc.setFontSize(12);
  doc.text(pdfSafe(`Total : ${fmt(inv.total)}`), 130, ty); ty += 10;
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text(pdfSafe(`Mode de paiement : ${inv.paymentMode === "caisse" ? "Caisse" : inv.paymentMode === "banque" ? "Banque" : inv.paymentMode === "don" ? "Don" : "Crédit"}`), 14, ty);
  if ((inv.payments || []).length > 0) {
    ty += 5;
    const paidTotal = inv.payments.reduce((s, p) => s + p.amount, 0);
    const balance = Math.max(0, (inv.total || 0) - paidTotal);
    doc.text(pdfSafe(`Versé : ${fmt(paidTotal)} — Solde dû : ${fmt(balance)}`), 14, ty);
  }
  if (settings.invoiceFooterNote && settings.invoiceFooterNote.trim()) {
    ty += 8;
    const noteLines = doc.splitTextToSize(pdfSafe(settings.invoiceFooterNote.trim()), 180);
    noteLines.forEach((line) => { doc.text(line, 14, ty); ty += 4.5; });
  }
  if (settings.tcaFranchise) { ty += 8; doc.setFontSize(9); doc.setTextColor(90, 90, 90); doc.text(pdfSafe(MENTION_FRANCHISE_TCA), 14, ty); }
  // Article 191 : visa de l'entreprise et signature d'une personne habilitée.
  if (ty > 262) { doc.addPage(); ty = 20; }
  ty += 14; doc.setFontSize(9); doc.setTextColor(90, 90, 90);
  doc.text(pdfSafe("Visa de l'entreprise et signature :"), 130, ty);
  doc.setDrawColor(150, 150, 150); doc.setLineWidth(0.3); doc.rect(130, ty + 2, 66, 22);
  doc.save(`Facture-${inv.number}.pdf`);
}

// Document combiné "États financiers" — compte de résultat, bilan et annexes en
// un seul PDF téléchargeable, plutôt que trois exports séparés. Les annexes sont
// un résumé auto-généré des méthodes et provisions en cours (pas un éditeur de
// notes libres) : suffisant pour donner une image fidèle sans construire un tout
// nouveau système de rédaction de texte.
function downloadEtatsFinanciersPDF({ etatPcn, settings, produitsAccounts, chargesAccounts, totalProduits, totalCharges, resultat, actifAccounts, passifAccounts, capitauxAccounts, totalActif, totalPassif, notes }) {
  if (!window.jspdf) { alert("Le générateur de PDF n'a pas fini de charger — réessayez dans quelques secondes."); return; }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let headerX = 14;
  if (settings.companyLogo) {
    try { doc.addImage(settings.companyLogo, "JPEG", 14, 8, 16, 16); headerX = 34; } catch (e) {}
  }
  let y = 16;
  doc.setFontSize(16);
  doc.text(pdfSafe(settings.companyName || "Mon Entreprise"), headerX, y); y += 7;
  if (settings.companyAddress) { doc.setFontSize(9); doc.setTextColor(90, 90, 90); doc.text(pdfSafe(settings.companyAddress), headerX, y); doc.setTextColor(0, 0, 0); y += 6; }
  doc.setFontSize(13);
  doc.text("États financiers", headerX, y + 2); y += 9;
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text(`Généré le ${todayStr()}`, 14, y);
  doc.setTextColor(0, 0, 0);
  y += 8;

  doc.setFontSize(12);
  doc.text(etatPcn ? "État des revenus et dépenses" : "Compte de résultat", 14, y); y += 2;
  doc.autoTable({
    startY: y + 4,
    head: [etatPcn ? ["Code", "Rubrique", "Exercice", ...(etatPcn.precedent ? ["Précédent"] : [])] : ["Compte", "Libellé", "Solde"]],
    body: (etatPcn ? etatPcn.rows : [
      ...produitsAccounts.filter((a) => a.solde !== 0).map((a) => [a.code, a.name, fmt(a.solde)]),
      ["", "Total produits", fmt(totalProduits)],
      ...chargesAccounts.filter((a) => a.solde !== 0).map((a) => [a.code, a.name, fmt(a.solde)]),
      ["", "Total charges", fmt(totalCharges)],
      ["", "Résultat de l'exercice", fmt(resultat)],
    ]).map((r) => r.map(pdfSafe)),
    styles: { fontSize: 8 },
    headStyles: { fillColor: HEADER_RGB },
  });
  y = doc.lastAutoTable.finalY + 10;

  if (y > 230) { doc.addPage(); y = 20; }
  doc.setFontSize(12);
  doc.text("Bilan simplifié", 14, y); y += 2;
  doc.autoTable({
    startY: y + 4,
    head: [["Compte", "Libellé", "Solde"]],
    body: [
      ...actifAccounts.filter((a) => a.solde !== 0).map((a) => [a.code, a.name, fmt(a.solde)]),
      ["", "Total Actif", fmt(totalActif)],
      ...passifAccounts.filter((a) => a.solde !== 0).map((a) => [a.code, a.name, fmt(a.solde)]),
      ...capitauxAccounts.filter((a) => a.solde !== 0).map((a) => [a.code, a.name, fmt(a.solde)]),
      ["", "Résultat de l'exercice", fmt(resultat)],
      ["", "Total Passif", fmt(totalPassif)],
    ].map((r) => r.map(pdfSafe)),
    styles: { fontSize: 8 },
    headStyles: { fillColor: HEADER_RGB },
  });
  y = doc.lastAutoTable.finalY + 10;

  if (y > 230) { doc.addPage(); y = 20; }
  doc.setFontSize(12);
  doc.text("Annexes", 14, y); y += 8;
  doc.setFontSize(9);
  notes.forEach((line) => {
    const wrapped = doc.splitTextToSize(pdfSafe(`• ${line}`), 180);
    wrapped.forEach((wl) => {
      if (y > 280) { doc.addPage(); y = 20; }
      doc.text(wl, 14, y); y += 5.5;
    });
  });

  doc.save(`Etats-financiers-${todayStr()}.pdf`);
}

function downloadTablePDF({ title, settings, columns, rows, footerLines, suite, sousTitre }) {
  if (!window.jspdf) { alert("Le générateur de PDF n'a pas fini de charger — réessayez dans quelques secondes."); return; }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let headerX = 14;
  if (settings.companyLogo) {
    try { doc.addImage(settings.companyLogo, "JPEG", 14, 8, 16, 16); headerX = 34; } catch (e) {}
  }
  let y = 16;
  doc.setFontSize(14);
  doc.text(pdfSafe(settings.companyName || "Mon Entreprise"), headerX, y); y += 6;
  if (settings.companyAddress) { doc.setFontSize(9); doc.setTextColor(90, 90, 90); doc.text(pdfSafe(settings.companyAddress), headerX, y); doc.setTextColor(0, 0, 0); y += 6; }
  doc.setFontSize(12);
  doc.text(pdfSafe(title), headerX, y + 2); y += 8;
  doc.setFontSize(9);
  doc.setTextColor(120, 120, 120);
  doc.text(`Généré le ${todayStr()}`, 14, y);
  if (sousTitre) { doc.setTextColor(0, 0, 0); doc.text(pdfSafe(sousTitre), 14, y + 5); y += 5; }
  doc.setTextColor(0, 0, 0);
  doc.autoTable({
    startY: y + 5,
    head: [columns.map(pdfSafe)],
    body: rows.map((r) => r.map(pdfSafe)),
    styles: { fontSize: 9 },
    headStyles: { fillColor: HEADER_RGB },
  });
  [].concat(suite || []).forEach((t) => { // tableaux suivants, chacun avec ses colonnes (annexe, livre d'inventaire)
    let debut = doc.lastAutoTable.finalY + 8;
    if (t.titre) {
      if (debut > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); debut = 16; }
      doc.setFontSize(9); doc.text(pdfSafe(t.titre), 14, debut); debut += 3;
    }
    doc.autoTable({ startY: debut, head: [t.columns.map(pdfSafe)], body: t.rows.map((r) => r.map(pdfSafe)), styles: { fontSize: 9 }, headStyles: { fillColor: HEADER_RGB }, columnStyles: t.columnStyles || {} });
  });
  if (footerLines && footerLines.length) {
    let fy = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(10);
    if (fy + footerLines.length * 6 > doc.internal.pageSize.getHeight() - 16) { doc.addPage(); fy = 16; }
    footerLines.forEach((line) => { doc.text(pdfSafe(line), 14, fy); fy += 6; });
  }
  // Mention de précision en pied de page (ne remplace pas l'expert-comptable)
  try {
    doc.setFontSize(8); doc.setTextColor(110, 110, 110);
    const lignes = doc.splitTextToSize(pdfSafe(MENTION_EXPERT_COURTE), 182);
    doc.text(lignes, 14, doc.internal.pageSize.getHeight() - 10);
    doc.setTextColor(0, 0, 0);
  } catch (e) { /* le PDF reste valable sans la mention */ }
  doc.save(`${title.replace(/\s+/g, "-")}-${todayStr()}.pdf`);
}


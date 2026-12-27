// ═══ MODULE ═══
// @module Clés d'opération (plan comptable)
// @depends planComptableCourant, PLAN_COMPTABLE_PCN, DEFAULT_ACCOUNTS
// @exports CLES_OPERATION, compteOperation, cleDuCompteActuel, typeDuCompte, estCompteTresorerie, estCompteCaisse, estCompteClient
//   estCompteCharge, estCompteProduit, estCompteVente
//   compteNature, MSG_NATURE_SANS_COMPTE, codeAffiche, soldeStock, compteEcriture, compteDef, typeParClasse, comptesAvecMouvements, setComptesUtilises, radicalCapitalAssocie, radicalDividendes, estCompteCapitalAssocie, estCompteDividendes, soldeReportANouveau, MSG_OUVERTURE_PCN

// Table des clés logiques : chaque opération de l'application est désignée par une clé ; le compte réel
// dépend du plan de l'entreprise (actuel ou PCN). Source des codes actuels : codes utilisés dans src/.
// Cibles PCN : UNIQUEMENT des comptes de la nomenclature officielle, ou des sous-comptes à créer sous un compte existant
// (règle du point 4 du PCN : les comptes cités seulement dans les commentaires ne sont pas retenus).
// statut : exact | selon_nature | selon_devise | selon_solde | selon_fonction | sous_compte_a_creer | a_trancher | hors_nomenclature.
// Seuls exact et selon_* (avec variante) sont résolus, et seulement si le compte PCN existe dans PLAN_COMPTABLE_PCN.
// usage : précise une clé qui partage un code du plan actuel (ex. 706 loyers immobiliers / prestations).
// legacy : code de données antérieures, jamais utilisé comme compte d'écriture du plan actuel.
const CLES_OPERATION = [
  { actuel: "101", cle: "capital_social", libelle: "Capital social", pcn: {"individuel": "5401", "social_privilegiees": "5411", "social_ordinaires": "5412"}, statut: "selon_nature", note: "Selon la forme : 5401 capital A (entreprise individuelle), 5411 actions privilégiées ou 5412 actions ordinaires (société). 540 et 541 sont des groupes." },
  { actuel: "106", cle: "reserves", libelle: "R\u00e9serves", pcn: {"statutaire": "560", "legale": "561", "reglementee": "562"}, statut: "selon_nature", note: "560 statutaires, 561 légales, 562 réglementées." },
  { actuel: "108", cle: "report_ouverture", libelle: "Report d'ouverture (solde initial)", pcn: null, statut: "hors_nomenclature", note: "Aucun compte d'ouverture dans la nomenclature." },
  { actuel: "110", cle: "report_a_nouveau", libelle: "Report \u00e0 nouveau", pcn: {"crediteur": "550", "debiteur": "551"}, statut: "selon_solde", note: "550 si solde créditeur, 551 si solde débiteur." },
  { actuel: "151", cle: "provisions_risques", libelle: "Provisions pour risques", pcn: "487", statut: "exact", note: "487 Provisions pour risques, sous-compte créé sous 48 Diverses charges à payer (v408). À valider." },
  { actuel: "164", cle: "emprunt_bancaire", libelle: "Emprunt bancaire", pcn: "4201", statut: "exact", note: "4201 Prêts Banque." },
  { actuel: "165", cle: "depots_recus", libelle: "D\u00e9p\u00f4ts et cautionnements re\u00e7us", pcn: "5003", statut: "exact", note: "Sous-compte créé sous 500 (v397). 5001 et 5002 sont les dettes à long terme en gourdes et en devises, donc non retenus." },
  { actuel: "168", cle: "autres_emprunts", libelle: "Autres emprunts", pcn: {"gourdes": "4201", "devises": "4211"}, statut: "selon_devise", note: "4201 en gourdes, 4211 en devises." },
  { actuel: "370", cle: "stock_marchandises", libelle: "Stock de marchandises (méthode actif)", pcn: {"A": "201", "B": "202"}, statut: "selon_nature", note: "Groupe A (local) = 201 ; groupe B (importé) = 202, selon la provenance validée (v403)." },
  { actuel: "39", cle: "depreciation_stocks", libelle: "D\u00e9pr\u00e9ciation des stocks", pcn: "397", statut: "exact", note: "Sous-compte créé (v396) sous 39 (39 n'a que 394 à 398 dans la nomenclature) ; compte de correction d'actif." },
  { actuel: "401", cle: "fournisseurs", libelle: "Fournisseurs", pcn: {"local": "4100", "etranger": "4101"}, statut: "selon_nature", note: "4100 fournisseurs locaux, 4101 fournisseurs étrangers." },
  { actuel: "404", cle: "fournisseurs_immobilisations", libelle: "Fournisseurs d'immobilisations", pcn: "4110", statut: "exact", note: "4110 Fournisseurs d'immobilisations." },
  { actuel: "409", cle: "fournisseurs_debiteurs", libelle: "Fournisseurs d\u00e9biteurs", pcn: "1331", statut: "exact", note: "1331 Fournisseurs – avances et comptes versés." },
  { actuel: "411", cle: "clients", libelle: "Clients", pcn: {"haiti": "1311", "etranger": "1312"}, statut: "selon_nature", note: "1311 clients à Haïti, 1312 clients à l'étranger." },
  { actuel: "4191", cle: "clients_avances", libelle: "Clients \u2013 avances et acomptes", pcn: "4121", statut: "exact", note: "4121 Clients – avances et acomptes reçus.", usage: "gestion" },
  { actuel: "419", cle: "clients_avances", libelle: "Ancien code — Clients \u2013 avances et acomptes", pcn: "4121", statut: "exact", note: "4121 Clients – avances et acomptes reçus.", legacy: true },
  { actuel: "421", cle: "remuneration_personnel_dues", libelle: "Personnel — rémunérations dues (notes de frais)", pcn: "414", statut: "exact", note: "414 Salaire à payer (validé le 9 déc. 2026). Notes de frais à rembourser au personnel." },
  { actuel: "425", cle: "avances_personnel", libelle: "Avances au personnel", pcn: "141", statut: "exact", note: "141 Avance aux employés." },
  { actuel: "431", cle: "charges_sociales_a_payer", libelle: "Charges sociales et fiscales \u00e0 payer", pcn: {"iri": "4061", "solidarite": "4062", "tle": "4063", "cau": "4064", "apprentissage": "4065", "ona": "4066"}, statut: "selon_nature", note: "Une sous-catégorie du PCN par nature de prélèvement (406)." },
  { actuel: "445", cle: "tca_collectee", libelle: "Taxe collect\u00e9e sur ventes (TCA)", pcn: "405", statut: "exact", note: "Clé TCA : 445 (plan actuel) ↔ 405 (PCN)." },
  { actuel: "405", cle: "tca_collectee", libelle: "Taxe collect\u00e9e sur ventes (TCA) \u2014 ancien code", pcn: "405", statut: "exact", note: "Code de données antérieures au plan : alias de tca_collectee, jamais utilisé comme compte d'écriture.", legacy: true },
  { actuel: "455", cle: "associes_comptes_courants", libelle: "Associ\u00e9s \u2013 comptes courants", pcn: "504", statut: "exact", note: "504 Actionnaires – compte de prêts." },
  { actuel: "457", cle: "associes_dividendes", libelle: "Associ\u00e9s \u2013 dividendes \u00e0 payer", pcn: "4811", statut: "exact", note: "4811 Dividendes sur actions ordinaires." },
  { actuel: "476", cle: "ecart_conversion_actif", libelle: "Diff\u00e9rences de conversion \u2013 actif", pcn: null, statut: "hors_nomenclature", note: "Aucun compte dans la nomenclature." },
  { actuel: "477", cle: "ecart_conversion_passif", libelle: "Diff\u00e9rences de conversion \u2013 passif", pcn: null, statut: "hors_nomenclature", note: "Aucun compte dans la nomenclature." },
  { actuel: "486", cle: "charges_constatees_avance", libelle: "Charges constat\u00e9es d'avance", pcn: {"assurance": "181", "loyer": "182", "impots_fonciers": "183", "impots_forfaitaires": "184", "patente": "185"}, statut: "selon_nature", note: "Selon la nature de la charge payée d'avance (18 Frais payés d'avance)." },
  { actuel: "487", cle: "produits_constates_avance", libelle: "Produits constat\u00e9s d'avance", pcn: {"gourdes": "4831", "devises": "4832"}, statut: "selon_devise", note: "4831 en gourdes, 4832 en devises." },
  { actuel: "491", cle: "provision_creances", libelle: "Provisions pour cr\u00e9ances douteuses", pcn: "139", statut: "exact", note: "139 Provisions pour mauvaises créances." },
  { actuel: "512", cle: "banque", libelle: "Banque (si\u00e8ge)", pcn: "1111", statut: "exact", note: "1111 Banque siège. Succursales : 1112, 1113 (sous-comptes à créer si besoin)." },
  { actuel: "530", cle: "caisse", libelle: "Caisse (si\u00e8ge)", pcn: "101", statut: "exact", note: "101 Caisse siège." },
  { actuel: "5112", cle: "cheques_a_encaisser", libelle: "Ch\u00e8ques \u00e0 encaisser", pcn: "132", statut: "exact", note: "132 Effets à recevoir." },
  { actuel: "5124", cle: "banque_usd", libelle: "Banque en dollars", pcn: {"pays_a": "1121", "pays_b": "1122"}, statut: "selon_nature", note: "1121 banque pays A, 1122 banque pays B." },
  { actuel: "5121", cle: "banque_usd", libelle: "Ancien code — Banque en dollars", pcn: {"pays_a": "1121", "pays_b": "1122"}, statut: "selon_nature", note: "1121 banque pays A, 1122 banque pays B.", legacy: true },
  { actuel: "4111", cle: "clients_eleves", libelle: "Clients \u2013 familles (\u00e9l\u00e8ves)", pcn: "1311", statut: "exact", note: "1311 Clients à Haïti." },
  { actuel: "4112", cle: "clients_patients", libelle: "Clients \u2013 patients", pcn: "1311", statut: "exact", note: "1311 Clients à Haïti." },
  { actuel: "4113", cle: "assureurs_clients", libelle: "Assureurs et organismes (cr\u00e9ances)", pcn: {"haiti": "1311", "etranger": "1312"}, statut: "selon_nature", note: "1311 clients à Haïti, 1312 clients à l'étranger." },
  { actuel: "4117", cle: "retenues_garantie_clients", libelle: "Retenues de garantie clients", pcn: "1313", statut: "exact", note: "Sous-compte créé sous 131 (v397)." },
  { actuel: "4181", cle: "factures_a_etablir", libelle: "Clients \u2013 factures \u00e0 \u00e9tablir", pcn: "1311", statut: "exact", note: "1311 Clients à Haïti." },
  { actuel: "4191", cle: "clients_acomptes", libelle: "Clients \u2013 acomptes re\u00e7us", pcn: "4121", statut: "exact", note: "4121 Clients – avances et acomptes reçus." },
  { actuel: "4081", cle: "factures_non_parvenues", libelle: "Fournisseurs \u2013 factures non parvenues", pcn: "4100", statut: "exact", note: "4100 Fournisseurs locaux." },
  { actuel: "444", cle: "acompte_impot_importation", libelle: "Acompte d'imp\u00f4t \u00e0 l'importation", pcn: "407", statut: "exact", note: "Sous-compte créé sous 40 (v397)." },
  { actuel: "4458", cle: "acompte_impot_importation", libelle: "Ancien code — Acompte d'imp\u00f4t \u00e0 l'importation", pcn: "407", statut: "exact", note: "Sous-compte créé sous 40 (v397).", legacy: true },
  { actuel: "4476", cle: "taxe_sejour", libelle: "Taxe de s\u00e9jour \u00e0 reverser", pcn: "484", statut: "exact", note: "48 Diverses charges à payer : 484 créé (v396) (48 ne compte que 481 à 483 dans la nomenclature)." },
  { actuel: "4677", cle: "service_pourboires", libelle: "Service et pourboires \u00e0 reverser", pcn: "485", statut: "exact", note: "485 créé (v396) sous 48." },
  { actuel: "4678", cle: "honoraires_a_reverser", libelle: "Honoraires \u00e0 reverser", pcn: "486", statut: "exact", note: "486 créé (v396) sous 48." },
  { actuel: "4456", cle: "tca_deductible", libelle: "Taxe d\u00e9ductible sur achats (TCA)", pcn: "178", statut: "exact", note: "Clé TCA : 4456 (plan actuel) ↔ 178 (PCN). 178 vs 179 : point à trancher." },
  { actuel: "178", cle: "tca_deductible", libelle: "Taxe d\u00e9ductible sur achats (TCA) \u2014 ancien code", pcn: "178", statut: "exact", note: "Code de données antérieures au plan : alias de tca_deductible.", legacy: true },
  { actuel: "6021", cle: "intrants_agricoles", libelle: "Intrants agricoles", pcn: "7020", statut: "exact", note: "7020 Achats d'autres approvisionnements." },
  { actuel: "6022", cle: "animaux_elevage", libelle: "Animaux d'\u00e9levage (achats)", pcn: {"consomme": "7020", "conserve": "382"}, statut: "selon_nature", note: "7020 si consommés, 382 si conservés (immobilisations animales)." },
  { actuel: "6037", cle: "cout_marchandises_vendues", libelle: "Co\u00fbt des marchandises vendues", pcn: "710", statut: "exact", note: "710 Marchandises, sous 71 Marchandises vendues." },
  { actuel: "6041", cle: "fournitures_materiel", libelle: "Fournitures et mat\u00e9riel", pcn: {"A": "70211", "B": "70212"}, statut: "selon_nature", note: "7021 Matières consommables : 70211 (A) ou 70212 (B) ; groupes à confirmer." },
  { actuel: "60612", cle: "carburant", libelle: "Carburant et lubrifiants", pcn: "7481", statut: "exact", note: "Sous-compte créé sous 748 (v397)." },
  { actuel: "6053", cle: "carburant", libelle: "Ancien code — Carburant et lubrifiants", pcn: "7481", statut: "exact", note: "Sous-compte créé sous 748 (v397).", legacy: true },
  { actuel: "60613", cle: "eau_irrigation", libelle: "Eau d'irrigation", pcn: "7482", statut: "exact", note: "Sous-compte créé sous 748 (v397)." },
  { actuel: "6055", cle: "eau_irrigation", libelle: "Ancien code — Eau d'irrigation", pcn: "7482", statut: "exact", note: "Sous-compte créé sous 748 (v397).", legacy: true },
  { actuel: "6061", cle: "eau_electricite", libelle: "Eau, \u00e9lectricit\u00e9, \u00e9nergie", pcn: "7472", statut: "exact", note: "7472 Électricité." },
  { actuel: "605", cle: "eau_electricite", libelle: "Ancien code — Eau, \u00e9lectricit\u00e9, \u00e9nergie", pcn: "7472", statut: "exact", note: "7472 Électricité.", legacy: true },
  { actuel: "60614", cle: "eau_electricite_locaux", libelle: "Eau et \u00e9lectricit\u00e9 des locaux", pcn: "7472", statut: "exact", note: "7472 Électricité." },
  { actuel: "6056", cle: "eau_electricite_locaux", libelle: "Ancien code — Eau et \u00e9lectricit\u00e9 des locaux", pcn: "7472", statut: "exact", note: "7472 Électricité.", legacy: true },
  { actuel: "6132", cle: "fermage", libelle: "Fermage", pcn: "7474", statut: "exact", note: "Sous-compte créé sous 747 (v397)." },
  { actuel: "613", cle: "loyers", libelle: "Loyers et charges locatives", pcn: "7473", statut: "exact", note: "7473 Loyer." },
  { actuel: "6133", cle: "loyer_locaux", libelle: "Loyer des locaux", pcn: "7473", statut: "exact", note: "7473 Loyer." },
  { actuel: "615", cle: "entretien", libelle: "Entretien et r\u00e9parations", pcn: "7331", statut: "exact", note: "7331 Entretien." },
  { actuel: "6152", cle: "entretien_immeubles", libelle: "Entretien des immeubles", pcn: "7331", statut: "exact", note: "7331 Entretien." },
  { actuel: "6155", cle: "entretien_materiel_agricole", libelle: "Entretien mat\u00e9riel agricole", pcn: "7331", statut: "exact", note: "7331 Entretien." },
  { actuel: "62481", cle: "transport_recoltes", libelle: "Transport des r\u00e9coltes", pcn: {"A": "7321", "B": "7322"}, statut: "selon_nature", note: "7321 livraison usine A, 7322 usine B." },
  { actuel: "6182", cle: "transport_recoltes", libelle: "Ancien code — Transport des r\u00e9coltes", pcn: {"A": "7321", "B": "7322"}, statut: "selon_nature", note: "7321 livraison usine A, 7322 usine B.", legacy: true },
  { actuel: "6248", cle: "autres_frais_transport", libelle: "Autres frais de transport", pcn: "7483", statut: "exact", note: "Sous-compte créé sous 748 (v397)." },
  { actuel: "618", cle: "autres_frais_transport", libelle: "Ancien code — Autres frais de transport", pcn: "7483", statut: "exact", note: "Sous-compte créé sous 748 (v397).", legacy: true },
  { actuel: "624", cle: "transport_export", libelle: "Transport et exp\u00e9dition (export)", pcn: "7323", statut: "exact", note: "Sous-compte créé sous 732 (livraison) (v397)." },
  { actuel: "6251", cle: "transport_mission", libelle: "Transport de mission", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6183", cle: "transport_mission", libelle: "Ancien code — Transport de mission", pcn: "7480", statut: "exact", note: "748 Frais divers.", legacy: true },
  { actuel: "6221", cle: "honoraires_retrocedes", libelle: "Honoraires r\u00e9troc\u00e9d\u00e9s", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "622", cle: "honoraires", libelle: "Honoraires et prestations externes", pcn: "7480", statut: "exact", note: "748 Frais divers (pas de compte Honoraires au PCN)." },
  { actuel: "6231", cle: "communication", libelle: "Communication", pcn: "7311", statut: "exact", note: "7311 Publicité et promotion." },
  { actuel: "623", cle: "publicite", libelle: "Publicit\u00e9 et marketing", pcn: "7311", statut: "exact", note: "7311 Publicité et promotion." },
  { actuel: "6238", cle: "dons", libelle: "Dons, lib\u00e9ralit\u00e9s", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "61552", cle: "entretien_transport", libelle: "Entretien mat\u00e9riel de transport", pcn: "7331", statut: "exact", note: "7331 Entretien." },
  { actuel: "6242", cle: "entretien_transport", libelle: "Ancien code — Entretien mat\u00e9riel de transport", pcn: "7331", statut: "exact", note: "7331 Entretien.", legacy: true },
  { actuel: "6163", cle: "assurance_transport", libelle: "Assurance mat\u00e9riel de transport", pcn: "743", statut: "exact", note: "743 Assurances." },
  { actuel: "6252", cle: "assurance_transport", libelle: "Ancien code — Assurance mat\u00e9riel de transport", pcn: "743", statut: "exact", note: "743 Assurances.", legacy: true },
  { actuel: "616", cle: "assurances", libelle: "Assurances", pcn: "743", statut: "exact", note: "743 Assurances." },
  { actuel: "6282", cle: "autres_frais_agricoles", libelle: "Autres frais agricoles", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6283", cle: "autres_frais_fonctionnement", libelle: "Autres frais de fonctionnement", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6226", cle: "honoraires_consultants", libelle: "Honoraires et consultants", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6322", cle: "honoraires_consultants", libelle: "Ancien code — Honoraires et consultants", pcn: "7480", statut: "exact", note: "748 Frais divers.", legacy: true },
  { actuel: "6287", cle: "formation", libelle: "Formation et ateliers", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6331", cle: "formation", libelle: "Ancien code — Formation et ateliers", pcn: "7480", statut: "exact", note: "748 Frais divers.", legacy: true },
  { actuel: "63512", cle: "impots_fonciers", libelle: "Imp\u00f4ts fonciers", pcn: "741", statut: "exact", note: "741 Impôts et taxes divers." },
  { actuel: "6411", cle: "impots_fonciers", libelle: "Ancien code — Imp\u00f4ts fonciers", pcn: "741", statut: "exact", note: "741 Impôts et taxes divers.", legacy: true },
  { actuel: "635", cle: "impots_taxes", libelle: "Imp\u00f4ts et taxes", pcn: "741", statut: "exact", note: "741 Impôts et taxes divers." },
  { actuel: "6581", cle: "aides_beneficiaires", libelle: "Aides aux b\u00e9n\u00e9ficiaires", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "6611", cle: "interets_emprunts", libelle: "Int\u00e9r\u00eats des emprunts", pcn: "75101", statut: "exact", note: "75101 Intérêts des emprunts et dettes." },
  { actuel: "6212", cle: "main_oeuvre_agricole", libelle: "Main-d'\u0153uvre agricole", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège)." },
  { actuel: "6612", cle: "main_oeuvre_agricole", libelle: "Ancien code — Main-d'\u0153uvre agricole", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège).", legacy: true },
  { actuel: "6213", cle: "personnel_temporaire", libelle: "Personnel temporaire", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège)." },
  { actuel: "6613", cle: "personnel_temporaire", libelle: "Ancien code — Personnel temporaire", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège).", legacy: true },
  { actuel: "6211", cle: "main_oeuvre_chantier", libelle: "Main-d'\u0153uvre de chantier", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège)." },
  { actuel: "661", cle: "main_oeuvre_chantier", libelle: "Ancien code — Main-d'\u0153uvre de chantier", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège).", legacy: true },
  { actuel: "641", cle: "charges_personnel", libelle: "Charges de personnel", pcn: {"vendeurs": "7301", "administration": "7401"}, statut: "selon_fonction", note: "7301 salaires vendeurs ; 7401 salaires administrateurs (siège)." },
  { actuel: "645", cle: "charges_sociales", libelle: "Charges sociales patronales", pcn: "741", statut: "exact", note: "741 Impôts et taxes divers, retenu (validé). Pas de charge sociale patronale dédiée au PCN." },
  { actuel: "654", cle: "pertes_creances", libelle: "Pertes sur cr\u00e9ances irr\u00e9couvrables", pcn: "7523", statut: "exact", note: "Sous-compte créé (v396) sous 752 (737 absent de la nomenclature)." },
  { actuel: "68174", cle: "dotations_creances", libelle: "Dotations aux provisions pour cr\u00e9ances douteuses", pcn: "7525", statut: "exact", note: "Sous-compte créé (v396) sous 752 (737 absent de la nomenclature). Provision elle-même : 139." },
  { actuel: "6816", cle: "dotations_creances", libelle: "Ancien code — Dotations aux provisions pour cr\u00e9ances douteuses", pcn: "7525", statut: "exact", note: "Sous-compte créé (v396) sous 752 (737 absent de la nomenclature). Provision elle-même : 139.", legacy: true },
  { actuel: "6811", cle: "dotations_amortissements", libelle: "Dotations aux amortissements", pcn: {"immeubles": "7344", "bureau": "7424", "autres": "7428"}, statut: "selon_nature", note: "Selon la nature de l'actif : immeubles 7344 ; matériel de bureau, informatique et mobilier 7424 ; matériel industriel et de transport 7428 (autres valeurs actives administratives). À valider." },
  { actuel: "6815", cle: "dotations_provisions_risques", libelle: "Dotations aux provisions pour risques", pcn: "7526", statut: "exact", note: "7526 Dotations aux provisions pour risques, sous-compte créé sous 752 Autres frais (v408), en parallèle de 7524 et 7525. À valider." },
  { actuel: "6817", cle: "dotations_stocks", libelle: "Dotations aux d\u00e9pr\u00e9ciations de stocks", pcn: "7524", statut: "exact", note: "Sous-compte créé (v396) sous 752 ; contrepartie au bilan : 397 créé (v396) sous 39." },
  { actuel: "658", cle: "pertes_stocks", libelle: "Pertes sur stocks", pcn: "7480", statut: "exact", note: "748 Frais divers. 785 écarté (cessions d'actifs)." },
  { actuel: "659", cle: "rejets_assureurs", libelle: "Rejets assureurs", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "666", cle: "pertes_change", libelle: "Pertes de change", pcn: "75151", statut: "exact", note: "75151 Pertes de change, opérations courantes." },
  { actuel: "668", cle: "penalites_remboursement", libelle: "P\u00e9nalit\u00e9s de remboursement anticip\u00e9", pcn: "7512", statut: "exact", note: "Sous-compte créé (v396) sous 751 (751 Frais financiers)." },
  { actuel: "627", cle: "frais_bancaires", libelle: "Frais bancaires", pcn: "7511", statut: "exact", note: "Sous-compte créé (v396) sous 751 (751 Frais financiers)." },
  { actuel: "628", cle: "gestion_locative", libelle: "Autres frais de gestion locative", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "62261", cle: "honoraires_veterinaires", libelle: "Honoraires v\u00e9t\u00e9rinaires", pcn: "7480", statut: "exact", note: "748 Frais divers." },
  { actuel: "632", cle: "honoraires_veterinaires", libelle: "Ancien code — Honoraires v\u00e9t\u00e9rinaires", pcn: "7480", statut: "exact", note: "748 Frais divers.", legacy: true },
  { actuel: "626", cle: "telecom", libelle: "T\u00e9l\u00e9communications", pcn: "7471", statut: "exact", note: "7471 Téléphone." },
  { actuel: "7012", cle: "ventes_agricoles", libelle: "Ventes de produits agricoles", pcn: {"credit": "6111", "etranger": "6112"}, statut: "selon_nature", note: "6111 vente à crédit, 6112 vente à l'étranger." },
  { actuel: "701", cle: "ventes_produits_fabriques", libelle: "Ventes de produits fabriqu\u00e9s", pcn: {"credit": "6111", "etranger": "6112"}, statut: "selon_nature", note: "6111 vente à crédit, 6112 vente à l'étranger." },
  { actuel: "707", cle: "ventes_marchandises", libelle: "Ventes de marchandises", pcn: {"A_haiti": "60011", "A_etranger": "60012", "B_haiti": "60021", "B_etranger": "60022", "haiti": "60011", "etranger": "60012"}, statut: "selon_nature", note: "Groupe A : 60011 / 60012 ; groupe B : 60021 / 60022 (v403). Les clés haiti / etranger restent = groupe A." },
  { actuel: "706", cle: "prestations_services", libelle: "Prestations de services", pcn: "6100", statut: "exact", note: "6100 Autres prestations de services, créé sous 610 (v396). 610 devient un groupe. Le code 706 sert aussi aux loyers immobiliers : ils relèvent de 6121 (à brancher en S4 avec la clé dédiée)." },
  { actuel: "7069", cle: "loyers_immobilier", libelle: "Loyers (immobilier)", pcn: "6121", statut: "exact", note: "Loyers du module Immobilier : 6121 Location diverses. Même code 706 que les prestations ; distingué par la clé (v400).", usage: "immobilier" },
  { actuel: "706", cle: "loyers_immobilier", libelle: "Ancien code — Loyers (immobilier)", pcn: "6121", statut: "exact", note: "Loyers du module Immobilier : 6121 Location diverses. Même code 706 que les prestations ; distingué par la clé (v400).", usage: "immobilier", legacy: true },
  { actuel: "607", cle: "achats_marchandises", libelle: "Achats de marchandises (m\u00e9thode charge)", pcn: {"A": "7071", "B": "7072"}, statut: "selon_nature", note: "707 Achats de marchandises : 7071 (groupe A) ou 7072 (groupe B)." },
  { actuel: "608", cle: "frais_accessoires_achat", libelle: "Frais accessoires d'achat", pcn: "7087", statut: "exact", note: "7087 Sur achats de marchandises." },
  { actuel: "708", cle: "charges_locatives_refacturees", libelle: "Charges locatives refactur\u00e9es et produits annexes", pcn: {"refacturation": "6121", "retenue": "6129"}, statut: "selon_nature", note: "Produit (classe 6). Refacturation des charges au locataire : 6121 Location diverses. Retenue sur dépôt de garantie : 6129 Autres (v398)." },
  { actuel: "709", cle: "rabais_achats", libelle: "Rabais, remises et escomptes sur achats", pcn: "709", statut: "exact", note: "709 (sous-comptes 7091 à 7097 : commentaire seul, non retenus)." },
  { actuel: "709", cle: "rabais_scolarite", libelle: "Rabais accordés aux élèves (scolarité)", pcn: "609", statut: "exact", usage: "scolarite", note: "609 Rendus, rabais, remises et escomptes accordés par l'entreprise. Le 709 est réservé aux rabais obtenus sur achats." },
  { actuel: "619", cle: "rabais_accordes", libelle: "Rabais, remises et escomptes accord\u00e9s", pcn: {"services": "6190", "produits": "6191"}, statut: "selon_nature", note: "6190 sur prestations de services, 6191 sur production vendue (marchandises)." },
  { actuel: "602", cle: "achats_emballages", libelle: "Achats d'emballages", pcn: {"perdus": "70251", "recuperables": "70252"}, statut: "selon_nature", note: "7025 Emballages : 70251 à 70253 selon la nature." },
  { actuel: "6012", cle: "achats_materiaux_chantier", libelle: "Achats de mat\u00e9riaux de chantier", pcn: "7020", statut: "exact", note: "7020 Achats d'autres approvisionnements." },
  { actuel: "6011", cle: "achats_matieres_industrie", libelle: "Achats de matières premières", pcn: "7020", statut: "exact", note: "7020 Achats d'autres approvisionnements (comme l'ancien 601)." },
  { actuel: "6028", cle: "achats_consommables_services", libelle: "Fournitures et produits consommables", pcn: "7020", statut: "exact", note: "7020 Achats d'autres approvisionnements (comme l'ancien 601)." },
  { actuel: "601", cle: "achats_materiaux_chantier", libelle: "Ancien code — Achats de mat\u00e9riaux de chantier", pcn: "7020", statut: "exact", note: "7020 Achats d'autres approvisionnements.", legacy: true },
  { actuel: "606", cle: "achats_non_stockes", libelle: "Achats non stock\u00e9s", pcn: "7484", statut: "exact", note: "Sous-compte créé sous 748 (v397)." },
  { actuel: "611", cle: "sous_traitance", libelle: "Sous-traitance", pcn: "7485", statut: "exact", note: "Sous-compte créé sous 748 (v397). 611 PCN = production vendue : non utilisé." },
  { actuel: "766", cle: "gains_change", libelle: "Gains de change", pcn: "65051", statut: "exact", note: "65051 Gains de change, opérations courantes." },
  { actuel: "1688", cle: "interets_courus", libelle: "Int\u00e9r\u00eats courus", pcn: {"gourdes": "4821", "devises": "4822"}, statut: "selon_devise", note: "4821 en gourdes, 4822 en devises." },
  { actuel: "2154", cle: "materiel_industriel", libelle: "Mat\u00e9riel industriel", pcn: "351", statut: "exact", note: "351 Machines et outillage industriels." },
  { actuel: "2182", cle: "materiel_transport", libelle: "Mat\u00e9riel de transport", pcn: "354", statut: "exact", note: "354 Matériel de transport." },
  { actuel: "2183", cle: "materiel_bureau", libelle: "Mat\u00e9riel de bureau et informatique", pcn: "3602", statut: "exact", note: "3602 Matériel de bureau et informatique, créé sous 360 (v396). 360 devient un groupe." },
  { actuel: "2184", cle: "mobilier", libelle: "Mobilier", pcn: "3601", statut: "exact", note: "3601 Mobilier, créé sous 360 (v396)." },
  { actuel: "28154", cle: "amort_materiel_industriel", libelle: "Amortissement mat\u00e9riel industriel", pcn: "395", statut: "exact", note: "395 Amortissement – équipements." },
  { actuel: "28182", cle: "amort_materiel_transport", libelle: "Amortissement mat\u00e9riel de transport", pcn: "395", statut: "exact", note: "395 Amortissement – équipements." },
  { actuel: "28183", cle: "amort_materiel_bureau", libelle: "Amortissement mat\u00e9riel de bureau", pcn: "396", statut: "exact", note: "396 Amortissement – matériel de bureau." },
  { actuel: "28184", cle: "amort_mobilier", libelle: "Amortissement mobilier", pcn: "396", statut: "exact", note: "396 Amortissement – matériel de bureau (sous-compte mobilier à décider)." },
  { actuel: "7061", cle: "scolarite", libelle: "Frais de scolarit\u00e9", pcn: "6101", statut: "exact", note: "6101 créé (v396) sous 610 (4 chiffres)." },
  { actuel: "7062", cle: "inscription", libelle: "Frais d'inscription", pcn: "6102", statut: "exact", note: "6102 créé (v396) sous 610." },
  { actuel: "7065", cle: "actes_medicaux", libelle: "Actes m\u00e9dicaux", pcn: "6103", statut: "exact", note: "6103 créé (v396) sous 610." },
  { actuel: "7066", cle: "examens_laboratoire", libelle: "Examens de laboratoire", pcn: "6104", statut: "exact", note: "6104 créé (v396) sous 610." },
  { actuel: "7067", cle: "hospitalisation", libelle: "Hospitalisation", pcn: "6105", statut: "exact", note: "6105 créé (v396) sous 610." },
  { actuel: "7068", cle: "autres_frais_scolaires", libelle: "Autres frais scolaires", pcn: "6106", statut: "exact", note: "6106 créé (v396) sous 610." },
  { actuel: "7075", cle: "ventes_repas", libelle: "Ventes de repas et boissons", pcn: "6107", statut: "exact", note: "6107 créé (v396) sous 610." },
  { actuel: "7063", cle: "ventes_hebergement", libelle: "Ventes d'h\u00e9bergement", pcn: "6108", statut: "exact", note: "6108 créé (v396) sous 610." },
  { actuel: "7076", cle: "ventes_hebergement", libelle: "Ancien code — Ventes d'h\u00e9bergement", pcn: "6108", statut: "exact", note: "6108 créé (v396) sous 610.", legacy: true },
  { actuel: "7064", cle: "services_annexes_hotel", libelle: "Services annexes de l'h\u00f4tel", pcn: "6109", statut: "exact", note: "6109 créé (v396) sous 610." },
  { actuel: "7077", cle: "services_annexes_hotel", libelle: "Ancien code — Services annexes de l'h\u00f4tel", pcn: "6109", statut: "exact", note: "6109 créé (v396) sous 610.", legacy: true },
  { actuel: "7078", cle: "indemnites_annulation", libelle: "Indemnit\u00e9s d'annulation", pcn: "6110", statut: "exact", note: "6110 Indemnités d'annulation, créé sous 611 (et non 610 : la numérotation le range sous 611)." },
  { actuel: "7581", cle: "dons_legs", libelle: "Dons et legs re\u00e7us", pcn: "6512", statut: "exact", note: "6512 créé (v396) sous 651 (6511 occupé)." },
  { actuel: "7582", cle: "subventions", libelle: "Subventions", pcn: "6513", statut: "exact", note: "6513 créé (v396) sous 651." },
  { actuel: "7583", cle: "cotisations", libelle: "Cotisations des membres", pcn: "6514", statut: "exact", note: "6514 créé (v396) sous 651." },
  { actuel: "7584", cle: "dimes_offrandes", libelle: "D\u00eemes et offrandes", pcn: "6515", statut: "exact", note: "6515 créé (v396) sous 651." },
  { actuel: "7585", cle: "collectes", libelle: "Collectes", pcn: "6516", statut: "exact", note: "6516 créé (v396) sous 651." },
  { actuel: "7589", cle: "autres_produits", libelle: "Autres produits", pcn: "6517", statut: "exact", note: "6517 créé (v396) sous 651." },
  { actuel: "78174", cle: "reprises_creances", libelle: "Reprises sur provisions cr\u00e9ances douteuses", pcn: "681", statut: "exact", note: "681 Revenus extraordinaires sur opérations de gestion de l'exercice." },
  { actuel: "7816", cle: "reprises_creances", libelle: "Ancien code — Reprises sur provisions cr\u00e9ances douteuses", pcn: "681", statut: "exact", note: "681 Revenus extraordinaires sur opérations de gestion de l'exercice.", legacy: true },
  { actuel: "7815", cle: "reprises_provisions_risques", libelle: "Reprises sur provisions pour risques", pcn: "681", statut: "exact", note: "681 Revenus extraordinaires sur opérations de gestion de l'exercice." },
  { actuel: "7817", cle: "reprises_stocks", libelle: "Reprises sur d\u00e9pr\u00e9ciations de stocks", pcn: "681", statut: "exact", note: "681 Revenus extraordinaires sur opérations de gestion de l'exercice." },
  { actuel: "462", cle: "creances_cessions_immo", libelle: "Cr\u00e9ances sur cessions d'immobilisations", pcn: "171", statut: "exact", note: "171 Cr\u00e9ances sur cessions d'immobilisations." },
  { actuel: "775", cle: "produits_cessions_actifs", libelle: "Produits des cessions d'\u00e9l\u00e9ments d'actif", pcn: "6851", statut: "exact", note: "6851 Revenus des cessions, immobilisations corporelles : au PCN la plus-value est inscrite nette (\u00e0 confirmer par l'expert-comptable)." },
  { actuel: "675", cle: "valeur_comptable_cessions", libelle: "Valeurs comptables des \u00e9l\u00e9ments c\u00e9d\u00e9s", pcn: "7851", statut: "exact", note: "7851 Pertes des cessions, immobilisations corporelles : au PCN la moins-value est inscrite nette (\u00e0 confirmer par l'expert-comptable)." },
];

// Code du plan actuel pour une clé (le plan actuel est le plan de référence des données existantes).
// Retourne null si la clé n'existe pas dans le plan actuel.
const COMPTES_CONTINUS = { banque_usd: "5121", acompte_impot_importation: "4458", clients_avances: "419" };
let _comptesUtilises = new Set();
const setComptesUtilises = (entries) => {
  const anciens = Object.values(COMPTES_CONTINUS);
  _comptesUtilises = new Set((entries || []).flatMap((e) => (e.lines || []).map((l) => l.account)).filter((c) => anciens.includes(c)));
};
const compteOperation = (cle, variante) => {
  const plan = planComptableCourant();
  const ligne = CLES_OPERATION.find((l) => l.cle === cle && !l.legacy);
  if (!ligne) return null;
  if (plan === "actuel") {
    // Continuité : une entreprise qui a déjà des mouvements sur l'ancien code d'un compte de bilan le garde.
    const ancien = COMPTES_CONTINUS[cle];
    return ancien && _comptesUtilises.has(ancien) ? ancien : ligne.actuel;
  }
  const cible = ligne.pcn;
  const code = cible && typeof cible === "object" ? cible[variante] : cible;
  if (!code) return null;
  if (ligne.statut === "exact" || ligne.statut.startsWith("selon_")) return PLAN_COMPTABLE_PCN.some((c) => c.code === code) ? code : null;
  if (ligne.statut === "sous_compte_a_creer") return PLAN_COMPTABLE_PCN.some((c) => c.code === code) ? code : null;
  return null; // a_trancher ou hors_nomenclature : aucune écriture tant que la décision n'est pas prise
};

// Clé logique d'un code du plan actuel (y compris anciens codes) ; null si inconnu.
const cleDuCompteActuel = (code) => {
  const ligne = CLES_OPERATION.find((l) => l.actuel === String(code));
  return ligne ? ligne.cle : null;
};

// Identification d'un compte par sa nature, selon le plan en vigueur (sans lire le début du code).
// Plan actuel : le préfixe reste la règle (comportement inchangé). Plan PCN : le type officiel
// du compte dans PLAN_COMPTABLE_PCN (Actif, Passif, Capitaux propres, Charge, Produit).
// typeDuCompte renvoie null pour le plan actuel ou un compte absent du PCN.
const typeDuCompte = (code) => {
  if (planComptableCourant() === "actuel") return null;
  const c = String(code || "");
  const compte = PLAN_COMPTABLE_PCN.find((x) => x.code === c);
  return compte ? compte.type : null;
};
// Trésorerie : caisse, banque (y compris succursales 1112/1113) et effets à encaisser.
const estCompteTresorerie = (code) => {
  const c = String(code || "");
  if (planComptableCourant() === "actuel") return c.startsWith("5");
  // Classe 10 (caisses), classe 11 (banques, y compris en devises) et 132 (chèques à encaisser).
  return c === compteOperation("cheques_a_encaisser") || /^1[01]\d{1,2}(\.\d+)?$/.test(c);
};
// Caisse seulement (pas la banque) : 530 au plan actuel ; 101, 102, 103 et 109 au PCN.
// Sert à l'alerte de caisse négative : une caisse physique ne peut pas être négative.
const estCompteCaisse = (code) => {
  const c = String(code || "");
  if (planComptableCourant() === "actuel") return /^530(\.\d+)?$/.test(c);
  return /^10\d(\.\d+)?$/.test(c);
};
// Clients : 411 (plan actuel) ; 1311, 1312 et 1313 (PCN).
const estCompteClient = (code) => {
  const c = String(code || "");
  if (planComptableCourant() === "actuel") return c.startsWith("411");
  return /^131[1-3]$/.test(c);
};
const estCompteCharge = (code) => {
  const t = typeDuCompte(code);
  if (t) return t === "Charge";
  return String(code || "").startsWith("6");
};
const estCompteProduit = (code) => {
  const t = typeDuCompte(code);
  if (t) return t === "Produit";
  return String(code || "").startsWith("7");
};
// Nature d'un module sectoriel, désignée par son code du plan actuel. Plan actuel : le code tel quel.
// PCN : seulement une correspondance « exact » de la table ; sinon null (la saisie doit être refusée).
// 622 est exclu : la table le rattache aux honoraires, pas aux locations de matériel (à valider).
const NATURES_PCN_A_VALIDER = ["622"];
const compteNature = (code) => {
  const c = String(code || "");
  if (planComptableCourant() === "actuel") return c || null;
  if (NATURES_PCN_A_VALIDER.includes(c)) return null;
  const lignes = CLES_OPERATION.filter((l) => l.actuel === c && !l.legacy);
  if (!lignes.length) return PLAN_COMPTABLE_PCN.some((x) => x.code === c && x.postable && x.type === "Produit") ? c : null;
  const ligne = lignes.find((l) => l.statut === "exact");
  return ligne ? compteOperation(ligne.cle) : null;
};
const MSG_NATURE_SANS_COMPTE = "Cette nature n'a pas encore de compte validé au plan comptable PCN : rien n'a été enregistré.";
// Code à AFFICHER dans un libellé, à partir du code du plan actuel. Ne sert jamais à écrire.
const codeAffiche = (code) => {
  if (planComptableCourant() === "actuel") return code;
  const ligne = CLES_OPERATION.find((l) => l.actuel === String(code) && !l.legacy);
  const cible = ligne && ligne.pcn;
  if (!cible) return "sans compte PCN";
  const codes = typeof cible === "object" ? [...new Set(Object.values(cible))] : [cible];
  return codes.length > 4 ? `${codes[0]} à ${codes[codes.length - 1]}` : codes.join("/");
};
// Compte où ÉCRIRE, à partir d'un code du plan actuel (saisi dans un module ou conservé sur un
// enregistrement : emprunt, immobilisation). Plan actuel : le code tel quel. PCN : la correspondance
// de la table ; un code qui n'est pas un code du plan actuel est déjà un code PCN et reste tel quel ;
// sans correspondance, null (la saisie doit être refusée).
const compteEcriture = (code, variante) => {
  const c = String(code || "");
  if (planComptableCourant() === "actuel") return c || null;
  const ligne = CLES_OPERATION.find((l) => l.actuel === c && !l.legacy);
  return ligne ? compteOperation(ligne.cle, variante) : c || null;
};
// Fiche d'un compte à partir de sa définition au plan actuel : au PCN, intitulé et type officiels.
const compteDef = (def, variante) => {
  if (planComptableCourant() === "actuel") return { code: def.code, name: def.name, type: def.type };
  const code = compteEcriture(def.code, variante);
  const c = PLAN_COMPTABLE_PCN.find((x) => x.code === code);
  return c ? { code, name: c.name, type: c.type } : { code, name: def.name, type: def.type };
};
// v442 : un compte qui a des mouvements mais manque au plan ne doit jamais disparaître des états (le résultat et le
// bilan seraient faux sans le dire). On le rajoute POUR LA LECTURE seulement, marqué horsPlan ; rien n'est enregistré.
const COMPTES_CONNUS_HORS_DEPART = [
  ["476", "Différences de conversion — Actif", "Actif"], ["477", "Différences de conversion — Passif", "Passif"],
  ["1688", "Intérêts courus sur emprunts", "Passif"], ["4191", "Clients — Avances et acomptes reçus", "Passif"],
  ["419", "Clients — Avances et acomptes reçus", "Passif"], ["409", "Fournisseurs débiteurs (avoirs à recevoir)", "Actif"],
  ["421", "Personnel — Rémunérations dues (notes de frais)", "Passif"], ["425", "Avances et acomptes au personnel", "Actif"],
  ["431", "Charges sociales et fiscales à payer", "Passif"], ["462", "Créances sur cessions d'immobilisations", "Actif"],
  ["5124", "Banque — compte en dollars (USD)", "Actif"], ["666", "Pertes de change", "Charge"], ["766", "Gains de change", "Produit"],
  ["6611", "Intérêts des emprunts et dettes", "Charge"], ["668", "Autres charges financières", "Charge"],
  ["675", "Valeurs comptables des éléments cédés", "Charge"], ["709", "Rabais, remises et bourses accordés", "Produit"],
  ["775", "Produits des cessions d'éléments d'actif", "Produit"],
];
const comptesAvecMouvements = (accounts, entries, plan) => {
  const connus = new Set(accounts.map((a) => a.code));
  const soldes = {};
  (entries || []).forEach((e) => (e && !e.deleted ? e.lines || [] : []).forEach((l) => {
    if (l.account && !connus.has(l.account)) soldes[l.account] = (soldes[l.account] || 0) + (Number(l.debit) || 0) - (Number(l.credit) || 0);
  }));
  const manquants = Object.keys(soldes);
  if (!manquants.length) return accounts;
  const pcn = plan === "pcn";
  const catalogue = pcn ? PLAN_COMPTABLE_PCN : COMPTES_CONNUS_HORS_DEPART.map(([code, name, type]) => ({ code, name, type })).concat(DEFAULT_ACCOUNTS);
  const trouver = (code) => catalogue.find((c) => c.code === code);
  const parent = (code) => {
    for (let n = code.length - 1; n >= 2; n--) { const c = accounts.find((a) => a.code === code.slice(0, n)) || trouver(code.slice(0, n)); if (c && c.type) return c; }
    return null;
  };
  const parClasse = (code) => {
    const k = code[0];
    if (k === "6") return pcn ? "Produit" : "Charge";
    if (k === "7") return pcn ? "Charge" : "Produit";
    if (k === "1" && !pcn) return /^1[5-7]/.test(code) ? "Passif" : "Capitaux propres";
    if (k === "5" && pcn) return /^5[45]/.test(code) ? "Capitaux propres" : "Passif";
    if (k === "4") return soldes[code] < 0 ? "Passif" : "Actif";
    return "Actif";
  };
  return [...accounts, ...manquants.sort().map((code) => {
    const c = trouver(code);
    const p = c ? null : parent(String(code));
    return { code, name: c ? c.name : (p ? p.name : "Compte") + " (absent du plan)", type: c ? c.type : p ? p.type : parClasse(String(code)), horsPlan: true };
  })];
};
// Sous-comptes par associé : 101.N et 457.N au plan actuel ; au PCN, subdivisions des comptes
// officiels 5412 (actions ordinaires) et 4811 (dividendes sur actions ordinaires).
const radicalCapitalAssocie = () => (planComptableCourant() === "actuel" ? "101" : compteOperation("capital_social", "social_ordinaires"));
const radicalDividendes = () => (planComptableCourant() === "actuel" ? "457" : compteOperation("associes_dividendes"));
const estCompteCapitalAssocie = (code) => new RegExp("^" + radicalCapitalAssocie() + "\\.\\d+$").test(String(code || ""));
const estCompteDividendes = (code) => new RegExp("^" + radicalDividendes() + "\\.\\d+$").test(String(code || ""));
// Report à nouveau : 110 au plan actuel ; 550 (créditeur) et 551 (débiteur) au PCN.
const soldeReportANouveau = (soldes) => (planComptableCourant() === "actuel" ? ["110"] : ["550", "551"]).reduce((s, c) => s + (soldes[c] || 0), 0);
const MSG_OUVERTURE_PCN = "Le PCN ne prévoit pas de compte d'ouverture : le solde de démarrage n'est pas encore disponible sur ce plan. Rien n'a été enregistré.";
// PCN : type d'un compte absent de la nomenclature (sous-compte, import), d'après sa classe.
const typeParClasse = (code) => {
  const c = String(code || "").split(".")[0];
  for (let n = c.length; n > 1; n--) { const x = PLAN_COMPTABLE_PCN.find((a) => a.code === c.slice(0, n)); if (x) return x.type; }
  if (/^[123]/.test(c)) return "Actif";
  if (c[0] === "4") return "Passif";
  if (c[0] === "5") return /^5[4-9]/.test(c) ? "Capitaux propres" : "Passif";
  if (c[0] === "6") return "Produit";
  return "Charge";
};
// Solde comptable du stock de marchandises : 370 au plan actuel ; 201 et 202 au PCN.
const soldeStock = (soldes) => (planComptableCourant() === "actuel" ? ["370"] : ["201", "202"]).reduce((s, c) => s + (soldes[c] || 0), 0);
// Ventes (chiffre d'affaires) : 70x au plan actuel ; au PCN, 60x (ventes de marchandises) et 61x
// (production vendue et prestations). Au PCN, 70x désigne des achats : ne jamais le compter en vente.
const estCompteVente = (code) => {
  const c = String(code || "");
  return planComptableCourant() === "actuel" ? c.startsWith("70") : /^6[01]/.test(c);
};

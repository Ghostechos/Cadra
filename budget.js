/**
 * Logique métier du budget — fonctions pures, sans DOM ni stockage.
 *
 * Ce fichier est partagé tel quel entre la version statique (GitHub Pages)
 * et la version avec base de données : seule la couche qui charge et
 * enregistre les données change, jamais les calculs.
 *
 * Les montants sont stockés en centimes, en nombres entiers. Les centimes
 * évitent les surprises du binaire : 0.1 + 0.2 ne vaut pas 0.3 en flottant,
 * et sur un budget qui additionne des centaines de lignes, l'écart se voit.
 */

export const CENTIMES = 100;

/** Clé d'un mois : "2026-12". C'est la forme utilisée partout. */
export function cleMois(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function moisPrecedent(cle) {
  const [a, m] = cle.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

export function moisSuivant(cle) {
  const [a, m] = cle.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

const MOIS_FR = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

export function nomMois(cle) {
  const [a, m] = cle.split("-").map(Number);
  return `${MOIS_FR[m - 1]} ${a}`;
}

export function moisDeLAnnee(annee) {
  return Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`);
}

/** Formate des centimes en euros : 123456 → "1 234,56 €" */
export function euros(centimes, { signe = false, compact = false } = {}) {
  const valeur = centimes / CENTIMES;
  const texte = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: compact && Number.isInteger(valeur) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(valeur));

  if (!signe) return valeur < 0 ? `−${texte}` : texte;
  return `${valeur < 0 ? "−" : "+"}${texte}`;
}

/**
 * Lit une saisie utilisateur en centimes. Accepte « 12,50 », « 12.50 »,
 * « 1 234,56 » et « 12 € ». Renvoie null si ce n'est pas un montant.
 */
export function enCentimes(saisie) {
  if (typeof saisie === "number") return Math.round(saisie * CENTIMES);

  const nettoye = String(saisie)
    .replace(/\s|\u00a0|€/g, "")
    .replace(",", ".");

  if (!/^-?\d*\.?\d+$/.test(nettoye)) return null;
  return Math.round(parseFloat(nettoye) * CENTIMES);
}

// --- Opérations -------------------------------------------------------------

export function operationsDuMois(operations, cle) {
  return operations.filter((o) => o.date.startsWith(cle));
}

/** Totaux d'un mois. Les dépenses sont renvoyées en valeur positive. */
export function totauxDuMois(operations, cle) {
  const duMois = operationsDuMois(operations, cle);

  const revenus = duMois
    .filter((o) => o.type === "revenu")
    .reduce((somme, o) => somme + o.montant, 0);

  const depenses = duMois
    .filter((o) => o.type === "depense")
    .reduce((somme, o) => somme + o.montant, 0);

  return { revenus, depenses, solde: revenus - depenses, nombre: duMois.length };
}

/** Dépenses du mois par catégorie, de la plus grosse à la plus petite. */
export function depensesParCategorie(operations, categories, cle) {
  const parId = new Map();

  for (const o of operationsDuMois(operations, cle)) {
    if (o.type !== "depense") continue;
    parId.set(o.categorieId, (parId.get(o.categorieId) ?? 0) + o.montant);
  }

  return [...parId.entries()]
    .map(([categorieId, montant]) => ({
      categorieId,
      categorie: categories.find((c) => c.id === categorieId) ?? null,
      montant,
    }))
    .sort((a, b) => b.montant - a.montant);
}

// --- Solde réel et découvert ------------------------------------------------

/**
 * Solde réel à la fin d'un mois : le point de départ, plus tous les
 * mouvements jusqu'à ce mois inclus.
 *
 * C'est ce qui distingue un budget d'une simple feuille de comptes. Un mois
 * qui repart de zéro efface le découvert du mois précédent et raconte une
 * histoire fausse : ici, un découvert se reporte jusqu'à être comblé.
 */
export function soldeFinDeMois(donnees, cle) {
  const depart = donnees.soldeInitial ?? { montant: 0, mois: null };
  let total = depart.montant ?? 0;

  for (const operation of donnees.operations) {
    const mois = operation.date.slice(0, 7);
    // Les comparaisons de chaînes « AAAA-MM » suivent l'ordre chronologique.
    if (depart.mois && mois < depart.mois) continue;
    if (mois > cle) continue;
    total += operation.type === "revenu" ? operation.montant : -operation.montant;
  }

  return total;
}

/**
 * Décomposition d'un mois : ce avec quoi on l'attaque, ce qui bouge, ce avec
 * quoi on le termine.
 */
export function reportDuMois(donnees, cle) {
  const entrant = soldeFinDeMois(donnees, moisPrecedent(cle));
  const { revenus, depenses } = totauxDuMois(donnees.operations, cle);
  const sortant = entrant + revenus - depenses;

  return {
    entrant,
    revenus,
    depenses,
    sortant,
    // Commencé dans le rouge
    ouvertureDecouverte: entrant < 0,
    // Terminé dans le rouge
    clotureDecouverte: sortant < 0,
    // Le découvert d'ouverture a été comblé dans le mois
    redresse: entrant < 0 && sortant >= 0,
  };
}

/** Mois de l'année qui se terminent dans le rouge. */
export function moisEnDecouvert(donnees, annee) {
  return moisDeLAnnee(annee)
    .map((cle) => ({ cle, solde: soldeFinDeMois(donnees, cle) }))
    .filter((m) => m.solde < 0);
}

/**
 * Part du découvert d'ouverture déjà absorbée par les revenus du mois.
 * Sert à montrer qu'une paie comble un trou, et de combien.
 */
export function absorptionDecouvert(report) {
  if (!report.ouvertureDecouverte) return null;

  const trou = -report.entrant;
  return {
    trou,
    absorbe: Math.min(trou, report.revenus),
    restant: Math.max(0, trou - report.revenus),
    part: trou > 0 ? Math.min(100, (report.revenus / trou) * 100) : 100,
  };
}

// --- Enveloppes -------------------------------------------------------------

/**
 * État de chaque enveloppe du mois : alloué, consommé, restant.
 *
 * `part` dépasse 100 en cas de dépassement — c'est voulu, l'affichage s'en
 * sert pour montrer de combien la ligne a été franchie plutôt que de plafonner
 * silencieusement la jauge.
 */
export function etatEnveloppes(donnees, cle) {
  const allouees = donnees.enveloppes[cle] ?? {};
  const depenses = new Map(
    depensesParCategorie(donnees.operations, donnees.categories, cle).map((d) => [
      d.categorieId,
      d.montant,
    ])
  );

  const lignes = donnees.categories
    .filter((c) => c.type === "depense")
    .map((categorie) => {
      const alloue = allouees[categorie.id] ?? 0;
      const consomme = depenses.get(categorie.id) ?? 0;

      return {
        categorie,
        alloue,
        consomme,
        restant: alloue - consomme,
        part: alloue > 0 ? (consomme / alloue) * 100 : consomme > 0 ? 100 : 0,
        depassement: alloue > 0 && consomme > alloue,
        horsEnveloppe: alloue === 0 && consomme > 0,
      };
    })
    .filter((l) => l.alloue > 0 || l.consomme > 0)
    .sort((a, b) => b.part - a.part);

  const totalAlloue = lignes.reduce((s, l) => s + l.alloue, 0);
  const totalConsomme = lignes.reduce((s, l) => s + l.consomme, 0);

  return {
    lignes,
    totalAlloue,
    totalConsomme,
    totalRestant: totalAlloue - totalConsomme,
    nbDepassements: lignes.filter((l) => l.depassement).length,
  };
}

// --- Récurrents -------------------------------------------------------------

const PAR_AN = { mensuel: 12, bimestriel: 6, trimestriel: 4, semestriel: 2, annuel: 1 };

/** Nombre de mois entre deux occurrences, par périodicité. */
export const PAS_EN_MOIS = {
  mensuel: 1,
  bimestriel: 2,
  trimestriel: 3,
  semestriel: 6,
  annuel: 12,
};

/** Jour au format "2026-12-30". */
export function isoJour(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

/** Nombre de mois de `cleA` à `cleB`, négatif si B précède A. */
export function ecartMois(cleA, cleB) {
  const [a1, m1] = cleA.split("-").map(Number);
  const [a2, m2] = cleB.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

/**
 * Un prélèvement tombe-t-il ce mois-ci ? On compte à partir de son mois de
 * départ : une assurance annuelle souscrite en mars revient chaque mars, pas
 * chaque janvier.
 */
export function tombeDansLeMois(recurrent, cle) {
  const depuis = recurrent.depuis ?? cle;
  const ecart = ecartMois(depuis, cle);
  if (ecart < 0) return false;
  return ecart % (PAS_EN_MOIS[recurrent.periodicite] ?? 1) === 0;
}

/**
 * Date de l'occurrence dans un mois donné. Un jour 31 dans un mois de 30
 * tombe le dernier jour du mois.
 */
export function dateOccurrence(recurrent, cle) {
  const [annee, mois] = cle.split("-").map(Number);
  const dernier = new Date(annee, mois, 0).getDate();
  const jour = Math.min(Math.max(recurrent.jour ?? 1, 1), dernier);
  return `${cle}-${String(jour).padStart(2, "0")}`;
}

export function occurrencesDuMois(recurrents, cle) {
  return recurrents
    .filter((r) => r.actif && tombeDansLeMois(r, cle))
    .map((r) => ({ recurrent: r, date: dateOccurrence(r, cle) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Prochaine date de prélèvement à partir d'aujourd'hui, ou null au-delà de deux ans. */
export function prochaineOccurrence(recurrent, aujourdhui = new Date()) {
  const seuil = isoJour(aujourdhui);
  let cle = cleMois(aujourdhui);

  for (let i = 0; i < 24; i++) {
    if (tombeDansLeMois(recurrent, cle)) {
      const date = dateOccurrence(recurrent, cle);
      if (date >= seuil) return date;
    }
    cle = moisSuivant(cle);
  }
  return null;
}

export function joursEntre(dateISO, aujourdhui = new Date()) {
  const [a, m, j] = dateISO.split("-").map(Number);
  const cible = new Date(a, m - 1, j);
  const depart = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate());
  return Math.round((cible - depart) / 86400000);
}

/** Clé d'une occurrence déjà traitée : "<id du récurrent>:<mois>". */
export const cleOccurrence = (recurrentId, cle) => `${recurrentId}:${cle}`;

/** Occurrences échues qui n'ont encore donné lieu à aucune opération. */
export function occurrencesEnAttente(donnees, cle, aujourdhui = new Date()) {
  const seuil = isoJour(aujourdhui);
  const traitees = new Set([
    ...donnees.operations.filter((o) => o.recurrentId).map((o) => cleOccurrence(o.recurrentId, o.date.slice(0, 7))),
    ...(donnees.ignores ?? []),
  ]);

  return occurrencesDuMois(donnees.recurrents, cle).filter(
    ({ recurrent, date }) => date <= seuil && !traitees.has(cleOccurrence(recurrent.id, cle))
  );
}

/**
 * La charge a-t-elle déjà été notée à la main ?
 *
 * Au moment où l'on enregistre ses prélèvements, les dépenses du mois en
 * cours sont souvent déjà saisies. Sans cette vérification, le loyer serait
 * compté deux fois et l'enveloppe Logement sauterait sans raison visible.
 *
 * On reconnaît le doublon à un montant identique dans la même catégorie, à
 * trois jours près. Deux dépenses du même montant exact, dans la même
 * catégorie et la même semaine, sont presque toujours la même.
 */
export function dejaSaisiALaMain(operations, recurrent, date, toleranceJours = 3) {
  return operations.some(
    (o) =>
      !o.recurrentId &&
      o.type === "depense" &&
      o.montant === recurrent.montant &&
      o.categorieId === recurrent.categorieId &&
      Math.abs(joursEntre(o.date, new Date(date.replace(/-/g, "/")))) <= toleranceJours
  );
}

export function operationDepuisRecurrent(recurrent, date) {
  return {
    id: identifiant(),
    date,
    libelle: recurrent.libelle,
    montant: recurrent.montant,
    type: "depense",
    categorieId: recurrent.categorieId,
    recurrentId: recurrent.id,
  };
}

/**
 * Crée les opérations des prélèvements automatiques échus, depuis leur mois
 * de départ jusqu'à aujourd'hui. Sert de rattrapage : ouvrir l'application
 * après deux mois d'absence inscrit les loyers manquants.
 *
 * Une occurrence déjà inscrite — ou supprimée à la main, donc listée dans
 * `ignores` — n'est jamais recréée.
 */
export function rattraperRecurrents(donnees, aujourdhui = new Date()) {
  const seuil = isoJour(aujourdhui);
  const finale = cleMois(aujourdhui);

  const traitees = new Set([
    ...donnees.operations.filter((o) => o.recurrentId).map((o) => cleOccurrence(o.recurrentId, o.date.slice(0, 7))),
    ...(donnees.ignores ?? []),
  ]);

  const creees = [];

  for (const recurrent of donnees.recurrents) {
    if (!recurrent.actif || recurrent.auto === false) continue;

    let cle = recurrent.depuis ?? finale;
    let garde = 0;

    while (ecartMois(cle, finale) >= 0 && garde++ < 120) {
      if (tombeDansLeMois(recurrent, cle)) {
        const date = dateOccurrence(recurrent, cle);

        if (date <= seuil && !traitees.has(cleOccurrence(recurrent.id, cle))) {
          if (dejaSaisiALaMain(donnees.operations, recurrent, date)) {
            // Déjà noté à la main : on classe l'occurrence pour de bon, sinon
            // elle reviendrait réclamer un pointage à chaque ouverture.
            traitees.add(cleOccurrence(recurrent.id, cle));
            donnees.ignores.push(cleOccurrence(recurrent.id, cle));
          } else {
            creees.push(operationDepuisRecurrent(recurrent, date));
            traitees.add(cleOccurrence(recurrent.id, cle));
          }
        }
      }
      cle = moisSuivant(cle);
    }
  }

  donnees.operations.push(...creees);
  return creees.length;
}

/** Ramène n'importe quelle périodicité à son équivalent mensuel. */
export function coutMensuel(recurrent) {
  const parAn = PAR_AN[recurrent.periodicite] ?? 12;
  return Math.round((recurrent.montant * parAn) / 12);
}

export function totalRecurrentsMensuel(recurrents) {
  return recurrents.filter((r) => r.actif).reduce((s, r) => s + coutMensuel(r), 0);
}

// --- Objectifs d'épargne ----------------------------------------------------

export function etatObjectif(objectif, aujourdhui = new Date()) {
  const part = objectif.cible > 0 ? Math.min(100, (objectif.actuel / objectif.cible) * 100) : 0;
  const restant = Math.max(0, objectif.cible - objectif.actuel);

  let moisRestants = null;
  let effortMensuel = null;

  if (objectif.echeance) {
    const fin = new Date(objectif.echeance);
    moisRestants =
      (fin.getFullYear() - aujourdhui.getFullYear()) * 12 +
      (fin.getMonth() - aujourdhui.getMonth());
    if (moisRestants > 0) effortMensuel = Math.ceil(restant / moisRestants);
  }

  return { part, restant, moisRestants, effortMensuel, atteint: objectif.actuel >= objectif.cible };
}

// --- Vue d'ensemble de l'année ---------------------------------------------

export function bilanAnnuel(donnees, annee) {
  return moisDeLAnnee(annee).map((cle) => {
    const { revenus, depenses } = totauxDuMois(donnees.operations, cle);
    const alloue = Object.values(donnees.enveloppes[cle] ?? {}).reduce((s, v) => s + v, 0);
    return { cle, revenus, depenses, alloue, solde: revenus - depenses };
  });
}

// --- Données ----------------------------------------------------------------

export const VERSION_DONNEES = 1;

export function donneesVides() {
  return {
    version: VERSION_DONNEES,
    profil: { prenom: "" },
    // Point de départ du solde réel : ce qu'il y avait sur le compte au
    // moment où l'on commence à utiliser l'application. Sans lui, le solde
    // cumulé partirait de zéro et n'aurait aucun rapport avec la réalité.
    soldeInitial: { montant: 0, mois: null },
    categories: [
      { id: "logement", nom: "Logement", couleur: "#2f7d72", type: "depense" },
      { id: "courses", nom: "Courses", couleur: "#c2873b", type: "depense" },
      { id: "transport", nom: "Transport", couleur: "#4a6fa5", type: "depense" },
      { id: "abonnements", nom: "Abonnements", couleur: "#8a62b8", type: "depense" },
      { id: "sorties", nom: "Sorties", couleur: "#c45b6b", type: "depense" },
      { id: "sante", nom: "Santé", couleur: "#5a8f5a", type: "depense" },
      { id: "divers", nom: "Divers", couleur: "#78808d", type: "depense" },
      { id: "salaire", nom: "Salaire", couleur: "#2f7d72", type: "revenu" },
      { id: "autres-revenus", nom: "Autres revenus", couleur: "#4a6fa5", type: "revenu" },
    ],
    operations: [],
    enveloppes: {},
    recurrents: [],
    objectifs: [],
    // Occurrences de prélèvement écartées à la main : elles ne doivent pas
    // réapparaître au prochain rattrapage.
    ignores: [],
  };
}

/**
 * Vérifie puis normalise des données importées. On ne fait jamais confiance
 * au fichier : il peut venir d'une version plus ancienne, avoir été édité à
 * la main, ou ne pas être un export du tout.
 */
export function validerDonnees(brut) {
  if (!brut || typeof brut !== "object") {
    throw new Error("Le fichier ne contient pas de données lisibles.");
  }

  const tableau = (valeur) => (Array.isArray(valeur) ? valeur : []);
  const base = donneesVides();

  const categories = tableau(brut.categories).filter((c) => c && c.id && c.nom);

  const moisCourant = cleMois();

  return {
    version: VERSION_DONNEES,
    profil: { prenom: String(brut.profil?.prenom ?? "").slice(0, 40) },
    categories: categories.length > 0 ? categories : base.categories,
    operations: tableau(brut.operations).filter(
      (o) => o && o.id && typeof o.montant === "number" && /^\d{4}-\d{2}-\d{2}$/.test(o.date ?? "")
    ),
    enveloppes:
      brut.enveloppes && typeof brut.enveloppes === "object" && !Array.isArray(brut.enveloppes)
        ? brut.enveloppes
        : {},
    // `auto` et `depuis` sont arrivés après la première version : un fichier
    // plus ancien n'en a pas, on les comble plutôt que de l'écarter.
    recurrents: tableau(brut.recurrents)
      .filter((r) => r && r.id && typeof r.montant === "number")
      .map((r) => ({
        ...r,
        auto: r.auto !== false,
        depuis: /^\d{4}-\d{2}$/.test(r.depuis ?? "") ? r.depuis : moisCourant,
      })),
    objectifs: tableau(brut.objectifs).filter((o) => o && o.id && typeof o.cible === "number"),
    ignores: tableau(brut.ignores).filter((x) => typeof x === "string"),
    // Conservé au rechargement : sans quoi le bandeau « démonstration »
    // disparaîtrait et on confondrait l'exemple avec ses vraies données.
    soldeInitial: {
      montant: Number.isFinite(brut.soldeInitial?.montant) ? Math.round(brut.soldeInitial.montant) : 0,
      mois: /^\d{4}-\d{2}$/.test(brut.soldeInitial?.mois ?? "") ? brut.soldeInitial.mois : null,
    },
    demonstration: brut.demonstration === true,
  };
}

export function identifiant() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

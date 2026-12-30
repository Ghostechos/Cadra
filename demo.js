/**
 * Jeu de démonstration : un mois crédible, calé sur la date du jour.
 *
 * Les dates sont calculées à l'exécution plutôt qu'écrites en dur, pour que
 * l'exemple reste cohérent quel que soit le moment où on le charge.
 */

import { cleMois, moisPrecedent, identifiant, donneesVides } from "./budget.js";

const jour = (cle, n) => `${cle}-${String(n).padStart(2, "0")}`;

export function jeuDemonstration(aujourdhui = new Date()) {
  const mois = cleMois(aujourdhui);
  const avant = moisPrecedent(mois);
  const dernierJour = aujourdhui.getDate();

  // On ne place que des opérations déjà passées : un mois qui afficherait
  // des dépenses à venir donnerait de faux totaux.
  const d = (n) => jour(mois, Math.min(n, dernierJour));

  const operations = [
    [d(2), "Loyer", 95000, "depense", "logement"],
    [d(3), "Salaire", 265000, "revenu", "salaire"],
    [d(4), "Courses Leclerc", 8740, "depense", "courses"],
    [d(6), "Essence", 6500, "depense", "transport"],
    [d(8), "Restaurant", 4200, "depense", "sorties"],
    [d(9), "Courses Lidl", 5310, "depense", "courses"],
    [d(11), "Pharmacie", 2340, "depense", "sante"],
    [d(14), "Courses Carrefour", 11280, "depense", "courses"],
    [d(15), "Cinéma", 2400, "depense", "sorties"],
    [d(17), "Péage et essence", 8900, "depense", "transport"],
    [d(18), "Marché", 3450, "depense", "courses"],
    [d(19), "Électricité", 8200, "depense", "logement"],
    [d(20), "Bar avec les collègues", 3600, "depense", "sorties"],
    [d(22), "Courses Monoprix", 6190, "depense", "courses"],
    [d(24), "Dépannage informatique", 18000, "revenu", "autres-revenus"],

    [jour(avant, 2), "Loyer", 95000, "depense", "logement"],
    [jour(avant, 3), "Salaire", 265000, "revenu", "salaire"],
    [jour(avant, 12), "Courses du mois", 29800, "depense", "courses"],
    [jour(avant, 16), "Transport", 11200, "depense", "transport"],
    [jour(avant, 21), "Sorties", 6400, "depense", "sorties"],
  ];

  return {
    ...donneesVides(),
    profil: { prenom: "" },
    // Le mois précédent se termine dans le rouge : c'est ce qui rend
    // visible le report de solde, sinon invisible sur un exemple sage.
    soldeInitial: { montant: 0, mois: avant },

    operations: operations.map(([date, libelle, montant, type, categorieId]) => ({
      id: identifiant(),
      date,
      libelle,
      montant,
      type,
      categorieId,
    })),

    enveloppes: {
      [mois]: {
        logement: 105000,
        courses: 30000,
        transport: 12000,
        abonnements: 4000,
        sorties: 8000,
        sante: 3000,
      },
      [avant]: { logement: 105000, courses: 30000, transport: 12000, sorties: 8000 },
    },

    recurrents: [
      { id: "demo-mobile", libelle: "Forfait mobile", montant: 1999, periodicite: "mensuel", jour: 5, categorieId: "abonnements", depuis: avant, auto: true, actif: true },
      { id: "demo-video", libelle: "Abonnement vidéo", montant: 1549, periodicite: "mensuel", jour: 12, categorieId: "abonnements", depuis: avant, auto: true, actif: true },
      { id: "demo-assurance", libelle: "Assurance habitation", montant: 18600, periodicite: "annuel", jour: 15, categorieId: "logement", depuis: mois, auto: true, actif: true },
      { id: "demo-gaz", libelle: "Gaz", montant: 7400, periodicite: "bimestriel", jour: Math.max(1, dernierJour - 4), categorieId: "logement", depuis: mois, auto: false, actif: true },
      { id: "demo-sport", libelle: "Salle de sport", montant: 3490, periodicite: "mensuel", jour: 1, categorieId: "sante", depuis: mois, auto: true, actif: false },
    ],

    objectifs: [
      { id: "demo-secu", nom: "Fonds de sécurité", cible: 600000, actuel: 385000, echeance: `${aujourdhui.getFullYear() + 1}-06-30` },
      { id: "demo-pc", nom: "Remplacer le PC", cible: 180000, actuel: 180000, echeance: null },
    ],

    ignores: [],
    demonstration: true,
  };
}

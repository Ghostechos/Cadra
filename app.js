/**
 * Interface de l'application. Tout ce qui est calcul vit dans budget.js ;
 * ce fichier ne fait que lire l'état, dessiner, et réagir aux gestes.
 */

import * as B from "./budget.js";
import { jeuDemonstration } from "./demo.js";

const CLE_STOCKAGE = "cadra:donnees:v1";

/** Clé utilisée avant que l'application ne change de nom. */
const CLE_HERITEE = "enveloppe:donnees:v1";

const ONGLETS = ["accueil", "operations", "enveloppes", "profil"];
const VUES = [...ONGLETS, "recurrents", "epargne", "categories", "donnees"];

let donnees = charger();
let etat = {
  vue: "accueil",
  mois: B.cleMois(),
  typeOperation: "depense",
  filtre: "tout",
};

/** Prélèvements automatiques inscrits au démarrage, pour en informer une fois. */
let rattrapes = 0;

/**
 * Proposition d'installation du navigateur, mise de côté pour la déclencher
 * depuis notre propre bouton. Chrome l'émet une seule fois, souvent avant
 * le premier rendu : il faut la capter tout de suite.
 */
let invitationNative = null;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  invitationNative = e;
  if (document.getElementById("installation")) rendre();
});

window.addEventListener("appinstalled", () => {
  invitationNative = null;
  rendre();
});

// --- Stockage ---------------------------------------------------------------

function charger() {
  try {
    let brut = localStorage.getItem(CLE_STOCKAGE);

    // Reprise des données enregistrées sous l'ancien nom. Sans cela, le
    // changement de nom effacerait le budget de ceux qui utilisaient déjà
    // l'application — ils n'y verraient qu'une appli vide.
    if (!brut) {
      const herite = localStorage.getItem(CLE_HERITEE);
      if (herite) {
        localStorage.setItem(CLE_STOCKAGE, herite);
        localStorage.removeItem(CLE_HERITEE);
        brut = herite;
        console.info("Données reprises depuis l'ancienne clé de stockage.");
      }
    }

    if (!brut) return B.donneesVides();
    return B.validerDonnees(JSON.parse(brut));
  } catch (e) {
    // Un stockage illisible ne doit pas empêcher l'application de démarrer :
    // mieux vaut repartir vide que montrer une page blanche.
    console.warn("Données locales illisibles, repart à vide :", e);
    return B.donneesVides();
  }
}

function enregistrer() {
  try {
    localStorage.setItem(CLE_STOCKAGE, JSON.stringify(donnees));
  } catch {
    avis("ko", "Impossible d'enregistrer. En navigation privée, les données sont perdues à la fermeture.");
  }
}

/** Tout changement de données passe par ici : écrire, puis redessiner. */
function changer(fn) {
  fn();
  enregistrer();
  rendre();
}

// --- Utilitaires ------------------------------------------------------------

const $ = (id) => document.getElementById(id);

/** Échappe le texte saisi avant de l'insérer dans du HTML. */
function txt(valeur) {
  return String(valeur ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

const categorie = (id) => donnees.categories.find((c) => c.id === id) ?? null;
const nomCategorie = (id) => categorie(id)?.nom ?? "Sans catégorie";
const couleurCategorie = (id) => categorie(id)?.couleur ?? "#8c92ac";

/**
 * Éclaircit une couleur hexadécimale en rgba.
 * On ne passe pas par color-mix() : Safari ne le connaît que depuis la
 * version 16.2, et une couleur invalide fait tomber toute la déclaration.
 */
function teinte(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return `rgba(140, 146, 172, ${alpha})`;

  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Pastille colorée portant l'initiale de la catégorie. */
function jeton(categorieId, taille = 34) {
  const c = couleurCategorie(categorieId);
  const lettre = txt((nomCategorie(categorieId)[0] ?? "?").toUpperCase());

  return `<span class="jeton" style="width:${taille}px;height:${taille}px;margin:0;flex:none;
    background:${teinte(c, 0.16)};color:${txt(c)};font-weight:800;font-size:${Math.round(taille * 0.42)}px">${lettre}</span>`;
}

function avis(genre, message) {
  const zone = $("retour-import");
  if (zone) zone.innerHTML = `<div class="avis ${genre}">${txt(message)}</div>`;
}

function vide(message, classeJeton = "j-violet") {
  return `<div class="vide"><span class="jeton ${classeJeton}">○</span>${txt(message)}</div>`;
}

// --- Graphiques -------------------------------------------------------------

/** Anneau de progression. `part` peut dépasser 100 : la couleur le signale. */
function anneau(part, couleur, grand = "", petit = "") {
  const r = 44;
  const circonference = 2 * Math.PI * r;
  const visible = Math.min(part, 100) / 100;

  return `
    <div class="anneau">
      <svg viewBox="0 0 104 104">
        <circle cx="52" cy="52" r="${r}" fill="none" stroke="var(--trait)" stroke-width="11"/>
        <circle cx="52" cy="52" r="${r}" fill="none" stroke="${couleur}" stroke-width="11"
                stroke-linecap="round"
                stroke-dasharray="${circonference.toFixed(1)}"
                stroke-dashoffset="${(circonference * (1 - visible)).toFixed(1)}"/>
      </svg>
      <div class="anneau-centre">
        <b>${grand}</b>
        <span>${petit}</span>
      </div>
    </div>`;
}

/** Camembert ajouré : un segment par catégorie, dans l'ordre reçu. */
function beignet(parts, total) {
  const r = 52;
  const circonference = 2 * Math.PI * r;
  let parcouru = 0;

  const segments = parts
    .map((p) => {
      const portion = p.montant / total;
      const longueur = circonference * portion;
      const segment = `
        <circle cx="64" cy="64" r="${r}" fill="none"
                stroke="${txt(couleurCategorie(p.categorieId))}" stroke-width="20"
                stroke-dasharray="${longueur.toFixed(2)} ${(circonference - longueur).toFixed(2)}"
                stroke-dashoffset="${(-circonference * parcouru).toFixed(2)}"/>`;
      parcouru += portion;
      return segment;
    })
    .join("");

  return `<div class="beignet"><svg viewBox="0 0 128 128">${segments}</svg></div>`;
}

/** Courbe du cumul des dépenses, jour après jour, avec le niveau d'enveloppe. */
function courbe(cumuls, plafond) {
  const L = 300;
  const H = 110;
  const haut = Math.max(plafond, ...cumuls, 1);
  const pas = cumuls.length > 1 ? L / (cumuls.length - 1) : L;

  const points = cumuls.map((v, i) => [i * pas, H - (v / haut) * H]);
  const ligne = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const aire = `0,${H} ${ligne} ${(points.at(-1)?.[0] ?? 0).toFixed(1)},${H}`;
  const yPlafond = plafond > 0 ? H - (plafond / haut) * H : null;

  return `
    <svg class="courbe" viewBox="0 0 ${L} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="degrade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--violet)" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="var(--violet)" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${yPlafond !== null ? `<line x1="0" y1="${yPlafond.toFixed(1)}" x2="${L}" y2="${yPlafond.toFixed(1)}" stroke="var(--rouge)" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.65"/>` : ""}
      <polygon points="${aire}" fill="url(#degrade)"/>
      <polyline points="${ligne}" fill="none" stroke="var(--violet)" stroke-width="2.5"
                stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>`;
}

// --- Rendu ------------------------------------------------------------------

function rendre() {
  for (const v of VUES) $(`vue-${v}`).hidden = v !== etat.vue;

  for (const onglet of document.querySelectorAll(".onglet")) {
    onglet.setAttribute("aria-selected", String(onglet.dataset.onglet === etat.vue));
  }

  $("mois-courant").textContent = B.nomMois(etat.mois);
  $("mois-operations").textContent = B.nomMois(etat.mois);
  $("mois-enveloppes").textContent = B.nomMois(etat.mois);

  const h = new Date().getHours();
  const moment = h < 6 ? "Bonne nuit" : h < 13 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
  const prenom = donnees.profil?.prenom?.trim();

  $("salutation").textContent = prenom ? `${moment},` : moment;
  $("titre-accueil").textContent = prenom ? `${prenom} 👋` : "Mon budget";

  if (etat.vue === "accueil") rendreAccueil();
  if (etat.vue === "operations") rendreOperations();
  if (etat.vue === "enveloppes") rendreEnveloppes();
  if (etat.vue === "profil") rendreProfil();
  if (etat.vue === "recurrents") rendreRecurrents();
  if (etat.vue === "epargne") rendreEpargne();
  if (etat.vue === "categories") rendreCategories();

  window.claude?.hot?.snapshot?.(() => etat);
}

function aller(vue) {
  etat.vue = vue;
  window.scrollTo({ top: 0 });
  rendre();
}

// --- Accueil ----------------------------------------------------------------

function rendreAccueil() {
  const t = B.totauxDuMois(donnees.operations, etat.mois);
  const e = B.etatEnveloppes(donnees, etat.mois);

  $("carte-anneau").innerHTML = carteAnneau(t, e);

  $("tuiles").innerHTML = `
    <div class="tuile">
      <span class="jeton j-vert">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
      </span>
      <span>Revenus</span><b>${B.euros(t.revenus, { compact: true })}</b>
    </div>
    <div class="tuile">
      <span class="jeton j-rouge">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>
      </span>
      <span>Dépenses</span><b>${B.euros(t.depenses, { compact: true })}</b>
    </div>
    <div class="tuile">
      <span class="jeton ${t.solde >= 0 ? "j-violet" : "j-rouge"}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M3 8a2 2 0 0 1 2-2h12v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M17 10h3v5h-3z"/></svg>
      </span>
      <span>Solde du mois</span><b style="color:${t.solde >= 0 ? "var(--vert)" : "var(--rouge)"}">${B.euros(t.solde, { signe: true, compact: true })}</b>
    </div>
    <div class="tuile">
      <span class="jeton ${e.nbDepassements > 0 ? "j-ambre" : "j-bleu"}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 8v5M12 17h.01"/><circle cx="12" cy="12" r="9"/></svg>
      </span>
      <span>Dépassements</span><b>${e.nbDepassements}</b>
    </div>`;

  rendreInstallation();
  rendreAccueilVide();
  rendreAPointer();
  rendreSoldeReel();
  rendreBeignet();
  rendreCourbe();

  $("apercu-enveloppes").innerHTML =
    e.lignes.length === 0
      ? vide("Fixe une enveloppe par poste pour suivre ce qu'il te reste.")
      : e.lignes.slice(0, 3).map(blocEnveloppe).join("");

  const recentes = [...B.operationsDuMois(donnees.operations, etat.mois)]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);

  $("apercu-operations").innerHTML =
    recentes.length === 0
      ? vide("Aucune opération ce mois-ci.")
      : recentes.map((o) => rangeeOperation(o, false)).join("");
}

/**
 * Invitation à installer l'application sur l'écran d'accueil.
 *
 * Ce n'est pas du confort : tant que Cadra est ouverte comme un simple site,
 * le navigateur peut effacer les données au bout de quelques jours sans
 * visite. Quelqu'un qui reçoit le lien n'a aucun moyen de le deviner, d'où
 * ce rappel dans l'application plutôt que dans une documentation.
 */
function rendreInstallation() {
  const zone = $("installation");
  if (!zone) return;

  const installee =
    window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  let ecartee = false;
  try {
    ecartee = localStorage.getItem("cadra:installation-ecartee") === "1";
  } catch {
    /* stockage indisponible : on montre l'invitation */
  }

  if (installee || ecartee) {
    zone.innerHTML = "";
    return;
  }

  const pomme = /iphone|ipad|ipod/i.test(navigator.userAgent);

  const marche = pomme
    ? `Touche <b>Partager</b> en bas de Safari, puis <b>Sur l'écran d'accueil</b>.`
    : invitationNative
      ? `Touche le bouton ci-dessous.`
      : `Ouvre le menu de ton navigateur, puis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.`;

  zone.innerHTML = `
    <div class="carte" style="border:1.5px solid var(--violet);box-shadow:none">
      <div class="carte-titre">
        <span class="jeton j-violet" style="margin:0">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 11l4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
        </span>
        <h2>Installe Cadra</h2>
      </div>

      <p class="note">
        ${marche} L'application s'ouvrira en plein écran et fonctionnera sans réseau.
      </p>
      <p class="note" style="margin-top:8px">
        <b style="color:var(--encre)">Ce n'est pas qu'un raccourci :</b> tant que Cadra reste
        un simple onglet, ton navigateur peut effacer tes opérations après
        quelques jours sans visite. Installée, elle les conserve.
      </p>

      <div style="display:flex;gap:10px;margin-top:14px">
        ${invitationNative ? `<button class="bouton" id="installer" style="flex:1">Installer</button>` : ""}
        <button class="bouton doux" id="ecarter-installation" style="flex:${invitationNative ? "0 0 auto" : "1"}">
          Plus tard
        </button>
      </div>
    </div>`;

  if (invitationNative) {
    $("installer").addEventListener("click", async () => {
      invitationNative.prompt();
      await invitationNative.userChoice;
      invitationNative = null;
      rendre();
    });
  }

  $("ecarter-installation").addEventListener("click", () => {
    try {
      localStorage.setItem("cadra:installation-ecartee", "1");
    } catch {
      /* sans stockage, l'invitation reviendra : acceptable */
    }
    rendre();
  });
}

/**
 * Le solde réel, reporté d'un mois sur l'autre.
 *
 * Un découvert ne s'efface pas au changement de mois : il entame ce que la
 * paie suivante laisse disponible. C'est le chiffre qui dit vraiment ce
 * qu'on a, par opposition au solde du mois pris isolément.
 */
function rendreSoldeReel() {
  const zone = $("solde-reel");
  if (!zone) return;

  if (donnees.operations.length === 0) {
    zone.innerHTML = "";
    return;
  }

  const r = B.reportDuMois(donnees, etat.mois);
  const absorption = B.absorptionDecouvert(r);
  const moisPrec = B.nomMois(B.moisPrecedent(etat.mois)).split(" ")[0];
  const moisCourt = B.nomMois(etat.mois).split(" ")[0];

  let verdict = "";

  if (absorption && absorption.restant === 0) {
    verdict = `
      <div class="verdict bon">
        Tes revenus comblent les ${B.euros(absorption.trou)} de découvert.
        Tu repasses dans le vert ce mois-ci.
      </div>`;
  } else if (absorption) {
    verdict = `
      <div class="verdict mauvais">
        Tes revenus couvrent ${B.euros(absorption.absorbe)} du découvert.
        Il manque encore ${B.euros(absorption.restant)}.
      </div>
      <div class="piste" style="margin-top:9px">
        <span class="remplissage" style="width:${absorption.part.toFixed(1)}%;background:var(--ambre)"></span>
      </div>`;
  } else if (r.clotureDecouverte) {
    verdict = `
      <div class="verdict mauvais">
        Ce mois-ci te fait passer à découvert de ${B.euros(-r.sortant)}.
      </div>`;
  }

  zone.innerHTML = `
    <div class="carte${r.clotureDecouverte ? " en-rouge" : ""}">
      <div class="carte-titre">
        <h2>Solde réel</h2>
        <span class="appoint">report d'un mois sur l'autre</span>
      </div>

      <div class="compte">
        <div class="ligne-compte">
          <span>Report de ${txt(moisPrec)}</span>
          <b class="${r.entrant < 0 ? "rouge" : ""}">${B.euros(r.entrant, { signe: true })}</b>
        </div>
        <div class="ligne-compte">
          <span>Revenus de ${txt(moisCourt)}</span>
          <b class="vert">${B.euros(r.revenus, { signe: true })}</b>
        </div>
        <div class="ligne-compte">
          <span>Dépenses de ${txt(moisCourt)}</span>
          <b>${B.euros(-r.depenses, { signe: true })}</b>
        </div>
        <div class="ligne-compte total">
          <span>Fin ${txt(moisCourt)}</span>
          <b class="${r.sortant < 0 ? "rouge" : "vert"}">${B.euros(r.sortant, { signe: true })}</b>
        </div>
      </div>

      ${verdict}
    </div>`;
}

/** Rien n'a encore été saisi : on propose de voir l'application remplie. */
function rendreAccueilVide() {
  const zone = $("accueil-vide");
  if (!zone) return;

  if (donnees.demonstration) {
    zone.innerHTML = `
      <div class="avis ok" style="margin:0 0 14px;display:flex;align-items:center;gap:10px">
        <span style="flex:1">Jeu de démonstration. Tu peux tout modifier librement.</span>
        <button class="lien" id="vider-demo" style="margin:0">Repartir à zéro</button>
      </div>`;

    $("vider-demo").addEventListener("click", () =>
      changer(() => {
        donnees = B.donneesVides();
      })
    );
    return;
  }

  const vierge = donnees.operations.length === 0 && donnees.recurrents.length === 0;
  if (!vierge) {
    zone.innerHTML = "";
    return;
  }

  zone.innerHTML = `
    <div class="carte" style="text-align:center">
      <span class="jeton j-violet" style="margin:0 auto 12px;width:46px;height:46px;border-radius:15px;font-size:21px">+</span>
      <h2 style="font-size:17px;font-weight:700;margin-bottom:6px">Rien à afficher pour l'instant</h2>
      <p class="note" style="margin-bottom:16px">
        Ajoute ta première dépense avec le bouton +, ou charge un exemple pour
        voir à quoi ressemble un mois complet.
      </p>
      <button class="bouton doux" id="charger-demo">Charger un exemple</button>
    </div>`;

  $("charger-demo").addEventListener("click", () =>
    changer(() => {
      donnees = jeuDemonstration();
      // Les prélèvements automatiques de l'exemple doivent être inscrits tout
      // de suite, sinon les totaux affichés ne correspondraient aux règles
      // qu'après un rechargement.
      rattrapes = B.rattraperRecurrents(donnees);
    })
  );
}

/**
 * Prélèvements échus que l'application n'inscrit pas d'elle-même : leur
 * montant varie, donc c'est à toi de confirmer ce qui est réellement passé.
 */
function rendreAPointer() {
  const attente = B.occurrencesEnAttente(donnees, etat.mois);
  const zone = $("a-pointer");

  if (attente.length === 0 && rattrapes === 0) {
    zone.innerHTML = "";
    return;
  }

  const notice =
    rattrapes > 0
      ? `<div class="avis ok" style="margin:0 0 14px">${rattrapes} prélèvement${rattrapes > 1 ? "s" : ""} automatique${rattrapes > 1 ? "s" : ""} inscrit${rattrapes > 1 ? "s" : ""} dans tes dépenses.</div>`
      : "";

  if (attente.length === 0) {
    zone.innerHTML = notice;
    return;
  }

  zone.innerHTML = `
    ${notice}
    <div class="carte" style="border:1.5px solid var(--ambre);box-shadow:none">
      <div class="carte-titre">
        <h2>À pointer</h2>
        <span class="appoint">${attente.length} échéance(s) passée(s)</span>
      </div>
      ${attente
        .map(
          ({ recurrent, date }) => `
        <div class="rangee">
          ${jeton(recurrent.categorieId)}
          <span class="rangee-texte">
            <b>${txt(recurrent.libelle)}</b>
            <span>prévu le ${date.slice(8, 10)}/${date.slice(5, 7)}</span>
          </span>
          <span class="montant">${B.euros(recurrent.montant, { compact: true })}</span>
          <button class="croix" data-pointer="${txt(recurrent.id)}" aria-label="Inscrire dans les dépenses"
                  style="color:var(--vert);font-size:15px">✓</button>
          <button class="croix" data-ignorer="${txt(recurrent.id)}" aria-label="Ne pas inscrire">×</button>
        </div>`
        )
        .join("")}
      <p class="note" style="margin-top:10px">
        Ces prélèvements ne s'inscrivent pas tout seuls. Touche ✓ pour les
        compter dans le mois, × si celui-ci n'est pas passé.
      </p>
    </div>`;

  for (const b of zone.querySelectorAll("[data-pointer]")) {
    b.addEventListener("click", () => {
      const r = donnees.recurrents.find((x) => x.id === b.dataset.pointer);
      if (!r) return;
      changer(() => {
        donnees.operations.push(B.operationDepuisRecurrent(r, B.dateOccurrence(r, etat.mois)));
      });
    });
  }

  for (const b of zone.querySelectorAll("[data-ignorer]")) {
    b.addEventListener("click", () =>
      changer(() => {
        donnees.ignores.push(B.cleOccurrence(b.dataset.ignorer, etat.mois));
      })
    );
  }
}

function carteAnneau(t, e) {
  const part = e.totalAlloue > 0 ? (e.totalConsomme / e.totalAlloue) * 100 : 0;
  const depasse = e.totalAlloue > 0 && e.totalConsomme > e.totalAlloue;
  const couleur = depasse ? "var(--rouge)" : part > 80 ? "var(--ambre)" : "var(--violet)";

  if (e.totalAlloue === 0) {
    return `
      <div class="anneau-bloc">
        ${anneau(0, "var(--violet)", B.euros(t.depenses, { compact: true }).replace(/\s?€/, ""), "€ dépensés")}
        <div class="anneau-texte">
          <b>Pas d'enveloppe ce mois-ci</b>
          <p>Fixe un montant par poste pour voir ce qu'il te reste, et pas seulement ce que tu as dépensé.</p>
        </div>
      </div>`;
  }

  return `
    <div class="anneau-bloc">
      ${anneau(part, couleur, `${Math.round(part)}%`, "du budget")}
      <div class="anneau-texte">
        <b>${B.euros(e.totalConsomme)} sur ${B.euros(e.totalAlloue)}</b>
        <p class="${depasse ? "alerte" : ""}">
          ${
            depasse
              ? `${B.euros(-e.totalRestant)} au-dessus de ton budget`
              : `${B.euros(e.totalRestant)} encore disponibles`
          }
        </p>
        ${e.nbDepassements > 0 ? `<p style="margin-top:4px">${e.nbDepassements} poste(s) dépassé(s)</p>` : ""}
      </div>
    </div>`;
}

function rendreBeignet() {
  const parts = B.depensesParCategorie(donnees.operations, donnees.categories, etat.mois);
  const total = parts.reduce((s, p) => s + p.montant, 0);

  $("total-mois").textContent = total > 0 ? B.euros(total) : "";

  if (total === 0) {
    $("beignet").innerHTML = vide("Pas encore de dépense ce mois-ci.");
    return;
  }

  const legende = parts
    .slice(0, 6)
    .map(
      (p) => `
      <span class="legende-item">
        <span class="point" style="background:${txt(couleurCategorie(p.categorieId))}"></span>
        ${txt(nomCategorie(p.categorieId))}
        <span class="part">${Math.round((p.montant / total) * 100)}%</span>
      </span>`
    )
    .join("");

  $("beignet").innerHTML = `<div class="beignet-bloc">${beignet(parts, total)}<div class="legende">${legende}</div></div>`;
}

function rendreCourbe() {
  const [annee, mois] = etat.mois.split("-").map(Number);
  const nbJours = new Date(annee, mois, 0).getDate();

  const parJour = new Array(nbJours).fill(0);
  for (const o of B.operationsDuMois(donnees.operations, etat.mois)) {
    if (o.type !== "depense") continue;
    parJour[Number(o.date.slice(8, 10)) - 1] += o.montant;
  }

  let cumul = 0;
  const cumuls = parJour.map((v) => (cumul += v));
  const plafond = Object.values(donnees.enveloppes[etat.mois] ?? {}).reduce((s, v) => s + v, 0);

  if (cumul === 0) {
    $("courbe").innerHTML = vide("La courbe apparaîtra dès la première dépense.");
    return;
  }

  $("courbe").innerHTML = `
    ${courbe(cumuls, plafond)}
    <div class="axe"><span>1er</span><span>${nbJours}</span></div>
    <p class="note" style="margin-top:8px">
      ${B.euros(cumul)} cumulés${plafond > 0 ? ` · le trait rouge marque ton enveloppe totale (${B.euros(plafond)})` : ""}
    </p>`;
}

// --- Fragments --------------------------------------------------------------

function blocEnveloppe(l) {
  const plafond = Math.max(l.alloue, l.consomme);
  const remplissage = plafond > 0 ? (l.consomme / plafond) * 100 : 0;
  const ligneBudget = l.depassement && plafond > 0 ? (l.alloue / plafond) * 100 : null;

  return `
    <div class="enveloppe">
      <div class="env-haut">
        ${jeton(l.categorie.id)}
        <span>
          <span class="env-nom">${txt(l.categorie.nom)}</span>
          <span class="env-sous">${l.alloue > 0 ? `${Math.round(l.part)} % consommés` : "hors enveloppe"}</span>
        </span>
        <span class="env-montants">
          <b>${B.euros(l.consomme, { compact: true })}</b>
          ${l.alloue > 0 ? `<span>sur ${B.euros(l.alloue, { compact: true })}</span>` : ""}
        </span>
      </div>

      <div class="piste${l.depassement ? " depasse" : ""}">
        <span class="remplissage" style="width:${remplissage.toFixed(1)}%;${l.depassement ? "" : `background:${txt(l.categorie.couleur)}`}"></span>
        ${ligneBudget !== null ? `<span class="ligne-budget" style="left:${ligneBudget.toFixed(1)}%"></span>` : ""}
      </div>

      <div class="env-pied">
        <span></span>
        ${
          l.depassement
            ? `<span class="depassement">${B.euros(-l.restant)} au-dessus</span>`
            : l.alloue > 0
              ? `<span class="restant">${B.euros(l.restant)} restants</span>`
              : `<span></span>`
        }
      </div>
    </div>`;
}

function rangeeOperation(o, supprimable = true) {
  const credit = o.type === "revenu";

  return `
    <div class="rangee">
      ${jeton(o.categorieId)}
      <span class="rangee-texte">
        <b>${txt(o.libelle)}</b>
        <span>${txt(nomCategorie(o.categorieId))} · ${o.date.slice(8, 10)}/${o.date.slice(5, 7)}${o.recurrentId ? " · auto" : ""}</span>
      </span>
      <span class="montant ${credit ? "credit" : ""}">${B.euros(credit ? o.montant : -o.montant, { signe: true })}</span>
      ${supprimable ? `<button class="croix" data-suppr-op="${txt(o.id)}" aria-label="Supprimer">×</button>` : ""}
    </div>`;
}

// --- Opérations -------------------------------------------------------------

function rendreOperations() {
  let liste = [...B.operationsDuMois(donnees.operations, etat.mois)];
  if (etat.filtre !== "tout") liste = liste.filter((o) => o.type === etat.filtre);
  liste.sort((a, b) => b.date.localeCompare(a.date));

  for (const f of document.querySelectorAll("[data-filtre]")) {
    f.setAttribute("aria-pressed", String(f.dataset.filtre === etat.filtre));
  }

  $("liste-operations").innerHTML =
    liste.length === 0
      ? vide("Rien à afficher. Touche le bouton + pour ajouter une opération.")
      : liste.map((o) => rangeeOperation(o)).join("");

  for (const b of document.querySelectorAll("[data-suppr-op]")) {
    b.addEventListener("click", () =>
      changer(() => {
        const op = donnees.operations.find((o) => o.id === b.dataset.supprOp);

        // Supprimer un prélèvement inscrit automatiquement doit tenir : sans
        // cette trace, le rattrapage le recréerait au prochain démarrage.
        if (op?.recurrentId) {
          donnees.ignores.push(B.cleOccurrence(op.recurrentId, op.date.slice(0, 7)));
        }

        donnees.operations = donnees.operations.filter((o) => o.id !== b.dataset.supprOp);
      })
    );
  }
}

// --- Enveloppes -------------------------------------------------------------

function rendreEnveloppes() {
  const t = B.totauxDuMois(donnees.operations, etat.mois);
  const e = B.etatEnveloppes(donnees, etat.mois);

  $("carte-anneau-env").innerHTML = carteAnneau(t, e);

  $("detail-enveloppes").innerHTML =
    e.lignes.length === 0
      ? vide("Touche le bouton en haut à droite pour allouer tes montants du mois.")
      : e.lignes.map(blocEnveloppe).join("");
}

function feuilleAllocation() {
  const allouees = donnees.enveloppes[etat.mois] ?? {};

  ouvrirFeuille(
    `Allouer ${B.nomMois(etat.mois)}`,
    `
    <p class="note" style="margin-bottom:14px">
      Laisse vide un poste que tu ne veux pas plafonner.
    </p>
    ${donnees.categories
      .filter((c) => c.type === "depense")
      .map(
        (c) => `
      <label class="champ">
        <span>${txt(c.nom)}</span>
        <input type="text" inputmode="decimal" data-env="${txt(c.id)}"
               value="${allouees[c.id] ? (allouees[c.id] / B.CENTIMES).toFixed(2).replace(".", ",") : ""}"
               placeholder="0,00">
      </label>`
      )
      .join("")}
    <button class="bouton" id="valider-allocation">Enregistrer</button>
    <button class="bouton doux" id="reprendre-precedent" style="margin-top:10px">
      Reprendre le mois précédent
    </button>`,
    () => {
      $("valider-allocation").addEventListener("click", () => {
        const nouvelles = {};
        for (const champ of document.querySelectorAll("[data-env]")) {
          const centimes = champ.value.trim() === "" ? 0 : B.enCentimes(champ.value);
          if (centimes && centimes > 0) nouvelles[champ.dataset.env] = centimes;
        }
        changer(() => {
          donnees.enveloppes[etat.mois] = nouvelles;
        });
        fermerFeuille();
      });

      $("reprendre-precedent").addEventListener("click", () => {
        const precedent = donnees.enveloppes[B.moisPrecedent(etat.mois)];
        if (!precedent) return;
        changer(() => {
          donnees.enveloppes[etat.mois] = { ...precedent };
        });
        fermerFeuille();
      });
    }
  );
}

// --- Profil -----------------------------------------------------------------

function rendreProfil() {
  const t = B.totauxDuMois(donnees.operations, etat.mois);
  const epargne = donnees.objectifs.reduce((s, o) => s + o.actuel, 0);

  $("valeur-prenom").textContent = donnees.profil?.prenom?.trim() || "non renseigné";

  const depart = donnees.soldeInitial ?? { montant: 0, mois: null };
  $("valeur-solde").textContent = depart.mois
    ? `${B.euros(depart.montant, { signe: true, compact: true })}`
    : "non défini";

  $("stats-profil").innerHTML = `
    <div><b>${t.nombre}</b><span>OPÉRATIONS</span></div>
    <div><b>${donnees.recurrents.filter((r) => r.actif).length}</b><span>RÉCURRENTS</span></div>
    <div><b>${B.euros(epargne, { compact: true })}</b><span>ÉPARGNE</span></div>`;
}

// --- Récurrents -------------------------------------------------------------

function rendreRecurrents() {
  const total = B.totalRecurrentsMensuel(donnees.recurrents);

  $("resume-recurrents").innerHTML = `
    <div class="anneau-bloc">
      ${anneau(100, "var(--mauve)", B.euros(total, { compact: true }).replace(/\s?€/, ""), "€ / mois")}
      <div class="anneau-texte">
        <b>${donnees.recurrents.filter((r) => r.actif).length} charge(s) active(s)</b>
        <p>Soit ${B.euros(total * 12)} sur l'année. Les périodicités autres que mensuelles sont ramenées au mois.</p>
      </div>
    </div>`;

  if (donnees.recurrents.length === 0) {
    $("liste-recurrents").innerHTML = vide("Aucune charge fixe enregistrée.", "j-mauve");
    return;
  }

  const prochaine = (r) => B.prochaineOccurrence(r) ?? "9999-99-99";
  const tries = [...donnees.recurrents].sort((a, b) => prochaine(a).localeCompare(prochaine(b)));

  $("liste-recurrents").innerHTML = tries
    .map((r) => {
      const date = B.prochaineOccurrence(r);
      const jours = date ? B.joursEntre(date) : null;
      const proche = r.actif && jours !== null && jours <= 5;

      const quand = !r.actif
        ? "en pause"
        : date
          ? new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
          : "—";

      const infobulle =
        r.actif && jours !== null ? (jours === 0 ? "aujourd'hui" : `dans ${jours} jour(s)`) : "";

      return `
        <div class="rangee rec" style="${r.actif ? "" : "opacity:.55"}">
          ${jeton(r.categorieId)}
          <span class="rangee-texte">
            <b>${txt(r.libelle)}</b>
            <span>le ${r.jour} · ${txt(r.periodicite)}${r.auto === false ? " · manuel" : ""}</span>
          </span>

          <span class="rec-droite">
            <span class="montant">${B.euros(r.montant, { compact: true })}</span>
            <span class="pilule" title="${txt(infobulle)}"
                  style="background:${proche ? "var(--ambre-pale)" : "var(--carte-creuse)"};color:${proche ? "var(--ambre)" : "var(--pale)"}">
              ${txt(quand)}
            </span>
          </span>

          <button class="croix" data-bascule="${txt(r.id)}" aria-label="Activer ou mettre en pause">${r.actif ? "‖" : "▸"}</button>
          <button class="croix" data-suppr-rec="${txt(r.id)}" aria-label="Supprimer">×</button>
        </div>`;
    })
    .join("");

  for (const b of document.querySelectorAll("[data-bascule]")) {
    b.addEventListener("click", () =>
      changer(() => {
        const r = donnees.recurrents.find((x) => x.id === b.dataset.bascule);
        if (r) r.actif = !r.actif;
      })
    );
  }

  for (const b of document.querySelectorAll("[data-suppr-rec]")) {
    b.addEventListener("click", () =>
      changer(() => {
        donnees.recurrents = donnees.recurrents.filter((r) => r.id !== b.dataset.supprRec);
      })
    );
  }
}

// --- Épargne ----------------------------------------------------------------

function rendreEpargne() {
  if (donnees.objectifs.length === 0) {
    $("liste-objectifs").innerHTML = vide("Aucun objectif. Touche + pour en créer un.", "j-ambre");
    return;
  }

  $("liste-objectifs").innerHTML = donnees.objectifs
    .map((o) => {
      const e = B.etatObjectif(o);
      const pied = e.atteint
        ? "Objectif atteint"
        : e.effortMensuel
          ? `${B.euros(e.effortMensuel)} par mois pendant ${e.moisRestants} mois`
          : `${B.euros(e.restant)} restants`;

      return `
        <div class="enveloppe">
          <div class="env-haut">
            <span class="jeton ${e.atteint ? "j-vert" : "j-ambre"}" style="margin:0;flex:none">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.6 6.4.8-4.7 4.3 1.2 6.3-5.5-3-5.5 3 1.2-6.3L3 9.4l6.4-.8z"/></svg>
            </span>
            <span>
              <span class="env-nom">${txt(o.nom)}</span>
              <span class="env-sous">${Math.round(e.part)} % · ${txt(pied)}</span>
            </span>
            <span class="env-montants">
              <b>${B.euros(o.actuel, { compact: true })}</b>
              <span>sur ${B.euros(o.cible, { compact: true })}</span>
            </span>
          </div>

          <div class="piste">
            <span class="remplissage" style="width:${e.part.toFixed(1)}%;background:${e.atteint ? "var(--vert)" : "var(--ambre)"}"></span>
          </div>

          <div class="env-pied" style="gap:8px;align-items:center">
            <input type="text" inputmode="decimal" data-verser="${txt(o.id)}" placeholder="+ montant"
                   style="width:120px;padding:7px 10px;font-size:12.5px;border-radius:9px">
            <button class="croix" data-suppr-obj="${txt(o.id)}" aria-label="Supprimer" style="margin-left:auto">×</button>
          </div>
        </div>`;
    })
    .join("");

  for (const champ of document.querySelectorAll("[data-verser]")) {
    champ.addEventListener("change", () => {
      const centimes = B.enCentimes(champ.value);
      if (!centimes) {
        champ.value = "";
        return;
      }
      changer(() => {
        const o = donnees.objectifs.find((x) => x.id === champ.dataset.verser);
        if (o) o.actuel = Math.max(0, o.actuel + centimes);
      });
    });
  }

  for (const b of document.querySelectorAll("[data-suppr-obj]")) {
    b.addEventListener("click", () =>
      changer(() => {
        donnees.objectifs = donnees.objectifs.filter((o) => o.id !== b.dataset.supprObj);
      })
    );
  }
}

// --- Catégories -------------------------------------------------------------

function rendreCategories() {
  $("liste-categories").innerHTML = donnees.categories
    .map((c) => {
      const utilisee =
        donnees.operations.some((o) => o.categorieId === c.id) ||
        donnees.recurrents.some((r) => r.categorieId === c.id);

      return `
        <div class="rangee">
          ${jeton(c.id)}
          <span class="rangee-texte">
            <b>${txt(c.nom)}</b>
            <span>${c.type === "revenu" ? "revenu" : "dépense"}${utilisee ? " · utilisée" : ""}</span>
          </span>
          <button class="croix" data-suppr-cat="${txt(c.id)}" aria-label="Supprimer"
                  ${utilisee ? "disabled style='opacity:.3;cursor:not-allowed'" : ""}>×</button>
        </div>`;
    })
    .join("");

  for (const b of document.querySelectorAll("[data-suppr-cat]")) {
    if (b.disabled) continue;
    b.addEventListener("click", () =>
      changer(() => {
        donnees.categories = donnees.categories.filter((c) => c.id !== b.dataset.supprCat);
      })
    );
  }
}

// --- Feuille modale ---------------------------------------------------------

function ouvrirFeuille(titre, contenu, brancherContenu) {
  $("contenu-feuille").innerHTML = `<h2>${txt(titre)}</h2>${contenu}`;
  $("voile").hidden = false;
  brancherContenu?.();

  const premier = $("contenu-feuille").querySelector("input, select");
  premier?.focus({ preventScroll: true });
}

function fermerFeuille() {
  $("voile").hidden = true;
  $("contenu-feuille").innerHTML = "";
}

function optionsCategories(type) {
  return donnees.categories
    .filter((c) => c.type === type)
    .map((c) => `<option value="${txt(c.id)}">${txt(c.nom)}</option>`)
    .join("");
}

function feuilleOperation(type = "depense") {
  etat.typeOperation = type;

  ouvrirFeuille(
    "Nouvelle opération",
    `
    <div class="bascule">
      <button type="button" data-type="depense" aria-pressed="${type === "depense"}">Dépense</button>
      <button type="button" data-type="revenu" aria-pressed="${type === "revenu"}">Revenu</button>
    </div>

    <label class="champ">
      <span>Montant</span>
      <input type="text" inputmode="decimal" id="f-montant" placeholder="42,90"
             style="font-size:22px;font-weight:700;text-align:center;padding:16px">
    </label>

    <label class="champ">
      <span>Libellé</span>
      <input type="text" id="f-libelle" placeholder="Courses Carrefour">
    </label>

    <div class="duo">
      <label class="champ">
        <span>Catégorie</span>
        <select id="f-categorie">${optionsCategories(type)}</select>
      </label>
      <label class="champ">
        <span>Date</span>
        <input type="date" id="f-date" value="${new Date().toISOString().slice(0, 10)}">
      </label>
    </div>

    <button class="bouton" id="f-valider">Ajouter</button>`,
    () => {
      for (const b of document.querySelectorAll("[data-type]")) {
        b.addEventListener("click", () => {
          etat.typeOperation = b.dataset.type;
          for (const x of document.querySelectorAll("[data-type]")) {
            x.setAttribute("aria-pressed", String(x.dataset.type === etat.typeOperation));
          }
          $("f-categorie").innerHTML = optionsCategories(etat.typeOperation);
        });
      }

      $("f-valider").addEventListener("click", () => {
        const montant = B.enCentimes($("f-montant").value);
        if (montant === null || montant <= 0) {
          $("f-montant").focus();
          return;
        }

        changer(() => {
          donnees.operations.push({
            id: B.identifiant(),
            date: $("f-date").value,
            libelle: $("f-libelle").value.trim() || nomCategorie($("f-categorie").value),
            montant,
            type: etat.typeOperation,
            categorieId: $("f-categorie").value,
          });
        });

        fermerFeuille();
      });
    }
  );
}

function feuilleRecurrent() {
  ouvrirFeuille(
    "Nouveau prélèvement",
    `
    <label class="champ">
      <span>Libellé</span>
      <input type="text" id="f-rec-libelle" placeholder="Forfait mobile">
    </label>

    <div class="duo">
      <label class="champ">
        <span>Montant</span>
        <input type="text" inputmode="decimal" id="f-rec-montant" placeholder="19,99">
      </label>
      <label class="champ">
        <span>Jour du mois</span>
        <input type="number" id="f-rec-jour" min="1" max="31" value="5">
      </label>
    </div>

    <div class="duo">
      <label class="champ">
        <span>Périodicité</span>
        <select id="f-rec-periodicite">
          <option value="mensuel">Mensuel</option>
          <option value="bimestriel">Tous les 2 mois</option>
          <option value="trimestriel">Trimestriel</option>
          <option value="semestriel">Semestriel</option>
          <option value="annuel">Annuel</option>
        </select>
      </label>
      <label class="champ">
        <span>Catégorie</span>
        <select id="f-rec-categorie">${optionsCategories("depense")}</select>
      </label>
    </div>

    <label class="champ">
      <span>Premier prélèvement</span>
      <input type="month" id="f-rec-depuis" value="${B.cleMois()}">
    </label>

    <label class="interrupteur">
      <input type="checkbox" id="f-rec-auto" checked>
      <span>
        <b>Inscrire automatiquement</b>
        Le montant est compté dans tes dépenses à la date prévue. À décocher si
        le montant varie d'un mois sur l'autre : il te sera proposé à pointer.
      </span>
    </label>

    <button class="bouton" id="f-rec-valider">Ajouter</button>`,
    () => {
      $("f-rec-valider").addEventListener("click", () => {
        const montant = B.enCentimes($("f-rec-montant").value);
        if (montant === null || montant <= 0) return $("f-rec-montant").focus();

        changer(() => {
          donnees.recurrents.push({
            id: B.identifiant(),
            libelle: $("f-rec-libelle").value.trim() || "Prélèvement",
            montant,
            periodicite: $("f-rec-periodicite").value,
            jour: Number($("f-rec-jour").value) || 1,
            categorieId: $("f-rec-categorie").value,
            depuis: /^\d{4}-\d{2}$/.test($("f-rec-depuis").value) ? $("f-rec-depuis").value : B.cleMois(),
            auto: $("f-rec-auto").checked,
            actif: true,
          });

          rattrapes += B.rattraperRecurrents(donnees);
        });

        fermerFeuille();
      });
    }
  );
}

function feuilleSoldeDepart() {
  const actuel = donnees.soldeInitial ?? { montant: 0, mois: null };

  ouvrirFeuille(
    "Solde de départ",
    `
    <p class="note" style="margin-bottom:14px">
      Ce qu'il y avait sur ton compte quand tu as commencé à utiliser Cadra.
      Sans ce point de départ, le solde reporté partirait de zéro et n'aurait
      aucun rapport avec ton vrai compte. Un découvert se saisit avec un
      signe moins.
    </p>

    <div class="duo">
      <label class="champ">
        <span>Montant</span>
        <input type="text" inputmode="decimal" id="f-solde-montant" placeholder="1250,00"
               value="${actuel.montant ? (actuel.montant / B.CENTIMES).toFixed(2).replace(".", ",") : ""}">
      </label>
      <label class="champ">
        <span>À partir de</span>
        <input type="month" id="f-solde-mois" value="${txt(actuel.mois ?? B.cleMois())}">
      </label>
    </div>

    <button class="bouton" id="f-solde-valider">Enregistrer</button>`,
    () => {
      $("f-solde-valider").addEventListener("click", () => {
        const saisie = $("f-solde-montant").value.trim();
        const montant = saisie === "" ? 0 : B.enCentimes(saisie);

        if (montant === null) {
          $("f-solde-montant").focus();
          return;
        }

        changer(() => {
          donnees.soldeInitial = {
            montant,
            mois: /^\d{4}-\d{2}$/.test($("f-solde-mois").value) ? $("f-solde-mois").value : null,
          };
        });

        fermerFeuille();
      });
    }
  );
}

function feuillePrenom() {
  ouvrirFeuille(
    "Mon prénom",
    `
    <label class="champ">
      <span>Comment t'appeler sur l'accueil</span>
      <input type="text" id="f-prenom" maxlength="40" placeholder="Ton prénom"
             value="${txt(donnees.profil?.prenom ?? "")}">
    </label>
    <button class="bouton" id="f-prenom-valider">Enregistrer</button>`,
    () => {
      const valider = () => {
        changer(() => {
          donnees.profil = { ...donnees.profil, prenom: $("f-prenom").value.trim() };
        });
        fermerFeuille();
      };

      $("f-prenom-valider").addEventListener("click", valider);
      $("f-prenom").addEventListener("keydown", (e) => e.key === "Enter" && valider());
    }
  );
}

function feuilleObjectif() {
  ouvrirFeuille(
    "Nouvel objectif",
    `
    <label class="champ">
      <span>Nom</span>
      <input type="text" id="f-obj-nom" placeholder="Fonds de sécurité">
    </label>

    <div class="duo">
      <label class="champ">
        <span>Montant visé</span>
        <input type="text" inputmode="decimal" id="f-obj-cible" placeholder="6000">
      </label>
      <label class="champ">
        <span>Déjà mis de côté</span>
        <input type="text" inputmode="decimal" id="f-obj-actuel" placeholder="0">
      </label>
    </div>

    <label class="champ">
      <span>Échéance (optionnel)</span>
      <input type="date" id="f-obj-echeance">
    </label>

    <button class="bouton" id="f-obj-valider">Créer</button>`,
    () => {
      $("f-obj-valider").addEventListener("click", () => {
        const cible = B.enCentimes($("f-obj-cible").value);
        if (cible === null || cible <= 0) return $("f-obj-cible").focus();

        changer(() => {
          donnees.objectifs.push({
            id: B.identifiant(),
            nom: $("f-obj-nom").value.trim() || "Objectif",
            cible,
            actuel: B.enCentimes($("f-obj-actuel").value || "0") ?? 0,
            echeance: $("f-obj-echeance").value || null,
          });
        });

        fermerFeuille();
      });
    }
  );
}

function feuilleCategorie() {
  ouvrirFeuille(
    "Nouvelle catégorie",
    `
    <label class="champ">
      <span>Nom</span>
      <input type="text" id="f-cat-nom" placeholder="Animaux">
    </label>

    <div class="duo">
      <label class="champ">
        <span>Type</span>
        <select id="f-cat-type">
          <option value="depense">Dépense</option>
          <option value="revenu">Revenu</option>
        </select>
      </label>
      <label class="champ">
        <span>Couleur</span>
        <input type="color" id="f-cat-couleur" value="#5a5bf0" style="height:48px;padding:5px">
      </label>
    </div>

    <button class="bouton" id="f-cat-valider">Ajouter</button>`,
    () => {
      $("f-cat-valider").addEventListener("click", () => {
        const nom = $("f-cat-nom").value.trim();
        if (!nom) return $("f-cat-nom").focus();

        changer(() => {
          donnees.categories.push({
            id: B.identifiant(),
            nom,
            couleur: $("f-cat-couleur").value,
            type: $("f-cat-type").value,
          });
        });

        fermerFeuille();
      });
    }
  );
}

// --- Sauvegarde -------------------------------------------------------------

function exporter() {
  const contenu = JSON.stringify({ ...donnees, exporteLe: new Date().toISOString() }, null, 2);
  const url = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));

  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `budget-${B.cleMois()}.json`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  avis("ok", "Sauvegarde générée. Si rien ne s'est téléchargé, ton navigateur a bloqué le fichier : ouvre l'application dans un onglet normal.");
}

function importer(fichier) {
  const lecteur = new FileReader();

  lecteur.onload = () => {
    try {
      donnees = B.validerDonnees(JSON.parse(lecteur.result));
      enregistrer();
      rendre();
      avis("ok", `Sauvegarde restaurée : ${donnees.operations.length} opération(s), ${donnees.recurrents.length} récurrent(s), ${donnees.objectifs.length} objectif(s).`);
    } catch (e) {
      avis("ko", `Fichier illisible : ${e.message}`);
    }
  };

  lecteur.onerror = () => avis("ko", "Le fichier n'a pas pu être lu.");
  lecteur.readAsText(fichier);
}

// --- Branchements -----------------------------------------------------------

function brancher() {
  for (const onglet of document.querySelectorAll(".onglet")) {
    onglet.addEventListener("click", () => aller(onglet.dataset.onglet));
  }

  for (const lien of document.querySelectorAll("[data-aller]")) {
    lien.addEventListener("click", () => aller(lien.dataset.aller));
  }

  for (const b of document.querySelectorAll("[data-retour]")) {
    b.addEventListener("click", () => aller(b.dataset.retour));
  }

  $("aller-profil").addEventListener("click", () => aller("profil"));

  $("mois-avant").addEventListener("click", () => {
    etat.mois = B.moisPrecedent(etat.mois);
    rendre();
  });

  $("mois-apres").addEventListener("click", () => {
    etat.mois = B.moisSuivant(etat.mois);
    rendre();
  });

  for (const f of document.querySelectorAll("[data-filtre]")) {
    f.addEventListener("click", () => {
      etat.filtre = f.dataset.filtre;
      rendre();
    });
  }

  for (const r of document.querySelectorAll("[data-raccourci]")) {
    r.addEventListener("click", () => {
      const cible = r.dataset.raccourci;
      if (cible === "depense" || cible === "revenu") feuilleOperation(cible);
      else aller(cible);
    });
  }

  $("bouton-ajout").addEventListener("click", () => feuilleOperation(etat.typeOperation));
  $("ouvrir-prenom").addEventListener("click", feuillePrenom);
  $("ouvrir-solde").addEventListener("click", feuilleSoldeDepart);
  $("ouvrir-allocation").addEventListener("click", feuilleAllocation);
  $("ouvrir-recurrent").addEventListener("click", feuilleRecurrent);
  $("ouvrir-objectif").addEventListener("click", feuilleObjectif);
  $("ouvrir-categorie").addEventListener("click", feuilleCategorie);

  $("voile").addEventListener("click", (e) => {
    if (e.target === $("voile")) fermerFeuille();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("voile").hidden) fermerFeuille();
  });

  $("exporter").addEventListener("click", exporter);
  $("choisir-fichier").addEventListener("click", () => $("fichier-import").click());
  $("fichier-import").addEventListener("change", (e) => {
    if (e.target.files[0]) importer(e.target.files[0]);
    e.target.value = "";
  });

  $("tout-effacer").addEventListener("click", () => {
    let confirme = true;
    try {
      confirme = window.confirm("Effacer définitivement toutes tes données de ce navigateur ?");
    } catch {
      /* confirm refusé par le contexte : on procède, l'action est explicite */
    }
    if (confirme) changer(() => (donnees = B.donneesVides()));
  });
}

// --- Démarrage --------------------------------------------------------------

/**
 * Met l'application en cache pour l'ouverture hors ligne, et demande au
 * navigateur de considérer le stockage comme durable.
 *
 * Sur iOS, Safari efface le stockage d'un site après sept jours sans visite.
 * Les applications installées sur l'écran d'accueil échappent à cette règle,
 * d'où le manifeste en mode `standalone` : il ne sert pas qu'à l'icône.
 */
async function preparerInstallation() {
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("sw.js");
    } catch (e) {
      console.warn("Service worker non enregistré :", e.message);
    }
  }

  if (navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      /* refus silencieux : l'application marche quand même */
    }
  }

  afficherEtatStockage();
}

async function afficherEtatStockage() {
  const zone = $("etat-stockage");
  if (!zone) return;

  const durable = await stockageDurable();
  const installee = window.matchMedia("(display-mode: standalone)").matches;

  if (durable === true) {
    zone.textContent = installee
      ? "Stockage durable accordé, application installée : tes données ne seront pas effacées d'elles-mêmes."
      : "Stockage durable accordé par ce navigateur.";
    return;
  }

  zone.textContent = installee
    ? "Application installée. Le navigateur n'a pas accordé le stockage durable : garde l'habitude d'exporter."
    : "Ouverte dans le navigateur : le stockage peut être effacé après plusieurs jours sans visite. Installe l'application sur ton écran d'accueil (Partager → Sur l'écran d'accueil) et exporte régulièrement.";
}

/** Dit si le navigateur a promis de conserver les données. */
async function stockageDurable() {
  try {
    return (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    return null;
  }
}

function demarrer(repris = {}) {
  etat = { ...etat, ...repris };
  preparerInstallation();

  // Rattrapage des prélèvements automatiques échus depuis la dernière visite.
  rattrapes = B.rattraperRecurrents(donnees);
  if (rattrapes > 0) enregistrer();

  brancher();
  rendre();
}

if (window.claude?.hot?.ready) window.claude.hot.ready((d) => demarrer(d ?? {}));
else demarrer();

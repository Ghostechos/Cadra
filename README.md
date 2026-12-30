# Cadra

Une application de budget qui tient dans une poche. Tu notes tes dépenses, tu fixes un montant par poste, et tu vois ce qu'il te reste — pas seulement ce que tu as dépensé.

**→ [Ouvrir Cadra](https://TON-COMPTE.github.io/cadra/)**

Gratuite, sans compte, sans publicité. Rien à télécharger depuis un magasin.

## Tes comptes ne sortent pas de ton téléphone

Cadra n'a pas de serveur. Tout ce que tu saisis reste dans ton navigateur, sur ton appareil. Aucune donnée n'est envoyée nulle part — ni à moi, ni à personne. Une fois la page chargée, l'application ne fait plus la moindre requête réseau, même pour ses polices de caractères.

C'est aussi pour ça qu'elle fonctionne dans le métro.

## Installe-la sur ton écran d'accueil

C'est la seule étape qui compte vraiment, et elle prend dix secondes.

**Sur iPhone** — ouvre le lien **dans Safari** (pas Chrome), touche le bouton **Partager** en bas de l'écran, puis **Sur l'écran d'accueil**.

**Sur Android** — ouvre le lien dans Chrome, puis le menu **⋮** en haut à droite, et **Installer l'application**.

**Sur ordinateur** — une icône d'installation apparaît à droite de la barre d'adresse dans Chrome ou Edge.

### Pourquoi ce n'est pas facultatif

Les navigateurs effacent les données des sites qu'on ne visite plus. Sur iPhone, Safari le fait au bout de sept jours sans visite. Comme ton budget vit dans ce stockage, **un simple favori peut perdre tes données**.

Les applications installées sur l'écran d'accueil échappent à cette règle. Tant que tu ne l'installes pas, considère Cadra comme un brouillon.

L'application te le rappelle elle-même au premier lancement, et l'onglet Profil → Sauvegarde affiche l'état réel du stockage sur ton appareil.

## Prendre en main en quatre minutes

**1. Charge l'exemple.** Au premier lancement, le bouton « Charger un exemple » remplit un mois complet. Tu vois à quoi ça ressemble avant de saisir quoi que ce soit, et « Repartir à zéro » efface tout quand tu veux commencer pour de vrai.

**2. Fixe tes enveloppes.** Onglet Enveloppes, bouton en haut à droite : tu alloues un montant à chaque poste — logement, courses, transport. Laisse vide ce que tu ne veux pas plafonner.

**3. Enregistre tes prélèvements.** Profil → Prélèvements récurrents. Loyer, forfait, abonnements : montant, jour du mois, périodicité. Ils s'inscrivent ensuite tout seuls dans tes dépenses à la bonne date, même si tu n'ouvres pas l'application pendant deux mois.

Pour une facture dont le montant change — électricité, gaz — décoche « Inscrire automatiquement ». Elle apparaîtra dans un encadré « À pointer » sur l'accueil et tu confirmeras le vrai montant d'un geste.

**4. Renseigne ton solde de départ.** Profil → Solde de départ : ce qu'il y a sur ton compte aujourd'hui. C'est ce qui permet à Cadra de reporter ton solde d'un mois sur l'autre au lieu de faire semblant que tout repart de zéro le 1er. Si tu es à découvert, saisis-le avec un signe moins.

**5. Saisis au fil de l'eau.** Le bouton **+** au centre de la barre du bas, trois champs, c'est réglé.

## Sauvegarde tes données

Puisque rien n'est sur un serveur, **personne ne peut restaurer tes données à ta place**. Profil → Sauvegarde → Télécharger : tu obtiens un fichier que tu ranges où tu veux. Prends l'habitude une fois par mois.

C'est aussi comme ça qu'on passe d'un appareil à un autre : exporter d'un côté, importer de l'autre.

## Ce que l'application ne fait pas

Elle ne se connecte pas à ta banque. Tout est saisi à la main — c'est le prix de l'absence de serveur, et ce qui garantit que tes relevés ne transitent nulle part.

Elle ne gère qu'une personne et qu'une devise, l'euro.

---

## Pour celles et ceux qui veulent le code

Quatre fichiers de logique, aucune dépendance, aucune étape de construction. C'est du HTML, du CSS et du JavaScript servis tels quels.

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des vues |
| `styles.css` | Thème clair et sombre |
| `budget.js` | Calculs purs : totaux, enveloppes, échéances, objectifs |
| `app.js` | Interface : rendu, événements, stockage |
| `demo.js` | Jeu de démonstration |
| `sw.js` | Service worker : démarrage hors ligne |
| `manifest.webmanifest` | Déclaration d'application installable |

`budget.js` ne touche ni au DOM ni au stockage : les calculs sont isolés de l'affichage.

**Lancer en local.** Les modules ES et le service worker refusent `file://` — ouvrir `index.html` en double-cliquant donne une page blanche. Il faut un serveur :

```bash
python3 -m http.server 8000   # puis http://localhost:8000
```

**Publier sa propre copie.** Pousse le dossier sur GitHub, puis Settings → Pages → Deploy from a branch → `main` / `/ (root)`.

**Après toute modification**, incrémente `VERSION` en tête de `sw.js` : sans ça, les appareils déjà installés continueront de servir l'ancienne version depuis leur cache.

### Quelques choix qui ont leur raison d'être

**Les montants sont des entiers, en centimes.** `0.1 + 0.2` ne vaut pas `0.3` en virgule flottante ; sur un budget qui additionne des centaines de lignes, l'écart finit par se voir.

**Le découvert se reporte.** Un mois qui finit à −500 € n'efface pas son trou au changement de mois : la carte « Solde réel » montre le report, les mouvements du mois, et ce qu'il reste une fois la paie arrivée. Un budget qui redémarre à zéro chaque mois raconte une histoire fausse.

**Les jauges ne plafonnent pas à 100 %.** La piste représente le plus grand des deux montants, alloué ou dépensé, et un trait marque l'enveloppe. Quand tu dépasses, la barre franchit le trait : le dépassement se voit, au lieu d'être masqué par une barre pleine.

**Les doublons de prélèvement sont évités.** Une charge dont le montant et la catégorie correspondent à une opération déjà saisie à la main, à trois jours près, n'est pas inscrite une seconde fois.

**Les sauvegardes importées sont revalidées.** Un fichier peut venir d'une version antérieure ou avoir été édité ; ce qui est mal formé est filtré plutôt que de faire planter l'application plus tard.

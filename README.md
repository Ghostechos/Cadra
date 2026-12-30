# Cadra

Gestion de budget personnel. Dépenses et revenus par catégorie, enveloppes mensuelles par poste, abonnements récurrents et objectifs d'épargne.

Pas de compte, pas de serveur, pas de dépendances. Application web installable (PWA) : elle s'ajoute à l'écran d'accueil, démarre hors ligne, et n'adresse aucune requête à un tiers. Les données restent dans le navigateur.

Le nom tient de *cadran* — les anneaux de progression sont la signature de l'application — et de *cadrer*, tenir son budget dans un cadre.

## Ce que ça implique

**Rien ne sort de ton appareil.** Zéro requête réseau une fois l'application chargée : les polices sont servies depuis le dépôt, pas depuis Google. Personne d'autre ne voit tes comptes.

**En contrepartie, l'export est ta seule sauvegarde.** Les données vivent dans le `localStorage` du navigateur, c'est-à-dire : sur cet appareil, dans ce navigateur. Elles disparaissent si tu effaces les données du site, et elles ne suivent pas sur ton téléphone. L'onglet Données produit un fichier JSON — prends l'habitude de l'exporter une fois par mois.

**La navigation privée ne garde rien.** L'application fonctionne, mais tout part à la fermeture de l'onglet.

## Mettre en ligne sur GitHub Pages

```bash
git init
git add .
git commit -m "Cadra — gestion de budget"
git branch -M main
git remote add origin git@github.com:TON-COMPTE/cadra.git
git push -u origin main
```

Puis dans le dépôt : **Settings → Pages → Source : Deploy from a branch → `main` / `/ (root)` → Save**. Le site est en ligne sous une minute à `https://TON-COMPTE.github.io/cadra/`.

## Installe-la, ce n'est pas qu'une question de confort

Sur iPhone, depuis Safari : Partager → Sur l'écran d'accueil. L'application s'ouvre alors en plein écran avec sa propre icône, et fonctionne sans réseau.

Surtout : **Safari efface le stockage d'un site après sept jours sans visite.** Comme tout ton budget vit dans le stockage du navigateur, un site simplement mis en favori peut perdre ses données. Les applications installées sur l'écran d'accueil échappent à cette règle — elles ont leur propre compteur d'utilisation. C'est la raison d'être du `manifest.webmanifest` en mode `standalone` : il ne sert pas qu'à poser une icône.

L'onglet Sauvegarde affiche l'état réel du stockage sur ton appareil. Et quoi qu'il arrive, exporte une fois par mois.

**Dépôt public ou privé ?** Le code n'a aucun secret, un dépôt public ne révèle rien de tes finances — tes données ne sont jamais dans le dépôt, seulement dans ton navigateur. GitHub Pages est gratuit sur un dépôt privé aussi, mais le site publié reste accessible à qui a l'URL dans les deux cas. Ce n'est pas un mot de passe : n'y mets rien que tu ne voudrais pas voir lu.

## Lancer en local

Les fichiers utilisent les modules ES, et le service worker exige une origine sécurisée. Les deux refusent `file://` : ouvrir `index.html` directement donne une page blanche. Il faut un serveur (`localhost` compte comme origine sécurisée) :

```bash
python3 -m http.server 8000
# puis http://localhost:8000
```

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure des cinq vues |
| `styles.css` | Thème clair et sombre, jauges d'enveloppes |
| `budget.js` | Calculs purs : totaux, enveloppes, échéances, objectifs |
| `app.js` | Interface : rendu, événements, stockage |
| `sw.js` | Service worker : mise en cache pour le démarrage hors ligne |
| `manifest.webmanifest` | Déclaration d'application installable |
| `polices/` | Plus Jakarta Sans en woff2, servie localement |
| `icones/` | Icônes d'installation, dont `apple-touch-icon.png` pour iOS |

`budget.js` ne touche ni au DOM ni au stockage. C'est volontaire : la version avec base de données réutilisera ce fichier tel quel, seule la couche de chargement change.

## Les prélèvements récurrents

Profil → Prélèvements récurrents. Chaque charge porte un montant, une périodicité (mensuelle à annuelle), un jour du mois et un mois de départ.

**Elles entrent dans le budget.** À l'ouverture de l'application, les échéances passées depuis la dernière visite sont inscrites dans les dépenses du mois concerné. Reviens après deux mois d'absence, les deux loyers manquants apparaissent. Ils comptent dans les enveloppes comme n'importe quelle dépense, parce qu'ils en sont.

**Sauf celles dont le montant varie.** Décoche « Inscrire automatiquement » pour une facture d'électricité ou de gaz : elle s'affiche alors dans un encadré « À pointer » sur l'accueil, et tu confirmes le montant réel d'un geste.

**Le mois de départ compte.** Une assurance annuelle souscrite en mars revient chaque mars, pas chaque janvier.

**Supprimer une ligne inscrite automatiquement la supprime pour de bon.** Sans quoi le rattrapage la recréerait au démarrage suivant. L'occurrence est notée dans `ignores`.

**Les doublons sont évités.** Au moment où tu enregistres tes prélèvements, les dépenses du mois sont souvent déjà saisies à la main. Une charge dont le montant et la catégorie correspondent à une opération existante, à trois jours près, n'est pas inscrite une seconde fois.

## Mettre à jour une version déjà installée

Le service worker sert les fichiers depuis son cache. Après toute modification, incrémente `VERSION` en tête de `sw.js` — c'est ce qui déclenche le remplacement de l'ancien cache. Sans ça, les appareils déjà installés continueront d'afficher l'ancienne version.

## Détails qui ont leur raison d'être

**Les montants sont des entiers, en centimes.** `0.1 + 0.2` ne vaut pas `0.3` en flottant. Sur un budget qui additionne des centaines de lignes, l'écart finit par se voir à l'euro près.

**Les jauges d'enveloppe ne plafonnent pas à 100 %.** La piste représente le plus grand des deux montants, alloué ou dépensé, et un trait vertical marque l'enveloppe. Quand tu dépasses, la barre franchit le trait : le dépassement se voit géométriquement au lieu d'être masqué par une barre pleine.

**Les données importées sont revalidées.** Un fichier de sauvegarde peut venir d'une version antérieure ou avoir été édité à la main. `validerDonnees()` filtre ce qui est mal formé plutôt que de laisser l'application planter plus tard sur une ligne corrompue.

**Un `localStorage` illisible ne bloque pas le démarrage.** L'application repart à vide en le signalant dans la console, plutôt que d'afficher une page blanche.

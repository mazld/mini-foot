# Boosters et collection de cartes — étape 1 : la collection

## Intention

Ajouter un onglet où l'on ouvre chaque jour un booster gratuit de cartes de joueurs, et un album
pour les ranger. C'est la première étape d'un mode plus large : plus tard, on partira d'une équipe
de joueurs inventés très faibles, on gagnera de l'argent en match et on achètera les joueurs vus
dans les boosters pour construire son équipe. Cette étape ne fait que la collection : le plaisir
de tirer des cartes et de remplir l'album.

## Objectifs

- Un booster gratuit par jour, ouvert avec une vraie mise en scène (cartes retournées en 3D, effets
  selon la rareté).
- Chaque joueur réel de la base a une carte unique, avec une note et une rareté tirées de son talent.
- Un album qui montre les cartes obtenues, triables et filtrables.
- Les cartes obtenues sont grisées (« verrouillées ») : elles se débloqueront à l'étape suivante en
  les achetant. Leur prix est déjà affiché.

## Hors de cette étape

- Monnaie, achat des cartes, équipe personnelle, formation, matchs avec son équipe.
- Joueurs inventés de l'équipe de départ.
- Championnats féminins (la base n'a que des équipes masculines ; le tri par sexe attendra).
- Échange de cartes, compte en ligne, synchronisation entre appareils.

## À éviter

- Des doublons : on ne tire jamais un joueur déjà obtenu.
- Des cartes rares qui sortent trop souvent : l'album ne doit pas se remplir en quelques jours.
- Des animations qui saccadent sur téléphone.

## Contraintes

- Pas de serveur : la collection est gardée dans le navigateur (`localStorage`), sur un seul
  appareil, perdue si on efface les données du site.
- Pas de nouvelle bibliothèque : cartes et effets en HTML et CSS.
- Les joueurs n'ont pas de note individuelle dans les données : seules les équipes ont des notes
  (`st` : `vit`, `passe`, `tir`, `def`, `gk`). Chaque joueur a en plus un profil fixe tiré de son nom
  (`makeAttributes`).
- Un même joueur peut figurer dans son club et dans sa sélection : une seule carte par joueur.

## Approches envisagées

1. **Note calculée + cartes en HTML/CSS** — retenue. Note tirée de l'équipe, du poste et du profil ;
   cartes animées en CSS 3D. Légère, rapide sur téléphone, réutilise écussons et drapeaux.
2. Note calculée + cartes en WebGL : effets plus riches, mais plus lourd à écrire et à faire tourner
   sur téléphone pour un gain peu visible.
3. Notes saisies à la main pour les stars : plus fidèle, mais des centaines de notes à choisir et à
   tenir à jour, et deux logiques mélangées.

## Ce qui est décidé

- Cartes uniques, pas de doublons.
- Booster gratuit quotidien.
- Note calculée, cartes en CSS.
- Cartes grisées tant qu'elles ne sont pas achetées (achat à l'étape suivante).
- Album triable par équipe, nationalité, niveau, etc.

## Conception

### Catalogue des cartes

- Une carte par joueur réel, construite à partir de `SQUADS` et `TEAMS`.
- Identité d'une carte : le nom normalisé (`normName`). Un joueur présent dans un club et une
  sélection donne une seule carte, rattachée à son club ; sa sélection s'affiche en plus.
  Les joueurs des sélections sans club dans la base gardent leur sélection comme équipe.
- Contenu : nom, poste (GK, DF, MF, FW), club, sélection ou nationalité, note globale, rareté,
  six notes de carte façon FIFA (VIT, TIR, PAS, DRI, DEF, PHY ; pour les gardiens PLO, ARR, REF,
  JEU, PLA, POS — *à l'appréciation du constructeur*), prix.

### Note d'un joueur

- Base : la note de l'équipe sur 10 la plus utile au poste (gardien : `gk` ; défenseur : `def` ;
  milieu : moyenne `passe` et `def` ; attaquant : `tir` et `vit`), plus un petit poids du niveau
  général de l'équipe.
- Ajustement individuel stable : profil (`composure`, `acc`, `endurance`) et un écart tiré du nom,
  pour que deux joueurs d'une même équipe ne soient pas identiques.
- Mise à l'échelle sur 40–99. Les mêmes entrées donnent toujours la même note.
- La répartition doit donner une pyramide : beaucoup de Bronze, une élite d'une petite dizaine de
  Légendes. Les seuils sont réglés sur le catalogue réel et verrouillés par un test.

### Raretés

| Rareté  | Part visée du catalogue |
|---------|-------------------------|
| Bronze  | ~45 %                   |
| Argent  | ~35 %                   |
| Or      | ~18 %                   |
| Légende | ~2 % (les meilleurs)    |

Prix indicatif affiché sur chaque carte, croissant avec la note (servira à l'étape d'achat).

### Booster du jour

- 8 cartes par booster, au moins une Argent ou mieux.
- Chances par carte autour de 60 % Bronze, 28 % Argent, 10 % Or, 2 % Légende ; tirage parmi les
  joueurs pas encore obtenus de la rareté. Si une rareté est épuisée, on prend la plus proche.
- Un booster disponible par jour, à partir de minuit heure locale. Pas de cumul : un booster non
  ouvert le jour même est perdu (*proposition, à confirmer à l'usage*).
- Le premier jour, le booster est disponible tout de suite.
- Le tirage utilise le générateur aléatoire du projet avec une graine aléatoire ; le résultat
  est enregistré dès le tirage (recharger la page pendant l'animation ne retire pas un autre booster).

### Ouverture

- Le booster fermé est au centre ; un clic l'ouvre.
- Les cartes arrivent face cachée, puis se retournent une à une ; les rares en dernier, avec
  un halo, un temps d'attente et un son plus marqué. Un clic passe à la carte suivante,
  un bouton « Tout révéler » abrège.
- Sons tirés du module de bruitages existant (respectent le mode muet).
- Respect de `prefers-reduced-motion` : pas de rotation, révélation directe.
- Après l'ouverture : « Voir dans l'album » et le compte à rebours jusqu'au prochain booster.

### Cartes

- Format portrait, couleur et cadre selon la rareté (bronze, argent, or, légende irisée).
- Note globale et poste en haut à gauche, écusson du club et drapeau ; nom ; les six notes.
- Pas de photos de joueurs : silhouette stylisée aux couleurs du maillot de l'équipe.
- Inclinaison 3D qui suit la souris (et l'orientation du téléphone si disponible), reflet
  holographique sur Or et Légende.
- Carte verrouillée : en noir et blanc, avec un cadenas et le prix.

### Album

- Onglet « Collection » à côté de « Match » et « Compétition » (avec un onglet ou un bouton pour
  le booster du jour, *disposition à l'appréciation du constructeur*).
- Compteur « obtenues / total », et par rareté.
- Filtres : championnat, équipe, nationalité, poste, rareté. Tri : note, nom, équipe, date d'obtention.
- Un clic sur une carte l'agrandit en 3D.
- Les cartes non obtenues ne sont pas montrées une à une (il y en a des milliers) ; on voit
  seulement combien il en reste par filtre.

### Sauvegarde

- `localStorage`, une clé dédiée : identifiants des cartes obtenues avec leur date, date du dernier
  booster ouvert, version du format.
- Lecture tolérante : données abîmées ou joueur disparu de la base sont ignorés sans planter.

## Laissé au constructeur

- Disposition exacte de l'onglet et des écrans.
- Formules précises de la note et des six notes de carte, tant que la pyramide des raretés tient.
- Détails visuels des cartes et de l'animation.
- Découpage des fichiers (logique pure dans `src/sim` ou `src/data`, interface dans `src/ui`).

## Vérification

- Tests : note déterministe, répartition des raretés, pas de doublon dans un booster ni entre
  boosters, un booster par jour, sauvegarde relue correctement et données abîmées tolérées.
- Navigateur : ouverture d'un booster sur ordinateur et en taille téléphone, album, filtres,
  mode clair et sombre, mode muet.

# Économie du jeu, étape 1 : mon club, l'échelle et les pièces

## Pourquoi

Aujourd'hui la collection de cartes ne sert à rien : on ouvre un booster par jour, on range les cartes,
point. L'idée est d'en faire une boucle de progression : un petit club de joueurs modestes, des matchs
qui rapportent des pièces, des pièces qui servent à recruter des joueurs de sa collection, et un club
qui grimpe d'adversaire en adversaire jusqu'aux grands clubs.

Le filtre noir et blanc des cartes « pas encore achetées » disparaît : il rend les cartes peu lisibles et
peu agréables.

## Objectifs (étape 1)

- Créer son club : un nom, un maillot, un effectif de départ de joueurs faibles mais complet
  (gardien, défenseurs, milieux, attaquants).
- Jouer en solo contre les équipes du jeu, rangées en divisions de la plus faible à la plus forte
  (l'échelle). Gagner des pièces à chaque match, selon le résultat et la division.
- Monter de division en gagnant des matchs.
- Recruter avec ses pièces les joueurs de sa collection ; dans le club, chaque joueur joue à sa note de carte.
- Cartes de la collection en couleurs ; les joueurs du club se distinguent par un badge « Mon club ».

## Hors étape 1 (prévu ensuite)

- Compétitions payantes (frais d'entrée, gains selon la place).
- Défier d'autres joueurs en partageant un code (sans serveur : le club tient dans un code, le match
  se rejoue à l'identique chez chacun) ; voir l'équipe et la collection de l'adversaire.
- Succès (achievements).
- Choisir soi-même ses titulaires, vendre ou libérer un joueur.

## Anti-objectifs

- Une économie qu'on vide en quelques minutes (gagner des pièces sans regarder de match).
- Un départ décourageant où l'on perd tout : les premiers adversaires doivent être battables.
- Casser les modes existants (match libre, compétition, collection) ou les sauvegardes existantes.

## Constat dans le code

- 4 432 cartes, notes de 0 à 100 (40 à 99 à l'origine, étirées depuis), prix de 50 à ~6 200 pièces (`cardPrice`).
- En match, un joueur prend le niveau de son équipe à ±1 près (`makePlayer`), pas sa note de carte.
- Les équipes les plus faibles (Ligue 2 : Dijon, Sochaux, Nancy…) ont des cartes à ~53 de moyenne ;
  le Real Madrid ~91. 178 équipes en tout.

## Approches envisagées

1. **Échelle par niveau (retenue par Grégoire).** Les 178 équipes rangées par niveau en divisions ;
   on défie une équipe de sa division ; gain selon la division et le résultat ; montée après
   un nombre de victoires. Progression visible, économie maîtrisée.
2. Choix libre de n'importe quelle équipe, gain croissant avec la force de l'adversaire. Plus simple,
   mais sans repère de progression et décourageant au début.
3. Clubs amateurs inventés pour les premiers niveaux. Écartée : les vraies équipes les plus faibles
   sont déjà à portée d'un effectif de départ modeste.

## Conception

### Le club (sauvegardé dans le navigateur, clé `mini-foot:club`)

- Nom (modifiable), sigle tiré du nom, maillot choisi parmi quelques couleurs.
- Pièces : 200 au départ.
- Effectif : liste d'identifiants de cartes (les joueurs recrutés).
- Division actuelle et victoires obtenues dans cette division.
- Lecture validée comme les autres sauvegardes (cartes inconnues écartées, valeurs bornées).
- Pas de club tant qu'on ne l'a pas créé : l'onglet propose de le fonder.

### Effectif de départ

- 13 joueurs réels tirés au sort parmi les cartes notées 37 ou moins (60 sur l'ancienne échelle, avant l'étirement des notes ; 52 au départ ; relevé après simulation : à 52, le club ne gagnait que 18 % de ses matchs de Division 5, à 60 il en gagne 28 % et fait 25 % de nuls) : 2 gardiens, 4 défenseurs,
  4 milieux, 3 attaquants (s'il manque des cartes à un poste, on prend les moins bien notées de ce poste).
- Ces cartes entrent dans la collection (si on ne les a pas) et dans le club.

### Format des matchs du club

- 7 contre 7 *(mon choix)* : c'est le plus petit format qui fait jouer gardien, défenseurs, milieux et
  attaquants (à 5, la formation n'a pas de milieu).
- Titulaires choisis automatiquement : les mieux notés à chaque poste de la formation ; le reste sur le banc.
- Chaque joueur du club joue avec des notes tirées de sa carte (vitesse, passe, tir, défense, gardien),
  converties sur l'échelle de 1 à 10 du moteur. Le niveau d'équipe (tactique, IA) est la moyenne des titulaires.
- Les autres équipes ne changent pas.

### L'échelle

- 6 divisions de ~30 équipes, de « Division 5 » (les plus faibles) à « Élite », par niveau moyen d'équipe.
- On commence en Division 5. On peut défier n'importe quelle équipe de sa division, autant de fois qu'on veut.
- **Montée** : 5 victoires dans sa division. Pas de descente pour l'instant.
- Le club reçoit (maillot domicile), la durée du match est la durée normale.

### Les gains

| Division | Victoire | Nul | Défaite |
|---|---|---|---|
| Division 5 | 60 | 25 | 10 |
| chaque division au-dessus | ×1,8 | ×1,8 | ×1,8 |

Ordres de grandeur : 4 ou 5 victoires en Division 5 paient un joueur noté 37 (~250 pièces) ;
en Élite une victoire rapporte ~1 100 pièces, un joueur noté 85 en coûte ~2 000.
Un match nul de championnat suffit : pas de tirs au but dans les matchs du club.

### Pas de pièces sans regarder le match *(mon choix, à valider)*

Le curseur du match permet de sauter à la fin : sans garde-fou, on gagnerait des pièces à la chaîne.
Dans un match du club, le curseur ne va pas plus loin que le moment déjà regardé (on peut revenir en
arrière, ralentir ou accélérer jusqu'à ×4). Le gain est crédité quand le match regardé se termine ;
quitter avant la fin ne rapporte rien (et ne coûte rien).

### Recrutement

- Dans l'album, une carte d'un joueur pas encore au club affiche son prix ; en la touchant, la fiche
  agrandie propose « Recruter pour N 🪙 » (grisé s'il manque des pièces).
- Le joueur rejoint l'effectif ; s'il est meilleur que le titulaire à son poste, il joue le prochain match.
- Pas de limite d'effectif pour l'instant.

### Cartes sans filtre

- Plus de noir et blanc ni de cadenas : toutes les cartes de la collection sont en couleurs.
- Joueur du club : badge « ✓ Mon club » sur la carte. Sinon : le prix en pièces au pied de la carte.

### Interface

- Nouvel onglet **🛡️ Club** (4 onglets en bas sur téléphone).
- Pièces toujours visibles dans l'en-tête (« 🪙 340 ») une fois le club créé.
- Écran Club : en-tête (nom, maillot, division, progression « 3 / 5 victoires »), adversaires de la
  division (niveau, gains possibles, bouton Jouer), effectif par poste (titulaires mis en avant).
- Fin d'un match du club : le gain s'affiche (« +60 🪙 »), le retour ramène à l'écran Club.
- Création : nom + couleur de maillot, puis révélation de l'effectif de départ.

## Laissé au constructeur

- Les seuils exacts des divisions (découpage en parts égales du classement par niveau).
- La conversion des notes de carte vers l'échelle 1–10 (cohérente avec `playerRating`).
- La mise en page précise de l'écran Club, dans le style des écrans existants.

## Ajout du 28 décembre 2026 : composition et maillots

- Les matchs du club se jouent à 11 (7 auparavant), avec 8 formations au choix, du 4-4-2 au 5-4-1.
- Les meilleurs à chaque poste sont titulaires ; on peut placer un joueur à la main (`xi`), le bouton
  « Remettre les meilleurs » revient à l'automatique, changer de formation aussi.
- Avec un ou deux attaquants, les milieux de côté (ou celui du centre) se projettent comme des attaquants :
  sans cela, le 4-4-2 ne gagnait que 7 % des matchs de Division 5, contre 27 % pour le 3-4-3.
  Mesure après réglage (120 matchs par formation, effectifs de départ) : 22 à 25 % de victoires pour toutes.
- Maillots domicile et extérieur : 8 motifs et deux couleurs libres. On choisit de jouer à domicile ou à
  l'extérieur ; en déplacement, on porte l'autre maillot si l'extérieur se confond avec celui de l'hôte.

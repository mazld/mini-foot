# Mini Foot

Un simulateur de football où l'on ne joue pas : on choisit deux équipes, on lance le coup d'envoi,
et des petits joueurs ronds jouent tout seuls. Passes, appels en profondeur, pressing, dribbles,
tacles, centres, têtes, arrêts, cartons, ralentis des buts… et chacun ne voit que ce qui est dans son champ de vision.

![France – Espagne : une action conclue par Kylian Mbappé](docs/demo.gif)

## Ce qu'on peut faire

- **Plus de 190 équipes** : les clubs de huit championnats 2026-2027 (Ligue 1, Ligue 2, Premier League, Liga,
  Serie A, Bundesliga, Liga Portugal, Ekstraklasa) et les 48 sélections de la Coupe du Monde 2026,
  avec leurs vrais effectifs (relevés sur Wikipédia), leurs maillots et leur style de jeu.
- **De 2 à 30 joueurs par équipe**, pour du futsal comme pour de la grande bataille.
- **Des joueurs qui ont chacun leur caractère** : taille, poids, accélération, endurance, sang-froid,
  agressivité, discipline, goût du risque. La fatigue et le moral évoluent pendant le match ;
  un clic sur un joueur ouvre sa fiche.
- **Mode compétition** : championnat (aller simple ou aller-retour) ou coupe à élimination directe,
  simulés en accéléré, sans affichage, sur tous les cœurs du processeur ; classement, tableau,
  buteurs, et chaque match peut être revu ; les 5 matchs les plus spectaculaires (remontadas,
  buts dans les dernières minutes, tirs au but, exploits…) sont mis en avant, à revoir d’un clic.
  Les 5 plus beaux buts (frappes lointaines, actions collectives, lobs, coups francs…) se revoient
  au ralenti ; des statistiques évoluent en direct pendant la simulation, et la compétition se
  termine par un podium et une cérémonie de remise des trophées.
- **Collection** : chaque jour à midi, un booster gratuit de 8 cartes de joueurs, à ouvrir carte par
  carte (Bronze, Argent, Or et Légende selon la note du joueur) ; un album à trier et filtrer par
  championnat, équipe, nationalité, poste ou rareté.
- **Amis** : on envoie son club par un lien ; l'ami l'ajoute à sa liste et voit son écusson, sa composition,
  ses maillots et sa division. Sans serveur, il voit le club du jour de l'envoi : renvoyer le lien le met à jour.
- **Défier un ami** : on envoie son équipe par un lien, l'ami joue le match avec la sienne et renvoie le lien
  du match ; sans serveur, les deux voient exactement le même
- **Boutique** : quatre packs de 5 cartes (Bronze, Argent, Or, Légende) à payer avec les pièces du club ;
  chacun garantit une carte de sa rareté, et jamais une carte déjà obtenue
- **Mon club** : 13 joueurs modestes et 200 pièces pour commencer, des matchs à 11 contre les équipes
  du jeu rangées en 6 divisions (de la Division 5 à l'Élite), des pièces à chaque match et la montée
  après 5 victoires. Cinq matchs payés par jour (ils reviennent à midi), les suivants sont amicaux. Le match
  se joue d'un coup : on lit son déroulé, et on peut le regarder ; les pièces servent à recruter les joueurs de sa collection, qui jouent à la
  note de leur carte. On choisit sa formation (4-4-2, 4-3-3…), ses titulaires, ses maillots
  domicile et extérieur, et son écusson (forme, symbole, lauriers, couronne, étoiles…).
- **Application installable** (écran d'accueil du téléphone ou de l'ordinateur) et jouable hors
  ligne après une première visite.
- **Vitesse** de ×0,25 à ×4, **champ de vision** des joueurs à l'écran, **ralenti** des buts.
- **Curseur du match** : se placer à n'importe quel instant, avec les buts, cartons et tirs au but.
- **Mode clair ou sombre**, et **sur téléphone** : onglets en bas d'écran, commandes du match
  toujours à portée de main, et toucher le terrain le met en plein écran, dans la hauteur.

Le moteur est déterministe : avec la même graine, le match se déroule exactement pareil.

## Règles

- 2 × 45 minutes, avec temps additionnel selon les arrêts de jeu (buts, cartons, penaltys…)
- Hors-jeu : sifflé quand un joueur qui était hors-jeu au départ du ballon le touche (coup franc indirect) ;
  pas de hors-jeu sur une touche ou un corner, une parade du gardien ne l'annule pas
- Fautes : coup franc ou penalty, avantage possible dans le dernier tiers
- Cartons jaunes, deuxième jaune = rouge, rouge direct (faute grossière ou dernier défenseur) ;
  dans la surface, une occasion annulée vaut penalty + jaune
- Un expulsé quitte le terrain ; si c'est le gardien, un joueur de champ va dans les buts.
  À 5 ou moins par équipe, un remplaçant entre 2 minutes après l'expulsion (comme au futsal)
- Touches, corners, sorties de but, et tirs au but en cas d'égalité (autant de tireurs de chaque côté)

Chaque équipe a un maillot inspiré de ses couleurs, un style de jeu (pressing, possession, bloc bas…)
et des notes. Ces notes et styles sont une libre interprétation pour le jeu, pas des données officielles.
Chaque joueur a un profil (buteur, dribbleur, meneur, ailier, récupérateur…) et des caractéristiques
physiques et mentales inventées mais plausibles (selon son poste et le niveau de son équipe),
toujours les mêmes d'un match à l'autre.

## Logos des clubs

Le jeu dessine pour chaque club un écusson inspiré du vrai (forme, couleurs, couronne, tour, ailes…,
voir `src/data/crests.ts`), sans reproduire le logo officiel. Pour utiliser les vrais logos,
déposez les fichiers dans `src/assets/logos/` en les nommant avec l'identifiant du club
(`psg.png`, `om.png`, …, voir `src/assets/logos/LISEZ-MOI.txt`) : ils remplacent automatiquement le blason.

## Commandes

```
pnpm install       # une seule fois
pnpm dev           # lance le jeu sur http://localhost:5173
pnpm test          # tests unitaires (Vitest)
pnpm typecheck     # vérification TypeScript
pnpm build         # version finale dans dist/
```

## Organisation du code

| Dossier       | Rôle                                                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/core/`   | Outils génériques : maths, hasard déterministe (graine)                                                                             |
| `src/data/`   | Clubs, maillots, effectifs réels (`squads/`), noms de secours                                                                       |
| `src/sim/`    | Le moteur, sans aucun lien avec l'affichage : terrain, formations, physique, frappes, IA, règles (`rules.ts`), déroulement du match |
| `src/render/` | Dessin du terrain et des joueurs sur le canvas                                                                                      |
| `src/ui/`     | Écran de sélection, tableau d'affichage, résumé et statistiques                                                                     |
| `src/main.ts` | Point d'entrée : branche l'interface et la boucle de jeu                                                                            |

Les tests sont à côté du code qu'ils vérifient (`*.test.ts`). Le moteur accepte une graine
(`createMatch({ ..., seed: 42 })`) : avec la même graine, le match se déroule exactement pareil.

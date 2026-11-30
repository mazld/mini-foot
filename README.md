# Mini Foot

Mini simulateur de match : des petits joueurs ronds qui jouent tout seuls (passes, tirs, tacles, arrêts).
On choisit deux clubs de Ligue 1 ou de Premier League 2026-2027 (on peut les mélanger), le nombre de joueurs
(2 à 30 par équipe) et la durée, puis on regarde.

Les joueurs sont les vrais effectifs des clubs (relevés sur Wikipédia en novembre 2026) : le gardien est un vrai
gardien, les défenseurs jouent derrière, etc. Si un effectif est trop court pour le nombre de joueurs choisi,
des joueurs inventés complètent l'équipe.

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

Chaque club a un maillot inspiré de ses couleurs, un style de jeu (pressing, possession, bloc bas…)
et des notes. Ces notes et styles sont une libre interprétation pour le jeu, pas des données officielles.
Chaque joueur a une couleur de peau et un profil (buteur, dribbleur, meneur, ailier, récupérateur…)
qui change sa façon de jouer.

## Logos des clubs

Le jeu dessine un blason simple aux couleurs de chaque club. Pour utiliser les vrais logos,
déposez les fichiers dans `src/assets/logos/` en les nommant avec l'identifiant du club
(`psg.png`, `om.png`, …, voir `src/assets/logos/LISEZ-MOI.txt`) : ils remplacent automatiquement le blason.

## Commandes

```
npm install        # une seule fois
npm run dev        # lance le jeu sur http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run typecheck  # vérification TypeScript
npm run build      # version finale dans dist/
```

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/core/` | Outils génériques : maths, hasard déterministe (graine) |
| `src/data/` | Clubs, maillots, effectifs réels (`squads/`), noms de secours |
| `src/sim/` | Le moteur, sans aucun lien avec l'affichage : terrain, formations, physique, frappes, IA, règles (`rules.ts`), déroulement du match |
| `src/render/` | Dessin du terrain et des joueurs sur le canvas |
| `src/ui/` | Écran de sélection, tableau d'affichage, résumé et statistiques |
| `src/main.ts` | Point d'entrée : branche l'interface et la boucle de jeu |

Les tests sont à côté du code qu'ils vérifient (`*.test.ts`). Le moteur accepte une graine
(`createMatch({ ..., seed: 42 })`) : avec la même graine, le match se déroule exactement pareil.

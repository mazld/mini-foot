# Économie, étape 1 : mon club, l'échelle et les pièces — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un club à soi (effectif de départ, pièces), des matchs contre l'échelle des équipes du jeu qui rapportent des pièces, le recrutement depuis la collection, et des cartes sans filtre noir et blanc.

**Architecture:** La logique pure (divisions, effectif de départ, gains, conversion carte → notes de match, équipe du club) vit dans `src/sim/club.ts`, testée sans DOM ; la sauvegarde dans `src/ui/storage.ts` comme les autres. Le moteur apprend deux petites choses : un joueur peut porter ses propres notes (`BenchPlayer.st`), et une composition peut être imposée (`MatchOptions.lineupA`). L'écran Club (`src/ui/club.ts`) expose une petite API que `main.ts` et la collection utilisent.

**Tech Stack:** TypeScript, Vite, vitest (`npx vitest run`), `npx tsc --noEmit`, `pnpm build`.

**Spec:** `docs/superpowers/specs/2026-12-18-economie-club-design.md`

## Global Constraints

- Textes de l'interface et commentaires en français, comme le reste du projet.
- Sauvegarde : clé `mini-foot:club`, lue via une fonction `sanitizeClub` qui ne plante jamais (comme `sanitizeCollection`).
- Pièces de départ : 200. Effectif de départ : 13 cartes notées ≤ 52 (2 GK, 4 DF, 4 MF, 3 FW).
- Matchs du club : 7 contre 7, nul accepté (`allowDraw: true`), le club reçoit (`home: 0`, à gauche).
- 6 divisions : « Division 5 », « Division 4 », « Division 3 », « Division 2 », « Division 1 », « Élite » ; montée après 5 victoires.
- Gains Division 5 : victoire 60, nul 25, défaite 10 ; ×1,8 par division au-dessus, arrondi à 5 pièces.
- Les autres équipes et les autres modes ne changent pas de comportement.
- Ne jamais committer `.vitest/`.

## Review Focus

- Sauvegarde ancienne ou trafiquée (pièces négatives, cartes inconnues, division hors bornes) : le club se charge quand même, valeurs bornées.
- Recrutement sans assez de pièces, ou d'une carte déjà au club : refusé, rien ne change.
- Effectif dont un poste manque (titulaire blessé… ou poste vide) : la composition se complète avec le meilleur joueur restant, le match se lance toujours.
- Curseur dans un match du club : impossible de dépasser le moment déjà regardé ; les repères futurs (buts) ne s'affichent pas.
- Gain crédité une seule fois par match, même en revenant en arrière puis jusqu'à la fin ; rien si on quitte avant la fin.

---

### Task 1: Le moteur accepte des notes par joueur et une composition imposée

**Files:**
- Modify: `src/sim/types.ts` (`BenchPlayer` ; `League` gagne `'MC'`)
- Modify: `src/data/teams.ts` (`LEAGUE_LABEL.MC = 'Mon club'` ; exporter `TACTICS` = l'objet `T`)
- Modify: `src/ui/competition.ts` (`LEAGUE_FLAG.MC = 'fr'`)
- Modify: `src/data/squads/index.ts` (`Pick` gagne `st?: Stats`)
- Modify: `src/sim/roster.ts`, `src/sim/match.ts`
- Test: `src/sim/match.test.ts`

**Interfaces:**
- Produces: `BenchPlayer.st?: Stats` et `Pick.st?: Stats` (notes propres du joueur, sur 1–10) ; `MatchOptions.lineupA?: Lineup` ; `TACTICS: Record<'possession'|'pressing'|'contre'|'bloc'|'direct'|'equilibre', Tactic>`.

- [ ] **Step 1: Write the failing tests** in `src/sim/match.test.ts`:

```ts
it('une composition imposée remplace le tirage, avec les notes propres des joueurs', () => {
  const st = { vit: 9, passe: 8, tir: 10, def: 3, gk: 1 };
  const starters = makeFormation(7).map((s, i) => ({ num: i + 1, name: `Joueur ${i + 1}`, st: { ...st, gk: s.role === 'GK' ? 9 : 1 } }));
  const S = createMatch({ teamA: TEAMS[0]!, teamB: TEAMS[1]!, playersPerTeam: 7, seed: 3, lineupA: { starters, bench: [] } });
  const mine = S.players.filter((p) => p.team === 0);
  expect(mine.map((p) => p.name)).toEqual(starters.map((s) => s.name));
  expect(mine[1]!.st).toEqual(st); // pas de ±1 : la carte est exacte
  expect(S.bench[0]).toEqual([]);
});
it('sans composition imposée, rien ne change (même graine, même match)', () => {
  const a = runToEnd(createMatch({ teamA: TEAMS[0]!, teamB: TEAMS[1]!, playersPerTeam: 5, seed: 11, duration: 30 }));
  const b = runToEnd(createMatch({ teamA: TEAMS[0]!, teamB: TEAMS[1]!, playersPerTeam: 5, seed: 11, duration: 30, lineupA: undefined }));
  expect(a.score).toEqual(b.score);
  expect(a.events.length).toBe(b.events.length);
});
```

- [ ] **Step 2: Run** `npx vitest run src/sim/match.test.ts` — Expected: FAIL (`lineupA` ignoré, noms tirés au sort).
- [ ] **Step 3: Implement.** `createMatch` : si `o.lineupA` est fourni, il remplace `lineups[0]` *après* le tirage habituel (le tirage consomme le hasard comme avant, l'équipe B ne change pas). `makePlayer` : si `who.st` existe, `st = { ...who.st }` sans écart aléatoire et `attr = makeAttributes(who.name, role, who.st)` ; sinon comportement actuel. Ajouter `MC` aux deux tables de championnats et exporter `TACTICS`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS, aucune erreur de type.
- [ ] **Step 5: Commit** `git commit -m "Moteur : notes propres par joueur et composition imposée"`

### Task 2: Logique du club (`src/sim/club.ts`)

**Files:**
- Create: `src/sim/club.ts`
- Test: `src/sim/club.test.ts`

**Interfaces:**
- Consumes: `CATALOG`, `cardById`, `PlayerCard` (`src/sim/cards.ts`) ; `TEAMS`, `TACTICS` ; `makeFormation` ; `Lineup` ; `Rng`.
- Produces:
  - `type MatchResult = 'win' | 'draw' | 'loss'`
  - `interface ClubSave { name: string; kit: number; coins: number; squad: string[]; division: number; wins: number }` (`division` : 0 = Division 5 … 5 = Élite ; `wins` : victoires dans la division actuelle ; `kit` : indice dans `CLUB_KITS`)
  - `const START_COINS = 200`, `const PROMOTION_WINS = 5`, `const CLUB_PLAYERS = 7`
  - `const DIVISION_NAMES: readonly string[]` (6 noms, de « Division 5 » à « Élite »)
  - `const CLUB_KITS: readonly Kit[]` (6 maillots simples : bleu, rouge, vert, jaune, noir, blanc ; chacun avec `s` contrasté)
  - `teamLevel(t: TeamDef): number` (moyenne des 5 notes)
  - `const DIVISIONS: readonly (readonly TeamDef[])[]` (6 parts égales des `TEAMS` triées par `teamLevel` croissant puis `id`)
  - `reward(division: number, r: MatchResult): number`
  - `starterSquad(rng: Rng): PlayerCard[]` (13 cartes)
  - `cardToStats(c: PlayerCard): Stats`
  - `clubLineup(squad: readonly PlayerCard[], players: number): Lineup`
  - `clubTeam(save: ClubSave): TeamDef` (id `'club'`, `league: 'MC'`, `short` = 3 premières lettres du nom en majuscules sans accents, `alt` = maillot blanc ou noir selon le contraste, `st` = moyenne arrondie des titulaires, `tactic: TACTICS.equilibre`, `style: 'Mon club'`)
  - `newClub(name: string, kit: number, rng: Rng): { save: ClubSave; starters: PlayerCard[] }`
  - `recruit(save: ClubSave, c: PlayerCard): ClubSave | null` (null si déjà au club ou pièces insuffisantes ; sinon copie avec `coins - c.price` et la carte ajoutée)
  - `recordResult(save: ClubSave, r: MatchResult): { save: ClubSave; gain: number; promoted: boolean }`

- [ ] **Step 1: Write the failing tests** in `src/sim/club.test.ts`:

```ts
it('6 divisions qui couvrent toutes les équipes, de la plus faible à la plus forte', () => {
  expect(DIVISIONS).toHaveLength(6);
  expect(DIVISIONS.flat()).toHaveLength(TEAMS.length);
  expect(Math.max(...DIVISIONS[0]!.map(teamLevel))).toBeLessThanOrEqual(Math.min(...DIVISIONS[1]!.map(teamLevel)));
  expect(DIVISIONS[5]!.map((t) => t.id)).toContain('rma');
});
it('gains : 60 / 25 / 10 en Division 5, ×1,8 par division', () => {
  expect([reward(0, 'win'), reward(0, 'draw'), reward(0, 'loss')]).toEqual([60, 25, 10]);
  expect(reward(1, 'win')).toBe(110); // 108 arrondi à 5
  expect(reward(5, 'win')).toBe(1135); // 60 × 1,8^5 = 1133,8
});
it('effectif de départ : 13 joueurs notés 52 ou moins, tous les postes', () => {
  const s = starterSquad(mulberry32(1));
  expect(s).toHaveLength(13);
  expect(s.every((c) => c.rating <= 52)).toBe(true);
  expect(['GK', 'DF', 'MF', 'FW'].map((p) => s.filter((c) => c.pos === p).length)).toEqual([2, 4, 4, 3]);
  expect(new Set(s.map((c) => c.id)).size).toBe(13);
  expect(starterSquad(mulberry32(1))).toEqual(s);
});
it('notes de match tirées de la carte, sur 1 à 10', () => {
  const fw = CATALOG.find((c) => c.pos === 'FW' && c.rating >= 85)!;
  const st = cardToStats(fw);
  expect(st.tir).toBeGreaterThanOrEqual(8);
  expect(st.gk).toBe(1);
  const gk = CATALOG.find((c) => c.pos === 'GK' && c.rating <= 50)!;
  expect(cardToStats(gk).gk).toBeLessThanOrEqual(5);
  for (const c of CATALOG.slice(0, 200)) for (const v of Object.values(cardToStats(c))) expect(v).toBeGreaterThanOrEqual(1), expect(v).toBeLessThanOrEqual(10);
});
it('titulaires : le meilleur à chaque poste, un poste vide pris par le meilleur restant', () => {
  const squad = starterSquad(mulberry32(2));
  const lu = clubLineup(squad, 7);
  expect(lu.starters).toHaveLength(7);
  expect(lu.starters[0]!.name).toBe(squad.filter((c) => c.pos === 'GK').sort((a, b) => b.rating - a.rating)[0]!.name);
  expect(lu.bench).toHaveLength(6);
  const noKeeper = squad.filter((c) => c.pos !== 'GK');
  expect(clubLineup(noKeeper, 7).starters).toHaveLength(7);
});
it('recrutement : payé une fois, refusé sans assez de pièces', () => {
  const { save } = newClub('Les Pingouins', 0, mulberry32(3));
  expect(save.coins).toBe(200);
  const cheap = CATALOG.filter((c) => !save.squad.includes(c.id) && c.price <= 200).at(-1)!;
  const after = recruit(save, cheap)!;
  expect(after.coins).toBe(200 - cheap.price);
  expect(after.squad).toContain(cheap.id);
  expect(recruit(after, cheap)).toBeNull();
  expect(recruit(save, CATALOG[0]!)).toBeNull(); // trop cher
});
it('résultats : gain, et montée à la 5e victoire', () => {
  let { save } = newClub('Test', 1, mulberry32(4));
  for (let i = 0; i < 4; i++) save = recordResult(save, 'win').save;
  expect(save.wins).toBe(4);
  const fifth = recordResult(save, 'win');
  expect(fifth).toMatchObject({ gain: 60, promoted: true });
  expect(fifth.save).toMatchObject({ division: 1, wins: 0, coins: 200 + 5 * 60 });
  expect(recordResult(fifth.save, 'loss').gain).toBe(20); // 10 × 1,8 = 18 → 20
});
it('équipe du club : 7 titulaires notés selon leurs cartes', () => {
  const { save } = newClub('Étoile Bleue', 0, mulberry32(5));
  const t = clubTeam(save);
  expect(t).toMatchObject({ id: 'club', league: 'MC', name: 'Étoile Bleue', short: 'ETO' });
  expect(t.kit).toEqual(CLUB_KITS[0]);
});
```

- [ ] **Step 2: Run** `npx vitest run src/sim/club.test.ts` — Expected: FAIL (module absent).
- [ ] **Step 3: Implement `src/sim/club.ts`.** Conversion : `x(v) = clamp(Math.round(3.5 + (v + 6 - 45) / 7.4), 1, 10)` pour une note de carte `v` (l'inverse de `cardStats`) ; joueur de champ : `vit=x(VIT), tir=x(TIR), passe=x(PAS), def=x(DEF), gk=1` ; gardien : `gk = clamp(Math.round(3.5 + (rating - 45) / 7.4), 1, 10)`, `vit=x(VIT)`, `passe=x(DÉG)`, `tir=2`, `def=max(1, gk-2)`. Effectif de départ : pour chaque poste, tirer sans remise parmi les cartes de ce poste notées ≤ 52 (complété par les moins bien notées du poste s'il en manque). `clubLineup` : rôles de `makeFormation(players)` (`GK`→`GK`, `D`→`DF`, `M`→`MF`, `A`→`FW`), meilleur restant du poste demandé, sinon meilleur restant tout court ; numéros 1, 2, 3… dans l'ordre de l'effectif trié par note ; chaque `Pick` porte `st: cardToStats(c)` et `nat`. Arrondi des gains : `Math.round(x / 5) * 5`.
- [ ] **Step 4: Run** `npx vitest run src/sim/club.test.ts && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Club : divisions, effectif de départ, gains et recrutement"`

### Task 3: Sauvegarde du club

**Files:**
- Modify: `src/ui/storage.ts`
- Test: `src/ui/storage.test.ts`

**Interfaces:**
- Consumes: `ClubSave`, `DIVISION_NAMES`, `CLUB_KITS`, `PROMOTION_WINS` (Task 2).
- Produces: `CLUB_KEY = 'mini-foot:club'` ; `sanitizeClub(raw: unknown, knownCard: (id: string) => boolean): ClubSave | null` ; `loadClub(storage, knownCard): ClubSave | null` ; `saveClub(storage, s: ClubSave): boolean`.

- [ ] **Step 1: Write the failing tests:**

```ts
it('club : absent ou illisible → null', () => {
  expect(sanitizeClub(null, () => true)).toBeNull();
  expect(sanitizeClub({ name: 'x' }, () => true)).toBeNull(); // pas d'effectif
});
it('club : valeurs bornées, cartes inconnues écartées', () => {
  const s = sanitizeClub({ name: '  ', kit: 99, coins: -5, squad: ['a', 'zz', 'a', 'b'], division: 12, wins: 40 }, (id) => id !== 'zz')!;
  expect(s).toEqual({ name: 'Mon club', kit: 0, coins: 0, squad: ['a', 'b'], division: 5, wins: 4 });
});
it('club : aller-retour', () => {
  const mem = new Map<string, string>();
  const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const club = { name: 'Les Pingouins', kit: 2, coins: 340, squad: ['a', 'b'], division: 1, wins: 2 };
  expect(saveClub(st, club)).toBe(true);
  expect(loadClub(st, () => true)).toEqual(club);
});
```

- [ ] **Step 2: Run** `npx vitest run src/ui/storage.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** in `src/ui/storage.ts` (nom tronqué à 24 caractères, vide → « Mon club » ; `kit` hors bornes → 0 ; pièces entières ≥ 0 ; `squad` dédoublonné, cartes connues seulement, vide → null ; `division` dans 0–5 ; `wins` dans 0–`PROMOTION_WINS - 1`).
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Club : sauvegarde dans le navigateur"`

### Task 4: Cartes sans filtre noir et blanc, badge « Mon club »

**Files:**
- Modify: `src/ui/card.ts` (`CardOptions.locked` → `inClub?: boolean`)
- Modify: `src/style.css` (règles `.pcard.locked` supprimées ; `.pcard.in-club`)
- Modify: `src/ui/collection.ts` (plus de `locked`, ni d'ajout de la classe après le booster ; textes)

**Interfaces:**
- Consumes: rien de nouveau.
- Produces: `cardElement(c, { inClub?: boolean, tilt?, faceDown? })`. Pied de carte : `inClub` → `✓ Mon club` (classe `pc-club`) ; sinon le prix `N 🪙` (sans cadenas).

- [ ] **Step 1: Implement.** Pas de test DOM dans le projet : la vérification est visuelle (Task 7). Supprimer les 4 règles `.pcard.locked …` et la transition de filtre ; ajouter un liseré vert discret (`box-shadow` inset) et le badge `.pc-club` pour `.pcard.in-club`. Dans `collection.ts`, retirer `locked: true` partout et la ligne `cards.forEach((e) => e.classList.add('locked'))` ; message de fin de booster : « Les cartes rejoignent ta collection. Recrute-les dans ton club avec tes pièces. » ; légende du zoom : « Obtenue le … · N pièces » (sans « à débloquer »).
- [ ] **Step 2: Run** `npx tsc --noEmit && npx vitest run` — Expected: PASS ; `grep -n "locked" src` ne renvoie plus rien.
- [ ] **Step 3: Commit** `git commit -m "Collection : cartes en couleurs, badge Mon club"`

### Task 5: Écran Club, pièces dans l'en-tête, recrutement depuis l'album

**Files:**
- Create: `src/ui/club.ts`
- Modify: `index.html` (onglet `modeClub` « 🛡️ Club » ; pastille `#coins` dans `.top-tools` ; section `#club` ; `#clubResult` sous le tableau d'affichage du match)
- Modify: `src/style.css` (onglets en 4 colonnes sur téléphone ; écran Club ; pastille des pièces ; bouton Recruter du zoom)
- Modify: `src/ui/collection.ts` (reçoit l'API du club)

**Interfaces:**
- Consumes: Task 2 (`newClub`, `recruit`, `clubTeam`, `clubLineup`, `DIVISIONS`, `DIVISION_NAMES`, `reward`, `recordResult`, `CLUB_KITS`, `PROMOTION_WINS`, `CLUB_PLAYERS`), Task 3 (`loadClub`, `saveClub`), Task 4 (`cardElement(…, { inClub })`).
- Produces:

```ts
export interface ClubMatch { opponent: TeamDef; division: number; choice: { teamA: TeamDef; teamB: TeamDef; playersPerTeam: 7; home: 0; allowDraw: true; lineupA: Lineup } }
export interface ClubApi {
  exists(): boolean;
  has(cardId: string): boolean;
  coins(): number;
  /** Recrute la carte ; faux si refusé (pièces, déjà au club). */
  recruit(c: PlayerCard): boolean;
  /** Crédite le match terminé ; renvoie le texte à afficher (« Victoire · +60 🪙 », montée comprise). */
  finish(m: ClubMatch, r: MatchResult): string;
  /** Prévient quand le club change (pièces, effectif), pour redessiner l'album. */
  onChange(fn: () => void): void;
}
export function initClub(play: (m: ClubMatch) => void, onFounded: (cards: PlayerCard[]) => void): ClubApi;
```

`collection.ts` : `initCollection(play, club: ClubApi)` renvoie `{ addCards(cards: PlayerCard[]): void }` (ajoute à `save.owned` avec la date du jour, sans toucher au booster).

- [ ] **Step 1: Implement `initClub`.** Sans club : formulaire (nom, 6 pastilles de maillot, bouton « Fonder le club ») → `newClub`, `saveClub`, `onFounded(starters)`, puis affiche l'effectif. Avec club : en-tête (nom modifiable d'un toucher, maillot, division, « 3 / 5 victoires vers la montée »), liste des adversaires de la division (`DIVISIONS[d]`, triés par niveau, écusson + nom + niveau + « +60 / +25 / +10 🪙 », bouton « Jouer » → `play({...})` avec `lineupA = clubLineup(cards, 7)` et `teamA = clubTeam(save)`), effectif groupé par poste avec les titulaires en tête (petites cartes `cardElement(c, { inClub: true, tilt: false })`). Pastille `#coins` mise à jour à chaque changement, cachée sans club.
- [ ] **Step 2: Recrutement dans l'album.** Le zoom d'une carte hors club affiche « Recruter pour N 🪙 » (`disabled` si `club.coins() < price` ou pas de club, avec une phrase « Fonde ton club pour recruter » dans ce cas) ; après recrutement, la carte affiche le badge et l'album se redessine. L'album passe `inClub: club.has(c.id)`.
- [ ] **Step 3: Run** `npx tsc --noEmit && npx vitest run` — Expected: PASS.
- [ ] **Step 4: Commit** `git commit -m "Club : écran, pièces et recrutement depuis l'album"`

### Task 6: Jouer un match du club dans `main.ts`

**Files:**
- Modify: `src/main.ts`, `src/ui/seekbar.ts`, `src/ui/competition.ts` (aucun changement de comportement, seulement si un type l'exige)
- Test: `src/ui/seekbar.test.ts`

**Interfaces:**
- Consumes: `ClubApi`, `ClubMatch` (Task 5) ; `winner` (`src/sim/match.ts`) ; `MatchResult`.
- Produces: `snapTo` inchangé ; `SeekBar.update(S: MatchState, horizon?: number)` — repères au-delà de `horizon` non dessinés, `--known` borné à `horizon` ; nouvelle fonction pure `clampSeek(tick: number, horizon: number): number` exportée par `seekbar.ts`.

- [ ] **Step 1: Write the failing test** in `src/ui/seekbar.test.ts`:

```ts
it('dans un match du club, on ne va pas plus loin que le moment déjà regardé', () => {
  expect(clampSeek(5000, 1200)).toBe(1200);
  expect(clampSeek(300, 1200)).toBe(300);
  expect(clampSeek(5000, Infinity)).toBe(5000);
});
```

- [ ] **Step 2: Run** `npx vitest run src/ui/seekbar.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** `View` gagne `'club'` ; `back` peut valoir `'club'` ; onglet `modeClub` → `goTab('club')`, allumé pendant un match du club. `start(choice, 'club')` garde le `ClubMatch` courant (`clubMatch`), le compteur `watched` (plus grand `S.tick` atteint en jouant, pas en sautant) et `credited = false`. Dans `frame()` : `seekTarget` passe par `clampSeek(…, clubMatch ? watched : Infinity)` ; `seekBar.update(S, clubMatch ? watched : Infinity)` ; quand `S.over && clubMatch && !credited` : résultat via `winner(S)` (null → `'draw'`, 0 → `'win'`, 1 → `'loss'`), `credited = true`, texte de `club.finish()` dans `#clubResult` (caché hors match du club). « Rejouer » relance contre le même adversaire (nouveau gain possible). `leaveMatch` et le bouton retour ramènent à l'écran Club.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit && pnpm build` — Expected: PASS, build OK.
- [ ] **Step 5: Commit** `git commit -m "Club : jouer contre l'échelle et gagner des pièces"`

### Task 7: Vérification dans le navigateur

- [ ] **Step 1:** Serveur `mini-foot` (`.claude/launch.json`), vue téléphone 375×812 puis ordinateur.
- [ ] **Step 2:** Fonder un club → 13 joueurs, 200 🪙 dans l'en-tête, cartes ajoutées à l'album avec le badge.
- [ ] **Step 3:** Jouer un match en Division 5 : le curseur ne dépasse pas le présent, aucun repère futur ; à la fin, « +N 🪙 » s'affiche et le solde augmente une seule fois (revenir en arrière puis jusqu'à la fin ne recrédite pas).
- [ ] **Step 4:** Recruter une carte de l'album : solde débité, badge affiché ; carte trop chère : bouton grisé.
- [ ] **Step 5:** Les cartes du booster et de l'album sont en couleurs ; aucune erreur dans la console ; les modes Match et Compétition fonctionnent comme avant.
- [ ] **Step 6:** Mettre à jour le README (une ligne « Mon club ») et committer.
